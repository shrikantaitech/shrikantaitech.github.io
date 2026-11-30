// DentalDesk Auto: Cloudflare Worker (sync, status, daily reminders, Meta WhatsApp webhook, cross-device app sync)
const ORIGIN = 'https://shrikantaitech.github.io', GRAPH = 'https://graph.facebook.com/v21.0/', MAX_SEND = 40;
const CORS = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const TXT = { checkup: { en: 'dental check-up and cleaning', mr: 'दंत तपासणी व स्वच्छता', hi: 'दंत जांच और सफाई' }, ortho: { en: 'braces adjustment visit', mr: 'ब्रेसेस ॲडजस्टमेंट', hi: 'ब्रेसेस एडजस्टमेंट' }, pending: { en: 'follow-up for your pending treatment', mr: 'बाकी उपचारासाठी पुढील भेट', hi: 'बाकी इलाज की अगली विज़िट' }, implant: { en: 'implant review', mr: 'इम्प्लांट तपासणी', hi: 'इम्प्लांट की जांच' }, extraction: { en: 'post-procedure review', mr: 'उपचारानंतरची तपासणी', hi: 'इलाज के बाद की जांच' }, other: { en: 'follow-up visit', mr: 'पुढील तपासणी', hi: 'फॉलो-अप विज़िट' } };
const YES = { en: (n, l, c) => 'Thank you ' + n + '! ' + (l ? 'Book your visit here: ' + l : 'Our team will confirm your slot shortly.') + (c ? ' You can also call ' + c + '.' : ''), mr: (n, l, c) => 'धन्यवाद ' + n + '! ' + (l ? 'भेट येथे बुक करा: ' + l : 'आमची टीम लवकरच तुमची वेळ निश्चित करेल.') + (c ? ' तुम्ही ' + c + ' वर कॉलही करू शकता.' : ''), hi: (n, l, c) => 'धन्यवाद ' + n + '! ' + (l ? 'अपनी विज़िट यहाँ बुक करें: ' + l : 'हमारी टीम जल्द ही आपका समय पक्का करेगी।') + (c ? ' आप ' + c + ' पर कॉल भी कर सकते हैं।' : '') };
const STOP = { en: 'You will not receive more reminders. Thank you.', mr: 'तुम्हाला यापुढे आठवणी मिळणार नाहीत. धन्यवाद.', hi: 'आपको अब रिमाइंडर नहीं मिलेंगे। धन्यवाद।' };
const RANK = { sent: 1, delivered: 2, read: 3 };
const pad = n => String(n).padStart(2, '0');

async function load(env) { return (await env.DD_KV.get('db', 'json')) || { clinic: '', settings: { steps: [0, 3, 7], sendHour: 10, bookingLink: '', clinicPhone: '' }, patients: {} }; }
const save = (env, d) => env.DD_KV.put('db', JSON.stringify(d));
async function send(env, body) {
  try { const r = await fetch(GRAPH + env.PHONE_ID + '/messages', { method: 'POST', headers: { Authorization: 'Bearer ' + env.WA_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); return r.ok && j.messages ? j : null; } catch (e) { return null; }
}
function dueS(s, n) { const [y, m, d] = s.split('-').map(Number), t = new Date(y, m - 1 + n, 1), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); t.setDate(Math.min(d, last)); return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()); }
async function okSig(raw, sig, secret) {
  if (!secret || !sig || sig.slice(0, 7) !== 'sha256=') return false;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const m = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(raw));
  return [...new Uint8Array(m)].map(b => b.toString(16).padStart(2, '0')).join('') === sig.slice(7);
}

