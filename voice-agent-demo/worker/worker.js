// Aditi proxy v2 (Cloudflare Workers, free plan). Keys live only as Worker secrets.
//   POST /sarvam/text-to-speech | /sarvam/speech-to-text | /sarvam/v1/chat/completions   (chat falls back to Gemini)
//   GET  /stt-live?k=<client>&l=<lang>  (WebSocket) -> Sarvam realtime STT (saaras:v4), metered, capped
//   POST /lead   -> delivers the call outcome to the clinic (Telegram and/or webhook); ok:true ONLY if delivered
// Guards: origin allow-list per client, per-IP rate limit, per-client monthly budget, global daily kill-switch.
// Over budget -> HTTP 402, the website then switches to free browser voice.

const SARVAM = 'https://api.sarvam.ai/';
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models/';
const ROUTES = { 'text-to-speech': 'tts', 'speech-to-text': 'stt', 'v1/chat/completions': 'llm' };
const MAX = { ws: 32 * 1024, tts: 6 * 1024, llm: 12 * 1024, stt: 1.5 * 1024 * 1024, lead: 2 * 1024 };
const RATE = { limit: 90, windowMs: 60000, leadLimit: 5 };
const hits = new Map();

const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);
const json = (o, s, h) => new Response(JSON.stringify(o), { status: s || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, h || {}) });
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

function clients(env) { try { return JSON.parse(env.CLIENTS || '{}'); } catch (e) { return {}; } }
function cors(origin, cl) {
  if (!cl || !(cl.origins || []).includes(origin)) return null;
  return { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,X-Client,X-Call', 'Access-Control-Max-Age': '86400' };
}
function limited(ip, kind, max) {
  const now = Date.now(), k = kind + '|' + ip, w = kind === 'lead' ? 3600000 : RATE.windowMs;
  if (hits.size > 3000) for (const [a, v] of hits) if (now - v.t > 3600000) hits.delete(a);
  const h = hits.get(k);
  if (!h || now - h.t > w) { hits.set(k, { t: now, n: 1 }); return false; }
  return ++h.n > max;
}
// Atomic spend counter (Durable Object, SQLite). Returns true when the amount fits under the cap and is booked.
async function spend(env, name, period, add, cap) {
  if (!env.METER) return true;   // no binding: budgets off (never in production, see README)
  const r = await env.METER.get(env.METER.idFromName(name)).fetch('https://m/', { method: 'POST', body: JSON.stringify({ period, add, cap }) });
  return (await r.json()).ok === true;
}
export class Meter {
  constructor(state) { this.sql = state.storage.sql; this.sql.exec('CREATE TABLE IF NOT EXISTS u (p TEXT PRIMARY KEY, v REAL NOT NULL)'); }
  async fetch(req) {
    const { period, add, cap } = await req.json();
    const row = this.sql.exec('SELECT v FROM u WHERE p = ?', period).toArray()[0], cur = row ? row.v : 0;
    if (cur + add > cap) return json({ ok: false, used: cur });
    this.sql.exec('INSERT INTO u (p, v) VALUES (?, ?) ON CONFLICT(p) DO UPDATE SET v = excluded.v', period, cur + add);
    return json({ ok: true, used: cur + add });
  }
}
// Estimated cost in paise (tune COST_* vars against the Sarvam dashboard; they are estimates, not Sarvam's bill).
function cost(kind, bytes, text, env) {
  if (kind === 'tts') return Math.ceil(num(env.COST_TTS_PER_CHAR, 0.3) * Math.min(text.length, 2400));
  if (kind === 'stt') return Math.ceil(num(env.COST_STT_PER_SEC, 1) * Math.max(1, bytes / 16000));
  return num(env.COST_LLM_PER_REQ, 1.5);
}
const ym = () => new Date().toISOString().slice(0, 7), ymd = () => new Date().toISOString().slice(0, 10);

async function timed(url, init, ms) {
  const ctl = new AbortController(), id = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, Object.assign({ signal: ctl.signal }, init)); } finally { clearTimeout(id); }
}
async function geminiFallback(env, body) {
  if (!env.GEMINI_API_KEY) return null;
  const msgs = (body.messages || []).filter(m => m && typeof m.content === 'string');
  const sys = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n');
  const contents = msgs.filter(m => m.role === 'user' || m.role === 'assistant').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  while (contents.length && contents[0].role === 'model') contents.shift();
  if (!contents.length) return null;
  const gen = { maxOutputTokens: 600 };
  if (/Return ONLY a JSON/i.test(sys)) gen.responseMimeType = 'application/json';
  const r = await timed(GEMINI + encodeURIComponent(env.GEMINI_MODEL || 'gemini-3.5-flash-lite') + ':generateContent', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: gen })
  }, num(env.GEMINI_TIMEOUT_MS, 8000));
  if (!r.ok) { console.log('aditi gemini', r.status); return null; }
  const j = await r.json(), parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
  const text = Array.isArray(parts) ? parts.map(p => (p && p.text) || '').join('') : '';
  return text ? { choices: [{ message: { role: 'assistant', content: text } }], provider: 'gemini' } : null;
}

