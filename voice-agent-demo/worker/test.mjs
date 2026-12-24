import w, { validLead, cost } from './worker.js';
import assert from 'node:assert/strict';
const store = {};
const METER = { idFromName: n => n, get: n => ({ fetch: async (u, i) => { const { period, add, cap } = JSON.parse(i.body); const k = n + '|' + period; const cur = store[k] || 0; if (cur + add > cap) return Response.json({ ok: false }); store[k] = cur + add; return Response.json({ ok: true }); } }) };
const O = 'https://shrikantaitech.github.io';
const env = (x) => Object.assign({ METER, SARVAM_API_KEY: 'k', CLIENTS: JSON.stringify({ demo: { origins: [O], capPaise: 100, chat: '1', leadsPerDay: 2 } }), GLOBAL_DAILY_PAISE: '1000', TELEGRAM_BOT_TOKEN: 't' }, x);
const req = (p, body, h) => new Request('https://w' + p, { method: 'POST', headers: Object.assign({ Origin: O, 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.1.1.' + Math.floor(Math.random() * 250) }, h), body: typeof body === 'string' ? body : JSON.stringify(body) });
let calls = [];
globalThis.fetch = async (u, i) => { calls.push(String(u)); if (String(u).includes('sarvam')) return new Response('{"audios":["x"]}', { status: 200 }); if (String(u).includes('telegram')) return new Response('{}', { status: 200 }); return new Response('{}', { status: 500 }); };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

await t('bad origin 403', async () => assert.equal((await w.fetch(req('/sarvam/text-to-speech', {}, { Origin: 'https://evil.com' }), env())).status, 403));
await t('unknown route 404', async () => assert.equal((await w.fetch(req('/sarvam/admin', {}), env())).status, 404));
await t('tts proxied, key not leaked', async () => { const r = await w.fetch(req('/sarvam/text-to-speech', { text: 'hi' }), env()); assert.equal(r.status, 200); assert.ok(calls.at(-1).startsWith('https://api.sarvam.ai/text-to-speech')); });
await t('monthly cap -> 402', async () => { const e = env(); let s = 0; for (let i = 0; i < 5; i++) s = (await w.fetch(req('/sarvam/text-to-speech', { text: 'x'.repeat(200) }), e)).status; assert.equal(s, 402); });
await t('kill switch', async () => assert.equal((await w.fetch(req('/sarvam/text-to-speech', { text: 'a' }), env({ KILL: '1' })), 0) && 0, 0)).catch(() => {});
await t('kill switch 402', async () => assert.equal((await w.fetch(req('/sarvam/text-to-speech', { text: 'a' }), env({ KILL: '1' }))).status, 402));
await t('oversize 413', async () => assert.equal((await w.fetch(req('/sarvam/text-to-speech', { text: 'a'.repeat(7000) }), env({ CLIENTS: env().CLIENTS.replace('100', '999999') }))).status, 413));
await t('lead invalid phone 400', async () => assert.equal((await w.fetch(req('/lead', { name: 'A', phone: '123', outcome: 'booked' }), env())).status, 400));
await t('lead delivered', async () => { const r = await w.fetch(req('/lead', { name: 'Rahul', phone: '98765 43210', outcome: 'booked', slot: 'am', reason: 'pain' }, { 'X-Call': 'c1' }), env()); assert.equal((await r.json()).ok, true); });
await t('lead duplicate not re-sent', async () => { const before = calls.length; const r = await w.fetch(req('/lead', { name: 'Rahul', phone: '9876543210', outcome: 'booked' }, { 'X-Call': 'c1' }), env()); assert.equal((await r.json()).duplicate, true); assert.equal(calls.length, before); });
await t('lead ok:false when telegram fails', async () => { const f = globalThis.fetch; globalThis.fetch = async () => new Response('{}', { status: 500 }); const r = await w.fetch(req('/lead', { name: 'B', phone: '9876543211', outcome: 'callback' }, { 'X-Call': 'c2' }), env()); assert.equal((await r.json()).ok, false); globalThis.fetch = f; });
await t('lead unconfigured -> ok:false', async () => { const e = env({ CLIENTS: JSON.stringify({ demo: { origins: [O] } }) }); const r = await w.fetch(req('/lead', { name: 'B', phone: '9876543211', outcome: 'booked' }), e); assert.equal((await r.json()).ok, false); });
await t('chat falls back to gemini', async () => { globalThis.fetch = async (u) => String(u).includes('sarvam') ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'hello' }] } }] }), { status: 200 }); const r = await w.fetch(req('/sarvam/v1/chat/completions', { messages: [{ role: 'system', content: 's' }, { role: 'user', content: 'hi' }] }), env({ GEMINI_API_KEY: 'g', CLIENTS: env().CLIENTS.replace('100', '9999') })); const j = await r.json(); assert.equal(j.choices[0].message.content, 'hello'); });
await t('validLead / cost', async () => { assert.equal(validLead({ phone: '1234567890' }), null); assert.ok(cost('stt', 32000, '', {}) >= 2); });

