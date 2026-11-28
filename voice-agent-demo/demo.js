(function () {
  'use strict';

  /* ================= personalisation (?c=Clinic&cd=देवनागरी&d=Dr.+Patil&city=Pune&l=mr) ================= */
  var qs = new URLSearchParams(location.search);
  function clean(v, n) { return String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n); }
  var CLIENT = { c: clean(qs.get('c'), 60), cd: clean(qs.get('cd'), 60), d: clean(qs.get('d'), 40), city: clean(qs.get('city'), 40), l: clean(qs.get('l'), 2) };
  CLIENT.on = !!CLIENT.c;
  window.SaiClient = CLIENT;
  var DEFAULT_NAME = { en: 'Smile Dental Care', hi: 'स्माइल डेंटल केयर', mr: 'स्माइल डेंटल केअर' };
  function cname(l) { return CLIENT.on ? (l === 'en' ? CLIENT.c : (CLIENT.cd || CLIENT.c)) : DEFAULT_NAME[l]; }
  function T(s) { return String(s).split('{C}').join(cname(lang)); }

  /* ================= AI brain: Sarvam AI first, Google Gemini as fallback (via the Cloudflare Worker in ./worker) =================
     Keys never live in this file. LLM_URL is the Worker address. Leave it empty to use only the prepared replies below. */
  var LLM_URL = '';   // e.g. 'https://aditi-llm.YOUR-SUBDOMAIN.workers.dev/chat'
  var LLM_TIMEOUT = 14000, llmFails = 0, llmSkipUntil = 0, hist = [];
  var VIA = { sarvam: 'Sarvam AI', gemini: 'Google Gemini', rules: 'prepared reply', safety: 'safety rule' };

  /* ================= content ================= */
  var LANGS = {
    en: { tag: 'en-IN', name: 'English' },
    hi: { tag: 'hi-IN', name: 'Hindi' },
    mr: { tag: 'mr-IN', name: 'Marathi' }
  };

  var SCRIPT = {
    en: [
      ['ai', 'Hello, thank you for calling {C}. This is Aditi, the clinic\'s virtual assistant. How can I help you today?'],
      ['caller', 'Hi, I have had a toothache since yesterday. Can I see the doctor this week?'],
      ['ai', 'I\'m sorry to hear that. I can\'t give medical advice, but I can book you with the doctor. May I have your name, please?'],
      ['caller', 'Rahul Patil.'],
      ['ai', 'Thank you, Rahul. We have a slot tomorrow at 11 AM or at 4 PM. Which suits you?'],
      ['caller', 'Eleven is fine.'],
      ['ai', 'Done. I\'ve noted tomorrow at 11 AM for Rahul Patil. You\'ll get a confirmation on WhatsApp shortly. If the pain becomes severe, tell me and I\'ll connect you to our staff right away. Anything else?'],
      ['caller', 'No, thank you.'],
      ['ai', 'Thank you for calling. Take care, Rahul!']
    ],
    hi: [
      ['ai', 'नमस्ते, {C} में आपका स्वागत है। मैं अदिति बोल रही हूँ, क्लिनिक की वर्चुअल असिस्टेंट। मैं आपकी क्या मदद कर सकती हूँ?'],
      ['caller', 'नमस्ते, कल से मेरे दांत में दर्द है। क्या इस हफ्ते डॉक्टर से मिल सकता हूँ?'],
      ['ai', 'यह सुनकर दुख हुआ। मैं मेडिकल सलाह नहीं दे सकती, लेकिन डॉक्टर के साथ अपॉइंटमेंट बुक कर सकती हूँ। कृपया अपना नाम बताइए।'],
      ['caller', 'राहुल पाटिल।'],
      ['ai', 'धन्यवाद राहुल जी। कल सुबह 11 बजे या शाम 4 बजे का समय उपलब्ध है। आपको कौन सा ठीक रहेगा?'],
      ['caller', 'सुबह 11 बजे ठीक है।'],
      ['ai', 'हो गया। राहुल पाटिल के लिए कल सुबह 11 बजे का समय नोट कर लिया है। आपको थोड़ी देर में व्हाट्सऐप पर पुष्टि मिल जाएगी। अगर दर्द बहुत बढ़ जाए तो बताइए, मैं तुरंत हमारे स्टाफ से जोड़ दूँगी। और कुछ?'],
      ['caller', 'नहीं, धन्यवाद।'],
      ['ai', 'कॉल करने के लिए धन्यवाद। अपना ध्यान रखिए राहुल जी!']
    ],
    mr: [
      ['ai', 'नमस्कार, {C} मध्ये आपले स्वागत आहे. मी अदिती बोलत आहे, क्लिनिकची व्हर्च्युअल असिस्टंट. मी तुम्हाला कशी मदत करू?'],
      ['caller', 'नमस्कार, कालपासून माझा दात दुखतोय. या आठवड्यात डॉक्टरांना भेटता येईल का?'],
      ['ai', 'हे ऐकून वाईट वाटलं. मी वैद्यकीय सल्ला देऊ शकत नाही, पण डॉक्टरांची अपॉइंटमेंट बुक करू शकते. कृपया तुमचं नाव सांगा.'],
      ['caller', 'राहुल पाटील.'],
      ['ai', 'धन्यवाद राहुल. उद्या सकाळी ११ वाजता किंवा संध्याकाळी ४ वाजता वेळ उपलब्ध आहे. तुम्हाला कोणती सोयीची आहे?'],
      ['caller', 'सकाळी अकरा वाजताची चालेल.'],
      ['ai', 'झालं. राहुल पाटील यांच्यासाठी उद्या सकाळी ११ वाजताची वेळ नोंदवली आहे. थोड्याच वेळात तुम्हाला व्हॉट्सॲपवर कन्फर्मेशन मिळेल. वेदना खूप वाढल्या तर सांगा, मी लगेच आमच्या स्टाफशी जोडून देईन. आणखी काही?'],
      ['caller', 'नाही, धन्यवाद.'],
      ['ai', 'कॉल केल्याबद्दल धन्यवाद. काळजी घ्या राहुल!']
    ]
  };

  var ANSWERS = {
    en: {
      timing: '{C} is open Monday to Saturday, from 10 AM to 8 PM. Sunday is closed. Would you like me to book a slot?',
      location: 'We are in Kothrud, Pune. I can send the location on WhatsApp after you book.',
      fee: 'The doctor confirms the fee after examining you, so I can\'t quote a price. I can book a consultation if you like.',
      emergency: 'I\'m sorry you\'re in pain. I can\'t give medical advice, so I\'m connecting you to our staff right away. If this is a medical emergency, please call 112.',
      book: 'Happy to help. Please tell me your name and a preferred day, and I\'ll pass it to the front desk. For a full example, press Play demo call.',
      fallback: 'I\'m not sure I understood. Let me take your name and number, and our team will call you back today.'
    },
    hi: {
      timing: '{C} सोमवार से शनिवार, सुबह 10 से रात 8 बजे तक खुला रहता है। रविवार को बंद रहता है। क्या मैं आपके लिए समय बुक कर दूँ?',
      location: 'हम पुणे के कोथरूड में हैं। बुकिंग के बाद मैं व्हाट्सऐप पर लोकेशन भेज दूँगी।',
      fee: 'फीस डॉक्टर जाँच के बाद बताते हैं, इसलिए मैं अभी कीमत नहीं बता सकती। चाहें तो मैं कंसल्टेशन बुक कर दूँ।',
      emergency: 'आपको दर्द है, यह जानकर दुख हुआ। मैं मेडिकल सलाह नहीं दे सकती, इसलिए अभी आपको हमारे स्टाफ से जोड़ रही हूँ। अगर यह मेडिकल इमरजेंसी है, तो कृपया 112 पर कॉल करें।',
      book: 'ज़रूर। कृपया अपना नाम और पसंदीदा दिन बताइए, मैं फ्रंट डेस्क को भेज दूँगी। पूरा उदाहरण सुनने के लिए डेमो कॉल चलाइए।',
      fallback: 'माफ़ कीजिए, मैं समझ नहीं पाई। अपना नाम और नंबर बताइए, हमारी टीम आज ही आपको वापस कॉल करेगी।'
    },
    mr: {
      timing: '{C} सोमवार ते शनिवार, सकाळी १० ते रात्री ८ पर्यंत सुरू असते. रविवारी बंद असते. मी तुमच्यासाठी वेळ बुक करू का?',
      location: 'आम्ही पुण्यात कोथरूड येथे आहोत. बुकिंगनंतर मी व्हॉट्सॲपवर लोकेशन पाठवते.',
      fee: 'फी डॉक्टर तपासणीनंतर सांगतात, त्यामुळे मी आत्ता किंमत सांगू शकत नाही. हवं असल्यास मी कन्सल्टेशन बुक करते.',
      emergency: 'तुम्हाला त्रास होतोय हे ऐकून वाईट वाटलं. मी वैद्यकीय सल्ला देऊ शकत नाही, म्हणून आत्ता तुम्हाला आमच्या स्टाफशी जोडते. ही वैद्यकीय आणीबाणी असेल तर कृपया ११२ वर कॉल करा.',
      book: 'नक्की. कृपया तुमचं नाव आणि सोयीचा दिवस सांगा, मी फ्रंट डेस्कला कळवते. पूर्ण उदाहरणासाठी डेमो कॉल सुरू करा.',
      fallback: 'माफ करा, मला समजलं नाही. तुमचं नाव आणि नंबर सांगा, आमची टीम आज तुम्हाला परत कॉल करेल.'
    }
  };

  var LOC_CITY = {
    en: function (c) { return 'We are in ' + c + '. I can send the exact location on WhatsApp after you book.'; },
    hi: function (c) { return 'हम ' + c + ' में हैं। बुकिंग के बाद मैं व्हाट्सऐप पर सही लोकेशन भेज दूँगी।'; },
    mr: function (c) { return 'आम्ही ' + c + ' येथे आहोत. बुकिंगनंतर मी व्हॉट्सॲपवर अचूक लोकेशन पाठवते.'; }
  };
  var LOC_GENERIC = {
    en: 'I can send our exact location on WhatsApp after you book.',
    hi: 'बुकिंग के बाद मैं व्हाट्सऐप पर हमारी सही लोकेशन भेज दूँगी।',
    mr: 'बुकिंगनंतर मी व्हॉट्सॲपवर आमचं अचूक लोकेशन पाठवते.'
  };
  function answerFor(key) {
    if (key === 'location' && CLIENT.on) return CLIENT.city ? LOC_CITY[lang](CLIENT.city) : LOC_GENERIC[lang];
    return T(ANSWERS[lang][key]);
  }

  var CHIPS = {
    en: [['What are your timings?', 'timing'], ['Where are you located?', 'location'], ['How much is the fee?', 'fee'], ['I have severe pain', 'emergency']],
    hi: [['आपका समय क्या है?', 'timing'], ['आप कहाँ हैं?', 'location'], ['फीस कितनी है?', 'fee'], ['मुझे बहुत दर्द है', 'emergency']],
    mr: [['तुमच्या वेळा काय आहेत?', 'timing'], ['तुम्ही कुठे आहात?', 'location'], ['फी किती आहे?', 'fee'], ['मला खूप त्रास होतोय', 'emergency']]
  };

  var INTENTS = [
    ['emergency', /emergenc|bleed|swell|severe|pain|hurt|ache|दर्द|दुख|वेदना|सूज|खून|रक्त|त्रास/i],
    ['book', /book|appoint|slot|schedule|अपॉइंट|अपॉईंट|बुक/i],
    ['fee', /fee|cost|price|charge|rate|फीस|शुल्क|किंमत|खर्च|कीमत|दाम|फी/i],
    ['location', /where|location|address|map|direction|पता|पत्ता|कहाँ|कहां|कुठे|लोकेशन/i],
    ['timing', /time|timing|open|close|hour|when|वक्त|समय|वेळ|कब|कधी|खुला|सुरू/i]
  ];
  function intentOf(text) {
    for (var i = 0; i < INTENTS.length; i++) if (INTENTS[i][1].test(text)) return INTENTS[i][0];
    return 'fallback';
  }

  /* ================= dom ================= */
  function $(id) { return document.getElementById(id); }
  var card = $('card'), statusEl = $('status'), logEl = $('log'), noteEl = $('note');
  var playBtn = $('play'), stopBtn = $('stop'), soundEl = $('sound'), askForm = $('ask'), qEl = $('q'), chipsEl = $('chips');
  var summaryEl = $('summary'), barsEl = $('bars').children, liveBtn = $('live'), hearEl = $('hear');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var lang = 'en', runId = 0, busy = false, connected = false, timer = null, startedAt = 0;
  var talking = false, listening = false, amp = 0, scripted = false;

  function setState(s) { card.setAttribute('data-state', s); }
  function setStatus(t) { statusEl.textContent = t; }

  /* ================= speech ================= */
  var synth = ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) ? window.speechSynthesis : null;
  var voices = [];
  function loadVoices() { if (synth) { try { voices = synth.getVoices() || []; } catch (e) { voices = []; } } updateNote(); }
  if (synth) {
    loadVoices();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices); else synth.onvoiceschanged = loadVoices;
  }
  function vlang(v) { return String(v.lang || '').toLowerCase().replace('_', '-'); }
  function voicesFor(l) {
    var base = l, list = [];
    voices.forEach(function (v) { var x = vlang(v); if (x === base || x.indexOf(base + '-') === 0) list.push(v); });
    list.sort(function (a, b) { return (vlang(b) === l + '-in') - (vlang(a) === l + '-in'); });
    return list;
  }
  var FEMALE = /female|zira|heera|neerja|swara|veena|lekha|aditi|raveena|kalpana|samantha|karen|google .*(hindi|marathi|india)|shruti|natural/i;
  var MALE = /\bmale\b|ravi|hemant|prabhat|madhur|david|mark|rishi|kabir|aarav/i;
  function pickVoice(l, role, avoid) {
    var list = voicesFor(l); if (!list.length) return null;
    var want = role === 'ai' ? FEMALE : MALE, notWant = role === 'ai' ? MALE : FEMALE, best = null, bs = -1;
    list.forEach(function (v) {
      var s = 0; if (want.test(v.name)) s += 3; if (notWant.test(v.name)) s -= 3;
      if (avoid && v === avoid) s -= 5; if (v.localService) s += 1;
      if (s > bs) { bs = s; best = v; }
    });
    return best;
  }
  function canSpeak() { return !!synth && soundEl.checked && voicesFor(lang).length > 0; }
  function updateNote() {
    var msg = '';
    if (!synth) msg = 'This browser cannot speak aloud, so the demo plays with captions only.';
    else if (soundEl && soundEl.checked && !voicesFor(lang).length && voices.length) msg = 'No ' + LANGS[lang].name + ' voice is installed on this device, so this language plays with captions only. English works on most devices, and Android phones usually have Hindi and Marathi voices.';
    else if (soundEl && soundEl.checked && !voices.length && synth) msg = 'Loading voices. If you hear nothing, check your device volume and silent mode.';
    noteEl.textContent = msg; noteEl.hidden = !msg;
  }

  function say(text, role) {
    return new Promise(function (resolve) {
      var est = Math.max(1500, text.length * 70);
      if (!canSpeak()) { setTimeout(resolve, est); return; }
      var done = false, guard;
      function fin() { if (done) return; done = true; clearTimeout(guard); resolve(); }
      try {
        var u = new SpeechSynthesisUtterance(text);
        var aiV = pickVoice(lang, 'ai', null), v = role === 'ai' ? aiV : pickVoice(lang, 'caller', aiV);
        u.lang = LANGS[lang].tag; if (v) u.voice = v;
        u.rate = 0.97; u.pitch = role === 'ai' ? 1.08 : (v && v === aiV ? 0.7 : 0.9); u.volume = 1;
        u.onend = fin; u.onerror = fin;
        u.onboundary = function () { mouth.gap = 0.05; mouth.phase = 0; };
        guard = setTimeout(fin, est * 2.5 + 4000);
        synth.speak(u);
      } catch (e) { fin(); setTimeout(resolve, est); }
    });
  }
  function cancelSpeech() { if (synth) { try { synth.cancel(); } catch (e) {} } }

  /* ring tone (Web Audio, no files) */
  var ac = null;
  function unlockAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC && !ac) ac = new AC();
      if (ac && ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  function ringTone() {
    return new Promise(function (resolve) {
      if (!ac || !soundEl.checked) { setTimeout(resolve, 1600); return; }
      try {
        var t0 = ac.currentTime + 0.05, g = ac.createGain(); g.gain.value = 0; g.connect(ac.destination);
        [440, 480].forEach(function (f) { var o = ac.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t0); o.stop(t0 + 2.6); });
        [0, 1.3].forEach(function (off) {
          g.gain.setValueAtTime(0, t0 + off); g.gain.linearRampToValueAtTime(0.06, t0 + off + 0.05);
          g.gain.setValueAtTime(0.06, t0 + off + 0.75); g.gain.linearRampToValueAtTime(0, t0 + off + 0.8);
        });
        setTimeout(resolve, 2650);
      } catch (e) { setTimeout(resolve, 1600); }
    });
  }

  /* ================= avatar animation ================= */
  var mouthEl = $('mouth'), clipEl = $('mclipPath'), teethEl = $('teeth'), tongueEl = $('tongue');
  var headEl = $('head'), bodyEl = $('body'), browsEl = $('brows'), eyeL = $('eyeL'), eyeR = $('eyeR');
  var pupils = document.querySelectorAll('.pupil');
  var mouth = { open: 0, wide: 0.5, tOpen: 0, tWide: 0.5, phase: 0, amp: 1, gap: 0, seed: 3 };

  function drawMouth(o, w) {
    var hw = 15 + w * 16, x1 = 200 - hw, x2 = 200 + hw, y = 254;
    var offU = 3 * (1 - o) - 2 * o, offL = 3 * (1 - o) + 30 * o;
    var d = 'M' + x1.toFixed(1) + ' ' + y + ' Q200 ' + (y + 2 * offU).toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y +
            ' Q200 ' + (y + 2 * offL).toFixed(1) + ' ' + x1.toFixed(1) + ' ' + y + 'Z';
    mouthEl.setAttribute('d', d); clipEl.setAttribute('d', d);
    teethEl.setAttribute('y', (y + offU - 2).toFixed(1)); teethEl.setAttribute('opacity', o > 0.2 ? '1' : '0');
    tongueEl.setAttribute('cy', (y + offL * 0.95).toFixed(1)); tongueEl.setAttribute('opacity', o > 0.4 ? '1' : '0');
  }
  drawMouth(0, 0.5);
  window.SaiAvatar = { setMouth: drawMouth };

  var last = 0, blinkAt = 2500, blinkT = -1, lookX = 0, lookY = 0, tLookX = 0, tLookY = 0, lookAt = 1500;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    if (talking) {
      mouth.phase += dt * 5.4;
      if (mouth.phase >= 1) {
        mouth.phase -= 1; mouth.seed = (mouth.seed * 31 + 7) % 97;
        mouth.tWide = [0.9, 0.5, 0, 0.25, 1, 0.15][mouth.seed % 6]; mouth.amp = 0.6 + (mouth.seed % 5) / 11;
      }
      var env = Math.sin(Math.PI * mouth.phase);
      mouth.tOpen = mouth.gap > 0 ? 0.06 : 0.12 + 0.88 * Math.pow(env, 0.8) * mouth.amp;
      mouth.gap = Math.max(0, mouth.gap - dt);
    } else { mouth.tOpen = 0; mouth.tWide = 0.5; }
    mouth.open += (mouth.tOpen - mouth.open) * Math.min(1, dt * 22);
    mouth.wide += (mouth.tWide - mouth.wide) * Math.min(1, dt * 14);
    drawMouth(mouth.open, mouth.wide);
    amp += ((talking ? mouth.open : 0) - amp) * Math.min(1, dt * 12);
    for (var i = 0; i < barsEl.length; i++) {
      var h = 4 + (talking ? (6 + 20 * amp * (0.55 + 0.45 * Math.abs(Math.sin(ts / 110 + i * 1.7)))) : (listening ? 4 + 4 * Math.abs(Math.sin(ts / 400 + i)) : 0));
      barsEl[i].style.height = h.toFixed(1) + 'px';
    }
    if (!reduce) {
      if (ts > blinkAt && blinkT < 0) blinkT = 0;
      var s = 1;
      if (blinkT >= 0) { blinkT += dt / 0.16; s = 1 - Math.sin(Math.PI * Math.min(1, blinkT)) * 0.93; if (blinkT >= 1) { blinkT = -1; blinkAt = ts + 2200 + Math.random() * 3200; } }
      eyeL.setAttribute('transform', 'translate(166 188) scale(1 ' + s.toFixed(2) + ') translate(-166 -188)');
      eyeR.setAttribute('transform', 'translate(234 188) scale(1 ' + s.toFixed(2) + ') translate(-234 -188)');
      if (ts > lookAt) {
        tLookX = listening ? 4 : (Math.random() - 0.5) * 4; tLookY = (Math.random() - 0.5) * 2.5; lookAt = ts + 1200 + Math.random() * 2200;
      }
      lookX += (tLookX - lookX) * Math.min(1, dt * 8); lookY += (tLookY - lookY) * Math.min(1, dt * 8);
      for (var p = 0; p < pupils.length; p++) pupils[p].setAttribute('transform', 'translate(' + lookX.toFixed(2) + ' ' + lookY.toFixed(2) + ')');
      var rot = Math.sin(ts / 1500) * 0.8 + (talking ? Math.sin(ts / 270) * 0.9 : 0) + (listening ? 2.2 + Math.sin(ts / 650) * 1.1 : 0);
      var dy = Math.sin(ts / 1900) * 1.2 + (talking ? Math.sin(ts / 200) * 0.8 : 0);
      headEl.setAttribute('transform', 'translate(0 ' + dy.toFixed(2) + ') rotate(' + rot.toFixed(2) + ' 200 350)');
      bodyEl.setAttribute('transform', 'translate(0 ' + (Math.sin(ts / 1900) * 1.2).toFixed(2) + ')');
      browsEl.setAttribute('transform', 'translate(0 ' + (talking ? -2 - 3 * mouth.open : (listening ? -1.5 : 0)).toFixed(2) + ')');
    }
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);

  /* ================= LLM client ================= */
  function pushHist(user, ai) {
    hist.push({ role: 'user', content: user }, { role: 'assistant', content: ai });
    if (hist.length > 12) hist = hist.slice(-12);
  }
  async function llmReply(text) {
    if (!LLM_URL || Date.now() < llmSkipUntil || typeof fetch !== 'function') return null;
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var to = ctl ? setTimeout(function () { ctl.abort(); }, LLM_TIMEOUT) : null;
    try {
      var st = lv || {};
      var res = await fetch(LLM_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl ? ctl.signal : undefined,
        body: JSON.stringify({
          lang: lang, ctx: { clinic: cname(lang), doctor: CLIENT.on ? CLIENT.d : '', city: CLIENT.on ? CLIENT.city : '' },
          state: { reason: st.reason || '', name: st.name || '', slot: st.slot || '' },
          messages: hist.concat([{ role: 'user', content: text }]).slice(-10)
        })
      });
      var j = await res.json();
      if (!res.ok || !j || !j.ok || !j.reply) throw new Error('llm');
      llmFails = 0; return j;
    } catch (e) {
      if (++llmFails >= 2) { llmFails = 0; llmSkipUntil = Date.now() + 60000; }   // Worker down: use prepared replies for a minute
      return null;
    } finally { if (to) clearTimeout(to); }
  }
  /* copy what the model extracted into the call state, so the summary and the prepared-reply fallback stay in step */
  function applyLLM(j) {
    if (!lv) lv = { step: 'reason', reason: '', name: '', slot: '', safety: false };
    if (j.reason) lv.reason = String(j.reason).slice(0, 90);
    if (j.name) lv.name = String(j.name).slice(0, 40);
    if (j.slot === 'am' || j.slot === 'pm') lv.slot = j.slot;
    if (j.safety) lv.safety = true;
    lv.step = (lv.safety || lv.slot) ? 'done' : (!lv.reason ? 'reason' : (!lv.name ? 'name' : 'slot'));
    return { text: j.reply, done: !!(j.done || j.safety) };
  }

  /* ================= call flow ================= */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function startTimer() {
    startedAt = Date.now(); clearInterval(timer);
    timer = setInterval(function () {
      var s = Math.floor((Date.now() - startedAt) / 1000);
      if (connected && scripted) setStatus('Connected · ' + pad(Math.floor(s / 60)) + ':' + pad(s % 60));
    }, 1000);
  }
  function addMsg(role, text, via) {
    var empty = logEl.querySelector('.dv-empty'); if (empty) empty.remove();
    Array.prototype.forEach.call(logEl.querySelectorAll('.now'), function (n) { n.classList.remove('now'); });
    var li = document.createElement('li'), who = document.createElement('small'), p = document.createElement('span');
    li.className = 'dv-msg ' + role + ' now'; who.textContent = role === 'ai' ? 'Aditi (AI' + (via && LLM_URL ? ' \u00b7 ' + (VIA[via] || via) : '') + ')' : 'Caller'; p.textContent = text;
    if (/[\u0900-\u097F]/.test(text)) li.setAttribute('lang', lang === 'mr' ? 'mr' : 'hi');
    li.appendChild(who); li.appendChild(p); logEl.appendChild(li); logEl.scrollTop = logEl.scrollHeight;
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function setBusy(b) {
    busy = b; playBtn.disabled = b; liveBtn.disabled = b || !SR; stopBtn.disabled = !b && !connected;
    Array.prototype.forEach.call(chipsEl.children, function (c) { c.disabled = b; });
    qEl.disabled = b; askForm.querySelector('button[type=submit]').disabled = b;
  }
  function speakerState(role) {
    talking = role === 'ai'; listening = role === 'caller';
    setState(role === 'ai' ? 'speaking' : (role === 'caller' ? 'listening' : (connected ? 'connected' : 'idle')));
  }
  function idleConnected() {
    talking = false; listening = false; setState('connected');
    setStatus('Connected · ask Aditi a question or end the call');
  }

  async function playCall() {
    var my = ++runId; unlockAudio(); cancelSpeech(); summaryEl.hidden = true; hist = [];
    logEl.textContent = ''; var e = document.createElement('li'); e.className = 'dv-empty'; e.textContent = 'Calling…'; logEl.appendChild(e);
    connected = false; scripted = true; startedAt = 0; clearInterval(timer); setBusy(true); stopBtn.disabled = false;
    setState('ringing'); setStatus('Ringing…'); talking = false; listening = false;
    await ringTone(); if (my !== runId) return;
    connected = true; startTimer(); setStatus('Connected · 00:00');
    await wait(canSpeak() ? 250 : 100); if (my !== runId) return;
    var lines = SCRIPT[lang];
    for (var i = 0; i < lines.length; i++) {
      if (my !== runId) return;
      var txt = T(lines[i][1]);
      speakerState(lines[i][0]); addMsg(lines[i][0], txt);
      await say(txt, lines[i][0]); if (my !== runId) return;
      speakerState(null); await wait(lines[i][0] === 'ai' ? 350 : 250);
    }
    if (my !== runId) return;
    finishCall(true);
  }

  function finishCall(showSummary) {
    var wasLive = live && lv && (lv.reason || lv.name || lv.safety);
    live = false; stopRec(); hearEl.textContent = '';
    runId++; cancelSpeech(); clearInterval(timer);
    var s = Math.floor((Date.now() - startedAt) / 1000);
    connected = false; talking = false; listening = false; setState('ended');
    setStatus('Call ended' + (startedAt ? ' · ' + pad(Math.floor(s / 60)) + ':' + pad(s % 60) : ''));
    setBusy(false); stopBtn.disabled = true; playBtn.innerHTML = '&#9654; Play again';
    if (showSummary || wasLive) { fillSummary(!!wasLive); summaryEl.hidden = false; }
  }

  async function ask(text, forced) {
    text = String(text || '').trim().slice(0, 140); if (!text || busy) return;
    var my = ++runId; unlockAudio(); cancelSpeech(); summaryEl.hidden = true;
    setBusy(true);
    if (!connected) { connected = true; scripted = false; startTimer(); logEl.textContent = ''; hist = []; lv = { step: 'reason', reason: '', name: '', slot: '', safety: false }; }
    stopBtn.disabled = false;
    speakerState('caller'); addMsg('caller', text); setStatus(LLM_URL ? 'Aditi is thinking\u2026' : 'Aditi is listening\u2026');
    var key = forced || intentOf(text), urgent = key === 'emergency', reply = '', via = 'rules';
    if (!urgent) {   // pain / urgent wording always gets the fixed, safe handover reply, never a model's improvisation
      var j = await llmReply(text); if (my !== runId) return;
      if (j) { reply = applyLLM(j).text; via = j.provider; }
    }
    if (!reply) {
      await wait(canSpeak() ? 500 : 350); if (my !== runId) return;
      reply = answerFor(key); via = urgent ? 'safety' : 'rules';
    }
    pushHist(text, reply);
    speakerState('ai'); addMsg('ai', reply, via); setStatus('Aditi is speaking\u2026');
    await say(reply, 'ai'); if (my !== runId) return;
    setBusy(false); stopBtn.disabled = false; idleConnected(); qEl.value = '';
  }


  /* ================= live mode (browser speech recognition) ================= */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var rec = null, live = false, lv = null, miss = 0;
  var SUM_DEFAULT = { caller: 'Rahul Patil', reason: 'Toothache since yesterday', booked: 'Tomorrow, 11:00 AM', safety: 'No medical advice given. Staff handover offered.' };
  var EMERG_LIVE = /emergenc|bleed|swell|severe|unbearable|can.?t breathe|तीव्र|बहुत दर्द|असह्य|खूप त्रास|असह्य|खून|सूज|रक्त|वेदना खूप/i;

  var LIVE = {
    en: {
      orBook: 'Would you like to book an appointment?',
      askName: 'Thank you. I can\'t give medical advice, but I can book you with the doctor. May I have your name, please?',
      askSlot: function (n) { return 'Thank you, ' + n + '. We have a slot tomorrow at 11 AM or at 4 PM. Which suits you?'; },
      repeatSlot: 'Sorry, I didn\'t catch that. Would 11 AM or 4 PM tomorrow suit you?',
      confirm: function (n, s) { return 'Done, ' + n + '. I\'ve noted tomorrow at ' + (s === 'am' ? '11 AM' : '4 PM') + '. You\'ll get a confirmation on WhatsApp shortly. Thank you for calling {C}!'; },
      slotLabel: { am: 'Tomorrow, 11:00 AM', pm: 'Tomorrow, 4:00 PM' }
    },
    hi: {
      orBook: 'क्या मैं आपके लिए अपॉइंटमेंट बुक कर दूँ?',
      askName: 'ठीक है। मैं मेडिकल सलाह नहीं दे सकती, लेकिन डॉक्टर के साथ अपॉइंटमेंट बुक कर सकती हूँ। कृपया अपना नाम बताइए।',
      askSlot: function (n) { return 'धन्यवाद ' + n + ' जी। कल सुबह 11 बजे या शाम 4 बजे का समय उपलब्ध है। आपको कौन सा ठीक रहेगा?'; },
      repeatSlot: 'माफ़ कीजिए, मैं समझ नहीं पाई। कल सुबह 11 बजे या शाम 4 बजे, कौन सा ठीक रहेगा?',
      confirm: function (n, s) { return 'हो गया ' + n + ' जी। कल ' + (s === 'am' ? 'सुबह 11' : 'शाम 4') + ' बजे का समय नोट कर लिया है। थोड़ी देर में आपको व्हाट्सऐप पर पुष्टि मिल जाएगी। {C} को कॉल करने के लिए धन्यवाद!'; },
      slotLabel: { am: 'कल सुबह 11:00 बजे', pm: 'कल शाम 4:00 बजे' }
    },
    mr: {
      orBook: 'मी तुमच्यासाठी अपॉइंटमेंट बुक करू का?',
      askName: 'ठीक आहे. मी वैद्यकीय सल्ला देऊ शकत नाही, पण डॉक्टरांची अपॉइंटमेंट बुक करू शकते. कृपया तुमचं नाव सांगा.',
      askSlot: function (n) { return 'धन्यवाद ' + n + '. उद्या सकाळी ११ वाजता किंवा संध्याकाळी ४ वाजता वेळ उपलब्ध आहे. तुम्हाला कोणती सोयीची आहे?'; },
      repeatSlot: 'माफ करा, मला समजलं नाही. उद्या सकाळी ११ की संध्याकाळी ४, कोणती चालेल?',
      confirm: function (n, s) { return 'झालं ' + n + '. उद्या ' + (s === 'am' ? 'सकाळी ११' : 'संध्याकाळी ४') + ' वाजताची वेळ नोंदवली आहे. थोड्याच वेळात व्हॉट्सॲपवर कन्फर्मेशन मिळेल. {C} ला कॉल केल्याबद्दल धन्यवाद!'; },
      slotLabel: { am: 'उद्या सकाळी ११:००', pm: 'उद्या संध्याकाळी ४:००' }
    }
  };

  function slotOf(t) {
    if (/(^|[^\d])(11|११)([^\d]|$)|eleven|morning|सुबह|सकाळ|अकरा|ग्यारह/i.test(t)) return 'am';
    if (/(^|[^\d])(4|४)([^\d]|$)|\bfour\b|evening|afternoon|शाम|संध्याकाळ|दुपार|चार/i.test(t)) return 'pm';
    return '';
  }
  function nameOf(t) {
    var n = t.replace(/\b(my name is|my name's|this is|i am|i'm|name is)\b/ig, ' ')
             .replace(/(मेरा नाम|मेरा नाम है|मैं|माझं नाव|माझे नाव|मी|आहे|है|हूँ|हूं)/g, ' ')
             .replace(/[.,!?।]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    return n || (lang === 'en' ? 'there' : 'जी');
  }

  function liveReply(text) {
    var L = LIVE[lang], k = intentOf(text);
    if (EMERG_LIVE.test(text)) { lv.safety = true; lv.step = 'done'; return { text: answerFor('emergency'), done: true }; }
    if (lv.step === 'reason') {
      if (k === 'location') return { text: answerFor(k) + ' ' + L.orBook, done: false };
      if (k === 'timing' || k === 'fee') return { text: answerFor(k), done: false };
      lv.reason = text.slice(0, 90); lv.step = 'name'; return { text: L.askName, done: false };
    }
    if (lv.step === 'name') { lv.name = nameOf(text); lv.step = 'slot'; return { text: L.askSlot(lv.name), done: false }; }
    var sl = slotOf(text);
    if (!sl) return { text: L.repeatSlot, done: false };
    lv.slot = sl; lv.step = 'done';
    return { text: T(L.confirm(lv.name, sl)), done: true };
  }

  function stopRec() {
    if (rec) { rec.onend = null; rec.onresult = null; rec.onerror = null; try { rec.abort(); } catch (e) {} rec = null; }
  }
  function micProblem(msg) {
    noteEl.textContent = msg; noteEl.hidden = false; finishCall(false);
  }
  function listen(my) {
    if (!live || my !== runId) return;
    stopRec();
    var got = false;
    try {
      rec = new SR(); rec.lang = LANGS[lang].tag; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    } catch (e) { micProblem('Live mode could not start on this browser. Use the play button instead.'); return; }
    speakerState('caller'); setStatus('Listening… speak now');
    rec.onresult = function (e) {
      var t = '', fin = false;
      for (var i = e.resultIndex; i < e.results.length; i++) { t += e.results[i][0].transcript; if (e.results[i].isFinal) fin = true; }
      hearEl.textContent = t;
      if (fin && t.trim()) { got = true; stopRec(); hearEl.textContent = ''; handleLive(t.trim(), my); }
    };
    rec.onerror = function (e) {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') micProblem('Microphone permission was blocked. Allow the microphone for this page, or use the play button.');
      else if (e.error === 'audio-capture') micProblem('No microphone was found on this device.');
      else if (e.error === 'language-not-supported') micProblem('This browser cannot recognise ' + LANGS[lang].name + ' speech. Try English or the play button.');
    };
    rec.onend = function () {
      if (got || !live || my !== runId) return;
      miss++;
      if (miss >= 3) { noteEl.textContent = 'I did not hear anything, so the call ended. Press the live button to try again.'; noteEl.hidden = false; finishCall(false); }
      else setTimeout(function () { listen(my); }, 250);
    };
    try { rec.start(); } catch (e) { setTimeout(function () { listen(my); }, 400); }
  }

  async function handleLive(text, my) {
    miss = 0; speakerState(null); addMsg('caller', text);
    var r = null, via = 'rules';
    if (!EMERG_LIVE.test(text)) {   // strong urgent wording is handled by the fixed safety reply, not by the model
      setStatus(LLM_URL ? 'Aditi is thinking\u2026' : 'Aditi is listening\u2026');
      var j = await llmReply(text); if (my !== runId) return;
      if (j) { r = applyLLM(j); via = j.provider; }
    }
    if (!r) {
      await wait(canSpeak() ? 300 : 200); if (my !== runId) return;
      r = liveReply(text); via = lv.safety ? 'safety' : 'rules';
    }
    pushHist(text, r.text);
    speakerState('ai'); addMsg('ai', r.text, via); setStatus('Aditi is speaking\u2026');
    await say(r.text, 'ai'); if (my !== runId) return;
    speakerState(null);
    if (r.done) { finishCall(true); } else { listen(my); }
  }

  async function startLive() {
    if (!SR) return;
    var my = ++runId; unlockAudio(); cancelSpeech(); stopRec(); summaryEl.hidden = true; noteEl.hidden = true;
    logEl.textContent = ''; live = true; connected = true; scripted = false; miss = 0; hist = [];
    lv = { step: 'reason', reason: '', name: '', slot: '', safety: false };
    setBusy(true); stopBtn.disabled = false; startTimer();
    var g = T(SCRIPT[lang][0][1]); hist.push({ role: 'assistant', content: g });
    speakerState('ai'); addMsg('ai', g, 'rules'); setStatus('Aditi is speaking…');
    await say(g, 'ai'); if (my !== runId) return;
    speakerState(null); listen(my);
  }

  function fillSummary(isLive) {
    function set(id, t) { var e = $(id); if (e) e.textContent = t; }
    var wa = $('sum-wa'), note = $('sum-live');
    if (!isLive || !lv) {
      set('sum-caller', SUM_DEFAULT.caller); set('sum-reason', SUM_DEFAULT.reason); set('sum-booked', SUM_DEFAULT.booked); set('sum-safety', SUM_DEFAULT.safety);
      if (wa) wa.hidden = true; if (note) note.hidden = true; return;
    }
    set('sum-caller', lv.name || 'Not given');
    set('sum-reason', lv.reason || 'Not given');
    set('sum-booked', lv.slot ? LIVE[lang].slotLabel[lv.slot] : 'Not booked, handed to staff');
    set('sum-safety', lv.safety ? 'Urgent wording heard. Staff handover offered, 112 advised.' : 'No medical advice given. Staff handover offered.');
    if (note) note.hidden = false;
    if (wa) {
      var C = window.SaiClient || {};
      var who = C.c ? (C.d ? 'I am ' + C.d + ' from ' + C.c + '. ' : 'I am from ' + C.c + '. ') : '';
      var msg = 'Hello ShrikantAI Innovation, ' + who + 'I tried the live voice agent demo. Call summary: caller ' + (lv.name || 'n/a') + ', reason "' + (lv.reason || 'n/a') + '", booking ' + (lv.slot ? LIVE.en.slotLabel[lv.slot] : 'none') + '. I would like to discuss a voice agent for my clinic.';
      wa.href = 'https://wa.me/917066100748?text=' + encodeURIComponent(msg); wa.hidden = false;
    }
  }

  /* ================= wiring ================= */
  function renderChips() {
    chipsEl.textContent = '';
    CHIPS[lang].forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = c[0];
      b.addEventListener('click', function () { ask(c[0], c[1]); });
      chipsEl.appendChild(b);
    });
    var ph = { en: 'e.g. What are your timings?', hi: 'जैसे: आपका समय क्या है?', mr: 'उदा. तुमच्या वेळा काय आहेत?' };
    qEl.placeholder = ph[lang];
  }
  playBtn.addEventListener('click', function () { if (!busy) playCall(); });
  liveBtn.addEventListener('click', function () { if (!busy) startLive(); });
  if (!SR) { liveBtn.disabled = true; liveBtn.title = 'Live voice needs Chrome or Edge'; var ln = $('ln-base') || $('dv-livenote'); if (ln) ln.textContent = 'Live talk needs a browser with speech recognition, such as Chrome or Edge on Android or desktop. The play button works everywhere.'; }
  stopBtn.addEventListener('click', function () { if (connected || busy) finishCall(false); });
  askForm.addEventListener('submit', function (e) { e.preventDefault(); ask(qEl.value); });
  soundEl.addEventListener('change', function () { if (!soundEl.checked) cancelSpeech(); updateNote(); });
  Array.prototype.forEach.call(document.querySelectorAll('input[name=lang]'), function (r) {
    r.addEventListener('change', function () {
      if (!r.checked) return;
      if (connected || busy) finishCall(false);
      lang = r.value; renderChips(); updateNote();
      logEl.textContent = ''; var e = document.createElement('li'); e.className = 'dv-empty'; e.textContent = 'The conversation will appear here.'; logEl.appendChild(e);
      summaryEl.hidden = true; setState('idle'); setStatus('Ready. Press play.'); playBtn.innerHTML = '&#9654; Play demo call';
    });
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && (connected || busy)) finishCall(false); });
  window.addEventListener('pagehide', cancelSpeech);
  function personalise() {
    if (!CLIENT.on) return;
    function set(id, t) { var e = $(id); if (e) e.textContent = t; }
    document.title = 'Voice AI demo for ' + CLIENT.c + ' | ShrikantAI';
    var rb = document.querySelector('meta[name=robots]'); if (rb) rb.setAttribute('content', 'noindex,nofollow');
    set('dv-tag', CLIENT.d ? 'Made for ' + CLIENT.d + ' \u00b7 turn your sound on' : 'Personal demo \u00b7 turn your sound on');
    set('dv-h1', 'Hear a voice AI agent answer ' + CLIENT.c + '\u2019s calls.');
    set('dv-lead', 'Meet Aditi. Press play and hear how she would take a call for ' + CLIENT.c + ', handle a patient in pain safely, book a slot and leave your team a clear summary. Choose English, Hindi or Marathi.');
    set('dv-clinic', CLIENT.c + ' (personalised demo)');
    var sm = $('dv-sample'); if (sm) sm.hidden = false;
    var ct = $('calc-title'); if (ct) ct.textContent = 'What could missed calls be costing ' + CLIENT.c + '?';
    var who = CLIENT.d && CLIENT.c ? 'I am ' + CLIENT.d + ' from ' + CLIENT.c + '. ' : 'I am from ' + CLIENT.c + '. ';
    var wa = $('cta-wa');
    if (wa) wa.href = 'https://wa.me/917066100748?text=' + encodeURIComponent('Hello ShrikantAI Innovation, ' + who + 'I tried the voice agent demo and I would like one for my clinic.');
    if (LANGS[CLIENT.l]) {
      lang = CLIENT.l;
      Array.prototype.forEach.call(document.querySelectorAll('input[name=lang]'), function (r) { r.checked = (r.value === lang); });
    }
  }
  function aiCopy() {   // page text only claims AI replies when the Worker address is configured
    if (!LLM_URL) return;
    function set(id, t) { var e = $(id); if (e) e.textContent = t; }
    var a = $('ln-ai'); if (a) a.hidden = false;
    set('ab-h', 'Aditi is a demo agent, powered by a real AI model.');
    set('ab-p', 'Aditi and the sample clinic are made up, and the play button follows a fixed script. In live mode and when you type a question, Aditi\u2019s replies are written by an AI language model (Sarvam AI, with Google Gemini as a backup), guided by sample clinic details. If the AI service is unavailable, she falls back to prepared replies, and urgent wording always goes to a fixed safety reply. A real agent built for your clinic is connected to your own timings, fees and records. The voice comes from your own device, so it can sound different on a phone and a laptop.');
  }
  personalise(); aiCopy();
  renderChips(); updateNote();
})();
