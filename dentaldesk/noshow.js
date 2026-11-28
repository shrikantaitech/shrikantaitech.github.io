(function () {
  'use strict';
  var root = document.getElementById('noshow');
  if (!window.DD || !root) return;
  var D = DD, h = D.h, openId = null, errMsg = '';
  var MSG = {
    en: function (n, c, d) { return 'Hello ' + n + ', this is ' + (c || 'your dental clinic') + '. You had an appointment on ' + d + ' but we could not see you. No problem, shall we find a new time that suits you? Please reply and we will book it.'; },
    mr: function (n, c, d) { return 'नमस्कार ' + n + ', ' + (c || 'तुमच्या डेंटल क्लिनिक') + ' कडून. ' + d + ' रोजी तुमची अपॉइंटमेंट होती, पण तुम्ही येऊ शकला नाहीत. काळजी नको, तुमच्या सोयीची नवीन वेळ ठरवूया का? कृपया उत्तर द्या, आम्ही बुक करू.'; },
    hi: function (n, c, d) { return 'नमस्ते ' + n + ', ' + (c || 'आपके डेंटल क्लिनिक') + ' की ओर से। ' + d + ' को आपकी अपॉइंटमेंट थी, लेकिन आप आ नहीं सके। कोई बात नहीं, आपकी सुविधा की नई तारीख तय कर लें? कृपया जवाब दें, हम बुक कर देंगे।'; }
  };
  function key(b) { return b.patientId || b.phone || (b.name || '').toLowerCase(); }
  function analyse() {
    var all = D.state.bookings || [], miss = all.filter(function (b) { return b.status === 'noshow'; });
    var by = {};
    miss.forEach(function (m) { (by[key(m)] = by[key(m)] || []).push(m); });
    var rows = Object.keys(by).map(function (k) {
      var ms = by[k].sort(function (a, b) { return a.date < b.date ? 1 : -1; }), last = ms[0];
      var later = all.filter(function (b) { return key(b) === k && b.id !== last.id && b.date > last.date && (b.status === 'booked' || b.status === 'done'); });
      var came = later.filter(function (b) { return b.status === 'done'; }).length > 0;
      return { k: k, last: last, n: ms.length, state: came ? 'came' : later.length ? 'rebooked' : 'open' };
    });
    var done = all.filter(function (b) { return b.status === 'done'; }).length;
    return { rows: rows, missed: miss.length, done: done };
  }
  function patientOf(b) { return (b.patientId && D.patientById(b.patientId)) || null; }
  function waHref(b) {
    var p = patientOf(b), phone = b.phone || (p && p.phone) || '';
    if (!phone) return null;
    var lang = p && MSG[p.lang] ? p.lang : 'en', d = D.parse(b.date);
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(MSG[lang](b.name || (p && p.name) || '', (D.state.clinic || '').trim(), d ? D.fmtDate(d) : b.date));
  }
  function stat(cls, big, label) { return h('div', { class: 'dd-stat ' + cls }, [h('b', { text: big }), h('span', { text: label })]); }
  function save(r, dateEl, timeEl) {
    var iso = D.iso(D.today());
    if (!dateEl.value || dateEl.value < iso) { errMsg = 'Choose today or a future date.'; render(); return; }
    var b = r.last;
    var ok = D.addBooking({ patientId: b.patientId, name: b.name, phone: b.phone, date: dateEl.value, time: timeEl.value, note: 'Rescheduled after no-show', status: 'booked' });
    errMsg = ok ? '' : 'Could not save the booking.'; openId = ok ? null : openId;
    render();
  }
  function render() {
    var a = analyse(), open = a.rows.filter(function (r) { return r.state === 'open'; });
    var repeat = a.rows.filter(function (r) { return r.n >= 2; }).length;
    var re = a.rows.filter(function (r) { return r.state !== 'open'; }).length;
    var came = a.rows.filter(function (r) { return r.state === 'came'; }).length;
    var rate = a.missed + a.done ? Math.round(a.missed / (a.missed + a.done) * 100) : 0;
    root.textContent = '';
    root.appendChild(h('h2', { id: 'ns-h', text: 'No-show Recovery' }));
    root.appendChild(h('p', { class: 'muted', text: 'Built from appointments you marked as "No-show" in Appointments. A patient counts as "came back" only after a later appointment is marked Done. Messages open WhatsApp; you press send.' }));
    root.appendChild(h('div', { class: 'dd-stats' }, [
      stat('hot', String(open.length), 'Missed, not yet rebooked'),
      stat('', String(repeat), 'Repeat no-show patients'),
      stat('', String(re), 'Rebooked after a miss'),
      stat('good', String(came), 'Came back (marked Done)'),
      stat('', rate + '%', 'No-show rate (missed ÷ missed + done)')]));
    if (!a.rows.length) { root.appendChild(h('p', { class: 'rec-empty', text: 'No missed appointments yet. When you mark an appointment as No-show, the patient appears here with a ready message and a reschedule option.' })); return; }
    var list = h('ul', { class: 'rec-list' });
    a.rows.sort(function (x, y) { return (y.state === 'open') - (x.state === 'open') || y.n - x.n; }).forEach(function (r) {
      var b = r.last, wa = waHref(b), tag = { open: 'Needs follow-up', rebooked: 'Rebooked', came: 'Came back' }[r.state];
      var li = h('li', { class: 'rec-row ' + (r.state === 'open' ? (r.n >= 2 ? 'risk-high' : 'risk-medium') : 'risk-low') }, [
        h('div', { class: 'rec-main' }, [h('strong', { text: b.name || 'Patient' }), h('span', { class: 'rec-val', text: 'Missed ' + b.date }), h('span', { class: 'rec-risk', text: r.n + ' missed in total' + (r.n >= 2 ? ' · repeat no-show' : '') }), h('span', { class: 'rec-stage', text: tag })])]);
      if (r.state === 'open') {
        li.appendChild(h('div', { class: 'rec-act' }, [
          wa ? h('a', { class: 'dd-link', href: wa, target: '_blank', rel: 'noopener', text: 'WhatsApp message' }) : h('span', { class: 'muted', text: 'No phone number' }),
          h('button', { type: 'button', class: 'dd-link', text: openId === r.k ? 'Close' : 'Reschedule', onclick: function () { openId = openId === r.k ? null : r.k; errMsg = ''; render(); } })]));
        if (openId === r.k) {
          var d = h('input', { type: 'date', 'aria-label': 'New date', min: D.iso(D.today()) }), t = h('input', { type: 'time', 'aria-label': 'New time' });
          li.appendChild(h('div', { class: 'ns-form' }, [d, t, h('button', { type: 'button', class: 'btn accent', text: 'Book new slot', onclick: function () { save(r, d, t); } }), errMsg ? h('span', { class: 'err', role: 'alert', text: errMsg }) : null].filter(Boolean)));
        }
      }
      list.appendChild(li);
    });
    root.appendChild(list);
  }
  D.onSave(render); render();
})();
