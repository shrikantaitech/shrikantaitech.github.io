'use strict';
/** Delivers a call outcome to the clinic via Telegram (+ optional webhook), same message shape and same "only say sent if it actually sent" rule as ../../worker/worker.js's deliver(). */

async function timed(url, init, ms) {
  const ctl = new AbortController(); const id = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, Object.assign({ signal: ctl.signal }, init)); } finally { clearTimeout(id); }
}

async function deliverLead(cfg, client, clientId, lead) {
  const urgent = lead.outcome === 'emergency' || lead.safety;
  const msg = [
    (urgent ? '🚨 URGENT call back now' : '📞 New call lead') + ' (' + (client.name || clientId) + ', ' + lead.direction + ' call)',
    'Name: ' + lead.name, 'Phone: ' + lead.phone, 'Reason: ' + lead.reason,
    'Outcome: ' + lead.outcome + (lead.slot ? ' (' + lead.slot + ', not yet confirmed)' : ''),
    'WhatsApp: https://wa.me/91' + lead.phone, 'Language: ' + lead.lang, 'Please confirm with the caller.'
  ].join('\n');
  let ok = false;
  if (client.chat && cfg.telegramBotToken) {
    try {
      const r = await timed('https://api.telegram.org/bot' + cfg.telegramBotToken + '/sendMessage', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: client.chat, text: msg, disable_web_page_preview: true })
      }, 6000);
      ok = r.ok;
    } catch (e) { /* network error: ok stays false, caller must be told delivery failed */ }
  }
  const hook = client.webhook || (client.webhookEnv && process.env[client.webhookEnv]);
  if (hook && /^https:\/\//.test(hook)) {
    try {
      const r = await timed(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ client: clientId, urgent, text: msg }, lead)) }, 6000);
      ok = ok || r.ok;
    } catch (e) {}
  }
  return ok;
}

module.exports = { deliverLead };
