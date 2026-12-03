'use strict';
/**
 * Conversation flow engine for real phone calls.
 *
 * This is a server-side (Node) port of the same business logic that runs the
 * browser "Talk to Aditi live" demo in ../../demo.js (see LIVE, liveReply,
 * sysPromptBooking, langGate, intentOf, slotOf, nameOf, phoneOf there). Kept
 * deliberately close to that file so the phone line and the website demo
 * behave the same way and can be reviewed side by side.
 *
 * This module has no network/audio code in it on purpose — it is pure call
 * logic (language gate -> booking/emergency flow -> LLM JSON protocol with a
 * rule-based fallback), so it can be unit tested without a phone, a carrier,
 * or an LLM key. See ../test/flow.test.js.
 */

const SLOT_LABEL = {
  en: { am: 'Tomorrow, 11:00 AM', pm: 'Tomorrow, 4:00 PM' },
  hi: { am: 'कल सुबह 11:00 बजे', pm: 'कल शाम 4:00 बजे' },
  mr: { am: 'उद्या सकाळी ११:००', pm: 'उद्या संध्याकाळी ४:००' }
};
const LANG_NAME = { en: 'English', hi: 'Hindi', mr: 'Marathi' };
const OUTCOMES = ['booked', 'rescheduled', 'cancelled', 'waitlist', 'callback', 'emergency'];

const ANSWERS = {
  en: {
    timing: '{C} is open Monday to Saturday, from 10 AM to 8 PM. Sunday is closed. Would you like me to book a slot?',
    location: 'We are in {CITY}. I can send the exact location on WhatsApp after you book.',
    fee: 'The doctor confirms the fee after examining you, so I can\'t quote a price. I can book a consultation if you like.',
    emergency: 'I\'m sorry you\'re in pain. I can\'t give medical advice, so I\'m connecting you to our staff right away. If this is a medical emergency, please call 112.',
    book: 'Happy to help. Please tell me your name and a preferred day, and I\'ll pass it to the front desk.',
    fallback: 'I\'m not sure I understood. Let me take your name and number, and our team will call you back today.'
  },
  hi: {
    timing: '{C} सोमवार से शनिवार, सुबह 10 से रात 8 बजे तक खुला रहता है। रविवार को बंद रहता है। क्या मैं आपके लिए समय बुक कर दूँ?',
    location: 'हम {CITY} में हैं। बुकिंग के बाद मैं व्हाट्सऐप पर सही लोकेशन भेज दूँगी।',
    fee: 'फीस डॉक्टर जाँच के बाद बताते हैं, इसलिए मैं अभी कीमत नहीं बता सकती। चाहें तो मैं कंसल्टेशन बुक कर दूँ।',
    emergency: 'आपको दर्द है, यह जानकर दुख हुआ। मैं मेडिकल सलाह नहीं दे सकती, इसलिए अभी आपको हमारे स्टाफ से जोड़ रही हूँ। अगर यह मेडिकल इमरजेंसी है, तो कृपया 112 पर कॉल करें।',
    book: 'ज़रूर। कृपया अपना नाम और पसंदीदा दिन बताइए, मैं फ्रंट डेस्क को भेज दूँगी।',
    fallback: 'माफ़ कीजिए, मैं समझ नहीं पाई। अपना नाम और नंबर बताइए, हमारी टीम आज ही आपको वापस कॉल करेगी।'
  },
  mr: {
    timing: '{C} सोमवार ते शनिवार, सकाळी १० ते रात्री ८ पर्यंत सुरू असते. रविवारी बंद असते. मी तुमच्यासाठी वेळ बुक करू का?',
    location: 'आम्ही {CITY} येथे आहोत. बुकिंगनंतर मी व्हॉट्सॲपवर अचूक लोकेशन पाठवते.',
    fee: 'फी डॉक्टर तपासणीनंतर सांगतात, त्यामुळे मी आत्ता किंमत सांगू शकत नाही. हवं असल्यास मी कन्सल्टेशन बुक करते.',
    emergency: 'तुम्हाला त्रास होतोय हे ऐकून वाईट वाटलं. मी वैद्यकीय सल्ला देऊ शकत नाही, म्हणून आत्ता तुम्हाला आमच्या स्टाफशी जोडते. ही वैद्यकीय आणीबाणी असेल तर कृपया ११२ वर कॉल करा.',
    book: 'नक्की. कृपया तुमचं नाव आणि सोयीचा दिवस सांगा, मी फ्रंट डेस्कला कळवते.',
    fallback: 'माफ करा, मला समजलं नाही. तुमचं नाव आणि नंबर सांगा, आमची टीम आज तुम्हाला परत कॉल करेल.'
  }
};

