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
  function canBrowserSpeak(l) { return !!synth && soundEl.checked && voicesFor(l || lang).length > 0; }
  function canSpeak() { return soundEl.checked && (ttsOk() || canBrowserSpeak()); }
  function updateNote() {
    var msg = '';
    if (soundEl && soundEl.checked && ttsOk()) msg = '';
    else if (!synth) msg = 'This browser cannot speak aloud, so the demo plays with captions only.';
    else if (soundEl && soundEl.checked && !voicesFor(lang).length && voices.length) msg = 'No ' + LANGS[lang].name + ' voice is installed on this device, so this language plays with captions only. English works on most devices, and Android phones usually have Hindi and Marathi voices.';
    else if (soundEl && soundEl.checked && !voices.length && synth) msg = 'Loading voices. If you hear nothing, check your device volume and silent mode.';
    if (sarvamNote) msg = sarvamNote + (msg ? ' ' + msg : '');
    noteEl.textContent = msg; noteEl.hidden = !msg;
  }

  function browserSay(text, role, lg) {
    var BL = lg || lang;
    return new Promise(function (resolve) {
      var est = Math.max(1500, text.length * 70);
      if (!canBrowserSpeak(BL)) { setTimeout(resolve, est); return; }
      var done = false, guard;
      function fin() { if (done) return; done = true; clearTimeout(guard); resolve(); }
      try {
        var u = new SpeechSynthesisUtterance(text);
        var aiV = pickVoice(BL, 'ai', null), v = role === 'ai' ? aiV : pickVoice(BL, 'caller', aiV);
        u.lang = LANGS[BL].tag; if (v) u.voice = v;
        u.rate = 0.97; u.pitch = role === 'ai' ? 1.08 : (v && v === aiV ? 0.7 : 0.9); u.volume = 1;
        u.onend = fin; u.onerror = fin;
        u.onboundary = function () { mouth.gap = 0.05; mouth.phase = 0; };
        guard = setTimeout(fin, est * 2.5 + 4000);
        synth.speak(u);
      } catch (e) { fin(); setTimeout(resolve, est); }
    });
  }
  function cancelSpeech() { if (synth) { try { synth.cancel(); } catch (e) {} } sarvamStopAudio(); }

  /* ================= Sarvam AI voice (called straight from the browser) ================= */
  // No API keys in the browser. All AI calls go through the Cloudflare Worker (worker/worker.js), which holds the keys,
  // enforces per-client budgets and falls back to Gemini for chat. Empty WORKER_URL = free browser voice only.
  var WORKER_URL = 'https://aditi-llm.shrikantai-dd.workers.dev';   // e.g. 'https://aditi-llm.<subdomain>.workers.dev'  (no trailing slash)
  var CLIENT_ID = clean(qs.get('k'), 30) || 'demo';   // clinic id, must exist in CLIENTS in worker/wrangler.toml
  var SARVAM_DEFAULT_BASE = 'https://api.sarvam.ai';
  var SARVAM_KEY = '';
  var SARVAM_BASE = WORKER_URL ? WORKER_URL + '/sarvam' : SARVAM_DEFAULT_BASE;
  var SARVAM_CHAT_MODEL = 'sarvam-105b-conversations';
  var SARVAM_STT_MODEL = 'saaras:v4';
  // Text-to-speech: bulbul:v4-flash personas first (faster, higher limit); falls back to bulbul:v3 if a persona is rejected.
  var TTS_V4 = { en: ['simran_en_customer', 'dev_en_conversational'], hi: ['ritu_hi_customer', 'rahul_hi_conversational'], mr: ['ishita_mr_conversational', 'nilesh_mr_conversation'] };
  var TTS_V3 = ['priya', 'rahul'];   // [Aditi, caller]
  var LLM_FIRST = 'gemini';   // 'gemini' (usually faster) or 'sarvam'. Gemini is only used if GEMINI_KEY is set.

  var DEBUG = qs.get('debug') === '1';   // add ?debug=1 to the page URL to see timings and the last Sarvam error
  var sarvamNote = '', ttsMode = 'v4', cool = { tts: 0, stt: 0, llm: 0, ws: 0 }, timings = {};
  function hasKey(k) { return !!k && String(k).indexOf('PASTE_') !== 0; }
  function sarvamReady() { return !!SARVAM_BASE && (hasKey(SARVAM_KEY) || SARVAM_BASE !== SARVAM_DEFAULT_BASE); }
  function geminiOn() { return false; }   // Gemini fallback now lives in the Worker
  function sHeaders(extra) { var h = extra || {}; h['X-Client'] = CLIENT_ID; return h; }
  function ttsOk() { return sarvamReady() && Date.now() > cool.tts; }
  function sttOk() { return sarvamReady() && Date.now() > cool.stt && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
  function canLive() { return !!SR || (sarvamReady() && !!(navigator.mediaDevices && (window.MediaRecorder || window.WebSocket))); }
  function coolDown(k, e) { var st = e && e.status; cool[k] = Date.now() + ((st === 401 || st === 402 || st === 403) ? 3600000 : 30000); }
  function whyFailed(e) {
    var st = e && e.status;
    if (st === 503 && /not configured/i.test(String(e.detail || ''))) return 'The Worker has no SARVAM_API_KEY secret (HTTP 503)';
    if (st === 429 || st === 503) return 'Sarvam is rate-limited or busy (HTTP ' + st + ')';
    if (st === 402) return 'Sarvam credits are used up (HTTP 402)';
    if (st === 403 && /origin not allowed/i.test(String(e.detail || ''))) return 'The Worker does not allow this site or clinic id "' + CLIENT_ID + '". Check CLIENTS in wrangler.toml (HTTP 403)';
    if (st === 401 || st === 403) return 'Sarvam rejected the key (HTTP ' + st + ')';
    if (e && e.label === 'gemini') return 'Gemini returned an error (HTTP ' + st + ')';
    if (st === 400 || st === 422) {
      var what = { tts: 'voice (text-to-speech)', stt: 'speech recognition', llm: 'chat' }[e.label] || 'request';
      return 'Sarvam rejected the ' + what + ' request (HTTP ' + st + (e.detail ? ': ' + String(e.detail).slice(0, 160) : '') + ')';
    }
    if (st) return 'Sarvam returned an error (HTTP ' + st + ')';
    if (e && e.kind === 'timeout') return 'Sarvam took too long to answer';
    return 'Sarvam could not be reached (network problem, or the browser blocked the request: CORS)';
  }
  function setSarvamNote(t) { sarvamNote = t; updateNote(); }
  function dbg(label, ms) {
    timings[label] = ms;
    if (window.console && console.info) console.info('[sarvam] ' + label + ' ' + ms + 'ms');
    if (DEBUG && label !== 'error') {
      var t = ['stt', 'llm', 'tts'].filter(function (k) { return timings[k] != null; }).map(function (k) { return k.toUpperCase() + ' ' + timings[k] + ' ms'; }).join(' · ');
      var x = $('dbg'); if (!x) { x = document.createElement('p'); x.id = 'dbg'; x.className = 'dv-hear'; noteEl.parentNode.insertBefore(x, noteEl.nextSibling); }
      x.textContent = 'Timings: ' + t;
    }
  }
  // fetch to Sarvam with one quick retry on 429/503 and on network errors; throws errors carrying .status or .kind
  async function sfetch(path, init, label, timeoutMs) {
    var t0 = Date.now();
    for (var attempt = 0; ; attempt++) {
      try {
        var res = await fetch(SARVAM_BASE + path, Object.assign({ method: 'POST', signal: AbortSignal.timeout(timeoutMs) }, init));
        if (res.ok) { dbg(label, Date.now() - t0); return res; }
        var body = ''; try { body = (await res.text()).slice(0, 300); } catch (x) {}
        var err = new Error(label + ' HTTP ' + res.status + ' ' + body); err.status = res.status; err.label = label; err.detail = body;
        try { var ej = JSON.parse(body); err.detail = (ej.error && ej.error.message) || ej.message || body; } catch (x) {}
        throw err;
      } catch (e) {
        if (!e.status) e.kind = (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'timeout' : 'network';
        var retryable = e.status === 429 || e.status === 503 || e.kind === 'network';
        if (attempt === 0 && retryable) { await wait(e.status ? 800 : 400); continue; }
        throw e;
      }
    }
  }

  var player = null, ttsToken = 0, ttsCache = {}, mouthTimer = null, playResolve = null;
  var SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
  function primePlayer() {
    try {
      if (!player) { player = new Audio(); player.src = SILENT_WAV; var p = player.play(); if (p && p.catch) p.catch(function () {}); }
    } catch (e) {}
  }
  function sarvamStopAudio() {
    ttsToken++;
    if (mouthTimer) { clearInterval(mouthTimer); mouthTimer = null; }
    if (player) { try { player.onended = null; player.onerror = null; player.pause(); } catch (e) {} }
    if (playResolve) { var r = playResolve; playResolve = null; r(); }
  }
  // ttsMode: 'v4' = bulbul:v4-flash persona + mp3, 'v3' = bulbul:v3 + mp3, 'min' = bulbul:v3 with only the required fields (WAV).
  // On HTTP 400/422 the mode steps down automatically and stays there.
  function ttsBody(text, role, mode, L) {
    L = L || lang;
    var i = role === 'ai' ? 0 : 1, o = { text: text.slice(0, 2400), language_code: LANGS[L].tag };
    if (mode === 'v4') { o.model = 'bulbul:v4-flash'; o.speaker = TTS_V4[L][i]; }
    else { o.model = 'bulbul:v3'; o.speaker = TTS_V3[i]; }
    if (mode !== 'min') { o.pace = 1.0; o.output_audio_codec = 'mp3'; o.speech_sample_rate = 24000; }
    return JSON.stringify(o);
  }
  async function ttsFetch(text, role, L) {
    var key = L + '|' + role + '|' + text, b64 = ttsCache[key];
    if (b64) return b64;
    var hdr = sHeaders({ 'Content-Type': 'application/json' }), res;
    for (;;) {
      try { res = await sfetch('/text-to-speech', { headers: hdr, body: ttsBody(text, role, ttsMode, L) }, 'tts', 15000); break; }
      catch (e) {
        if ((e.status === 400 || e.status === 422) && ttsMode !== 'min') { console.warn('TTS ' + ttsMode + ' rejected (' + e.detail + '), trying a simpler request'); ttsMode = ttsMode === 'v4' ? 'v3' : 'min'; continue; }
        throw e;
      }
    }
    var data = await res.json();
    b64 = data.audios && data.audios[0];
    if (!b64) throw new Error('TTS returned no audio');
    ttsCache[key] = b64;
    return b64;
  }
  function playB64(b64) {
    var mime = b64.slice(0, 5) === 'UklGR' ? 'audio/wav' : 'audio/mpeg';
    return new Promise(function (resolve) {
      primePlayer();
      var done = false;
      function fin(ok) {
        if (done) return; done = true;
        if (mouthTimer) { clearInterval(mouthTimer); mouthTimer = null; }
        playResolve = null; player.onended = null; player.onerror = null;
        resolve(ok);
      }
      playResolve = function () { fin(true); };
      player.onended = function () { fin(true); };
      player.onerror = function () { fin(false); };
      player.src = 'data:' + mime + ';base64,' + b64;
      var pp = player.play();
      mouthTimer = setInterval(function () { mouth.gap = 0.05; mouth.phase = 0; }, 240);
      if (pp && pp.catch) pp.catch(function (e) { console.warn('Audio play blocked:', e); fin(false); });
    });
  }
  // up to 3 sentences, each fetched in parallel; the first one starts playing while the others are still being generated
  function splitSpeech(t) {
    var p = String(t).match(/[^.!?\u0964?]+[.!?\u0964?]*["')\]]*\s*|\S+$/g) || [t], out = [];
    p.forEach(function (x) { x = x.trim(); if (!x) return; if (out.length && (out[out.length - 1].length < 25 || x.length < 12)) out[out.length - 1] += ' ' + x; else out.push(x); });
    while (out.length > 3) out[out.length - 2] += ' ' + out.pop();
    return out.length ? out : [t];
  }
  // resolves true when handled (played or cancelled); false when the browser voice should say everything;
  // a string when the first sentences played and the browser voice should only say the rest
  async function sarvamSay(text, role, lg) {
    var L = lg || lang, tk = ttsToken, parts = splitSpeech(text), i = 0;
    var jobs = parts.map(function (p) { return ttsFetch(p, role, L).then(function (v) { return { v: v }; }, function (e) { return { e: e }; }); });
    try {
      for (; i < jobs.length; i++) {
        var r = await jobs[i];
        if (r.e) throw r.e;
        if (sarvamNote) setSarvamNote('');
        if (tk !== ttsToken) return true;   // call ended or restarted while we were fetching
        if (!(await playB64(r.v))) { if (tk !== ttsToken) return true; throw new Error('audio playback failed'); }
      }
      return true;
    } catch (e) {
      if (tk !== ttsToken) return true;
      console.warn('Sarvam TTS failed:', e);
      coolDown('tts', e);
      setSarvamNote(whyFailed(e) + '. ' + ((e && (e.status === 401 || e.status === 402 || e.status === 403)) ? 'The browser voice is used for now.' : 'The browser voice is used for the next 30 seconds.'));
      return i === 0 ? false : parts.slice(i).join(' ');
    }
  }
  function say(text, role, lg) {
    if (soundEl.checked && ttsOk()) {
      return sarvamSay(text, role, lg).then(function (ok) { return ok === true ? undefined : browserSay(typeof ok === 'string' ? ok : text, role, lg); });
    }
    return browserSay(text, role, lg);
  }

  /* ring tone (Web Audio, no files) */
  var ac = null;
  function unlockAudio() {
    primePlayer();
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

  /* ================= call flow ================= */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function startTimer() {
    startedAt = Date.now(); clearInterval(timer);
    timer = setInterval(function () {
      var s = Math.floor((Date.now() - startedAt) / 1000);
      if (connected && scripted) setStatus('Connected · ' + pad(Math.floor(s / 60)) + ':' + pad(s % 60));
    }, 1000);
  }
  function addMsg(role, text) {
    var empty = logEl.querySelector('.dv-empty'); if (empty) empty.remove();
    Array.prototype.forEach.call(logEl.querySelectorAll('.now'), function (n) { n.classList.remove('now'); });
    var li = document.createElement('li'), who = document.createElement('small'), p = document.createElement('span');
    li.className = 'dv-msg ' + role + ' now'; who.textContent = role === 'ai' ? 'Aditi (AI)' : 'Caller'; p.textContent = text;
    if (/[\u0900-\u097F]/.test(text)) li.setAttribute('lang', lang === 'mr' ? 'mr' : 'hi');
    li.appendChild(who); li.appendChild(p); logEl.appendChild(li); logEl.scrollTop = logEl.scrollHeight;
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function setBusy(b) {
    busy = b; playBtn.disabled = b; liveBtn.disabled = b || !canLive(); stopBtn.disabled = !b && !connected;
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
    var my = ++runId; unlockAudio(); cancelSpeech(); summaryEl.hidden = true;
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
    live = false; stopRec(); stopMicAll(); hearEl.textContent = '';
    runId++; cancelSpeech(); clearInterval(timer);
    var s = Math.floor((Date.now() - startedAt) / 1000);
    connected = false; talking = false; listening = false; setState('ended');
    setStatus('Call ended' + (startedAt ? ' · ' + pad(Math.floor(s / 60)) + ':' + pad(s % 60) : ''));
    setBusy(false); stopBtn.disabled = true; playBtn.innerHTML = '&#9654; Play again';
    if (wasLive && lv && !lv.delivery) sendLead();
    if (showSummary || wasLive) { fillSummary(!!wasLive); summaryEl.hidden = false; }
  }

  async function ask(text, forced) {
    text = String(text || '').trim().slice(0, 140); if (!text || busy) return;
    var my = ++runId; unlockAudio(); cancelSpeech(); summaryEl.hidden = true;
    setBusy(true);
    if (!connected) { connected = true; scripted = false; startTimer(); logEl.textContent = ''; }
    stopBtn.disabled = false;
    speakerState('caller'); addMsg('caller', text); setStatus('Aditi is listening…');
    await wait(canSpeak() ? 500 : 350); if (my !== runId) return;
    var reply = '';
    if (!forced && !EMERG_LIVE.test(text) && llmAvailable()) { setStatus('Aditi is thinking…'); reply = await llmAnswer(text); if (my !== runId) return; }
    if (!reply) reply = answerFor(forced || intentOf(text));
    speakerState('ai'); addMsg('ai', reply); setStatus('Aditi is speaking…');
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
      confirm: function (n, s) { return 'ठीक है ' + n + ' जी। कल ' + (s === 'am' ? 'सुबह 11' : 'शाम 4') + ' बजे का समय नोट कर लिया है। थोड़ी देर में आपको व्हाट्सऐप पर पुष्टि मिल जाएगी। {C} को कॉल करने के लिए धन्यवाद!'; },
      slotLabel: { am: 'कल सुबह 11:00 बजे', pm: 'कल शाम 4:00 बजे' }
    },
    mr: {
      orBook: 'मी तुमच्यासाठी अपॉइंटमेंट बुक करू का?',
      askName: 'ठीक आहे. मी वैद्यकीय सल्ला देऊ शकत नाही, पण डॉक्टरांची अपॉइंटमेंट बुक करू शकते. कृपया तुमचं नाव सांगा.',
      askSlot: function (n) { return 'धन्यवाद ' + n + '. उद्या सकाळी ११ वाजता किंवा संध्याकाळी ४ वाजता वेळ उपलब्ध आहे. तुम्हाला कोणती सोयीची आहे?'; },
      repeatSlot: 'माफ करा, मला समजलं नाही. उद्या सकाळी ११ की संध्याकाळी ४, कोणती चालेल?',
      confirm: function (n, s) { return 'ठीक आहे ' + n + '. उद्या ' + (s === 'am' ? 'सकाळी ११' : 'संध्याकाळी ४') + ' वाजताची वेळ नोंदवली आहे. थोड्याच वेळात व्हॉट्सॲपवर कन्फर्मेशन मिळेल. {C} ला कॉल केल्याबद्दल धन्यवाद!'; },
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

  function phoneOf(t) {
    var d = String(t).replace(/[\u0966-\u096F]/g, function (c) { return String(c.charCodeAt(0) - 2406); }).replace(/\D/g, '');
    return d.length >= 10 ? d.slice(-10) : '';
  }
  function liveReply(text) {
    var L = LIVE[lang], k = intentOf(text);
    if (lv.step === 'urgent_contact') {
      lv.name = nameOf(text.replace(/[0-9\u0966-\u096F]/g, ' ')); lv.phone = phoneOf(text); lv.step = 'done';
      return { text: L.urgentDone(lv.name), done: true };
    }
    if (EMERG_LIVE.test(text)) {
      lv.safety = true; lv.outcome = 'emergency'; lv.reason = lv.reason || text.slice(0, 90); lv.step = 'urgent_contact';
      return { text: answerFor('emergency') + L.urgentAsk, done: false };
    }
    if (lv.step === 'reason') {
      if (k === 'location') return { text: answerFor(k) + ' ' + L.orBook, done: false };
      if (k === 'timing' || k === 'fee') return { text: answerFor(k), done: false };
      lv.reason = text.slice(0, 90); lv.step = 'name'; return { text: L.askName, done: false };
    }
    if (lv.step === 'name') { lv.name = nameOf(text); lv.step = 'phone'; return { text: L.askPhone(lv.name), done: false }; }
    if (lv.step === 'phone') {
      var ph = phoneOf(text);
      if (!ph && lv.phoneTries++ < 1) return { text: L.repeatPhone, done: false };
      lv.phone = ph; lv.step = 'slot'; return { text: L.askSlot(lv.name), done: false };
    }
    var sl = slotOf(text);
    if (!sl) {
      if (lv.slotTries++ < 1) return { text: L.repeatSlot, done: false };
      lv.outcome = 'waitlist'; lv.step = 'done'; return { text: T(L.callback(lv.name)), done: true };
    }
    lv.slot = sl; lv.outcome = 'booked'; lv.step = 'done';
    return { text: T(L.confirm(lv.name, sl)), done: true };
  }

  /* ================= opening: introduction + language choice ================= */
  var lastSttCode = '';
  var LANGCONF = {
    en: 'Sure, we will continue in English. How can I help you today?',
    hi: 'ठीक है, हम हिंदी में बात करेंगे। मैं आपकी क्या मदद कर सकती हूँ?',
    mr: 'ठीक आहे, आपण मराठीत बोलूया. मी तुमची काय मदत करू?'
  };
  function gateText() { return 'नमस्ते! Hello! ' + cname('hi') + ' में आपका स्वागत है। मैं आदिति हूँ, एक AI असिस्टेंट। Which language would you like to continue in? English, हिंदी, or मराठी?'; }
  var GATE_RETRY = 'Sorry, I did not catch that. Please say English, हिंदी, or मराठी.';
  function langFromText(t, code) {
    var s2 = String(t || '').toLowerCase();
    if (/marathi|मराठी|मराठीत|maraathi/.test(s2)) return 'mr';
    if (/hindi|हिंदी|हिन्दी|हिंदि/.test(s2)) return 'hi';
    if (/english|इंग्लिश|अंग्रेजी|अंग्रेज़ी|इंग्रजी|inglish/.test(s2)) return 'en';
    var c = String(code || '');   // no language word? use the language the caller actually spoke in
    if (c.indexOf('mr') === 0) return 'mr';
    if (c.indexOf('hi') === 0) return 'hi';
    if (c.indexOf('en') === 0) return 'en';
    return '';
  }
  function syncLangUI(l) {
    lang = l;
    Array.prototype.forEach.call(document.querySelectorAll('input[name=lang]'), function (r) { r.checked = (r.value === l); });   // does not fire the change handler
    renderChips(); updateNote();
  }
  function langGate(text) {
    var pick = langFromText(text, lastSttCode);
    if (!pick && ++lv.langTries < 2) return { text: GATE_RETRY, done: false, lg: 'hi' };
    if (!pick) pick = lang;   // still unclear: keep the language chosen on the page
    syncLangUI(pick); lv.step = 'reason'; hist = [];
    return { text: LANGCONF[pick], done: false };
  }

  /* ---- more spoken lines for the full workflow ---- */
  LIVE.en.askPhone = function (n) { return 'Thank you, ' + n + '. Which mobile number should we send the confirmation to?'; };
  LIVE.en.repeatPhone = 'Sorry, I missed the number. Could you say your 10-digit mobile number again?';
  LIVE.en.confirm = function (n, s) { return 'Done, ' + n + '. I\'ve noted tomorrow at ' + (s === 'am' ? '11 AM' : '4 PM') + ' for you. Our team will confirm it with you on WhatsApp or by phone shortly. Thank you for calling {C}!'; };
  LIVE.en.callback = function (n) { return 'No problem, ' + n + '. I\'ve noted your request, and our team will call you with the nearest slot. Thank you for calling {C}!'; };
  LIVE.en.urgentAsk = ' May I have your name and mobile number so our team can call you right now?';
  LIVE.en.urgentDone = function (n) { return 'Thank you, ' + n + '. I\'m passing this to our doctor and the front desk right now, and they will call you as soon as possible. If it gets worse, please call 112.'; };
  LIVE.hi.askPhone = function (n) { return 'धन्यवाद ' + n + ' जी। कन्फर्मेशन किस मोबाइल नंबर पर भेजें?'; };
  LIVE.hi.repeatPhone = 'माफ़ कीजिए, नंबर समझ नहीं आया। कृपया अपना 10 अंकों का मोबाइल नंबर फिर से बताइए।';
  LIVE.hi.confirm = function (n, s) { return 'हो गया ' + n + ' जी। कल ' + (s === 'am' ? 'सुबह 11' : 'शाम 4') + ' बजे का समय मैंने नोट कर लिया है। हमारी टीम व्हाट्सऐप या फ़ोन पर इसकी पुष्टि करेगी। {C} को कॉल करने के लिए धन्यवाद!'; };
  LIVE.hi.callback = function (n) { return 'कोई बात नहीं ' + n + ' जी। मैंने आपकी रिक्वेस्ट नोट कर ली है, हमारी टीम सबसे पहले उपलब्ध समय के साथ आपको कॉल करेगी। {C} को कॉल करने के लिए धन्यवाद!'; };
  LIVE.hi.urgentAsk = ' कृपया अपना नाम और मोबाइल नंबर बताइए ताकि हमारी टीम आपको अभी कॉल कर सके।';
  LIVE.hi.urgentDone = function (n) { return 'धन्यवाद ' + n + ' जी। मैं यह अभी डॉक्टर और फ्रंट डेस्क तक पहुँचा रही हूँ, वे जल्द से जल्द आपको कॉल करेंगे। अगर तकलीफ़ बढ़े तो 112 पर कॉल करें।'; };
  LIVE.mr.askPhone = function (n) { return 'धन्यवाद ' + n + '. कन्फर्मेशन कोणत्या मोबाईल नंबरवर पाठवू?'; };
  LIVE.mr.repeatPhone = 'माफ करा, नंबर नीट समजला नाही. कृपया तुमचा १० अंकी मोबाईल नंबर पुन्हा सांगा.';
  LIVE.mr.confirm = function (n, s) { return 'झालं ' + n + '. उद्या ' + (s === 'am' ? 'सकाळी ११' : 'संध्याकाळी ४') + ' वाजताची वेळ मी नोंदवून घेतली आहे. आमची टीम व्हॉट्सॲप किंवा फोनवर त्याची खात्री करेल. {C} ला कॉल केल्याबद्दल धन्यवाद!'; };
  LIVE.mr.callback = function (n) { return 'काही हरकत नाही ' + n + '. मी तुमची विनंती नोंदवली आहे, आमची टीम सर्वात लवकर उपलब्ध वेळेसह तुम्हाला कॉल करेल. {C} ला कॉल केल्याबद्दल धन्यवाद!'; };
  LIVE.mr.urgentAsk = ' कृपया तुमचं नाव आणि मोबाईल नंबर सांगा, म्हणजे आमची टीम तुम्हाला लगेच कॉल करू शकेल.';
  LIVE.mr.urgentDone = function (n) { return 'धन्यवाद ' + n + '. मी हे आत्ता डॉक्टर आणि फ्रंट डेस्कपर्यंत पोहोचवत आहे, ते लवकरात लवकर तुम्हाला कॉल करतील. त्रास वाढला तर 112 वर कॉल करा.'; };

  function stopRec() {
    sarvamStopRec();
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
      rec = new SR(); rec.lang = (lv && lv.step === 'lang') ? 'hi-IN' : LANGS[lang].tag; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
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

  /* ================= Sarvam AI: speech-to-text (mic) ================= */
  var micStream = null, micPromise = null, mrec = null, vadTimer = null, vadSrc = null;
  function getMic() {
    if (micStream && micStream.active) return Promise.resolve(micStream);
    if (!micPromise) micPromise = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (st) {
      micPromise = null;
      if (!live) { try { st.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} throw new Error('call ended'); }
      micStream = st; return st;
    }, function (e) { micPromise = null; throw e; });
    return micPromise;
  }
  function pickMime() {
    var c = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < c.length; i++) { try { if (MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) {} }
    return '';
  }
  function sarvamStopRec() {
    if (vadTimer) { clearInterval(vadTimer); vadTimer = null; }
    if (mrec) { var m = mrec; mrec = null; m.ondataavailable = null; m.onstop = null; try { if (m.state !== 'inactive') m.stop(); } catch (e) {} }
    if (vadSrc) { try { vadSrc.disconnect(); } catch (e) {} vadSrc = null; }
  }
  function stopMicAll() {
    sarvamStopRec(); streamClose();
    if (micStream) { try { micStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} micStream = null; }
  }
  var sttWav = false;   // set once the compressed recording is rejected: then every clip is sent as 16 kHz WAV
  function wstr(v, o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
  async function blobToWav16k(blob) {
    var arr = await blob.arrayBuffer(), Ctx = window.AudioContext || window.webkitAudioContext, tmp = new Ctx();
    var buf = await new Promise(function (ok, no) { tmp.decodeAudioData(arr, ok, no); });
    try { tmp.close(); } catch (e) {}
    var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var oc = new OC(1, Math.max(1, Math.ceil(buf.duration * 16000)), 16000), src = oc.createBufferSource();
    src.buffer = buf; src.connect(oc.destination); src.start();
    var d = (await oc.startRendering()).getChannelData(0), n = d.length, v = new DataView(new ArrayBuffer(44 + n * 2));
    wstr(v, 0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); wstr(v, 8, 'WAVE'); wstr(v, 12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    wstr(v, 36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) { var x = Math.max(-1, Math.min(1, d[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7FFF, true); }
    return new Blob([v], { type: 'audio/wav' });
  }
  async function sarvamSTT(blob) {
    if (sttWav) return sttSend(await blobToWav16k(blob));
    try { return await sttSend(new Blob([blob], { type: (blob.type || 'audio/webm').split(';')[0] })); }   // plain content type, no codecs= parameter
    catch (e) {
      if (e.status !== 400) throw e;
      console.warn('STT rejected the recording (' + e.detail + '), retrying as 16 kHz WAV');
      var t = await sttSend(await blobToWav16k(blob));
      sttWav = true; return t;
    }
  }
  async function sttSend(blob) {
    var t = blob.type || '', ext = t.indexOf('wav') >= 0 ? 'wav' : (t.indexOf('mp4') >= 0 ? 'mp4' : (t.indexOf('ogg') >= 0 ? 'ogg' : 'webm'));
    var fd = new FormData();
    fd.append('file', blob, 'speech.' + ext);
    fd.append('model', SARVAM_STT_MODEL);
    fd.append('mode', 'transcribe');
    fd.append('language_code', (lv && lv.step === 'lang') ? 'unknown' : LANGS[lang].tag);   // 'unknown' = auto-detect while asking for the language
    var res = await sfetch('/speech-to-text', { headers: sHeaders(), body: fd }, 'stt', 15000);
    var j = await res.json();
    lastSttCode = String(j.language_code || '');
    return String(j.transcript || '').trim();
  }
  function sarvamMiss(my) {
    if (!live || my !== runId) return;
    miss++;
    if (miss >= 3) { noteEl.textContent = 'I did not hear anything, so the call ended. Press the live button to try again.'; noteEl.hidden = false; finishCall(false); }
    else setTimeout(function () { sarvamListen(my); }, 250);
  }
  async function sarvamListen(my) {
    if (!live || my !== runId) return;
    sarvamStopRec();
    var stream;
    try { stream = await getMic(); }
    catch (e) {
      if (!live || my !== runId) return; micProblem('Microphone permission was blocked. Allow the microphone for this page, or use the play button.'); return; }
    if (!live || my !== runId) return;
    unlockAudio();
    speakerState('caller'); setStatus('Listening… speak now'); hearEl.textContent = '';
    var chunks = [], mime = pickMime(), rc;
    try { rc = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 }); }
    catch (e) { cool.stt = Date.now() + 3600000; if (SR) listen(my); else micProblem('This browser cannot record audio. Use the play button instead.'); return; }
    mrec = rc;
    rc.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    var an = null, buf = null, heard = false, startT = Date.now(), lastVoice = startT, noise = 0;
    try { if (ac) { vadSrc = ac.createMediaStreamSource(stream); an = ac.createAnalyser(); an.fftSize = 1024; vadSrc.connect(an); buf = new Float32Array(an.fftSize); } } catch (e) { an = null; }
    rc.onstop = async function () {
      if (mrec !== rc) return;   // cancelled (call ended or restarted)
      mrec = null;
      if (vadSrc) { try { vadSrc.disconnect(); } catch (e) {} vadSrc = null; }
      var clipBytes = chunks.reduce(function (n, c) { return n + c.size; }, 0);
      if (!heard || clipBytes < 2500) { sarvamMiss(my); return; }   // nothing said, or only a click
      speakerState(null); setStatus('Aditi is thinking…'); hearEl.textContent = '…';
      var text = '';
      try {
        text = await sarvamSTT(new Blob(chunks, { type: rc.mimeType || mime || 'audio/webm' }));
      } catch (e) {
        console.warn('Sarvam STT failed:', e);
        hearEl.textContent = '';
        if (my !== runId || !live) return;
        coolDown('stt', e);
        if (SR) { setSarvamNote(whyFailed(e) + '. Using the browser microphone recognition for now.'); listen(my); }
        else micProblem(whyFailed(e) + '. Please try again in a moment, or use the play button.');
        return;
      }
      if (my !== runId || !live) return;
      hearEl.textContent = '';
      if (!text) { sarvamMiss(my); return; }
      handleLive(text.slice(0, 200), my);
    };
    vadTimer = setInterval(function () {
      if (my !== runId || !live) { sarvamStopRec(); return; }
      var now = Date.now(), level = 0;
      if (an) { an.getFloatTimeDomainData(buf); var s = 0; for (var i = 0; i < buf.length; i++) s += buf[i] * buf[i]; level = Math.sqrt(s / buf.length); }
      var stop = false;
      if (!an) { heard = true; stop = now - startT > 6000; }   // no level meter: record a fixed window
      else if (now - startT < 400) { noise = Math.max(noise, level); }   // measure room noise first
      else {
        if (level > Math.max(0.02, Math.min(noise * 2.5, 0.06))) { heard = true; lastVoice = now; }   // cap: speech that starts at once must not raise the bar
        stop = (heard && now - lastVoice > 750) || now - startT > 15000 || (!heard && now - startT > 7000);
      }
      if (stop) { clearInterval(vadTimer); vadTimer = null; try { if (rc.state !== 'inactive') rc.stop(); } catch (e) {} }
    }, 60);
    try { rc.start(); } catch (e) { sarvamStopRec(); sarvamMiss(my); }
  }
  /* ================= Live streaming STT: browser -> Worker -> Sarvam realtime (saaras:v4) =================
     Audio is sent as 16 kHz PCM while Aditi is listening; Sarvam's server-side VAD ends the turn (~0.7 s of silence)
     and returns partial + final transcripts, so there is no record / upload / wait step. Any failure falls back to the
     recording path above (or the browser's own recognition). Not yet barge-in: the mic is muted while Aditi speaks. */
  var sws = null, sproc = null, ssrc = null, sturn = null, sping = null, sturnTimer = null, swsLang = '';
  function streamOk() { return !!WORKER_URL && !!window.WebSocket && Date.now() > cool.ws && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && !!(window.AudioContext || window.webkitAudioContext) && !!(window.AudioContext && AudioContext.prototype.createScriptProcessor); }
  function streamClose() {
    clearTimeout(sturnTimer); clearInterval(sping); sping = null; sturn = null; swsLang = '';
    if (sproc) { sproc.onaudioprocess = null; try { sproc.disconnect(); } catch (e) {} sproc = null; }
    if (ssrc) { try { ssrc.disconnect(); } catch (e) {} ssrc = null; }
    if (sws) { var w = sws; sws = null; w.onopen = w.onclose = w.onerror = w.onmessage = null; try { w.send(JSON.stringify({ event: 'end' })); } catch (e) {} try { w.close(1000); } catch (e) {} }
  }
  function streamFail(code) {
    var turn = sturn; sws = null; streamClose();
    if (code === 'cap' || code === 1008) cool.ws = Date.now() + 3600000;
    else if (turn && turn.on) cool.ws = Date.now() + 60000;
    if (turn && turn.on && live && turn.my === runId) { turn.on = false; setSarvamNote('Live streaming is unavailable right now. Using standard voice recognition.'); legacyListen(turn.my); }
  }
  function streamEnsure(tag) {
    return new Promise(function (resolve, reject) {
      if (sws && sws.readyState === 1) return resolve();
      streamClose();
      var ws;
      try { ws = new WebSocket(WORKER_URL.replace(/^http/, 'ws') + '/stt-live?k=' + encodeURIComponent(CLIENT_ID) + '&l=' + encodeURIComponent(tag)); } catch (e) { return reject(e); }
      sws = ws; swsLang = tag;
      var to = setTimeout(function () { try { ws.close(); } catch (e) {} reject(new Error('stream connect timeout')); }, 5000);
      ws.onopen = function () { clearTimeout(to); sping = setInterval(function () { try { ws.send('{"event":"ping"}'); } catch (e) {} }, 15000); resolve(); };
      ws.onerror = function () { clearTimeout(to); if (sws === ws) streamFail(); reject(new Error('stream error')); };
      ws.onclose = function (ev) { clearTimeout(to); if (sws === ws) streamFail(ev && ev.code); reject(new Error('stream closed')); };
      ws.onmessage = function (ev) { streamMsg(ev.data); };
    });
  }
  function streamMsg(raw) {
    var m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.event === 'error') { if (m.is_fatal || m.code === 'cap') streamFail(m.code); return; }
    if (!sturn || !sturn.on || sturn.my !== runId || !live) return;
    if (m.event === 'vad.speech_start') { sturn.heard = true; return; }
    if (m.event === 'transcript.partial') { sturn.heard = true; hearEl.textContent = String(m.text || ''); return; }
    if (m.event === 'transcript.final') {
      var t = String(m.text || '').trim(), my = sturn.my;
      hearEl.textContent = '';
      if (!t) return;
      sturn.on = false; clearTimeout(sturnTimer); dbg('stt', Date.now() - sturn.t0);
      speakerState(null); handleLive(t.slice(0, 200), my);
    }
  }
  function streamAudioStart(stream) {
    ssrc = ac.createMediaStreamSource(stream); sproc = ac.createScriptProcessor(4096, 1, 1);
    var ratio = ac.sampleRate / 16000;
    sproc.onaudioprocess = function (e) {
      if (!sturn || !sturn.on || !sws || sws.readyState !== 1) return;   // muted while Aditi speaks
      var inp = e.inputBuffer.getChannelData(0), n = Math.floor(inp.length / ratio), out = new Int16Array(n);
      for (var i = 0; i < n; i++) {
        var a = Math.floor(i * ratio), b = Math.max(a + 1, Math.floor((i + 1) * ratio)), sum = 0;
        for (var j = a; j < b; j++) sum += inp[j];
        var v = Math.max(-1, Math.min(1, sum / (b - a))); out[i] = v < 0 ? v * 32768 : v * 32767;
      }
      var bin = '', u8 = new Uint8Array(out.buffer);
      for (var k = 0; k < u8.length; k++) bin += String.fromCharCode(u8[k]);
      try { sws.send(JSON.stringify({ event: 'audio_input', audio: btoa(bin) })); } catch (x) {}
    };
    ssrc.connect(sproc); sproc.connect(ac.destination);   // output stays silent; the node must be connected to run
  }
  function streamMiss(my) {
    if (!live || my !== runId) return;
    miss++;
    if (miss >= 3) { noteEl.textContent = 'I did not hear anything, so the call ended. Press the live button to try again.'; noteEl.hidden = false; finishCall(false); }
    else setTimeout(function () { streamListen(my); }, 250);
  }
  async function streamListen(my) {
    if (!live || my !== runId) return;
    sarvamStopRec();
    var stream;
    try { stream = await getMic(); }
    catch (e) { if (!live || my !== runId) return; micProblem('Microphone permission was blocked. Allow the microphone for this page, or use the play button.'); return; }
    if (!live || my !== runId) return;
    unlockAudio();
    var tag = (lv && lv.step === 'lang') ? 'auto' : LANGS[lang].tag;
    try {
      if (!ac) throw new Error('no audio context');
      await streamEnsure(tag);
      if (!sproc) streamAudioStart(stream);
    } catch (e) {
      if (!live || my !== runId) return;
      console.warn('Live streaming STT unavailable:', e); cool.ws = Date.now() + 60000;
      legacyListen(my); return;
    }
    if (!live || my !== runId) return;
    if (swsLang !== tag) { try { sws.send(JSON.stringify({ event: 'config.update', language_code: tag })); swsLang = tag; } catch (e) {} }
    speakerState('caller'); setStatus('Listening… speak now'); hearEl.textContent = '';
    sturn = { my: my, on: true, heard: false, t0: Date.now() };
    clearTimeout(sturnTimer);
    sturnTimer = setTimeout(function () { if (sturn && sturn.on && sturn.my === my && !sturn.heard) { sturn.on = false; streamMiss(my); } }, 8000);
  }
  function legacyListen(my) {
    if (sttOk()) sarvamListen(my);
    else if (SR) listen(my);
    else micProblem('Speech recognition is busy. Please try again in a moment, or use the play button.');
  }
  function listenAny(my) {
    if (streamOk()) streamListen(my); else legacyListen(my);
  }

  /* ================= LLM (Sarvam chat, Gemini as optional fallback) ================= */
  var hist = [], llmOff = false;   // llmOff: after one failure the rest of the call is rule-based, so the two flows never mix
  function cleanText(t) { return String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/g, '').trim(); }
  function parseJSON(t) {
    t = cleanText(t);
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b < a) throw new Error('no JSON in LLM reply');
    return JSON.parse(t.slice(a, b + 1));
  }
  function factsFor() { return ['timing', 'fee', 'location'].map(function (k) { return answerFor(k); }).join(' '); }
  var LANG_NAME = { en: 'English', hi: 'Hindi', mr: 'Marathi' };
  function baseRules() {
    return 'You are Aditi, the friendly phone receptionist of ' + cname(lang) + ', a dental clinic' + (CLIENT.on && CLIENT.city ? ' in ' + CLIENT.city : '') + '.\n' +
      'Reply only in ' + LANG_NAME[lang] + ' (Devanagari script for Hindi and Marathi). At most 2 short sentences, natural spoken style, no markdown, no emojis, no lists.\n' +
      'Clinic facts (the only facts you may state, use these details exactly): ' + factsFor() + '\n' +
      'If asked something not covered by these facts, say the clinic staff will confirm it on WhatsApp. Never diagnose, never give medical advice, never invent prices or timings.\n';
  }
  function sysPromptBooking() {
    return baseRules() +
      'The caller chose ' + LANG_NAME[lang] + '. Stay in that language. If the caller clearly switches to English, Hindi or Marathi, switch too and set "lang" to en, hi or mr.\n' +
      'You run the whole front desk. Every caller must leave this call with a clear next step, and the best one is a booked appointment. Never end the call without an outcome.\n' +
      'Work like this, one short question at a time:\n' +
      '1. Find out why they call: new appointment, reschedule, cancel, a question, or pain. For an existing patient use the registered name.\n' +
      '2. Pain, swelling, bleeding, an injury or fever means urgent. Say you are passing it to the doctor and front desk right now (never say it has already been done), take the name and mobile number so the team can call right now, set outcome to "emergency", and mention 112 if they cannot breathe or bleeding will not stop. Never advise medicines.\n' +
      '3. For a question about fee, timings or location, answer from the facts and then offer to book.\n' +
      '4. Ask for the name, then the 10-digit mobile number, and read the number back to confirm.\n' +
      '5. Offer exactly two options: tomorrow 11 AM or tomorrow 4 PM. Never ask an open question like "when do you want to come". If neither suits, take their preferred time, say you will add them to the waitlist and the team will call with the nearest slot, outcome "waitlist".\n' +
      '6. If they hesitate because of fear or cost, reply kindly in one sentence using only the facts, then offer a short consultation visit without pressure. Never promise a painless or guaranteed result and never invent prices.\n' +
      '7. Reschedule: take name and number, offer the two options, outcome "rescheduled". Cancel: confirm the name, offer another day, outcome "cancelled".\n' +
      '8. When the caller picks a slot, repeat the day, time and name and say the team will confirm it on WhatsApp or by phone shortly. Never say the appointment is confirmed, booked or that a message was sent. Then set done to true.\n' +
      'Return ONLY a JSON object: {"reply":"...","lang":"en|hi|mr","reason":"","name":"","phone":"","slot":"","outcome":"","done":false}. ' +
      'slot is "am" for 11 AM or "pm" for 4 PM, otherwise "". outcome is "booked", "rescheduled", "cancelled", "waitlist", "callback" or "emergency", and "" until decided. ' +
      'Fill reason, name and phone as soon as you know them and repeat them in every reply. done is true only when the outcome is decided and your reply is the closing line.';
  }
  function sysPromptQA() {
    return baseRules() + 'Answer the caller\'s question in plain text (no JSON), then invite them to book an appointment.';
  }
  async function sarvamChat(system, turns) {
    var res = await sfetch('/v1/chat/completions', {
      headers: sHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ model: SARVAM_CHAT_MODEL, messages: [{ role: 'system', content: system }].concat(turns), max_tokens: 320, temperature: 0.3 })
    }, 'llm', 12000);
    var d = await res.json(), c = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
    if (!c) throw new Error('Sarvam chat returned no content');
    return c;
  }
  function llmSarvamOk() { return sarvamReady() && Date.now() > cool.llm; }
  function llmAvailable() { return llmSarvamOk() || geminiOn(); }
  async function callLLM(system, turns, json) {
    var order = ['sarvam'], err = null;
    for (var k = 0; k < order.length; k++) {
      if (order[k] === 'gemini' && geminiOn()) {
        try { return await geminiChat(system, turns, json); } catch (e) { err = e; console.warn('Gemini LLM failed:', e); }
      }
      if (order[k] === 'sarvam' && llmSarvamOk()) {
        try { return await sarvamChat(system, turns); } catch (e) { err = e; console.warn('Sarvam LLM failed:', e); coolDown('llm', e); }
      }
    }
    throw err || new Error('No LLM configured');
  }
  async function llmReply(text) {
    if (lv.step === 'urgent_contact') return liveReply(text);   // urgent callers: scripted, safe hand-over
    if (llmOff || !llmAvailable()) return liveReply(text);
    if (EMERG_LIVE.test(text)) return liveReply(text);   // safety rule stays hardcoded
    var turns = hist.concat([{ role: 'user', content: text.slice(0, 300) }]).slice(-8);
    while (turns.length > 1 && turns[0].role !== 'user') turns.shift();
    try {
      var j = parseJSON(await callLLM(sysPromptBooking(), turns, true));
      if (!j.reply || typeof j.reply !== 'string') throw new Error('empty reply');
      var reply = cleanText(j.reply).slice(0, 400);
      hist = turns.concat([{ role: 'assistant', content: reply }]);
      if (j.reason) lv.reason = String(j.reason).slice(0, 90);
      if (j.name) lv.name = String(j.name).slice(0, 40);
      var ph = String(j.phone || '').replace(/\D/g, ''); if (ph.length >= 10) lv.phone = ph.slice(-10);
      if (j.slot === 'am' || j.slot === 'pm') lv.slot = j.slot;
      var oc = ['booked', 'rescheduled', 'cancelled', 'waitlist', 'callback', 'emergency'].indexOf(j.outcome) >= 0 ? j.outcome : '';
      if (!oc && j.done === true) oc = (j.slot === 'am' || j.slot === 'pm' || lv.slot) ? 'booked' : 'callback';
      if (oc) lv.outcome = oc;
      if (lv.outcome === 'emergency') lv.safety = true;
      if (j.lang && LANGS[j.lang] && j.lang !== lang) syncLangUI(j.lang);   // caller switched language mid-call
      lv.step = lv.outcome || lv.slot ? 'done' : (lv.phone ? 'slot' : (lv.name ? 'phone' : (lv.reason ? 'name' : 'reason')));   // keeps the rule-based fallback in sync
      return { text: reply, done: j.done === true && !!lv.outcome };
    } catch (e) {
      console.warn('LLM failed, the rest of this call is rule-based:', e);
      setSarvamNote(whyFailed(e) + '. Aditi answers from prepared replies for the rest of this call.');
      llmOff = true;
      return liveReply(text);
    }
  }
  async function llmAnswer(text) {
    try {
      var t = cleanText(await callLLM(sysPromptQA(), [{ role: 'user', content: text.slice(0, 300) }], false));
      return t.slice(0, 400);
    } catch (e) { return ''; }
  }

  async function handleLive(text, my) {
    miss = 0; speakerState(null); addMsg('caller', text); setStatus('Aditi is thinking…');
    var r = (lv && lv.step === 'lang') ? langGate(text) : await llmReply(text); if (my !== runId) return;
    await wait(ttsOk() ? 0 : (canBrowserSpeak() ? 300 : 200)); if (my !== runId) return;
    speakerState('ai'); addMsg('ai', r.text); setStatus('Aditi is speaking…');
    await say(r.text, 'ai', r.lg); if (my !== runId) return;
    speakerState(null);
    if (r.done) { finishCall(true); } else { listenAny(my); }
  }

  async function startLive() {
    if (!canLive()) return;
    var my = ++runId; unlockAudio(); cancelSpeech(); stopRec(); summaryEl.hidden = true; noteEl.hidden = true;
    logEl.textContent = ''; live = true; connected = true; scripted = false; miss = 0;
    lv = { id: Math.random().toString(36).slice(2, 12), delivery: '', step: 'lang', langTries: 0, reason: '', name: '', phone: '', slot: '', outcome: '', safety: false, phoneTries: 0, slotTries: 0 }; hist = []; llmOff = false; lastSttCode = '';
    setBusy(true); stopBtn.disabled = false; startTimer();
    if (sttOk()) getMic().catch(function () {});   // ask for the microphone while the greeting loads
    var g = gateText();   // introduction + which language?
    speakerState('ai'); addMsg('ai', g); setStatus('Aditi is speaking…');
    await say(g, 'ai', 'hi'); if (my !== runId) return;
    speakerState(null); listenAny(my);
  }

  function deliveryText(next) {
    var d = lv && lv.delivery;
    if (d === 'sent') return 'Sent to the clinic. ' + next;
    if (d === 'sending') return 'Sending to the clinic...';
    if (d === 'demo') return 'Demo mode: nothing was sent to a clinic. ' + next;
    if (d === 'failed') return 'NOT delivered to the clinic. Please call the caller back yourself.';
    return next;
  }
  // Sends the outcome to the clinic via the Worker. The UI only says "sent" when the Worker confirms real delivery.
  async function sendLead() {
    if (!WORKER_URL || !lv || !lv.phone || !lv.outcome) { if (lv) lv.delivery = 'demo'; return; }
    lv.delivery = 'sending';
    try {
      var res = await fetch(WORKER_URL + '/lead', { method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/json', 'X-Client': CLIENT_ID, 'X-Call': lv.id || '' },
        body: JSON.stringify({ name: lv.name, phone: lv.phone, reason: lv.reason, slot: lv.slot, outcome: lv.outcome, safety: lv.safety, lang: lang }) });
      var j = await res.json();
      lv.delivery = j.ok === true ? 'sent' : (j.error === 'delivery not configured' ? 'demo' : 'failed');
    } catch (e) { lv.delivery = 'failed'; }
    if (!summaryEl.hidden) fillSummary(true);
  }
  function outcomeText() {
    var o = lv.outcome || (lv.slot ? 'booked' : '');
    if (o === 'booked' || o === 'rescheduled') return (o === 'booked' ? 'Requested: ' : 'Reschedule requested: ') + (lv.slot ? LIVE[lang].slotLabel[lv.slot] : 'time to be confirmed by staff') + ' (staff will confirm)';
    if (o === 'cancelled') return 'Cancelled, rebooking offered';
    if (o === 'waitlist' || o === 'callback') return 'Callback requested: staff call with the nearest slot';
    if (o === 'emergency') return 'Urgent: callback needed now';
    return 'Not booked, handed to staff';
  }
  function followText() {
    var o = lv.outcome || (lv.slot ? 'booked' : '');
    if (o === 'booked' || o === 'rescheduled') return deliveryText('Staff confirm the slot with the caller');
    if (o === 'waitlist' || o === 'callback') return deliveryText('Staff call back with the nearest slot');
    if (o === 'emergency') return deliveryText('Staff call back as soon as possible');
    if (o === 'cancelled') return 'Staff follow up to rebook';
    return deliveryText('Staff follow up');
  }
  function fillSummary(isLive) {
    function set(id, t) { var e = $(id); if (e) e.textContent = t; }
    var wa = $('sum-wa'), note = $('sum-live');
    if (!isLive || !lv) {
      set('sum-phone', '98XXXXXX10'); set('sum-lang', LANGS[lang].name); set('sum-follow', 'Sample summary: in a real deployment this goes to the clinic');
      set('sum-caller', SUM_DEFAULT.caller); set('sum-reason', SUM_DEFAULT.reason); set('sum-booked', SUM_DEFAULT.booked); set('sum-safety', SUM_DEFAULT.safety);
      if (wa) wa.hidden = true; if (note) note.hidden = true; return;
    }
    set('sum-caller', lv.name || 'Not given');
    set('sum-phone', lv.phone || 'Not given');
    set('sum-lang', LANGS[lang].name);
    set('sum-reason', lv.reason || 'Not given');
    set('sum-booked', outcomeText());
    set('sum-follow', followText());
    set('sum-safety', lv.safety ? 'Urgent wording heard. Callback flagged as urgent, 112 advised.' : 'No medical advice given. Staff handover offered.');
    if (note) note.hidden = false;
    if (wa) {
      var C = window.SaiClient || {};
      var who = C.c ? (C.d ? 'I am ' + C.d + ' from ' + C.c + '. ' : 'I am from ' + C.c + '. ') : '';
      var msg = 'Hello ShrikantAI Innovation, ' + who + 'I tried the live voice agent demo. Call summary: caller ' + (lv.name || 'n/a') + ', reason "' + (lv.reason || 'n/a') + '", outcome: ' + outcomeText() + '. I would like to discuss a voice agent for my clinic.';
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
  if (!canLive()) { liveBtn.disabled = true; liveBtn.title = 'Live voice needs a browser with microphone support'; var ln = $('dv-livenote'); if (ln) ln.textContent = 'Live talk needs a browser with speech recognition, such as Chrome or Edge on Android or desktop. The play button works everywhere.'; }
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
  personalise();
  renderChips(); updateNote();
})();
