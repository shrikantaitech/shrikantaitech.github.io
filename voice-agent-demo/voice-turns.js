// Language and turn handling for the browser-only demo. No transcript storage.
(function (root) {
  'use strict';

  function preferred(locales) {
    return locales.map(l => l.split(/[-_]/)[0].toLowerCase())
      .find(l => ['mr', 'hi', 'en'].includes(l)) || 'en';
  }

  function languageRequest(text) {
    // Only change languages by name on a direct request, not when one is mentioned.
    const match = text.toLowerCase().trim().match(/^(?:(?:speak|talk|switch to|in|please|मला|मुझे|जरा|थोडं|can you speak|बात करो)\s+)*(marathi|hindi|english|मराठी|हिंदी|हिन्दी|इंग्लिश|अंग्रेजी|इंग्रजी)(?:त|मध्ये|तून)?(?:\s+(?:please|madhe|madhye|mein|me|bolo|bola|bol|मध्ये|में|बोला|बोल|बात करो|बोलिए|बोल ना|बोलाल का))*[.!?। ]*$/);
    if (!match) return '';
    if (/marathi|मराठी/.test(match[1])) return 'mr';
    return /hindi|हिंदी|हिन्दी/.test(match[1]) ? 'hi' : 'en';
  }

  // Prefer the caller's sentence structure to the language of a borrowed
  // service name, day or time. Weak cues break ties only on the first turn.
  const cues = {
    mr: [
      /^(?:मला|माझ.*|आहे.*|हव[ंाीे]|पाहिजे|मिळेल|करायच.*|करून|करा|सांगा|आम्हाला|माझ्यासाठी|किती|कुठे|कधी|शकतो|शकते|दुखत.*|चालेल|बोलतो.*|बोलते.*|नमस्कार|mala|mla|ma[jz]h?[aei]|aa?he|ahey|pahije|havi|hava|havay|hvi|milel|karaych.*|karun|kara|sanga|kiti|kuthe|kadhi|dukht.*|chalel|namaskar)$/,
      /^(?:उद्या|परवा|सकाळी|दुपारी|संध्याकाळी|वाज.*|दात.*|तपासणी|ला|साठी|udyaa?|parva|saka+li|dupari|sandhyakali|va+jta|wajta|sathi|la)$/
    ],
    hi: [
      /^(?:मुझे|मेरा|मेरी|मेरे|चाहिए|चाहिये|है|हैं|हूँ|हूं|करना|करनी|करवाना|करवानी|बताइए|बता|कितन.*|कहाँ|कहां|सकता|सकती|दीजिए|नमस्ते|mujhe|mujhko|muje|mera|meri|mere|chahiye|chaiye|hai|hain|hoon|karna|karni|karwana|karwani|karvaana|kitn[aei]|kahan|bataiye|namaste)$/,
      /^(?:कल|परसों|सुबह|शाम|दोपहर|बजे|दर्द|दाँत.*|दांत.*|kal|parso|subah|shaam|sham|baje|dard)$/
    ],
    en: [
      /^(?:i need|i want|i'd like|i would|i have|can i|can you|could i|could you|please book|what is|where is|how much|when can|i'm looking)\b/,
      /^(?:tomorrow|today|evening|morning|afternoon|please)$/
    ]
  };
  function detect(text, previous, hint) {
    const request = languageRequest(text);
    if (request) return request;
    const t = text.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{M}']+/gu, ' ').trim();
    const words = new Set(t.split(' '));
    const score = {};
    for (const [lang, [strong, weak]] of Object.entries(cues)) {
      let points = lang === 'en' && strong.test(t) ? 5 : 0;
      for (const word of words) {
        if (lang !== 'en' && strong.test(word)) points += 5;
        else if (weak.test(word)) points++;
      }
      score[lang] = points;
    }
    const best = Math.max(...Object.values(score));
    const fallback = Object.hasOwn(cues, hint) ? hint : previous;
    if (!best) return fallback;
    // A short reply like "tomorrow evening", "kal" or "five वाजता"
    // keeps the established language, even if STT picks a different locale.
    if (!hint && best < 3) return previous;
    const winners = Object.keys(score).filter(lang => score[lang] === best);
    if (winners.includes(previous)) return previous;
    return winners.includes(fallback) ? fallback : winners[0];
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

  // Accept a sequence of complete agreement phrases. Never confirm from just
  // the first word of "yes, but…" or by treating every "नाही" as a rejection.
  const agreements = [
    /^(?:होय|हो|ho|haan|ha|हाँ|हां|जी हाँ|yes|yeah|yep|sure|ok|okay|ओके)$/,
    /^(?:(?:मला |ही वेळ |मला ही वेळ )?(?:चालेल|चालते)|chalel|बरोबर(?: आहे)?|हीच वेळ चालेल|याच वेळेला चालेल|तेच चालेल|चालेल मला|ठीक आहे|ठीक है|ठीक|चलेगा|chalega|that works(?: for me)?|sounds good)$/,
    /^(?:(?:मला )?(?:काहीच? )?(?:हरकत|अडचण|प्रॉब्लेम|problem) नाही(?:ये)?|(?:mala )?(?:kaahi |kahi )?(?:harkat|harakat|problem) nahi|(?:मुझे )?कोई (?:दिक्कत|समस्या|प्रॉब्लम|problem) नहीं(?: है)?|koi (?:dikkat|problem) nahi[n]?|no (?:problem|issues?|worries))$/,
    /^(?:(?:appointment |अपॉइंटमेंट )?(?:confirm|कन्फर्म|कंफर्म|कन्फर्म्ड|confirmed)(?: it| kara| करो| करा| karo| kar do| कर दो| कर द्या| कर दीजिए)?|कर दो|कर द्या|कर दीजिए)$/
  ];
  const declines = [
    /^(?:no(?: thanks)?|nope|nahi|nahin|नहीं|नाही|नको|नकोय|नाही चालणार|(?:नाही )?(?:मला )?(?:ही वेळ )?(?:चालणार नाही|चालणार नाहीये|जमणार नाही|नको)|(?:नहीं )?(?:ये समय )?नहीं चलेगा|(?:that |it )?(?:won't|doesn't) work)$/,
    /^(?:(?:हो पण |yes but |no |नाही |नहीं )?(?:वेळ बदला|दुसरी वेळ|वेळ बदलायची आहे|time बदला|समय बदल दो|change it|change (?:the )?time|change the slot))$/
  ];

  function decision(text) {
    const reply = text.toLowerCase().normalize('NFC')
      .replace(/’/g, "'").replace(/[,।.!?…–—]+/gu, ' ').trim().replace(/\s+/g, ' ');
    if (!reply || reply.length > 160) return '';
    if (declines.some(pattern => pattern.test(reply))) return 'no';
    const words = reply.replace(/ please$/, '').split(' ');
    // Match the longest phrase first, requiring every remaining word to agree.
    for (let start = 0; start < words.length;) {
      let end = words.length;
      while (end > start) {
        const phrase = words.slice(start, end).join(' ');
        if (agreements.some(pattern => pattern.test(phrase))) break;
        end--;
      }
      if (end === start) return '';
      start = end;
    }
    return 'yes';
  }

  function echo(key, prompt) {
    if (!prompt || !key) return false;
    if (key === prompt) return true;
    // A decline can reuse most of the question's words. Do not drop a veto.
    if (decision(key) === 'no') return false;
    const words = key.split(' ');
    if (words.length < 3) return false;
    const previous = new Set(prompt.split(' '));
    return words.filter(w => previous.has(w)).length / words.length >= .8;
  }
  root.AditiTurns = { preferred, detect, languageRequest, voice, listen, echo, decision };
})(globalThis);