async function sync(env, b) {
  if (!b || b.type !== 'sync' || !Array.isArray(b.patients)) return J({ ok: false, error: 'bad request' }, 400);
  const d = await load(env), s = b.settings || {}, set = d.settings;
  set.steps = Array.isArray(s.steps) && s.steps.length ? s.steps.map(Number).filter(n => n >= 0 && n < 60).slice(0, 5) : [0, 3, 7];
  set.sendHour = Math.min(19, Math.max(9, Number(s.sendHour) || 10));
  set.bookingLink = String(s.bookingLink || '').slice(0, 300); set.clinicPhone = String(s.clinicPhone || '').slice(0, 40);
  d.clinic = String(b.clinic || '').slice(0, 60);
  let n = 0;
  for (const q of b.patients.slice(0, 500)) {
    if (!q || typeof q.id !== 'string' || !/^\d{11,15}$/.test(String(q.phone)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(q.lastVisit))) continue;
    const old = d.patients[q.id] || {}, keep = old.lastVisit === q.lastVisit;
    d.patients[q.id] = { id: q.id.slice(0, 40), name: String(q.name || '').slice(0, 80), phone: String(q.phone), treatment: TXT[q.treatment] ? q.treatment : 'other', lang: ['en', 'mr', 'hi'].includes(q.lang) ? q.lang : 'en', lastVisit: q.lastVisit, months: Math.max(1, Math.min(36, Number(q.months) || 6)), value: Number(q.value) || 0,
      optout: !!old.optout, status: keep ? (old.status || '') : '', step: keep ? (old.step || 0) : 0, lastSent: keep ? (old.lastSent || '') : '' };
    n++;
  }
  await save(env, d); return J({ ok: true, count: n });
}

async function remind(env) {
  if (!env.WA_TOKEN || !env.PHONE_ID || /^PASTE_/.test(env.PHONE_ID)) return 0;   // WhatsApp (Stage 2) not set up yet: skip quietly
  const d = await load(env), set = d.settings, t = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })), h = t.getHours();
  if (h < set.sendHour || h >= set.sendHour + 3) return 0;
  const today = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()), jobs = [];
  for (const p of Object.values(d.patients)) {
    if (jobs.length >= MAX_SEND) break;
    if (p.optout || ['replied', 'booked'].includes(p.status)) continue;
    const st = set.steps, step = p.step || 0;
    if (step >= st.length || p.lastSent === today) continue;
    if ((Date.parse(today) - Date.parse(dueS(p.lastVisit, p.months))) / 864e5 < st[step]) continue;
    if (step > 0 && p.lastSent && (Date.parse(today) - Date.parse(p.lastSent)) / 864e5 < st[step] - st[step - 1]) continue;
    jobs.push({ p, step, body: { messaging_product: 'whatsapp', to: p.phone, type: 'template', template: { name: 'recall_reminder_' + p.lang, language: { code: p.lang }, components: [{ type: 'body', parameters: [{ type: 'text', text: p.name }, { type: 'text', text: d.clinic || 'our clinic' }, { type: 'text', text: TXT[p.treatment][p.lang] }] }] } } });
  }
  const res = await Promise.all(jobs.map(j => send(env, j.body)));
  let n = 0; res.forEach((r, i) => { if (r) { const p = jobs[i].p; p.status = 'sent'; p.step = jobs[i].step + 1; p.lastSent = today; n++; } });
  if (n) await save(env, d); return n;
}

/* ---- full-app cross-device sync: one shared JSON blob per clinic (per Worker deployment), ----
   so any device/staff member with the same Worker URL + API key sees the same data. ---- */
const APP_KEY = 'app', APP_LIMIT = 3 * 1024 * 1024;
async function appGet(env) {
  const raw = await env.DD_KV.get(APP_KEY, 'json');
  if (!raw) return J({ ok: true, data: null, updatedAt: 0 });
  return J({ ok: true, data: raw.data, updatedAt: raw.updatedAt || 0, by: raw.by || '' });
}
async function appPut(env, b) {
  if (!b || typeof b !== 'object' || !b.data || typeof b.data !== 'object' || !Array.isArray(b.data.patients))
    return J({ ok: false, error: 'bad request' }, 400);
  const since = Number(b.since) || 0;
  const cur = await env.DD_KV.get(APP_KEY, 'json');
  if (cur && cur.updatedAt && since && cur.updatedAt > since) {
    // someone else saved more recently than the device's last known copy: let the client decide
    return J({ ok: false, conflict: true, data: cur.data, updatedAt: cur.updatedAt, by: cur.by || '' }, 409);
  }
  const rec = { data: b.data, updatedAt: Date.now(), by: String(b.device || '').slice(0, 40) };
  await env.DD_KV.put(APP_KEY, JSON.stringify(rec));
  return J({ ok: true, updatedAt: rec.updatedAt });
}

