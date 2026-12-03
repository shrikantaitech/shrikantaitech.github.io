'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { resamplePCM16, rms, Framer } = require('../src/audio-util');

function tone(samples, amplitude) {
  const buf = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) buf.writeInt16LE(i % 2 === 0 ? amplitude : -amplitude, i * 2);
  return buf;
}

test('resamplePCM16 is a no-op when rates match', () => {
  const buf = tone(100, 1000);
  assert.strictEqual(resamplePCM16(buf, 8000, 8000), buf);
});

test('resamplePCM16 halves the sample count going 16k -> 8k', () => {
  const buf = tone(320, 1000); // 320 samples
  const out = resamplePCM16(buf, 16000, 8000);
  assert.strictEqual(out.length / 2, 160);
});

test('resamplePCM16 doubles the sample count going 8k -> 16k', () => {
  const buf = tone(160, 1000);
  const out = resamplePCM16(buf, 8000, 16000);
  assert.strictEqual(out.length / 2, 320);
});

test('rms is 0 for silence and positive for a tone', () => {
  const silence = Buffer.alloc(320);
  const loud = tone(160, 20000);
  assert.strictEqual(rms(silence), 0);
  assert.ok(rms(loud) > 0.3);
});

test('Framer yields fixed-size frames and pads the final partial one', () => {
  const framer = new Framer(10);
  framer.push(Buffer.alloc(25, 1));
  const frames = framer.pull();
  assert.strictEqual(frames.length, 2);
  assert.strictEqual(frames[0].length, 10);
  const tail = framer.flushPadded();
  assert.strictEqual(tail.length, 10);
  assert.strictEqual(tail[4], 1); // the 5 real bytes...
  assert.strictEqual(tail[5], 0); // ...then zero padding
});