const INTENTS = [
  ['emergency', /emergenc|bleed|swell|severe|pain|hurt|ache|दर्द|दुख|वेदना|सूज|खून|रक्त|त्रास/i],
  ['book', /book|appoint|slot|schedule|अपॉइंट|अपॉईंट|बुक/i],
  ['fee', /fee|cost|price|charge|rate|फीस|शुल्क|किंमत|खर्च|कीमत|दाम|फी/i],
  ['location', /where|location|address|map|direction|पता|पत्ता|कहाँ|कहां|कुठे|लोकेशन/i],
  ['timing', /time|timing|open|close|hour|when|वक्त|समय|वेळ|कब|कधी|खुला|सुरू/i]
];
function intentOf(text) {
  for (let i = 0; i < INTENTS.length; i++) if (INTENTS[i][1].test(text)) return INTENTS[i][0];
  return 'fallback';
}

const EMERG_LIVE = /emergenc|bleed|swell|severe|unbearable|can.?t breathe|तीव्र|बहुत दर्द|असह्य|खूप त्रास|खून|सूज|रक्त|वेदना खूप/i;

function slotOf(t) {
  if (/(^|[^\d])(11|११)([^\d]|$)|eleven|morning|सुबह|सकाळ|अकरा|ग्यारह/i.test(t)) return 'am';
  if (/(^|[^\d])(4|४)([^\d]|$)|\bfour\b|evening|afternoon|शाम|संध्याकाळ|दुपार|चार/i.test(t)) return 'pm';
  return '';
}
function nameOf(t, lang) {
  const n = String(t)
    .replace(/\b(my name is|my name's|this is|i am|i'm|name is)\b/ig, ' ')
    .replace(/(मेरा नाम|मेरा नाम है|मैं|माझं नाव|माझे नाव|मी|आहे|है|हूँ|हूं)/g, ' ')
    .replace(/[.,!?।]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return n || (lang === 'en' ? 'there' : 'जी');
}
function phoneOf(t) {
  const d = String(t).replace(/[०-९]/g, c => String(c.charCodeAt(0) - 2406)).replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : '';
}
function langFromText(t, code) {
  const s = String(t || '').toLowerCase();
  if (/marathi|मराठी|मराठीत|maraathi/.test(s)) return 'mr';
  if (/hindi|हिंदी|हिन्दी|हिंदि/.test(s)) return 'hi';
  if (/english|इंग्लिश|अंग्रेजी|अंग्रेज़ी|इंग्रजी|inglish/.test(s)) return 'en';
  const c = String(code || '');
  if (c.indexOf('mr') === 0) return 'mr';
  if (c.indexOf('hi') === 0) return 'hi';
  if (c.indexOf('en') === 0) return 'en';
  return '';
}

function cleanText(t) { return String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/g, '').trim(); }
function parseJSON(t) {
  t = cleanText(t);
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('no JSON in LLM reply');
  return JSON.parse(t.slice(a, b + 1));
}

/** Per-clinic facts and name, same shape as demo.js's `CLIENT`. */
function makeClinic(opts) {
  opts = opts || {};
  const names = { en: opts.name || 'Smile Dental Care', hi: opts.nameDevanagari || opts.name || 'स्माइल डेंटल केयर', mr: opts.nameDevanagari || opts.name || 'स्माइल डेंटल केअर' };
  return { name: l => names[l], city: opts.city || '' };
}
function T(s, clinic, lang) { return String(s).split('{C}').join(clinic.name(lang)); }
function answerFor(key, clinic, lang) {
  const raw = ANSWERS[lang][key].split('{CITY}').join(clinic.city || (lang === 'en' ? 'our area' : 'आमच्या भागात'));
  return T(raw, clinic, lang);
}
function factsFor(clinic, lang) { return ['timing', 'fee', 'location'].map(k => answerFor(k, clinic, lang)).join(' '); }