async function events(env, b) {
  const d = await load(env), set = d.settings, out = [], by = ph => Object.values(d.patients).find(p => p.phone === String(ph));
  for (const e of b.entry || []) for (const c of e.changes || []) {
    const v = c.value || {};
    for (const s of v.statuses || []) { const p = by(s.recipient_id); if (p && RANK[s.status] && !['replied', 'booked'].includes(p.status) && RANK[s.status] > (RANK[p.status] || 0)) p.status = s.status; }
    for (const m of v.messages || []) {
      const p = by(m.from); if (!p || out.length >= MAX_SEND) continue;
      const t = String((m.text && m.text.body) || (m.button && m.button.text) || '').trim(); let txt;
      if (/^(stop|unsubscribe|बंद|थांबवा|रोको)/i.test(t)) { p.optout = true; p.status = 'optout'; txt = STOP[p.lang]; }
      else { if (p.status !== 'booked') p.status = 'replied'; txt = YES[p.lang](p.name, set.bookingLink, set.clinicPhone); }
      out.push({ messaging_product: 'whatsapp', to: p.phone, type: 'text', text: { body: txt } });
    }
  }
  await save(env, d); await Promise.all(out.map(o => send(env, o)));
}


/* ---- Aditi inbox: voice-agent leads wait here until the receptionist reviews them (auto-purged after 14 days) ---- */
const INBOX = 'inbox', INBOX_MAX = 100, INBOX_TTL = 14 * 864e5;
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
async function inboxLoad(env) { const now = Date.now(), l = (await env.DD_KV.get(INBOX, 'json')) || []; return l.filter(i => now - i.t < INBOX_TTL); }
async function inboxRoute(req, env, sub, ctx) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method === 'GET' && sub === '') return J({ ok: true, items: await inboxLoad(env) });
  if (req.method !== 'POST') return J({ ok: false }, 405);
  if (Number(req.headers.get('content-length') || 0) > 4000) return J({ ok: false, error: 'too large' }, 413);
  let b; try { b = await req.json(); } catch (e) { return J({ ok: false }, 400); }
  if (sub === '/ack') {
    const ids = Array.isArray(b && b.ids) ? b.ids.map(String).slice(0, 50) : [];
    const l = (await inboxLoad(env)).filter(i => !ids.includes(i.id)); await env.DD_KV.put(INBOX, JSON.stringify(l)); return J({ ok: true });
  }
  if (sub !== '') return J({ ok: false }, 404);
  const phone = String((b && b.phone) || '').replace(/\D/g, '').slice(-10);
  if (!/^[6-9]\d{9}$/.test(phone)) return J({ ok: false, error: 'invalid phone' }, 400);
  const l = await inboxLoad(env), slot = b.slot === 'am' || b.slot === 'pm' ? b.slot : '', outcome = clip(b.outcome, 20) || 'callback';
  if (l.some(i => i.phone === phone && i.slot === slot && i.outcome === outcome && Date.now() - i.t < 600000)) return J({ ok: true, duplicate: true });   // same call delivered twice
  const it = { id: crypto.randomUUID(), t: Date.now(), name: clip(b.name, 40) || 'Not given', phone, reason: clip(b.reason, 90) || 'Not given', slot, outcome, lang: ['en', 'mr', 'hi'].includes(b.lang) ? b.lang : 'en', urgent: b.urgent === true || b.safety === true || outcome === 'emergency' }; l.push(it);
  await env.DD_KV.put(INBOX, JSON.stringify(l.slice(-INBOX_MAX)));
  if (ctx && tgReady(env)) ctx.waitUntil(leadSend(env, it, leadHead(it)).then(res => { if (res !== 'ok') console.log('alert: Telegram failed: ' + res); }));
  return J({ ok: true });
}

/* ---- Telegram (Stage 1, free) ----
   Secrets: TG_TOKEN (from @BotFather), TG_CHAT (owner's chat id), TG_SECRET (20+ letters/digits you invent; checked on every button press).
   A new Aditi request goes to the owner at once with Confirm / Decline buttons. If it is still undecided after NUDGE_MIN minutes it is sent once more as a reminder.
   Confirm / Decline only record the decision on the request; the receptionist still taps Create appointment on the Dashboard (appointments live in her browser). */
