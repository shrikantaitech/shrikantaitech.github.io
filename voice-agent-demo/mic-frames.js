// Coalesce microphone input into 40 ms frames. The output remains silent.
class AditiMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.round(sampleRate * .04);
    this.frame = new Float32Array(this.size);
    this.pos = 0;
  }
  process(inputs) {
    const data = inputs[0][0];
    if (!data) return true;
    for (const sample of data) {
      this.frame[this.pos++] = sample;
      if (this.pos === this.size) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.pos = 0;
        this.frame = new Float32Array(this.size);
      }
    }
    return true;
  }
}
registerProcessor('aditi-mic', AditiMic);