function baseRules(clinic, lang) {
  return 'You are Aditi, the friendly phone receptionist of ' + clinic.name(lang) + ', a dental clinic' + (clinic.city ? ' in ' + clinic.city : '') + '.\n' +
    'Reply only in ' + LANG_NAME[lang] + ' (Devanagari script for Hindi and Marathi). At most 2 short sentences, natural spoken style, no markdown, no emojis, no lists.\n' +
    'Clinic facts (the only facts you may state, use these details exactly): ' + factsFor(clinic, lang) + '\n' +
    'If asked something not covered by these facts, say the clinic staff will confirm it on WhatsApp. Never diagnose, never give medical advice, never invent prices or timings.\n';
}
function sysPromptBooking(clinic, lang) {
  return baseRules(clinic, lang) +
    'The caller chose ' + LANG_NAME[lang] + '. Stay in that language. If the caller clearly switches to English, Hindi or Marathi, switch too and set "lang" to en, hi or mr.\n' +
    'You run the whole front desk over a real phone call. Every caller must leave this call with a clear next step, and the best one is a booked appointment. Never end the call without an outcome.\n' +
    'Work like this, one short question at a time:\n' +
    '1. Find out why they call: new appointment, reschedule, cancel, a question, or pain.\n' +
    '2. Pain, swelling, bleeding, an injury or fever means urgent. Say you are passing it to the doctor and front desk right now (never say it has already been done), take the name and mobile number so the team can call right now, set outcome to "emergency", and mention 112 if they cannot breathe or bleeding will not stop. Never advise medicines.\n' +
    '3. For a question about fee, timings or location, answer from the facts and then offer to book.\n' +
    '4. Ask for the name, then the 10-digit mobile number, and read the number back to confirm.\n' +
    '5. Offer exactly two options: tomorrow 11 AM or tomorrow 4 PM. Never ask an open question like "when do you want to come". If neither suits, take their preferred time, say you will add them to the waitlist and the team will call with the nearest slot, outcome "waitlist".\n' +
    '6. Reschedule: take name and number, offer the two options, outcome "rescheduled". Cancel: confirm the name, offer another day, outcome "cancelled".\n' +
    '7. When the caller picks a slot, repeat the day, time and name and say the team will confirm it on WhatsApp or by phone shortly. Never say the appointment is confirmed, booked or that a message was sent. Then set done to true.\n' +
    'Return ONLY a JSON object: {"reply":"...","lang":"en|hi|mr","reason":"","name":"","phone":"","slot":"","outcome":"","done":false}. ' +
    'slot is "am" for 11 AM or "pm" for 4 PM, otherwise "". outcome is "booked", "rescheduled", "cancelled", "waitlist", "callback" or "emergency", and "" until decided. ' +
    'Fill reason, name and phone as soon as you know them and repeat them in every reply. done is true only when the outcome is decided and your reply is the closing line.';
}
function sysPromptQA(clinic, lang) {
  return baseRules(clinic, lang) + 'Answer the caller\'s question in plain text (no JSON), then invite them to book an appointment.';
}

