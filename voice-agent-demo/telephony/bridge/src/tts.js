'use strict';
/**
 * Text-to-speech for a live call: Sarvam TTS (same bulbul:v4-flash personas
 * demo.js uses, TTS_V4/TTS_V3 there) over REST, decoded from mp3 to raw PCM
 * with ffmpeg (a separate process — see telephony/README.md for the one
 * system dependency this adds) so it can be framed straight onto the
 * AudioSocket connection.
 */
const { spawn } = require('child_process');

const TTS_V4 = { en: ['simran_en_customer', 'dev_en_conversational'], hi: ['ritu_hi_customer', 'rahul_hi_conversational'], mr: ['ishita_mr_conversational', 'nilesh_mr_conversation'] };
const TTS_V3 = ['priya', 'rahul'];
const LANG_TAG = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' };

async function fetchTtsMp3(cfg, text, role, lang, mode) {
  const i = role === 'ai' ? 0 : 1;
  const body = { text: text.slice(0, 2400), language_code: LANG_TAG[lang] || 'en-IN' };
  if (mode === 'v4') { body.model = 'bulbul:v4-flash'; body.speaker = TTS_V4[lang][i]; }
  else { body.model = 'bulbul:v3'; body.speaker = TTS_V3[i]; }
  if (mode !== 'min') { body.pace = 1.0; body.output_audio_codec = 'mp3'; body.speech_sample_rate = 24000; }
  const res = await fetch('https://api.sarvam.ai/text-to-speech', { signal: AbortSignal.timeout(9000), method: 'POST', headers: { 'Content-Type': 'application/json', 'api-subscription-key': cfg.sarvamApiKey }, body: JSON.stringify(body) });
  if (!res.ok) { const err = new Error('sarvam tts http ' + res.status); err.status = res.status; throw err; }
  const d = await res.json();
  const b64 = d.audios && d.audios[0];
  if (!b64) throw new Error('sarvam tts returned no audio');
  return Buffer.from(b64, 'base64');
}

/** Decodes an mp3 (or wav) Buffer to raw mono 16-bit PCM at `rate` Hz, using ffmpeg. */
function decodeToPCM(input, rate) {
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-f', 's16le', '-ac', '1', '-ar', String(rate), 'pipe:1']);
    const chunks = []; let errOut = '';
    ff.stdout.on('data', c => chunks.push(c));
    ff.stderr.on('data', c => { errOut += c.toString(); });
    ff.on('error', reject);
    ff.on('close', code => code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error('ffmpeg exited ' + code + ': ' + errOut.slice(0, 300))));
    ff.stdin.on('error', reject);
    ff.stdin.write(input); ff.stdin.end();
  });
}

/** Text -> PCM at `rate` Hz (match the AudioSocket channel's sample rate, usually 8000). Falls back v4 -> v3 -> min like demo.js's ttsFetch on a 400/422. */
async function speak(cfg, text, role, lang, rate) {
  let mode = cfg.ttsMode || 'v4';
  for (;;) {
    try {
      const mp3 = await fetchTtsMp3(cfg, text, role, lang, mode);
      return await decodeToPCM(mp3, rate);
    } catch (e) {
      if ((e.status === 400 || e.status === 422) && mode !== 'min') { mode = mode === 'v4' ? 'v3' : 'min'; continue; }
      throw e;
    }
  }
}

/** Splits long replies into up to 3 chunks so the first can start playing while later ones are still generating (same idea as demo.js's splitSpeech). */
function splitSpeech(t) {
  const parts = String(t).match(/[^.!?।?]+[.!?।?]*["')\]]*\s*|\S+$/g) || [t];
  const out = [];
  parts.forEach(x => { x = x.trim(); if (!x) return; if (out.length && (out[out.length - 1].length < 25 || x.length < 12)) out[out.length - 1] += ' ' + x; else out.push(x); });
  while (out.length > 3) out[out.length - 2] += ' ' + out.pop();
  return out.length ? out : [t];
}

module.exports = { speak, splitSpeech, decodeToPCM, fetchTtsMp3 };
