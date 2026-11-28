(function () {
  'use strict';
  var root = document.getElementById('booking');
  if (!window.DD || !root) return;
  var h = DD.h, D = DD;
  var view = 'upcoming', formOpen = false, editId = null;
  var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
  function todayIso() { return D.iso(D.today()); }
  function fmt(iso) { var p = D.parse(iso); return p ? D.fmtDate(p) : iso; }
  function time12(t) {
    if (!t) return '';
    var m = /^(\d{2}):(\d{2})$/.exec(t); if (!m) return t;
    var hh = +m[1], ap = hh >= 12 ? 'PM' : 'AM'; hh = hh % 12 || 12;
    return hh + ':' + m[2] + ' ' + ap;
  }

  function sorted() {
    return D.state.bookings.slice().sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || '99:99') < (b.time || '99:99') ? -1 : 1;
    });
  }
  function visible() {
    var list = sorted(), t = todayIso();
    if (view === 'today') return list.filter(function (b) { return b.date === t && b.status === 'booked'; });
    if (view === 'upcoming') return list.filter(function (b) { return b.date >= t && b.status === 'booked'; });
    if (view === 'past') return list.filter(function (b) { return b.date < t || b.status !== 'booked'; }).reverse();
    return list.slice().reverse();
  }

  function msg(t, c) { var e = document.getElementById('book-msg'); if (e) { e.textContent = t || ''; e.className = 'dd-imsg ' + (c || ''); } }

  function statusLabel(b) {
    if (b.status === 'done') return 'Visited';
    if (b.status === 'cancelled') return 'Cancelled';
    if (b.status === 'noshow') return 'No-show';
    return (b.date < todayIso()) ? 'Missed / not updated' : 'Scheduled';
  }
  function statusClass(b) {
    if (b.status === 'done') return 'ok';
    if (b.status === 'cancelled') return 'awaiting';
    if (b.status === 'noshow') return 'overdue';
    return (b.date < todayIso()) ? 'overdue' : 'soon';
  }

  /* a billing record needs a real patient to attach to; auto-match this booking to one by phone+name if it is not linked yet */
  function resolvePatientId(b) {
    if (b.patientId && D.patientById(b.patientId)) return b.patientId;
    var m = b.phone ? D.find(b.phone, b.name, '', '') : null;
    return m ? m.id : '';
  }
  function markDone(b) {
    var pid = resolvePatientId(b);
    if (!pid) {
      var addNow = window.confirm((b.name || 'This patient') + ' is not in your patient list yet, so there is nothing for a bill to attach to.\n\nAdd them as a patient now? (Recommended — you can still bill this visit after.)');
      D.updateBooking(b.id, { status: 'done' });
      draw();
      if (addNow) D.openPatientDialog(null);
      else msg('Marked visited. No billing record was created — add ' + (b.name || 'this patient') + ' to your patient list, then add the bill from Billing & records.', 'ok');
      return;
    }
    var amt = window.prompt('Mark ' + (b.name || 'this patient') + ' as visited today.\n\nAmount charged for this visit (₹, optional, you can leave 0 and bill later):', '0');
    if (amt === null) return;
    var charge = Math.max(0, Math.round(Number(amt) || 0));
    D.updateBooking(b.id, { status: 'done', patientId: pid });
    D.addVisit({ patientId: pid, date: b.date, treatment: '', note: b.note || '', charge: charge, paid: 0 });
    var p = D.patientById(pid);
    if (p && b.date >= p.lastVisit) D.visited(p.id, b.date, true);
    D.save(); D.render(); draw();
    msg('Marked visited.' + (charge ? ' Added ₹' + charge.toLocaleString('en-IN') + ' to Billing as unpaid — record the payment there.' : ' Open Billing to add charges when ready.'), 'ok');
  }
  function setStatus(b, s) { D.updateBooking(b.id, { status: s }); draw(); }
  function removeBooking(b) {
    if (window.confirm('Remove this appointment for ' + (b.name || 'patient') + '?')) { D.removeBooking(b.id); draw(); }
  }

  /* ---------- form ---------- */
  var patientSel, nameInp, phoneInp, dateInp, timeInp, noteInp, formBox;
  function fillFromPatient() {
    var p = D.patientById(patientSel.value);
    if (p) { nameInp.value = p.name; phoneInp.value = p.phone.length === 12 ? p.phone.slice(2) : p.phone; }
  }
  function buildForm() {
    patientSel = h('select', { id: 'bk-pat', onchange: fillFromPatient }, [h('option', { value: '', text: '— New / walk-in patient —' })]
      .concat(D.state.patients.slice().sort(function (a, b) { return a.name < b.name ? -1 : 1; }).map(function (p) {
        return h('option', { value: p.id, text: p.name + ' · ' + D.showPhone(p.phone) });
      })));
    nameInp = h('input', { id: 'bk-name', type: 'text', maxlength: '80', placeholder: 'Patient name' });
    phoneInp = h('input', { id: 'bk-phone', type: 'tel', maxlength: '20', placeholder: '10-digit mobile (optional)' });
    dateInp = h('input', { id: 'bk-date', type: 'date' }); dateInp.value = todayIso();
    timeInp = h('input', { id: 'bk-time', type: 'time' });
    noteInp = h('input', { id: 'bk-note', type: 'text', maxlength: '140', placeholder: 'e.g. Crown fitting, RCT 2nd sitting' });
    function fld(label, el) { return h('div', { class: 'field' }, [h('label', { text: label }), el]); }
    formBox = h('div', { class: 'dd-bform' }, [
      h('div', { class: 'dd-grid' }, [
        fld('Patient on file', patientSel),
        fld('Name', nameInp),
        fld('Mobile', phoneInp),
        fld('Date', dateInp),
        fld('Time (optional)', timeInp),
        fld('Note (optional)', noteInp)
      ]),
      h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn accent', type: 'button', text: editId ? 'Save changes' : 'Book appointment', onclick: submit }),
        h('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: closeForm })
      ])
    ]);
    return formBox;
  }
  function openForm(b) {
    formOpen = true; editId = b ? b.id : null;
    draw();
    if (b) {
      patientSel.value = b.patientId || ''; nameInp.value = b.name; phoneInp.value = b.phone.length === 12 ? b.phone.slice(2) : b.phone;
      dateInp.value = b.date; timeInp.value = b.time || ''; noteInp.value = b.note || '';
    }
    nameInp.focus();
  }
  function closeForm() { formOpen = false; editId = null; draw(); }
  function submit() {
    var name = nameInp.value.trim(), date = dateInp.value;
    if (!name) { msg('Enter the patient name.', 'bad'); nameInp.focus(); return; }
    if (!D.parse(date)) { msg('Pick a valid date.', 'bad'); dateInp.focus(); return; }
    var rec = { id: editId || D.uid(), patientId: patientSel.value || '', name: name, phone: phoneInp.value, date: date, time: timeInp.value, note: noteInp.value, status: editId ? undefined : 'booked' };
    if (editId) D.updateBooking(editId, rec); else D.addBooking(rec);
    closeForm();
    msg(editId ? 'Appointment updated.' : 'Appointment booked for ' + fmt(date) + (rec.time ? ' at ' + time12(rec.time) : '') + '.', 'ok');
  }

  /* ---------- render ---------- */
  var VIEWS = [['today', 'Today'], ['upcoming', 'Upcoming'], ['past', 'Past / done'], ['all', 'All']];
  function draw() {
    root.textContent = '';
    root.appendChild(h('h2', { id: 'book-h', text: 'Appointments' }));
    root.appendChild(h('p', { text: 'Book visits, see who is coming in, and mark them done so Recall Radar and Billing stay up to date. Saved with your other clinic data.' }));
    var tabs = h('div', { class: 'dd-tabs', role: 'tablist' }, VIEWS.map(function (v) {
      return h('button', { class: 'dd-tab', type: 'button', role: 'tab', 'aria-selected': String(view === v[0]), onclick: function () { view = v[0]; draw(); } }, [v[1]]);
    }));
    root.appendChild(tabs);
    root.appendChild(h('div', { class: 'btn-row', style: 'margin:0 0 1rem' }, [
      h('button', { class: 'btn accent', type: 'button', text: formOpen && !editId ? 'Close form' : 'New appointment', onclick: function () { formOpen && !editId ? closeForm() : openForm(null); } })
    ]));
    if (formOpen) root.appendChild(buildForm());
    root.appendChild(h('p', { id: 'book-msg', class: 'dd-imsg', role: 'status' }));

    var list = visible();
    if (!list.length) {
      root.appendChild(h('div', { class: 'dd-empty' }, [h('p', { text: view === 'today' ? 'No appointments booked for today.' : view === 'upcoming' ? 'No upcoming appointments.' : view === 'past' ? 'No past appointments yet.' : 'No appointments yet. Book your first one above.' })]));
      return;
    }
    var box = h('div', { class: 'dd-blist' });
    list.forEach(function (b) {
      var row = h('div', { class: 'dd-brow' }, [
        h('div', { class: 'dd-bwhen' }, [h('b', { text: fmt(b.date) }), b.time ? h('span', { text: time12(b.time) }) : null]),
        h('div', { class: 'dd-bwho' }, [h('b', { text: b.name || '(no name)' }), b.phone ? h('span', { text: D.showPhone(b.phone) }) : null, b.note ? h('p', { class: 'dd-meta', text: b.note }) : null]),
        h('span', { class: 'dd-badge ' + statusClass(b), text: statusLabel(b) }),
        h('div', { class: 'dd-row' }, b.status === 'booked' ? [
          h('button', { class: 'dd-link', type: 'button', text: 'Visited', onclick: function () { markDone(b); } }),
          h('button', { class: 'dd-link', type: 'button', text: 'Cancel', onclick: function () { setStatus(b, 'cancelled'); } }),
          h('button', { class: 'dd-link', type: 'button', text: 'No-show', onclick: function () { setStatus(b, 'noshow'); } }),
          h('button', { class: 'dd-link', type: 'button', text: 'Edit', onclick: function () { openForm(b); } })
        ] : [
          h('button', { class: 'dd-link', type: 'button', text: 'Remove', onclick: function () { removeBooking(b); } })
        ])
      ]);
      box.appendChild(row);
    });
    root.appendChild(box);
  }
  D.onSave(function () { if (!formOpen) draw(); });
  draw();
})();
