'use strict';
/** Small, dependency-free PCM helpers shared by stt.js, tts.js and call-session.js. */

/** Linear resampler for mono 16-bit PCM (good enough for speech; same technique demo.js uses for mic audio). */
function resamplePCM16(buf, fromRate, toRate) {
  if (fromRate === toRate) return buf;
  const inSamples = buf.length / 2, ratio = fromRate / toRate, outSamples = Math.floor(inSamples / ratio);
  const out = Buffer.alloc(outSamples * 2);
  for (let i = 0; i < outSamples; i++) {
    const a = Math.floor(i * ratio), b = Math.min(inSamples, Math.max(a + 1, Math.floor((i + 1) * ratio)));
    let sum = 0, n = 0;
    for (let j = a; j < b; j++) { sum += buf.readInt16LE(j * 2); n++; }
    const v = n ? Math.round(sum / n) : 0;
    out.writeInt16LE(Math.max(-32768, Math.min(32767, v)), i * 2);
  }
  return out;
}

/** RMS energy of a 16-bit PCM buffer, 0..1 roughly, for a simple voice-activity gate (mirrors demo.js's vadTimer). */
function rms(buf) {
  if (!buf.length) return 0;
  let sum = 0; const n = buf.length / 2;
  for (let i = 0; i < n; i++) { const s = buf.readInt16LE(i * 2) / 32768; sum += s * s; }
  return Math.sqrt(sum / n);
}

/** Pulls fixed-size frames (e.g. 20ms = 320 bytes at 8kHz/16-bit mono) out of a growing buffer for steady AudioSocket playback pacing. */
class Framer {
  constructor(frameBytes) { this.frameBytes = frameBytes; this._buf = Buffer.alloc(0); }
  push(chunk) { this._buf = this._buf.length ? Buffer.concat([this._buf, chunk]) : chunk; }
  pull() {
    const out = [];
    while (this._buf.length >= this.frameBytes) { out.push(this._buf.subarray(0, this.frameBytes)); this._buf = this._buf.subarray(this.frameBytes); }
    return out;
  }
  flushPadded() {
    if (!this._buf.length) return null;
    const pad = Buffer.alloc(this.frameBytes - this._buf.length);
    const frame = Buffer.concat([this._buf, pad]); this._buf = Buffer.alloc(0); return frame;
  }
}

module.exports = { resamplePCM16, rms, Framer };
