'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load() {
  const CD = { h() {}, t() {}, addDict() {}, enterApp() {}, lang: 'ar' };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/renderer/js/tutorial.js'), 'utf8'), { CD, document: {}, window: {}, localStorage: {}, setTimeout, clearInterval, setInterval, addEventListener() {}, innerWidth: 1, innerHeight: 1 });
  return CD;
}

test('tutorial: 27 steps over 8 stages, every step has Arabic and English title|text, stages are in order', () => {
  const S = load().TUTORIAL_STEPS;
  assert.strictEqual(S.length, 27);
  assert.deepStrictEqual([...new Set(S.map((s) => s[0]))], [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(S.every((s, i) => i === 0 || s[0] >= S[i - 1][0]));
  for (const s of S) { for (const k of [4, 5]) { const p = String(s[k]).split('|'); assert.strictEqual(p.length, 2, s[k]); assert.ok(p[0].trim() && p[1].trim()); } assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(s[4] + s[5]), 'no emoji'); }
});

test('tutorial: steps that wait for a real action name a valid trigger, and pages exist', () => {
  const S = load().TUTORIAL_STEPS; const pages = new Set(['calendar', 'patients', 'today', 'doctors', 'settings', 'tools']);
  for (const s of S) { assert.ok(pages.has(s[1]), s[1]); if (s[3]) assert.ok(s[3] === 'click' || /^route:(calendar|patients|today|doctors|settings|tools)$/.test(s[3]), s[3]); }
});

test('tutorial: index.html loads it and the old tour is gone', () => {
  assert.ok(/js\/tutorial\.js/.test(fs.readFileSync(path.join(__dirname, '../src/renderer/index.html'), 'utf8')));
  assert.ok(!/CD\.tour = \(force\) =>\s*\{/.test(fs.readFileSync(path.join(__dirname, '../src/renderer/js/extras.js'), 'utf8')));
});
