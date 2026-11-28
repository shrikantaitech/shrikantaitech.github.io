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
  var h = DD.h, plan = null;

  function msg(t, c) { var e = document.getElementById('imp-msg'); if (e) { e.textContent = t; e.className = 'dd-imsg ' + (c || ''); } }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fmt(i) { var p = i.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }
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

  /* ---------- one engine for every source: new / visit / same / duplicate ---------- */
  function collapse(list) {
    var out = [];
    list.forEach(function (r) {
      var f = out.filter(function (o) {
        return o.phone === r.phone && ((o.uhid && r.uhid && o.uhid.toLowerCase() === r.uhid.toLowerCase()) || (o.name && r.name && DD.sameName(o.name, r.name)) || (!o.name && !r.name));
      })[0];
      if (!f) { out.push(r); return; }
      if (r.date > f.date) { f.date = r.date; f.treatment = r.treatment; f.months = r.months; }
      f.value = Math.max(f.value, r.value); if (r.name && r.name.length > (f.name || '').length) f.name = r.name; if (!f.uhid) f.uhid = r.uhid;
    });
    return out;
  }
  function build(list, future) {
    var P = { fresh: [], visits: [], same: 0, dupInFile: list.length, noName: 0, future: future || 0, family: 0 };
    list = collapse(list); P.dupInFile -= list.length;
    list.forEach(function (r) {
      var ex = r.name || r.uhid ? DD.find(r.phone, r.name, r.uhid) : null;
      if (!ex && !r.name) { var all = DD.samePhone(r.phone); if (all.length === 1) ex = all[0]; }
      if (ex) {
        if (r.date && r.date > ex.lastVisit) P.visits.push({ id: ex.id, name: ex.name, uhid: ex.uhid, from: ex.lastVisit, to: r.date, treatment: r.treatment, months: r.months, value: r.value, on: true });
        else P.same++;
        return;
      }
      if (!r.name) { P.noName++; return; }
      if (DD.samePhone(r.phone).length) P.family++;
      P.fresh.push({ name: r.name, phone: r.phone, lastVisit: r.date, treatment: r.treatment, months: r.months, value: r.value, lang: r.lang || 'en', uhid: r.uhid || '', on: !!r.date });
    });
    return P;
  }
  function fromText(t, fname) {
    var res = window.DDTab.rows(t, fname), list, fut = 0;
    if (res && res.rows.length) { list = res.rows; fut = res.future; }
    else if (res === null || !res.rows.length) {
      list = parse(t).map(function (r) { return { name: r.name, phone: r.phone, date: r.lastVisit, treatment: r.treatment, months: r.months, value: r.value, uhid: '', lang: 'en' }; });
      if (res) fut = res.future;
    }
    if (!list.length) { plan = null; show(); msg(fut ? 'Only future appointments found. They are ignored until the patient has visited.' : 'No patients found. Each row needs a 10-digit mobile number. Excel/CSV needs a header row like Name, Mobile, Last visit.', 'bad'); return; }
    plan = build(list, fut); show();
  }

  /* ---------- preview ---------- */
  function ok(r) { return r.name.trim() && /^[6-9]\d{9}$/.test(String(r.phone).replace(/\D/g, '')) && /^\d{4}-\d{2}-\d{2}$/.test(r.lastVisit) && r.months >= 1 && !DD.find(r.phone, r.name, r.uhid); }
  function counts() { var n = 0; plan.fresh.forEach(function (r) { if (r.on && ok(r)) n++; }); var v = plan.visits.filter(function (x) { return x.on; }).length; return { n: n, v: v }; }
  function chip(n, t) { return n ? h('span', { class: 'dd-chip', text: n + ' ' + t }) : null; }
  function show() {
    var box = document.getElementById('imp-out'); box.textContent = '';
    if (!plan) return;
    var c = counts();
    box.appendChild(h('div', { class: 'dd-chips' }, [chip(plan.fresh.length, 'new patient' + (plan.fresh.length === 1 ? '' : 's')), chip(plan.visits.length, 'came for a visit'), chip(plan.same, 'already up to date'),
      chip(plan.dupInFile, 'duplicate row' + (plan.dupInFile === 1 ? '' : 's') + ' merged'), chip(plan.family, 'share a mobile with family'), chip(plan.noName, 'skipped (not in your list, no name)'), chip(plan.future, 'future appointment' + (plan.future === 1 ? '' : 's') + ' ignored')]));
    if (plan.fresh.length) {
      box.appendChild(h('h3', { text: 'New patients', class: 'dd-sub' }));
      var body = h('tbody');
      plan.fresh.forEach(function (r) {
        var cb, tr;
        function sync() { tr.className = ok(r) ? '' : 'bad'; cb.disabled = !ok(r); if (!ok(r)) { r.on = false; cb.checked = false; } upd(); }
        function inp(k, type) { var i = h('input', { type: type || 'text', 'aria-label': k, class: (k === 'name' || k === 'lastVisit' || k === 'phone') ? 'need' : null, oninput: function () { r[k] = k === 'value' ? Number(i.value) || 0 : i.value; if (k === 'lastVisit' && ok(r) && !cb.checked) { r.on = true; cb.checked = true; } sync(); } }); i.value = r[k] || ''; return i; }
        cb = h('input', { type: 'checkbox', 'aria-label': 'Include', onchange: function (e) { r.on = e.target.checked; upd(); } }); cb.checked = r.on && ok(r);
        var sel = h('select', { 'aria-label': 'treatment', onchange: function (e) { r.treatment = e.target.value; r.months = MONTHS[r.treatment]; } }, Object.keys(DD.TREATMENTS).map(function (k) { return h('option', { value: k, text: DD.TREATMENTS[k].label }); })); sel.value = r.treatment;
        tr = h('tr', null, [h('td', null, [cb]), h('td', null, [inp('name')]), h('td', null, [inp('phone', 'tel')]), h('td', null, [inp('lastVisit', 'date')]), h('td', null, [sel]), h('td', null, [inp('value', 'number')])]);
        tr.className = ok(r) ? '' : 'bad'; body.appendChild(tr);
      });
      box.appendChild(h('div', { class: 'dd-itw' }, [h('table', null, [h('thead', null, [h('tr', null, ['', 'Name', 'Mobile', 'Last visit', 'Treatment', '\u20B9 pending'].map(function (t) { return h('th', { text: t }); }))]), body])]));
      box.appendChild(h('p', { class: 'muted', style: 'font-size:.88rem', text: 'Red rows need a valid name, mobile and last-visit date. Every new patient gets a UHID automatically.' }));
    }
    if (plan.visits.length) {
      box.appendChild(h('h3', { text: 'Visited since last record', class: 'dd-sub' }));
      var vb = h('tbody');
      plan.visits.forEach(function (v) {
        var cb = h('input', { type: 'checkbox', 'aria-label': 'Include', onchange: function (e) { v.on = e.target.checked; upd(); } }); cb.checked = true;
        vb.appendChild(h('tr', null, [h('td', null, [cb]), h('td', { text: v.name + (v.uhid ? ' (' + v.uhid + ')' : '') }), h('td', { text: fmt(v.from) }), h('td', { text: '\u2192 ' + fmt(v.to) })]));
      });
      box.appendChild(h('div', { class: 'dd-itw' }, [h('table', { style: 'min-width:0' }, [h('thead', null, [h('tr', null, ['', 'Patient', 'Last visit now', 'Came on'].map(function (t) { return h('th', { text: t }); }))]), vb])]));
    }
    var go = h('button', { class: 'btn accent', type: 'button', id: 'imp-go', onclick: apply });
    box.appendChild(h('div', { class: 'btn-row' }, [go, h('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: function () { plan = null; show(); msg(''); } })]));
    function upd() { var k = counts(); go.textContent = 'Apply (' + (k.n + k.v) + ')'; go.disabled = !(k.n + k.v); }
    upd();
    msg(plan.fresh.length + plan.visits.length ? 'Check the list, then press Apply. Nothing is saved until you do.' : 'Nothing to add or update. Everyone in this file is already up to date.', plan.fresh.length + plan.visits.length ? 'ok' : '');
  }
  function apply() {
    var added = 0, bad = 0, upd = 0, first = '', last = '';
    plan.fresh.forEach(function (r) {
      if (!r.on || !ok(r)) return;
      var before = DD.state.patients.length;
      if (DD.add({ name: r.name.trim(), phone: String(r.phone).replace(/\D/g, ''), treatment: r.treatment, lastVisit: r.lastVisit, months: r.months, value: r.value || 0, lang: r.lang || 'en', uhid: r.uhid || '' }) && DD.state.patients.length > before) added++; else bad++;
    });
    plan.visits.forEach(function (v) { if (!v.on) return; DD.visited(v.id, v.to, true); var f = {}; if (v.treatment !== 'other') { f.treatment = v.treatment; f.months = v.months; } if (v.value > 0) f.value = v.value; if (Object.keys(f).length) DD.patch(v.id, f); upd++; });
    DD.dedupe(); DD.save(); DD.render();
    var ps = DD.state.patients; if (added) { first = ps[ps.length - added].uhid; last = ps[ps.length - 1].uhid; }
    msg((added ? added + ' new patient(s) added' + (first ? ' (' + (first === last ? first : first + ' to ' + last) + ')' : '') + '. ' : '') + (upd ? upd + ' marked Visited. ' : '') + (bad ? bad + ' skipped (already exist).' : ''), 'ok');
    plan = null; document.getElementById('imp-out').textContent = '';
  }

  /* ---------- inputs: type one line, drop a file, photo, paste ---------- */
  function quick() {
    var qi = document.getElementById('imp-q'), res = parse(qi.value), r = res[0];
    if (!r || !r.name) { msg('Type name and 10-digit mobile, for example: Ravi Patil 98909 64512 RCT', 'bad'); return; }
    var ex = DD.find(r.phone, r.name, '');
    if (ex) { DD.visited(ex.id, iso(new Date()), true); DD.save(); DD.render(); msg(ex.name + ' (' + ex.uhid + ') is already in your list. Marked Visited today.', 'ok'); qi.value = ''; return; }
    if (DD.add({ name: r.name, phone: r.phone, treatment: r.treatment, lastVisit: r.lastVisit || iso(new Date()), months: r.months, value: r.value, lang: /[\u0900-\u097F]/.test(r.name) ? 'mr' : 'en' })) {
      var p = DD.state.patients[DD.state.patients.length - 1];
      msg(p.name + ' added with UHID ' + p.uhid + '. Last visit set to ' + (r.lastVisit ? fmt(r.lastVisit) : 'today') + '.', 'ok'); qi.value = ''; qi.focus();
    } else msg('Could not add. Check the name and mobile number.', 'bad');
  }
  function handle(f) {
    if (!f) return;
    if (/^image\//.test(f.type)) { ocr(f).then(function (t) { fromText(t); }, function () { msg('Could not read the photo here. Check your internet for the first load, or paste the list below.', 'bad'); }); return; }
    if (f.size > 5e6) { msg('File is too large (max 5 MB).', 'bad'); return; }
    msg('Reading file\u2026');
    DDTab.fileText(f).then(function (t) { fromText(t, f.name); }, function () { msg('Could not read this file. For .xlsx you need internet once; or save it as CSV and try again.', 'bad'); });
  }
  var fi = h('input', { type: 'file', accept: '.xlsx,.xls,.csv,.tsv,.txt,.ics,image/*', hidden: true, onchange: function () { var f = fi.files[0]; fi.value = ''; handle(f); } });
  var cam = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: function () { var f = cam.files[0]; cam.value = ''; handle(f); } }); cam.setAttribute('capture', 'environment');
  var drop = h('div', { class: 'dd-drop', tabindex: '0', role: 'button', 'aria-label': 'Choose or drop a file', onclick: function () { fi.click(); }, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } } }, [
    h('b', { text: 'Drop a file here, or tap to choose' }), h('span', { text: 'Excel, CSV, Google Calendar (.ics) or a photo. New patients are added, patients who came are marked Visited, nobody is added twice.' })]);
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('on'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('on'); }); });
  drop.addEventListener('drop', function (e) { handle(e.dataTransfer && e.dataTransfer.files[0]); });
  var ta = h('textarea', { id: 'imp-ta', placeholder: 'One patient per line:\nRahul Patil, 98221 12345, RCT, 12/03/2026', 'aria-label': 'Paste patient list' });
  var qi = h('input', { id: 'imp-q', type: 'text', maxlength: 120, placeholder: 'Ravi Patil 98909 64512 RCT', 'aria-label': 'Quick add one patient', autocomplete: 'off', onkeydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); quick(); } } });

  root.appendChild(h('h2', { id: 'imp-h', text: 'Add patients in seconds' }));
  root.appendChild(h('p', { text: 'No typing form needed. Every patient gets a unique UHID, and the same patient is never saved twice (same mobile and same name, or same UHID, counts as one patient).' }));
  root.appendChild(h('h3', { class: 'dd-sub', text: '1. Type one line' }));
  root.appendChild(h('div', { class: 'dd-qrow' }, [qi, h('button', { class: 'btn accent', type: 'button', text: 'Add', onclick: quick })]));
  root.appendChild(h('p', { class: 'muted', style: 'font-size:.88rem;margin-top:.4rem', text: 'Name, mobile and treatment. Last visit is taken as today. Type a date like 12/03/2026 to change it. If the patient already exists, they are marked Visited today.' }));
  root.appendChild(h('h3', { class: 'dd-sub', text: '2. Or bring your existing list' }));
  root.appendChild(drop); root.appendChild(fi); root.appendChild(cam);
  root.appendChild(h('div', { class: 'dd-iin' }, [h('button', { class: 'btn ghost', type: 'button', text: 'Take photo of register', onclick: function () { cam.click(); } })]));
  root.appendChild(h('details', { class: 'dd-paste' }, [h('summary', { text: 'Or paste a list' }), ta, h('div', { class: 'btn-row', style: 'margin-top:.7rem' }, [h('button', { class: 'btn', type: 'button', text: 'Read pasted list', onclick: function () { fromText(ta.value); } })])]));
  root.appendChild(h('p', { class: 'muted', style: 'font-size:.88rem', text: 'Files and photos are read inside this browser and never uploaded. For Excel/CSV, a header row like Name, Mobile, Last visit, Treatment, Pending amount, UHID is picked up automatically. Your own UHIDs are kept if the file has them.' }));
  root.appendChild(h('p', { id: 'imp-msg', class: 'dd-imsg', role: 'status' }));
  root.appendChild(h('div', { id: 'imp-out' }));
})();
