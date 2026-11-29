import { iconSvg } from './icons.js';
import {
  deleteCalendarEvent,
  getCalendarEvents,
  getFollowups,
  getPatientById,
  getPatients,
  saveCalendarEvent
} from './storage.js';
import { evaluatePatientRecall } from './recall-engine.js';
import {
  addDays,
  closeModal,
  escapeHtml,
  formatDate,
  openConfirmDialog,
  openModal,
  parseLocalDate,
  showToast,
  todayISO,
  toISO
} from './utils.js';
import { openPatientProfileDrawer } from './patients.js';

const calState = {
  view: 'month', // month | week | day
  focusDate: todayISO()
};

function gatherAllCalendarItems() {
  const patients = getPatients();
  const followups = getFollowups();
  const customEvents = getCalendarEvents();

  const items = [];

  // 1. Recall Due dates (explicitly never represented as confirmed dental appointments)
  for (const p of patients) {
    if (!p.nextRecallDate) continue;
    const evalRes = evaluatePatientRecall(p);
    items.push({
      id: `recall-${p.id}`,
      kind: 'recall',
      date: p.nextRecallDate,
      time: '',
      title: `Recall Due: ${p.fullName}`,
      subtitle: `${p.treatmentType} · ${evalRes.status} (Not a confirmed appointment)`,
      patientId: p.id,
      editable: false,
      raw: p
    });
  }

  // 2. Follow-up Tasks
  for (const f of followups) {
    const p = getPatientById(f.patientId);
    items.push({
      id: `followup-${f.id}`,
      kind: 'followup',
      date: f.dueDate,
      time: '',
      title: `Follow-up: ${p?.fullName || f.patientId}`,
      subtitle: `${f.reason} · ${f.priority} Priority (${f.status})`,
      patientId: f.patientId,
      editable: false,
      raw: f
    });
  }

  // 3. Appointment Reminders (Custom Staff Calendar Events)
  for (const ev of customEvents) {
    const p = ev.patientId ? getPatientById(ev.patientId) : null;
    items.push({
      id: ev.id,
      kind: 'reminder',
      date: ev.date,
      time: ev.time || '',
      title: ev.title,
      subtitle: `${ev.type}${p ? ` · ${p.fullName}` : ''}`,
      patientId: ev.patientId || '',
      editable: true,
      raw: ev
    });
  }

  return items;
}

export function openCalendarEventModal(editingId = null, defaultDate = null, onSaved = null) {
  const patients = getPatients();
  const existing = editingId ? getCalendarEvents().find((e) => e.id === editingId) : null;

  openModal({
    title: existing ? 'Edit Calendar Reminder' : 'Add Appointment Reminder',
    bodyHtml: `
      <form id="calEventForm" class="form-grid" novalidate>
        <div class="form-field form-field-full">
          <label class="form-label" for="evTitleInput">Event / Reminder Title *</label>
          <input id="evTitleInput" name="title" type="text" class="input" required placeholder="e.g., Call back patient to confirm hygiene slot" value="${escapeHtml(existing?.title || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="evDateInput">Date *</label>
          <input id="evDateInput" name="date" type="date" class="input" required value="${escapeHtml(existing?.date || defaultDate || calState.focusDate)}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="evTimeInput">Time</label>
          <input id="evTimeInput" name="time" type="time" class="input" value="${escapeHtml(existing?.time || '10:30')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="evTypeSelect">Event Type</label>
          <select id="evTypeSelect" name="type" class="select">
            <option value="Appointment Reminder" ${(existing?.type || 'Appointment Reminder') === 'Appointment Reminder' ? 'selected' : ''}>Appointment Reminder</option>
            <option value="Clinic Recall Block" ${existing?.type === 'Clinic Recall Block' ? 'selected' : ''}>Clinic Recall Block</option>
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="evPatientSelect">Linked Patient (Optional)</label>
          <select id="evPatientSelect" name="patientId" class="select">
            <option value="">None</option>
            ${patients.map((p) => `<option value="${escapeHtml(p.id)}" ${existing?.patientId === p.id ? 'selected' : ''}>${escapeHtml(p.fullName)} (${escapeHtml(p.id)})</option>`).join('')}
          </select>
        </div>
        <div class="form-field form-field-full">
          <label class="form-label" for="evNotesInput">Notes</label>
          <textarea id="evNotesInput" name="notes" class="textarea" placeholder="Optional details...">${escapeHtml(existing?.notes || '')}</textarea>
        </div>
        <div id="evFormError" class="form-field form-field-full form-error" hidden></div>
      </form>
    `,
    footerHtml: `
      ${existing ? `<button type="button" class="btn btn-danger" id="evDeleteBtn" style="margin-right:auto;">Delete</button>` : ''}
      <button type="button" class="btn btn-secondary" id="evCancelBtn">Cancel</button>
      <button type="submit" form="calEventForm" class="btn btn-primary">${existing ? 'Save Event' : 'Add Reminder'}</button>
    `,
    onMount: (bodyEl, footerEl) => {
      const form = bodyEl.querySelector('#calEventForm');
      const errEl = bodyEl.querySelector('#evFormError');

      footerEl.querySelector('#evCancelBtn')?.addEventListener('click', closeModal);
      footerEl.querySelector('#evDeleteBtn')?.addEventListener('click', () => {
        closeModal();
        openConfirmDialog({
          title: 'Delete Calendar Reminder',
          message: `Remove "${existing.title}" from the calendar?`,
          confirmLabel: 'Delete',
          danger: true,
          onConfirm: () => {
            deleteCalendarEvent(existing.id);
            showToast('Calendar reminder deleted.', 'info');
            if (typeof onSaved === 'function') onSaved();
          }
        });
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const res = saveCalendarEvent(Object.fromEntries(fd.entries()), editingId);
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          return;
        }
        closeModal();
        showToast(existing ? 'Calendar reminder updated.' : 'Calendar reminder added.', 'success');
        if (typeof onSaved === 'function') onSaved();
      });
    }
  });
}

