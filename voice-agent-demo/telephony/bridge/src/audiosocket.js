'use strict';
/**
 * Asterisk AudioSocket protocol: a small TCP framing, documented by Asterisk
 * (app_audiosocket / chan_audiosocket). One TCP connection per call, opened
 * BY ASTERISK to this server when the dialplan runs:
 *   same => n,AudioSocket(<call-uuid>,<this-host>:<this-port>)
 *
 * Frame = 1 byte type + 2 bytes big-endian length + <length> bytes payload.
 *   0x00  terminate   (length 0) — either side may send this to end the call
 *   0x01  uuid        (length 16) — sent once, right after TCP connect
 *   0x10  audio       (length N)  — raw signed 16-bit little-endian PCM, mono,
 *                                   8000 Hz by default (slin), unless the
 *                                   dialplan sets a wideband codec
 *   0xff  error       (length 1)  — Asterisk reporting a problem
 *
 * This module only frames/parses bytes; it does not know about calls, Sarvam,
 * or the flow engine. See call-session.js for that. Kept dependency-free so
 * ../test/audiosocket.test.js can validate the encode/decode round trip
 * without a real Asterisk box.
 */

const TYPE = { TERMINATE: 0x00, UUID: 0x01, AUDIO: 0x10, ERROR: 0xff };

function encodeFrame(type, payload) {
  payload = payload || Buffer.alloc(0);
  const head = Buffer.alloc(3);
  head.writeUInt8(type, 0);
  head.writeUInt16BE(payload.length, 1);
  return Buffer.concat([head, payload]);
}
const encodeAudio = pcm16 => encodeFrame(TYPE.AUDIO, pcm16);
const encodeTerminate = () => encodeFrame(TYPE.TERMINATE, Buffer.alloc(0));

/**
 * Incremental frame parser: feed it bytes as they arrive on the socket, get
 * back an array of complete { type, payload } frames (usually 0 or 1, but a
 * TCP read can contain several small frames, or half of one).
 */
class FrameParser {
  constructor() { this._buf = Buffer.alloc(0); }
  push(chunk) {
    this._buf = this._buf.length ? Buffer.concat([this._buf, chunk]) : chunk;
    const out = [];
    for (;;) {
      if (this._buf.length < 3) break;
      const type = this._buf.readUInt8(0), len = this._buf.readUInt16BE(1);
      if (this._buf.length < 3 + len) break;
      out.push({ type, payload: this._buf.subarray(3, 3 + len) });
      this._buf = this._buf.subarray(3 + len);
    }
    return out;
  }
}

function uuidToString(buf) {
  if (buf.length !== 16) return null;
  const h = buf.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

module.exports = { TYPE, encodeFrame, encodeAudio, encodeTerminate, FrameParser, uuidToString };
