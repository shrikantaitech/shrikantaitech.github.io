(function () {
  'use strict';
  var app = document.getElementById('app'), head = document.querySelector('.dd-head');
  if (!app || !head) return;
  var TABS = [['home', 'Today'], ['rec', 'Recovery'], ['appt', 'Appointments'], ['bill', 'Billing'], ['ins', 'Insights'], ['data', 'Data & Sync'], ['about', 'About']];
  var ID = { copilot: 'home', radar: 'home', recovery: 'rec', chair: 'rec', noshow: 'appt', booking: 'appt', billing: 'bill', growth: 'ins', 'import': 'data', 'auto-root': 'data', cloudsync: 'data', feed: 'ins', cta: 'about' };
  var items = [];
  function add(el, g) { if (el) items.push([el, g]); }
  ['copilot', 'radar', 'growth'].forEach(function (id) { var e = document.getElementById(id); add(e && (e.closest('.wrap') || e), ID[id]); });
  Array.prototype.forEach.call(app.children, function (c) {
    if (c.id === 'storage-warn') return;
    add(c, ID[c.id] || (c.classList.contains('dd-tools') ? 'data' : c.classList.contains('dd-how') ? 'about' : 'home'));
  });
  Array.prototype.forEach.call(document.querySelectorAll('.dd-fit,.dd-why'), function (e) { add(e, 'about'); });

  var bar = document.createElement('nav'), btns = {};
  bar.className = 'dd-tabbar'; bar.setAttribute('aria-label', 'DentalDesk sections');
  TABS.forEach(function (t) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = t[1]; btns[t[0]] = b;
    b.addEventListener('click', function () { show(t[0], true); }); bar.appendChild(b);
  });
  head.parentNode.insertBefore(bar, head.nextSibling);

  function show(tab, fromClick) {
    if (!btns[tab]) tab = 'home';
    items.forEach(function (it) { it[0].classList.toggle('dd-gone', it[1] !== tab); });
    Object.keys(btns).forEach(function (k) { btns[k].setAttribute('aria-current', k === tab ? 'true' : 'false'); });
    try { sessionStorage.setItem('sai_dd_tab', tab); } catch (e) {}
    if (fromClick && bar.getBoundingClientRect().top <= 80) window.scrollTo(0, head.getBoundingClientRect().bottom + (window.pageYOffset || 0) - 64);
  }
  function fromHash() {
    var id = location.hash.slice(1), g = ID[id] || (id === 'app' ? 'home' : '');
    if (!g) return false;
    show(g); var el = document.getElementById(id); if (el) setTimeout(function () { el.scrollIntoView(); }, 0); return true;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
    var id = a.getAttribute('href').slice(1), g = ID[id] || (id === 'app' ? 'home' : '');
    if (!g) return;
    e.preventDefault(); show(g); try { history.replaceState(null, '', '#' + id); } catch (x) {}
    var el = document.getElementById(id); if (el) el.scrollIntoView();
  });
  window.addEventListener('hashchange', fromHash);
  var saved = 'home'; try { saved = sessionStorage.getItem('sai_dd_tab') || 'home'; } catch (e) {}
  if (!fromHash()) show(saved);
})();
