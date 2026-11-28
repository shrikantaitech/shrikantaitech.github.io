(function () {
  'use strict';

  var KEY = 'sai_dd_recall_v1';
  var RECENT_DAYS = 7;
  var SOON_DAYS = 30;

  var TREATMENTS = {
    checkup:    { label: 'Check-up & cleaning',        months: 6,
                  en: 'dental check-up and cleaning', mr: 'दंत तपासणी व स्वच्छता', hi: 'दंत जांच और सफाई' },
    ortho:      { label: 'Braces / aligners',          months: 1,
                  en: 'braces adjustment visit',      mr: 'ब्रेसेस ॲडजस्टमेंट',     hi: 'ब्रेसेस एडजस्टमेंट' },
    pending:    { label: 'Root canal / crown / filling in progress', months: 1,
                  en: 'follow-up for your pending treatment', mr: 'बाकी उपचारासाठी पुढील भेट', hi: 'बाकी इलाज की अगली विज़िट' },
    implant:    { label: 'Implant review',             months: 6,
                  en: 'implant review',               mr: 'इम्प्लांट तपासणी',        hi: 'इम्प्लांट की जांच' },
    extraction: { label: 'Extraction / surgery review', months: 1,
                  en: 'post-procedure review',        mr: 'उपचारानंतरची तपासणी',     hi: 'इलाज के बाद की जांच' },
    other:      { label: 'Other follow-up',            months: 6,
                  en: 'follow-up visit',              mr: 'पुढील तपासणी',            hi: 'फॉलो-अप विज़िट' }
  };

  var TEMPLATES = {
    en: function (n, c, r, d) {
      return 'Hello ' + n + ', a gentle reminder from ' + (c || 'our clinic') + '.\nRegarding: ' + r + '.\nYour last visit was on ' + d + ', and it is now time for your next visit.\nPlease reply to this message and we will find a convenient slot. Thank you!';
    },
    mr: function (n, c, r, d) {
      return 'नमस्कार ' + n + ', ' + (c || 'आमचे क्लिनिक') + ' कडून आठवण.\nविषय: ' + r + '.\nतुमची शेवटची भेट ' + d + ' रोजी होती. आता पुढील भेट घेण्याची वेळ झाली आहे.\nसोयीची वेळ ठरवण्यासाठी कृपया या मेसेजला उत्तर द्या. धन्यवाद!';
    },
    hi: function (n, c, r, d) {
      return 'नमस्ते ' + n + ', ' + (c || 'हमारे क्लिनिक') + ' की ओर से याद दिलाना चाहते हैं।\nविषय: ' + r + '।\nआपकी पिछली विज़िट ' + d + ' को थी। अब अगली विज़िट का समय हो गया है।\nसुविधाजनक समय तय करने के लिए कृपया इस संदेश का उत्तर दें। धन्यवाद!';
    }
  };

  var state = { clinic: '', patients: [], tab: 'call', recovered: [], log: [], q: '', bookings: [], visits: [] };
  var saveListeners = [];
  var LOG_KINDS = { sent: 1, back: 1, visited: 1, added: 1 };
  var memoryOnly = false;
  var editingId = null;

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }

  function h(tag, attrs, kids) {
    var e = document.createElement(tag), k, v;
    if (attrs) for (k in attrs) {
      v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) {
      if (c == null) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function parse(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getMonth() === +m[2] - 1 ? d : null;
  }
  function addMonths(d, n) {
    var t = new Date(d.getFullYear(), d.getMonth() + n, 1);
    var last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    t.setDate(Math.min(d.getDate(), last));
    return t;
  }
  function daysBetween(a, b) {
    return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  }
  function fmtDate(d) { return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function rupees(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function normPhone(raw) {
    var d = String(raw || '').replace(/\D/g, '');
    if (d.length === 10) return '91' + d;
    if (d.length === 11 && d.charAt(0) === '0') return '91' + d.slice(1);
    if (d.length >= 11 && d.length <= 15) return d;
    return '';
  }
  function showPhone(p) { return p.length === 12 && p.slice(0, 2) === '91' ? '+91 ' + p.slice(2, 7) + ' ' + p.slice(7) : '+' + p; }

  function cleanRec(x) {
    if (!x || typeof x !== 'object' || !parse(x.d)) return null;
    return { d: x.d, v: Math.max(0, Math.min(10000000, Math.round(Number(x.v) || 0))), n: String(x.n || '').slice(0, 80) };
  }
  function cleanLog(x) {
    if (!x || typeof x !== 'object' || !LOG_KINDS[x.k] || !isFinite(Number(x.t))) return null;
    return { t: Number(x.t), k: x.k, n: String(x.n || '').slice(0, 80) };
  }
  var BOOK_STATUS = { booked: 1, done: 1, cancelled: 1, noshow: 1 };
  function cleanBooking(x) {
    if (!x || typeof x !== 'object' || !parse(x.date)) return null;
    return {
      id: String(x.id || uid()).slice(0, 40),
      patientId: String(x.patientId || '').slice(0, 40),
      name: String(x.name || '').slice(0, 80),
      phone: normPhone(x.phone) || '',
      date: x.date, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time || '') ? x.time : '',
      note: String(x.note || '').slice(0, 140),
      status: BOOK_STATUS[x.status] ? x.status : 'booked',
      createdAt: isFinite(Number(x.createdAt)) ? Number(x.createdAt) : Date.now()
    };
  }
  function cleanVisit(x) {
    if (!x || typeof x !== 'object' || !parse(x.date)) return null;
    return {
      id: String(x.id || uid()).slice(0, 40),
      patientId: String(x.patientId || '').slice(0, 40),
      date: x.date,
      treatment: String(x.treatment || '').slice(0, 80),
      note: String(x.note || '').slice(0, 200),
      charge: Math.max(0, Math.min(10000000, Math.round(Number(x.charge) || 0))),
      paid: Math.max(0, Math.min(10000000, Math.round(Number(x.paid) || 0))),
      mode: ['cash', 'upi', 'card', 'other'].indexOf(x.mode) >= 0 ? x.mode : 'cash',
      createdAt: isFinite(Number(x.createdAt)) ? Number(x.createdAt) : Date.now()
    };
  }
  function loadExtras(o) {
    state.recovered = Array.isArray(o.recovered) ? o.recovered.map(cleanRec).filter(Boolean).slice(-300) : [];
    state.log = Array.isArray(o.log) ? o.log.map(cleanLog).filter(Boolean).slice(-30) : [];
    state.bookings = Array.isArray(o.bookings) ? o.bookings.map(cleanBooking).filter(Boolean).slice(-2000) : [];
    state.visits = Array.isArray(o.visits) ? o.visits.map(cleanVisit).filter(Boolean).slice(-5000) : [];
  }
  function logEvent(k, n) { state.log.push({ t: Date.now(), k: k, n: String(n || '').slice(0, 80) }); state.log = state.log.slice(-30); }

  /* ---------- identity: UHID + duplicates ---------- */
  var TITLES = /\b(mr|mrs|ms|miss|dr|shri|shree|smt|kumari|master|baby|sau|ku)\b\.?/gi;
  function nameTokens(n) {
    return String(n || '').toLowerCase().replace(TITLES, ' ').replace(/[^a-z\u0900-\u097F\s]/g, ' ').split(/\s+/).filter(Boolean);
  }
  function sameName(a, b) {
    var x = nameTokens(a), y = nameTokens(b);
    if (!x.length || !y.length) return false;
    var small = x.length <= y.length ? x : y, big = x.length <= y.length ? y : x;
    return small.every(function (t) { return big.indexOf(t) >= 0; });
  }
  /* same patient = same UHID, or same mobile + same name (family members can share a mobile) */
  function findPatient(phone, name, uhid, exceptId) {
    var ph = normPhone(phone), u = String(uhid || '').toLowerCase(), i, p;
    for (i = 0; i < state.patients.length; i++) {
      p = state.patients[i]; if (p.id === exceptId) continue;
      if (u && p.uhid && p.uhid.toLowerCase() === u) return p;
    }
    for (i = 0; i < state.patients.length; i++) {
      p = state.patients[i]; if (p.id === exceptId) continue;
      if (ph && p.phone === ph && sameName(p.name, name)) return p;
    }
    return null;
  }
  function samePhone(phone, exceptId) {
    var ph = normPhone(phone);
    return state.patients.filter(function (p) { return p.id !== exceptId && ph && p.phone === ph; });
  }
  function ensureUhids() {
    var max = 0, seen = {}, need = [];
    state.patients.forEach(function (p) {
      var m = /^UH-(\d+)$/.exec(p.uhid || ''); if (m) max = Math.max(max, +m[1]);
      var k = (p.uhid || '').toLowerCase();
      if (!k || seen[k]) need.push(p); else seen[k] = 1;
    });
    need.forEach(function (p) { max++; p.uhid = 'UH-' + (max < 10000 ? ('0000' + max).slice(-4) : max); });
  }
  function dedupe() {
    var keep = [], removed = 0;
    state.patients.forEach(function (p) {
      var t = keep.filter(function (k) { return k.phone === p.phone && sameName(k.name, p.name); })[0];
      if (!t) { keep.push(p); return; }
      removed++;
      if (p.lastVisit > t.lastVisit) { t.lastVisit = p.lastVisit; t.treatment = p.treatment; t.months = p.months; }
      t.value = Math.max(t.value, p.value);
      if ((p.contacted || '') > (t.contacted || '')) t.contacted = p.contacted;
      if (!t.uhid && p.uhid) t.uhid = p.uhid;
      if (p.name.length > t.name.length) t.name = p.name;
    });
    if (removed) { state.patients = keep; }
    return removed;
  }
  function patch(id, f) {
    state.patients = state.patients.map(function (p) {
      if (p.id !== id) return p;
      var o = {}; for (var k in p) o[k] = p[k]; for (k in f) o[k] = f[k];
      return sanitize(o) || p;
    });
  }

  /* ---------- storage ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && Array.isArray(o.patients)) {
          state.clinic = typeof o.clinic === 'string' ? o.clinic.slice(0, 60) : '';
          state.patients = o.patients.map(sanitize).filter(Boolean);
          dedupe(); ensureUhids();
          loadExtras(o);
        }
      }
    } catch (e) { memoryOnly = true; }
  }
  function save() {
    ensureUhids();
    try { localStorage.setItem(KEY, JSON.stringify({ clinic: state.clinic, patients: state.patients, recovered: state.recovered, log: state.log, bookings: state.bookings, visits: state.visits })); memoryOnly = false; }
    catch (e) { memoryOnly = true; }
    var w = $('storage-warn'); if (w) w.hidden = !memoryOnly;
    saveListeners.forEach(function (f) { try { f(); } catch (e) {} });
  }

  function sanitize(p) {
    if (!p || typeof p !== 'object') return null;
    var name = String(p.name || '').trim().slice(0, 80);
    var phone = normPhone(p.phone);
    var last = parse(p.lastVisit);
    var months = Math.round(Number(p.months));
    if (!name || !phone || !last || !(months >= 1 && months <= 36)) return null;
    var value = Math.max(0, Math.min(10000000, Math.round(Number(p.value) || 0)));
    return {
      id: String(p.id || uid()).slice(0, 40),
      uhid: String(p.uhid || '').replace(/[^A-Za-z0-9\-\/]/g, '').slice(0, 20),
      name: name, phone: phone,
      treatment: TREATMENTS[p.treatment] ? p.treatment : 'other',
      lastVisit: iso(last), months: months, value: value,
      lang: TEMPLATES[p.lang] ? p.lang : 'en',
      contacted: parse(p.contacted) ? p.contacted : ''
    };
  }

  /* ---------- derived data ---------- */
  function derive(p) {
    var t = today(), due = addMonths(parse(p.lastVisit), p.months);
    var left = daysBetween(t, due);
    var recent = p.contacted && daysBetween(parse(p.contacted), t) < RECENT_DAYS;
    var status = left < 0 ? (recent ? 'awaiting' : 'overdue') : (recent ? 'awaiting' : (left <= SOON_DAYS ? 'soon' : 'ok'));
    var late = Math.max(0, -left);
    return { p: p, due: due, left: left, late: late, status: status, score: Math.min(late, 180) + p.value / 500 };
  }
  function all() { return state.patients.map(derive); }

  function message(p) {
    var T = TREATMENTS[p.treatment], lang = p.lang;
    return TEMPLATES[lang](p.name, state.clinic.trim(), T[lang], fmtDate(parse(p.lastVisit)));
  }
  function waUrl(p) { return 'https://wa.me/' + p.phone + '?text=' + encodeURIComponent(message(p)); }

  /* ---------- actions ---------- */
  function markContacted(id) {
    state.patients.forEach(function (p) { if (p.id === id) { p.contacted = iso(today()); logEvent('sent', p.name); } });
    save(); render();
  }
  function markVisited(id, on, quiet) {
    var day = on ? parse(on) : today();
    if (!day) return;
    state.patients.forEach(function (p) {
      if (p.id !== id) return;
      var reminded = p.contacted && parse(p.contacted) && daysBetween(parse(p.contacted), day) >= 0 && daysBetween(parse(p.contacted), day) <= 30;
      if (reminded) { state.recovered.push({ d: iso(day), v: p.value, n: p.name }); state.recovered = state.recovered.slice(-300); logEvent('back', p.name); }
      else logEvent('visited', p.name);
      p.lastVisit = iso(day); p.contacted = '';
    });
    if (!quiet) { save(); render(); }
  }
  function remove(id) {
    var p = state.patients.filter(function (x) { return x.id === id; })[0];
    if (p && window.confirm('Delete ' + p.name + '?')) {
      state.patients = state.patients.filter(function (x) { return x.id !== id; });
      save(); render();
    }
  }

  /* ---------- render ---------- */
  var TABS = [
    { id: 'call',     label: 'Call today',      test: function (d) { return d.status === 'overdue'; } },
    { id: 'awaiting', label: 'Awaiting reply',  test: function (d) { return d.status === 'awaiting'; } },
    { id: 'soon',     label: 'Due in 30 days',  test: function (d) { return d.status === 'soon'; } },
    { id: 'all',      label: 'All patients',    test: function () { return true; } }
  ];

  function renderStats(list) {
    var overdue = list.filter(function (d) { return d.late > 0; });
    var money = overdue.reduce(function (s, d) { return s + d.p.value; }, 0);
    var soon = list.filter(function (d) { return d.left >= 0 && d.left <= SOON_DAYS; }).length;
    var wait = list.filter(function (d) { return d.status === 'awaiting'; }).length;
    var box = $('stats'); box.textContent = '';
    var cut = new Date(today()); cut.setDate(cut.getDate() - 30);
    var rec = state.recovered.filter(function (r) { return parse(r.d) >= cut; });
    var recMoney = rec.reduce(function (s, r) { return s + r.v; }, 0);
    var recText = rec.length + (recMoney ? ' · ' + rupees(recMoney) : '');
    [['hot', overdue.length, 'Overdue patients'], ['money', rupees(money), 'Treatment value waiting'],
     ['', soon, 'Due in next 30 days'], ['', wait, 'Awaiting reply'], ['good', recText, 'Back after a reminder (30 days)']].forEach(function (s) {
      box.appendChild(h('div', { class: 'dd-stat ' + s[0] }, [h('b', { text: String(s[1]) }), h('span', { text: s[2] })]));
    });
  }

  function renderTabs(list) {
    var box = $('tabs'); box.textContent = '';
    TABS.forEach(function (t) {
      var n = list.filter(t.test).length;
      box.appendChild(h('button', {
        class: 'dd-tab', type: 'button', role: 'tab', 'aria-selected': String(state.tab === t.id),
        onclick: function () { state.tab = t.id; render(); }
      }, [t.label, h('span', { class: 'n', text: String(n) })]));
    });
  }

  function badge(d) {
    var txt = { overdue: d.late + ' day' + (d.late === 1 ? '' : 's') + ' overdue', awaiting: 'Awaiting reply',
                soon: 'Due in ' + d.left + ' day' + (d.left === 1 ? '' : 's'), ok: 'On track' }[d.status];
    if (d.status === 'awaiting' && d.late > 0) txt = 'Awaiting reply · ' + d.late + 'd overdue';
    return h('span', { class: 'dd-badge ' + d.status, text: txt });
  }

  function card(d) {
    var p = d.p;
    var prev = h('p', { class: 'dd-prev', text: message(p) });
    var wa = h('a', { class: 'btn dd-wa', href: waUrl(p), target: '_blank', rel: 'noopener', text: 'WhatsApp reminder' });
    wa.addEventListener('click', function () { setTimeout(function () { markContacted(p.id); }, 400); });
    var sel = h('select', { 'aria-label': 'Message language for ' + p.name }, [
      h('option', { value: 'en', text: 'English' }), h('option', { value: 'mr', text: 'मराठी' }), h('option', { value: 'hi', text: 'हिंदी' })]);
    sel.value = p.lang;
    sel.addEventListener('change', function () {
      p.lang = sel.value; save(); prev.textContent = message(p); wa.setAttribute('href', waUrl(p));
    });
    var meta = TREATMENTS[p.treatment].label + ' · last visit ' + fmtDate(parse(p.lastVisit)) + ' · due ' + fmtDate(d.due);
    return h('article', { class: 'dd-card' }, [
      h('header', null, [h('div', null, [h('h3', { text: p.name }), h('p', { class: 'dd-meta', text: showPhone(p.phone) + (p.uhid ? ' \u00B7 ' + p.uhid : '') })]), badge(d)]),
      h('p', { class: 'dd-meta', text: meta }),
      p.value ? h('p', { class: 'dd-meta' }, ['Pending treatment: ', h('span', { class: 'dd-money', text: rupees(p.value) })]) : null,
      h('div', { class: 'dd-row' }, [wa, sel]),
      h('details', null, [h('summary', { text: 'Preview message' }), prev]),
      window.DDAuto ? DDAuto.cardExtra(p) : null,
      h('div', { class: 'dd-row' }, [
        h('a', { class: 'dd-link', href: 'tel:+' + p.phone, text: 'Call' }),
        h('button', { class: 'dd-link', type: 'button', text: 'Visited today', onclick: function () { markVisited(p.id); } }),
        h('button', { class: 'dd-link', type: 'button', text: 'Edit', onclick: function () { openDialog(p); } }),
        h('button', { class: 'dd-link', type: 'button', text: 'Delete', onclick: function () { remove(p.id); } })
      ])
    ]);
  }

  function empty(total) {
    if (total === 0) {
      return h('div', { class: 'dd-empty' }, [
        h('h3', { text: 'No patients yet' }),
        h('p', { text: 'Add your first patient, or import your patient list from Excel/CSV.' }),
        h('div', { class: 'btn-row', style: 'justify-content:center' }, [
          h('button', { class: 'btn accent', type: 'button', text: 'Add patient', onclick: function () { openDialog(null); } }),
          h('button', { class: 'btn ghost', type: 'button', text: 'Watch live demo', onclick: runDemo })])]);
    }
    var msg = { call: 'Nobody is overdue and waiting for a reminder. Good work.', awaiting: 'No reminders are waiting for a reply.',
                soon: 'Nobody is due in the next 30 days.', all: '' }[state.tab];
    return h('div', { class: 'dd-empty' }, [h('p', { text: msg })]);
  }

  function render() {
    var list = all();
    renderStats(list); renderTabs(list); renderCta(list); renderPlan(list); renderFeed();
    var tab = TABS.filter(function (t) { return t.id === state.tab; })[0];
    var q = state.q.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    var rows = list.filter(tab.test).filter(function (d) {
      return !q || d.p.name.toLowerCase().indexOf(q) >= 0 || (d.p.uhid || '').toLowerCase().indexOf(q) >= 0 || (qd.length >= 3 && d.p.phone.indexOf(qd) >= 0);
    }).sort(function (a, b) {
      return state.tab === 'soon' ? a.left - b.left : b.score - a.score || a.left - b.left;
    });
    var box = $('list'); box.textContent = '';
    if (!rows.length) { box.appendChild(empty(list.length)); return; }
    var grid = h('div', { class: 'dd-list' });
    rows.forEach(function (d) { grid.appendChild(card(d)); });
    box.appendChild(grid);
  }

  /* ---------- today's plan + activity feed (live) ---------- */
  function sentToday() {
    var d = iso(today());
    return state.log.filter(function (e) { return e.k === 'sent' && iso(new Date(e.t)) === d; }).length;
  }
  function renderPlan(list) {
    var box = $('plan'); if (!box) return;
    var over = list.filter(function (d) { return d.status === 'overdue'; });
    var sent = sentToday(), total = over.length + sent;
    box.textContent = '';
    if (!total) { box.hidden = true; return; }
    box.hidden = false;
    var money = over.reduce(function (s, d) { return s + d.p.value; }, 0);
    var title = over.length
      ? 'Today\u2019s plan: remind ' + over.length + ' patient' + (over.length === 1 ? '' : 's') + (money ? ', ' + rupees(money) + ' waiting' : '')
      : 'All reminders done for today. You reminded ' + sent + ' patient' + (sent === 1 ? '' : 's') + '.';
    box.appendChild(h('h2', { text: title }));
    box.appendChild(h('div', { class: 'dd-prog', role: 'progressbar', 'aria-label': 'Reminders sent today', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(sent) },
      [h('i', { style: 'width:' + Math.round(sent / total * 100) + '%' })]));
    box.appendChild(h('p', { text: sent + ' of ' + total + ' reminders sent today' }));
    if (over.length) box.appendChild(h('button', { class: 'btn accent', type: 'button', text: 'Remind next patient', onclick: remindNext }));
  }
  function ago(t) {
    var s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' d ago';
  }
  function renderFeed() {
    var box = $('feed'); if (!box) return;
    var ev = state.log.slice(-8).reverse();
    box.textContent = '';
    if (!ev.length) { box.hidden = true; return; }
    box.hidden = false;
    var txt = { sent: function (n) { return 'Reminder opened for ' + n; }, back: function (n) { return n + ' came back after a reminder'; },
                visited: function (n) { return n + ' marked as visited'; }, added: function (n) { return 'Added ' + n; } };
    box.appendChild(h('h2', { text: 'Recent activity' }));
    box.appendChild(h('ul', null, ev.map(function (e) { return h('li', null, [h('span', { text: txt[e.k](e.n) }), h('time', { text: ago(e.t) })]); })));
  }

  /* ---------- lead CTA (aggregate numbers only, never names or phones) ---------- */
  var WA_BIZ = '917066100748';
  function renderCta(list) {
    var box = $('cta'); box.textContent = '';
    var real = list.filter(function (d) { return d.p.name.indexOf('Sample:') !== 0; });
    var over = real.filter(function (d) { return d.late > 0; });
    var money = over.reduce(function (s, d) { return s + d.p.value; }, 0);
    var title, body, text;
    var clinic = state.clinic.trim();
    if (over.length) {
      title = over.length + ' overdue patient' + (over.length === 1 ? '' : 's') + (money ? ', ' + rupees(money) + ' waiting' : '') + '.';
      body = 'Recall Radar needs a person to tap send. Want these reminders to go out automatically, on schedule, in English, Marathi or Hindi? Message us and we will tell you how, free.';
      text = 'Hello ShrikantAI Innovation, I tried Recall Radar' + (clinic ? ' for ' + clinic : '') + '. I have ' + over.length + ' overdue patient' + (over.length === 1 ? '' : 's') + (money ? ' and about ' + rupees(money) + ' of pending treatment' : '') + '. I would like automatic WhatsApp reminders for my clinic.';
    } else {
      title = 'Want reminders to go out by themselves?';
      body = 'Recall Radar is manual by design. If you would like WhatsApp reminders and enquiry replies automated for your clinic, ask for the free 30-minute enquiry audit.';
      text = 'Hello ShrikantAI Innovation, I tried Recall Radar' + (clinic ? ' for ' + clinic : '') + ' and I would like the free enquiry audit for my clinic.';
    }
    box.appendChild(h('h2', { text: title, style: 'font-size:clamp(1.5rem,3vw,2.2rem)' }));
    box.appendChild(h('p', { text: body }));
    box.appendChild(h('div', { class: 'btn-row', style: 'margin-top:1rem' }, [
      h('a', { class: 'btn accent', target: '_blank', rel: 'noopener', href: 'https://wa.me/' + WA_BIZ + '?text=' + encodeURIComponent(text + ' (via Recall Radar)'), text: 'Message us on WhatsApp' }),
      h('a', { class: 'btn', href: '../contact.html?service=Free%20enquiry%20audit%20for%20clinics', text: 'Request the free audit' })]));
    box.appendChild(h('p', { class: 'muted', style: 'font-size:.85rem;margin-top:1rem;color:#b5b3ab', text: 'Only the counts above are put in the message, never patient names or phone numbers. You can edit the message before sending.' }));
  }

  /* ---------- dialog ---------- */
  function fld() {
    return { name: $('f-name'), phone: $('f-phone'), treatment: $('f-treat'), lastVisit: $('f-last'),
             months: $('f-months'), value: $('f-value'), lang: $('f-lang') };
  }
  function setErr(name, msg) {
    var s = document.querySelector('.err[data-for="' + name + '"]');
    if (s) { s.textContent = msg || ''; s.parentNode.classList.toggle('invalid', !!msg); }
  }
  function openDialog(p) {
    $('pform').reset(); var f = fld();
    ['name', 'phone', 'lastVisit', 'months', 'value'].forEach(function (n) { setErr(n, ''); });
    editingId = p ? p.id : null;
    $('pdlg-title').textContent = p ? 'Edit patient' : 'Add patient';
    if (p) {
      f.name.value = p.name; f.phone.value = p.phone.length === 12 ? p.phone.slice(2) : p.phone;
      f.treatment.value = p.treatment; f.lastVisit.value = p.lastVisit; f.months.value = p.months;
      f.value.value = p.value || ''; f.lang.value = p.lang;
    } else {
      f.treatment.value = 'checkup'; f.months.value = TREATMENTS.checkup.months; f.lang.value = 'en';
      f.lastVisit.value = iso(today());
    }
    f.lastVisit.max = iso(today());
    if (typeof $('pdlg').showModal === 'function') $('pdlg').showModal(); else $('pdlg').setAttribute('open', '');
    f.name.focus();
  }
  function closeDialog() { var d = $('pdlg'); if (d.close) d.close(); else d.removeAttribute('open'); }

  function submitForm(e) {
    e.preventDefault();
    var f = fld(), ok = true;
    var name = f.name.value.trim(), phone = normPhone(f.phone.value), last = parse(f.lastVisit.value);
    var months = Math.round(Number(f.months.value)), value = f.value.value === '' ? 0 : Number(f.value.value);
    setErr('name', name ? '' : 'Enter the patient name.'); if (!name) ok = false;
    setErr('phone', phone ? '' : 'Enter a valid mobile number (10 digits).'); if (!phone) ok = false;
    var lastMsg = !last ? 'Choose the last visit date.' : (last > today() ? 'Last visit cannot be in the future.' : '');
    setErr('lastVisit', lastMsg); if (lastMsg) ok = false;
    var mMsg = (months >= 1 && months <= 36) ? '' : 'Enter 1 to 36 months.';
    setErr('months', mMsg); if (mMsg) ok = false;
    var vMsg = (value >= 0 && value <= 10000000) ? '' : 'Enter an amount between 0 and 1,00,00,000.';
    setErr('value', vMsg); if (vMsg) ok = false;
    var dup = ok ? findPatient(phone, name, '', editingId) : null;
    if (dup) { setErr('name', 'Already in your list: ' + dup.name + ' (' + dup.uhid + '). Use Edit on that patient instead.'); ok = false; }
    if (!ok) { var bad = $('pform').querySelector('.invalid input'); if (bad) bad.focus(); return; }
    var rec = sanitize({ id: editingId || uid(), uhid: editingId ? (state.patients.filter(function (x) { return x.id === editingId; })[0] || {}).uhid : '', name: name, phone: phone, treatment: f.treatment.value, lastVisit: iso(last),
                         months: months, value: value, lang: f.lang.value,
                         contacted: editingId ? (state.patients.filter(function (x) { return x.id === editingId; })[0] || {}).contacted : '' });
    if (editingId) state.patients = state.patients.map(function (x) { return x.id === editingId ? rec : x; });
    else { state.patients.push(rec); logEvent('added', rec.name); }
    save(); closeDialog(); render();
  }

  /* ---------- data tools ---------- */
  function loadSample() {
    var t = today();
    function ago(days) { var d = new Date(t); d.setDate(d.getDate() - days); return iso(d); }
    var S = [
      ['Sample: Aarav K.', '9800000001', 'pending', 70, 1, 18000, 'en'],
      ['Sample: Sneha P.', '9800000002', 'checkup', 250, 6, 3500, 'mr'],
      ['Sample: Rohan D.', '9800000003', 'ortho', 62, 1, 6000, 'hi'],
      ['Sample: Meera J.', '9800000004', 'implant', 220, 6, 0, 'en'],
      ['Sample: Vikram S.', '9800000005', 'checkup', 165, 6, 2500, 'mr'],
      ['Sample: Anita R.', '9800000006', 'extraction', 20, 1, 0, 'en'],
      ['Sample: Kabir M.', '9800000007', 'checkup', 30, 6, 0, 'hi']
    ];
    S.forEach(function (s) {
      var rec = sanitize({ id: uid(), name: s[0], phone: s[1], treatment: s[2], lastVisit: ago(s[3]), months: s[4], value: s[5], lang: s[6] });
      if (rec) state.patients.push(rec);
    });
    if (!state.clinic) { state.clinic = 'Smile Dental Care'; $('clinic').value = state.clinic; }
    save(); render();
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csvCell(v) {
    v = String(v);
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  }
  function exportCsv() {
    var rows = [['UHID', 'Name', 'Phone', 'Treatment', 'Last visit', 'Recall months', 'Next due', 'Status', 'Pending value (INR)', 'Last reminded']];
    all().sort(function (a, b) { return b.score - a.score; }).forEach(function (d) {
      rows.push([d.p.uhid, d.p.name, d.p.phone, TREATMENTS[d.p.treatment].label, d.p.lastVisit, d.p.months, iso(d.due), d.status, d.p.value, d.p.contacted]);
    });
    download('recall-radar-' + iso(today()) + '.csv', '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'), 'text/csv;charset=utf-8');
  }
  function exportBackup() {
    download('recall-radar-backup-' + iso(today()) + '.json', JSON.stringify({ app: 'recall-radar', version: 1, clinic: state.clinic, patients: state.patients, recovered: state.recovered, log: state.log, bookings: state.bookings, visits: state.visits }, null, 2), 'application/json');
  }
  function restoreBackup(file) {
    if (!file) return;
    if (file.size > 5e6) { window.alert('That file is too large to be a Recall Radar backup.'); return; }
    var r = new FileReader();
    r.onload = function () {
      try {
        var o = JSON.parse(r.result);
        if (!o || o.app !== 'recall-radar' || !Array.isArray(o.patients)) throw new Error('bad');
        var pats = o.patients.map(sanitize).filter(Boolean);
        if (!window.confirm('Replace current data with ' + pats.length + ' patients from this backup?')) return;
        state.patients = pats; state.clinic = typeof o.clinic === 'string' ? o.clinic.slice(0, 60) : ''; loadExtras(o);
        $('clinic').value = state.clinic; save(); render();
      } catch (e) { window.alert('This file is not a valid Recall Radar backup.'); }
    };
    r.readAsText(file);
  }

  /* replace all local data with a remote blob (used by cross-device sync); returns true on success */
  function replaceAll(o, keepClinicInput) {
    try {
      if (!o || !Array.isArray(o.patients)) return false;
      state.patients = o.patients.map(sanitize).filter(Boolean);
      state.clinic = typeof o.clinic === 'string' ? o.clinic.slice(0, 60) : '';
      loadExtras(o); putExtras(o.extras);
      dedupe(); ensureUhids();
      if (!keepClinicInput) { var c = $('clinic'); if (c) c.value = state.clinic; }
      save(); render();
      return true;
    } catch (e) { return false; }
  }
  function snapshot() { return { clinic: state.clinic, patients: state.patients, recovered: state.recovered, log: state.log, bookings: state.bookings, visits: state.visits, extras: getExtras() }; }
  var EXTRA_KEYS = ['sai_dd_recovery_v1', 'sai_dd_chair_v1', 'sai_dd_growth_v1', 'sai_dd_copilot_v1'];
  function getExtras() { var x = {}; EXTRA_KEYS.forEach(function (k) { try { var v = localStorage.getItem(k); if (v) x[k] = v; } catch (e) {} }); return x; }
  function putExtras(x) { if (!x || typeof x !== 'object') return; var ch = false; EXTRA_KEYS.forEach(function (k) { try { if (typeof x[k] === 'string' && x[k].length < 500000 && localStorage.getItem(k) !== x[k]) { JSON.parse(x[k]); localStorage.setItem(k, x[k]); ch = true; } } catch (e) {} }); if (ch) window.dispatchEvent(new Event('dd-extras')); }

  function remindNext() {
    var rows = all().filter(function (d) { return d.status === 'overdue'; }).sort(function (a, b) { return b.score - a.score; });
    if (!rows.length) { window.alert('No overdue patients are waiting for a reminder.'); return; }
    var p = rows[0].p;
    window.open(waUrl(p), '_blank', 'noopener');
    markContacted(p.id);
  }


  /* ---------- live demo (simulation on its own sample data, never touches your patients) ---------- */
  var demoTimers = [];
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function dClear() { demoTimers.forEach(clearTimeout); demoTimers = []; }
  function dAt(ms, fn) { demoTimers.push(setTimeout(fn, ms)); }
  function hms() { var n = new Date(); return pad(n.getHours()) + ':' + pad(n.getMinutes()) + ':' + pad(n.getSeconds()); }
  function closeDemo() { dClear(); var b = $('demo'); b.hidden = true; b.textContent = ''; }

  function runDemo() {
    dClear();
    var root = $('demo'); root.hidden = false; root.textContent = '';
    var t0 = today();
    function agoIso(days) { var d = new Date(t0); d.setDate(d.getDate() - days); return iso(d); }
    var seeds = [['Aarav K.', 'pending', 70, 1, 18000, 'en'], ['Sneha P.', 'checkup', 250, 6, 3500, 'mr'], ['Rohan D.', 'ortho', 62, 1, 6000, 'hi'],
                 ['Meera J.', 'implant', 220, 6, 0, 'en'], ['Kabir M.', 'checkup', 30, 6, 0, 'hi']];
    var pts = seeds.map(function (s, i) {
      return derive(sanitize({ id: 'demo' + i, name: s[0], phone: '9800000000', treatment: s[1], lastVisit: agoIso(s[2]), months: s[3], value: s[4], lang: s[5] }));
    }).sort(function (a, b) { return b.score - a.score; });
    var idx = {}; pts.forEach(function (d, i) { idx[d.p.name] = i; });

    var cnt = { over: 0, money: 0, sent: 0, rec: 0 };
    var vEls = {};
    function stat(key, label) { var b = h('b', { text: '0' }); vEls[key] = b; return h('div', { 'data-k': key }, [b, h('span', { text: label })]); }
    var statsBox = h('div', { class: 'dd-demo-stats' }, [stat('over', 'Overdue patients'), stat('money', 'Treatment value waiting'), stat('sent', 'Reminders sent'), stat('rec', 'Value back on schedule')]);
    function paint(key) {
      var t = { over: String(cnt.over), money: rupees(cnt.money), sent: String(cnt.sent), rec: rupees(cnt.rec) }[key];
      vEls[key].textContent = t;
      var box = vEls[key].parentNode; box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump');
    }

    var badges = [], rows = [];
    var listEl = h('ul', { class: 'dd-demo-list', 'aria-label': 'Sample patients' }, pts.map(function (d, i) {
      var b = h('span', { class: 'dd-badge idle', text: 'Not scanned' }); badges.push(b);
      var li = h('li', null, [h('div', null, [h('strong', { text: d.p.name }), h('small', { text: TREATMENTS[d.p.treatment].label + (d.p.value ? ' · ' + rupees(d.p.value) + ' pending' : '') })]), b]);
      rows.push(li); return li;
    }));
    function setBadge(i, cls, text) { badges[i].className = 'dd-badge ' + cls; badges[i].textContent = text; }
    function activate(i) { rows.forEach(function (r, k) { r.classList.toggle('active', k === i); }); }

    var chat = h('div', { class: 'dd-chat', role: 'img', 'aria-label': 'Simulated WhatsApp conversation' }, [h('div', { class: 'dd-chat-h', text: 'WhatsApp preview (simulated)' })]);
    function chatReset(name) { chat.textContent = ''; chat.appendChild(h('div', { class: 'dd-chat-h', text: 'WhatsApp · ' + name + ' (simulated)' })); }
    function bubble(kind, text) { chat.appendChild(h('div', { class: 'dd-bub ' + kind, text: text })); }

    var feedEl = h('ol', { class: 'dd-demo-feed', 'aria-live': 'polite', 'aria-label': 'Demo activity' });
    function feed(text) {
      feedEl.insertBefore(h('li', null, [h('time', { text: hms() }), h('span', { text: text })]), feedEl.firstChild);
      while (feedEl.children.length > 7) feedEl.removeChild(feedEl.lastChild);
    }

    var head = h('div', { class: 'dd-demo-head' }, [
      h('h2', { id: 'demo-h', text: 'Recall Radar, live' }, [h('span', { class: 'dd-sim', text: 'Simulation with sample patients' })]),
      h('button', { class: 'dd-link', type: 'button', text: 'Close demo', onclick: closeDemo })]);
    var box = h('div', { class: 'dd-demo-box' }, [head, statsBox,
      h('div', { class: 'dd-demo-grid' }, [listEl, h('div', null, [chat, feedEl])])]);
    root.appendChild(box);
    root.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    try { root.focus({ preventScroll: true }); } catch (e) { root.focus(); }

    function msgFor(d) {
      var T = TREATMENTS[d.p.treatment], l = d.p.lang;
      return TEMPLATES[l](d.p.name, 'Smile Dental Care', T[l], fmtDate(parse(d.p.lastVisit)));
    }
    function remind(name, text) {
      var i = idx[name], d = pts[i]; activate(i); chatReset(name); bubble('out', msgFor(d));
      setBadge(i, 'awaiting', 'Awaiting reply'); cnt.sent++; paint('sent');
      feed('Reminder ready for ' + name + ' (' + { en: 'English', mr: 'Marathi', hi: 'Hindi' }[d.p.lang] + ')');
    }
    function reply(name, text) { activate(idx[name]); bubble('in', text); feed('Reply received from ' + name); }
    function book(name, when) {
      var i = idx[name]; setBadge(i, 'booked', 'Booked'); cnt.rec += pts[i].p.value; paint('rec'); cnt.over--; cnt.money -= pts[i].p.value; paint('over'); paint('money');
      feed('Appointment booked: ' + name + ', ' + when);
    }

    // scan
    pts.forEach(function (d, i) {
      dAt(700 + i * 500, function () {
        rows[i].classList.add('scanned'); activate(i);
        if (d.late > 0) { cnt.over++; cnt.money += d.p.value; setBadge(i, 'overdue', d.late + ' days overdue'); paint('over'); paint('money'); }
        else setBadge(i, 'ok', 'On track');
      });
    });
    dAt(700 + pts.length * 500, function () { activate(-1); feed('Radar scanned ' + pts.length + ' patients: ' + cnt.over + ' overdue, ' + rupees(cnt.money) + ' waiting'); });
    dAt(4000, function () { remind('Aarav K.'); });
    dAt(7500, function () { remind('Sneha P.'); });
    dAt(11000, function () { remind('Rohan D.'); });
    dAt(14500, function () { chatReset('Aarav K.'); bubble('out', msgFor(pts[idx['Aarav K.']])); reply('Aarav K.', 'Yes, please. Can I come tomorrow at 5 PM?'); });
    dAt(17500, function () { book('Aarav K.', 'tomorrow 5:00 PM'); });
    dAt(19500, function () { chatReset('Sneha P.'); bubble('out', msgFor(pts[idx['Sneha P.']])); reply('Sneha P.', 'हो, शनिवारी सकाळी येते.'); });
    dAt(22000, function () { book('Sneha P.', 'Saturday 10:00 AM'); activate(-1); });
    dAt(24500, function () {
      var done = h('div', { class: 'dd-demo-result', role: 'status' }, [
        h('h3', { text: 'In this demo: ' + cnt.sent + ' reminders, 2 replies, 2 bookings, ' + rupees(cnt.rec) + ' of treatment back on the schedule.' }),
        h('p', { text: 'This was a simulation with sample patients and scripted replies. Your own data was not touched. Real patients reply at their own pace, and nothing is sent automatically. Recall Radar only makes it fast and visible.' }),
        h('div', { class: 'btn-row', style: 'margin-top:1rem' }, [
          h('button', { class: 'btn accent', type: 'button', text: 'Add my first patient', onclick: function () { closeDemo(); openDialog(null); } }),
          h('button', { class: 'btn', type: 'button', text: 'Replay demo', onclick: runDemo }),
          h('a', { class: 'btn', target: '_blank', rel: 'noopener', text: 'Want this automatic? Message us',
            href: 'https://wa.me/' + WA_BIZ + '?text=' + encodeURIComponent('Hello ShrikantAI Innovation, I watched the Recall Radar demo and I would like automatic WhatsApp reminders for my clinic.') })])]);
      box.appendChild(done);
      if (!reduceMotion && done.scrollIntoView) done.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  /* ---------- live clock ---------- */
  var lastDay = iso(today());
  function tick() {
    var el = $('live-clock');
    if (el) el.textContent = 'Live \u00b7 ' + new Date().toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    if (iso(today()) !== lastDay) { lastDay = iso(today()); render(); } else renderFeed();
  }

  /* ---------- init ---------- */
  function init() {
    var sel = $('f-treat');
    Object.keys(TREATMENTS).forEach(function (k) { sel.appendChild(h('option', { value: k, text: TREATMENTS[k].label })); });
    sel.addEventListener('change', function () { $('f-months').value = TREATMENTS[sel.value].months; });
    load();
    var w = $('storage-warn'); if (w) w.hidden = !memoryOnly;
    $('clinic').value = state.clinic;
    $('clinic').addEventListener('input', function () { state.clinic = this.value.slice(0, 60); save(); render(); });
    $('add').addEventListener('click', function () { openDialog(null); });
    $('next').addEventListener('click', remindNext);
    $('pform').addEventListener('submit', submitForm);
    $('pcancel').addEventListener('click', closeDialog);
    $('csv').addEventListener('click', exportCsv);
    $('search').addEventListener('input', function () { state.q = this.value; render(); });
    $('dedupe').addEventListener('click', function () {
      var n = dedupe(); if (n) { save(); render(); }
      window.alert(n ? n + ' duplicate patient(s) merged.' : 'No duplicates found. Every patient is unique.');
    });
    $('backup').addEventListener('click', exportBackup);
    $('restore').addEventListener('change', function () { restoreBackup(this.files[0]); this.value = ''; });
    $('restore-label').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('restore').click(); } });
    $('clear').addEventListener('click', function () {
      if (state.patients.length && window.confirm('Delete all patients saved in this browser? This cannot be undone.')) { state.patients = []; save(); render(); }
    });
    $('share').setAttribute('href', 'https://wa.me/?text=' + encodeURIComponent('Free tool for dental clinics: see which patients are overdue and send WhatsApp reminders in English, Marathi or Hindi. Data stays in your browser. https://shrikantaitech.github.io/dentaldesk/'));
    $('demo-open').addEventListener('click', runDemo);
    window.DD = { h: h, $: $, render: render, all: all, state: state, TREATMENTS: TREATMENTS, save: save, normPhone: normPhone, visited: markVisited, find: findPatient, sameName: sameName, samePhone: samePhone, patch: patch, dedupe: dedupe, showPhone: showPhone,
      uid: uid, iso: iso, today: today, parse: parse, fmtDate: fmtDate, rupees: rupees, addMonths: addMonths, daysBetween: daysBetween, logEvent: logEvent,
      cleanBooking: cleanBooking, cleanVisit: cleanVisit,
      onSave: function (f) { if (typeof f === 'function') saveListeners.push(f); },
      patientById: function (id) { return state.patients.filter(function (p) { return p.id === id; })[0] || null; },
      openPatientDialog: function (p) { openDialog(p || null); },
      addBooking: function (b) { var r = cleanBooking(b); if (!r) return null; state.bookings.push(r); save(); return r; },
      updateBooking: function (id, f) {
        var ok = false;
        state.bookings = state.bookings.map(function (b) { if (b.id !== id) return b; ok = true; var o = {}; for (var k in b) o[k] = b[k]; for (k in f) o[k] = f[k]; return cleanBooking(o) || b; });
        if (ok) save(); return ok;
      },
      removeBooking: function (id) { var n = state.bookings.length; state.bookings = state.bookings.filter(function (b) { return b.id !== id; }); if (state.bookings.length !== n) save(); },
      addVisit: function (v) { var r = cleanVisit(v); if (!r) return null; state.visits.push(r); save(); return r; },
      updateVisit: function (id, f) {
        var ok = false;
        state.visits = state.visits.map(function (v) { if (v.id !== id) return v; ok = true; var o = {}; for (var k in v) o[k] = v[k]; for (k in f) o[k] = f[k]; return cleanVisit(o) || v; });
        if (ok) save(); return ok;
      },
      removeVisit: function (id) { var n = state.visits.length; state.visits = state.visits.filter(function (v) { return v.id !== id; }); if (state.visits.length !== n) save(); },
      snapshot: snapshot, replaceAll: replaceAll,
      add: function (r) { var p = sanitize(r); if (!p || findPatient(p.phone, p.name, p.uhid)) return false; state.patients.push(p); logEvent('added', p.name); save(); render(); return true; } };
    tick(); setInterval(tick, 30000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