const LIVE = {
  en: {
    askName: 'Thank you. I can\'t give medical advice, but I can book you with the doctor. May I have your name, please?',
    askPhone: n => `Thank you, ${n}. Which mobile number should we send the confirmation to?`,
    repeatPhone: 'Sorry, I missed the number. Could you say your 10-digit mobile number again?',
    askSlot: n => `Thank you, ${n}. We have a slot tomorrow at 11 AM or at 4 PM. Which suits you?`,
    repeatSlot: 'Sorry, I didn\'t catch that. Would 11 AM or 4 PM tomorrow suit you?',
    orBook: 'Would you like to book an appointment?',
    confirm: (n, s) => `Done, ${n}. I've noted tomorrow at ${s === 'am' ? '11 AM' : '4 PM'} for you. Our team will confirm it with you on WhatsApp or by phone shortly. Thank you for calling {C}!`,
    callback: n => `No problem, ${n}. I've noted your request, and our team will call you with the nearest slot. Thank you for calling {C}!`,
    urgentAsk: ' May I have your name and mobile number so our team can call you right now?',
    urgentDone: n => `Thank you, ${n}. I'm passing this to our doctor and the front desk right now, and they will call you as soon as possible. If it gets worse, please call 112.`
  },
  hi: {
    askName: 'ठीक है। मैं मेडिकल सलाह नहीं दे सकती, लेकिन डॉक्टर के साथ अपॉइंटमेंट बुक कर सकती हूँ। कृपया अपना नाम बताइए।',
    askPhone: n => `धन्यवाद ${n} जी। कन्फर्मेशन किस मोबाइल नंबर पर भेजें?`,
    repeatPhone: 'माफ़ कीजिए, नंबर समझ नहीं आया। कृपया अपना 10 अंकों का मोबाइल नंबर फिर से बताइए।',
    askSlot: n => `धन्यवाद ${n} जी। कल सुबह 11 बजे या शाम 4 बजे का समय उपलब्ध है। आपको कौन सा ठीक रहेगा?`,
    repeatSlot: 'माफ़ कीजिए, मैं समझ नहीं पाई। कल सुबह 11 बजे या शाम 4 बजे, कौन सा ठीक रहेगा?',
    orBook: 'क्या मैं आपके लिए अपॉइंटमेंट बुक कर दूँ?',
    confirm: (n, s) => `ठीक है ${n} जी। कल ${s === 'am' ? 'सुबह 11' : 'शाम 4'} बजे का समय नोट कर लिया है। थोड़ी देर में आपको व्हाट्सऐप पर पुष्टि मिल जाएगी। {C} को कॉल करने के लिए धन्यवाद!`,
    callback: n => `कोई बात नहीं ${n} जी। मैंने आपकी रिक्वेस्ट नोट कर ली है, हमारी टीम सबसे पहले उपलब्ध समय के साथ आपको कॉल करेगी। {C} को कॉल करने के लिए धन्यवाद!`,
    urgentAsk: ' कृपया अपना नाम और मोबाइल नंबर बताइए ताकि हमारी टीम आपको अभी कॉल कर सके।',
    urgentDone: n => `धन्यवाद ${n} जी। मैं यह अभी डॉक्टर और फ्रंट डेस्क तक पहुँचा रही हूँ, वे जल्द से जल्द आपको कॉल करेंगे। अगर तकलीफ़ बढ़े तो 112 पर कॉल करें।`
  },
  mr: {
    askName: 'ठीक आहे. मी वैद्यकीय सल्ला देऊ शकत नाही, पण डॉक्टरांची अपॉइंटमेंट बुक करू शकते. कृपया तुमचं नाव सांगा.',
    askPhone: n => `धन्यवाद ${n}. कन्फर्मेशन कोणत्या मोबाईल नंबरवर पाठवू?`,
    repeatPhone: 'माफ करा, नंबर नीट समजला नाही. कृपया तुमचा १० अंकी मोबाईल नंबर पुन्हा सांगा.',
    askSlot: n => `धन्यवाद ${n}. उद्या सकाळी ११ वाजता किंवा संध्याकाळी ४ वाजता वेळ उपलब्ध आहे. तुम्हाला कोणती सोयीची आहे?`,
    repeatSlot: 'माफ करा, मला समजलं नाही. उद्या सकाळी ११ की संध्याकाळी ४, कोणती चालेल?',
    orBook: 'मी तुमच्यासाठी अपॉइंटमेंट बुक करू का?',
    confirm: (n, s) => `ठीक आहे ${n}. उद्या ${s === 'am' ? 'सकाळी ११' : 'संध्याकाळी ४'} वाजताची वेळ मी नोंदवून घेतली आहे. थोड्याच वेळात व्हॉट्सॲपवर कन्फर्मेशन मिळेल. {C} ला कॉल केल्याबद्दल धन्यवाद!`,
    callback: n => `काही हरकत नाही ${n}. मी तुमची विनंती नोंदवली आहे, आमची टीम सर्वात लवकर उपलब्ध वेळेसह तुम्हाला कॉल करेल. {C} ला कॉल केल्याबद्दल धन्यवाद!`,
    urgentAsk: ' कृपया तुमचं नाव आणि मोबाईल नंबर सांगा, म्हणजे आमची टीम तुम्हाला लगेच कॉल करू शकेल.',
    urgentDone: n => `धन्यवाद ${n}. मी हे आत्ता डॉक्टर आणि फ्रंट डेस्कपर्यंत पोहोचवत आहे, ते लवकरात लवकर तुम्हाला कॉल करतील. त्रास वाढला तर ११२ वर कॉल करा.`
  }
};