const SLOT_LBL = { am: '11:00 AM', pm: '4:00 PM' };
const tgReady = env => !!(env.TG_TOKEN && env.TG_CHAT);
async function tgCall(env, method, body) {
  const clean = x => String(x || '').split(env.TG_TOKEN).join('***').slice(0, 120);
  try {
    const r = await fetch('https://api.telegram.org/bot' + env.TG_TOKEN + '/' + method, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) return 'ok';
    const j = await r.json().catch(() => ({}));
    return 'HTTP ' + r.status + (j.description ? ': ' + clean(j.description) : '');
  } catch (e) { return 'fetch failed: ' + clean(e && e.message); }
}
function leadText(i, head) {   // plain text only (no parse_mode), so nothing a caller says can inject markup
  const day = new Date(i.t + 864e5).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });
  return head + '\n\n👤 ' + i.name + '\n🦷 ' + i.reason + '\n' + (SLOT_LBL[i.slot] ? '📅 ' + day + '\n🕒 ' + SLOT_LBL[i.slot] : '📞 No time chosen (' + i.outcome + '). Please call the patient.');
}
const leadSend = (env, i, head) => tgCall(env, 'sendMessage', Object.assign({ chat_id: env.TG_CHAT, text: leadText(i, head), disable_web_page_preview: true },
  SLOT_LBL[i.slot] ? { reply_markup: { inline_keyboard: [[{ text: '✅ Confirm', callback_data: 'c:' + i.id }, { text: '❌ Decline', callback_data: 'd:' + i.id }]] } } : {}));
const leadHead = i => i.urgent ? '🚨 URGENT Aditi request' : '🆕 New Aditi request';

async function nudge(env) {   // cron + manual /nudge: reminder for requests still undecided after NUDGE_MIN minutes
  const r = { secrets: tgReady(env), pending: 0, due: 0, sent: 0, telegram: '' };
  if (!r.secrets) { r.telegram = 'TG_TOKEN or TG_CHAT is missing'; return r; }
  const now = Date.now(), wait = (Number(env.NUDGE_MIN) || 15) * 60000, all = await inboxLoad(env);
  const due = all.filter(i => !i.nudged && !i.decision && now - i.t >= wait); r.pending = all.length; r.due = due.length;
  const done = [];
  for (const i of due.slice(0, 5)) {
    const res = await leadSend(env, i, (i.urgent ? '🚨 ' : '') + '⏰ Still waiting (' + Math.round((now - i.t) / 60000) + ' min)');
    if (res === 'ok') done.push(i.id); else { r.telegram = res; console.log('nudge: Telegram failed: ' + res); }
  }
  if (done.length) {
    const l = await inboxLoad(env);   // re-read so a Done/Create tapped meanwhile is not brought back
    l.forEach(i => { if (done.includes(i.id)) i.nudged = now; });
    await env.DD_KV.put(INBOX, JSON.stringify(l)); r.sent = done.length; if (!r.telegram) r.telegram = 'ok';
    console.log('nudge: reminder sent for ' + r.sent + ' request(s)');
  }
  return r;
}

