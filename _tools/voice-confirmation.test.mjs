import test from 'node:test';
import assert from 'node:assert/strict';
import '../voice-agent-demo/voice-turns.js';

const { decision } = globalThis.AditiTurns;

test('recognises full spoken confirmations, including negated objections', () => {
  for (const text of [
    'हो, चालेल, काही हरकत नाही.', 'हो चालेल काहीच हरकत नाही।',
    'हो, मला काही हरकत नाही', 'होय', 'हो confirm करा', 'हो, appointment confirm करा',
    'Ho, chalel, kahi harkat nahi', 'हाँ, चलेगा, कोई दिक्कत नहीं।',
    'हाँ confirm कर दो', 'Yes, that works, no problem!', 'yes please'
  ]) assert.equal(decision(text), 'yes', text);
});

test('recognises declines and explicit requests to change time', () => {
  for (const text of [
    'नाही', 'नाही, ही वेळ चालणार नाही', 'चालणार नाही', 'हो, पण वेळ बदला.',
    'नहीं चलेगा', 'time बदला', 'Yes, but change time', 'No thanks.'
  ]) assert.equal(decision(text), 'no', text);
});

test('does not commit an ambiguous, conditional or unrelated response', () => {
  for (const text of [
    '', 'हो पण मला अजून ठरवायचं आहे', 'काही हरकत आहे', 'चालेल का?',
    'हो, पण उद्या सात वाजता', 'हो, नाही', 'हाँ लेकिन बाद में',
    'Yes, but not tomorrow', 'do not confirm', 'not okay', 'I think so'
  ]) assert.equal(decision(text), '', text);
});

test('a spoken veto after clarification survives echo filtering', () => {
  const prompt = 'ही वेळ चालत असेल तर हो म्हणा बदलायची असेल तर नाही म्हणा';
  assert.equal(globalThis.AditiTurns.echo('नाही ही वेळ चालणार नाही', prompt), false);
  assert.equal(globalThis.AditiTurns.echo(prompt, prompt), true);
});
