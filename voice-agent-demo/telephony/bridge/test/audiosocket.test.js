'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { TYPE, encodeFrame, encodeAudio, encodeTerminate, FrameParser, uuidToString } = require('../src/audiosocket');

test('encodes and parses a single audio frame', () => {
  const payload = Buffer.from([1, 2, 3, 4]);
  const wire = encodeAudio(payload);
  const parser = new FrameParser();
  const frames = parser.push(wire);
  assert.strictEqual(frames.length, 1);
  assert.strictEqual(frames[0].type, TYPE.AUDIO);
  assert.deepStrictEqual(frames[0].payload, payload);
});

test('parses a frame split across two TCP chunks', () => {
  const wire = encodeAudio(Buffer.from([9, 9, 9, 9, 9, 9]));
  const parser = new FrameParser();
  const part1 = wire.subarray(0, 4), part2 = wire.subarray(4);
  assert.strictEqual(parser.push(part1).length, 0); // incomplete: nothing yet
  const frames = parser.push(part2);
  assert.strictEqual(frames.length, 1);
  assert.strictEqual(frames[0].payload.length, 6);
});

test('parses several frames arriving in one chunk', () => {
  const wire = Buffer.concat([encodeAudio(Buffer.from([1])), encodeAudio(Buffer.from([2])), encodeTerminate()]);
  const parser = new FrameParser();
  const frames = parser.push(wire);
  assert.strictEqual(frames.length, 3);
  assert.strictEqual(frames[2].type, TYPE.TERMINATE);
  assert.strictEqual(frames[2].payload.length, 0);
});

test('uuidToString formats a 16-byte payload as a standard UUID', () => {
  const buf = Buffer.from('0123456789abcdef0123456789abcdef', 'hex').subarray(0, 16);
  const s = uuidToString(buf);
  assert.match(s, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
});

test('uuidToString rejects the wrong length', () => {
  assert.strictEqual(uuidToString(Buffer.from([1, 2, 3])), null);
});

test('round-trips a UUID frame end to end', () => {
  const idBuf = Buffer.alloc(16, 0xab);
  const wire = encodeFrame(TYPE.UUID, idBuf);
  const parser = new FrameParser();
  const [frame] = parser.push(wire);
  assert.strictEqual(frame.type, TYPE.UUID);
  assert.strictEqual(uuidToString(frame.payload), uuidToString(idBuf));
});
