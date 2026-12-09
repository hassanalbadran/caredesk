'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DB } = require('../src/core/db');
const { create } = require('../src/core/sync');

const dbWith = () => new DB(':memory:');

test('DB sync triggers assign stable IDs and capture patient, booking updates and deletes in outbox', () => {
  const db = dbWith();
  const p = Number(db.run('INSERT INTO patients(name,phone) VALUES(?,?)', 'Patient', '07700000000').lastInsertRowid);
  const patient = db.get('SELECT * FROM patients WHERE id=?', p);
  assert.ok(patient.sync_id); assert.ok(patient.updated_at > 0);
  const type = Number(db.run('INSERT INTO session_types(name,duration_min) VALUES(?,?)', 'Type', 30).lastInsertRowid);
  const b = Number(db.run('INSERT INTO bookings(patient_id,type_id,date,time,end_time) VALUES(?,?,?,?,?)', p, type, '2026-12-09', '09:00', '09:30').lastInsertRowid);
  const booking = db.get('SELECT * FROM bookings WHERE id=?', b);
  assert.ok(booking.sync_id); assert.strictEqual(booking.patient_sync_id, patient.sync_id); assert.ok(booking.updated_at > 0);
  assert.strictEqual(db.get("SELECT COUNT(*) n FROM sync_outbox WHERE entity='patients' AND op='upsert'").n, 1);
  assert.strictEqual(db.get("SELECT COUNT(*) n FROM sync_outbox WHERE entity='bookings' AND op='upsert'").n, 1);
  db.run('UPDATE patients SET phone=? WHERE id=?', '07711111111', p);
  const queued = db.get("SELECT * FROM sync_outbox WHERE entity='patients' AND record_id=?", patient.sync_id);
  assert.strictEqual(JSON.parse(queued.payload).phone, '07711111111');
  assert.ok(queued.updated_at > patient.updated_at);
  db.run('DELETE FROM bookings WHERE id=?', b);
  assert.strictEqual(db.get("SELECT op FROM sync_outbox WHERE entity='bookings' AND record_id=?", booking.sync_id).op, 'delete');
  db.close();
});

test('sync engine uploads outbox, stores cursor, applies Hub rows without re-enqueue, and retries by cursor', async () => {
  const db = dbWith(); const requests = []; let remote = [];
  const request = async (method, path, body) => {
    requests.push({ method, path, body });
    if (method === 'POST') return { status: 200, json: { accepted: body.changes.length, applied: body.changes.length, cursor: 1 } };
    return { status: 200, data: { changes: remote, cursor: remote.length, latestCursor: remote.length, hasMore: false } };
  };
  const states = []; const engine = create({ db, center: () => 'babil', request, onStatus: (s) => states.push(s) });
  const patientId = Number(db.run('INSERT INTO patients(name,phone) VALUES(?,?)', 'Local', '07700000000').lastInsertRowid);
  const local = db.get('SELECT sync_id,updated_at FROM patients WHERE id=?', patientId);
  db.setSetting('sync.suppress', true);
  remote = [{ entity: 'patients', id: 'remote-patient', op: 'upsert', updatedAt: Date.now() + 10000, cursor: 1, data: { name: 'Remote', phone: '07800000000', status: 'active', created_at: 1, updated_at: Date.now() + 10000 } }];
  db.run("DELETE FROM settings WHERE key='sync.suppress'");
  const result = await engine.syncNow();
  assert.strictEqual(result.ok, true);
  assert.ok(requests.some((r) => r.method === 'POST' && r.path === '/sync'));
  assert.ok(requests.some((r) => r.method === 'GET' && r.path.includes('since=0')));
  assert.strictEqual(db.get('SELECT name FROM patients WHERE sync_id=?', 'remote-patient').name, 'Remote');
  assert.strictEqual(db.get('SELECT COUNT(*) n FROM sync_outbox WHERE entity=? AND record_id=?', 'patients', 'remote-patient').n, 0);
  assert.strictEqual(db.getSetting('last_sync_cursor', 0), 1);
  remote = [];
  await engine.syncNow();
  assert.ok(requests.some((r) => r.method === 'GET' && r.path.includes('since=1')));
  assert.ok(states.some((s) => s.state === 'syncing'));
  assert.strictEqual(states.at(-1).state, 'up-to-date');
  assert.ok(local.sync_id);
  engine.stop(); db.close();
});

