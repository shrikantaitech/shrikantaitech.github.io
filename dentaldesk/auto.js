(function () {
  'use strict';
  if (!window.DD) return;
  var h = DD.h, $ = DD.$, K = 'sai_dd_auto_v1';
  var S = { on: false, ack: false, url: '', book: '', clinicPhone: '', steps: '0,3,7', hour: 10, pt: {} };
  try { var o = JSON.parse(localStorage.getItem(K) || '{}'); if (o && typeof o === 'object') for (var k in S) if (k in o) S[k] = o[k]; } catch (e) {}
  if (!S.pt || typeof S.pt !== 'object') S.pt = {};
  function save() { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} }
  function pt(id) { return S.pt[id] || (S.pt[id] = { consent: false, optout: false, status: '', step: 0 }); }
  function say(t, c) { var m = $('auto-msg'); if (m) { m.textContent = t; m.className = 'dd-msg ' + (c || ''); } }
  function okUrl(u) { return /^https:\/\/[^\s]+$/.test(u); }
  var LBL = { queued: 'Queued', sent: 'Sent', delivered: 'Delivered', read: 'Read', replied: 'Replied', booked: 'Booked', optout: 'Stopped' };

  window.DDAuto = {
    cardExtra: function (p) {
      if (!S.on) return null;
      var d = pt(p.id), row = h('div', { class: 'dd-aline' });
      var cb = h('input', { type: 'checkbox', onchange: function () { d.consent = cb.checked; save(); } });
      cb.checked = d.consent && !d.optout; cb.disabled = d.optout;
      row.appendChild(h('label', null, [cb, 'Patient agreed to WhatsApp reminders']));
      var st = d.optout ? 'optout' : d.status;
      if (st) row.appendChild(h('span', { class: 'dd-ast ' + st, text: 'Auto: ' + (LBL[st] || st) + (d.step ? ' · reminder ' + d.step : '') }));
      return row;
    }
  };

  function payload(type) {
    var list = DD.all().map(function (x) { return x.p; }).filter(function (p) { var d = pt(p.id); return d.consent && !d.optout && p.name.indexOf('Sample:') !== 0; });
    return { type: type, clinic: DD.state.clinic, settings: { bookingLink: S.book, clinicPhone: S.clinicPhone, steps: S.steps.split(',').map(Number).filter(function (n) { return n >= 0 && n < 60; }), sendHour: +S.hour },
             patients: list.map(function (p) { return { id: p.id, name: p.name, phone: p.phone, treatment: p.treatment, lang: p.lang, lastVisit: p.lastVisit, months: p.months, value: p.value }; }) };
  }
  function call(method, body) {
    if (!okUrl(S.url)) { say('Enter your automation (n8n) webhook URL starting with https://', 'bad'); return Promise.reject(); }
    var u = S.url + (method === 'GET' ? (S.url.indexOf('?') < 0 ? '?' : '&') + 'action=status' : '');
    return fetch(u, { method: method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function need(v) { if (!S.ack) { say('Tick the permission box first.', 'bad'); return false; } return v !== false; }

  function build() {
    var root = $('auto-root'); if (!root) return; root.textContent = '';
    root.appendChild(h('h2', { id: 'auto-h', text: 'Auto WhatsApp reminders (v2, optional)' }));
    root.appendChild(h('p', { text: 'Recall Radar stays manual and private by default. Turn this on only if your clinic wants reminders and replies to run automatically through the official WhatsApp Cloud API.' }));
    root.appendChild(h('div', { class: 'dd-need', role: 'note' }, [h('strong', { text: 'You need a fresh number for automation.' }),
      h('ul', null, ['The number must be new: never used on WhatsApp or WhatsApp Business app. Your clinic\u2019s everyday number already has WhatsApp, so automation cannot be activated on it.',
        'It must receive an OTP by SMS or voice call. A new SIM or a landline works.',
        'Patients keep using the clinic number. Reminders go out from the new number, and the message tells patients to reply there or call the clinic.',
        'Moving a number that already has WhatsApp to the API means deleting that WhatsApp account first, and its chats are lost. Use a new number instead.',
        'Meta must approve the message templates (English, Marathi, Hindi) before the first reminder can go out.'].map(function (t) { return h('li', { text: t }); }))]));
    function fld(id, label, key, ph, type) {
      var i = h('input', { id: id, type: type || 'text', placeholder: ph || '', maxlength: 300, oninput: function () { S[key] = i.value.trim(); save(); } }); i.value = S[key];
      return h('div', { class: 'field' }, [h('label', { for: id, text: label }), i]);
    }
    root.appendChild(h('div', { class: 'dd-agrid' }, [
      fld('a-url', 'Automation webhook URL (n8n)', 'url', 'https://your-n8n.example.com/webhook/dentaldesk'),
      fld('a-book', 'Booking link or clinic reply instructions', 'book', 'https://\u2026 or "Reply YES"'),
      fld('a-cp', 'Clinic number shown to patients', 'clinicPhone', '+91 \u2026'),
      fld('a-steps', 'Reminder days after due date', 'steps', '0,3,7'),
      fld('a-hour', 'Send hour (9 to 19)', 'hour', '10', 'number')]));
    var ack = h('input', { type: 'checkbox', id: 'a-ack', onchange: function () { S.ack = ack.checked; save(); } }); ack.checked = S.ack;
    root.appendChild(h('label', { class: 'dd-aline', style: 'border:0' }, [ack, 'Our clinic has patient permission. We understand that, once synced, name, phone and treatment of ticked patients are sent to our own automation server.']));
    var on = h('input', { type: 'checkbox', id: 'a-on', onchange: function () { S.on = on.checked && S.ack; on.checked = S.on; save(); DD.render(); } }); on.checked = S.on;
    root.appendChild(h('label', { class: 'dd-aline', style: 'border:0' }, [on, 'Show automation controls on patient cards']));
    root.appendChild(h('div', { class: 'btn-row' }, [
      h('button', { class: 'btn ghost', type: 'button', text: 'Test connection', onclick: function () { if (need()) call('POST', { type: 'ping' }).then(function () { say('Connected.', 'ok'); }, function (e) { if (e) say('Could not reach the webhook. Check the URL and that n8n allows this website.', 'bad'); }); } }),
      h('button', { class: 'btn accent', type: 'button', text: 'Sync ticked patients', onclick: function () { if (!need()) return; var b = payload('sync'); if (!b.patients.length) { say('Tick "Patient agreed" on at least one patient card first.', 'bad'); return; }
        call('POST', b).then(function () { say(b.patients.length + ' patient(s) synced. Reminders go out at the set hour.', 'ok'); }, function (e) { if (e) say('Sync failed. Nothing was changed.', 'bad'); }); } }),
      h('button', { class: 'btn ghost', type: 'button', text: 'Refresh status', onclick: function () { if (!need()) return; call('GET').then(function (r) {
        (r && r.patients || []).forEach(function (x) { if (typeof x.id !== 'string') return; var d = pt(x.id); d.status = LBL[x.status] ? x.status : ''; d.step = Math.max(0, Math.min(9, +x.step || 0)); if (x.status === 'optout') d.optout = true; });
        save(); DD.render(); say('Status updated.', 'ok'); }, function (e) { if (e) say('Could not read status.', 'bad'); }); } })]));
    root.appendChild(h('p', { id: 'auto-msg', class: 'dd-msg', role: 'status' }));
    root.appendChild(h('p', { class: 'muted', style: 'font-size:.9rem', text: 'Never put the Meta access token here. It stays only inside n8n. This page holds just the webhook address.' }));
  }
  build(); DD.render();
})();