async function tgUpdate(env, b) {   // owner pressed Confirm / Decline
  const q = b && b.callback_query, msg = q && q.message;
  if (!msg || !msg.chat) { console.log('tg: update ignored (not a button press)'); return; }
  if (String(msg.chat.id) !== String(env.TG_CHAT)) { console.log('tg: ignored, chat id does not match TG_CHAT (lengths ' + String(msg.chat.id).length + ' vs ' + String(env.TG_CHAT).length + ')'); return; }
  const m = /^([cd]):([0-9a-f-]{36})$/.exec(String(q.data || '')); if (!m) { console.log('tg: ignored, unexpected button data'); return; }
  const l = await inboxLoad(env), it = l.find(i => i.id === m[2]);
  let toast, tail;
  if (!it) { console.log('tg: lead not found in inbox (already handled, or KV not caught up yet)'); toast = tail = 'ℹ️ Already handled in DentalDesk'; }
  else {
    const fresh = !it.decision;
    if (fresh) { it.decision = m[1] === 'c' ? 'confirmed' : 'declined'; it.decidedAt = Date.now(); await env.DD_KV.put(INBOX, JSON.stringify(l)); console.log('tg: ' + it.decision + ' recorded'); }
    tail = it.decision === 'confirmed' ? '✅ Confirmed. The receptionist will create the appointment.' : '❌ Declined. The receptionist will inform the patient.';
    toast = fresh ? tail : 'Already ' + it.decision;
  }
  const ans = await tgCall(env, 'answerCallbackQuery', { callback_query_id: q.id, text: toast.slice(0, 190) });
  const ed = await tgCall(env, 'editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, text: String(msg.text || '') + '\n\n' + tail, reply_markup: { inline_keyboard: [] } });
  if (ans !== 'ok' || ed !== 'ok') console.log('tg: reply to Telegram failed (answer: ' + ans + ', edit: ' + ed + ')');
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (env.API_KEY && env.API_KEY.length >= 16 && u.pathname === '/dd/' + env.API_KEY) {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (req.method === 'GET') { const d = await load(env); return J({ patients: Object.values(d.patients).map(p => ({ id: p.id, status: p.optout ? 'optout' : p.status, step: p.step || 0 })) }); }
      if (req.method === 'POST') {
        if (Number(req.headers.get('content-length') || 0) > 500000) return J({ ok: false }, 413);
        let b; try { b = await req.json(); } catch (e) { return J({ ok: false }, 400); }
        return b && b.type === 'ping' ? J({ ok: true }) : sync(env, b);
      }
    }
    if (env.API_KEY && env.API_KEY.length >= 16 && u.pathname === '/dd/' + env.API_KEY + '/app') {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (req.method === 'GET') return appGet(env);
      if (req.method === 'POST') {
        if (Number(req.headers.get('content-length') || 0) > APP_LIMIT) return J({ ok: false, error: 'too large' }, 413);
        let b; try { b = await req.json(); } catch (e) { return J({ ok: false }, 400); }
        return appPut(env, b);
      }
    }
    if (env.API_KEY && env.API_KEY.length >= 16 && (u.pathname === '/dd/' + env.API_KEY + '/inbox' || u.pathname.indexOf('/dd/' + env.API_KEY + '/inbox/') === 0)) return inboxRoute(req, env, u.pathname.slice(('/dd/' + env.API_KEY + '/inbox').length), ctx);
    if (env.API_KEY && env.API_KEY.length >= 16 && u.pathname === '/dd/' + env.API_KEY + '/nudge' && req.method === 'GET') return J(await nudge(env));   // manual run of the same check the cron does
    if (u.pathname === '/tg' && req.method === 'POST') {   // Telegram button presses (webhook, protected by TG_SECRET)
      if (!env.TG_SECRET || env.TG_SECRET.length < 16 || !tgReady(env) || req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.TG_SECRET) {
        console.log('tg: refused (' + (!env.TG_SECRET ? 'TG_SECRET not set' : env.TG_SECRET.length < 16 ? 'TG_SECRET shorter than 16' : !tgReady(env) ? 'TG_TOKEN/TG_CHAT missing' : 'secret header does not match TG_SECRET') + ')');
        return new Response('forbidden', { status: 403 });
      }
      let b; try { b = await req.json(); } catch (e) { return new Response('ok'); }
      ctx.waitUntil(tgUpdate(env, b).catch(e => console.log('tg update error: ' + String((e && e.message) || e).slice(0, 120)))); return new Response('ok');
    }
    if (u.pathname === '/meta') {
      if (req.method === 'GET') { const q = u.searchParams; return q.get('hub.mode') === 'subscribe' && env.VERIFY_TOKEN && q.get('hub.verify_token') === env.VERIFY_TOKEN ? new Response(q.get('hub.challenge') || '') : new Response('forbidden', { status: 403 }); }
      if (req.method === 'POST') {
        const raw = await req.text();
        if (!(await okSig(raw, req.headers.get('X-Hub-Signature-256'), env.APP_SECRET))) return new Response('forbidden', { status: 403 });
        let b; try { b = JSON.parse(raw); } catch (e) { return new Response('ok'); }
        ctx.waitUntil(events(env, b)); return new Response('ok');
      }
    }
    return new Response('Not found', { status: 404 });
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(Promise.all([remind(env).catch(() => 0), nudge(env).catch(e => console.log('nudge error: ' + String((e && e.message) || e).slice(0, 120)))])); }
};
