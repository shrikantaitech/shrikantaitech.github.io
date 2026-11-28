(function () {
  'use strict';
  var root = document.getElementById('recovery');
  if (!window.DD || !root) return;
  var D = DD, h = D.h, rs = D.rupees, K = 'sai_dd_recovery_v1';
  var STAGES = ['Flagged', 'Contacted', 'Responded', 'Booked', 'Recovered'];
  var R = {}, showAll = false;
  try { var o = JSON.parse(localStorage.getItem(K) || '{}'); if (o && typeof o === 'object') R = o; } catch (e) {}
  function save() { try { localStorage.setItem(K, JSON.stringify(R)); D.save(); } catch (e) {} }

  /* Patient intelligence: transparent rules, every point has a stated reason. */
  function assess(d) {
    var p = d.p, pts = 0, why = [];
    if (d.late > 180) { pts += 50; why.push('Over 6 months overdue'); }
    else if (d.late > 90) { pts += 40; why.push(d.late + ' days overdue'); }
    else if (d.late > 30) { pts += 25; why.push(d.late + ' days overdue'); }
    else if (d.late > 0) { pts += 15; why.push(d.late + ' days overdue'); }
    if (p.treatment === 'pending') { pts += 20; why.push('Treatment left incomplete'); }
    if (p.value >= 10000) { pts += 15; why.push('High pending value'); }
    else if (p.value >= 3000) { pts += 8; why.push('Moderate pending value'); }
    var ns = (D.state.bookings || []).filter(function (b) { return b.status === 'noshow' && (b.patientId === p.id || (b.phone && b.phone === p.phone)); }).length;
    if (ns) { pts += Math.min(30, ns * 15); why.push(ns + ' missed appointment' + (ns > 1 ? 's' : '')); }
    if (d.status === 'awaiting' && p.contacted && D.daysBetween(D.parse(p.contacted), D.today()) >= 7) { pts += 10; why.push('Reminded, no visit yet'); }
    pts = Math.min(100, pts);
    return { pts: pts, engagement: 100 - pts, risk: pts >= 60 ? 'High' : pts >= 30 ? 'Medium' : 'Low', why: why.length ? why : ['On track'] };
  }
  function stageOf(p) { var s = (R[p.id] && R[p.id].stage) || 0; return Math.max(s, p.contacted ? 1 : 0); }
  function setStage(p, s, amount) {
    var r = R[p.id] || (R[p.id] = { stage: 0 });
    r.stage = s; r.t = D.iso(D.today());
    if (s === 4) r.amount = amount; else delete r.amount;
    save(); render();
  }
  function recovered(p) {
    var v = window.prompt('Amount actually collected from ' + p.name + ' (₹). Enter 0 if none yet.', '');
    if (v === null) return;
    var n = Math.round(Number(String(v).replace(/[^0-9.]/g, '')));
    if (!isFinite(n) || n < 0 || n > 10000000) { window.alert('Enter a valid amount.'); return; }
    setStage(p, 4, n);
  }
  function stat(cls, big, label) { return h('div', { class: 'dd-stat ' + cls }, [h('b', { text: big }), h('span', { text: label })]); }
  function btn(t, f) { return h('button', { type: 'button', class: 'dd-link', text: t, onclick: f }); }

  function render() {
    var rows = D.all().map(function (d) { var a = assess(d); return { d: d, a: a, st: stageOf(d.p) }; });
    var live = {}; rows.forEach(function (r) { live[r.d.p.id] = 1; });
    var real = rows.filter(function (r) { return r.d.p.name.indexOf('Sample:') !== 0; });
    var src = real.length ? real : rows;
    var pipe = src.filter(function (r) { return r.st < 4 && (r.d.status === 'overdue' || r.d.status === 'awaiting' || r.d.p.treatment === 'pending' || r.d.p.value > 0) && (r.d.late > 0 || r.d.p.treatment === 'pending'); });
    pipe.sort(function (x, y) { return y.a.pts - x.a.pts || y.d.p.value - x.d.p.value; });
    var est = pipe.reduce(function (s, r) { return s + r.d.p.value; }, 0);
    var done = src.filter(function (r) { return r.st === 4; });
    var actual = done.reduce(function (s, r) { return s + ((R[r.d.p.id] && R[r.d.p.id].amount) || 0); }, 0);
    var count = [0, 0, 0, 0, 0];
    src.forEach(function (r) { var inPipe = pipe.indexOf(r) > -1; if (r.st === 4) { for (var i = 0; i <= 4; i++) count[i]++; } else if (inPipe) { for (var j = 0; j <= r.st; j++) count[j]++; } });
    var rate = count[0] ? Math.round(count[4] / count[0] * 100) : 0;
    D.recoverySummary = { pipe: pipe.map(function (r) { return { p: r.d.p, d: r.d, a: r.a, st: r.st }; }), est: est, actual: actual };

    root.textContent = '';
    root.appendChild(h('h2', { id: 'rec-h', text: 'Revenue Recovery' }));
    root.appendChild(h('p', { class: 'muted', text: 'Estimated value is the pending amount you typed for each patient. It is not money received. Only amounts you enter under "Recovered" count as actual.' }));
    root.appendChild(h('div', { class: 'dd-stats' }, [
      stat('money', rs(est), 'Estimated recoverable (not collected)'),
      stat('good', rs(actual), 'Actual recovered (entered by you)'),
      stat('', String(pipe.length), 'Patients in recovery list'),
      stat('', rate + '%', 'Recovery rate (' + count[4] + ' of ' + count[0] + ')')]));
    root.appendChild(h('div', { class: 'rec-funnel', role: 'list' }, STAGES.map(function (s, i) {
      return h('div', { class: 'rec-step', role: 'listitem' }, [h('b', { text: String(count[i]) }), h('span', { text: s })]);
    })));

    if (!pipe.length) {
      root.appendChild(h('p', { class: 'rec-empty', text: 'No patients to recover right now. When a patient becomes overdue or has pending treatment with a value, they appear here.' }));
      return;
    }
    var list = h('ul', { class: 'rec-list' });
    (showAll ? pipe : pipe.slice(0, 10)).forEach(function (r) {
      var p = r.d.p;
      list.appendChild(h('li', { class: 'rec-row risk-' + r.a.risk.toLowerCase() }, [
        h('div', { class: 'rec-main' }, [
          h('strong', { text: p.name }),
          h('span', { class: 'rec-val', text: p.value ? rs(p.value) + ' (estimate)' : 'No value entered' }),
          h('span', { class: 'rec-risk', text: r.a.risk + ' risk · engagement ' + r.a.engagement + '/100' }),
          h('span', { class: 'rec-stage', text: 'Stage: ' + STAGES[r.st] })]),
        h('p', { class: 'rec-why', text: 'Why flagged: ' + r.a.why.join(' · ') }),
        h('div', { class: 'rec-act' }, [
          r.st < 2 ? btn('Patient replied', function () { setStage(p, 2); }) : null,
          r.st < 3 ? btn('Appointment booked', function () { setStage(p, 3); }) : null,
          btn('Mark recovered', function () { recovered(p); }),
          r.st > 0 && (R[p.id] || {}).stage ? btn('Undo stage', function () { setStage(p, Math.max(0, r.st - 1)); }) : null].filter(Boolean))]));
    });
    root.appendChild(list);
    if (pipe.length > 10) root.appendChild(h('button', { type: 'button', class: 'btn ghost', text: showAll ? 'Show top 10' : 'Show all ' + pipe.length, onclick: function () { showAll = !showAll; render(); } }));
    if (done.length) root.appendChild(h('p', { class: 'muted', text: done.length + ' recovered patient' + (done.length > 1 ? 's' : '') + ' counted above.' }));
  }
  D.onSave(render); window.addEventListener('dd-extras', function () { try { R = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) {} render(); }); render();
})();
