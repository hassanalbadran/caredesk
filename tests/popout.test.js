'use strict';
const test = require('node:test'); const assert = require('node:assert');
const popout = require('../src/main/popout');

function fake() {
  const made = [];
  class Win {
    constructor(o) { this.o = o; this.top = false; this.dead = false; this.h = {}; this.webContents = { setWindowOpenHandler: () => {}, on: () => {} }; made.push(this); this.first = {}; }
    once(ev, fn) { this.first[ev] = fn; } on(ev, fn) { this.h[ev] = fn; } show() { this.shown = true; } focus() {} restore() {} isMinimized() { return false; } moveTop() { this.moved = (this.moved || 0) + 1; } isFocused() { return false; }
    loadFile(f, opts) { this.query = opts.query; } setAlwaysOnTop(v) { this.top = v; } isAlwaysOnTop() { return this.top; }
    isDestroyed() { return this.dead; } destroy() { this.dead = true; } close() { this.dead = true; this.h.closed && this.h.closed(); }
  }
  return { Win, made };
}

test('detached form windows: one per kind, sandboxed, pinned only by their own sender', () => {
  const { Win, made } = fake(); const seen = [];
  const p = popout.create({ BrowserWindow: Win, preload: 'p.js', page: 'index.html', icon: 'i.png', onChanged: (c) => seen.push(c) });
  assert.throws(() => p.open({ kind: 'settings' }), /unknown window/);
  assert.deepStrictEqual(p.open({ kind: 'patient', data: { values: { name: 'x' } } }), { existing: false });
  const w = made[0]; assert.strictEqual(w.query.popout, 'patient');
  assert.ok(w.o.webPreferences.sandbox && w.o.webPreferences.contextIsolation && !w.o.webPreferences.nodeIntegration);
  assert.deepStrictEqual(p.open({ kind: 'patient' }), { existing: true }); assert.strictEqual(made.length, 1);
  assert.deepStrictEqual(p.data(w.webContents), { values: { name: 'x' } }); assert.deepStrictEqual(p.data(w.webContents), {}); // handed over once
  assert.strictEqual(p.pin({ on: true }, {}), false); assert.strictEqual(w.top, false); // another sender cannot pin it
  assert.strictEqual(p.pin({ on: true }, w.webContents), true); assert.strictEqual(w.top, true);
  assert.strictEqual(p.changed({}, {}), false); p.changed({ profile: '7' }, w.webContents); assert.deepStrictEqual(seen, [{ profile: 7 }]);
  p.closeAll(); assert.ok(w.dead); assert.deepStrictEqual(p.open({ kind: 'patient' }), { existing: false });
});

test('a pinned window claims the top again when another program takes the foreground, and always becomes visible', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { Win, made } = fake(); const p = popout.create({ BrowserWindow: Win, preload: 'p.js', page: 'index.html', icon: 'i.png', onChanged: () => {} });
  p.open({ kind: 'patient' }); const w = made[0];
  t.mock.timers.tick(2600); assert.ok(w.shown, 'shown even without ready-to-show');
  w.h.blur(); t.mock.timers.tick(300); assert.ok(!w.moved, 'not pinned: left alone');
  p.pin({ on: true }, w.webContents); w.top = false; const before = w.moved; w.h.blur(); t.mock.timers.tick(300);
  assert.ok(w.top && w.moved > before);
});
