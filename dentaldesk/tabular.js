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
    lang: ['language', 'lang', 'messagelanguage'],
    uhid: ['uhid', 'patientid', 'pid', 'regno', 'registrationno', 'regnumber', 'registrationnumber', 'mrn', 'opdno', 'opdnumber', 'cardno', 'fileno', 'uid']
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

  /* ---------- unified rows: {name, phone, date, treatment, months, value, lang, uhid} ---------- */
  function fromTable(text, now) {
    var t = table(text); now = now || new Date();
    if (!t) return null;
    var c = findCols(t.head, ['phone', 'uhid', 'name', 'last', 'appt', 'treat', 'value', 'months', 'lang']);
    var dc = 'last' in c ? c.last : c.appt;
    if (dc === undefined && !('name' in c)) return null;
    var out = [], future = 0;
    t.body.forEach(function (r) {
      var ph = toPhone(r[c.phone]); if (!ph) return;
      var d = dc === undefined ? null : toDate(r[dc]);
      if (d && d > now) { future++; return; }
      var tr = 'treat' in c ? treat(r[c.treat] || '') : 'other', m = 'months' in c ? Math.round(Number(r[c.months])) : 0;
      var lg = String('lang' in c ? r[c.lang] : '').toLowerCase();
      out.push({ name: 'name' in c ? niceName(r[c.name]) : '', phone: ph, date: d ? iso(d) : '', treatment: tr, months: (m >= 1 && m <= 36) ? m : MONTHS[tr],
                 value: 'value' in c ? toMoney(r[c.value]) : 0, uhid: 'uhid' in c ? String(r[c.uhid] || '').trim() : '',
                 lang: /^mr|marathi|\u092E\u0930\u093E\u0920\u0940/.test(lg) ? 'mr' : /^hi|hindi|\u0939\u093F\u0902\u0926\u0940/.test(lg) ? 'hi' : 'en' });
    });
    return { rows: out, future: future };
  }
  function fromIcs(text, now) {
    now = now || new Date();
    var t = String(text).replace(/\r?\n[ \t]/g, ''), out = [], future = 0;
    t.split('BEGIN:VEVENT').slice(1).forEach(function (blk) {
      blk = blk.split('END:VEVENT')[0];
      var m = /^DTSTART[^:\n]*:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/m.exec(blk); if (!m) return;
      var d = m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : day(+m[1], +m[2], +m[3]);
      if (!d || isNaN(d)) return;
      if (d > now) { future++; return; }
      var sm = /^SUMMARY[^:\n]*:(.*)$/m.exec(blk), summary = sm ? sm[1].replace(/\\,/g, ',').replace(/\\n/g, ' ') : '';
      var plain = blk.replace(/\\n|\\,/g, ' ').replace(/[\s\-]/g, ''), pm = /(?:\+?91)?([6-9]\d{9})/.exec(plain); if (!pm) return;
      var nm = summary.replace(/(?:\+?91[\s\-]*)?[6-9][\d\s\-]{8,12}\d/g, ' ');
      TR.forEach(function (x) { nm = nm.replace(x[1], ' '); });
      nm = niceName(nm.replace(/[^A-Za-z\u0900-\u097F\s.]/g, ' ').replace(/\b(appointment|appt|patient|visit|dental|clinic|follow\s*up)\b/ig, ' '));
      var tr = treat(blk), dd = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      out.push({ name: nm, phone: pm[1], date: iso(dd), treatment: tr, months: MONTHS[tr], value: 0, uhid: '', lang: 'en' });
    });
    return { rows: out, future: future };
  }
  /* any text/csv/ics -> {rows, future} or null when no header/mobile column is found */
  function rows(text, name, now) {
    return (/\.ics$/i.test(name || '') || /BEGIN:VCALENDAR/.test(text)) ? fromIcs(text, now) : fromTable(text, now);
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
  window.DDTab = { csv: csv, rows: rows, fileText: fileText, toDate: toDate, toPhone: toPhone };
})();
