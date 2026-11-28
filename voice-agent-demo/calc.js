(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  if (!$('k-missed')) return;

  function num(id, min, max) {
    var v = parseFloat($('k-' + id).value);
    if (!isFinite(v)) v = 0;
    return Math.min(max, Math.max(min, v));
  }
  function inr(n) { return '\u20B9' + Math.round(n).toLocaleString('en-IN'); }
  function short(n) {
    if (n >= 1e7) return '\u20B9' + (n / 1e7).toFixed(1).replace(/\.0$/, '') + ' crore';
    if (n >= 1e5) return '\u20B9' + (n / 1e5).toFixed(1).replace(/\.0$/, '') + ' lakh';
    return inr(n);
  }

  function calc() {
    var missed = num('missed', 0, 500), newp = num('newp', 0, 100) / 100, book = num('book', 0, 100) / 100;
    var value = num('value', 0, 10000000), days = num('days', 1, 31);
    var calls = missed * days, newCalls = calls * newp, bookings = newCalls * book;
    var month = bookings * value, year = month * 12;

    $('out-month').textContent = inr(month);
    $('out-year').textContent = 'About ' + short(year) + ' a year';
    $('out-chain').textContent = 'About ' + Math.round(calls) + ' missed calls \u2192 ' + Math.round(newCalls) + ' from new patients \u2192 ' + Math.round(bookings) + ' bookings lost each month.';
    $('out-half').textContent = 'Even recovering half of that would be about ' + inr(month / 2) + ' a month.';

    var C = window.SaiClient || {};
    var who = C.c ? (C.d ? 'I am ' + C.d + ' from ' + C.c + '. ' : 'I am from ' + C.c + '. ') : '';
    var msg = 'Hello ShrikantAI Innovation, ' + who + 'I tried the voice agent demo. My estimate: about ' + missed +
      ' missed calls a day, roughly ' + inr(month) + ' a month in missed first visits. I would like to discuss a voice agent for my clinic.';
    $('calc-wa').href = 'https://wa.me/917066100748?text=' + encodeURIComponent(msg);
  }

  ['missed', 'newp', 'book', 'value', 'days'].forEach(function (id) { $('k-' + id).addEventListener('input', calc); });
  calc();
})();
