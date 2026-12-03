'use strict';
/**
 * Entry point: starts one AudioSocket TCP listener per clinic (Asterisk's
 * dialplan connects here per call — see ../asterisk/extensions.conf.sample),
 * an AMI connection for outbound originate, and a small HTTP API for
 * triggering outbound calls / health checks.
 *
 * Multi-tenant note: a clinic is told apart by WHICH PORT its calls arrive
 * on, because the AudioSocket protocol only carries a call UUID, not a
 * clinic id. Give each clinic its own `audiosocketPort` in clients.json (and
 * point that clinic's DID at that port in the Asterisk dialplan). A single
 * clinic can just use the default `AUDIOSOCKET_PORT`.
 */
const net = require('net');
const http = require('http');
const { config } = require('./config');
const { Budget } = require('./budget');
const { CallSession } = require('./call-session');
const { AmiClient } = require('./ami');
const { makeLlmClient } = require('./llm');

const budget = new Budget({ file: config.budgetFile, globalDailyPaise: config.globalDailyPaise, costPerTtsChar: config.costTtsPerChar, costPerSttSec: config.costSttPerSec, costPerLlmReq: config.costLlmPerReq, kill: config.kill });

function clientFor(clientId) {
  const c = config.clients[clientId];
  if (!c) throw new Error('unknown client id: ' + clientId);
  return c;
}
function llmFor(clientId, client) { return makeLlmClient(config, budget, clientId, client.capPaise || 22200); }

const activeCalls = new Map(); // clientId -> count, just for /health

function startAudioSocketListener(clientId, port) {
  const server = net.createServer(socket => {
    const client = clientFor(clientId);
    console.log('[audiosocket]', clientId, 'inbound connection on port', port);
    activeCalls.set(clientId, (activeCalls.get(clientId) || 0) + 1);
    new CallSession(socket, {
      cfg: config, client, clientId, budget, llm: llmFor(clientId, client), direction: 'inbound',
      onEnd: () => activeCalls.set(clientId, Math.max(0, (activeCalls.get(clientId) || 1) - 1))
    });
  });
  server.on('error', e => console.error('[audiosocket]', clientId, 'listen error on port', port, e.message));
  server.listen(port, config.audiosocketHost, () => console.log('[audiosocket] listening for', clientId, 'on', config.audiosocketHost + ':' + port));
  return server;
}

function startListeners() {
  const byPort = new Map();
  for (const [clientId, client] of Object.entries(config.clients)) {
    const port = client.audiosocketPort || config.audiosocketPort;
    if (byPort.has(port)) console.warn('[audiosocket] WARNING: clients "' + byPort.get(port) + '" and "' + clientId + '" share port ' + port + ' - inbound calls cannot be told apart. Give one of them its own audiosocketPort in clients.json.');
    byPort.set(port, clientId);
    startAudioSocketListener(clientId, port);
  }
  if (!Object.keys(config.clients).length) console.warn('[audiosocket] no clients configured in', config.clientsFile, '- copy clients.sample.json to clients.json and fill in at least one clinic.');
}

// ---- Outbound calling: AMI connection, kept alive and reconnected on drop ----
let ami = null;
function connectAmi() {
  if (!config.amiUser) { console.warn('[ami] AMI_USER not set - outbound calling is disabled until it is.'); return; }
  ami = new AmiClient(config);
  ami.connect().then(() => console.log('[ami] connected and logged in')).catch(e => { console.warn('[ami] connect failed:', e.message, '- retrying in 10s'); setTimeout(connectAmi, 10000); });
  ami.on('close', () => { console.warn('[ami] connection closed - retrying in 10s'); setTimeout(connectAmi, 10000); });
}

/**
 * Pending outbound calls: the HTTP API registers metadata here before AMI
 * originate, keyed by a UUID the dialplan is told (via channel variable) to
 * pass straight back to AudioSocket(). When that TCP connection opens on the
 * SAME port used for outbound (config.amiOutboundAudioPort), the metadata is
 * matched up and a CallSession with direction:'outbound' starts.
 */
const pendingOutbound = new Map();