// Only the updated demo opts in. Older pages keep their original processor.
// Model, order, thresholds and timeouts come from STT_CONFIG. Destinations and
// secret bindings are fixed per protocol so a request cannot redirect a key.
const sttSecrets = new Map([
  ['sarvam', 'SARVAM_API_KEY'], ['gemini', 'GEMINI_API_KEY'],
  ['openai', 'OPENAI_API_KEY'], ['grok', 'XAI_API_KEY']
]);

function speechPlan(env) {
  const cfg = typeof env.STT_CONFIG === 'string' ? JSON.parse(env.STT_CONFIG) : env.STT_CONFIG;
  if (!Array.isArray(cfg?.providers) || !Array.isArray(cfg.languages) ||
      !cfg.languages.length || !(cfg.deadlineMs > 0 && cfg.deadlineMs <= 60000) ||
      !(cfg.minConfidence >= 0 && cfg.minConfidence <= 1)) throw Error('Invalid STT config');
  const seen = new Set();
  const providers = cfg.providers.filter(p => {
    if (!sttSecrets.has(p.id) || !env[sttSecrets.get(p.id)] || seen.has(p.id)) return false;
    if (!p.model || !(p.timeoutMs > 0) || !(p.paisePerSecond > 0) || !Number.isFinite(p.paisePerSecond) ||
        (p.id === 'gemini' && !cfg.prompt)) throw Error('Missing provider settings');
    seen.add(p.id);
    return true;
  });
  return { ...cfg, providers };
}

async function transcribeWith(p, cfg, key, file, signal) {
  const init = { method:'POST', redirect:'error', signal };
  let url;
  if (p.id === 'gemini') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    url = GEMINI + encodeURIComponent(p.model) + ':generateContent';
    init.headers = { 'x-goog-api-key': key, 'Content-Type':'application/json' };
    init.body = JSON.stringify({
      systemInstruction: { parts:[{ text: cfg.prompt }] },
      contents:[{ role:'user', parts:[{ inlineData:{ mimeType:'audio/wav', data:btoa(binary) } }] }],
      generationConfig: { responseMimeType:'application/json', responseSchema:{
        type:'OBJECT', properties:{ transcript:{type:'STRING'}, language:{type:'STRING'} },
        required:['transcript','language']
      }}
    });
  } else {
    const body = new FormData();
    body.append('file', file, 'speech.wav');
    body.append('model', p.model);
    init.body = body;
    if (p.id === 'sarvam') {
      url = SARVAM + 'speech-to-text';
      init.headers = { 'api-subscription-key':key };
      body.append('mode', p.mode);
      body.append('language_code', 'unknown');
    } else {
      url = p.id === 'openai' ? 'https://api.openai.com/v1/audio/transcriptions' : 'https://api.grok.com/v1/stt';
      init.headers = { Authorization:'Bearer ' + key };
      if (p.id === 'openai' && p.logprobs) {
        body.append('response_format', 'json');
        body.append('include[]', 'logprobs');
      }
    }
  }
  const response = await fetch(url, init);
  if (!response.ok) {
    await response.body?.cancel();
    throw Error('Provider unavailable');
  }
  let data = await response.json();
  if (p.id === 'gemini') {
    const candidate = data.candidates?.[0];
    if (candidate?.finishReason !== 'STOP') return null;
    data = JSON.parse(candidate.content.parts.filter(part => !part.thought).map(part => part.text).join(''));
  }
  const raw = p.id === 'sarvam' || p.id === 'gemini' ? data.transcript : data.text;
  const text = typeof raw === 'string' ? raw.trim() : '';
  const language = String(data.language_code || data.language || '').toLowerCase().split(/[-_]/)[0];
  const scores = p.id === 'openai' && Array.isArray(data.logprobs)
    ? data.logprobs.map(token => token.logprob).filter(Number.isFinite) : [];
  const confidence = scores.length
    ? Math.exp(scores.reduce((sum, score) => sum + score, 0) / scores.length) : data.confidence;
  // Sarvam's language_probability is NOT transcript confidence. A mixed-language
  // turn can legitimately have a low language score.
  if (!/[\p{L}\p{N}]/u.test(text) || text.length > 2000 ||
      /^[[(<][^\])>]*[\])>]$/u.test(text) ||
      (typeof confidence === 'number' && confidence < cfg.minConfidence) ||
      (language && language !== 'unknown' && !cfg.languages.includes(language))) return null;
  return { transcript:text, language_code:cfg.languages.includes(language) ? language : '' };
}

