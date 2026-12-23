import { iconSvg } from './icons.js';
import {
  APPOINTMENT_STATUSES,
  checkAppointmentConflict,
  deleteAppointment,
  getAppointments,
  getPatientById,
  getPatients,
  getSettings,
  saveAppointment,
  TREATMENT_TYPES,
  updateAppointmentStatus
} from './storage.js';
import {
  addDays,
  closeModal,
  downloadCSV,
  escapeHtml,
  formatDate,
  formatTime12h,
  openConfirmDialog,
  openModal,
  parseLocalDate,
  showToast,
  todayISO,
  toISO
} from './utils.js';
import { openPatientProfileDrawer } from './patients.js';

const aptState = {
  view: 'list', // list | day | week | month
  focusDate: todayISO(),
  statusFilter: 'All',
  dentistFilter: 'All',
  search: ''
};

export function setAppointmentsFilterPatch(patch) {
  Object.assign(aptState, patch);
}

function getAppointmentStatusBadge(status) {
  switch (status) {
    case 'Confirmed':
      return `<span class="status-label status-due-soon">${iconSvg('checkCircle', 12)}<span>Confirmed</span></span>`;
    case 'Checked in':
      return `<span class="status-label status-contacted">${iconSvg('clock', 12)}<span>Checked in</span></span>`;
    case 'Completed':
      return `<span class="status-label status-completed">${iconSvg('check', 12)}<span>Completed</span></span>`;
    case 'Cancelled':
    case 'No-show':
      return `<span class="status-label status-overdue">${iconSvg('alertCircle', 12)}<span>${escapeHtml(status)}</span></span>`;
    default:
      return `<span class="status-label status-upcoming">${iconSvg('calendar', 12)}<span>Scheduled</span></span>`;
  }
}

// Suggestions use recorded appointments only. Manual entry remains available outside the search window.
function attachSlotSuggestions(form, editingId) {
  const { dentistName, date, durationMins, time } = form.elements;
  const area = form.querySelector('#ddSlots');
  function suggest() {
    const now = new Date();
    const day = todayISO();
    area.hidden = !dentistName.value || !date.value || date.value < day;
    if (area.hidden) return;
    const duration = Number(durationMins.value);
    const earliest = date.value === day ? now.getHours() * 60 + now.getMinutes() + 1 : 0;
    const choices = [];
    for (let i = 9 * 60; i + duration <= 18 * 60; i += 15) {
      if (i < earliest) continue;
      const start = `${String(Math.floor(i / 60)).padStart(2,'0')}:${String(i % 60).padStart(2,'0')}`;
      const candidate = { dentistName: dentistName.value, date: date.value, durationMins: duration, time: start };
      if (!checkAppointmentConflict(candidate, editingId)) choices.push(start);
    }
    area.innerHTML = `<summary>${choices.length ? 'Find an open time' : 'No openings'} · 9 AM – 6 PM</summary>
      <small>Based on visits recorded here. Check clinic hours before booking.</small>
      <div>${choices.map(t => `<button type="button" data-slot="${t}" aria-pressed="${t === time.value}">${formatTime12h(t)}</button>`).join('')}</div>`;
  }
  for (const el of [date, dentistName, durationMins, time]) el.addEventListener('change', suggest);
  area.addEventListener('click', event => {
    const choice = event.target.closest('[data-slot]');
    if (!choice) return;
    time.value = choice.dataset.slot;
    form.querySelector('#aptFormError').hidden = true;
    area.open = false;
    suggest();
    time.focus();
  });
  suggest();
}


