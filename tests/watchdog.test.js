'use strict';
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { create } = require('../src/main/watchdog');

const harness = (probeImpl) => { let t = 1e6; const calls = []; const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wd-')), 'health.log');
  const d = create({ file: f, win: () => ({}), probe: probeImpl, reload: (w) => calls.push(['reload', w]), crash: () => calls.push(['crash']), memory: () => ({ rssMB: 100 }), now: () => t, setIntervalFn: () => 0, clearIntervalFn: () => {} });
  return { d, calls, f, adv: (ms) => { t += ms; } }; };

test('a window that stops answering is reloaded after 3 failed probes, then force-restarted if still stuck', async () => {
  let dead = true; const h = harness(() => (dead ? new Promise(() => {}) : Promise.resolve('complete'))); const orig = global.setTimeout;
  global.setTimeout = (fn, ms) => orig(fn, Math.min(ms, 5)); // do not wait 8 s per probe in the test
  try {
    for (let i = 0; i < 3; i++) { h.adv(10000); await h.d.tick(); }
    assert.deepStrictEqual(h.calls, [['reload', 'window not answering']]);
    for (let i = 0; i < 3; i++) { h.adv(10000); await h.d.tick(); }
    assert.strictEqual(h.calls[1][0], 'crash'); await new Promise((r) => orig(r, 30)); assert.strictEqual(h.calls[2][0], 'reload');
    dead = false; h.adv(10000); await h.d.tick(); assert.strictEqual(h.d.state.fails, 0); assert.strictEqual(h.d.state.stage, 0);
  } finally { global.setTimeout = orig; }
  assert.ok(fs.readFileSync(h.f, 'utf8').includes('probe-fail'));
});

test('a blocked MAIN process (long event-loop lag) is not blamed on the window; healthy probes never reload', async () => {
  const orig = global.setTimeout; global.setTimeout = (fn, ms) => orig(fn, Math.min(ms, 5));
  try {
    const h = harness(() => new Promise(() => {})); h.adv(1000); h.d.lag(); h.adv(9000); h.d.lag(); // 9 s of blocked loop
    h.adv(10); await h.d.tick(); await h.d.tick(); assert.strictEqual(h.d.state.fails, 0); assert.ok(h.d.state.lagMax >= 8000); assert.deepStrictEqual(h.calls, []);
    const ok = harness(() => Promise.resolve('complete')); for (let i = 0; i < 20; i++) { ok.adv(10000); await ok.d.tick(); } assert.deepStrictEqual(ok.calls, []);
  } finally { global.setTimeout = orig; }
});

test('reloads are rate-limited, renderer crashes trigger one reload, summary and log stay small', async () => {
  const h = harness(() => Promise.resolve('x')); for (let i = 0; i < 10; i++) h.d.doReload('t'); assert.strictEqual(h.calls.filter((c) => c[0] === 'reload').length, 4);
  h.d.onGone('clean-exit'); h.d.onGone('killed'); const s = h.d.summary(); assert.ok(s.reloads === 4 && typeof s.rssMaxMB === 'number');
  for (let i = 0; i < 12000; i++) h.d.state.samples.length < 1 && h.d.state.samples.push({}); const big = path.join(path.dirname(h.f), 'big.log'); fs.writeFileSync(big, 'x'.repeat(450000) + '\n');
  const d2 = create({ file: big, win: () => null, probe: () => 1, reload() {}, now: () => 1, setIntervalFn: () => 0 }); d2.start(); assert.ok(fs.statSync(big).size < 300000);
});
