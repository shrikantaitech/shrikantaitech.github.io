(function () {
  'use strict';
  var root = document.getElementById('growth');
  if (!window.DD || !root) return;
  var D = DD, h = D.h, rs = D.rupees, K = 'sai_dd_growth_v1', NS = 'http://www.w3.org/2000/svg';
  var S = { preset: '30', custom: 45, phone: '', clinic: '' };
  function load() {
    try { var o = JSON.parse(localStorage.getItem(K) || '{}'); if (o && typeof o === 'object') { S.preset = /^(7|15|30|custom)$/.test(o.preset) ? o.preset : '30'; S.custom = Math.min(365, Math.max(1, Math.round(+o.custom) || 45)); S.phone = String(o.phone || '').replace(/\D/g, '').slice(0, 13); S.clinic = String(o.clinic || '').slice(0, 60); } } catch (e) {}
  }
  function save() { try { localStorage.setItem(K, JSON.stringify(S)); D.save(); } catch (e) {} }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function stat(c, b, l) { return h('div', { class: 'dd-stat ' + c }, [h('b', { text: b }), h('span', { text: l })]); }
  function se(t, a, x) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (x != null) e.textContent = x; return e; }

  /* 1. Recall window */
  function recall(rows) {
    var N = S.preset === 'custom' ? S.custom : +S.preset, sec = h('div', { class: 'gr-sec' });
    sec.appendChild(h('h3', { text: 'Recall window' }));
    sec.appendChild(h('p', { class: 'muted', text: 'Patients overdue now, or due within the next ' + N + ' days. A patient reminded in the last 7 days is not shown a second send button.' }));
    var bar = h('div', { class: 'gr-bar' });
    ['7', '15', '30', 'custom'].forEach(function (p) { bar.appendChild(h('button', { type: 'button', class: 'btn ' + (S.preset === p ? 'accent' : 'ghost'), 'aria-pressed': S.preset === p ? 'true' : 'false', text: p === 'custom' ? 'Custom' : p + ' days', onclick: function () { S.preset = p; save(); render(); } })); });
    if (S.preset === 'custom') { var c = h('input', { type: 'number', min: '1', max: '365', value: String(S.custom), 'aria-label': 'Custom days' }); c.addEventListener('change', function () { S.custom = Math.min(365, Math.max(1, Math.round(+c.value) || 45)); save(); render(); }); bar.appendChild(c); }
    sec.appendChild(bar);
    var list = rows.filter(function (d) { return d.late > 0 || (d.left >= 0 && d.left <= N); }).sort(function (a, b) { return a.left - b.left; });
    if (!list.length) { sec.appendChild(h('p', { class: 'rec-empty', text: 'Nobody is overdue or due in this window.' })); return sec; }
    var ul = h('ul', { class: 'rec-list' }), t = D.iso(D.today());
    list.slice(0, 20).forEach(function (d) {
      var p = d.p, recent = p.contacted && D.daysBetween(D.parse(p.contacted), D.today()) < 7, M = D.recallMsg || {}, f = M[p.lang] || M.en;
      ul.appendChild(h('li', { class: 'rec-row ' + (d.late > 0 ? 'risk-high' : 'risk-low') }, [
        h('div', { class: 'rec-main' }, [h('strong', { text: p.name }), h('span', { class: 'rec-val', text: d.late > 0 ? d.late + ' days overdue' : 'Due in ' + d.left + ' days' }), h('span', { class: 'rec-stage', text: (D.TREATMENTS[p.treatment] || {}).label || '' })]),
        h('div', { class: 'rec-act' }, [recent ? h('span', { class: 'muted', text: 'Reminded ' + p.contacted }) : (f ? h('a', { class: 'dd-link', href: 'https://wa.me/' + p.phone + '?text=' + encodeURIComponent(f(p.name, (D.state.clinic || '').trim())), target: '_blank', rel: 'noopener', text: 'Send reminder on WhatsApp', onclick: function () { setTimeout(function () { D.patch(p.id, { contacted: t }); D.logEvent('sent', p.name); D.save(); D.render(); }, 0); } }) : null)].filter(Boolean))]));
    });
    sec.appendChild(ul);
    if (list.length > 20) sec.appendChild(h('p', { class: 'muted', text: 'Showing the first 20 of ' + list.length + '.' }));
    return sec;
  }

  /* 2. Analytics */
  function chart(title, groups, names, cols) {
    var W = 340, H = 160, max = 1, n = names.length;
    groups.forEach(function (g) { g.v.forEach(function (v) { if (v > max) max = v; }); });
    var s = se('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'gr-svg', role: 'img', 'aria-label': title + ': ' + groups.map(function (g) { return g.l + ' ' + g.v.join(' / '); }).join(', ') });
    var gw = (W - 20) / groups.length, bw = Math.min(26, (gw - 8) / n);
    groups.forEach(function (g, gi) { g.v.forEach(function (v, vi) {
      var x = 10 + gi * gw + (gw - n * bw) / 2 + vi * bw, ht = v / max * 100, y = 120 - ht;
      s.appendChild(se('rect', { x: x, y: y, width: bw - 2, height: Math.max(ht, v ? 1 : 0), fill: cols[vi] }));
      s.appendChild(se('text', { x: x + bw / 2 - 1, y: y - 3, 'text-anchor': 'middle', 'font-size': '10', fill: 'currentColor' }, String(v >= 1000 ? Math.round(v / 1000) + 'k' : v)));
    }); s.appendChild(se('text', { x: 10 + gi * gw + gw / 2, y: 138, 'text-anchor': 'middle', 'font-size': '10', fill: 'currentColor' }, g.l)); });
    var leg = h('p', { class: 'gr-leg' }, names.map(function (nm, i) { return h('span', { text: nm, style: 'border-left:10px solid ' + cols[i] + ';padding-left:.3rem;margin-right:.8rem' }); }));
    return h('figure', { class: 'gr-fig' }, [h('figcaption', { text: title }), s, leg]);
  }
  function analytics(rows) {
    var bk = D.state.bookings || [], vs = D.state.visits || [], now = new Date(), M = [];
    for (var k = 5; k >= 0; k--) { var d = new Date(now.getFullYear(), now.getMonth() - k, 1); M.push({ key: d.getFullYear() + '-' + pad(d.getMonth() + 1), l: d.toLocaleDateString('en-IN', { month: 'short' }) }); }
    var cnt = function (st) { return bk.filter(function (b) { return b.status === st; }).length; }, done = cnt('done'), miss = cnt('noshow');
    var by = { overdue: 0, awaiting: 0, soon: 0, ok: 0 }; rows.forEach(function (d) { by[d.status]++; });
    var rec = D.recoverySummary || { est: 0, actual: 0 }, sec = h('div', { class: 'gr-sec' });
    sec.appendChild(h('h3', { text: 'Clinic analytics' }));
    sec.appendChild(h('p', { class: 'muted', text: 'All figures come from patients, appointments and bills saved here. Recoverable revenue is an estimate; recovered revenue is only what you entered.' }));
    sec.appendChild(h('div', { class: 'dd-stats' }, [
      stat('', String(rows.length), 'Total patients'), stat('hot', String(by.overdue), 'Inactive (overdue)'),
      stat('', String(rows.filter(function (d) { return d.p.treatment === 'pending'; }).length), 'Pending treatments'),
      stat('', bk.length ? Math.round(done / bk.length * 100) + '%' : '0%', 'Appointments completed (' + done + ' of ' + bk.length + ')'),
      stat('', done + miss ? Math.round(miss / (done + miss) * 100) + '%' : '0%', 'No-show rate'),
      stat('money', rs(rec.est), 'Estimated recoverable'), stat('good', rs(rec.actual), 'Actual recovered (entered)')]));
    var g = h('div', { class: 'gr-charts' });
    g.appendChild(chart('Patients by status', [{ l: 'Overdue', v: [by.overdue] }, { l: 'Reminded', v: [by.awaiting] }, { l: 'Due soon', v: [by.soon] }, { l: 'On track', v: [by.ok] }], ['Patients'], ['#1d4ed8']));
    g.appendChild(chart('Appointments, last 6 months', M.map(function (m) { return { l: m.l, v: [bk.filter(function (b) { return b.status === 'done' && String(b.date).slice(0, 7) === m.key; }).length, bk.filter(function (b) { return b.status === 'noshow' && String(b.date).slice(0, 7) === m.key; }).length] }; }), ['Done', 'No-show'], ['#1d4ed8', '#c2410c']));
    g.appendChild(chart('Billed vs collected (₹), last 6 months', M.map(function (m) { var v = vs.filter(function (x) { return String(x.date).slice(0, 7) === m.key; }); return { l: m.l, v: [v.reduce(function (s, x) { return s + (+x.charge || 0); }, 0), v.reduce(function (s, x) { return s + (+x.paid || 0); }, 0)] }; }), ['Billed', 'Collected'], ['#94a3b8', '#15803d']));
    sec.appendChild(g);
    return sec;
  }

  /* 3. Patient request link (no patient records are exposed) */
  function portal() {
    var sec = h('div', { class: 'gr-sec' });
    sec.appendChild(h('h3', { text: 'Patient appointment request link' }));
    sec.appendChild(h('p', { class: 'muted', text: 'Share this link with patients. They fill name, mobile, preferred time and reason, then send it to your clinic on WhatsApp. The page shows no patient records and stores nothing. A login portal with records needs the backend phase.' }));
    var cn = h('input', { type: 'text', maxlength: '60', value: S.clinic || D.state.clinic || '', 'aria-label': 'Clinic name', placeholder: 'Clinic name' });
    var ph = h('input', { type: 'tel', maxlength: '13', value: S.phone, 'aria-label': 'Clinic WhatsApp number', placeholder: 'Clinic WhatsApp, e.g. 919876543210' });
    var out = h('p', { class: 'gr-link', role: 'status' });
    function upd() {
      S.clinic = cn.value.slice(0, 60); S.phone = ph.value.replace(/\D/g, '').slice(0, 13); if (arguments.length) save(); out.textContent = '';
      if (!/^\d{10,13}$/.test(S.phone)) { out.textContent = 'Enter the clinic WhatsApp number with country code (digits only).'; return; }
      var u = new URL('request.html', location.href); u.search = ''; u.searchParams.set('c', S.clinic); u.searchParams.set('p', S.phone);
      out.appendChild(h('input', { type: 'text', readonly: '', value: u.href, 'aria-label': 'Request link' }));
      out.appendChild(h('a', { class: 'dd-link', href: u.href, target: '_blank', rel: 'noopener', text: 'Open preview' }));
      out.appendChild(h('button', { type: 'button', class: 'dd-link', text: 'Copy link', onclick: function () { try { navigator.clipboard.writeText(u.href); } catch (e) {} } }));
    }
    cn.addEventListener('input', upd); ph.addEventListener('input', upd);
    sec.appendChild(h('div', { class: 'ns-form' }, [cn, ph])); sec.appendChild(out); upd();
    return sec;
  }

  function render() {
    var rows = D.all(), real = rows.filter(function (d) { return d.p.name.indexOf('Sample:') !== 0; }); if (real.length) rows = real;
    root.textContent = '';
    root.appendChild(h('h2', { text: 'Recall, analytics and patient requests' }));
    root.appendChild(recall(rows)); root.appendChild(analytics(rows)); root.appendChild(portal());
  }
  load();
  D.onSave(function () { var a = document.activeElement; if (!(a && root.contains(a) && a.tagName === 'INPUT')) render(); });
  window.addEventListener('dd-extras', function () { load(); render(); });
  render();
})();