export function openAppointmentFormModal({ editingId = null, prefillPatientId = '', prefillDate = '' } = {}, onSaved = null) {
  const patients = getPatients();
  if (!patients.length) {
    showToast('Add a patient before booking an appointment.', 'warning');
    return;
  }

  const settings = getSettings();
  const dentists = settings.dentists || [];
  const existing = editingId ? getAppointments().find((a) => a.id === editingId) : null;

  const selectedPatientId = existing?.patientId || prefillPatientId || patients[0].id;
  const selectedPatient = getPatientById(selectedPatientId);
  const defaultDentist = existing?.dentistName || selectedPatient?.dentistName || dentists[0]?.name || 'Dr. Shrikant Deshmukh';
  const defaultTreatment = existing?.treatmentType || selectedPatient?.treatmentType || TREATMENT_TYPES[0];

  openModal({
    title: existing ? `Edit Appointment · ${existing.id}` : 'Schedule Appointment',
    bodyHtml: `
      <form id="appointmentForm" class="form-grid" novalidate>
        <div class="form-field form-field-full">
          <label class="form-label" for="aptPatientSelect">Patient *</label>
          <select id="aptPatientSelect" name="patientId" class="select" required>
            ${patients.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === selectedPatientId ? 'selected' : ''}>${escapeHtml(p.fullName)} (${escapeHtml(p.id)} · ${escapeHtml(p.mobile)})</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="aptDentistSelect">Dentist *</label>
          <select id="aptDentistSelect" name="dentistName" class="select" required>
            ${dentists.map((d) => `<option value="${escapeHtml(d.name)}" ${d.name === defaultDentist ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="aptTreatmentSelect">Treatment / Visit Reason</label>
          <select id="aptTreatmentSelect" name="treatmentType" class="select">
            ${TREATMENT_TYPES.map((t) => `<option value="${escapeHtml(t)}" ${t === defaultTreatment ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="aptDateInput">Date *</label>
          <input id="aptDateInput" name="date" type="date" class="input" required value="${escapeHtml(existing?.date || prefillDate || aptState.focusDate || todayISO())}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="aptTimeInput">Start Time *</label>
          <input id="aptTimeInput" name="time" type="time" class="input" required value="${escapeHtml(existing?.time || '10:30')}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="aptDurationSelect">Duration</label>
          <select id="aptDurationSelect" name="durationMins" class="select">
            ${[15, 30, 45, 60, 90].map((m) => `<option value="${m}" ${(existing?.durationMins || 30) === m ? 'selected' : ''}>${m} minutes</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="aptStatusSelect">Status</label>
          <select id="aptStatusSelect" name="status" class="select">
            ${APPOINTMENT_STATUSES.map((st) => `<option value="${escapeHtml(st)}" ${(existing?.status || 'Scheduled') === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}
          </select>
        </div>

        <details id="ddSlots" class="form-field-full"></details>
        <div class="form-field form-field-full">
          <label class="form-label" for="aptNotesInput">Booking Notes</label>
          <textarea id="aptNotesInput" name="notes" class="textarea" placeholder="Preparation instructions, chief complaint, chair preference...">${escapeHtml(existing?.notes || '')}</textarea>
        </div>

        <div id="aptFormError" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      ${existing ? `<button type="button" class="btn btn-danger" id="aptDeleteBtn" style="margin-right:auto;">Delete</button>` : ''}
      <button type="button" class="btn btn-secondary" id="aptCancelBtn">Cancel</button>
      <button type="submit" form="appointmentForm" class="btn btn-primary">${existing ? 'Save Appointment' : 'Confirm Slot'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const form = bodyEl.querySelector('#appointmentForm');
      const errEl = bodyEl.querySelector('#aptFormError');
      attachSlotSuggestions(form, editingId);

      footerEl.querySelector('#aptCancelBtn')?.addEventListener('click', closeModal);
      footerEl.querySelector('#aptDeleteBtn')?.addEventListener('click', () => {
        closeModal();
        openConfirmDialog({
          title: 'Delete Appointment',
          message: 'Remove this appointment record permanently?',
          confirmLabel: 'Delete',
          danger: true,
          onConfirm: () => {
            deleteAppointment(existing.id);
            showToast('Appointment deleted.', 'info');
            if (typeof onSaved === 'function') onSaved();
          }
        });
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const res = saveAppointment(Object.fromEntries(fd.entries()), editingId);
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          return;
        }
        closeModal();
        showToast(existing ? 'Appointment updated.' : 'Appointment scheduled.', 'success');
        if (typeof onSaved === 'function') onSaved(res.appointment);
      });
    }
  });
}

export function exportAppointmentsCSV() {
  const rows = getAppointments().map((a) => {
    const p = getPatientById(a.patientId);
    return {
      id: a.id,
      date: a.date,
      time: a.time,
      durationMins: a.durationMins,
      patientId: a.patientId,
      patientName: p?.fullName || 'Unknown',
      mobile: p?.mobile || '',
      dentistName: a.dentistName,
      treatmentType: a.treatmentType,
      status: a.status,
      notes: a.notes
    };
  });

  downloadCSV(
    `dentaldesk-appointments-${todayISO()}.csv`,
    [
      { key: 'id', label: 'Appointment ID' },
      { key: 'date', label: 'Date' },
      { key: 'time', label: 'Time' },
      { key: 'durationMins', label: 'Duration (min)' },
      { key: 'patientId', label: 'Patient ID' },
      { key: 'patientName', label: 'Patient Name' },
      { key: 'mobile', label: 'Mobile' },
      { key: 'dentistName', label: 'Dentist' },
      { key: 'treatmentType', label: 'Treatment' },
      { key: 'status', label: 'Status' },
      { key: 'notes', label: 'Notes' }
    ],
    rows
  );
  showToast(`Exported ${rows.length} appointments to CSV.`, 'success');
}

function renderAppointmentsCalendarBody(filtered, rerender) {
  const focus = parseLocalDate(aptState.focusDate) || parseLocalDate(todayISO());
  const today = todayISO();
  const byDate = new Map();
  for (const a of filtered) {
    if (!byDate.has(a.date)) byDate.set(a.date, []);
    byDate.get(a.date).push(a);
  }
  for (const list of byDate.values()) {
    list.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }

  let periodLabel = '';
  let gridHtml = '';

  if (aptState.view === 'month') {
    periodLabel = focus.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const first = new Date(focus.getFullYear(), focus.getMonth(), 1);
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - first.getDay());
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const cells = [];

    for (let i = 0; i < 42; i++) {
      const dt = new Date(gridStart);
      dt.setDate(gridStart.getDate() + i);
      const iso = toISO(dt);
      const dayItems = byDate.get(iso) || [];
      cells.push(`
        <div class="calendar-day-cell ${dt.getMonth() !== focus.getMonth() ? 'is-outside' : ''} ${iso === today ? 'is-today' : ''}">
          <div class="calendar-day-top">
            <span class="calendar-day-num">${dt.getDate()}</span>
            <button type="button" class="btn-ghost" style="border:none; padding:0 4px; font-size:12px; color:var(--text-muted); background:transparent;" data-apt-add-date="${iso}" aria-label="Book on ${iso}">+</button>
          </div>
          ${dayItems.slice(0, 3).map((a) => {
            const p = getPatientById(a.patientId);
            return `<button type="button" class="calendar-event-chip event-recall" data-apt-edit="${escapeHtml(a.id)}">${escapeHtml(a.time)} · ${escapeHtml(p?.fullName || a.patientId)}</button>`;
          }).join('')}
          ${dayItems.length > 3 ? `<button type="button" class="btn-ghost" style="border:none; padding:2px 4px; font-size:11px; text-align:left; color:var(--primary); background:transparent;" data-apt-day-jump="${iso}">+${dayItems.length - 3} more</button>` : ''}
        </div>
      `);
    }

    gridHtml = `
      <div class="calendar-month-grid">
        ${weekdays.map((w) => `<div class="calendar-weekday-head">${w}</div>`).join('')}
        ${cells.join('')}
      </div>
    `;
  } else if (aptState.view === 'week') {
    const startOfWeek = new Date(focus);
    startOfWeek.setDate(focus.getDate() - focus.getDay());
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    periodLabel = `${formatDate(toISO(startOfWeek))} – ${formatDate(toISO(endOfWeek))}`;
    const cols = [];
    for (let i = 0; i < 7; i++) {
      const dt = new Date(startOfWeek);
      dt.setDate(startOfWeek.getDate() + i);
      const iso = toISO(dt);
      const dayItems = byDate.get(iso) || [];
      cols.push(`
        <div class="calendar-week-col" style="${iso === today ? 'background:var(--primary-soft);' : ''}">
          <div style="display:flex; align-items:center; justify-content:space-between; padding-bottom:8px; border-bottom:1px solid var(--border-hairline);">
            <strong style="font-size:13px;">${escapeHtml(dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }))}</strong>
            <button type="button" class="btn btn-sm btn-ghost" data-apt-add-date="${iso}">+</button>
          </div>
          ${dayItems.length ? dayItems.map((a) => {
            const p = getPatientById(a.patientId);
            return `
              <button type="button" class="calendar-event-chip event-recall" style="white-space:normal; padding:6px 8px; flex-direction:column; align-items:flex-start;" data-apt-edit="${escapeHtml(a.id)}">
                <span class="mono">${escapeHtml(formatTime12h(a.time))} · ${escapeHtml(a.status)}</span>
                <strong>${escapeHtml(p?.fullName || a.patientId)}</strong>
                <span style="font-weight:400; opacity:0.85;">${escapeHtml(a.dentistName)}</span>
              </button>
            `;
          }).join('') : `<span style="font-size:12px; color:var(--text-muted);">No slots booked</span>`}
        </div>
      `);
    }
    gridHtml = `<div class="calendar-week-grid">${cols.join('')}</div>`;
  } else {
    periodLabel = focus.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const dayItems = byDate.get(aptState.focusDate) || [];
    gridHtml = `
      <div class="calendar-day-agenda">
        ${dayItems.length ? dayItems.map((a) => {
          const p = getPatientById(a.patientId);
          return `
            <div class="list-row">
              <div>
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                  <span class="mono" style="font-weight:700; color:var(--primary);">${escapeHtml(formatTime12h(a.time))} (${a.durationMins}m)</span>
                  <span class="list-row-title">${escapeHtml(p?.fullName || a.patientId)}</span>
                  ${getAppointmentStatusBadge(a.status)}
                </div>
                <div class="list-row-sub">${escapeHtml(a.treatmentType)} · ${escapeHtml(a.dentistName)}${a.notes ? ` · ${escapeHtml(a.notes)}` : ''}</div>
              </div>
              <button type="button" class="btn btn-sm btn-secondary" data-apt-edit="${escapeHtml(a.id)}">Manage</button>
            </div>
          `;
        }).join('') : `
          <div class="empty-state">
            <div class="empty-state-icon">${iconSvg('appointments', 22)}</div>
            <div class="empty-state-title">No appointments on this date</div>
            <p class="empty-state-desc">Book a chair slot for this day or switch dates.</p>
            <button type="button" class="btn btn-primary" data-apt-add-date="${escapeHtml(aptState.focusDate)}">${iconSvg('plus', 15)}<span>Book Slot</span></button>
          </div>
        `}
      </div>
    `;
  }

  return `
    <div class="calendar-shell">
      <div class="calendar-toolbar">
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" class="btn btn-sm btn-secondary" id="aptPrevPeriod">${iconSvg('chevronLeft', 15)}</button>
          <button type="button" class="btn btn-sm btn-secondary" id="aptTodayPeriod">Today</button>
          <button type="button" class="btn btn-sm btn-secondary" id="aptNextPeriod">${iconSvg('chevronRight', 15)}</button>
          <strong style="font-size:16px; margin-left:8px;">${escapeHtml(periodLabel)}</strong>
        </div>
      </div>
      ${gridHtml}
    </div>
  `;
}

/**
 * Renders the Appointments & Scheduling module.
 * @param {HTMLElement} container
 */
export function renderAppointmentsView(container) {
  const today = todayISO();
  const settings = getSettings();
  const dentists = settings.dentists || [];
  const all = getAppointments();

  const todayCount = all.filter((a) => a.date === today && a.status !== 'Cancelled').length;
  const upcomingCount = all.filter((a) => a.date > today && (a.status === 'Scheduled' || a.status === 'Confirmed')).length;
  const completedCount = all.filter((a) => a.status === 'Completed').length;
  const missedCount = all.filter((a) => a.status === 'Cancelled' || a.status === 'No-show').length;

  const q = aptState.search.trim().toLowerCase();
  const filtered = all.filter((a) => {
    const p = getPatientById(a.patientId);
    if (aptState.statusFilter !== 'All' && a.status !== aptState.statusFilter) return false;
    if (aptState.dentistFilter !== 'All' && a.dentistName !== aptState.dentistFilter) return false;
    if (q) {
      const hay = `${a.id} ${p?.fullName || ''} ${p?.mobile || ''} ${a.dentistName} ${a.treatmentType}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const cmp = b.date.localeCompare(a.date);
    return cmp !== 0 ? cmp : (a.time || '').localeCompare(b.time || '');
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Appointments & Chair Schedule</h2>
        <p class="page-subheading">Confirmed clinic bookings with automatic dentist time-slot conflict prevention · Separate from unconfirmed Recall Dates</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="aptExportCsvBtn">${iconSvg('download', 16)}<span>Export CSV</span></button>
        <button type="button" class="btn btn-primary" id="aptNewBtn">${iconSvg('plus', 16)}<span>New Appointment</span></button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card kpi-tone-primary">
        <div class="kpi-label"><span>Today's Appointments</span></div>
        <div class="kpi-value">${todayCount}</div>
        <div class="kpi-meta">${formatDate(today)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Upcoming Bookings</span></div>
        <div class="kpi-value">${upcomingCount}</div>
        <div class="kpi-meta">Scheduled & confirmed</div>
      </div>
      <div class="kpi-card kpi-tone-accent">
        <div class="kpi-label"><span>Completed Visits</span></div>
        <div class="kpi-value">${completedCount}</div>
        <div class="kpi-meta">Total completed</div>
      </div>
      <div class="kpi-card kpi-tone-danger">
        <div class="kpi-label"><span>Cancelled / No-show</span></div>
        <div class="kpi-value">${missedCount}</div>
        <div class="kpi-meta">Missed or cancelled</div>
      </div>
    </div>

    <div class="toolbar">
      <div class="segmented-tabs" role="tablist" aria-label="Appointment view mode">
        <button type="button" class="seg-tab ${aptState.view === 'list' ? 'active' : ''}" data-apt-view="list">Schedule List</button>
        <button type="button" class="seg-tab ${aptState.view === 'day' ? 'active' : ''}" data-apt-view="day">Day View</button>
        <button type="button" class="seg-tab ${aptState.view === 'week' ? 'active' : ''}" data-apt-view="week">Week View</button>
        <button type="button" class="seg-tab ${aptState.view === 'month' ? 'active' : ''}" data-apt-view="month">Month View</button>
      </div>

      <div class="toolbar-group">
        <input type="search" id="aptSearchInput" class="input" placeholder="Search patient, dentist, treatment..." value="${escapeHtml(aptState.search)}" />
        <select id="aptStatusFilter" class="select" aria-label="Filter by status">
          <option value="All">All Statuses</option>
          ${APPOINTMENT_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${aptState.statusFilter === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
        </select>
        <select id="aptDentistFilter" class="select" aria-label="Filter by dentist">
          <option value="All">All Dentists</option>
          ${dentists.map((d) => `<option value="${escapeHtml(d.name)}" ${aptState.dentistFilter === d.name ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
        </select>
      </div>
    </div>

    ${
      aptState.view === 'list'
        ? `<div class="table-container">
            ${
              filtered.length
                ? `<div class="table-scroll">
                    <table class="data-table mobile-card-table">
                      <thead>
                        <tr>
                          <th>Date & Time</th>
                          <th>Patient</th>
                          <th>Dentist & Treatment</th>
                          <th>Status</th>
                          <th class="num">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${filtered
                          .map((a) => {
                            const p = getPatientById(a.patientId);
                            return `
                              <tr>
                                <td data-label="Date & Time">
                                  <div class="mono" style="font-weight:600;">${escapeHtml(formatDate(a.date))}</div>
                                  <div class="mono" style="font-size:12px; color:var(--text-muted);">${escapeHtml(formatTime12h(a.time))} · ${a.durationMins} min</div>
                                </td>
                                <td data-label="Patient">
                                  <button type="button" class="btn-ghost" data-apt-profile="${escapeHtml(a.patientId)}" style="border:none; padding:0; text-align:left; font-weight:700; color:var(--text-primary); background:transparent;">
                                    ${escapeHtml(p?.fullName || a.patientId)}
                                  </button>
                                  <div class="meta-inline">
                                    <span class="mono">${escapeHtml(a.patientId)}</span>
                                    ${p?.mobile ? `<span class="meta-sep">·</span><span class="mono">${escapeHtml(p.mobile)}</span>` : ''}
                                  </div>
                                </td>
                                <td data-label="Treatment">
                                  <div style="font-weight:500;">${escapeHtml(a.treatmentType)}</div>
                                  <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(a.dentistName)}</div>
                                </td>
                                <td data-label="Status">
                                  <select class="select" style="height:34px; font-size:13px;" data-apt-status-sel="${escapeHtml(a.id)}" aria-label="Change status">
                                    ${APPOINTMENT_STATUSES.map((s) => `<option value="${escapeHtml(s)}" ${a.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                                  </select>
                                </td>
                                <td class="num" data-label="Actions">
                                  <div class="table-row-actions">
                                    <button type="button" class="btn btn-sm btn-secondary" data-apt-edit="${escapeHtml(a.id)}">Reschedule / Edit</button>
                                    <button type="button" class="icon-btn" title="Delete appointment" data-apt-del="${escapeHtml(a.id)}" style="color:var(--danger);">${iconSvg('trash', 15)}</button>
                                  </div>
                                </td>
                              </tr>
                            `;
                          })
                          .join('')}
                      </tbody>
                    </table>
                  </div>`
                : `<div class="empty-state">
                    <div class="empty-state-icon">${iconSvg('appointments', 22)}</div>
                    <div class="empty-state-title">No matching appointments</div>
                    <p class="empty-state-desc">Book a chair appointment or clear active filters.</p>
                    <button type="button" class="btn btn-primary" id="aptEmptyNewBtn">${iconSvg('plus', 15)}<span>Schedule Appointment</span></button>
                  </div>`
            }
          </div>`
        : renderAppointmentsCalendarBody(filtered, () => renderAppointmentsView(container))
    }
  `;

  const rerender = () => renderAppointmentsView(container);

  container.querySelector('#aptNewBtn')?.addEventListener('click', () => openAppointmentFormModal({}, rerender));
  container.querySelector('#aptEmptyNewBtn')?.addEventListener('click', () => openAppointmentFormModal({}, rerender));
  container.querySelector('#aptExportCsvBtn')?.addEventListener('click', exportAppointmentsCSV);

  container.querySelectorAll('[data-apt-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      aptState.view = btn.dataset.aptView;
      rerender();
    });
  });

  container.querySelector('#aptSearchInput')?.addEventListener('input', (e) => {
    aptState.search = e.target.value;
    rerender();
    const inp = container.querySelector('#aptSearchInput');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  });

  container.querySelector('#aptStatusFilter')?.addEventListener('change', (e) => {
    aptState.statusFilter = e.target.value;
    rerender();
  });

  container.querySelector('#aptDentistFilter')?.addEventListener('change', (e) => {
    aptState.dentistFilter = e.target.value;
    rerender();
  });

  container.querySelectorAll('[data-apt-profile]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientProfileDrawer(btn.dataset.aptProfile, rerender));
  });

  container.querySelectorAll('[data-apt-status-sel]').forEach((sel) => {
    sel.addEventListener('change', () => {
      updateAppointmentStatus(sel.dataset.aptStatusSel, sel.value);
      showToast(`Appointment status updated to ${sel.value}.`, 'success');
      rerender();
    });
  });

  container.querySelectorAll('[data-apt-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openAppointmentFormModal({ editingId: btn.dataset.aptEdit }, rerender));
  });

  container.querySelectorAll('[data-apt-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Delete Appointment',
        message: 'Delete this appointment from the clinic schedule?',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: () => {
          deleteAppointment(btn.dataset.aptDel);
          showToast('Appointment deleted.', 'info');
          rerender();
        }
      });
    });
  });

  container.querySelectorAll('[data-apt-add-date]').forEach((btn) => {
    btn.addEventListener('click', () => openAppointmentFormModal({ prefillDate: btn.dataset.aptAddDate }, rerender));
  });

  container.querySelectorAll('[data-apt-day-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      aptState.focusDate = btn.dataset.aptDayJump;
      aptState.view = 'day';
      rerender();
    });
  });

  container.querySelector('#aptTodayPeriod')?.addEventListener('click', () => {
    aptState.focusDate = todayISO();
    rerender();
  });

  container.querySelector('#aptPrevPeriod')?.addEventListener('click', () => {
    const d = parseLocalDate(aptState.focusDate) || parseLocalDate(todayISO());
    if (aptState.view === 'month') d.setMonth(d.getMonth() - 1);
    else if (aptState.view === 'week') d.setDate(d.getDate() - 7);
    else d.setDate(d.getDate() - 1);
    aptState.focusDate = toISO(d);
    rerender();
  });

  container.querySelector('#aptNextPeriod')?.addEventListener('click', () => {
    const d = parseLocalDate(aptState.focusDate) || parseLocalDate(todayISO());
    if (aptState.view === 'month') d.setMonth(d.getMonth() + 1);
    else if (aptState.view === 'week') d.setDate(d.getDate() + 7);
    else d.setDate(d.getDate() + 1);
    aptState.focusDate = toISO(d);
    rerender();
  });
}
