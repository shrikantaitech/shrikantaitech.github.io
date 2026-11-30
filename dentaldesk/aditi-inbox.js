// "Aditi requests" inbox on the Dashboard. Leads captured by the Aditi voice agent land in the clinic's own Worker
// (/dd/<key>/inbox); the receptionist reviews them here. Nothing becomes an appointment until she taps Create.
import { getAppointments, getPatients, getSettings, saveAppointment, savePatient } from './storage.js';
import { escapeHtml, showToast, todayISO } from './utils.js';

const CKEY = 'sai_dd_aditi_v1', POLL_MS = 60000;
let cfg = { url: '', key: '' }, items = [], note = '', timer = null, busy = false, host = null;
try { const o = JSON.parse(localStorage.getItem(CKEY) || '{}'); if (o && typeof o === 'object') cfg = { url: String(o.url || ''), key: String(o.key || '') }; } catch (e) { /* ignore */ }

const saveCfg = () => { try { localStorage.setItem(CKEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ } };
const connected = () => !!(cfg.url && cfg.key);
const endpoint = (p) => cfg.url.replace(/\/+$/, '') + '/dd/' + encodeURIComponent(cfg.key) + '/inbox' + (p || '');
const tenDigits = (v) => String(v || '').replace(/\D/g, '').slice(-10);
const SLOTS = { am: { time: '11:00', label: '11:00 AM' }, pm: { time: '16:00', label: '4:00 PM' } };

function tomorrowISO() {
  const [y, m, d] = todayISO().split('-').map(Number), t = new Date(y, m - 1, d + 1);
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
}
function plusMonthsISO(n) {
  const [y, m, d] = todayISO().split('-').map(Number), t = new Date(y, m - 1 + n, d);
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
}

async function call(method, path, body) {
  const r = await fetch(endpoint(path), { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, j };
}
async function refresh() {
  if (!connected() || busy) return;
  busy = true;
  try {
    const { ok, j } = await call('GET', '');
    if (ok && Array.isArray(j.items)) { items = j.items; note = ''; } else note = 'Could not read the inbox. Check the Worker URL and key.';
  } catch (e) { note = 'Could not reach the Worker (offline?).'; }
  busy = false; draw();
}
async function ack(ids) {
  try { await call('POST', '/ack', { ids }); } catch (e) { /* the item stays and shows again; harmless */ }
  items = items.filter((i) => !ids.includes(i.id)); draw();
}

// Creates (or reuses) the patient and books tomorrow's requested slot. Slot conflicts are reported, never overwritten.
export function confirmLead(item) {
  const slot = SLOTS[item.slot];
  if (!slot) return { ok: false, error: 'No slot was chosen. Call the patient and book manually.' };
  const dentist = (getSettings().dentists || [])[0]?.name;
  if (!dentist) return { ok: false, error: 'Add a dentist in Settings first.' };
  const phone = tenDigits(item.phone);
  let patient = getPatients().find((p) => tenDigits(p.mobile) === phone);
  if (!patient) {
    const r = savePatient({ fullName: item.name && item.name !== 'Not given' ? item.name : 'Aditi caller ' + phone.slice(-4), mobile: phone, nextRecallDate: plusMonthsISO(6), clinicalNotes: 'Requested by phone (Aditi): ' + item.reason });
    if (!r.ok) return { ok: false, error: r.error };
    patient = r.patient;
  }
  const date = tomorrowISO();
  if (getAppointments().some((a) => a.patientId === patient.id && a.date === date && a.time === slot.time && a.status !== 'Cancelled')) return { ok: true, duplicate: true, patient, date, slot };
  const r = saveAppointment({ patientId: patient.id, dentistName: dentist, date, time: slot.time, durationMins: 30, treatmentType: patient.treatmentType, status: 'Scheduled', notes: 'Aditi request: ' + item.reason + ' (confirm with patient)' });
  return r.ok ? { ok: true, patient, date, slot } : { ok: false, error: r.error };
}

function row(i) {
  const slot = SLOTS[i.slot], urgent = i.urgent || i.outcome === 'emergency', ph = tenDigits(i.phone);
  const wa = 'https://wa.me/91' + ph + '?text=' + encodeURIComponent('Hello ' + (i.name && i.name !== 'Not given' ? i.name : '') + ', this is ' + (getSettings().clinicName || 'the clinic') + (slot ? '. We received your request for tomorrow ' + slot.label + '. Is it fine?' : '. We received your call request. When is a good time to talk?'));
  const dec = i.decision === 'confirmed' ? '<div style="font-size:12px;font-weight:600;color:var(--success,#15803d);margin-top:2px">✅ Confirmed on Telegram. Tap Create appointment, then WhatsApp the patient.</div>' : i.decision === 'declined' ? '<div style="font-size:12px;font-weight:600;color:var(--danger);margin-top:2px">❌ Declined on Telegram. Please inform the patient, then tap Done.</div>' : '';
  const when = new Date(i.t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return `<div style="border:1px solid ${urgent ? 'var(--danger)' : 'var(--border-hairline)'};background:${urgent ? 'var(--danger-soft)' : 'transparent'};border-radius:10px;padding:10px 12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
    <div style="min-width:200px"><strong>${urgent ? '🚨 URGENT: ' : ''}${escapeHtml(i.name)}</strong> · ${escapeHtml(ph)}<div style="font-size:12px;color:var(--text-muted)">${escapeHtml(i.reason)} · ${slot ? 'wants tomorrow ' + slot.label : 'no slot chosen (' + escapeHtml(i.outcome) + ')'} · ${escapeHtml(when)}</div>${dec}</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">
      ${slot ? `<button type="button" class="btn btn-primary" data-aditi-ok="${escapeHtml(i.id)}">Create appointment</button>` : ''}
      <a class="btn btn-secondary" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="btn btn-secondary" href="tel:${ph}">Call</a>
      <button type="button" class="btn btn-secondary" data-aditi-done="${escapeHtml(i.id)}">Done</button>
    </div></div>`;
}
function draw() {
  if (!host || !host.isConnected) return;
  if (!connected()) {
    host.innerHTML = `<details style="margin:0 0 12px"><summary style="cursor:pointer;color:var(--text-muted);font-size:13px">Aditi phone requests: not connected</summary>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><input id="aditiUrl" placeholder="Worker URL (https://dentaldesk-auto.xxx.workers.dev)" style="flex:2;min-width:220px"><input id="aditiKey" placeholder="Clinic key" type="password" style="flex:1;min-width:140px"><button type="button" class="btn btn-primary" id="aditiSave">Connect</button></div></details>`;
    host.querySelector('#aditiSave')?.addEventListener('click', () => {
      cfg = { url: host.querySelector('#aditiUrl').value.trim(), key: host.querySelector('#aditiKey').value.trim() };
      if (!/^https:\/\//.test(cfg.url) || cfg.key.length < 16) { showToast('Enter the https Worker URL and the clinic key (16+ characters).', 'error'); cfg = { url: '', key: '' }; return; }
      saveCfg(); refresh();
    });
    return;
  }
  const urgentFirst = items.slice().sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) || a.t - b.t);
  host.innerHTML = `<section style="margin:0 0 14px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
    <h3 style="margin:0;font-size:15px">Aditi phone requests ${items.length ? `(${items.length})` : ''}</h3>
    <span style="font-size:12px;color:var(--text-muted)">${escapeHtml(note) || 'Requests only. Nothing is booked until you create it.'} <button type="button" class="btn btn-secondary" id="aditiRefresh">Refresh</button></span></div>
    <div style="display:grid;gap:8px">${urgentFirst.length ? urgentFirst.map(row).join('') : '<p style="font-size:13px;color:var(--text-muted);margin:0">No new requests.</p>'}</div></section>`;
  host.querySelector('#aditiRefresh')?.addEventListener('click', refresh);
  host.querySelectorAll('[data-aditi-done]').forEach((b) => b.addEventListener('click', () => ack([b.dataset.aditiDone])));
  host.querySelectorAll('[data-aditi-ok]').forEach((b) => b.addEventListener('click', () => {
    const it = items.find((x) => x.id === b.dataset.aditiOk); if (!it) return;
    const r = confirmLead(it);
    if (!r.ok) { showToast(r.error, 'error'); return; }
    showToast(r.duplicate ? 'Appointment already exists. Request cleared.' : 'Appointment created for ' + r.date + ' ' + r.slot.label + '. Please confirm with the patient on WhatsApp.', 'success');
    ack([it.id]);
  }));
}

export function mountAditiInbox(container) {
  host = document.createElement('div'); host.id = 'aditiInbox'; container.prepend(host);
  draw();
  if (!connected()) return;
  refresh();
  clearInterval(timer); timer = setInterval(() => { if (!document.hidden && host && host.isConnected) refresh(); }, POLL_MS);
}
