'use strict';
/**
 * Cost guard for the phone line, same shape and same formulas as the cost()/
 * spend() pair in ../../worker/worker.js, so a clinic's monthly cap means the
 * same thing whether a call came in through the browser demo or the real
 * phone line. Persists counters to a small JSON file (no DB needed for a
 * single bridge instance) so a restart mid-month does not reset the cap.
 */
const fs = require('fs');

function ym() { return new Date().toISOString().slice(0, 7); }
function ymd() { return new Date().toISOString().slice(0, 10); }

class Budget {
  constructor(opts) {
    this.file = (opts && opts.file) || './data/budget.json';
    this.globalDailyPaise = (opts && opts.globalDailyPaise) || 5000;
    this.costPerTtsChar = (opts && opts.costPerTtsChar) != null ? opts.costPerTtsChar : 0.3;
    this.costPerSttSec = (opts && opts.costPerSttSec) != null ? opts.costPerSttSec : 1;
    this.costPerLlmReq = (opts && opts.costPerLlmReq) != null ? opts.costPerLlmReq : 1.5;
    this.kill = !!(opts && opts.kill);
    this._load();
  }
  _load() {
    try { this._data = JSON.parse(fs.readFileSync(this.file, 'utf8')); }
    catch (e) { this._data = {}; }
  }
  _save() {
    try { fs.mkdirSync(require('path').dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify(this._data)); }
    catch (e) { /* best-effort; an unwritable disk should not crash a live call */ }
  }
  cost(kind, bytesOrText) {
    if (kind === 'tts') return Math.ceil(this.costPerTtsChar * Math.min(String(bytesOrText).length, 2400));
    if (kind === 'stt') return Math.ceil(this.costPerSttSec * Math.max(1, bytesOrText));
    return this.costPerLlmReq;
  }
  /** Returns true and books the spend if it fits under the cap; false (and does not book) if it would exceed it. */
  spend(key, period, add, cap) {
    if (this.kill) return false;
    const p = key + '|' + period, cur = this._data[p] || 0;
    if (cur + add > cap) return false;
    this._data[p] = cur + add; this._save(); return true;
  }
  allow(kind, bytesOrText, clientId, monthlyCapPaise) {
    const c = this.cost(kind, bytesOrText);
    if (!this.spend('global', 'd:' + ymd(), c, this.globalDailyPaise)) return false;
    if (!this.spend('c:' + clientId, 'm:' + ym(), c, monthlyCapPaise)) return false;
    return true;
  }
}

module.exports = { Budget, ym, ymd };
