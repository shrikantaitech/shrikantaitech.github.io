// Language and turn handling for the browser-only demo. No transcript storage.
(function (root) {
  'use strict';

  function preferred(locales) {
    return locales.map(l => l.split(/[-_]/)[0].toLowerCase())
      .find(l => ['mr', 'hi', 'en'].includes(l)) || 'en';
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
    let text = '', closed = false, unfinished = true, timer;
    mic.lang = options.locale;
    mic.interimResults = true;
    mic.continuous = true;
    mic.maxAlternatives = 1;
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
      options.end(text, error, unfinished);
    }
    mic.onstart = options.ready;
    mic.onresult = function (event) {
      if (closed) return;
      const chunks = Array.from(event.results);
      const parts = chunks.map(c => c[0].transcript.trim());
      text = parts.join(' ').trim();
      clearTimeout(timer);
      unfinished = chunks.some(c => !c.isFinal);
      if (!text) return;
      options.preview(text);
      // Interim text is for display only. Never submit partial words or guessed digits.
      if (!unfinished) timer = setTimeout(() => finish(), options.phone ? 2500 : 1800);
    };
    mic.onend = () => finish();
    mic.onerror = e => finish(e.error);
    try { mic.start(); } catch (_) { finish('unavailable'); }
    return close;
  }

  root.AditiTurns = {preferred,voice,listen};
})(globalThis);
