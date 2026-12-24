// Only demo calls go through the existing, budgeted proxy. No client-side API key.
(function (root) {
  'use strict';
  const endpoint = 'https://aditi-llm.shrikantai-dd.workers.dev/sarvam/';
  const AudioEngine = root.AudioContext || root.webkitAudioContext;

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
      await ctx.audioWorklet.addModule('./mic-frames.js?v=1');
      if (this.closed) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {channelCount:1, echoCancellation:true, noiseSuppression:true, autoGainControl:true}
      });
      if (this.closed) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      const mic = ctx.createMediaStreamSource(stream);
      this.node = new AudioWorkletNode(ctx, 'aditi-mic');
      this.node.port.onmessage = e => this.frame(e.data);
      mic.connect(this.node).connect(ctx.destination);
      this.canInterrupt = stream.getAudioTracks()[0].getSettings?.().echoCancellation === true;
    }

    reset() {
      this.frames = [];
      this.heard = false;
      this.loud = this.quiet = 0;
      this.noise = .003;
    }
    pause() {
      clearTimeout(this.idle);
      this.turn = null;
      this.reset();
    }
    listen(turn) {
      this.pause();
      this.turn = turn;
      if (!turn.interrupt) this.idle = setTimeout(() => {
        this.pause();
        turn.silence();
      }, 15000);
    }
    frame(samples) {
      const turn = this.turn;
      if (!turn) return;
      let sum = 0;
      for (const v of samples) sum += v * v;
      const rms = Math.sqrt(sum / samples.length);
      const gate = Math.max(turn.interrupt ? .042 : .009, this.noise * 2.6);
      this.frames.push(samples);
      if (!this.heard) {
        // Include a little before the first syllable to keep soft consonants.
        if (this.frames.length > 11) this.frames.shift();
        this.loud = rms > gate ? this.loud + 1 : 0;
        if (!this.loud) this.noise = Math.min(.012, .92 * this.noise + .08 * rms);
        if (this.loud < (turn.interrupt ? 6 : 3)) return;
        this.heard = true;
        clearTimeout(this.idle);
        turn.start();
        turn.interrupt = false;
      }
      this.quiet = rms < Math.max(.006, this.noise * 1.6) ? this.quiet + 1 : 0;
      // Longer pause for grouped digits. Bound each recording even in a noisy room.
      if (this.quiet >= (turn.phone ? 36 : 21) || this.frames.length >= 500) {
        const clip = wav(this.frames.slice(0, this.frames.length - Math.max(0, this.quiet - 6)));
        this.pause();
        turn.complete(clip);
      }
    }

    async post(path, body) {
      const control = new AbortController();
      const headers = {'X-Client':'demo'};
      if (typeof body === 'string') headers['Content-Type'] = 'application/json';
      this.pending.add(control);
      const timer = setTimeout(() => control.abort(), 8500);
      try {
        const response = await fetch(endpoint + path, {method:'POST', headers, body,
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

    async transcribe(clip, language) {
      const form = new FormData();
      form.append('file', clip, 'speech.wav');
      form.append('model', 'saaras:v4');
      form.append('mode', 'transcribe');
      form.append('language_code', language);
      const result = await this.post('speech-to-text', form);
      return {text:String(result.transcript || '').trim(), lang:(result.language_code || '').slice(0,2)};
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
