var GEMINI_KEY = 'AIzaSyCSRTDQm4g5MB3esIqatIE2Kt2Yr_0bhYk';  // the referrer-restricted key
var GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
var hist = [];

function sysPrompt() {
  var names = { en: 'English', hi: 'Hindi', mr: 'Marathi' };
  return 'You are Aditi, the phone receptionist of ' + cname(lang) + ', a dental clinic' +
    (CLIENT.city ? ' in ' + CLIENT.city : '') + '.\n' +
    'Reply in ' + names[lang] + ' (Devanagari script for Hindi/Marathi). Maximum 2 short sentences, spoken style, no markdown, no emojis.\n' +
    'Facts you may state: <REAL TIMINGS / FEE / LOCATION HERE>. For anything else say the clinic staff will confirm on WhatsApp. Never diagnose or give medical advice.\n' +
    'Goal: book an appointment. Collect (1) reason, (2) name, (3) slot: tomorrow 11 AM or 4 PM.\n' +
    'Return ONLY JSON: {"reply":"...","done":false,"reason":"","name":"","slot":""}. ' +
    'slot is "am" for 11 AM, "pm" for 4 PM, else "". done=true only after all three are collected and confirmed.';
}

async function llmReply(text) {
  if (EMERG_LIVE.test(text)) return liveReply(text);   // safety rule stays hardcoded
  var turns = hist.concat([{ role: 'user', content: text.slice(0, 300) }]).slice(-8);
  try {
    var res = await fetch(GEMINI_URL, {
      method: 'POST', signal: AbortSignal.timeout(6000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt() }] },
        contents: turns.map(function (m) {
          return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] };
        }),
        generationConfig: { maxOutputTokens: 400, temperature: 0.3, responseMimeType: 'application/json' }
      })
    });
    if (!res.ok) throw new Error('http ' + res.status);
    var data = await res.json();
    var j = JSON.parse(data.candidates[0].content.parts[0].text);
    if (!j.reply || typeof j.reply !== 'string') throw new Error('empty');
    hist = turns.concat([{ role: 'assistant', content: j.reply }]);
    if (j.reason) lv.reason = String(j.reason).slice(0, 90);
    if (j.name) lv.name = String(j.name).slice(0, 40);
    if (j.slot === 'am' || j.slot === 'pm') lv.slot = j.slot;
    return { text: j.reply.slice(0, 400), done: j.done === true };
  } catch (e) {
    return liveReply(text);   // quota over / network / bad JSON → old rule-based flow
  }
}
// in handleLive:  var r = await llmReply(text);
