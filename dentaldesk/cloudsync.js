(function () {
  'use strict';
  var root = document.getElementById('cloudsync');
  if (!window.DD || !root) return;
  var h = DD.h, D = DD;
  var CKEY = 'sai_dd_cloud_v1';
  var cfg = { url: '', key: '', device: '', lastSync: 0, auto: true };
  try { var o = JSON.parse(localStorage.getItem(CKEY) || '{}'); if (o && typeof o === 'object') cfg = { url: String(o.url || ''), key: String(o.key || ''), device: String(o.device || ''), lastSync: Number(o.lastSync) || 0, auto: o.auto !== false }; } catch (e) {}
  if (!cfg.device) cfg.device = (navigator.platform || 'device') + '-' + Math.random().toString(36).slice(2, 7);
  function persist() { try { localStorage.setItem(CKEY, JSON.stringify(cfg)); } catch (e) {} }

  var busy = false, pending = false, timer = null;
  var lastMsg = { t: '', c: '' };
  function msg(t, c) {
    lastMsg = { t: t || '', c: c || '' };
    var e = document.getElementById('cs-msg'); if (e) { e.textContent = lastMsg.t; e.className = 'dd-imsg ' + lastMsg.c; }
  }
  function endpoint() { return cfg.url.replace(/\/+$/, '') + '/dd/' + cfg.key + '/app'; }
  function connected() { return !!(cfg.url && cfg.key); }
  function ago(t) {
    if (!t) return 'never';
    var s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (s < 45) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago';
  }

  function req(method, body) {
    return fetch(endpoint(), {
      method: method, headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); });
  }

  function pull(silent) {
    if (!connected()) return;
    if (!silent) { busy = true; msg('Fetching your clinic’s cloud data…'); draw(); }
    return req('GET').then(function (res) {
      busy = false;
      if (!res.ok) { if (!silent) msg('Could not reach the sync server. Check the Worker URL and key.', 'bad'); draw(); return; }
      var r = res.j;
      if (!r.data) { if (!silent) msg('Connected. The cloud is empty — tap "Push this device’s data" to start.', 'ok'); draw(); return; }
      if (r.updatedAt > cfg.lastSync || !silent) {
        if (D.replaceAll(r.data)) { cfg.lastSync = r.updatedAt; persist(); if (!silent) msg('Pulled the latest data from the cloud (last saved ' + ago(r.updatedAt) + (r.by ? ' from ' + r.by : '') + ').', 'ok'); }
      }
      draw();
    }, function () { busy = false; if (!silent) msg('Network error — could not reach the sync server.', 'bad'); draw(); });
  }

  function push(force) {
    if (!connected()) return;
    busy = true; msg('Saving to the cloud…'); draw();
    return req('POST', { data: D.snapshot(), since: force ? 0 : cfg.lastSync, device: cfg.device }).then(function (res) {
      busy = false;
      if (res.status === 409) {
        showConflict(res.j); draw(); return;
      }
      if (!res.ok) { msg('Could not save to the cloud. Check the Worker URL and key.', 'bad'); draw(); return; }
      cfg.lastSync = res.j.updatedAt; persist();
      msg('Saved to the cloud. Other devices with this code will see it when they sync.', 'ok');
      draw();
    }, function () { busy = false; msg('Network error — could not reach the sync server.', 'bad'); draw(); });
  }

  var conflict = null;
  function showConflict(j) { conflict = j; }
  function resolveConflict(useCloud) {
    if (useCloud) { D.replaceAll(conflict.data); cfg.lastSync = conflict.updatedAt; persist(); msg('Used the cloud’s copy. Your previous local-only changes on this device were replaced.', 'ok'); }
    else { conflict = null; push(true); return; }
    conflict = null; draw();
  }

  function scheduleAutoPush() {
    if (!cfg.auto || !connected()) return;
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(function () { if (pending) { pending = false; push(false); } }, 4000);
  }
  D.onSave(function () { scheduleAutoPush(); });

  var urlInp, keyInp;
  function connectForm() {
    urlInp = h('input', { type: 'text', placeholder: 'https://your-clinic.yourname.workers.dev' }); urlInp.value = cfg.url;
    keyInp = h('input', { type: 'text', placeholder: 'your sync key (API_KEY from the Worker)' }); keyInp.value = cfg.key;
    function fld(label, el) { return h('div', { class: 'field' }, [h('label', { text: label }), el]); }
    return h('div', { class: 'dd-bform' }, [
      h('div', { class: 'dd-grid' }, [fld('Worker URL', urlInp), fld('Sync key', keyInp)]),
      h('div', { class: 'btn-row' }, [
        h('button', { class: 'btn accent', type: 'button', text: 'Connect this device', onclick: function () {
          var url = urlInp.value.trim(), key = keyInp.value.trim();
          if (!/^https:\/\/.+/.test(url)) { msg('Enter the full Worker URL, starting with https://', 'bad'); return; }
          if (key.length < 16) { msg('The sync key should be the same long API key set on your Worker (16+ characters).', 'bad'); return; }
          cfg.url = url; cfg.key = key; persist(); pull(false);
        } })
      ])
    ]);
  }

  function draw() {
    root.textContent = '';
    root.appendChild(h('h2', { id: 'cs-h', text: 'Sync across devices & team members' }));
    if (!connected()) {
      root.appendChild(h('p', { text: 'Right now your patients, appointments and billing are saved only in this browser. To see the same data on a second computer, tablet or another staff member’s phone, connect this device to a small free sync server (your own, in under 5 minutes).' }));
      root.appendChild(h('p', { class: 'muted', style: 'font-size:.9rem' }, [
        'Set one up once with a free ',
        h('a', { href: 'https://workers.cloudflare.com/', target: '_blank', rel: 'noopener', text: 'Cloudflare Worker' }),
        ' (see worker.js and DEPLOY.md in this project). Then enter the same Worker URL and key on every device or staff phone that should share this clinic’s data — no separate logins needed.'
      ]));
      root.appendChild(connectForm());
      root.appendChild(h('p', { id: 'cs-msg', class: 'dd-imsg ' + lastMsg.c, role: 'status', text: lastMsg.t }));
      return;
    }
    root.appendChild(h('p', { text: 'This device is connected. Patients, appointments and billing saved here are pushed to your clinic’s sync server, and other connected devices pull the same data.' }));
    var stat = h('div', { class: 'dd-stats' });
    [['', cfg.url.replace(/^https?:\/\//, ''), 'Sync server'], ['', ago(cfg.lastSync), 'Last synced'], [busy ? 'hot' : 'good', busy ? 'Working…' : 'Ready', 'Status']].forEach(function (s) {
      stat.appendChild(h('div', { class: 'dd-stat ' + s[0] }, [h('b', { text: s[1] }), h('span', { text: s[2] })]));
    });
    root.appendChild(stat);
    if (conflict) {
      root.appendChild(h('div', { class: 'dd-warn', style: 'margin:1rem 0' }, [
        h('p', { text: 'Another device saved newer data ' + ago(conflict.updatedAt) + (conflict.by ? ' (' + conflict.by + ')' : '') + ', after this device’s last sync. Choose which copy to keep:' }),
        h('div', { class: 'btn-row' }, [
          h('button', { class: 'btn accent', type: 'button', text: 'Use the cloud’s copy here', onclick: function () { resolveConflict(true); } }),
          h('button', { class: 'btn ghost', type: 'button', text: 'Keep this device’s copy (overwrite cloud)', onclick: function () { resolveConflict(false); } })
        ])
      ]));
    }
    root.appendChild(h('div', { class: 'btn-row', style: 'margin:1rem 0' }, [
      h('button', { class: 'btn accent', type: 'button', text: 'Sync now', disabled: busy, onclick: function () { pull(false); } }),
      h('button', { class: 'btn ghost', type: 'button', text: 'Push this device’s data', disabled: busy, onclick: function () { push(false); } }),
      h('label', { class: 'dd-row', style: 'gap:.4rem' }, [
        h('input', { type: 'checkbox', checked: cfg.auto, onchange: function (e) { cfg.auto = e.target.checked; persist(); } }),
        'Auto-sync when I make changes'
      ]),
      h('button', { class: 'btn ghost dd-danger', type: 'button', text: 'Disconnect this device', onclick: function () {
        if (window.confirm('Stop syncing this device? Your data stays on this device; the cloud copy is untouched.')) { cfg.url = ''; cfg.key = ''; persist(); draw(); }
      } })
    ]));
    root.appendChild(h('p', { id: 'cs-msg', class: 'dd-imsg ' + lastMsg.c, role: 'status', text: lastMsg.t }));
  }

  draw();
  if (connected()) {
    pull(true);
    setInterval(function () { if (connected() && !busy && !conflict) pull(true); }, 60000);
  }
})();