async function recognize(request, env, ch, cl, clientId, retry) {
  if (String(env.KILL) === '1') return json({ error:'paused' }, 402, ch);
  if (!env.METER) return json({ error:'meter unavailable' }, 503, ch);
  let cfg;
  try { cfg = speechPlan(env); } catch { return json({ error:'speech configuration' }, 503, ch); }
  // One optional second pass when a non-empty first result is unusable in
  // the current dialogue step. Never repeat the primary or let clients set a model.
  if (retry) cfg.providers.shift();
  if (!cfg.providers.length) return json({ error:'no speech providers' }, 503, ch);
  const size = Number(request.headers.get('Content-Length'));
  if (size > MAX.stt) return json({ error:'too large' }, 413, ch);
  let file;
  try {
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > MAX.stt) return json({ error:'too large' }, 413, ch);
    const form = await new Response(bytes, { headers:{ 'Content-Type':request.headers.get('Content-Type') } }).formData();
    file = form.get('file');
    if (file?.type !== 'audio/wav' || file.size <= 44) throw Error();
    const header = new DataView(await file.slice(0,44).arrayBuffer());
    // Accept only the demo recorder's mono 16 kHz PCM layout for correct billing.
    if (header.getUint32(0) !== 0x52494646 || header.getUint32(8) !== 0x57415645 ||
        header.getUint16(20,true) !== 1 || header.getUint16(22,true) !== 1 ||
        header.getUint32(24,true) !== 16000 || header.getUint16(34,true) !== 16 ||
        header.getUint32(40,true) !== file.size - 44) throw Error();
  } catch { return json({ error:'invalid audio' }, 400, ch); }
  const deadline = Date.now() + cfg.deadlineMs;
  let unclear = false;
  for (const p of cfg.providers) {
    if (request.signal?.aborted || Date.now() >= deadline) break;
    const charge = Math.ceil(Math.max(1, (file.size - 44) / 32000) * p.paisePerSecond);
    if (!(await spend(env, 'global', 'd:' + ymd(), charge, num(env.GLOBAL_DAILY_PAISE, 5000))) ||
        !(await spend(env, 'c:' + clientId, 'm:' + ym(), charge, num(cl.capPaise, 22200)))) {
      return json({ error:'budget reached' }, 402, ch);
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0 || request.signal?.aborted) break;
    const ctl = new AbortController();
    const abort = () => ctl.abort();
    request.signal?.addEventListener('abort', abort, {once:true});
    const timer = setTimeout(abort, Math.min(remaining, p.timeoutMs));
    try {
      const result = await transcribeWith(p, cfg, env[sttSecrets.get(p.id)], file, ctl.signal);
      if (result && !ctl.signal.aborted) {
        if (!retry && p === cfg.providers[0] && cfg.providers.length > 1) result.retryable = true;
        return json(result, 200, ch);
      }
      unclear = true;
    } catch {
      // Do not log audio, provider error bodies, credentials or transcripts.
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', abort);
    }
  }
  // An unclear turn stays on the hands-free path. A service outage lets the
  // page switch to the browser speech service.
  return unclear ? json({ transcript:'', language_code:'' }, 200, ch) : json({ error:'speech unavailable' }, 502, ch);
}

