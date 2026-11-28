(function () {
  'use strict';
  var root = document.getElementById('sync');
  if (!window.DD || !root || !window.DDTab) return;
  var h = DD.h, found = [];
  function msg(t, c) { var e = document.getElementById('sync-msg'); if (e) { e.textContent = t; e.className = 'dd-imsg ' + (c || ''); } }
  function fmt(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }

  function analyse(list) {
    var by = {}; DD.all().forEach(function (d) { by[d.p.phone] = d; });
    var out = [], matched = 0;
    list.forEach(function (v) {
      var d = by['91' + v.phone]; if (!d) return; matched++;
      if (v.date > d.p.lastVisit) out.push({ id: d.p.id, name: d.p.name, from: d.p.lastVisit, to: v.date, late: d.late > 0 });
    });
    return { total: list.length, matched: matched, changes: out };
  }
  function show(r) {
    found = r.changes;
    var box = document.getElementById('sync-out'); box.textContent = '';
    if (!r.total) { msg('No visits found. Each row/event needs a date and the patient\u2019s 10-digit mobile number.', 'bad'); return; }
    if (!r.changes.length) { msg(r.total + ' visit(s) read, ' + r.matched + ' match your patients, but none is newer than the last visit already saved. Nothing to update.', 'ok'); return; }
    msg(r.total + ' visit(s) read, ' + r.matched + ' match your patients. ' + r.changes.length + ' will be marked Visited:', 'ok');
    var body = h('tbody', null, r.changes.slice(0, 200).map(function (c) {
      return h('tr', null, [h('td', { text: c.name }), h('td', { text: fmt(c.from) }), h('td', { text: '\u2192 ' + fmt(c.to) })]);
    }));
    box.appendChild(h('div', { class: 'dd-itw' }, [h('table', { style: 'min-width:0' }, [h('thead', null, [h('tr', null, ['Patient', 'Last visit now', 'Came on'].map(function (t) { return h('th', { text: t }); }))]), body])]));
    box.appendChild(h('div', { class: 'btn-row' }, [
      h('button', { class: 'btn accent', type: 'button', text: 'Mark ' + r.changes.length + ' as Visited', onclick: apply }),
      h('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: function () { found = []; box.textContent = ''; msg(''); } })]));
  }
  function apply() {
    var n = found.length;
    found.forEach(function (c) { DD.visited(c.id, c.to, true); });
    DD.save(); DD.render(); found = [];
    document.getElementById('sync-out').textContent = '';
    msg(n + ' patient(s) marked Visited. They have left your call list.', 'ok');
  }
  function read(f) {
    if (f.size > 5e6) { msg('File is too large (max 5 MB).', 'bad'); return; }
    msg('Reading file\u2026');
    DDTab.fileText(f).then(function (t) { show(analyse(DDTab.visits(t, f.name))); }, function () { msg('Could not read this file. Try saving it as CSV.', 'bad'); });
  }
  var inp = h('input', { type: 'file', accept: '.ics,.xlsx,.xls,.csv,.tsv,.txt', hidden: true, onchange: function () { var f = inp.files[0]; inp.value = ''; if (f) read(f); } });
  root.appendChild(h('h2', { id: 'sync-h', text: 'Stop calling patients who already came' }));
  root.appendChild(h('p', { text: 'Upload your appointment list: Google Calendar (.ics), Excel or CSV. Anyone who visited after the date saved here is marked Visited automatically, so they leave your call list. You do not have to tap Visited one by one.' }));
  root.appendChild(h('p', { class: 'muted', style: 'font-size:.9rem', text: 'Each row or calendar event needs the patient\u2019s 10-digit mobile number (in the event title or description for calendar files) and the visit date. Future appointments are ignored. You see the changes before they are applied.' }));
  root.appendChild(h('div', { class: 'dd-iin' }, [h('label', { class: 'btn ghost', tabindex: '0', onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } } }, ['Upload appointments', inp])]));
  root.appendChild(h('p', { id: 'sync-msg', class: 'dd-imsg', role: 'status' }));
  root.appendChild(h('div', { id: 'sync-out' }));
})();
