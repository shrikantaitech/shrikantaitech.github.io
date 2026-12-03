'use strict';
/**
 * Chat completion with Sarvam first and Gemini as a fallback — same order
 * and same prompt contract as ../../worker/worker.js's geminiFallback() and
 * demo.js's callLLM(), ported to run server-side instead of through the
 * Cloudflare Worker (the bridge holds its own keys).
 */

const SARVAM_CHAT = 'https://api.sarvam.ai/v1/chat/completions';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

async function timed(url, init, ms) {
  const ctl = new AbortController(); const id = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, Object.assign({ signal: ctl.signal }, init)); } finally { clearTimeout(id); }
}

async function sarvamChat(cfg, system, turns) {
  const res = await timed(SARVAM_CHAT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': cfg.sarvamApiKey },
    body: JSON.stringify({ model: cfg.sarvamModel || 'sarvam-105b-conversations', messages: [{ role: 'system', content: system }].concat(turns), max_tokens: 320, temperature: 0.3, stream: false })
  }, cfg.sarvamTimeoutMs || 7000);
  if (!res.ok) { const err = new Error('sarvam llm http ' + res.status); err.status = res.status; throw err; }
  const d = await res.json();
  const c = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
  if (!c) throw new Error('sarvam chat returned no content');
  return c;
}

async function geminiChat(cfg, system, turns) {
  if (!cfg.geminiApiKey) throw new Error('no gemini key configured');
  const contents = turns.filter(m => m.role === 'user' || m.role === 'assistant').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  while (contents.length && contents[0].role === 'model') contents.shift();
  if (!contents.length) throw new Error('no turns for gemini');
  const gen = { maxOutputTokens: 600 };
  if (/Return ONLY a JSON/i.test(system)) gen.responseMimeType = 'application/json';
  const res = await timed(GEMINI_BASE + encodeURIComponent(cfg.geminiModel || 'gemini-3.5-flash-lite') + ':generateContent', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.geminiApiKey },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: gen })
  }, cfg.geminiTimeoutMs || 8000);
  if (!res.ok) { const err = new Error('gemini http ' + res.status); err.status = res.status; throw err; }
  const j = await res.json();
  const parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
  const text = Array.isArray(parts) ? parts.map(p => (p && p.text) || '').join('') : '';
  if (!text) throw new Error('gemini returned no text');
  return text;
}

/** Returns an async (system, turns) => string function bound to this clinic's budget + keys, for flow.js's handleUtterance(). */
function makeLlmClient(cfg, budget, clientId, monthlyCapPaise) {
  return async function llm(system, turns) {
    if (!budget.allow('llm', '', clientId, monthlyCapPaise)) { const e = new Error('budget exceeded'); e.budget = true; throw e; }
    const order = cfg.llmFirst === 'gemini' && cfg.geminiApiKey ? ['gemini', 'sarvam'] : ['sarvam', 'gemini'];
    let lastErr = null;
    for (const which of order) {
      try { return which === 'gemini' ? await geminiChat(cfg, system, turns) : await sarvamChat(cfg, system, turns); }
      catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('no LLM available');
  };
}

module.exports = { sarvamChat, geminiChat, makeLlmClient };
