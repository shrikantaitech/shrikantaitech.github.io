(function () {
  'use strict';
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var MONTHS = { checkup: 6, ortho: 1, pending: 1, implant: 6, extraction: 1, other: 6 };
  var TR = [['ortho', /\b(braces?|ortho|aligners?|wires?)\b/i], ['implant', /\bimplants?\b/i], ['extraction', /\b(extraction|extract|ext|surgery|wisdom)\b/i],
            ['pending', /\b(rct|root\s*canal|crown|cap|filling)\b/i], ['checkup', /\b(scaling|cleaning|check\s*-?\s*up|polish)\b/i]];
  var COLS = {
    name: ['name', 'patientname', 'patient', 'fullname', 'customername'],
    phone: ['mobile', 'mobileno', 'mobilenumber', 'phone', 'phoneno', 'phonenumber', 'contact', 'contactno', 'whatsapp', 'whatsappno', 'cell'],
    last: ['lastvisit', 'lastvisitdate', 'lastvisited', 'lastappointment', 'lastseen', 'visitdate', 'dateofvisit', 'date'],
    appt: ['appointmentdate', 'appointment', 'apptdate', 'visitdate', 'date', 'start', 'startdate', 'datetime', 'scheduled'],
    treat: ['treatment', 'lasttreatment', 'procedure', 'service', 'diagnosis', 'complaint'],
    value: ['pending', 'pendingamount', 'balance', 'balancedue', 'dueamount', 'due', 'outstanding', 'pendingvalue', 'amountpending'],
    months: ['recall', 'recallmonths', 'recallafter', 'followupmonths'],
    lang: ['language', 'lang', 'messagelanguage']
  };
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function day(y, m, d) { if (y < 100) y += 2000; var t = new Date(y, m - 1, d); return (y < 2000 || t.getMonth() !== m - 1 || t.getDate() !== d) ? null : t; }

  /* ---------- values ---------- */
  function toDate(v) {
    var s = String(v == null ? '' : v).trim(), m;
    if (!s) return null;
    if (/^\d{5}(\.\d+)?$/.test(s) && +s > 30000 && +s < 60000) { var e = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5); return day(e.getUTCFullYear(), e.getUTCMonth() + 1, e.getUTCDate()); }
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return day(+m[1], +m[2], +m[3]);
    if ((m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/.exec(s))) return day(+m[3], +m[2], +m[1]);
    if ((m = /^(\d{1,2})[\s\-]*([A-Za-z]{3})[a-z]*\.?,?[\s\-]*(\d{2,4})/.exec(s)) && MON[m[2].toLowerCase()]) return day(+m[3], MON[m[2].toLowerCase()], +m[1]);
    return null;
  }
  function toPhone(v) {
    var s = String(v == null ? '' : v).trim();
    if (/^\d(\.\d+)?e\+\d+$/i.test(s)) s = String(Math.round(Number(s)));
    var d = s.replace(/\D/g, '');
    if (d.length > 10) d = d.slice(-10);
    return /^[6-9]\d{9}$/.test(d) ? d : '';
  }
  function toMoney(v) { var n = Number(String(v || '').replace(/[^\d.]/g, '')); return n > 0 ? Math.min(1e7, Math.round(n)) : 0; }
  function treat(s) { for (var i = 0; i < TR.length; i++) if (TR[i][1].test(s)) return TR[i][0]; return 'other'; }
  function niceName(n) {
    n = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    return (n && (n === n.toLowerCase() || n === n.toUpperCase())) ? n.replace(/\b([A-Za-z])([A-Za-z]*)/g, function (x, a, b) { return a.toUpperCase() + b.toLowerCase(); }) : n;
  }

  /* ---------- CSV ---------- */
  function csv(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var first = text.split(/\r?\n/)[0] || '', dl = ',';
    [';', '\t', '|'].forEach(function (c) { if (first.split(c).length > first.split(dl).length) dl = c; });
    var rows = [], row = [], cell = '', q = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === dl) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(function (x) { return x.trim(); })) rows.push(row); row = []; }
      else cell += c;
    }
    row.push(cell); if (row.some(function (x) { return x.trim(); })) rows.push(row);
    return rows;
  }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function findCols(head, want) {
    var idx = {}, used = {};
    want.forEach(function (k) {
      for (var j = 0; j < head.length; j++) if (!used[j] && COLS[k].indexOf(norm(head[j])) >= 0) { idx[k] = j; used[j] = 1; return; }
    });
    return idx;
  }
  function table(text) {
    var rows = csv(text), hi = -1, i;
    for (i = 0; i < Math.min(rows.length, 8); i++) { var c = findCols(rows[i], ['phone']); if ('phone' in c) { hi = i; break; } }
    return hi < 0 ? null : { head: rows[hi], body: rows.slice(hi + 1) };
  }

  /* ---------- patients from a table ---------- */
  function patients(text, now) {
    var t = table(text); now = now || new Date();
    if (!t) return null;
    var c = findCols(t.head, ['phone', 'name', 'last', 'treat', 'value', 'months', 'lang']);
    if (!('name' in c) || !('last' in c)) return null;
    var seen = {}, out = [];
    t.body.forEach(function (r) {
      var ph = toPhone(r[c.phone]); if (!ph || seen[ph]) return; seen[ph] = 1;
      var d = toDate(r[c.last]); if (d && d > now) d = null;
      var tr = 'treat' in c ? treat(r[c.treat] || '') : 'other', m = 'months' in c ? Math.round(Number(r[c.months])) : 0;
      var lg = String('lang' in c ? r[c.lang] : '').toLowerCase();
      out.push({ name: niceName(r[c.name]), phone: ph, lastVisit: d ? iso(d) : '', treatment: tr, months: (m >= 1 && m <= 36) ? m : MONTHS[tr], value: 'value' in c ? toMoney(r[c.value]) : 0,
                 lang: /^mr|marathi|\u092E\u0930\u093E\u0920\u0940/.test(lg) ? 'mr' : /^hi|hindi|\u0939\u093F\u0902\u0926\u0940/.test(lg) ? 'hi' : 'en' });
    });
    return out;
  }

  /* ---------- visits: [{phone, date}] latest per phone ---------- */
  function visitsCsv(text, now) {
    var t = table(text); now = now || new Date();
    if (!t) return [];
    var c = findCols(t.head, ['phone', 'appt']); if (!('appt' in c)) return [];
    var best = {};
    t.body.forEach(function (r) {
      var ph = toPhone(r[c.phone]), d = toDate(r[c.appt]);
      if (!ph || !d || d > now) return;
      if (!best[ph] || d > best[ph]) best[ph] = d;
    });
    return Object.keys(best).map(function (k) { return { phone: k, date: iso(best[k]) }; });
  }
  function visitsIcs(text, now) {
    now = now || new Date();
    var t = String(text).replace(/\r?\n[ \t]/g, ''), best = {};
    t.split('BEGIN:VEVENT').slice(1).forEach(function (blk) {
      blk = blk.split('END:VEVENT')[0];
      var m = /^DTSTART[^:\n]*:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/m.exec(blk); if (!m) return;
      var d = m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : day(+m[1], +m[2], +m[3]);
      if (!d || isNaN(d) || d > now) return;
      var text2 = blk.replace(/\\n|\\,/g, ' ').replace(/[\s\-]/g, ''), pm = /(?:\+?91)?([6-9]\d{9})/.exec(text2); if (!pm) return;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      if (!best[pm[1]] || d > best[pm[1]]) best[pm[1]] = d;
    });
    return Object.keys(best).map(function (k) { return { phone: k, date: iso(best[k]) }; });
  }

  /* ---------- files ---------- */
  function loadX() {
    return new Promise(function (ok, no) {
      if (window.XLSX) return ok(window.XLSX);
      var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = function () { ok(window.XLSX); }; s.onerror = function () { no(new Error('xlsx')); }; document.head.appendChild(s);
    });
  }
  function fileText(f) {
    return new Promise(function (ok, no) {
      var r = new FileReader(), x = /\.xlsx?$/i.test(f.name);
      r.onerror = function () { no(new Error('read')); };
      r.onload = function () {
        if (!x) return ok(String(r.result));
        loadX().then(function (X) {
          var wb = X.read(r.result, { type: 'array', cellDates: true }), ws = wb.Sheets[wb.SheetNames[0]];
          var rows = X.utils.sheet_to_json(ws, { header: 1, raw: true, blankrows: false, defval: '' });
          ok(rows.map(function (r) {
            return r.map(function (c) { c = c instanceof Date ? iso(c) : String(c); return /[",\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',');
          }).join('\n'));
        }, no);
      };
      if (x) r.readAsArrayBuffer(f); else r.readAsText(f);
    });
  }
  window.DDTab = { csv: csv, patients: patients, visits: function (text, name, now) { return /\.ics$/i.test(name || '') || /BEGIN:VCALENDAR/.test(text) ? visitsIcs(text, now) : visitsCsv(text, now); }, fileText: fileText, toDate: toDate, toPhone: toPhone };
})();
