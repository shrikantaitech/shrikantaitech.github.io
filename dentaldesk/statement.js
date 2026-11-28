(function () {
  'use strict';
  var root = document.getElementById('stmt');
  if (!window.DD || !root) return;
  var h = DD.h, K = 'sai_dd_stmt_v1', S = { mode: 'flat', rate: 0, cap: 0 }, WA = '917066100748';
  try { var o = JSON.parse(localStorage.getItem(K) || '{}'); if (o && (o.mode === 'flat' || o.mode === 'pct')) { S.mode = o.mode; S.rate = Math.max(0, Number(o.rate) || 0); S.cap = Math.max(0, Number(o.cap) || 0); } } catch (e) {}
  function save() { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function rs(n) { return '\u20B9' + Math.round(n).toLocaleString('en-IN'); }
  function monthList() {
    var n = new Date(), out = [];
    for (var k = 0; k < 6; k++) { var d = new Date(n.getFullYear(), n.getMonth() - k, 1); out.push({ v: d.getFullYear() + '-' + pad(d.getMonth() + 1), l: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) }); }
    return out;
  }
  function calc(list) {
    var val = list.reduce(function (s, r) { return s + r.v; }, 0), fee = S.mode === 'flat' ? S.rate * list.length : val * S.rate / 100;
    if (S.cap > 0) fee = Math.min(fee, S.cap); return { cnt: list.length, val: val, fee: fee };
  }
  var ML = monthList(), cur = ML[0].v, sheet = h('div', { id: 'stmt-sheet', class: 'dd-sheet', 'aria-live': 'polite' }), cache = null;
  function data() {
    var list = (DD.state.recovered || []).filter(function (r) { return r.d.slice(0, 7) === cur; }).sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    return { list: list, t: calc(list), label: ML.filter(function (m) { return m.v === cur; })[0].l, clinic: DD.state.clinic.trim() || 'Your clinic' };
  }
  function summary(x) { return 'Recall Radar statement, ' + x.clinic + ', ' + x.label + ': ' + x.t.cnt + ' patients returned after a reminder, ' + rs(x.t.val) + ' treatment value, fee ' + rs(x.t.fee) + '. (Counts only, no patient names.)'; }
  function draw() {
    var x = cache = data(); sheet.textContent = '';
    sheet.appendChild(h('h3', { text: 'Recall Radar results statement' }));
    sheet.appendChild(h('p', { class: 'muted', text: x.clinic + ' \u00B7 ' + x.label }));
    if (!x.list.length) { sheet.appendChild(h('p', { text: 'No returned patients recorded in ' + x.label + ' yet. When a patient you reminded comes in, tap "Visited today" on their card and they appear here.' })); return; }
    sheet.appendChild(h('table', null, [h('thead', null, [h('tr', null, [h('th', { text: 'Date' }), h('th', { text: 'Patient' }), h('th', { class: 'r', text: 'Treatment value' })])]),
      h('tbody', null, x.list.map(function (r) { return h('tr', null, [h('td', { text: r.d }), h('td', { text: r.n }), h('td', { class: 'r', text: r.v ? rs(r.v) : '-' })]); }))]));
    sheet.appendChild(h('div', { class: 'dd-tot' }, [['Patients returned', x.t.cnt], ['Treatment value back', rs(x.t.val)], ['Fee for ' + x.label, S.rate ? rs(x.t.fee) : 'set a rate']].map(function (a) { return h('div', null, [h('b', { text: String(a[1]) }), h('span', { text: a[0] })]); })));
    sheet.appendChild(h('p', { class: 'muted', style: 'font-size:.85rem', text: 'Counted only when a patient visits within 30 days of a reminder. Based on the "Visited today" taps in this browser.' }));
  }
  function fld(label, el, id) { return h('div', { class: 'field' }, [h('label', { for: id, text: label }), el]); }
  var ms = h('select', { id: 's-m', onchange: function (e) { cur = e.target.value; draw(); } }, ML.map(function (m) { return h('option', { value: m.v, text: m.l }); }));
  var md = h('select', { id: 's-mode', onchange: function (e) { S.mode = e.target.value; save(); draw(); } }, [h('option', { value: 'flat', text: '\u20B9 per returned patient' }), h('option', { value: 'pct', text: '% of treatment value' })]); md.value = S.mode;
  var rt = h('input', { id: 's-rate', type: 'number', min: '0', step: 'any', oninput: function (e) { S.rate = Math.max(0, Number(e.target.value) || 0); save(); draw(); } }); rt.value = S.rate || '';
  var cp = h('input', { id: 's-cap', type: 'number', min: '0', step: '100', placeholder: 'No cap', oninput: function (e) { S.cap = Math.max(0, Number(e.target.value) || 0); save(); draw(); } }); cp.value = S.cap || '';
  root.appendChild(h('h2', { id: 'stmt-h', text: 'Pay only for results: monthly statement' }));
  root.appendChild(h('p', { text: 'See exactly which reminded patients came back each month, the treatment value that returned, and the fee under a pay-on-result plan. Names stay on this device.' }));
  root.appendChild(h('div', { class: 'dd-sctl' }, [fld('Month', ms, 's-m'), fld('Fee type', md, 's-mode'), fld('Rate (\u20B9 or %)', rt, 's-rate'), fld('Monthly cap (\u20B9, optional)', cp, 's-cap')]));
  root.appendChild(sheet);
  root.appendChild(h('div', { class: 'btn-row' }, [
    h('button', { class: 'btn accent', type: 'button', text: 'Refresh', onclick: draw }),
    h('button', { class: 'btn ghost', type: 'button', text: 'Print or save as PDF', onclick: function () { draw(); document.body.classList.add('dd-pstmt'); window.print(); setTimeout(function () { document.body.classList.remove('dd-pstmt'); }, 500); } }),
    h('button', { class: 'btn ghost', type: 'button', text: 'Copy summary', onclick: function () { draw(); var t = summary(cache); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { window.alert('Copied:\n' + t); }, function () { window.alert(t); }); else window.alert(t); } }),
    h('a', { class: 'btn ghost', target: '_blank', rel: 'noopener', text: 'Send counts on WhatsApp', onclick: function (e) { draw(); e.currentTarget.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(summary(cache)); }, href: '#' })]));
  draw();
})();
