(function () {
  'use strict';
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var MONTHS = { checkup: 6, ortho: 1, pending: 1, implant: 6, extraction: 1, other: 6 };
  var TR = [['ortho', /\b(braces?|ortho|aligners?|wires?)\b/i], ['implant', /\bimplants?\b/i], ['extraction', /\b(extraction|extract|ext|surgery|wisdom)\b/i],
            ['pending', /\b(rct|root\s*canal|crown|cap|filling)\b/i], ['checkup', /\b(scaling|cleaning|check\s*-?\s*up|polish)\b/i]];
  var SKIP = /^(no|sr|mob|mobile|ph|phone|date|tel|name|patient|visit|treatment|rs|inr)$/i;
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function chk(y, m, d, now) {
    if (y < 100) y += 2000; var t = new Date(y, m - 1, d);
    return (y < 2000 || t.getMonth() !== m - 1 || t > now) ? '' : y + '-' + pad(m) + '-' + pad(d);
  }
  function parseLine(line, now) {
    var s = String(line).replace(/\s+/g, ' ').trim(), val = 0, date = '', m;
    if (s.length < 8) return null;
    s = s.replace(/(?:rs\.?|\u20B9|inr)\s*([\d,]+)/i, function (_, n) { val = Math.min(1e7, +n.replace(/,/g, '') || 0); return ' '; });
    s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/, function (x, y, mo, d) { date = chk(+y, +mo, +d, now); return ' '; });
    if (!date) s = s.replace(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/, function (x, d, mo, y) { date = chk(+y, +mo, +d, now); return ' '; });
    if (!date) s = s.replace(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s*(\d{2,4})?\b/i, function (x, d, mo, y) { date = chk(y ? +y : now.getFullYear(), MON[mo.toLowerCase()], +d, now); return ' '; });
    s = s.replace(/\+?\b91(?=[6-9]\d{9}\b)/, '');
    m = /\b([6-9]\d{4})[\s-]?(\d{5})\b/.exec(s);
    if (!m) return null;
    s = s.replace(m[0], ' ');
    var tr = 'other';
    for (var i = 0; i < TR.length; i++) { if (TR[i][1].test(s)) { tr = TR[i][0]; s = s.replace(TR[i][1], ' '); break; } }
    var name = s.replace(/[^A-Za-z\u0900-\u097F\s.]/g, ' ').split(/\s+/).filter(function (w) { return w.replace(/\./g, '') && !SKIP.test(w.replace(/\./g, '')); }).join(' ').trim().slice(0, 80);
    if (name && (name === name.toLowerCase() || name === name.toUpperCase())) name = name.replace(/\b([A-Za-z])([A-Za-z]*)/g, function (x, a, b) { return a.toUpperCase() + b.toLowerCase(); });
    return { name: name, phone: m[1] + m[2], lastVisit: date, treatment: tr, months: MONTHS[tr], value: val };
  }
  function parse(text, now) {
    var seen = {}, out = [];
    String(text || '').split(/\r?\n/).forEach(function (l) { var r = parseLine(l, now || new Date()); if (r && !seen[r.phone]) { seen[r.phone] = 1; out.push(r); } });
    return out;
  }
  window.DDImport = { parse: parse };
  var root = document.getElementById('import');
  if (!window.DD || !root) return;
  var h = DD.h, rows = [];

  function msg(t, c) { var e = document.getElementById('imp-msg'); if (e) { e.textContent = t; e.className = 'dd-imsg ' + (c || ''); } }
  function loadT() {
    return new Promise(function (ok, no) {
      if (window.Tesseract) return ok(window.Tesseract);
      var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      s.onload = function () { ok(window.Tesseract); }; s.onerror = function () { no(new Error('engine')); }; document.head.appendChild(s);
    });
  }
  function prep(file) {
    return createImageBitmap(file).then(function (bm) {
      var k = Math.min(1, 2200 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
      var x = c.getContext('2d'); try { x.filter = 'grayscale(1) contrast(1.35)'; } catch (e) {} x.drawImage(bm, 0, 0, c.width, c.height); return c;
    });
  }
  function ocr(file) {
    msg('Loading the reader (first time only, about 10 MB)\u2026');
    return Promise.all([loadT(), prep(file)]).then(function (a) {
      return a[0].recognize(a[1], 'eng', { logger: function (m) { if (m.status === 'recognizing text') msg('Reading photo\u2026 ' + Math.round(m.progress * 100) + '%'); } });
    }).then(function (r) { return r.data.text; });
  }
  function fromText(t) {
    var m = window.DDTab && DDTab.patients(t);
    if (m && m.length) return fromRows(m, true);
    fromRows(parse(t));
  }
  function fromRows(list, structured) {
    var have = {}; DD.all().forEach(function (d) { have[d.p.phone] = 1; });
    rows = list.map(function (r) { r.dup = !!have['91' + r.phone]; r.on = !r.dup && !!r.name && !!r.lastVisit; return r; });
    if (!rows.length) { msg('No patients found. Each line needs a 10-digit mobile number. Try a clearer photo, or paste the list.', 'bad'); table(); return; }
    msg(rows.length + (structured ? ' patient(s) found from your file columns.' : ' line(s) read.') + ' Check every row, fix mistakes, then add. Rows with a missing last-visit date need one before they can be added.', 'ok'); table();
  }
  function table() {
    var box = document.getElementById('imp-out'); box.textContent = '';
    if (!rows.length) return;
    function ok(r) { return !r.dup && r.name.trim() && /^[6-9]\d{9}$/.test(String(r.phone).replace(/\D/g, '')) && /^\d{4}-\d{2}-\d{2}$/.test(r.lastVisit) && r.months >= 1; }
    function rowEl(r) {
      var cb, tr;
      function sync() { tr.className = (r.dup ? 'dup ' : '') + (ok(r) ? '' : 'bad'); cb.disabled = !ok(r); if (!ok(r)) { r.on = false; cb.checked = false; } }
      function inp(k, type) { var i = h('input', { type: type || 'text', 'aria-label': k, class: (k === 'name' || k === 'lastVisit' || k === 'phone') ? 'need' : null, oninput: function () { r[k] = k === 'value' ? Number(i.value) || 0 : i.value; sync(); } }); i.value = r[k] == null ? '' : r[k]; return i; }
      cb = h('input', { type: 'checkbox', 'aria-label': 'Include', onchange: function (e) { r.on = e.target.checked; } }); cb.checked = r.on;
      var sel = h('select', { 'aria-label': 'treatment', onchange: function (e) { r.treatment = e.target.value; r.months = MONTHS[r.treatment]; } }, Object.keys(DD.TREATMENTS).map(function (k) { return h('option', { value: k, text: DD.TREATMENTS[k].label }); })); sel.value = r.treatment;
      tr = h('tr', null, [h('td', null, [cb]), h('td', null, [inp('name')]), h('td', null, [inp('phone', 'tel')]), h('td', null, [inp('lastVisit', 'date')]), h('td', null, [sel]), h('td', null, [inp('value', 'number')]), h('td', { text: r.dup ? 'Already added' : '' })]);
      sync(); return tr;
    }
    var body = h('tbody'); rows.forEach(function (r) { body.appendChild(rowEl(r)); });
    box.appendChild(h('div', { class: 'dd-itw' }, [h('table', null, [h('thead', null, [h('tr', null, ['', 'Name', 'Mobile', 'Last visit', 'Treatment', '\u20B9 pending', ''].map(function (t) { return h('th', { text: t }); }))]), body])]));
    box.appendChild(h('div', { class: 'btn-row' }, [h('button', { class: 'btn accent', type: 'button', text: 'Add selected patients', onclick: addAll }), h('button', { class: 'btn ghost', type: 'button', text: 'Clear', onclick: function () { rows = []; table(); msg(''); } })]));
  }
  function addAll() {
    var n = 0, bad = 0; rows.forEach(function (r) { if (!r.on) return; var p = String(r.phone).replace(/\D/g, '');
      if (DD.add({ name: r.name.trim(), phone: p, treatment: r.treatment, lastVisit: r.lastVisit, months: r.months, value: r.value || 0, lang: r.lang || 'en' })) { n++; r.on = false; r.dup = true; } else bad++; });
    msg(n + ' patient(s) added.' + (bad ? ' ' + bad + ' could not be added, check those rows.' : ''), n ? 'ok' : 'bad'); table();
  }
  function fileIn(label, accept, fn, cap) {
    var i = h('input', { type: 'file', accept: accept, hidden: true, onchange: function () { var f = i.files[0]; i.value = ''; if (f) fn(f); } }); if (cap) i.setAttribute('capture', 'environment');
    return h('label', { class: 'btn ghost', tabindex: '0', onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); i.click(); } } }, [label, i]);
  }
  root.appendChild(h('h2', { id: 'imp-h', text: 'Import your register' }));
  root.appendChild(h('p', { text: 'Do not type patients one by one. Upload the Excel/CSV list from the software you already use (columns like Name, Mobile, Last visit, Treatment, Pending amount are picked up automatically), or take a photo of your OPD register. You check every row before anything is added.' }));
  root.appendChild(h('p', { class: 'muted', style: 'font-size:.9rem', text: 'The photo is read inside this browser and is never uploaded. Printed or neat writing works best; messy handwriting needs more corrections, which is why you review every row.' }));
  var ta = h('textarea', { id: 'imp-ta', placeholder: 'Or paste rows here, one patient per line:\nRahul Patil, 98221 12345, RCT, 12/03/2026', 'aria-label': 'Paste patient list' });
  root.appendChild(h('div', { class: 'dd-iin' }, [
    fileIn('Photo of register', 'image/*', function (f) { ocr(f).then(fromText, function () { msg('Could not read the photo here. Check your internet for the first load, or paste the list below.', 'bad'); }); }, true),
    fileIn('Excel/CSV export', '.xlsx,.xls,.csv,.tsv,.txt,text/csv,text/plain', function (f) { if (f.size > 5e6) { msg('File is too large (max 5 MB).', 'bad'); return; } msg('Reading file\u2026'); DDTab.fileText(f).then(fromText, function () { msg('Could not read this file. For .xlsx you need internet once; or save it as CSV and try again.', 'bad'); }); })]));
  root.appendChild(ta);
  root.appendChild(h('div', { class: 'btn-row', style: 'margin-top:.7rem' }, [h('button', { class: 'btn', type: 'button', text: 'Read pasted list', onclick: function () { fromText(ta.value); } })]));
  root.appendChild(h('p', { id: 'imp-msg', class: 'dd-imsg', role: 'status' }));
  root.appendChild(h('div', { id: 'imp-out' }));
})();
