import { todayISO, escapeHtml as esc } from './utils.js';
import { APPOINTMENT_STATUSES, checkAppointmentConflict } from './storage.js';

const occupied = visit => !['Cancelled','No-show'].includes(visit.status);
const option = (value, label, active) => `<option value="${esc(value)}" ${active?'selected':''}>${esc(label)}</option>`;

export function reception(root, desk, persist) {
  let day = todayISO();
  const people = new Map(desk.directory.map(p => [p.id,p]));
  function conflict(slot) {
    return occupied(slot) && checkAppointmentConflict(slot, slot.id, desk.visits);
  }
  function render(message = '') {
    const list = desk.visits.filter(a => a.date === day).sort((a,b) => a.time.localeCompare(b.time));
    root.innerHTML = `<div class="v-date"><div><span class="v-label">Reception · ${list.length} visits</span>
      <h2>Appointment book</h2></div><label>Schedule date<input type="date" id="deskDay" value="${esc(day)}" required></label></div>
      <div class="v-columns"><section><h3>Daily schedule</h3>
      ${list.map((a,i) => {
        const p = people.get(a.patientId);
        return `<div class="v-visit"><strong>${esc(a.time)}</strong><div><b>${esc(p?.fullName || 'Patient')}</b>
          <p>${esc(p?.mobile)} · ${esc(a.dentistName)} · ${esc(a.durationMins)} min</p></div>
          <select aria-label="Visit status" data-index="${i}">${APPOINTMENT_STATUSES.map(status=> option(status,status,status===a.status)).join('')}</select></div>`;
      }).join('') || '<p>No visits booked for this date.</p>'}</section>
      <section><h3>Book a visit</h3>${people.size && desk.dentists.length?`<form id="booking">
        <label>Patient<select name="patientId" required><option value="">Choose a patient</option>
        ${desk.directory.map(p => option(p.id,p.fullName+' · '+p.mobile)).join('')}</select></label>
        <label>Dentist<select name="dentistName" required>${desk.dentists.map(d => option(d,d)).join('')}</select></label>
        <label>Start time<input name="time" type="time" required></label>
        <label>Minutes<input type="number" value="30" name="durationMins" min="10" max="240" required></label>
        <button class="v-primary">Book for ${esc(day)}</button></form>`:'<p>Ask the owner or dentist to register a patient before booking.</p>'}
      </section></div><p role="alert">${esc(message)}</p>`;
    root.querySelector('#deskDay').onchange = e => { day = e.target.value || todayISO(); render(); };
    root.querySelectorAll('[data-index]').forEach(select => {
      select.onchange = () => {
        const visit = list[Number(select.dataset.index)];
        if (conflict({...visit,status:select.value})) return render('This dentist already has a booking at that time.');
        visit.status = select.value;
        persist(desk);
        render();
      };
    });
    root.querySelector('#booking')?.addEventListener('submit', e => {
      e.preventDefault();
      const fields = Object.fromEntries(new FormData(e.target));
      const visit = {...fields, durationMins:Number(fields.durationMins), date:day, id:crypto.randomUUID(), status:'Scheduled'};
      if (conflict(visit)) {
        root.querySelector('[role=alert]').textContent = 'This dentist already has a booking at that time.';
        return;
      }
      desk.visits.push(visit);
      persist(desk);
      render();
    });
  }
  render();
}
