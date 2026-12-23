import { iconSvg as icon } from './icons.js';
import { addDays, diffDays, escapeHtml as esc, formatCurrency, formatDate, formatTime12h, parseLocalDate, showToast, todayISO } from './utils.js';
import { evaluatePatientRecall, RECALL_STATUS } from './recall-engine.js';
import { APPOINTMENT_STATUSES, getPatientById, getAppointments, saveAppointment } from './storage.js';
import { openAppointmentFormModal } from './appointments.js';

const isBooked = a => !['Cancelled', 'No-show'].includes(a.status);
const countLabel = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

function avatar(name) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toUpperCase();
  const color = (name.codePointAt(0) || 0) % 5;
  return `<span aria-hidden="true" class="dd-avatar shade-${color}">${esc(initials)}</span>`;
}

function person(id, name, details) {
  return `<button type="button" class="dd-person" data-dash-pat="${esc(id)}">
    ${avatar(name)}<span><strong>${esc(name)}</strong><small>${esc(details)}</small></span>
  </button>`;
}

function weekStrip(focusDate, today, appointments) {
  const monday = addDays(focusDate, -((parseLocalDate(focusDate).getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const totals = new Map();
  for (const a of appointments) {
    if (isBooked(a)) totals.set(a.date, (totals.get(a.date) || 0) + 1);
  }
  return `<div class="dd-days" role="group" aria-label="Appointment dates">
    <button type="button" data-day="${addDays(focusDate,-7)}" aria-label="Previous week">${icon('chevronLeft',16)}</button>
    ${days.map(iso => {
      const date = parseLocalDate(iso);
      const label = `${formatDate(iso)}, ${countLabel(totals.get(iso) || 0, 'appointment')}`;
      return `<button type="button" data-day="${iso}" title="${esc(label)}" aria-label="${esc(label)}"
        aria-pressed="${focusDate === iso}" ${iso === today ? 'aria-current="date"' : ''}>
        ${date.toLocaleDateString('en-GB',{weekday:'short'})}
        <b>${date.getDate()}</b><i class="${totals.has(iso) ? 'booked' : ''}"></i>
      </button>`;
    }).join('')}
    <button type="button" data-day="${addDays(focusDate,7)}" aria-label="Next week">${icon('chevronRight',16)}</button>
  </div>`;
}

function visitRow(a) {
  const name = getPatientById(a.patientId)?.fullName || a.patientId;
  const time = formatTime12h(a.time);
  return `<div class="dd-row dd-visit">
    <time>${esc(time)}<small>${Number(a.durationMins) || 30} min</small></time>
    ${person(a.patientId,name, [a.treatmentType,a.dentistName].filter(Boolean).join(' · '))}
    <select class="dd-status tone-${APPOINTMENT_STATUSES.indexOf(a.status)}" data-visit="${esc(a.id)}" aria-label="Visit status for ${esc(name)} at ${esc(time)}">
      ${APPOINTMENT_STATUSES.map(s => `<option ${s===a.status?'selected':''}>${esc(s)}</option>`).join('')}
    </select>
    <button type="button" class="dd-action" data-edit-visit="${esc(a.id)}" aria-label="Edit appointment for ${esc(name)}" title="Edit appointment">${icon('edit',16)}</button>
  </div>`;
}

function priorityRow(p, task, today) {
  const late = diffDays(today, task ? task.dueDate : p.nextRecallDate);
  const details = [late > 0 ? `${late}d overdue` : 'Today', task ? task.reason : p.treatmentType].filter(Boolean).join(' · ');
  const phone = String(p.mobile || '').replace(/[^0-9+]/g, '');
  return `<div class="dd-row">
    ${person(p.id, p.fullName || p.id, details)}
    ${phone ? `<a class="dd-action" href="tel:${phone}" aria-label="Call ${esc(p.fullName)}" title="Call">${icon('phone',16)}</a>` : ''}
    ${task
      ? `<button type="button" class="dd-action mint" data-dash-complete-fu="${esc(task.id)}" title="Complete follow-up" aria-label="Complete follow-up for ${esc(p.fullName)}">${icon('check',17)}</button>`
      : `<button type="button" class="dd-action mint" data-dash-wa="${esc(p.id)}" title="Preview WhatsApp reminder" aria-label="WhatsApp reminder for ${esc(p.fullName)}">${icon('message',17)}</button>`}
    <button type="button" class="dd-action" data-patient-book="${esc(p.id)}" title="Book appointment" aria-label="Book appointment for ${esc(p.fullName)}">${icon('appointments',16)}</button>
  </div>`;
}

function metric(jump, tone, glyph, title, value, note) {
  return `<button type="button" class="dd-metric shade-${tone}" data-dash-jump="${jump}">
    <span class="dd-glyph">${icon(glyph,21)}</span>
    <span class="dd-label">${esc(title)}</span>
    <strong>${esc(String(value))}</strong>
    <small>${esc(note)}</small>
  </button>`;
}

// The daily workspace always uses the full clinic list, independent of the report period.
export function clinicDay({today, focusDate, patients, followups, appointments, visits, invoices, queue}) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const date = parseLocalDate(today).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const recalls = patients.filter(p => evaluatePatientRecall(p, today).status === RECALL_STATUS.OVERDUE)
    .sort((a,b) => a.nextRecallDate.localeCompare(b.nextRecallDate));
  const tasks = followups.filter(f => f.status !== 'Completed' && f.dueDate && f.dueDate <= today)
    .sort((a,b) => a.dueDate.localeCompare(b.dueDate));
  const booked = visits.filter(isBooked);
  const todayCount = appointments.filter(a => a.date === today && isBooked(a)).length;
  const paid = invoices.reduce((sum, inv) => sum + (Number(inv.paidAmount) || 0),0);
  const monthStart = addDays(today,-29);
  const added = patients.filter(p => p.registrationDate >= monthStart && p.registrationDate <= today).length;
  const showTasks = queue ? queue === 'tasks' : !recalls.length && tasks.length > 0;
  const rows = showTasks
    ? tasks.map(f => priorityRow(getPatientById(f.patientId) || {id:f.patientId, fullName:f.patientId}, f, today))
    : recalls.map(p => priorityRow(p, null, today));

  return `<section class="dd-welcome" aria-label="Daily summary">
      <div class="dd-date">${icon('calendar',16)}${esc(date)}</div>
      <h2>Good ${greeting}, Doctor!</h2>
      <p>${countLabel(todayCount,'appointment')} today <span>·</span> ${countLabel(tasks.length,'follow-up')} due</p>
      <div class="dd-buttons">
        <button class="btn btn-primary" id="dashBookApptBtn" type="button">${icon('plus',17)} Book appointment</button>
        <button class="btn btn-secondary" type="button" id="dashNewInvoiceBtn">${icon('billing',17)} New invoice</button>
      </div>
      <img class="dd-art" src="./assets/clinic.svg" alt="" width="436" height="200">
    </section>
    <section class="dd-metrics" aria-label="Clinic summary">
      ${metric('patients-all',1,'patients','Total patients',patients.length,`${added} new in 30 days`)}
      ${metric('appointments-day',0,'appointments',focusDate === today ? 'Appointments today' : formatDate(focusDate),booked.length,`${booked.filter(a=>a.status==='Completed').length} completed`)}
      ${metric('queue-overdue',2,'radar','Overdue recalls',recalls.length,recalls.length ? 'Review patient list' : 'All caught up')}
      ${metric('billing',3,'indianRupee','Total collected',formatCurrency(paid),`Across ${countLabel(invoices.length,'invoice')}`)}
    </section>
    <div class="dd-board">
      <section class="dd-panel">
        <div class="dd-heading">
          <h3>${focusDate === today ? 'Today’s schedule' : 'Schedule'}</h3>
          <div class="dd-dates">
            ${focusDate !== today ? '<button type="button" class="dd-link" id="dashTodayDateBtn">Today</button>' : ''}
            <input id="dashDatePicker" type="date" aria-label="Schedule date" value="${esc(focusDate)}">
          </div>
        </div>
        ${weekStrip(focusDate,today,appointments)}
        <div class="dd-list">
          ${visits.length ? visits.map(visitRow).join('') : `<div class="dd-empty">No appointments for this date.<button class="dd-link" type="button" id="ddEmptyBook">Book a visit</button></div>`}
        </div>
        <button type="button" class="dd-bottom" data-dash-jump="appointments-day">View day calendar ${icon('chevronRight',15)}</button>
      </section>
      <section class="dd-panel">
        <div class="dd-heading">
          <h3>Needs attention</h3>
          <button type="button" class="dd-link" id="dashAddFollowupBtn">${icon('plus',15)} Follow-up</button>
        </div>
        <div class="dd-tabs" role="group" aria-label="Priority list">
          <button type="button" data-queue="recalls" aria-pressed="${!showTasks}">Overdue recalls <b>${recalls.length}</b></button>
          <button type="button" data-queue="tasks" aria-pressed="${showTasks}">Due tasks <b>${tasks.length}</b></button>
        </div>
        <div class="dd-list">${rows.join('') || `<p class="dd-empty">No ${showTasks ? 'due tasks' : 'overdue recalls'}.</p>`}</div>
        <button type="button" class="dd-bottom" id="${showTasks ? 'dashAllFuBtn':'dashOverdueMoreBtn'}">${showTasks ? 'All follow-ups' : 'Open Recall Radar'} ${icon('chevronRight',15)}</button>
      </section>
    </div>`;
}

export function bindClinicDay(container, state, rerender) {
  function onBooked(appointment) {
    if (appointment) state.selectedDate = appointment.date;
    rerender();
  }
  container.querySelectorAll('[data-day]').forEach(btn => btn.addEventListener('click', () => {
    state.selectedDate = btn.dataset.day;
    rerender();
    container.querySelector('[data-day][aria-pressed="true"]')?.focus({preventScroll:true});
  }));
  container.querySelectorAll('[data-queue]').forEach(btn => btn.addEventListener('click', () => {
    state.queue = btn.dataset.queue;
    rerender();
    container.querySelector(`[data-queue="${state.queue}"]`)?.focus({preventScroll:true});
  }));
  container.querySelectorAll('[data-visit]').forEach(select => select.addEventListener('change', () => {
    const visit = getAppointments().find(a => a.id === select.dataset.visit);
    if (!visit) return rerender();
    const result = saveAppointment({ ...visit, status: select.value }, visit.id);
    if (result.ok) showToast(`Visit updated to ${result.appointment.status}.`, 'success');
    else showToast(result.error, 'error');
    rerender();
  }));
  container.querySelectorAll('[data-edit-visit]').forEach(btn => btn.addEventListener('click', () =>
    openAppointmentFormModal({editingId:btn.dataset.editVisit}, onBooked)));
  container.querySelectorAll('[data-patient-book]').forEach(btn => btn.addEventListener('click', () =>
    openAppointmentFormModal({prefillPatientId:btn.dataset.patientBook, prefillDate:state.selectedDate < todayISO() ? todayISO() : state.selectedDate}, onBooked)));
  container.querySelector('#ddEmptyBook')?.addEventListener('click', () =>
    openAppointmentFormModal({prefillDate:state.selectedDate}, onBooked));
}
