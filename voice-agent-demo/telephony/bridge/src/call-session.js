'use strict';
/**
 * One phone call, start to finish: wires a single AudioSocket TCP connection
 * to the flow engine (flow.js) and the STT/LLM/TTS clients. This is the
 * server-side equivalent of demo.js's playCall()/startLive()/handleLive() —
 * same conversation logic, different audio plumbing (phone audio instead of
 * mic + speakers).
 *
 * v1 limitation, same as the browser demo's "Not yet" list in README.md:
 * no barge-in — the caller's audio is ignored while Aditi is speaking, so an
 * interruption is not detected until she finishes the current line.
 */
const { FrameParser, encodeAudio, encodeTerminate, TYPE } = require('./audiosocket');
const { resamplePCM16, rms, Framer } = require('./audio-util');
const { RealtimeSTT } = require('./stt');
const { speak, splitSpeech } = require('./tts');
const flow = require('./flow');
const { deliverLead } = require('./lead');

const SILENCE_HANGUP_MS = 15000; // same ballpark as demo.js's miss-count hangup
const MAX_CALL_MS = 6 * 60 * 1000;

class CallSession {
  /**
   * @param {net.Socket} socket raw TCP connection Asterisk opened
   * @param {object} opts
   * @param {object} opts.cfg          global config (src/config.js)
   * @param {object} opts.client       this clinic's entry from clients.json
   * @param {string} opts.clientId
   * @param {object} opts.budget       shared Budget instance
   * @param {(system:string, turns:any[])=>Promise<string>} opts.llm
   * @param {'inbound'|'outbound'} opts.direction
   * @param {object} [opts.outboundMeta] { calleeName, calleePhone, purpose, slot }
   * @param {() => void} [opts.onEnd]
   */
  constructor(socket, opts) {
    this.sock = socket;
    this.cfg = opts.cfg; this.client = opts.client; this.clientId = opts.clientId; this.budget = opts.budget; this.llm = opts.llm;
    this.onEnd = opts.onEnd || (() => {});
    this.rate = this.cfg.audioSampleRate;
    this.frameBytes = Math.round(this.rate * 0.02) * 2; // 20ms frames

    const clinic = flow.makeClinic({ name: this.client.name, nameDevanagari: this.client.nameDevanagari, city: this.client.city });
    this.call = flow.newCall(clinic, {
      direction: opts.direction,
      lang: this.client.defaultLang || 'en',
      calleeName: opts.outboundMeta && opts.outboundMeta.calleeName,
      calleePhone: opts.outboundMeta && opts.outboundMeta.calleePhone
    });
    if (opts.outboundMeta && opts.outboundMeta.slot) this.call.slot = opts.outboundMeta.slot;
    this.purpose = opts.outboundMeta && opts.outboundMeta.purpose;

    this.parser = new FrameParser();
    this.speaking = false;
    this.ended = false;
    this._silenceTimer = null;
    this._lastSttCode = '';
    this._inPcmFramer = new Framer(Math.round(this.rate * 0.02) * 2);

    this.sock.on('data', d => this._onData(d));
    this.sock.on('close', () => this._finish('socket closed'));
    this.sock.on('error', e => { console.warn('[call] socket error', e.message); this._finish('socket error'); });

    this._maxTimer = setTimeout(() => this._finish('max duration'), MAX_CALL_MS);
    this._armSilenceTimeout();
  }

  _armSilenceTimeout() {
    clearTimeout(this._silenceTimer);
    this._silenceTimer = setTimeout(() => this._finish('silence timeout'), SILENCE_HANGUP_MS);
  }

  _onData(chunk) {
    for (const frame of this.parser.push(chunk)) {
      if (frame.type === TYPE.UUID) { this.callUuid = require('./audiosocket').uuidToString(frame.payload); this._start(); }
      else if (frame.type === TYPE.AUDIO) this._onAudioIn(frame.payload);
      else if (frame.type === TYPE.TERMINATE) this._finish('caller hung up');
      else if (frame.type === TYPE.ERROR) console.warn('[call] AudioSocket error frame');
    }
  }

