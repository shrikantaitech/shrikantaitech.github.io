'use strict';
/** All configuration is environment variables + one clients.json file (mirrors CLIENTS in ../../worker/wrangler.toml). */
const fs = require('fs');
const path = require('path');

// Tiny built-in .env loader (KEY=VALUE per line, # comments, optional quotes)
// so this project needs one less npm dependency. Does not override a
// variable the environment already set (same convention as the dotenv package).
function loadDotEnv(file) {
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return; }
  text.split('\n').forEach(line => {
    const l = line.trim();
    if (!l || l.startsWith('#')) return;
    const i = l.indexOf('='); if (i < 0) return;
    const key = l.slice(0, i).trim();
    let val = l.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!(key in process.env)) process.env[key] = val;
  });
}
loadDotEnv(path.join(__dirname, '..', '.env'));

function num(v, d) { const n = Number(v); return Number.isFinite(n) && v !== '' && v != null ? n : d; }

function loadClients(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { console.warn('[config] could not read', file, '-', e.message, '- no clinics configured'); return {}; }
}

const CLIENTS_FILE = process.env.CLIENTS_FILE || path.join(__dirname, '..', 'clients.json');

const config = {
  // Sarvam / Gemini (bridge holds these directly - it is a backend service, not a browser)
  sarvamApiKey: process.env.SARVAM_API_KEY || '',
  sarvamModel: process.env.SARVAM_MODEL || 'sarvam-105b-conversations',
  sarvamTimeoutMs: num(process.env.SARVAM_TIMEOUT_MS, 7000),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiTimeoutMs: num(process.env.GEMINI_TIMEOUT_MS, 8000),
  llmFirst: process.env.LLM_FIRST || 'sarvam',
  ttsMode: process.env.TTS_MODE || 'v4',
  sttSilenceMs: num(process.env.STT_SILENCE_MS, 700),

  // Telegram lead delivery, same as worker.js's deliver()
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',

  // AudioSocket (Asterisk connects here)
  audiosocketHost: process.env.AUDIOSOCKET_HOST || '0.0.0.0',
  audiosocketPort: num(process.env.AUDIOSOCKET_PORT, 40122),
  audioSampleRate: num(process.env.AUDIO_SAMPLE_RATE, 8000), // match the dialplan's AUDIOSOCKET_CODEC; 8000 = narrowband slin

  // HTTP API (outbound call trigger, health check)
  httpPort: num(process.env.HTTP_PORT, 8088),
  httpAuthToken: process.env.HTTP_AUTH_TOKEN || '',

  // Asterisk Manager Interface (for outbound Originate)
  amiHost: process.env.AMI_HOST || '127.0.0.1',
  amiPort: num(process.env.AMI_PORT, 5038),
  amiUser: process.env.AMI_USER || '',
  amiPass: process.env.AMI_PASS || '',
  amiOutboundContext: process.env.AMI_OUTBOUND_CONTEXT || 'aditi-outbound',
  amiTrunkChannelTemplate: process.env.AMI_TRUNK_CHANNEL_TEMPLATE || 'PJSIP/{number}@trunk',

  // cost guard, same formulas/defaults as worker.js
  globalDailyPaise: num(process.env.GLOBAL_DAILY_PAISE, 5000),
  costTtsPerChar: num(process.env.COST_TTS_PER_CHAR, 0.3),
  costSttPerSec: num(process.env.COST_STT_PER_SEC, 1),
  costLlmPerReq: num(process.env.COST_LLM_PER_REQ, 1.5),
  kill: String(process.env.KILL || '0') === '1',
  budgetFile: process.env.BUDGET_FILE || path.join(__dirname, '..', 'data', 'budget.json'),

  clientsFile: CLIENTS_FILE,
  clients: loadClients(CLIENTS_FILE)
};

module.exports = { config, loadClients, num };
