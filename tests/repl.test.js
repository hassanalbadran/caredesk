'use strict';
// Two (or three) "PCs" = real DB + Service + replication engine, talking through the REAL hub replication core (in-memory storage).
const test = require('node:test');
const assert = require('node:assert');
const { DB } = require('../src/core/db');
const { Service } = require('../src/core/service');
const R = require('../src/core/repl');

async function world() {
  const { ReplCore } = await import('../hub/src/repl.js');
  const store = new Map(); const socks = [];
  const mem = { get: async (k) => (Array.isArray(k) ? new Map(k.filter((x) => store.has(x)).map((x) => [x, store.get(x)])) : store.get(k)), put: async (k, v) => { store.set(k, v); }, delete: async (k) => { for (const x of [].concat(k)) store.delete(x); },
    list: async ({ prefix = '', start, limit = 1e9 } = {}) => new Map([...store.keys()].filter((k) => k.startsWith(prefix) && (!start || k >= start)).sort().slice(0, limit).map((k) => [k, store.get(k)])) };
  const hub = new ReplCore({ storage: mem, mutex: (f) => f(), touch: (ws, p) => Object.assign(ws, p), send: (ws, o) => ws.q.push(o), others: (ws) => socks.filter((s) => s !== ws && s.rep) });
  const queue = []; const w = { store, hub, pcs: [] };
  w.pc = (name, clock = { t: Date.now() }) => {
    const db = new DB(':memory:'); const svc = new Service(db, { now: () => clock.t }); const ws = { q: [], name }; socks.push(ws);
    const applied = []; const eng = R.engine({ db, send: (o) => queue.push([ws, o]), onApplied: (n) => applied.push(n) });
    const p = { db, svc, ws, eng, applied, A: { id: 1, name: name } }; w.pcs.push(p); p.clock = clock; return p;
  };
  w.pump = async () => { for (let i = 0; i < 500; i++) { let moved = false; while (queue.length) { moved = true; const [ws, o] = queue.shift(); await hub.onMessage(ws, o); }
    for (const p of w.pcs) while (p.ws.q.length) { moved = true; const m = p.ws.q.shift(); p.last = p.eng.onFrame(m); if (m.t === 'rep.ok' && (m.op === 'init' || m.op === 'join')) p.eng.commit(m.op === 'init' ? 'source' : 'join', m.slot); }
    for (const p of w.pcs) { const b = queue.length; p.eng.push(); if (queue.length > b) moved = true; } if (!moved) return; } throw new Error('no quiet'); };
  return w;
}
const patients = (db) => db.all('SELECT id,name,barcode FROM patients ORDER BY id');

test('source uploads everything; a new PC joins and receives patients, therapists, bookings, settings, secretaries', async () => {
  const w = await world(); const a = w.pc('A');
  const adm = a.svc.saveSecretary({ name: 'Admin', role: 'admin' }); a.svc.saveSecretary({ name: 'Sara', code: '1234', role: 'secretary' });
  const type = a.svc.saveCatalog({ kind: 'type', item: { name: 'Traction', duration_min: 30, price: 25000, per_day: 1, min_gap_min: 0 } }, a.A);
  const dev = a.svc.saveCatalog({ kind: 'device', item: { name: 'Dev A', typeIds: [type] } }, a.A);
  const th = a.svc.saveCatalog({ kind: 'therapist', item: { name: 'Ali', deviceIds: [dev] } }, a.A);
  a.svc.saveSettings({ patch: { currency: 'IQD', clinic: { name: 'Dur Al-Razi' } } }, a.A);
  a.svc.savePatient({ patient: { name: 'Zainab', phone: '0770', gender: 'F' }, bookings: [{ type_id: type, device_id: dev, therapist_id: th, date: '2026-12-10', time: '09:00', end_time: '09:30' }] }, a.A);
  a.eng.begin('source'); await w.pump(); assert.ok(a.eng.status().on); assert.strictEqual(a.eng.status().pending, 0);
  const b = w.pc('B'); b.svc.savePatient({ patient: { name: 'LOCAL-ONLY' } }, b.A); b.eng.begin('join'); await w.pump();
  assert.strictEqual(b.eng.status().slot, 1);
  assert.deepStrictEqual(patients(b.db).map((p) => p.name), ['Zainab']); // the joining PC's own scratch data is replaced by the centre's
  assert.strictEqual(b.db.all('SELECT * FROM secretaries').length, 2); assert.ok(b.db.get("SELECT 1 x FROM secretaries WHERE name='Sara' AND code_hash IS NOT NULL"));
  assert.strictEqual(b.db.all('SELECT * FROM therapists')[0].name, 'Ali'); assert.strictEqual(b.db.all('SELECT * FROM therapist_devices').length, 1); assert.strictEqual(b.db.all('SELECT * FROM device_types').length, 1);
  assert.strictEqual(b.db.all('SELECT * FROM bookings').length, a.db.all('SELECT * FROM bookings').length); assert.ok(b.db.all('SELECT * FROM bookings').length >= 1);
  assert.strictEqual(b.svc.getSettings().currency, 'IQD'); assert.strictEqual(b.svc.getSettings().clinic.name, 'Dur Al-Razi');
  assert.ok(b.db.get("SELECT 1 x FROM patient_tags UNION SELECT 1 FROM tags")); assert.strictEqual(b.eng.status().pending, 0);
});

