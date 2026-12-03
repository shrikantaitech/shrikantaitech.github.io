'use strict';
/**
 * Minimal Asterisk Manager Interface (AMI) client — just enough to send an
 * `Originate` action for outbound calls (reminders/follow-ups) and read the
 * action responses. AMI is a plain-text, line-based TCP protocol; this is a
 * small hand-rolled client rather than a dependency, since the surface area
 * used here is tiny.
 *
 * Outbound flow: Originate a channel on the SIP trunk to the destination
 * number, and on answer connect it into the SAME dialplan context the
 * inbound AudioSocket calls use (see asterisk/extensions.conf.sample's
 * [aditi-outbound] context) so call-session.js handles both directions
 * identically once the AudioSocket TCP connection opens.
 */
const net = require('net');
const EventEmitter = require('events');

class AmiClient extends EventEmitter {
  constructor(cfg) {
    super();
    this.cfg = cfg;
    this._buf = '';
    this._pending = new Map(); // ActionID -> {resolve, reject}
    this._connected = false;
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.sock = net.connect(this.cfg.amiPort, this.cfg.amiHost, () => {
        this._login().then(resolve, reject);
      });
      this.sock.on('data', d => this._onData(d));
      this.sock.on('error', e => this.emit('error', e));
      this.sock.on('close', () => { this._connected = false; this.emit('close'); });
    });
  }
  _onData(chunk) {
    this._buf += chunk.toString('utf8');
    let idx;
    while ((idx = this._buf.indexOf('\r\n\r\n')) >= 0) {
      const block = this._buf.slice(0, idx); this._buf = this._buf.slice(idx + 4);
      const lines = block.split('\r\n'), obj = {};
      lines.forEach(l => { const i = l.indexOf(':'); if (i > 0) obj[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
      if (obj.ActionID && this._pending.has(obj.ActionID)) {
        const p = this._pending.get(obj.ActionID); this._pending.delete(obj.ActionID); p.resolve(obj);
      } else {
        this.emit('event', obj);
      }
    }
  }
  _send(fields) {
    const actionId = fields.ActionID || Math.random().toString(36).slice(2, 12);
    fields.ActionID = actionId;
    const body = Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n';
    return new Promise((resolve, reject) => {
      this._pending.set(actionId, { resolve, reject });
      this.sock.write(body);
      setTimeout(() => { if (this._pending.has(actionId)) { this._pending.delete(actionId); reject(new Error('AMI action timed out: ' + fields.Action)); } }, 10000);
    });
  }
  async _login() {
    const r = await this._send({ Action: 'Login', Username: this.cfg.amiUser, Secret: this.cfg.amiPass });
    if (String(r.Response).toLowerCase() !== 'success') throw new Error('AMI login failed: ' + (r.Message || 'unknown'));
    this._connected = true;
    return r;
  }
  /**
   * Places an outbound call and connects it into `context` at `extension`,
   * where the dialplan runs AudioSocket() the same way inbound calls do.
   * `channel` is e.g. "PJSIP/9198xxxxxxx@trunk" (see config.amiTrunkChannelTemplate).
   */
  async originate(channel, context, extension, vars) {
    const fields = { Action: 'Originate', Channel: channel, Context: context, Exten: extension, Priority: 1, CallerID: vars && vars.callerId || 'Aditi <1000>', Timeout: 30000, Async: 'true' };
    Object.entries(vars || {}).forEach(([k, v]) => { fields['Variable'] = (fields['Variable'] ? fields['Variable'] + ',' : '') + `${k}=${v}`; });
    const r = await this._send(fields);
    if (String(r.Response).toLowerCase() === 'error') throw new Error('AMI originate failed: ' + (r.Message || 'unknown'));
    return r;
  }
  close() { try { this.sock.end(); } catch (e) {} }
}

module.exports = { AmiClient };