async function sarvamProxy(request, env, route, kind, ch, cl, clientId) {
  const lenHdr = num(request.headers.get('Content-Length'), 0);
  if (lenHdr > MAX[kind]) return json({ error: 'too large' }, 413, ch);
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX[kind]) return json({ error: 'too large' }, 413, ch);
  let text = '', body = null;
  if (kind !== 'stt') {
    try { body = JSON.parse(new TextDecoder().decode(buf)); } catch (e) { return json({ error: 'bad request' }, 400, ch); }
    if (!body || typeof body !== 'object') return json({ error: 'bad request' }, 400, ch);
    text = kind === 'tts' ? String(body.text || '') : '';
  }
  const c = cost(kind, buf.byteLength, text, env);
  if (String(env.KILL) === '1') return json({ error: 'paused' }, 402, ch);
  if (!(await spend(env, 'global', 'd:' + ymd(), c, num(env.GLOBAL_DAILY_PAISE, 5000)))) return json({ error: 'daily limit' }, 402, ch);
  if (!(await spend(env, 'c:' + clientId, 'm:' + ym(), c, num(cl.capPaise, 22200)))) return json({ error: 'monthly cap' }, 402, ch);
  if (!env.SARVAM_API_KEY) return json({ error: 'not configured' }, 503, ch);

  const headers = { 'api-subscription-key': env.SARVAM_API_KEY };
  const ct = request.headers.get('Content-Type'); if (ct) headers['Content-Type'] = ct;
  let payload = buf;
  if (kind === 'llm') {
    body.model = env.SARVAM_MODEL || 'sarvam-105b-conversations'; body.max_tokens = Math.min(num(body.max_tokens, 320), 500); body.stream = false;
    payload = JSON.stringify(body);
  }
  let r = null;
  try { r = await timed(SARVAM + route, { method: 'POST', headers, body: payload }, kind === 'llm' ? num(env.SARVAM_TIMEOUT_MS, 7000) : 15000); } catch (e) { console.log('aditi sarvam', kind, 'net'); }
  if (kind === 'llm' && (!r || !r.ok)) {
    if (r) console.log('aditi sarvam llm', r.status);
    const g = await geminiFallback(env, body);
    if (g) return json(g, 200, ch);
  }
  if (!r) return json({ error: 'upstream' }, 502, ch);
  if (!r.ok) console.log('aditi sarvam', kind, r.status);
  return new Response(r.body, { status: r.status, headers: Object.assign({ 'Content-Type': r.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store' }, ch) });
}

const SLOT = { am: 'Tomorrow 11 AM', pm: 'Tomorrow 4 PM' };
const OUTCOMES = ['booked', 'rescheduled', 'cancelled', 'waitlist', 'callback', 'emergency'];
function validLead(b) {
  if (!b || typeof b !== 'object') return null;
  const phone = String(b.phone || '').replace(/\D/g, '').slice(-10);
  if (!/^[6-9]\d{9}$/.test(phone)) return null;               // a lead without a reachable number is useless
  const outcome = OUTCOMES.includes(b.outcome) ? b.outcome : 'callback';
  return { phone, outcome, name: clean(b.name, 40) || 'Not given', reason: clean(b.reason, 90) || 'Not given', slot: SLOT[b.slot] || '', slotKey: SLOT[b.slot] ? b.slot : '', lang: ['en', 'hi', 'mr'].includes(b.lang) ? b.lang : 'en', safety: b.safety === true };
}
async function deliver(env, cl, clientId, L) {
  const urgent = L.outcome === 'emergency' || L.safety;
  const msg = [(urgent ? '🚨 URGENT call back now' : '📞 New call lead') + ' (' + (cl.name || clientId) + ')',
    'Name: ' + L.name, 'Phone: ' + L.phone, 'Reason: ' + L.reason, 'Outcome: ' + L.outcome + (L.slot ? ' (' + L.slot + ', not yet confirmed)' : ''),
    'WhatsApp: https://wa.me/91' + L.phone, 'Language: ' + L.lang, 'Please confirm with the caller.'].join('\n');
  let ok = false;
  if (cl.chat && env.TELEGRAM_BOT_TOKEN) {
    try {
      const r = await timed('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: cl.chat, text: msg, disable_web_page_preview: true }) }, 6000);
      ok = r.ok; if (!r.ok) console.log('aditi telegram', r.status);
    } catch (e) { console.log('aditi telegram net'); }
  }
  const hook = cl.webhook || (cl.webhookEnv && env[cl.webhookEnv]);   // webhookEnv = name of a Worker secret holding the URL (keeps the clinic key out of the repo)
  if (hook && /^https:\/\//.test(hook)) {
    try { const r = await timed(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ client: clientId, urgent, text: msg }, L, { slot: L.slotKey })) }, 6000); ok = ok || r.ok; if (!r.ok) console.log('aditi webhook', r.status); } catch (e) { console.log('aditi webhook net'); }
  }
  return ok;
}
async function lead(request, env, ch, cl, clientId, ip) {
  if (limited(ip, 'lead', RATE.leadLimit)) return json({ ok: false, error: 'rate limited' }, 429, ch);
  const raw = await request.text();
  if (raw.length > MAX.lead) return json({ ok: false, error: 'too large' }, 413, ch);
  let b = null; try { b = JSON.parse(raw); } catch (e) {}
  const L = validLead(b); if (!L) return json({ ok: false, error: 'invalid lead' }, 400, ch);
  if (!cl.chat && !cl.webhook && !(cl.webhookEnv && env[cl.webhookEnv])) return json({ ok: false, error: 'delivery not configured' }, 200, ch);
  const callId = clean(request.headers.get('X-Call'), 40) || L.phone + ymd();
  if (!(await spend(env, 'c:' + clientId, 'dup:' + callId, 1, 1))) return json({ ok: true, duplicate: true }, 200, ch);   // already delivered
  if (!(await spend(env, 'c:' + clientId, 'leads:' + ymd(), 1, num(cl.leadsPerDay, 100)))) return json({ ok: false, error: 'daily lead limit' }, 429, ch);
  return json({ ok: await deliver(env, cl, clientId, L) }, 200, ch);
}