function startOutboundAudioListener() {
  const port = Number(process.env.AUDIOSOCKET_OUTBOUND_PORT) || config.audiosocketPort + 1;
  const server = net.createServer(socket => {
    // Peek the UUID frame ourselves so we can look up pending metadata before handing off to CallSession.
    const { FrameParser, uuidToString } = require('./audiosocket');
    const parser = new FrameParser();
    const onFirst = chunk => {
      const frames = parser.push(chunk);
      for (const f of frames) {
        if (f.type === 0x01) {
          const uuid = uuidToString(f.payload);
          const meta = pendingOutbound.get(uuid);
          pendingOutbound.delete(uuid);
          socket.removeListener('data', onFirst);
          if (!meta) { console.warn('[audiosocket] outbound call with unknown uuid', uuid, '- hanging up'); socket.end(); return; }
          // Re-inject the UUID frame so CallSession's own parser sees it too (it expects to read it itself).
          socket.unshift(chunk);
          activeCalls.set(meta.clientId, (activeCalls.get(meta.clientId) || 0) + 1);
          new CallSession(socket, {
            cfg: config, client: meta.client, clientId: meta.clientId, budget, llm: llmFor(meta.clientId, meta.client),
            direction: 'outbound', outboundMeta: meta,
            onEnd: () => activeCalls.set(meta.clientId, Math.max(0, (activeCalls.get(meta.clientId) || 1) - 1))
          });
          return;
        }
      }
    };
    socket.on('data', onFirst);
  });
  server.listen(port, config.audiosocketHost, () => console.log('[audiosocket] outbound listener on', config.audiosocketHost + ':' + port));
}

async function placeOutboundCall({ clientId, phone, calleeName, purpose, slot }) {
  const client = clientFor(clientId);
  if (!ami || !ami._connected) throw new Error('AMI not connected - outbound calling unavailable');
  const uuid = randomUuid();
  pendingOutbound.set(uuid, { clientId, client, calleePhone: phone, calleeName, purpose, slot });
  setTimeout(() => pendingOutbound.delete(uuid), 60000); // don't leak metadata if the call never connects
  const channel = config.amiTrunkChannelTemplate.replace('{number}', phone);
  await ami.originate(channel, config.amiOutboundContext, 's', { AUDIOSOCKET_UUID: uuid });
  return { uuid };
}

function randomUuid() {
  const hex = () => Math.floor(Math.random() * 16).toString(16);
  const s = n => Array.from({ length: n }, hex).join('');
  return `${s(8)}-${s(4)}-4${s(3)}-a${s(3)}-${s(12)}`;
}

// ---- HTTP API ----
function authOk(req) { return !config.httpAuthToken || req.headers['authorization'] === 'Bearer ' + config.httpAuthToken; }
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); }

const httpServer = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    return json(res, 200, { ok: true, clients: Object.keys(config.clients), active: Object.fromEntries(activeCalls), amiConnected: !!(ami && ami._connected) });
  }
  if (req.method === 'POST' && req.url === '/call') {
    if (!authOk(req)) return json(res, 401, { ok: false, error: 'unauthorized' });
    let body = ''; req.on('data', c => { body += c; if (body.length > 4096) req.destroy(); });
    req.on('end', async () => {
      let b; try { b = JSON.parse(body); } catch (e) { return json(res, 400, { ok: false, error: 'bad json' }); }
      if (!b || !b.clientId || !b.phone) return json(res, 400, { ok: false, error: 'clientId and phone are required' });
      try { const r = await placeOutboundCall(b); json(res, 200, { ok: true, uuid: r.uuid }); }
      catch (e) { json(res, 502, { ok: false, error: e.message }); }
    });
    return;
  }
  json(res, 404, { ok: false, error: 'not found' });
});

function main() {
  startListeners();
  startOutboundAudioListener();
  connectAmi();
  httpServer.listen(config.httpPort, () => console.log('[http] API listening on :' + config.httpPort, '(POST /call, GET /health)'));
}

if (require.main === module) main();

module.exports = { main, placeOutboundCall, budget };
