(function () {
  'use strict';
  var root = document.getElementById('copilot');
  if (!window.DD || !root) return;
  var D = DD, h = D.h, rs = D.rupees, K = 'sai_dd_copilot_v1', ans = null, CK = {};
  try { var o = JSON.parse(localStorage.getItem(K) || '{}'); if (o && o.day === D.iso(D.today()) && o.done) CK = o.done; } catch (e) {}
  function saveCk() { try { localStorage.setItem(K, JSON.stringify({ day: D.iso(D.today()), done: CK })); } catch (e) {} }
  var MSG = {
    en: function (n, c) { return 'Hello ' + n + ', this is ' + (c || 'your dental clinic') + '. It has been a while since your last dental visit and we would like to check on you. Shall we book a time that suits you?'; },
    mr: function (n, c) { return 'नमस्कार ' + n + ', ' + (c || 'तुमच्या डेंटल क्लिनिक') + ' कडून. तुमच्या शेवटच्या डेंटल भेटीला बराच वेळ झाला आहे. तुमच्या सोयीची वेळ ठरवूया का?'; },
    hi: function (n, c) { return 'नमस्ते ' + n + ', ' + (c || 'आपके डेंटल क्लिनिक') + ' की ओर से। आपकी पिछली डेंटल विज़िट को काफ़ी समय हो गया है। आपकी सुविधा का समय तय कर लें?'; }
  };
  D.recallMsg = MSG;
  function model() {
    var today = D.iso(D.today()), rows = D.all();
    var real = rows.filter(function (d) { return d.p.name.indexOf('Sample:') !== 0; }); if (real.length) rows = real;
    var rec = D.recoverySummary || { pipe: [], est: 0, actual: 0 };
    var bk = D.state.bookings || [];
    var appts = bk.filter(function (b) { return b.date === today && b.status === 'booked'; }).sort(function (a, b) { return (a.time || '') < (b.time || '') ? -1 : 1; });
    var overdue = rows.filter(function (d) { return d.status === 'overdue'; }).map(function (d) { return { d: d, a: D.assess ? D.assess(d) : { pts: d.score, risk: '' } }; }).sort(function (x, y) { return y.a.pts - x.a.pts || y.d.p.value - x.d.p.value; });
    var missed = bk.filter(function (m) {
      if (m.status !== 'noshow') return false;
      var k = m.patientId || m.phone || m.name;
      return !bk.some(function (b) { return (b.patientId || b.phone || b.name) === k && b.id !== m.id && b.date > m.date && (b.status === 'booked' || b.status === 'done'); });
    });
    var pend = rows.filter(function (d) { return d.p.treatment === 'pending'; });
    return { today: today, rows: rows, rec: rec, appts: appts, overdue: overdue, missed: missed, pend: pend };
  }
  function names(list, f, n) { return list.slice(0, n).map(f).join(', '); }
  function summary(m) {
    var L = ['Today (' + m.today + '): ' + m.appts.length + ' appointment' + (m.appts.length === 1 ? '' : 's') + ' booked.',
      m.overdue.length + ' patient' + (m.overdue.length === 1 ? ' is' : 's are') + ' overdue' + (m.overdue.length ? ', most urgent: ' + names(m.overdue, function (r) { return r.d.p.name; }, 3) + '.' : '.'),
      m.missed.length + ' missed appointment' + (m.missed.length === 1 ? '' : 's') + ' not yet rebooked.',
      m.pend.length + ' patient' + (m.pend.length === 1 ? ' has' : 's have') + ' incomplete treatment.',
      'Estimated recoverable: ' + rs(m.rec.est) + ' (estimate, not collected). Actual recovered, entered by you: ' + rs(m.rec.actual) + '.'];
    return { lines: L };
  }
  function followup(m, q) {
    var t = null, ql = (q || '').toLowerCase();
    m.rows.forEach(function (d) { var n = d.p.name.toLowerCase(); if (!t && n.length > 2 && ql.indexOf(n.split(' ')[0]) > -1 && n.split(' ')[0].length > 2) t = d.p; });
    if (!t && m.overdue[0]) t = m.overdue[0].d.p;
    if (!t) return { lines: ['No overdue patient found, so there is nobody to message right now.'] };
    var lang = MSG[t.lang] ? t.lang : 'en', txt = MSG[lang](t.name, (D.state.clinic || '').trim());
    return { lines: ['Draft for ' + t.name + ' (' + lang + '):', txt], link: { href: 'https://wa.me/' + t.phone + '?text=' + encodeURIComponent(txt), text: 'Open in WhatsApp' } };
  }
  function ask(q) {
    var m = model(), s = (q || '').toLowerCase();
    if (/messag|remind|draft|whatsapp|follow.?up/.test(s)) return followup(m, s);
    if (/revenue|money|value|rupee|₹|recover/.test(s)) return { lines: ['Estimated recoverable: ' + rs(m.rec.est) + ' across ' + m.rec.pipe.length + ' patients (estimate from values you entered, not collected).', 'Actual recovered, entered by you: ' + rs(m.rec.actual) + '.'].concat(m.rec.pipe.slice(0, 3).map(function (r) { return r.p.name + ': ' + rs(r.p.value) + ', ' + r.a.risk + ' risk'; })) };
    if (/overdue|late|inactive|call/.test(s)) return { lines: m.overdue.length ? [m.overdue.length + ' overdue. Top by risk and value:'].concat(m.overdue.slice(0, 5).map(function (r) { return r.d.p.name + ': ' + r.d.late + ' days late' + (r.d.p.value ? ', ' + rs(r.d.p.value) + ' pending' : ''); })) : ['Nobody is overdue right now.'] };
    if (/missed|no.?show/.test(s)) return { lines: m.missed.length ? ['Missed and not rebooked:'].concat(m.missed.slice(0, 5).map(function (b) { return b.name + ' (' + b.date + ')'; })) : ['No open missed appointments.'] };
    if (/today|appointment|schedule/.test(s)) return { lines: m.appts.length ? ['Today\'s appointments:'].concat(m.appts.map(function (b) { return (b.time || 'no time') + ' ' + b.name; })) : ['No appointments booked for today.'] };
    if (/plan|action|todo|what should|today/.test(s)) return summary(m);
    if (/summar|perform|status|report/.test(s)) return summary(m);
    return { lines: ['I answer only from your clinic data. Try: daily summary, who is overdue, pending revenue, today\'s appointments, missed appointments, or draft a follow-up message.'] };
  }
  function checklist(m) {
    var c = [];
    if (m.appts.length) c.push(['a', 'Confirm today\'s ' + m.appts.length + ' appointment' + (m.appts.length > 1 ? 's' : '')]);
    if (m.overdue.length) c.push(['o', 'Call or message top ' + Math.min(5, m.overdue.length) + ' overdue: ' + names(m.overdue, function (r) { return r.d.p.name; }, 5)]);
    if (m.missed.length) c.push(['m', 'Follow up ' + m.missed.length + ' missed appointment' + (m.missed.length > 1 ? 's' : '') + ' and offer a new slot']);
    if (m.pend.length) c.push(['p', 'Review ' + m.pend.length + ' incomplete treatment' + (m.pend.length > 1 ? 's' : '')]);
    c.push(['r', 'Update stages in Revenue Recovery']);
    return c;
  }
  function card(title, big, sub) { return h('div', { class: 'dd-stat cp-card' }, [h('span', { text: title }), h('b', { text: big }), h('span', { class: 'muted', text: sub })]); }
  function render() {
    var m = model();
    root.textContent = '';
    root.appendChild(h('h2', { id: 'cp-h', text: 'Clinic Command Center' }));
    root.appendChild(h('div', { class: 'dd-stats' }, [
      card('Today\'s appointments', String(m.appts.length), m.appts.length ? names(m.appts, function (b) { return (b.time || '') + ' ' + b.name; }, 3) : 'None booked'),
      card('Need follow-up', String(m.overdue.length), 'Overdue patients'),
      card('Revenue opportunity', rs(m.rec.est), 'Estimate, not collected'),
      card('Incomplete treatments', String(m.pend.length), 'Marked pending'),
      card('Missed, not rebooked', String(m.missed.length), 'From No-show list')]));
    var box = h('div', { class: 'cp-grid' });
    var ck = h('div', { class: 'cp-ck' }, [h('h3', { text: 'Today\'s action checklist' })]);
    checklist(m).forEach(function (it) {
      var cb = h('input', { type: 'checkbox', id: 'cp-' + it[0] }); cb.checked = !!CK[it[0]];
      cb.addEventListener('change', function () { CK[it[0]] = cb.checked; saveCk(); });
      ck.appendChild(h('label', { class: 'cp-item', for: 'cp-' + it[0] }, [cb, h('span', { text: ' ' + it[1] })]));
    });
    var ai = h('div', { class: 'cp-ai' }, [h('h3', { text: 'Clinic Copilot' }), h('p', { class: 'muted', text: 'Rule-based assistant. It reads your clinic data only. No AI model is connected.' })]);
    var inp = h('input', { type: 'text', maxlength: '120', placeholder: 'e.g. who is overdue?', 'aria-label': 'Ask the Copilot' });
    function go(q) { ans = ask(q); render(); var f = document.getElementById('cp-out'); if (f && f.focus) f.focus(); }
    ai.appendChild(h('div', { class: 'cp-ask' }, [inp, h('button', { type: 'button', class: 'btn accent', text: 'Ask', onclick: function () { go(inp.value); } })]));
    ['Daily summary', 'Who is overdue?', 'Pending revenue', 'Missed appointments', 'Draft follow-up message'].forEach(function (q) { ai.appendChild(h('button', { type: 'button', class: 'dd-link cp-q', text: q, onclick: function () { go(q); } })); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(inp.value); } });
    if (ans) {
      var out = h('div', { class: 'cp-out', id: 'cp-out', tabindex: '-1', role: 'status' }, ans.lines.map(function (l) { return h('p', { text: l }); }));
      if (ans.link) out.appendChild(h('a', { class: 'btn accent', href: ans.link.href, target: '_blank', rel: 'noopener', text: ans.link.text }));
      ai.appendChild(out);
    }
    box.appendChild(ck); box.appendChild(ai); root.appendChild(box);
  }
  D.onSave(function () { var a = document.activeElement; if (!(a && root.contains(a) && a.tagName === 'INPUT' && a.type === 'text')) render(); });
  render();
})();