function openEventDetailModal(item, rerender) {
  if (item.editable) {
    openCalendarEventModal(item.id, item.date, rerender);
    return;
  }

  const kindLabel = item.kind === 'recall' ? 'Recall Due (Unconfirmed Recall Target)' : 'Follow-up Task';
  openModal({
    title: item.title,
    bodyHtml: `
      <div class="detail-kv-grid">
        <div>
          <div class="detail-kv-label">Category</div>
          <div class="detail-kv-value">${escapeHtml(kindLabel)}</div>
        </div>
        <div>
          <div class="detail-kv-label">Date</div>
          <div class="detail-kv-value mono">${escapeHtml(formatDate(item.date))}</div>
        </div>
        <div style="grid-column:1 / -1;">
          <div class="detail-kv-label">Details</div>
          <div class="detail-kv-value" style="font-weight:500;">${escapeHtml(item.subtitle)}</div>
        </div>
      </div>
      ${
        item.kind === 'recall'
          ? `<p class="form-hint" style="margin-top:14px;">Note: Recall due dates indicate when a patient is clinically due for review, not a confirmed dental appointment.</p>`
          : ''
      }
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="evDetClose">Close</button>
      ${item.patientId ? `<button type="button" class="btn btn-primary" id="evDetProfile">Open Patient Profile</button>` : ''}
    `,
    onMount: (_, footerEl) => {
      footerEl.querySelector('#evDetClose')?.addEventListener('click', closeModal);
      footerEl.querySelector('#evDetProfile')?.addEventListener('click', () => {
        closeModal();
        openPatientProfileDrawer(item.patientId, rerender);
      });
    }
  });
}

function chipClass(kind) {
  if (kind === 'recall') return 'event-recall';
  if (kind === 'followup') return 'event-followup';
  return 'event-reminder';
}

/**
 * Renders the Calendar module.
 * @param {HTMLElement} container
 */
