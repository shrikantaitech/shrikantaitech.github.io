(function () {
  'use strict';
  var root = document.getElementById('chair');
  if (!window.DD || !root) return;
  var h = DD.h, K = 'sai_dd_chair_v1', C = { offers: [], filled: [] }, cur = null;
  try { var o = JSON.parse(localStorage.getItem(K) || '{}'); if (o && Array.isArray(o.offers)) C.offers = o.offers.slice(-200); if (o && Array.isArray(o.filled)) C.filled = o.filled.slice(-200); } catch (e) {}
  function save() { try { localStorage.setItem(K, JSON.stringify(C)); } catch (e) {} }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function rs(n) { return '\u20B9' + Math.round(n).toLocaleString('en-IN'); }
  var MIN = { checkup: 30, ortho: 30, pending: 60, implant: 60, extraction: 30, other: 30 };
  var DAY = { en: ['today', 'tomorrow'], mr: ['\u0906\u091C', '\u0909\u0926\u094D\u092F\u093E'], hi: ['\u0906\u091C', '\u0915\u0932'] };
  function when(l, s) { return DAY[l][s.day] + ' ' + s.time; }
  function offerMsg(p, s) {
    var n = p.name, c = DD.state.clinic.trim() || 'our clinic', t = DD.TREATMENTS[p.treatment][p.lang], w = when(p.lang, s);
    if (p.lang === 'mr') return '\u0928\u092E\u0938\u094D\u0915\u093E\u0930 ' + n + ', ' + c + ' \u0915\u0921\u0942\u0928. ' + w + ' \u0932\u093E \u090F\u0915 \u0935\u0947\u0933 \u092E\u094B\u0915\u0933\u0940 \u091D\u093E\u0932\u0940 \u0906\u0939\u0947 \u0906\u0923\u093F \u0924\u0941\u092E\u091A\u0940 ' + t + ' \u092C\u093E\u0915\u0940 \u0906\u0939\u0947.\n\u0918\u094D\u092F\u093E\u092F\u091A\u0940 \u0905\u0938\u0932\u094D\u092F\u093E\u0938 30 \u092E\u093F\u0928\u093F\u091F\u093E\u0902\u0924 YES \u0905\u0938\u0947 \u0909\u0924\u094D\u0924\u0930 \u0926\u094D\u092F\u093E. \u0938\u0930\u094D\u0935\u092A\u094D\u0930\u0925\u092E \u0909\u0924\u094D\u0924\u0930 \u0926\u0947\u0923\u093E\u0931\u094D\u092F\u093E\u0932\u093E \u0935\u0947\u0933 \u092E\u093F\u0933\u0947\u0932. \u0927\u0928\u094D\u092F\u0935\u093E\u0926!';
    if (p.lang === 'hi') return '\u0928\u092E\u0938\u094D\u0924\u0947 ' + n + ', ' + c + ' \u0915\u0940 \u0913\u0930 \u0938\u0947\u0964 ' + w + ' \u0915\u094B \u090F\u0915 \u0938\u092E\u092F \u0916\u093E\u0932\u0940 \u0939\u0941\u0906 \u0939\u0948 \u0914\u0930 \u0906\u092A\u0915\u0940 ' + t + ' \u092C\u093E\u0915\u0940 \u0939\u0948\u0964\n\u0932\u0947\u0928\u093E \u091A\u093E\u0939\u0947\u0902 \u0924\u094B 30 \u092E\u093F\u0928\u091F \u092E\u0947\u0902 YES \u0932\u093F\u0916\u0915\u0930 \u091C\u0935\u093E\u092C \u0926\u0947\u0902\u0964 \u091C\u094B \u0938\u092C\u0938\u0947 \u092A\u0939\u0932\u0947 \u091C\u0935\u093E\u092C \u0926\u0947\u0917\u093E \u0909\u0938\u0947 \u092F\u0939 \u0938\u092E\u092F \u092E\u093F\u0932\u0947\u0917\u093E\u0964 \u0927\u0928\u094D\u092F\u0935\u093E\u0926!';
    return 'Hello ' + n + ', this is ' + c + '. A chair has just become free (' + w + ') and you are due for ' + t + '.\nReply YES within 30 minutes to take it. It goes to the first person who replies. Thank you!';
  }
  function takenMsg(p) {
    var n = p.name;
    if (p.lang === 'mr') return '\u0928\u092E\u0938\u094D\u0915\u093E\u0930 ' + n + ', \u0915\u094D\u0937\u092E\u0938\u094D\u0935, \u0924\u0940 \u0935\u0947\u0933 \u0928\u0941\u0915\u0924\u0940\u091A \u092D\u0930\u0932\u0940 \u0906\u0939\u0947. \u092A\u0941\u0922\u091A\u0940 \u092E\u094B\u0915\u0933\u0940 \u0935\u0947\u0933 \u0906\u092E\u094D\u0939\u0940 \u0924\u0941\u092E\u094D\u0939\u093E\u0932\u093E \u0915\u0933\u0935\u0942. \u0927\u0928\u094D\u092F\u0935\u093E\u0926!';
    if (p.lang === 'hi') return '\u0928\u092E\u0938\u094D\u0924\u0947 ' + n + ', \u0915\u094D\u0937\u092E\u093E \u0915\u0930\u0947\u0902, \u0935\u0939 \u0938\u092E\u092F \u0905\u092D\u0940 \u092D\u0930 \u0917\u092F\u093E \u0939\u0948\u0964 \u0905\u0917\u0932\u093E \u0916\u093E\u0932\u0940 \u0938\u092E\u092F \u0939\u092E \u0906\u092A\u0915\u094B \u092C\u0924\u093E\u090F\u0902\u0917\u0947\u0964 \u0927\u0928\u094D\u092F\u0935\u093E\u0926!';
    return 'Hello ' + n + ', sorry, that slot has just been taken. We will offer you the next free one. Thank you!';
  }
  function wa(p, m) { return 'https://wa.me/' + p.phone + '?text=' + encodeURIComponent(m); }
  function monthStats() {
    var m = new Date().toISOString().slice(0, 7), mo = new Date(); m = mo.getFullYear() + '-' + pad(mo.getMonth() + 1);
    var f = C.filled.filter(function (x) { return x.d.slice(0, 7) === m; }), of = C.offers.filter(function (x) { return x.d.slice(0, 7) === m; });
    return { offers: of.length, filled: f.length, money: f.reduce(function (s, x) { return s + x.v; }, 0), month: mo.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) };
  }
  function candidates(mins) {
    var L = DD.all().filter(function (d) { return MIN[d.p.treatment] <= mins && (d.late > 0 || d.left <= 30); });
    L.sort(function (a, b) { return (b.late > 0) - (a.late > 0) || b.score - a.score || a.left - b.left; });
    return L.slice(0, 5);
  }
  function build(res) {
    var st = monthStats(), now = new Date(), nextH = pad((now.getHours() + 1) % 24) + ':00';
    root.textContent = '';
    root.appendChild(h('h2', { id: 'chair-h', text: 'Empty Chair Rescue' }));
    root.appendChild(h('p', { text: 'A patient cancelled? Tell Recall Radar when the chair is free. It picks the overdue patients who fit that slot, highest treatment value first, and writes the WhatsApp offer in their language. The first YES gets the chair.' }));
    root.appendChild(h('div', { class: 'dd-cstats' }, [['Chairs filled', st.filled], ['Treatment value rescued', rs(st.money)], ['Offers sent', st.offers]].map(function (s) { return h('div', null, [h('b', { text: String(s[1]) }), h('span', { text: s[0] + ' (' + st.month + ')' })]); })));
    var day = h('select', { id: 'c-day' }, [h('option', { value: '0', text: 'Today' }), h('option', { value: '1', text: 'Tomorrow' })]);
    var tm = h('input', { id: 'c-time', type: 'time', value: nextH, required: true });
    var ln = h('select', { id: 'c-len' }, [h('option', { value: '30', text: '30 minutes' }), h('option', { value: '60', text: '60 minutes' }), h('option', { value: '90', text: '90 minutes' })]);
    function fld(l, e, id) { return h('div', { class: 'field' }, [h('label', { for: id, text: l }), e]); }
    root.appendChild(h('div', { class: 'dd-cform' }, [fld('Chair free', day, 'c-day'), fld('Start time', tm, 'c-time'), fld('Slot length', ln, 'c-len'),
      h('button', { class: 'btn accent', type: 'button', text: 'Find patients for this chair', onclick: function () {
        if (!DD.all().length) { res = h('div', { class: 'dd-cres' }, [h('p', { text: 'No patients yet. Add patients or load samples to see the rescue list.' }), h('button', { class: 'btn', type: 'button', text: 'Try with sample patients', onclick: function () { DD.sample(); go(); } })]); show(res); return; }
        go(); } })]));
    function go() {
      if (!tm.value) { show(h('p', { class: 'dd-cres', text: 'Choose the start time.' })); return; }
      var t = tm.value.split(':'), d = new Date(2000, 0, 1, +t[0], +t[1]);
      cur = { day: +day.value, time: d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), mins: +ln.value, sent: [] };
      show(list());
    }
    var box = h('div', { id: 'c-res', 'aria-live': 'polite' });
    root.appendChild(box);
    root.appendChild(h('div', { class: 'btn-row' }, [h('button', { class: 'btn ghost', type: 'button', text: 'Copy this month\u2019s report', onclick: function () {
      var s = monthStats(), txt = 'Empty Chair Rescue, ' + s.month + ': ' + s.offers + ' offers sent, ' + s.filled + ' chairs filled, ' + rs(s.money) + ' of treatment value rescued.';
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { window.alert('Report copied:\n' + txt); }, function () { window.alert(txt); }); else window.alert(txt); } })]));
    root.appendChild(h('p', { class: 'muted', style: 'font-size:.9rem', text: 'Manual mode: you tap send on WhatsApp. Everything stays in this browser. Automatic offers and replies come with Auto WhatsApp below.' }));
    if (res) box.appendChild(res);
    function show(n) { box.textContent = ''; box.appendChild(n); }
  }
  function list() {
    var c = candidates(cur.mins), w = h('div', { class: 'dd-cres' });
    if (!c.length) { w.appendChild(h('p', { text: 'Nobody overdue or due within 30 days fits a ' + cur.mins + '-minute slot. Try a longer slot or add patients.' })); return w; }
    w.appendChild(h('p', { text: 'Offer ' + (c.length > 3 ? 'the top 3' : 'all of them') + ' at once. The first YES takes the chair, then tap "Booked" on that patient.' }));
    c.forEach(function (d, i) {
      var p = d.p, link = h('a', { class: 'btn dd-wa', href: wa(p, offerMsg(p, cur)), target: '_blank', rel: 'noopener', text: 'Offer on WhatsApp' });
      link.addEventListener('click', function () {
        C.offers.push({ d: iso(new Date()), n: p.name }); C.offers = C.offers.slice(-200); cur.sent.push(p); save();
        p.contacted = iso(new Date()); DD.save(); DD.render();
      });
      w.appendChild(h('article', { class: 'dd-card' }, [
        h('header', null, [h('div', null, [h('h3', { text: (i + 1) + '. ' + p.name }), h('p', { class: 'dd-meta', text: DD.TREATMENTS[p.treatment].label + (p.value ? ' \u00B7 ' + rs(p.value) + ' pending' : '') })]),
          h('span', { class: 'dd-badge ' + (d.late > 0 ? 'overdue' : 'soon'), text: d.late > 0 ? d.late + ' days overdue' : 'Due in ' + d.left + ' days' })]),
        h('div', { class: 'dd-row' }, [link, h('button', { class: 'btn ghost', type: 'button', text: 'Booked this chair', onclick: function () { filled(p); } })])]));
    });
    return w;
  }
  function filled(p) {
    C.filled.push({ d: iso(new Date()), n: p.name, v: p.value || 0 }); C.filled = C.filled.slice(-200); save();
    var others = cur.sent.filter(function (x) { return x.id !== p.id; });
    var ok = h('div', { class: 'dd-cres' }, [h('div', { class: 'dd-cok', role: 'status' }, [h('strong', { text: 'Chair filled by ' + p.name + '. ' }), p.value ? rs(p.value) + ' of treatment value rescued.' : 'One empty chair saved.'])]);
    if (others.length) { ok.appendChild(h('p', { text: 'Tell the others the slot is taken:' })); ok.appendChild(h('div', { class: 'btn-row' }, others.map(function (x) { return h('a', { class: 'btn ghost', href: wa(x, takenMsg(x)), target: '_blank', rel: 'noopener', text: 'Tell ' + x.name }); }))); }
    cur = null; build(ok);
  }
  build();
})();
