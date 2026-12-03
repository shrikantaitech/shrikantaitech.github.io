'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Budget } = require('../src/budget');

function tmpFile() { return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aditi-budget-')), 'budget.json'); }

test('allows spend under the cap and blocks spend that would exceed it', () => {
  const b = new Budget({ file: tmpFile(), globalDailyPaise: 1000, costPerLlmReq: 1.5 });
  assert.strictEqual(b.spend('c:demo', 'm:2026-12', 400, 500), true);
  assert.strictEqual(b.spend('c:demo', 'm:2026-12', 400, 500), false); // 400+400 > 500
});

test('allow() checks both the global daily cap and the per-client monthly cap', () => {
  const b = new Budget({ file: tmpFile(), globalDailyPaise: 10, costPerLlmReq: 5 });
  assert.strictEqual(b.allow('llm', '', 'clinicA', 1000), true);  // 5 <= 10 global, <= 1000 monthly
  assert.strictEqual(b.allow('llm', '', 'clinicA', 1000), true);  // 10 <= 10 global
  assert.strictEqual(b.allow('llm', '', 'clinicA', 1000), false); // would be 15 > 10 global daily cap
});

test('kill switch blocks every spend', () => {
  const b = new Budget({ file: tmpFile(), kill: true });
  assert.strictEqual(b.spend('c:demo', 'm:x', 1, 1000), false);
});

test('tts cost scales with text length, capped at 2400 chars', () => {
  const b = new Budget({ file: tmpFile(), costPerTtsChar: 0.3 });
  assert.strictEqual(b.cost('tts', 'a'.repeat(100)), Math.ceil(0.3 * 100));
  assert.strictEqual(b.cost('tts', 'a'.repeat(5000)), Math.ceil(0.3 * 2400));
});

test('budget persists across instances reading the same file', () => {
  const file = tmpFile();
  const b1 = new Budget({ file });
  assert.strictEqual(b1.spend('c:demo', 'm:2026-12', 600, 1000), true); // 600 of 1000 used
  const b2 = new Budget({ file }); // simulates a process restart, same file
  assert.strictEqual(b2.spend('c:demo', 'm:2026-12', 600, 1000), false); // sees the 600 already on disk: 600+600 > 1000
});
