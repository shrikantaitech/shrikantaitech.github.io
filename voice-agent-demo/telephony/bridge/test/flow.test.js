'use strict';
const test = require('node:test');
const assert = require('node:assert');
const flow = require('../src/flow');

function clinic() { return flow.makeClinic({ name: 'Smile Dental Care', city: 'Kothrud, Pune' }); }

// A fake LLM that always fails, to exercise the rule-based fallback path
// without a network connection.
async function noLlm() { throw new Error('no network in tests'); }

test('intentOf recognises English and Devanagari keywords', () => {
  assert.strictEqual(flow.intentOf('I have severe pain'), 'emergency');
  assert.strictEqual(flow.intentOf('मला खूप त्रास होतोय'), 'emergency');
  assert.strictEqual(flow.intentOf('what is the fee'), 'fee');
  assert.strictEqual(flow.intentOf('random text'), 'fallback');
});

test('slotOf parses the two offered times in English, Hindi and Marathi digits', () => {
  assert.strictEqual(flow.slotOf('11 works'), 'am');
  assert.strictEqual(flow.slotOf('सुबह ठीक है'), 'am');
  assert.strictEqual(flow.slotOf('4 pm please'), 'pm');
  assert.strictEqual(flow.slotOf('४ वाजता चालेल'), 'pm');
  assert.strictEqual(flow.slotOf('whenever'), '');
});

test('phoneOf extracts a 10-digit number, including Devanagari digits', () => {
  assert.strictEqual(flow.phoneOf('my number is 9876543210'), '9876543210');
  assert.strictEqual(flow.phoneOf('९८७६५४३२१०'), '9876543210');
  assert.strictEqual(flow.phoneOf('call me'), '');
});

test('langFromText picks up an explicit language word in any script', () => {
  assert.strictEqual(flow.langFromText('मराठीत बोला'), 'mr');
  assert.strictEqual(flow.langFromText('hindi please'), 'hi');
  assert.strictEqual(flow.langFromText('english'), 'en');
  assert.strictEqual(flow.langFromText('bas aise hi', 'hi-IN'), 'hi'); // falls back to the STT-detected language
});

test('language gate: unclear answer is retried once, then falls back to the current language', async () => {
  const call = flow.newCall(clinic(), { direction: 'inbound' });
  const r1 = await flow.handleUtterance(call, 'umm what', null);
  assert.strictEqual(call.step, 'lang'); // still gating
  assert.match(r1.text, /did not catch/i);
  const r2 = await flow.handleUtterance(call, 'still unclear', null);
  assert.strictEqual(call.step, 'reason'); // gave up and moved on
  assert.strictEqual(call.lang, 'en'); // kept the default
});

test('language gate: an explicit language word switches immediately', async () => {
  const call = flow.newCall(clinic(), { direction: 'inbound' });
  const r = await flow.handleUtterance(call, 'मराठी', null);
  assert.strictEqual(call.lang, 'mr');
  assert.strictEqual(call.step, 'reason');
});

test('full rule-based booking flow reaches a booked outcome with name, phone and slot', async () => {
  const call = flow.newCall(clinic(), { direction: 'inbound', lang: 'en' });
  call.step = 'reason'; // skip the language gate for this test
  let r = await flow.handleUtterance(call, 'I have a toothache since yesterday', noLlm);
  assert.strictEqual(call.step, 'name');
  r = await flow.handleUtterance(call, 'Rahul Patil', noLlm);
  assert.strictEqual(call.step, 'phone');
  r = await flow.handleUtterance(call, '9876543210', noLlm);
  assert.strictEqual(call.step, 'slot');
  r = await flow.handleUtterance(call, 'eleven works', noLlm);
  assert.strictEqual(r.done, true);
  assert.strictEqual(call.outcome, 'booked');
  assert.strictEqual(call.slot, 'am');
  assert.strictEqual(call.phone, '9876543210');
  const lead = flow.toLead(call);
  assert.strictEqual(lead.outcome, 'booked');
  assert.strictEqual(lead.phone, '9876543210');
});

test('emergency wording short-circuits straight to urgent contact collection', async () => {
  const call = flow.newCall(clinic(), { direction: 'inbound', lang: 'en' });
  call.step = 'reason';
  const r1 = await flow.handleUtterance(call, 'severe bleeding, please help', noLlm);
  assert.strictEqual(call.outcome, 'emergency');
  assert.strictEqual(call.safety, true);
  assert.strictEqual(call.step, 'urgent_contact');
  const r2 = await flow.handleUtterance(call, 'Rahul 9876543210', noLlm);
  assert.strictEqual(r2.done, true);
  assert.strictEqual(call.phone, '9876543210');
});

test('no slot match twice falls back to waitlist instead of looping forever', async () => {
  const call = flow.newCall(clinic(), { direction: 'inbound', lang: 'en' });
  call.step = 'slot'; call.name = 'Rahul'; call.phone = '9876543210';
  let r = await flow.handleUtterance(call, 'not sure, maybe later', noLlm);
  assert.strictEqual(r.done, false); // first miss: repeats the question
  r = await flow.handleUtterance(call, 'still not sure', noLlm);
  assert.strictEqual(r.done, true);
  assert.strictEqual(call.outcome, 'waitlist');
});

test('LLM path: a well-formed JSON reply updates call state and is used verbatim', async () => {
  const call = flow.newCall(clinic(), { direction: 'inbound', lang: 'en' });
  call.step = 'reason';
  const fakeLlm = async () => JSON.stringify({ reply: 'Thanks, may I have your name?', lang: 'en', reason: 'toothache', name: '', phone: '', slot: '', outcome: '', done: false });
  const r = await flow.handleUtterance(call, 'my tooth hurts', fakeLlm);
  assert.strictEqual(r.text, 'Thanks, may I have your name?');
  assert.strictEqual(call.reason, 'toothache');
  assert.strictEqual(call.llmOff, false);
});

test('LLM path: a broken JSON reply falls back to the rule-based flow and disables the LLM for the rest of the call', async () => {
  const call = flow.newCall(clinic(), { direction: 'inbound', lang: 'en' });
  call.step = 'reason';
  const brokenLlm = async () => 'not json at all';
  const r = await flow.handleUtterance(call, 'my tooth hurts', brokenLlm);
  assert.strictEqual(call.llmOff, true);
  assert.strictEqual(call.step, 'name'); // the rule-based fallback still made progress
  assert.ok(r.text.length > 0);
});

test('outboundOpening greets the callee by name and mentions the booked slot', () => {
  const call = flow.newCall(clinic(), { direction: 'outbound', calleeName: 'Rahul' });
  call.slot = 'am';
  const line = flow.outboundOpening(call, 'reminder');
  assert.match(line, /Rahul/);
  assert.match(line, /11:00 AM/);
});

test('answerQuestion falls back to prepared facts when no LLM is configured', async () => {
  const call = flow.newCall(clinic(), { direction: 'inbound', lang: 'en' });
  const a = await flow.answerQuestion(call, 'what are your timings', null);
  assert.match(a, /10 AM to 8 PM/);
});
