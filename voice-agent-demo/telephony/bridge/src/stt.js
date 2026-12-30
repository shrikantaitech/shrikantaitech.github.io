'use strict';
/**
 * Streaming speech-to-text for a live phone call: the bridge opens its own
 * WebSocket straight to Sarvam's realtime STT (same saaras:v4 endpoint that
 * ../../worker/worker.js proxies for the browser demo's /stt-live). Because
 * this runs server-side it can hold the Sarvam key directly (never exposed
 * to a caller) instead of going through the Cloudflare Worker.
 *
 * Call audio arrives from AudioSocket as 8kHz 16-bit PCM; Sarvam realtime STT
 * wants 16kHz, so callers of `feed()` should upsample first (see audio-util's
 * resamplePCM16, wired up in call-session.js).
 */
const WebSocket = require('ws');

const ENDPOINT = 'wss://api.sarvam.ai/speech-to-text-realtime/ws';

class RealtimeSTT {
  /**
   * @param {object} opts
   * @param {string} opts.apiKey
   * @param {string} [opts.languageCode] 'en-IN' | 'hi-IN' | 'mr-IN' | 'auto'
   * @param {number} [opts.silenceMs] end-of-turn silence, matches worker.js's STT_SILENCE_MS default
   * @param {(text:string, isFinal:boolean, languageCode:string)=>void} opts.onTranscript
   * @param {(err:Error)=>void} opts.onError
   */
  constructor(opts) {
    this.apiKey = opts.apiKey;
    this.languageCode = opts.languageCode || 'auto';
    this.silenceMs = opts.silenceMs || 700;
    this.onTranscript = opts.onTranscript || (() => {});
    this.onError = opts.onError || (() => {});
    this.ready = false;
    this._queue = [];
    this._connect();
  }
  _connect() {
    const q = new URLSearchParams({ language_code: this.languageCode, model: 'saaras:v4', stream_type: 'fast', silence_duration_ms: String(this.silenceMs), sample_rate: '16000', encoding: 'linear16' });
    this.ws = new WebSocket(ENDPOINT + '?' + q, { handshakeTimeout: 7000, headers: { 'api-subscription-key': this.apiKey } });
    this.ws.on('open', () => { this.ready = true; this._queue.splice(0).forEach(b => this.ws.send(b)); });
    this.ws.on('message', raw => {
      let m; try { m = JSON.parse(raw.toString()); } catch (e) { return; }
      if (m.event === 'error') return this.onError(new Error('sarvam stt: ' + (m.code || 'error')));
      if (m.event === 'transcript.partial') return this.onTranscript(String(m.text || ''), false, m.language_code || '');
      if (m.event === 'transcript.final') return this.onTranscript(String(m.text || ''), true, m.language_code || '');
    });
    this.ws.on('error', e => this.onError(e));
    this.ws.on('close', () => { this.ready = false; });
  }
  /** pcm16: 16kHz, 16-bit, mono, little-endian. */
  feed(pcm16) {
    const msg = JSON.stringify({ event: 'audio_input', audio: pcm16.toString('base64') });
    if (this.ready && this.ws.readyState === WebSocket.OPEN) this.ws.send(msg); else if (this._queue.length < 200) this._queue.push(msg); else this.onError(new Error('STT unavailable'));
  }
  setLanguage(code) {
    this.languageCode = code;
    if (this.ready) try { this.ws.send(JSON.stringify({ event: 'config.update', language_code: code })); } catch (e) {}
  }
  end() { try { if (this.ready) this.ws.send(JSON.stringify({ event: 'end' })); } catch (e) {} }
  close() { try { this.ws.close(); } catch (e) {} }
}

module.exports = { RealtimeSTT };