test('live changes travel both ways; every PC creates ids in its own range (no collisions even when both add at once)', async () => {
  const w = await world(); const a = w.pc('A'), b = w.pc('B'), c = w.pc('C');
  a.eng.begin('source'); await w.pump(); b.eng.begin('join'); c.eng.begin('join'); await w.pump();
  const ia = a.svc.savePatient({ patient: { name: 'from A' } }, a.A).id, ib = b.svc.savePatient({ patient: { name: 'from B' } }, b.A).id, ic = c.svc.savePatient({ patient: { name: 'from C' } }, c.A).id;
  assert.ok(ia < 1e9 && ib >= 1e9 && ib < 2e9 && ic >= 2e9 && ic < 3e9, [ia, ib, ic].join()); assert.strictEqual(b.db.get('SELECT barcode FROM patients WHERE id=?', ib).barcode.slice(0, 2), 'CD');
  await w.pump(); await w.pump();
  for (const p of [a, b, c]) assert.deepStrictEqual(patients(p.db).map((x) => x.name).sort(), ['from A', 'from B', 'from C']);
  const ib2 = b.svc.savePatient({ patient: { name: 'B2' } }, b.A).id; assert.strictEqual(ib2, ib + 1); // next id continues inside B's range although the table holds higher ids from C
  b.svc.savePatient({ patient: { id: ia, name: 'renamed by B', phone: '1' } }, b.A); await w.pump(); await w.pump();
  assert.strictEqual(a.db.get('SELECT name FROM patients WHERE id=?', ia).name, 'renamed by B'); assert.ok(a.applied.length > 0);
});

test('an offline PC catches up later; the newest edit wins; deletes stick; nothing bounces back as a pending change', async () => {
  const w = await world(); const clock = { t: 1_000_000 }; const a = w.pc('A', clock), b = w.pc('B', clock);
  const t0 = a.svc.saveCatalog({ kind: 'therapist', item: { name: 'Old name' } }, a.A); a.eng.begin('source'); await w.pump(); b.eng.begin('join'); await w.pump();
  b.eng.stop(); b.ws.q.length = 0; // B is offline: pushes stay pending
  a.svc.saveCatalog({ kind: 'therapist', item: { id: t0, name: 'A edit (early)' } }, a.A); await w.pump();
  await new Promise((r) => setTimeout(r, 5)); b.svc.saveCatalog({ kind: 'therapist', item: { id: t0, name: 'B edit (later)' } }, b.A); const extra = b.svc.saveCatalog({ kind: 'therapist', item: { name: 'Made offline' } }, b.A);
  assert.ok(R.pending(b.db) > 0); b.eng.start(); await w.pump(); await w.pump();
  for (const p of [a, b]) { assert.strictEqual(p.db.get('SELECT name FROM therapists WHERE id=?', t0).name, 'B edit (later)'); assert.strictEqual(p.db.get('SELECT name FROM therapists WHERE id=?', extra).name, 'Made offline'); assert.strictEqual(R.pending(p.db), 0); }
  const tag = a.svc.saveCatalog({ kind: 'tag', item: { name: 'temp', tone: 'neg' } }, a.A); await w.pump(); await w.pump(); assert.ok(b.db.get('SELECT 1 x FROM tags WHERE id=?', tag));
  a.svc.deleteCatalog({ kind: 'tag', id: tag }, a.A); await w.pump(); await w.pump(); assert.strictEqual(b.db.get('SELECT 1 x FROM tags WHERE id=?', tag), undefined);
  a.svc.deleteCatalog({ kind: 'therapist', id: extra }, a.A); await w.pump(); await w.pump(); assert.strictEqual(b.db.get('SELECT active FROM therapists WHERE id=?', extra).active, 0);
});

test('large centre: thousands of rows replicate in pages; per-PC settings and licence never leave the PC', async () => {
  const w = await world(); const a = w.pc('A'); a.db.setSetting('lic', { secret: 'x' }); a.db.setSetting('s.link', { enabled: true }); a.db.setSetting('s.currency', 'USD');
  a.db.tx(() => { for (let i = 0; i < 1500; i++) a.db.run('INSERT INTO patients(name,created_at) VALUES(?,?)', 'p' + i, 1); });
  a.eng.begin('source'); await w.pump(); const b = w.pc('B'); b.eng.begin('join'); await w.pump();
  assert.strictEqual(b.db.get('SELECT COUNT(*) c FROM patients').c, 1500); assert.strictEqual(b.db.get("SELECT 1 x FROM settings WHERE key='lic'"), undefined); assert.strictEqual(b.db.get("SELECT 1 x FROM settings WHERE key='s.link'"), undefined);
  assert.strictEqual(b.svc.getSettings().currency, 'USD');
});

test('hub reset switches every other PC off and keeps its data; turning off removes the triggers', async () => {
  const w = await world(); const a = w.pc('A'), b = w.pc('B'); a.svc.savePatient({ patient: { name: 'keep' } }, a.A); a.eng.begin('source'); await w.pump(); b.eng.begin('join'); await w.pump();
  await w.hub.onMessage(a.ws, { t: 'rep.reset', dev: a.eng.dev() }); await w.pump();
  assert.strictEqual(b.eng.status().on, false); assert.ok(b.eng.status().lost); assert.strictEqual(patients(b.db).length, 1);
  assert.strictEqual(b.db.get("SELECT COUNT(*) c FROM sqlite_master WHERE name LIKE '\\_rep\\_%' ESCAPE '\\'").c, 0); assert.strictEqual(b.db.rewrite, null);
  b.svc.savePatient({ patient: { name: 'normal id again' } }, b.A); assert.ok(b.db.get("SELECT id FROM patients WHERE name='normal id again'").id < 1e9 + 100);
});
