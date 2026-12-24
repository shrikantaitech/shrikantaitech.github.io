// Only demo calls go through the existing, budgeted proxy. No client-side API key.
(function (root) {
  'use strict';
  const settings = document.currentScript.dataset;
  const endpoint = settings.base;
  const AudioEngine = root.AudioContext || root.webkitAudioContext;

  // WebRTC VAD runs on-device. Export names are pinned to @echogarden/fvad-wasm 0.2.0.
  async function detector() {
    const response = await fetch('./vendor/fvad/fvad.wasm');
    if (!response.ok) throw Error('Speech detector unavailable');
    const {instance} = await WebAssembly.instantiate(await response.arrayBuffer(), {
      a: {a() { throw Error('VAD assertion'); }, b() { return 0; }}
    });
    const {c:memory, d:init, e:create, f:malloc, j:setMode, k:setRate, l:process} = instance.exports;
    init();
    const vad = create(), ptr = malloc(640 * 2);
    if (!vad || !ptr || setMode(vad, 2) || setRate(vad, 16000)) throw Error('VAD init');
    const input = new Int16Array(memory.buffer, ptr, 640);
    return samples => {
      // Each worklet frame contains two 20 ms windows at 16 kHz.
      for (let i = 0; i < input.length; i++) {
        const start = Math.floor(i * samples.length / 640);
        const end = Math.max(start + 1, Math.floor((i + 1) * samples.length / 640));
        let sum = 0;
        for (let j = start; j < end; j++) sum += samples[j];
        input[i] = Math.max(-1, Math.min(1, sum / (end - start))) * 32767;
      }
      const first = process(vad, ptr, 320), second = process(vad, ptr + 640, 320);
      return first === 1 || second === 1;
    };
  }

  function wav(frames) {
    const length = frames.length * 640 * 2;
    const data = new DataView(new ArrayBuffer(44 + length));
    const label = (offset, str) => [...str].forEach((c, i) => data.setUint8(offset + i, c.charCodeAt(0)));
    label(0, 'RIFF'); data.setUint32(4, length + 36, true); label(8, 'WAVEfmt ');
    data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
    data.setUint32(24, 16000, true); data.setUint32(28, 32000, true);
    data.setUint16(32, 2, true); data.setUint16(34, 16, true);
    label(36, 'data'); data.setUint32(40, length, true);
    let index = 44;
    for (const frame of frames) {
      for (let i = 0; i < 640; i++) {
        const start = Math.floor(i * frame.length / 640);
        const end = Math.max(start + 1, Math.floor((i + 1) * frame.length / 640));
        let sum = 0;
        for (let j = start; j < end; j++) sum += frame[j];
        data.setInt16(index, Math.max(-1, Math.min(1, sum / (end - start))) * 32767, true);
        index += 2;
      }
    }
    return new Blob([data], {type:'audio/wav'});
  }

  class SarvamCall {
    constructor() {
      this.ctx = new AudioEngine();
      this.ctx.resume().catch(() => {});
      this.cache = new Map();
      this.pending = new Set();
      this.reset();
    }

    async open() {
      const ctx = this.ctx;
      if (!ctx.audioWorklet || !navigator.mediaDevices?.getUserMedia) throw Error('unsupported');
      if (!this.detect) {
        [this.detect] = await Promise.all([detector(), ctx.audioWorklet.addModule('./mic-frames.js?v=1')]);
      }
      this.noise = .002;
      if (this.closed) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {channelCount:1, echoCancellation:true, noiseSuppression:true, autoGainControl:false}
      });
      if (this.closed) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      const mic = ctx.createMediaStreamSource(stream);
      this.node = new AudioWorkletNode(ctx, 'aditi-mic');
      this.node.port.onmessage = e => this.frame(e.data);
      mic.connect(this.node).connect(ctx.destination);
    }

    reset() {
      this.frames = [];
      this.recent = [];
      this.heard = false;
      this.voiced = this.quiet = 0;
      this.peak = 0;
      this.low = Infinity;
    }
    pause() {
      this.turn = null;
      this.reset();
    }
    listen(turn) {
      this.pause();
      this.turn = turn;
      // Only a speech segment triggers transcription. Silence stays local for
      // the full call, bounded by End call, mute, pagehide and the 5-minute limit.
    }
    frame(samples) {
      const turn = this.turn;
      if (!turn || this.player) return;
      let sum = 0;
      for (const v of samples) sum += v * v;
      const rms = Math.sqrt(sum / samples.length);
      const speech = this.detect(samples);
      if (!speech && !this.heard) {
        this.noise = .9 * this.noise + .1 * Math.min(.04, rms);
      }
      const voiced = speech && rms > Math.max(.003, this.noise * (this.heard ? 1.35 : 2));
      this.frames.push(samples);
      if (!this.heard) {
        // Keep 480 ms of pre-roll. Reject isolated clicks and short bursts.
        if (this.frames.length > 12) this.frames.shift();
        this.recent.push(voiced ? rms : 0);
        if (this.recent.length > 8) this.recent.shift();
        const levels = this.recent.filter(Boolean);
        if (levels.length < 4) return;
        this.heard = true;
        this.voiced = levels.length;
        this.peak = Math.max(...levels);
        this.low = Math.min(...levels);
        turn.start();
      } else if (voiced) {
        this.voiced++;
        this.peak = Math.max(this.peak, rms);
        this.low = Math.min(this.low, rms);
      }
      this.quiet = voiced ? 0 : this.quiet + 1;
      // Never auto-submit a truncated turn, or split at a short conversational pause.
      if (this.frames.length >= 900) this.finish(true);
      else if (this.quiet >= (turn.phone ? 63 : 45)) this.finish(false);
    }
    finish(truncated = false) {
      const turn = this.turn;
      if (!turn) return;
      const frames = this.frames.slice(0, this.frames.length - Math.max(0, this.quiet - 6));
      const usable = this.heard && this.voiced >= (turn.short ? 4 : 6) && this.peak > this.low * 1.35;
      this.pause();
      if (!usable) turn.unclear();
      else turn.complete(wav(frames), truncated);
    }

    async post(path, body, options = {}) {
      const control = new AbortController();
      const headers = {'X-Client':'demo'};
      if (typeof body === 'string') headers['Content-Type'] = 'application/json';
      this.pending.add(control);
      const timer = setTimeout(() => control.abort(), options.timeout || 8500);
      try {
        const response = await fetch(endpoint + path + (options.query || ''), {method:'POST', headers, body,
          signal:control.signal, credentials:'omit', referrerPolicy:'no-referrer'});
        if (!response.ok) {
          if ([402,429,503].includes(response.status)) this.limited = true;
          throw Error('Voice service unavailable');
        }
        return await response.json();
      } finally {
        clearTimeout(timer);
        this.pending.delete(control);
      }
    }

    async transcribe(clip, language, retry = false) {
      const form = new FormData();
      form.append('file', clip, 'speech.wav');
      // During a rolling upgrade the previous Worker still needs these fields.
      // The new Worker rebuilds the request using only its own configuration.
      form.append('model', settings.legacyModel);
      // Keep English terms in Latin script alongside Hindi and Marathi.
      form.append('mode', settings.legacyMode);
      form.append('language_code', language);
      const result = await this.post('speech-to-text', form, {
        query:retry ? '?recognition=retry' : '?recognition=auto', timeout:Number(settings.recognitionTimeout)
      });
      return {retryable:!retry && result.retryable === true, text:String(result.transcript || '').trim(), lang:(result.language_code || '').slice(0,2)};
    }

    async speak(text, lang, started, finished) {
      const key = lang + '|' + text;
      const generation = this.generation = (this.generation || 0) + 1;
      let buffer = this.cache.get(key);
      if (!buffer) {
        const result = await this.post('text-to-speech', JSON.stringify({
          model:'bulbul:v4-flash', speaker:'ishita_mr_conversational', language_code:lang,
          text, pace:1, output_audio_codec:'mp3', speech_sample_rate:24000
        }));
        const bytes = Uint8Array.from(atob(result.audios[0]), c => c.charCodeAt(0));
        buffer = await this.ctx.decodeAudioData(bytes.buffer);
        if (this.cache.size < 20) this.cache.set(key, buffer);
      }
      if (this.closed || generation !== this.generation) return;
      if (this.ctx.state !== 'running') throw Error('Audio suspended');
      const player = this.player = this.ctx.createBufferSource();
      player.buffer = buffer;
      player.connect(this.ctx.destination);
      player.onended = () => { if (this.player === player) { this.player = null; finished(); } };
      player.start();
      started();
    }

    cancel() {
      this.pending.forEach(control => control.abort());
      this.cancelPlayback();
    }
    cancelPlayback() {
      this.generation = (this.generation || 0) + 1;
      if (this.player) { this.player.onended = null; this.player.stop(); this.player = null; }
    }
    releaseMic() {
      this.pause();
      if (this.node) { this.node.port.onmessage = null; this.node.disconnect(); }
      if (this.stream) this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    close() {
      this.closed = true;
      this.releaseMic();
      this.cancel();
      this.cache.clear();
      this.ctx.close().catch(() => {});
    }
  }
  root.SarvamCall = AudioEngine ? SarvamCall : null;
})(globalThis);
