(function () {
  'use strict';
  var root = document.getElementById('billing');
  if (!window.DD || !root) return;
  var h = DD.h, D = DD;
  var rs = D.rupees;
  var view = 'ledger', formOpen = false, editId = null;
  var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
  function monthList() {
    var n = new Date(), out = [{ v: '', l: 'All time' }];
    for (var k = 0; k < 12; k++) { var d = new Date(n.getFullYear(), n.getMonth() - k, 1); out.push({ v: d.getFullYear() + '-' + pad(d.getMonth() + 1), l: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) }); }
    return out;
  }
  var ML = monthList(), curMonth = ML[1] ? ML[1].v : '';

  function nameFor(v) { var p = D.patientById(v.patientId); return p ? p.name : '(deleted patient)'; }
  function phoneFor(v) { var p = D.patientById(v.patientId); return p ? p.phone : ''; }
  function balance(v) { return Math.max(0, v.charge - v.paid); }

  function filtered() {
    return D.state.visits.filter(function (v) { return !curMonth || v.date.slice(0, 7) === curMonth; })
      .slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  }
  function totals(list) {
    return list.reduce(function (s, v) { s.charge += v.charge; s.paid += v.paid; s.due += balance(v); return s; }, { charge: 0, paid: 0, due: 0 });
  }
  function outstandingByPatient() {
    var by = {};
    D.state.visits.forEach(function (v) {
      if (balance(v) <= 0 || !v.patientId) return;
      by[v.patientId] = by[v.patientId] || { patientId: v.patientId, name: nameFor(v), phone: phoneFor(v), due: 0, n: 0 };
      by[v.patientId].due += balance(v); by[v.patientId].n++;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.due - a.due; });
  }

  function msg(t, c) { var e = document.getElementById('bill-msg'); if (e) { e.textContent = t || ''; e.className = 'dd-imsg ' + (c || ''); } }

  function addPayment(v) {
    var left = balance(v);
    var amt = window.prompt('Record a payment for ' + nameFor(v) + ' (' + v.date + ').\nOutstanding: ' + rs(left) + '\n\nAmount received (₹):', String(left));
    if (amt === null) return;
    var n = Math.max(0, Math.round(Number(amt) || 0));
    if (!n) return;
    D.updateVisit(v.id, { paid: Math.min(v.charge, v.paid + n) });
    draw(); msg('Payment of ' + rs(n) + ' recorded for ' + nameFor(v) + '.', 'ok');
  }
  function removeVisit(v) {
    if (window.confirm('Delete this billing record for ' + nameFor(v) + '?')) { D.removeVisit(v.id); draw(); }
  }

  /* ---------- form: a billing record must always be tied to a real patient record ---------- */
  var patientSel, dateInp, treatInp, noteInp, chargeInp, paidInp, modeInp, patientCountAtAdd = 0;
  function patientOptions(selected) {
    var list = D.state.patients.slice().sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    var opts = [h('option', { value: '', text: list.length ? '— Select patient —' : '— No patients yet —' })]
      .concat(list.map(function (p) { return h('option', { value: p.id, text: p.name + ' · ' + D.showPhone(p.phone) }); }));
    return opts;
  }
  function refreshPatientOptions() {
    if (!patientSel) return;
    var keep = patientSel.value;
    if (D.state.patients.length > patientCountAtAdd) keep = D.state.patients[D.state.patients.length - 1].id;
    patientCountAtAdd = D.state.patients.length;
    patientSel.textContent = '';
    patientOptions().forEach(function (o) { patientSel.appendChild(o); });
    if (D.patientById(keep)) patientSel.value = keep;
  }
  function buildForm() {
    if (!D.state.patients.length) {
      return h('div', { class: 'dd-bform' }, [
        h('p', { text: 'You do not have any patients saved yet. A billing record always needs a real patient (for the pending-bill reminders and recall tracking to work), so add the patient first.' }),
        h('div', { class: 'btn-row' }, [
          h('button', { class: 'btn accent', type: 'button', text: 'Add patient', onclick: function () { patientCountAtAdd = D.state.patients.length; D.openPatientDialog(); } }),
          h('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: closeForm })
        ])
      ]);
    }
    patientCountAtAdd = D.state.patients.length;
    patientSel = h('select', { id: 'bl-pat', required: true }, patientOptions());
    dateInp = h('input', { type: 'date' }); dateInp.value = D.iso(D.today()); dateInp.max = D.iso(D.today());
    treatInp = h('input', { type: 'text', maxlength: '80', placeholder: 'e.g. Root canal, Scaling' });
    noteInp = h('input', { type: 'text', maxlength: '200', placeholder: 'Notes (optional)' });
    chargeInp = h('input', { type: 'number', min: '0', step: '10', placeholder: '0' });
    paidInp = h('input', { type: 'number', min: '0', step: '10', placeholder: '0' });
    modeInp = h('select', null, [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['other', 'Other']].map(function (m) { return h('option', { value: m[0], text: m[1] }); }));
    function fld(label, el) { return h('div', { class: 'field' }, [h('label', { text: label }), el]); }
    return h('div', { class: 'dd-bform' }, [
      h('div', { class: 'dd-grid' }, [
        h('div', { class: 'field' }, [h('label', { text: 'Patient' }), h('div', { class: 'dd-row dd-patrow' }, [patientSel, h('button', { class: 'btn ghost', type: 'button', text: '+ New patient', onclick: function () { patientCountAtAdd = D.state.patients.length; D.openPatientDialog(); } })])]),
        fld('Date', dateInp), fld('Treatment', treatInp),
        fld('Amount charged (₹)', chargeInp), fld('Amount paid now (₹)', paidInp), fld('Payment mode', modeInp),
        fld('Note', noteInp)
      ]),
      h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn accent', type: 'button', text: editId ? 'Save changes' : 'Add billing record', onclick: submit }),
        h('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: closeForm })
      ])
    ]);
  }
  function openForm(v) {
    formOpen = true; editId = v ? v.id : null; draw();
    if (v && patientSel) {
      patientSel.value = v.patientId || ''; dateInp.value = v.date; treatInp.value = v.treatment; noteInp.value = v.note;
      chargeInp.value = v.charge || ''; paidInp.value = v.paid || ''; modeInp.value = v.mode;
    }
    if (treatInp) treatInp.focus();
  }
  function closeForm() { formOpen = false; editId = null; draw(); }
  function submit() {
    if (!patientSel || !patientSel.value) { msg('Select the patient this bill belongs to (or add them as a new patient first).', 'bad'); return; }
    if (!D.patientById(patientSel.value)) { msg('That patient could not be found — pick one from the list.', 'bad'); return; }
    var charge = Math.max(0, Math.round(Number(chargeInp.value) || 0));
    var paid = Math.min(charge, Math.max(0, Math.round(Number(paidInp.value) || 0)));
    if (!D.parse(dateInp.value)) { msg('Pick a valid date.', 'bad'); return; }
    var rec = { id: editId || D.uid(), patientId: patientSel.value, date: dateInp.value, treatment: treatInp.value, note: noteInp.value, charge: charge, paid: paid, mode: modeInp.value };
    if (editId) D.updateVisit(editId, rec); else D.addVisit(rec);
    closeForm();
    msg(editId ? 'Billing record updated.' : 'Added ₹' + charge.toLocaleString('en-IN') + ' record' + (paid ? ', ₹' + paid.toLocaleString('en-IN') + ' received.' : ', unpaid.'), 'ok');
  }

  /* ---------- render ---------- */
  var VIEWS = [['ledger', 'All records'], ['due', 'Outstanding bills']];
  function statBox(list) {
    var t = totals(list);
    var box = h('div', { class: 'dd-stats' });
    [['', rs(t.charge), 'Billed'], ['good', rs(t.paid), 'Collected'], ['hot', rs(t.due), 'Outstanding']].forEach(function (s) {
      box.appendChild(h('div', { class: 'dd-stat ' + s[0] }, [h('b', { text: s[1] }), h('span', { text: s[2] })]));
    });
    return box;
  }
  function ledgerRows(list) {
    if (!list.length) return h('div', { class: 'dd-empty' }, [h('p', { text: 'No billing records for this period yet.' })]);
    var box = h('div', { class: 'dd-blist' });
    list.forEach(function (v) {
      var bal = balance(v);
      box.appendChild(h('div', { class: 'dd-brow' }, [
        h('div', { class: 'dd-bwhen' }, [h('b', { text: v.date })]),
        h('div', { class: 'dd-bwho' }, [h('b', { text: nameFor(v) }), v.treatment ? h('span', { text: v.treatment }) : null, v.note ? h('p', { class: 'dd-meta', text: v.note }) : null]),
        h('div', { class: 'dd-bmoney' }, [
          h('span', { text: 'Charged ' + rs(v.charge) }),
          h('span', { text: 'Paid ' + rs(v.paid) }),
          bal ? h('span', { class: 'dd-money', text: 'Due ' + rs(bal) }) : h('span', { class: 'dd-badge ok', text: 'Settled' })
        ]),
        h('div', { class: 'dd-row' }, [
          bal ? h('button', { class: 'dd-link', type: 'button', text: 'Record payment', onclick: function () { addPayment(v); } }) : null,
          h('button', { class: 'dd-link', type: 'button', text: 'Edit', onclick: function () { openForm(v); } }),
          h('button', { class: 'dd-link', type: 'button', text: 'Delete', onclick: function () { removeVisit(v); } })
        ])
      ]));
    });
    return box;
  }
  function dueRows() {
    var list = outstandingByPatient();
    if (!list.length) return h('div', { class: 'dd-empty' }, [h('p', { text: 'No patient owes anything right now.' })]);
    var box = h('div', { class: 'dd-blist' });
    list.forEach(function (o) {
      box.appendChild(h('div', { class: 'dd-brow dd-brow-due' }, [
        h('div', { class: 'dd-bwho' }, [h('b', { text: o.name }), o.phone ? h('span', { text: D.showPhone(o.phone) }) : null, h('p', { class: 'dd-meta', text: o.n + ' unpaid record' + (o.n === 1 ? '' : 's') })]),
        h('span', { class: 'dd-money dd-badge hot', text: rs(o.due) + ' due' }),
        o.phone ? h('a', { class: 'btn ghost', target: '_blank', rel: 'noopener', text: 'Ask on WhatsApp', href: 'https://wa.me/' + o.phone + '?text=' + encodeURIComponent('Hello ' + o.name + ', this is ' + (D.state.clinic.trim() || 'our clinic') + '. A friendly reminder that ' + rs(o.due) + ' is pending for your treatment. You can pay at your next visit or let us know a convenient time. Thank you!') }) : null
      ]));
    });
    return box;
  }

  function draw() {
    root.textContent = '';
    root.appendChild(h('h2', { id: 'bill-h', text: 'Billing & records' }));
    root.appendChild(h('p', { text: 'Track what each visit cost, what was paid, and who still owes you. Works alongside Appointments — marking a visit “Visited” creates a record here automatically.' }));
    root.appendChild(h('div', { class: 'dd-tabs', role: 'tablist' }, VIEWS.map(function (v) {
      return h('button', { class: 'dd-tab', type: 'button', role: 'tab', 'aria-selected': String(view === v[0]), onclick: function () { view = v[0]; draw(); } }, [v[1]]);
    })));
    var bar = h('div', { class: 'dd-row', style: 'margin-bottom:1rem;justify-content:space-between' });
    if (view === 'ledger') {
      var ms = h('select', { onchange: function (e) { curMonth = e.target.value; draw(); } }, ML.map(function (m) { return h('option', { value: m.v, text: m.l }); }));
      ms.value = curMonth;
      bar.appendChild(h('div', { class: 'field', style: 'max-width:220px' }, [h('label', { text: 'Period' }), ms]));
    } else bar.appendChild(h('span'));
    bar.appendChild(h('button', { class: 'btn accent', type: 'button', text: formOpen && !editId ? 'Close form' : 'Add billing record', onclick: function () { formOpen && !editId ? closeForm() : openForm(null); } }));
    root.appendChild(bar);
    if (formOpen) root.appendChild(buildForm());
    root.appendChild(h('p', { id: 'bill-msg', class: 'dd-imsg', role: 'status' }));

    if (view === 'ledger') {
      var list = filtered();
      root.appendChild(statBox(list));
      root.appendChild(ledgerRows(list));
    } else {
      root.appendChild(dueRows());
    }
  }
  D.onSave(function () { if (!formOpen) draw(); else if (!patientSel && D.state.patients.length) draw(); else refreshPatientOptions(); });
  draw();
})();