test('receiver pulls first and never publishes its local outbox; primary publishes', async () => {
  const db = dbWith(); db.run("INSERT INTO patients(name) VALUES('Local old row')");
  const calls = []; const receiver = create({ db, center: () => 'babil', role: () => 'receiver', request: async (method, path, body) => { calls.push({ method, body }); return method === 'POST' ? { status: 200 } : { status: 200, data: { changes: [], cursor: 0, latestCursor: 0, hasMore: false } }; } });
  const result = await receiver.syncNow(); assert.strictEqual(result.ok, true); assert.deepStrictEqual(calls.map((x) => x.method), ['GET']); assert.strictEqual(db.get('SELECT COUNT(*) n FROM sync_outbox WHERE centre=?', 'babil').n, 0); receiver.stop(); db.close();
  const db2 = dbWith(); db2.run("INSERT INTO patients(name) VALUES('Primary row')"); const sent = [];
  const primary = create({ db: db2, center: () => 'babil', role: () => 'primary', request: async (method, path, body) => { sent.push(method); return method === 'POST' ? { status: 200 } : { status: 200, data: { changes: [], cursor: 0, latestCursor: 0, hasMore: false } }; } });
  const primaryResult = await primary.syncNow(); assert.strictEqual(primaryResult.ok, true); assert.deepStrictEqual(sent, ['POST', 'GET']); primary.stop(); db2.close();
});

test('receiver uploads newly created rows only after its initial pull bootstrap', async () => {
  const db = dbWith(); const calls = [];
  const engine = create({ db, center: () => 'babil', role: () => 'receiver', request: async (method, path, body) => { calls.push(method); return method === 'POST' ? { status: 200 } : { status: 200, data: { changes: [], cursor: 0, latestCursor: 0, hasMore: false } }; } });
  const first = await engine.syncNow(); assert.strictEqual(first.ok, true); assert.deepStrictEqual(calls, ['GET']);
  db.run("INSERT INTO patients(name) VALUES('Created after bootstrap')"); await new Promise((resolve) => setTimeout(resolve, 2100));
  assert.ok(calls.includes('POST')); engine.stop(); db.close();
});

test('outbox rows are partitioned by centre and existing rows bind to the first linked centre', async () => {
  const db = dbWith(); db.run("INSERT INTO patients(name) VALUES('To sync')");
  let pushed = null, queuedCentre = null; const engine = create({ db, center: () => 'babil', request: async (method, path, body) => { if (method === 'POST') { pushed = body; queuedCentre = db.get('SELECT centre FROM sync_outbox WHERE entity=?', 'patients').centre; return { status: 200 }; } return { status: 200, data: { changes: [], cursor: 0, latestCursor: 0, hasMore: false } }; } });
  await engine.syncNow();
  assert.ok(pushed && pushed.changes.some((c) => c.entity === 'patients'));
  assert.strictEqual(queuedCentre, 'babil');
  assert.strictEqual(db.get('SELECT COUNT(*) n FROM sync_outbox WHERE centre=?', 'babil').n, 0);
  engine.stop(); db.close();
});

test('remote tombstone blocks an older stale upsert from resurrecting a deleted local patient', async () => {
  const db = dbWith(); const id = Number(db.run('INSERT INTO patients(name) VALUES(?)', 'Old record').lastInsertRowid); const row = db.get('SELECT sync_id FROM patients WHERE id=?', id);
  let changes = [{ entity: 'patients', id: row.sync_id, op: 'delete', updatedAt: Date.now() + 10000, cursor: 1 }];
  const engine = create({ db, center: () => 'babil', request: async (method) => method === 'POST' ? { status: 200 } : { status: 200, data: { changes, cursor: 1, latestCursor: 1, hasMore: false } } });
  await engine.syncNow(); assert.strictEqual(db.get('SELECT id FROM patients WHERE sync_id=?', row.sync_id), undefined);
  changes = [{ entity: 'patients', id: row.sync_id, op: 'upsert', updatedAt: 1, cursor: 2, data: { name: 'Stale resurrection', updated_at: 1 } }];
  await engine.syncNow(); assert.strictEqual(db.get('SELECT id FROM patients WHERE sync_id=?', row.sync_id), undefined);
  engine.stop(); db.close();
});
