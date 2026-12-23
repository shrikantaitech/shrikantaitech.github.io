(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var f = { c: $('g-clinic'), cd: $('g-clinic-dev'), d: $('g-doctor'), city: $('g-city'), l: $('g-lang'), k: $('g-clinicid'), s: $('g-sender'), p: $('g-phone') };
  var linkEl = $('g-link'), msgEl = $('g-msg'), statusEl = $('g-status'), waEl = $('g-wa'), prevEl = $('g-preview');
  var base = new URL('/voice-agent-demo/', location.href).href;

  function v(el) { return String(el.value || '').replace(/\s+/g, ' ').trim(); }
  function disable(a, off) { a.setAttribute('aria-disabled', off ? 'true' : 'false'); if (off) a.setAttribute('href', '#'); }

  var MSG = {
    en: function (d, s, c, link) {
      return 'Hello ' + (d || 'Doctor') + ', I\u2019m ' + s + ' from ShrikantAI Innovation, Pune. I made a short demo of an AI receptionist answering calls for ' + c +
        '. Tap to hear it (keep your sound on): ' + link + '\nIt also has a small calculator for what missed calls may be costing a clinic. Happy to explain if it is useful.';
    },
    mr: function (d, s, c, link) {
      return '\u0928\u092E\u0938\u094D\u0915\u093E\u0930 ' + (d || '\u0921\u0949\u0915\u094D\u091F\u0930') + ', \u092E\u0940 ' + s + ', ShrikantAI Innovation, \u092A\u0941\u0923\u0947. ' + c +
        ' \u0938\u093E\u0920\u0940 AI \u0930\u093F\u0938\u0947\u092A\u094D\u0936\u0928\u093F\u0938\u094D\u091F \u0915\u0949\u0932\u0932\u093E \u0915\u0938\u0902 \u0909\u0924\u094D\u0924\u0930 \u0926\u0947\u0924\u094B \u092F\u093E\u091A\u093E \u090F\u0915 \u091B\u094B\u091F\u093E \u0921\u0947\u092E\u094B \u092C\u0928\u0935\u0932\u093E \u0906\u0939\u0947. \u0910\u0915\u0923\u094D\u092F\u093E\u0938\u093E\u0920\u0940 (\u0906\u0935\u093E\u091C \u0938\u0941\u0930\u0942 \u0920\u0947\u0935\u093E): ' + link +
        '\n\u092E\u093F\u0938\u094D\u0921 \u0915\u0949\u0932\u092E\u0941\u0933\u0947 \u0915\u094D\u0932\u093F\u0928\u093F\u0915\u091A\u0902 \u0915\u093F\u0924\u0940 \u0928\u0941\u0915\u0938\u093E\u0928 \u0939\u094B\u090A \u0936\u0915\u0924\u0902 \u092F\u093E\u091A\u093E \u0905\u0902\u0926\u093E\u091C \u0915\u093E\u0922\u0923\u093E\u0930\u0902 \u091B\u094B\u091F\u0902 \u0915\u0945\u0932\u094D\u0915\u094D\u092F\u0941\u0932\u0947\u091F\u0930\u0939\u0940 \u0924\u094D\u092F\u093E\u0924 \u0906\u0939\u0947. \u0909\u092A\u092F\u094B\u0917\u0940 \u0935\u093E\u091F\u0932\u094D\u092F\u093E\u0938 \u0938\u092E\u091C\u093E\u0935\u0942\u0928 \u0938\u093E\u0902\u0917\u0947\u0928.';
    },
    hi: function (d, s, c, link) {
      return '\u0928\u092E\u0938\u094D\u0924\u0947 ' + (d || '\u0921\u0949\u0915\u094D\u091F\u0930') + ', \u092E\u0948\u0902 ' + s + ', ShrikantAI Innovation, \u092A\u0941\u0923\u0947 \u0938\u0947\u0964 ' + c +
        ' \u0915\u0947 \u0932\u093F\u090F AI \u0930\u093F\u0938\u0947\u092A\u094D\u0936\u0928\u093F\u0938\u094D\u091F \u0915\u0949\u0932 \u0915\u0948\u0938\u0947 \u0909\u0920\u093E\u0924\u093E \u0939\u0948, \u0907\u0938\u0915\u093E \u091B\u094B\u091F\u093E \u0921\u0947\u092E\u094B \u092C\u0928\u093E\u092F\u093E \u0939\u0948\u0964 \u0938\u0941\u0928\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F (\u0906\u0935\u093E\u091C\u093C \u091A\u093E\u0932\u0942 \u0930\u0916\u0947\u0902): ' + link +
        '\n\u092E\u093F\u0938\u094D\u0921 \u0915\u0949\u0932 \u0938\u0947 \u0915\u094D\u0932\u093F\u0928\u093F\u0915 \u0915\u094B \u0915\u093F\u0924\u0928\u093E \u0928\u0941\u0915\u0938\u093E\u0928 \u0939\u094B \u0938\u0915\u0924\u093E \u0939\u0948, \u0907\u0938\u0915\u093E \u0905\u0902\u0926\u093E\u091C\u093C\u093E \u0932\u0917\u093E\u0928\u0947 \u0935\u093E\u0932\u093E \u091B\u094B\u091F\u093E \u0915\u0948\u0932\u0915\u0941\u0932\u0947\u091F\u0930 \u092D\u0940 \u0939\u0948\u0964 \u0915\u093E\u092E \u0915\u093E \u0932\u0917\u0947 \u0924\u094B \u0935\u093F\u0938\u094D\u0924\u093E\u0930 \u0938\u0947 \u092C\u0924\u093E\u090A\u0901\u0917\u093E\u0964';
    }
  };

  function phone() {
    var n = v(f.p).replace(/\D/g, '');
    if (!n) return { ok: true, n: '' };
    if (n.length === 10) return { ok: true, n: '91' + n };
    if (n.length === 12 && n.indexOf('91') === 0) return { ok: true, n: n };
    return { ok: false, n: '' };
  }

  var edited = false;
  msgEl.addEventListener('input', function () { edited = true; });

  function build(fromMsgField) {
    var c = v(f.c);
    if (!c) {
      linkEl.value = ''; if (!edited) msgEl.value = '';
      disable(waEl, true); disable(prevEl, true);
      statusEl.textContent = 'Enter a clinic name to create the link.';
      return;
    }
    var u = new URLSearchParams();
    u.set('c', c);
    if (v(f.k)) u.set('k', v(f.k));
    if (v(f.cd)) u.set('cd', v(f.cd));
    if (v(f.d)) u.set('d', v(f.d));
    if (v(f.city)) u.set('city', v(f.city));
    if (v(f.l) !== 'en') u.set('l', v(f.l));
    var link = base + '?' + u.toString();
    linkEl.value = link;
    prevEl.href = link; disable(prevEl, false);

    if (!edited || !fromMsgField) {
      if (!edited) msgEl.value = MSG[v(f.l)](v(f.d), v(f.s) || 'Shrikant', c, link);
    }
    var ph = phone();
    if (!ph.ok) { disable(waEl, true); statusEl.textContent = 'The phone number should be a 10-digit mobile number.'; return; }
    waEl.href = 'https://wa.me/' + ph.n + '?text=' + encodeURIComponent(msgEl.value);
    disable(waEl, false);
    statusEl.textContent = ph.n ? 'Ready. WhatsApp will open a chat with this number.' : 'Ready. WhatsApp will let you pick the contact.';
  }

  function refreshWa() { build(true); }
  Object.keys(f).forEach(function (k) {
    f[k].addEventListener('input', function () { if (k === 'l' || k === 'c' || k === 'cd' || k === 'd' || k === 's') edited = false; build(false); });
    f[k].addEventListener('change', function () { edited = false; build(false); });
  });
  msgEl.addEventListener('input', refreshWa);

  function copy(text, label) {
    if (!text) { statusEl.textContent = 'Nothing to copy yet.'; return; }
    function ok() { statusEl.textContent = label + ' copied.'; }
    function fallback() {
      var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy') ? ok() : (statusEl.textContent = 'Copy failed. Select the text and copy it manually.'); } catch (e) { statusEl.textContent = 'Copy failed. Select the text and copy it manually.'; }
      document.body.removeChild(t);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
  }
  $('g-copy-link').addEventListener('click', function () { copy(linkEl.value, 'Link'); });
  $('g-copy-msg').addEventListener('click', function () { copy(msgEl.value, 'Message'); });
  build(false);
})();
