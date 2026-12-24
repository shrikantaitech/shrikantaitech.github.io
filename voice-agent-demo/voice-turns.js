// Language and turn handling for the browser-only demo. No transcript storage.
(function (root) {
  'use strict';

  function preferred(locales) {
    return locales.map(l => l.split(/[-_]/)[0].toLowerCase())
      .find(l => ['mr', 'hi', 'en'].includes(l)) || 'en';
  }

  function detect(text, previous) {
    const t = text.toLowerCase();
    if (/मराठी|\bmarathi\b/.test(t)) return 'mr';
    if (/हिंदी|हिन्दी|\bhindi\b/.test(t)) return 'hi';
    if (/इंग्लिश|अंग्रेजी|\benglish\b/.test(t)) return 'en';
    if (/मला|माझ|आहे|उद्या|दुखत|सकाळ|संध्याकाळ|वाज|पाहिजे|कराय|दातां|सांगा|किती|नमस्कार|होय|चालेल|कुठे|बोलतो|बोलतेय|\b(mala|majh[aei]|maz[aei]|ahe|aahe|pahije|udya|udyaa|sakali|vajta|dukh|dukhtoy|karaych[aei]|kiti|kuthe|chalel|namaskar)\b/.test(t)) return 'mr';
    if (/मुझे|मेरा|मेरे|चाहिए|कल |सुबह|शाम|बजे|है|दर्द|कितन|करना|कहाँ|दाँत|नमस्ते|हूँ|\b(mujhe|mujhko|mera|mere|chahiye|chaiye|hai|hain|dard|kal|subah|baje|kahan|namaste)\b/.test(t)) return 'hi';
    // A name, a number, or a single borrowed word should not switch the call.
    if (/\b(i need|i want|i'd like|i would|my name|can i|can you|please book|what is|where is|tomorrow at|how much|i have|i am)\b/.test(t)) return 'en';
    return previous;
  }

  function voice(voices, code) {
    let best = null, score = 0;
    for (const v of voices) {
      const locale = v.lang.replace('_', '-').toLowerCase();
      if (locale.split('-')[0] !== code.slice(0, 2)) continue;
      const rank = 1 + (locale === code.toLowerCase() ? 8 : 0)
        + (/natural|neural|enhanced|premium/i.test(v.name) ? 4 : 0)
        + (v.localService ? 2 : 0) + (v.default ? 1 : 0);
      if (rank > score) { best = v; score = rank; }
    }
    return best;
  }

  // Results are a cumulative list. A new interim hypothesis replaces the old one.
  function listen(Recognition, options) {
    const mic = new Recognition();
    let text = '', closed = false, timer;
    mic.lang = options.locale;
    mic.interimResults = true;
    mic.continuous = true;
    mic.maxAlternatives = 3;
    function close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      mic.onstart = mic.onresult = mic.onerror = mic.onend = null;
      try { mic.abort(); } catch (_) {}
    }
    function finish(error) {
      if (closed) return;
      close();
      options.end(text, error);
    }
    mic.onstart = options.ready;
    mic.onresult = function (event) {
      if (closed) return;
      const chunks = Array.from(event.results);
      const parts = chunks.map(c => c[0].transcript.trim());
      text = parts.join(' ').trim();
      if (options.phone && !options.validPhone(text)) {
        // Only replace a hypothesis when it completes a valid phone number.
        for (let i = 0; i < chunks.length; i++) {
          for (const alt of Array.from(chunks[i]).slice(1)) {
            const candidate = parts.map((p, j) => i === j ? alt.transcript : p).join(' ');
            if (options.validPhone(candidate)) { text = candidate; break; }
          }
          if (options.validPhone(text)) break;
        }
      }
      clearTimeout(timer);
      if (!text) return;
      options.preview(text);
      const unfinished = chunks.some(c => !c.isFinal);
      const delay = options.phone && !options.validPhone(text) ? 2100 : unfinished ? 1350 : 680;
      timer = setTimeout(() => finish(), delay);
    };
    mic.onend = () => finish();
    mic.onerror = e => finish(e.error);
    try { mic.start(); } catch (_) { finish('unavailable'); }
    return close;
  }

  root.AditiTurns = { preferred, detect, voice, listen };
})(globalThis);
