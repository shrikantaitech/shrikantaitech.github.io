(function () {
  'use strict';
  var root = document.getElementById('radar');
  if (!root) return;
  var NS = 'http://www.w3.org/2000/svg', C = 200, R = 188, DUE = 0.34, MAXLATE = 180;
  var COL = { overdue: '#ff6b5e', soon: '#f5b942', awaiting: '#9db3f5', ok: '#4ecb8a' };
  var sel = null, raf = 0;

  function el(tag, a, kids) {
    var n = document.createElementNS(NS, tag), k;
    for (k in a || {}) n.setAttribute(k, a[k]);
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  function html(tag, cls, text) {
    var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n;
  }
  function rs(n) { return '\u20B9' + Math.round(n).toLocaleString('en-IN'); }
  function hash(s) { var x = 2166136261, i; for (i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0) / 4294967296; }
  function radius(d) {
    if (d.late > 0) return DUE + (1 - DUE) * Math.min(d.late, MAXLATE) / MAXLATE;
    return DUE * (0.2 + 0.8 * (1 - Math.min(d.left, 120) / 120));
  }
  function pos(d) {
    var a = hash(d.p.id) * Math.PI * 2 - Math.PI / 2, r = radius(d) * R;
    return { x: C + Math.cos(a) * r, y: C + Math.sin(a) * r };
  }
  function sector(a0, a1) {
    var p0 = [C + R * Math.cos(a0), C + R * Math.sin(a0)], p1 = [C + R * Math.cos(a1), C + R * Math.sin(a1)];
    return 'M' + C + ' ' + C + 'L' + p0[0] + ' ' + p0[1] + 'A' + R + ' ' + R + ' 0 0 1 ' + p1[0] + ' ' + p1[1] + 'Z';
  }

  function scope(list) {
    var svg = el('svg', { viewBox: '0 0 400 400', role: 'img', 'aria-label': 'Radar of patients. The further from the centre, the longer overdue.' });
    [[DUE, 0], [DUE + (1 - DUE) * 30 / MAXLATE, 30], [DUE + (1 - DUE) * 60 / MAXLATE, 60], [DUE + (1 - DUE) * 90 / MAXLATE, 90], [1, 180]].forEach(function (g, i) {
      svg.appendChild(el('circle', { cx: C, cy: C, r: g[0] * R, 'class': i === 0 ? 'rr-due' : 'rr-ring' }));
      var t = el('text', { x: C + 4, y: C - g[0] * R - 3, 'class': 'rr-lbl' });
      t.textContent = i === 0 ? 'due date' : g[1] === 180 ? '6m+' : g[1] + 'd late';
      svg.appendChild(t);
    });
    svg.appendChild(el('line', { x1: C, y1: C - R, x2: C, y2: C + R, 'class': 'rr-cross' }));
    svg.appendChild(el('line', { x1: C - R, y1: C, x2: C + R, y2: C, 'class': 'rr-cross' }));
    var a = -Math.PI / 2, sw = el('g', { 'class': 'rr-sweep', 'aria-hidden': 'true' });
    [[-.42, -.28, .06], [-.28, -.14, .12], [-.14, 0, .22]].forEach(function (s) {
      sw.appendChild(el('path', { d: sector(a + s[0], a + s[1]), fill: '#6f8cf0', 'fill-opacity': s[2] }));
    });
    sw.appendChild(el('line', { x1: C, y1: C, x2: C, y2: C - R, stroke: '#9db3f5', 'stroke-width': 1.5, 'stroke-opacity': .8 }));
    svg.appendChild(sw);
    svg.appendChild(el('circle', { cx: C, cy: C, r: 4, 'class': 'rr-core' }));
    list.slice().sort(function (x, y) { return x.p.value - y.p.value; }).forEach(function (d) {
      var p = pos(d), r = 4 + Math.sqrt(Math.min(d.p.value, 40000) / 40000) * 8, c = COL[d.status] || COL.ok;
      var g = el('g', { 'class': 'rr-blip' + (sel === d.p.id ? ' on' : ''), tabindex: 0, role: 'button', 'aria-label': d.p.name + ', ' + (d.late > 0 ? d.late + ' days overdue' : 'next visit ' + d.due.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + ' (in ' + d.left + ' days)') });
      if (d.late > 60) g.appendChild(el('circle', { cx: p.x, cy: p.y, r: r, 'class': 'rr-pulse', stroke: c }));
      g.appendChild(el('circle', { cx: p.x, cy: p.y, r: r, fill: c, 'fill-opacity': .9, 'class': 'd' }));
      g.addEventListener('click', function () { sel = d.p.id; draw(); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sel = d.p.id; draw(); } });
      svg.appendChild(g);
    });
    return svg;
  }

  function info(list) {
    var box = html('div', 'rr-info'), d = null;
    box.setAttribute('aria-live', 'polite');
    list.forEach(function (x) { if (x.p.id === sel) d = x; });
    if (!d) d = list.filter(function (x) { return x.late > 0; }).sort(function (a, b) { return b.score - a.score; })[0];
    if (!d) d = list.slice().sort(function (a, b) { return a.left - b.left; })[0];
    if (!d) return box;
    var T = window.DD.TREATMENTS[d.p.treatment];
    box.appendChild(html('b', null, d.p.name));
    box.appendChild(html('p', null, (T ? T.en : 'Visit') + ' \u00B7 ' + (d.late > 0 ? d.late + ' days overdue' : 'due in ' + d.left + ' days') + (d.p.value ? ' \u00B7 ' + rs(d.p.value) + ' waiting' : '')));
    var p = html('p'), a = html('a', null, 'Open call list \u2192'); a.href = '#tabs'; p.appendChild(a); box.appendChild(p);
    return box;
  }

  function draw() {
    raf = 0;
    var everyone = window.DD.all(), real = everyone.filter(function (d) { return !isSample(d); });
    var samples = everyone.length - real.length, demo = !real.length && samples > 0;
    var list = real.length ? real : everyone, over = list.filter(function (d) { return d.late > 0; });
    var money = over.reduce(function (s, d) { return s + d.p.value; }, 0);
    root.textContent = '';
    var wrap = html('div', 'rr-in'), side = html('div', 'rr-side');
    var sc = html('div', 'rr-scope'); sc.appendChild(scope(list));
    side.appendChild(html('p', 'rr-tag', demo ? 'Demo data \u00B7 not your patients' : 'Live clinic radar'));
    if (!list.length) {
      side.appendChild(html('h2', null, 'Every patient you are losing, on one screen.'));
      var e = html('div', 'rr-empty');
      e.appendChild(html('p', null, 'Each dot will be one patient who should come back. Add your patients to see them here.'));
      e.appendChild(btn('Add my first patient', 'accent', function () { document.getElementById('add').click(); }));
      var l = html('a', null, 'Or import many patients from Excel/CSV \u2192'); l.href = '#import'; e.appendChild(l);
      side.appendChild(e);
    } else {
      side.appendChild(html('h2', null, money ? 'Treatment value drifting away' : 'Nothing is drifting away'));
      side.appendChild(html('p', 'rr-big' + (money ? '' : ' zero'), money ? rs(money) : '\u20B90'));
      side.appendChild(html('p', 'rr-sub', over.length ? over.length + (over.length === 1 ? ' patient is' : ' patients are') + ' past their return date. Remind them now.' : 'No one is late. The next patient due is shown here.'));
      var lg = html('p', 'rr-leg');
      [['overdue', 'Overdue'], ['soon', 'Due in 30 days'], ['awaiting', 'Awaiting reply'], ['ok', 'On track']].forEach(function (x) {
        var s = html('span'), i = html('i'); i.style.background = COL[x[0]]; s.appendChild(i); s.appendChild(document.createTextNode(x[1])); lg.appendChild(s);
      });
      side.appendChild(lg); side.appendChild(info(list));
      if (samples) {
        var n = html('div', 'rr-note');
        n.appendChild(html('span', null, demo ? 'You are looking at demo patients. ' : samples + ' demo patients are hidden. '));
        if (demo) n.appendChild(btn('Add my real patients', 'accent', function () { document.getElementById('add').click(); }));
        n.appendChild(btn('Remove demo patients', 'ghost', removeSamples));
        side.appendChild(n);
      }
      side.appendChild(html('p', 'rr-key', 'Each dot is one patient. Closer to the centre = still on time. Further out = more days late. Bigger dot = more treatment money waiting.'));
    }
    wrap.appendChild(sc); wrap.appendChild(side); root.appendChild(wrap);
  }
  function isSample(d) { return d.p.name.indexOf('Sample:') === 0; }
  function removeSamples() {
    window.DD.state.patients = window.DD.state.patients.filter(function (p) { return p.name.indexOf('Sample:') !== 0; });
    window.DD.save(); window.DD.render();
  }
  function btn(label, cls, fn) { var b = html('button', 'btn ' + cls, label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function queue() { if (!raf) raf = requestAnimationFrame(draw); }

  function init() {
    if (!window.DD) return setTimeout(init, 50);
    draw();
    var s = document.getElementById('stats');
    if (s) new MutationObserver(queue).observe(s, { childList: true });
    setInterval(queue, 30000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) queue(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