// ---- Live (streaming) speech-to-text: browser <-> Worker <-> Sarvam realtime WebSocket. The key never reaches the browser. ----
const STT_LANG = { auto: 'auto', en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN', 'en-IN': 'en-IN', 'hi-IN': 'hi-IN', 'mr-IN': 'mr-IN' };
async function chargeStt(env, cl, clientId, secs) {
  const c = num(env.COST_STT_PER_SEC, 1) * secs;
  return (await spend(env, 'global', 'd:' + ymd(), c, num(env.GLOBAL_DAILY_PAISE, 5000))) && (await spend(env, 'c:' + clientId, 'm:' + ym(), c, num(cl.capPaise, 22200)));
}
async function sttLive(request, env, cl, clientId, url, ip) {
  if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
  if (String(env.KILL) === '1') return new Response('paused', { status: 402 });
  if (limited(ip, 'ws', num(env.WS_PER_MIN, 8))) return new Response('rate limited', { status: 429 });
  if (!env.SARVAM_API_KEY) return new Response('not configured', { status: 503 });
  if (!(await chargeStt(env, cl, clientId, 3))) return new Response('cap', { status: 402 });
  const q = new URLSearchParams({ language_code: STT_LANG[url.searchParams.get('l')] || 'auto', model: env.REALTIME_STT_MODEL || 'saaras:v4', stream_type: 'fast', silence_duration_ms: String(num(env.STT_SILENCE_MS, 700)), sample_rate: '16000', encoding: 'linear16' });
  if (url.searchParams.get('mode') === 'codemix') q.set('mode', 'codemix');
  let up = null;
  try { up = (await fetch('https://api.sarvam.ai/speech-to-text-realtime/ws?' + q, { headers: { Upgrade: 'websocket', 'api-subscription-key': env.SARVAM_API_KEY } })).webSocket; } catch (e) { console.log('aditi live net'); }
  if (!up) return new Response('upstream', { status: 502 });
  const [client, server] = Object.values(new WebSocketPair());
  server.accept(); up.accept();
  let bytes = 0, billed = 3, closed = false, chain = Promise.resolve();
  const end = (code, why) => { if (closed) return; closed = true; clearTimeout(timer); try { server.close(code, why || ''); } catch (e) {} try { up.close(1000, ''); } catch (e) {} };
  const timer = setTimeout(() => end(1000, 'max duration'), num(env.WS_MAX_MS, 180000));
  async function onClient(ev) {
    if (closed) return;
    if (typeof ev.data !== 'string' || ev.data.length > MAX.ws) return end(1009, 'bad frame');
    let m = null; try { m = JSON.parse(ev.data); } catch (e) {}
    if (!m || typeof m !== 'object') return end(1003, 'bad json');
    if (m.event === 'audio_input' && typeof m.audio === 'string') {
      bytes += m.audio.length * 0.75;
      const secs = Math.floor(bytes / 32000) + 3;   // 3 s were pre-charged at connect
      if (secs - billed >= 3) {
        const n = secs - billed; billed = secs;
        if (!(await chargeStt(env, cl, clientId, n))) { try { server.send(JSON.stringify({ event: 'error', code: 'cap', is_fatal: true })); } catch (e) {} return end(1008, 'cap'); }
      }
      up.send(JSON.stringify({ event: 'audio_input', audio: m.audio }));
    } else if (m.event === 'ping' || m.event === 'end') up.send(JSON.stringify({ event: m.event }));
    else if (m.event === 'config.update' && STT_LANG[m.language_code]) up.send(JSON.stringify({ event: 'config.update', language_code: STT_LANG[m.language_code] }));
  }
  server.addEventListener('message', ev => { chain = chain.then(() => onClient(ev)).catch(() => end(1011, 'error')); });
  up.addEventListener('message', ev => { try { if (typeof ev.data === 'string') server.send(ev.data); } catch (e) {} });
  for (const sock of [server, up]) { sock.addEventListener('close', () => end(1000, '')); sock.addEventListener('error', () => end(1011, 'error')); }
  return new Response(null, { status: 101, webSocket: client });
}

export default {
  async fetch(request, env) {
    const all = clients(env), reqUrl = new URL(request.url), clientId = clean(request.headers.get('X-Client') || reqUrl.searchParams.get('k'), 30) || 'demo', cl = all[clientId];
    const origin = request.headers.get('Origin') || '', ch = cors(origin, cl);
    if (request.method === 'GET' && reqUrl.pathname === '/stt-live') {
      if (!ch) return new Response('origin not allowed', { status: 403 });
      return sttLive(request, env, cl, clientId, reqUrl, request.headers.get('CF-Connecting-IP') || 'x');
    }
    if (request.method === 'OPTIONS') return ch ? new Response(null, { status: 204, headers: ch }) : new Response(null, { status: 403 });
    if (request.method !== 'POST') return json({ error: 'not found' }, 404, ch || {});
    if (!ch) return json({ error: 'origin not allowed' }, 403);
    const path = new URL(request.url).pathname, ip = request.headers.get('CF-Connecting-IP') || 'x';
    if (path === '/lead') return lead(request, env, ch, cl, clientId, ip);
    if (path.indexOf('/sarvam/') !== 0) return json({ error: 'not found' }, 404, ch);
    const route = path.slice(8), kind = ROUTES[route];
    if (!kind) return json({ error: 'not found' }, 404, ch);
    if (limited(ip, 'api', RATE.limit)) return json({ error: 'rate limited' }, 429, ch);
    const recognition = reqUrl.searchParams.get('recognition');
    if (kind === 'stt' && env.STT_CONFIG && (recognition === 'auto' || recognition === 'retry')) {
      return recognize(request, env, ch, cl, clientId, recognition === 'retry');
    }
    return sarvamProxy(request, env, route, kind, ch, cl, clientId);
  }
};
export { validLead, cost, clean };