const GATE_RETRY = 'Sorry, I did not catch that. Please say English, हिंदी, or मराठी.';
const LANGCONF = {
  en: 'Sure, we will continue in English. How can I help you today?',
  hi: 'ठीक है, हम हिंदी में बात करेंगे। मैं आपकी क्या मदद कर सकती हूँ?',
  mr: 'ठीक आहे, आपण मराठीत बोलूया. मी तुमची काय मदत करू?'
};
function gateText(clinic) {
  return 'नमस्ते! Hello! ' + clinic.name('hi') + ' में आपका स्वागत है। मैं आदिति हूँ, एक AI असिस्टेंट। Which language would you like to continue in? English, हिंदी, or मराठी?';
}

/** New per-call state. direction: 'inbound' | 'outbound'. */
function newCall(clinic, opts) {
  opts = opts || {};
  return {
    clinic,
    direction: opts.direction || 'inbound',
    id: opts.id || Math.random().toString(36).slice(2, 12),
    lang: opts.lang || 'en',
    step: opts.direction === 'outbound' ? 'reason' : 'lang', // outbound calls skip the language gate; caller's number is already known
    langTries: 0, reason: '', name: opts.calleeName || '', phone: opts.calleePhone || '',
    slot: '', outcome: '', safety: false, phoneTries: 0, slotTries: 0,
    llmOff: false, hist: [], delivery: ''
  };
}

function syncLang(call, l) { call.lang = l; }

function liveReply(call, text) {
  const L = LIVE[call.lang], k = intentOf(text);
  if (call.step === 'urgent_contact') {
    call.name = nameOf(text.replace(/[0-9०-९]/g, ' '), call.lang);
    call.phone = phoneOf(text) || call.phone;
    call.step = 'done';
    return { text: L.urgentDone(call.name), done: true };
  }
  if (EMERG_LIVE.test(text)) {
    call.safety = true; call.outcome = 'emergency'; call.reason = call.reason || text.slice(0, 90); call.step = 'urgent_contact';
    return { text: answerFor('emergency', call.clinic, call.lang) + L.urgentAsk, done: false };
  }
  if (call.step === 'reason') {
    if (k === 'location') return { text: answerFor(k, call.clinic, call.lang) + ' ' + L.orBook, done: false };
    if (k === 'timing' || k === 'fee') return { text: answerFor(k, call.clinic, call.lang), done: false };
    call.reason = text.slice(0, 90); call.step = call.name ? 'phone' : 'name';
    return { text: call.name ? L.askPhone(call.name) : L.askName, done: false };
  }
  if (call.step === 'name') { call.name = nameOf(text, call.lang); call.step = 'phone'; return { text: L.askPhone(call.name), done: false }; }
  if (call.step === 'phone') {
    const ph = phoneOf(text);
    if (!ph && call.phoneTries++ < 1) return { text: L.repeatPhone, done: false };
    call.phone = ph || call.phone; call.step = 'slot'; return { text: L.askSlot(call.name), done: false };
  }
  const sl = slotOf(text);
  if (!sl) {
    if (call.slotTries++ < 1) return { text: L.repeatSlot, done: false };
    call.outcome = 'waitlist'; call.step = 'done'; return { text: T(L.callback(call.name), call.clinic, call.lang), done: true };
  }
  call.slot = sl; call.outcome = 'booked'; call.step = 'done';
  return { text: T(L.confirm(call.name, sl), call.clinic, call.lang), done: true };
}

function langGate(call, text, sttLangCode) {
  const pick = langFromText(text, sttLangCode);
  if (!pick && ++call.langTries < 2) return { text: GATE_RETRY, done: false, lg: 'hi' };
  const chosen = pick || call.lang;
  syncLang(call, chosen); call.step = 'reason'; call.hist = [];
  return { text: LANGCONF[chosen], done: false };
}

/**
 * Runs one caller utterance through the LLM-first flow with a rule-based
 * fallback, same contract as demo.js's llmReply/handleLive. `llm` is an
 * injected async function (system, turns) => string, so this stays testable
 * without a network. Returns { text, lg, done }.
 */