  async _start() {
    if (this.started) return; this.started = true;
    this.stt = new RealtimeSTT({
      apiKey: this.cfg.sarvamApiKey,
      languageCode: this.call.step === 'lang' ? 'auto' : langTag(this.call.lang),
      silenceMs: this.cfg.sttSilenceMs,
      onTranscript: (text, isFinal, code) => this._onTranscript(text, isFinal, code),
      onError: e => console.warn('[call] stt error', e.message)
    });

    if (this.call.direction === 'outbound') {
      await this._say(flow.outboundOpening(this.call, this.purpose));
      this._listen();
    } else {
      await this._say(flow.gateText(this.call.clinic));
      this._listen();
    }
  }

  _onAudioIn(payload) {
    if (this.speaking || this.ended) return; // no barge-in in v1: ignore caller audio while Aditi talks
    this._armSilenceTimeout();
    const pcm16k = this.rate === 16000 ? payload : resamplePCM16(payload, this.rate, 16000);
    if (this.stt) this.stt.feed(pcm16k);
  }

  _onTranscript(text, isFinal, code) {
    if (!isFinal || !text.trim() || this.ended) return;
    this._lastSttCode = code;
    clearTimeout(this._silenceTimer);
    this._handle(text.trim().slice(0, 200)).catch(e => console.warn('[call] handle error', e.message));
  }

  async _handle(text) {
    const r = this.call.step === 'lang'
      ? flow._internal.langGate(this.call, text, this._lastSttCode)
      : await flow.handleUtterance(this.call, text, this.llm, this._lastSttCode);
    if (this.ended) return;
    if (this.stt && r.lg) this.stt.setLanguage(langTag(r.lg));
    else if (this.stt) this.stt.setLanguage(this.call.step === 'lang' ? 'auto' : langTag(this.call.lang));
    await this._say(r.text);
    if (this.ended) return;
    if (r.done) { await this._wrapUp(); this._finish('call complete'); }
    else this._listen();
  }

  _listen() { this._armSilenceTimeout(); }

  async _say(text) {
    this.speaking = true;
    try {
      const parts = splitSpeech(text);
      for (const part of parts) {
        if (this.ended) return;
        if (!this.budget.allow('tts', part, this.clientId, this.client.capPaise || 22200)) { console.warn('[call] tts budget exceeded, ending call politely'); break; }
        const pcm = await speak(this.cfg, part, 'ai', this.call.lang, this.rate);
        await this._play(pcm);
      }
    } catch (e) {
      console.warn('[call] tts failed:', e.message);
    } finally {
      this.speaking = false;
    }
  }

  _play(pcm) {
    return new Promise(resolve => {
      const framer = new Framer(this.frameBytes);
      framer.push(pcm);
      const frames = framer.pull();
      const tail = framer.flushPadded(); if (tail) frames.push(tail);
      let i = 0;
      const tick = () => {
        if (this.ended || i >= frames.length) return resolve();
        try { this.sock.write(encodeAudio(frames[i++])); } catch (e) { return resolve(); }
        setTimeout(tick, 20); // pace at real time (20ms/frame) so Asterisk's jitter buffer stays happy
      };
      tick();
    });
  }

  async _wrapUp() {
    if (!this.call.phone) { this.call.delivery = 'demo'; return; }
    try {
      const ok = await deliverLead(this.cfg, this.client, this.clientId, flow.toLead(this.call));
      this.call.delivery = ok ? 'sent' : 'failed';
      if (!ok) console.warn('[call] lead NOT delivered for', this.clientId, '- call back manually:', this.call.phone);
    } catch (e) { this.call.delivery = 'failed'; }
  }

  _finish(reason) {
    if (this.ended) return; this.ended = true;
    clearTimeout(this._silenceTimer); clearTimeout(this._maxTimer);
    if (this.stt) { this.stt.end(); this.stt.close(); }
    try { this.sock.write(encodeTerminate()); } catch (e) {}
    try { this.sock.end(); } catch (e) {}
    console.log('[call]', this.clientId, this.call.direction, this.callUuid || '(no uuid)', 'ended:', reason, 'outcome:', this.call.outcome || 'none', 'delivery:', this.call.delivery || 'n/a');
    this.onEnd(reason);
  }
}

function langTag(l) { return { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' }[l] || 'en-IN'; }

module.exports = { CallSession };