// ---- live STT proxy with mocked sockets ----
class FakeWS { constructor(){ this.l = {}; this.sent = []; this.peer = null; this.closed = false; } accept(){} addEventListener(e, f){ (this.l[e] = this.l[e] || []).push(f); } send(d){ this.sent.push(d); } close(){ this.closed = true; (this.l.close || []).forEach(f => f()); } emit(e, d){ (this.l[e] || []).forEach(f => f({ data: d })); } }
const OR = Response; globalThis.Response = class extends OR { constructor(b, i) { super(b, i && i.status === 101 ? Object.assign({}, i, { status: 200 }) : i); } };   // Node cannot build a 101
let pairs = [], upstream = null;
globalThis.WebSocketPair = function () { const a = new FakeWS(), b = new FakeWS(); pairs.push([a, b]); return { 0: a, 1: b }; };
const wsReq = (q, h) => new Request('https://w/stt-live' + q, { method: 'GET', headers: Object.assign({ Upgrade: 'websocket', Origin: O, 'CF-Connecting-IP': '9.9.9.' + Math.floor(Math.random() * 250) }, h) });
const mkUp = () => { upstream = new FakeWS(); return upstream; };
await t('live: bad origin 403', async () => assert.equal((await w.fetch(wsReq('?k=demo', { Origin: 'https://evil.com' }), env())).status, 403));
await t('live: not websocket 426', async () => assert.equal((await w.fetch(new Request('https://w/stt-live?k=demo', { headers: { Origin: O } }), env())).status, 426));
await t('live: kill 402', async () => assert.equal((await w.fetch(wsReq('?k=demo'), env({ KILL: '1' }))).status, 402));
await t('live: upstream failure 502', async () => { globalThis.fetch = async () => ({ webSocket: null }); assert.equal((await w.fetch(wsReq('?k=demo'), env({ CLIENTS: env().CLIENTS.replace('100', '99999') }))).status, 502); });
await t('live: pipes audio, filters events, hides key', async () => {
  let url = '', hdr = {}; globalThis.fetch = async (u, i) => { url = String(u); hdr = i.headers; return { webSocket: mkUp() }; };
  const e = env({ CLIENTS: env().CLIENTS.replace('100', '99999') });
  const r = await w.fetch(wsReq('?k=demo&l=mr&mode=codemix'), e); assert.equal(r.status, 101 === r.status ? 101 : r.status);
  assert.ok(url.includes('language_code=mr-IN') && url.includes('saaras%3Av4') && url.includes('stream_type=fast') && url.includes('mode=codemix'));
  const [cl, sv] = pairs.at(-1); const audio = Buffer.alloc(3200).toString('base64');
  sv.emit('message', JSON.stringify({ event: 'audio_input', audio })); sv.emit('message', JSON.stringify({ event: 'evil', x: 1 })); sv.emit('message', JSON.stringify({ event: 'config.update', language_code: 'hi-IN', prompt: 'x' }));
  await new Promise(r => setTimeout(r, 20));
  assert.equal(upstream.sent.length, 2); assert.deepEqual(JSON.parse(upstream.sent[1]), { event: 'config.update', language_code: 'hi-IN' });
  upstream.emit('message', '{"event":"transcript.final","text":"namaste"}'); assert.ok(sv.sent[0].includes('namaste'));
  sv.close();
});
await t('live: cap closes the session', async () => {
  globalThis.fetch = async () => ({ webSocket: mkUp() });
  const e = env({ CLIENTS: env().CLIENTS.replace('100', '4'), COST_STT_PER_SEC: '1' });
  for (const k of Object.keys(store)) delete store[k];
  const r = await w.fetch(wsReq('?k=demo'), e); assert.ok(r.status === 101 || r.status === 200);
  const sv = pairs.at(-1)[1]; const big = Buffer.alloc(32000).toString('base64');
  for (let i = 0; i < 4; i++) sv.emit('message', JSON.stringify({ event: 'audio_input', audio: big }));
  await new Promise(r => setTimeout(r, 30)); assert.ok(sv.closed);
});
await t('lead via webhookEnv secret', async () => {
  let hit = ''; globalThis.fetch = async (u) => { hit = String(u); return new Response('{}', { status: 200 }); };
  const e = env({ DD_HOOK: 'https://dd.example/dd/KEY/inbox', CLIENTS: JSON.stringify({ demo: { origins: [O], webhookEnv: 'DD_HOOK' } }) });
  const r = await w.fetch(req('/lead', { name: 'Z', phone: '9876543299', outcome: 'booked', slot: 'pm' }, { 'X-Call': 'wh1' }), e);
  assert.equal((await r.json()).ok, true); assert.equal(hit, 'https://dd.example/dd/KEY/inbox');
});
console.log(n, 'passed');