async function handleUtterance(call, text, llm, sttLangCode) {
  if (call.step === 'lang') return langGate(call, text, sttLangCode);
  if (call.step === 'urgent_contact') return liveReply(call, text);
  if (call.llmOff || !llm) return liveReply(call, text);
  if (EMERG_LIVE.test(text)) return liveReply(call, text);

  const turns = call.hist.concat([{ role: 'user', content: text.slice(0, 300) }]).slice(-8);
  while (turns.length > 1 && turns[0].role !== 'user') turns.shift();
  try {
    const j = parseJSON(await llm(sysPromptBooking(call.clinic, call.lang), turns));
    if (!j.reply || typeof j.reply !== 'string') throw new Error('empty reply');
    const reply = cleanText(j.reply).slice(0, 400);
    call.hist = turns.concat([{ role: 'assistant', content: reply }]);
    if (j.reason) call.reason = String(j.reason).slice(0, 90);
    if (j.name) call.name = String(j.name).slice(0, 40);
    const ph = String(j.phone || '').replace(/\D/g, ''); if (ph.length >= 10) call.phone = ph.slice(-10);
    if (j.slot === 'am' || j.slot === 'pm') call.slot = j.slot;
    let oc = OUTCOMES.includes(j.outcome) ? j.outcome : '';
    if (!oc && j.done === true) oc = (j.slot === 'am' || j.slot === 'pm' || call.slot) ? 'booked' : 'callback';
    if (oc) call.outcome = oc;
    if (call.outcome === 'emergency') call.safety = true;
    if (j.lang && LANG_NAME[j.lang] && j.lang !== call.lang) syncLang(call, j.lang);
    call.step = call.outcome || call.slot ? 'done' : (call.phone ? 'slot' : (call.name ? 'phone' : (call.reason ? 'name' : 'reason')));
    return { text: reply, done: j.done === true && !!call.outcome };
  } catch (e) {
    call.llmOff = true;
    return liveReply(call, text);
  }
}

/** Plain-text Q&A outside the booking flow (e.g. "what are your timings" mid-call). */
async function answerQuestion(call, text, llm) {
  if (!llm) return answerFor(intentOf(text), call.clinic, call.lang);
  try { return cleanText(await llm(sysPromptQA(call.clinic, call.lang), [{ role: 'user', content: text.slice(0, 300) }])).slice(0, 400); }
  catch (e) { return answerFor(intentOf(text), call.clinic, call.lang); }
}

/** The lead record handed to delivery (Telegram/webhook), same shape as worker.js's validLead(). */
function toLead(call) {
  return {
    phone: call.phone, outcome: call.outcome || (call.slot ? 'booked' : 'callback'),
    name: call.name || 'Not given', reason: call.reason || 'Not given',
    slot: call.slot, lang: call.lang, safety: call.safety, callId: call.id, direction: call.direction
  };
}

const OUTBOUND_OPENING = {
  en: (clinic, name, slotLabel) => `Hello${name ? ', ' + name : ''}, this is Aditi, calling on behalf of ${clinic.name('en')}. I'm calling to confirm your appointment${slotLabel ? ' for ' + slotLabel : ''}. Does that still work for you?`,
  hi: (clinic, name, slotLabel) => `नमस्ते${name ? ' ' + name + ' जी' : ''}, मैं अदिति बोल रही हूँ, ${clinic.name('hi')} की ओर से। आपकी अपॉइंटमेंट${slotLabel ? ' ' + slotLabel + ' की' : ''} कन्फर्म करने के लिए कॉल कर रही हूँ। क्या यह समय ठीक रहेगा?`,
  mr: (clinic, name, slotLabel) => `नमस्कार${name ? ' ' + name : ''}, मी अदिती बोलत आहे, ${clinic.name('mr')} तर्फे. तुमची अपॉइंटमेंट${slotLabel ? ' ' + slotLabel + ' ची' : ''} कन्फर्म करण्यासाठी कॉल करत आहे. ही वेळ तुम्हाला चालेल का?`
};
/** Opening line for an Aditi-initiated (outbound) call, e.g. an appointment reminder. `slot` is 'am'|'pm'|''. */
function outboundOpening(call, purpose) {
  const label = call.slot ? SLOT_LABEL[call.lang][call.slot] : '';
  return OUTBOUND_OPENING[call.lang](call.clinic, call.name, label);
}

module.exports = {
  makeClinic, newCall, gateText, outboundOpening, handleUtterance, answerQuestion, toLead,
  intentOf, slotOf, nameOf, phoneOf, langFromText, SLOT_LABEL, OUTCOMES,
  // exported for tests only:
  _internal: { liveReply, langGate, parseJSON, cleanText, sysPromptBooking, sysPromptQA, answerFor }
};