export function renderCalendarView(container) {
  const focus = parseLocalDate(calState.focusDate) || parseLocalDate(todayISO());
  const today = todayISO();
  const items = gatherAllCalendarItems();

  const itemsByDate = new Map();
  for (const item of items) {
    if (!itemsByDate.has(item.date)) itemsByDate.set(item.date, []);
    itemsByDate.get(item.date).push(item);
  }

  let periodLabel = '';
  let bodyHtml = '';

  if (calState.view === 'month') {
    periodLabel = focus.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const firstOfMonth = new Date(focus.getFullYear(), focus.getMonth(), 1);
    const startOffset = firstOfMonth.getDay(); // 0=Sun
    const gridStart = new Date(firstOfMonth);
    gridStart.setDate(firstOfMonth.getDate() - startOffset);

    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + i);
      const iso = toISO(cellDate);
      const isOutside = cellDate.getMonth() !== focus.getMonth();
      const isToday = iso === today;
      const dayItems = itemsByDate.get(iso) || [];

      cells.push(`
        <div class="calendar-day-cell ${isOutside ? 'is-outside' : ''} ${isToday ? 'is-today' : ''}">
          <div class="calendar-day-top">
            <span class="calendar-day-num">${cellDate.getDate()}</span>
            <button type="button" class="btn-ghost" style="border:none; padding:0 4px; font-size:12px; color:var(--text-muted); background:transparent;" data-cal-add-date="${iso}" title="Add reminder on ${iso}" aria-label="Add reminder on ${iso}">+</button>
          </div>
          ${dayItems
            .slice(0, 3)
            .map(
              (ev) => `
            <button type="button" class="calendar-event-chip ${chipClass(ev.kind)}" data-cal-event="${escapeHtml(ev.id)}" title="${escapeHtml(ev.title)}">
              ${escapeHtml(ev.title)}
            </button>
          `
            )
            .join('')}
          ${
            dayItems.length > 3
              ? `<button type="button" class="btn-ghost" style="border:none; padding:2px 4px; font-size:11px; text-align:left; color:var(--primary); background:transparent;" data-cal-day-jump="${iso}">+${dayItems.length - 3} more</button>`
              : ''
          }
        </div>
      `);
    }

    bodyHtml = `
      <div class="calendar-month-grid">
        ${weekdays.map((d) => `<div class="calendar-weekday-head">${d}</div>`).join('')}
        ${cells.join('')}
      </div>
    `;
  } else if (calState.view === 'week') {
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
      const dayItems = itemsByDate.get(iso) || [];
      const dayTitle = dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
      cols.push(`
        <div class="calendar-week-col" style="${iso === today ? 'background:var(--primary-soft);' : ''}">
          <div style="display:flex; align-items:center; justify-content:space-between; padding-bottom:8px; border-bottom:1px solid var(--border-hairline);">
            <strong style="font-size:13px;">${escapeHtml(dayTitle)}</strong>
            <button type="button" class="btn btn-sm btn-ghost" data-cal-add-date="${iso}" title="Add reminder">+</button>
          </div>
          ${
            dayItems.length
              ? dayItems
                  .map(
                    (ev) => `
                  <button type="button" class="calendar-event-chip ${chipClass(ev.kind)}" style="white-space:normal; padding:6px 8px;" data-cal-event="${escapeHtml(ev.id)}">
                    <span>${ev.time ? `<span class="mono">${escapeHtml(ev.time)}</span> · ` : ''}${escapeHtml(ev.title)}</span>
                  </button>
                `
                  )
                  .join('')
              : `<span style="font-size:12px; color:var(--text-muted);">No items</span>`
          }
        </div>
      `);
    }
    bodyHtml = `<div class="calendar-week-grid">${cols.join('')}</div>`;
  } else {
    periodLabel = focus.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const dayItems = itemsByDate.get(calState.focusDate) || [];
    bodyHtml = `
      <div class="calendar-day-agenda">
        ${
          dayItems.length
            ? dayItems
                .map(
                  (ev) => `
                <div class="list-row">
                  <div>
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                      <span class="calendar-event-chip ${chipClass(ev.kind)}" style="width:auto;">
                        ${ev.kind === 'recall' ? 'Recall Due (Unconfirmed)' : ev.kind === 'followup' ? 'Follow-up Task' : 'Reminder'}
                      </span>
                      <span class="list-row-title">${escapeHtml(ev.title)}</span>
                    </div>
                    <div class="list-row-sub">${ev.time ? `<span class="mono">${escapeHtml(ev.time)}</span> · ` : ''}${escapeHtml(ev.subtitle)}</div>
                  </div>
                  <button type="button" class="btn btn-sm btn-secondary" data-cal-event="${escapeHtml(ev.id)}">Details</button>
                </div>
              `
                )
                .join('')
            : `<div class="empty-state">
                <div class="empty-state-icon">${iconSvg('calendar', 22)}</div>
                <div class="empty-state-title">No recalls or reminders on this date</div>
                <p class="empty-state-desc">Add an appointment reminder or navigate to another date.</p>
                <button type="button" class="btn btn-primary" data-cal-add-date="${escapeHtml(calState.focusDate)}">${iconSvg('plus', 15)}<span>Add Reminder</span></button>
              </div>`
        }
      </div>
    `;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-heading">Recall & Follow-up Calendar</h2>
        <p class="page-subheading">Recall due dates are clearly separated from follow-up tasks and reminders — never shown as confirmed appointments</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="calNewReminderBtn">${iconSvg('plus', 16)}<span>Add Reminder</span></button>
      </div>
    </div>

    <div class="calendar-shell">
      <div class="calendar-toolbar">
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" class="btn btn-sm btn-secondary" id="calPrevBtn" aria-label="Previous period">${iconSvg('chevronLeft', 15)}</button>
          <button type="button" class="btn btn-sm btn-secondary" id="calTodayBtn">Today</button>
          <button type="button" class="btn btn-sm btn-secondary" id="calNextBtn" aria-label="Next period">${iconSvg('chevronRight', 15)}</button>
          <strong style="font-size:16px; margin-left:8px;">${escapeHtml(periodLabel)}</strong>
        </div>

        <div class="segmented-tabs" role="tablist" aria-label="Calendar view mode">
          <button type="button" class="seg-tab ${calState.view === 'month' ? 'active' : ''}" data-cal-view="month">Month</button>
          <button type="button" class="seg-tab ${calState.view === 'week' ? 'active' : ''}" data-cal-view="week">Week</button>
          <button type="button" class="seg-tab ${calState.view === 'day' ? 'active' : ''}" data-cal-view="day">Day</button>
        </div>
      </div>

      <div class="calendar-legend">
        <span class="legend-item"><span class="legend-swatch swatch-recall"></span><span>Recall Due (Unconfirmed)</span></span>
        <span class="legend-item"><span class="legend-swatch swatch-followup"></span><span>Follow-up Task</span></span>
        <span class="legend-item"><span class="legend-swatch swatch-reminder"></span><span>Appointment Reminder</span></span>
      </div>

      ${bodyHtml}
    </div>
  `;

  const rerender = () => renderCalendarView(container);

  container.querySelector('#calNewReminderBtn')?.addEventListener('click', () =>
    openCalendarEventModal(null, calState.focusDate, rerender)
  );

  container.querySelectorAll('[data-cal-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      calState.view = btn.dataset.calView;
      rerender();
    });
  });

  container.querySelector('#calTodayBtn')?.addEventListener('click', () => {
    calState.focusDate = todayISO();
    rerender();
  });

  container.querySelector('#calPrevBtn')?.addEventListener('click', () => {
    const d = parseLocalDate(calState.focusDate);
    if (calState.view === 'month') d.setMonth(d.getMonth() - 1);
    else if (calState.view === 'week') d.setDate(d.getDate() - 7);
    else d.setDate(d.getDate() - 1);
    calState.focusDate = toISO(d);
    rerender();
  });

  container.querySelector('#calNextBtn')?.addEventListener('click', () => {
    const d = parseLocalDate(calState.focusDate);
    if (calState.view === 'month') d.setMonth(d.getMonth() + 1);
    else if (calState.view === 'week') d.setDate(d.getDate() + 7);
    else d.setDate(d.getDate() + 1);
    calState.focusDate = toISO(d);
    rerender();
  });

  container.querySelectorAll('[data-cal-add-date]').forEach((btn) => {
    btn.addEventListener('click', () => openCalendarEventModal(null, btn.dataset.calAddDate, rerender));
  });

  container.querySelectorAll('[data-cal-day-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      calState.focusDate = btn.dataset.calDayJump;
      calState.view = 'day';
      rerender();
    });
  });

  const itemMap = new Map(items.map((it) => [it.id, it]));
  container.querySelectorAll('[data-cal-event]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = itemMap.get(btn.dataset.calEvent);
      if (item) openEventDetailModal(item, rerender);
    });
  });
}
