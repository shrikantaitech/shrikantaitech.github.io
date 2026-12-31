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

  function encode(frames, header) {
    const length = frames.length * 640 * 2;
    const data = new DataView(new ArrayBuffer((header ? 44 : 0) + length));
    if (header) {
      const label = (offset, str) => [...str].forEach((c, i) => data.setUint8(offset + i, c.charCodeAt(0)));
      label(0, 'RIFF'); data.setUint32(4, length + 36, true); label(8, 'WAVEfmt ');
      data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
      data.setUint32(24, 16000, true); data.setUint32(28, 32000, true);
      data.setUint16(32, 2, true); data.setUint16(34, 16, true);
      label(36, 'data'); data.setUint32(40, length, true);
    }
    let index = header ? 44 : 0;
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
    return data.buffer;
  }

  // Each socket owns exactly one local utterance. A server VAD can finalize
  // several segments while the caller pauses. Only the local turn boundary
  // plus a drained stream can advance the conversation.
  class LiveTurn {
    constructor(owner, turn) {
      this.owner = owner;
      this.turn = turn;
      this.results = new Map();
      this.sent = 0;
      this.result = new Promise(resolve => { this.resolve = resolve; });
      const url = new URL('/stt-live', endpoint);
      url.protocol = 'wss:';
      url.search = new URLSearchParams({ k:'demo', l:'auto', mode:settings.legacyMode });
      const ws = this.socket = new root.WebSocket(url);
      this.timer = setTimeout(() => this.fail(), Number(settings.connectTimeout));
      ws.onopen = () => {
        clearTimeout(this.timer);
        this.pump(true);
      };
      ws.onmessage = event => {
        try { this.message(JSON.parse(event.data)); } catch { this.fail(); }
      };
      ws.onerror = ws.onclose = () => this.fail();
    }
    message(m) {
      if (m.event === 'error') {
        if (m.code === 'cap') this.owner.limited = true;
        this.fail();
      } else if (m.event === 'transcript.partial') {
        this.partial = !!m.text?.trim();
        if (!this.ending && this.partial) this.turn.preview?.(m.text);
      } else if (m.event === 'transcript.final') {
        const lang = (m.language || '').split('-')[0].toLowerCase();
        const text = m.text?.trim();
        if (!text || !/[\p{L}\p{N}]/u.test(text) || (lang && !['en','hi','mr'].includes(lang))) {
          this.stop();
          return;
        }
        this.results.set(m.utterance_idx ?? this.results.size, {text, lang});
        this.partial = false;
      } else if (m.event === 'session.end') {
        if (!this.ending || this.partial || !this.results.size) return this.stop();
        const parts = [...this.results.entries()].sort(([a],[b]) => a-b).map(([,v]) => v);
        this.stop({text:parts.map(v => v.text).join(' '), lang:parts[0].lang, streamed:true});
      }
    }
    pump(force = false) {
      const ws = this.socket;
      if (this.done || ws.readyState !== 1) return;
      try {
        const frames = this.owner.frames;
        if (ws.bufferedAmount > 128000) return this.fail();
        while (frames.length - this.sent >= (force ? 1 : 4)) {
          // At most 12.8 KB of PCM, below the proxy's 32 KB JSON limit.
          const chunk = frames.slice(this.sent, this.sent + 10);
          const bytes = new Uint8Array(encode(chunk, false));
          ws.send(JSON.stringify({event:'audio_input', audio:btoa(String.fromCharCode(...bytes))}));
          this.sent += chunk.length;
        }
        if (this.ending) ws.send(JSON.stringify({event:'end'}));
      } catch { this.fail(); }
    }
    finish() {
      if (!this.done) {
        this.ending = true;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.fail(), Number(settings.finalTimeout));
        this.pump(true);
      }
      return this.result;
    }
    fail() {
      this.owner.streamUnavailable = true;
      this.stop();
    }
    stop(result = null) {
      if (this.done) return;
      this.done = true;
      clearTimeout(this.timer);
      const ws = this.socket;
      ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
      try { ws.close(1000); } catch {}
      this.resolve(result);
    }
  }

  class AditiChat {
    constructor() { this.pending = new Set(); }
    cancel() { this.pending.forEach(control => control.abort()); }
    async converse(context) {
      if (this.limited || this.closed) throw Error('Chat unavailable');
      const body = root.AditiDialogue.request(context,settings.chatModel);
      const result = await this.post('v1/chat/completions',body,{timeout:Number(settings.replyTimeout)});
      return root.AditiDialogue.interpret(result.choices[0].message.content,context);
    }
    async post(path, body, options = {}) {
      const control = new AbortController();
      const headers = {'X-Client':'demo'};
      if (typeof body === 'string') headers['Content-Type'] = 'application/json';
      if (this.cooldowns?.get(path) > Date.now()) throw Error("Voice service cooling down");
      this.pending.add(control);
      const timer = setTimeout(() => control.abort(), options.timeout || 8500);
      try {
        const response = await fetch(endpoint + path + (options.query || ''), {method:'POST', headers, body,
          signal:control.signal, credentials:'omit', referrerPolicy:'no-referrer'});
        if (!response.ok) {
          if (response.status === 402) this.limited = true;
          if ([429,503].includes(response.status)) {
            this.cooldowns ??= new Map();
            const retry = Number(response.headers?.get("Retry-After"));
            this.cooldowns.set(path, Date.now() + (retry > 0 ? retry : 5) * 1000);
          }
          throw Error('Voice service unavailable');
        }
        return await response.json();
      } finally {
        clearTimeout(timer);
        this.pending.delete(control);
      }
    }

  }
  root.AditiChat = AditiChat;

  // Work on decoded replies once, before caching. Ignore pauses when measuring
  // speech and share one gain envelope across channels to keep the mix stable.
  function levelReply(buffer) {
    const channels = Array.from({length:buffer.numberOfChannels}, (_,i)=>buffer.getChannelData(i));
    const block = Math.max(1, Math.round(buffer.sampleRate * .005));
    const count = Math.ceil(buffer.length / block);
    const peaks = new Float32Array(count);
    const power = new Float64Array(count);
    let loudest = 0;
    for (const channel of channels) {
      for (let b=0; b<count; b++) {
        const start=b*block, end=Math.min(buffer.length,start+block);
        let sum=0, peak=0;
        for (let i=start; i<end; i++) {
          const sample=channel[i];
          peak=Math.max(peak,Math.abs(sample));
          sum+=sample*sample;
        }
        peaks[b]=Math.max(peaks[b],peak);
        power[b]=Math.max(power[b],sum/(end-start));
        loudest=Math.max(loudest,power[b]);
      }
    }
    let total=0, active=0;
    for (const p of power) {
      if (p>Math.max(1e-6,loudest*.001)) { total+=p; active++; }
    }
    if (!active) return;
    const boost=Math.min(10,Math.max(1,.22/Math.sqrt(total/active)));
    // Limit peaks below full scale. Look ahead 10 ms and recover gradually
    // over roughly 80 ms, avoiding hard clipping on stressed syllables.
    const gain=new Float64Array(count+1).fill(boost);
    for(let b=0;b<count;b++){
      const limit=peaks[b] ? .91/peaks[b] : boost;
      gain[b]=Math.min(gain[b],limit);
      gain[b+1]=Math.min(gain[b+1],limit);
    }
    for(let b=count-1;b>=0;b--) gain[b]=Math.min(gain[b],gain[b+1]+.4*(boost-gain[b+1]));
    for(let b=1;b<=count;b++) gain[b]=Math.min(gain[b],gain[b-1]+.06*(boost-gain[b-1]));
    for(const channel of channels) {
      for(let i=0;i<channel.length;i++){
        const b=Math.floor(i/block);
        channel[i]*=gain[b]+(gain[b+1]-gain[b])*(i%block)/block;
      }
    }
  }

  class SarvamCall extends AditiChat {
    constructor() {
      super();
      this.ctx = new AudioEngine();
      this.output = this.ctx.createGain();
      this.output.connect(this.ctx.destination);
      this.ctx.resume().catch(() => {});
      this.cache = new Map();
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
      this.live?.stop();
      this.live = null;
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
      if (!turn || (this.player && !turn.interrupt)) return;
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
        if (this.player) {
          // Preserve the beginning of an interruption, but ignore isolated
          // clicks and steady speaker leakage during playback.
          if (levels.length < 5 || Math.max(...levels)<Math.max(.015,this.noise*3) ||
              Math.max(...levels)<Math.min(...levels)*1.35) return;
          this.cancelPlayback();
          turn.interrupt();
        } else if (levels.length < (turn.short ? 3 : 4)) return;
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
      if (!this.live && root.WebSocket && !this.streamUnavailable && !this.limited &&
          this.hasSpeech(turn)) {
        try { this.live = new LiveTurn(this, turn); } catch { this.streamUnavailable = true; }
      }
      this.live?.pump();
      this.quiet = voiced ? 0 : this.quiet + 1;
      // Never auto-submit a truncated turn, or split at a short conversational pause.
      if (this.frames.length >= 900) this.finish(true);
      else if (this.quiet >= (turn.phone ? 55 : turn.short ? 30 : 37)) this.finish(false);
    }
    hasSpeech(turn) {
      // A brief "हो" can fit in three 40 ms frames. Still require a
      // changing speech envelope to reject clicks and constant noise.
      return this.voiced >= (turn.short ? 3 : 6) &&
        this.peak > this.low * (turn.short ? 1.2 : 1.35);
    }
    async finish(truncated = false) {
      const turn = this.turn;
      if (!turn) return;
      const frames = this.frames.slice(0, this.frames.length - Math.max(0, this.quiet - 6));
      const usable = this.heard && this.hasSpeech(turn);
      // Hold the original frames for HTTP recovery if the stream is interrupted.
      this.turn = null;
      const live = this.live;
      let result;
      if (usable && !truncated && live) {
        turn.processing?.();
        result = await live.finish();
        if (this.closed || this.live !== live) return;
      }
      this.pause();
      if (!usable || truncated) return turn.unclear();
      return turn.complete(new Blob([encode(frames, true)], {type:'audio/wav'}), false, result);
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

    setVolume(level) {
      if (!this.closed && Number.isFinite(level))
        this.output.gain.setTargetAtTime(Math.min(1,Math.max(0,level)),this.ctx.currentTime,.015);
    }

    async speak(text, lang, started, finished) {
      const key = lang + '|' + text;
      const generation = this.generation = (this.generation || 0) + 1;
      let buffer = this.cache.get(key);
      if (!buffer) {
        const result = await this.post('text-to-speech', JSON.stringify({
          model:settings.speechModel, speaker:settings['voice' + lang[0].toUpperCase() + lang[1]], language_code:lang,
          text, pace:1, output_audio_codec:'mp3', speech_sample_rate:24000
        }));
        const bytes = Uint8Array.from(atob(result.audios[0]), c => c.charCodeAt(0));
        buffer = await this.ctx.decodeAudioData(bytes.buffer);
        levelReply(buffer);
        if (this.cache.size < 20) this.cache.set(key, buffer);
      }
      if (this.closed || generation !== this.generation) return;
      if (this.ctx.state !== 'running') throw Error('Audio suspended');
      const player = this.player = this.ctx.createBufferSource();
      player.buffer = buffer;
      player.connect(this.output);
      player.onended = () => { if (this.player === player) { this.player = null; finished(); } };
      player.start();
      started();
    }

    cancel() {
      super.cancel();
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
