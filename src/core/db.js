'use strict';
const { DatabaseSync } = require('node:sqlite');
const { DEFAULTS, DEFAULT_TAGS } = require('./defaults');
const { json } = require('./util');

const SCHEMA_VERSION = 1;
const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS secretaries(id INTEGER PRIMARY KEY, name TEXT NOT NULL, code_hash TEXT, salt TEXT, role TEXT NOT NULL DEFAULT 'secretary', perms TEXT NOT NULL DEFAULT '[]', active INTEGER NOT NULL DEFAULT 1, created_at INTEGER);
CREATE TABLE IF NOT EXISTS session_types(id INTEGER PRIMARY KEY, name TEXT NOT NULL, duration_min INTEGER NOT NULL DEFAULT 30, price REAL, per_day INTEGER NOT NULL DEFAULT 1, min_gap_min INTEGER NOT NULL DEFAULT 0, color TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS devices(id INTEGER PRIMARY KEY, name TEXT NOT NULL, avg_min INTEGER, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS device_types(device_id INTEGER NOT NULL, type_id INTEGER NOT NULL, PRIMARY KEY(device_id,type_id));
CREATE TABLE IF NOT EXISTS therapists(id INTEGER PRIMARY KEY, name TEXT NOT NULL, days TEXT NOT NULL DEFAULT '[0,1,2,3,4,6]', start TEXT, end TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS therapist_devices(therapist_id INTEGER NOT NULL, device_id INTEGER NOT NULL, PRIMARY KEY(therapist_id,device_id));
CREATE TABLE IF NOT EXISTS patient_groups(id INTEGER PRIMARY KEY, name TEXT NOT NULL, days TEXT NOT NULL DEFAULT '[]', gap_days INTEGER NOT NULL DEFAULT 1, per_day INTEGER, repeat_weeks INTEGER NOT NULL DEFAULT 1, color TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_en TEXT, tone TEXT NOT NULL DEFAULT 'neg', effect TEXT NOT NULL DEFAULT '', system INTEGER NOT NULL DEFAULT 0, color TEXT);
CREATE TABLE IF NOT EXISTS patients(id INTEGER PRIMARY KEY, sync_id TEXT UNIQUE, name TEXT NOT NULL, age INTEGER, gender TEXT, phone TEXT, phone2 TEXT, address TEXT, notes TEXT, barcode TEXT UNIQUE, ext_ref TEXT, group_id INTEGER, status TEXT NOT NULL DEFAULT 'active', status_at INTEGER, status_reason TEXT, created_at INTEGER, updated_at INTEGER);
CREATE TABLE IF NOT EXISTS tag_rules(id INTEGER PRIMARY KEY, tag_id INTEGER NOT NULL, logic TEXT NOT NULL DEFAULT 'or', conds TEXT NOT NULL DEFAULT '[]', enabled INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS dup_ignored(a INTEGER NOT NULL, b INTEGER NOT NULL, PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS patient_tags(patient_id INTEGER NOT NULL, tag_id INTEGER NOT NULL, PRIMARY KEY(patient_id,tag_id));
CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, sync_id TEXT UNIQUE, patient_id INTEGER NOT NULL, patient_sync_id TEXT, series_id INTEGER, type_id INTEGER, device_id INTEGER, therapist_id INTEGER, date TEXT NOT NULL, time TEXT NOT NULL, end_time TEXT NOT NULL, seq INTEGER, total INTEGER, status TEXT NOT NULL DEFAULT 'booked', price REAL, wa_status TEXT NOT NULL DEFAULT 'none', note TEXT, attended_at INTEGER, created_by INTEGER, created_at INTEGER, updated_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_b_date ON bookings(date);
CREATE INDEX IF NOT EXISTS idx_b_patient ON bookings(patient_id);
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL DEFAULT '{}', read INTEGER NOT NULL DEFAULT 0, resolved INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, actor TEXT, action TEXT NOT NULL, entity TEXT, entity_id TEXT, detail TEXT);
CREATE TABLE IF NOT EXISTS doctors(id INTEGER PRIMARY KEY, name TEXT NOT NULL, start TEXT, end TEXT, days_off TEXT NOT NULL DEFAULT '[]', est_min INTEGER, fee REAL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS doctor_appointments(id INTEGER PRIMARY KEY, doctor_id INTEGER NOT NULL, patient_id INTEGER, patient_name TEXT NOT NULL, phone TEXT, age INTEGER, address TEXT, date TEXT NOT NULL, seq INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'clinic', priority_seq INTEGER, status TEXT NOT NULL DEFAULT 'booked', arrived_at INTEGER, finished_at INTEGER, wait_seconds INTEGER NOT NULL DEFAULT 0, added_by TEXT, archived INTEGER NOT NULL DEFAULT 0, created_at INTEGER, updated_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_da_doc_date ON doctor_appointments(doctor_id,date);
CREATE TABLE IF NOT EXISTS staff_pay(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, staff_id INTEGER NOT NULL, base REAL NOT NULL DEFAULT 0, hire_date TEXT, end_date TEXT, note TEXT, UNIQUE(kind,staff_id));
CREATE TABLE IF NOT EXISTS pay_adjust(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, staff_id INTEGER NOT NULL, date TEXT NOT NULL, type TEXT NOT NULL, amount REAL, hours REAL, note TEXT, by TEXT, ts INTEGER);
CREATE INDEX IF NOT EXISTS idx_pay_adj ON pay_adjust(kind,staff_id,date);
CREATE TABLE IF NOT EXISTS staff_leave(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, staff_id INTEGER NOT NULL, date TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'paid', note TEXT, by TEXT, UNIQUE(kind,staff_id,date));
CREATE TABLE IF NOT EXISTS pay_runs(id INTEGER PRIMARY KEY, ym TEXT NOT NULL, kind TEXT NOT NULL, staff_id INTEGER NOT NULL, net REAL NOT NULL, data TEXT NOT NULL, closed_at INTEGER, by TEXT, UNIQUE(ym,kind,staff_id));
CREATE TABLE IF NOT EXISTS staff_biometric(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, staff_id INTEGER NOT NULL, bio_id TEXT NOT NULL UNIQUE, name_on_device TEXT, linked_at INTEGER, by TEXT);
CREATE TABLE IF NOT EXISTS zk_punches(id INTEGER PRIMARY KEY, device TEXT NOT NULL, bio_id TEXT NOT NULL, ts INTEGER NOT NULL, state INTEGER, mapped INTEGER NOT NULL DEFAULT 0, UNIQUE(device,bio_id,ts));
CREATE TABLE IF NOT EXISTS day_snapshots(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, date TEXT NOT NULL, reason TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS staff_attendance(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, staff_id INTEGER NOT NULL, date TEXT NOT NULL, in_at INTEGER NOT NULL, out_at INTEGER, by TEXT);
CREATE INDEX IF NOT EXISTS idx_sa ON staff_attendance(kind,staff_id,date);
CREATE TABLE IF NOT EXISTS rating_links(id INTEGER PRIMARY KEY, patient_id INTEGER, booking_id INTEGER, token TEXT UNIQUE, created_at INTEGER, score INTEGER, comment TEXT);
CREATE TABLE IF NOT EXISTS sync_outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, centre TEXT NOT NULL DEFAULT '', entity TEXT NOT NULL, record_id TEXT NOT NULL, op TEXT NOT NULL, updated_at INTEGER NOT NULL, payload TEXT NOT NULL, UNIQUE(centre,entity,record_id));
CREATE TABLE IF NOT EXISTS sync_versions(entity TEXT NOT NULL, record_id TEXT NOT NULL, updated_at INTEGER NOT NULL, op TEXT NOT NULL, PRIMARY KEY(entity,record_id));
`;

class DB {
  constructor(file) {
    this.file = file;
    this.h = new DatabaseSync(file);
    this.h.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=OFF; PRAGMA synchronous=NORMAL;');
    this.h.exec(SCHEMA);
    this._migrate();
    this._seed();
  }
  _migrate() {
    const row = this.h.prepare("SELECT value FROM settings WHERE key='schema_version'").get();
    if (!row) this.h.prepare("INSERT INTO settings(key,value) VALUES('schema_version',?)").run(String(SCHEMA_VERSION));
    const cols = (t) => new Set(this.all(`PRAGMA table_info(${t})`).map((c) => c.name));
    const add = (t, c, def) => { if (!cols(t).has(c)) this.h.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
    // Sync identity and timestamps: local integer primary keys are device-local, sync_id is the cross-device identity.
    add('patients', 'sync_id', 'TEXT'); add('bookings', 'sync_id', 'TEXT'); add('bookings', 'patient_sync_id', 'TEXT'); add('bookings', 'updated_at', 'INTEGER'); add('doctor_appointments', 'updated_at', 'INTEGER'); add('doctor_appointments', 'source', "TEXT NOT NULL DEFAULT 'clinic'"); add('doctor_appointments', 'priority_seq', 'INTEGER'); add('doctor_appointments', 'source', "TEXT NOT NULL DEFAULT 'clinic'"); add('doctor_appointments', 'priority_seq', 'INTEGER');
    this.h.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_patients_sync_id ON patients(sync_id) WHERE sync_id IS NOT NULL; CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_sync_id ON bookings(sync_id) WHERE sync_id IS NOT NULL; CREATE TABLE IF NOT EXISTS sync_outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, centre TEXT NOT NULL DEFAULT '', entity TEXT NOT NULL, record_id TEXT NOT NULL, op TEXT NOT NULL, updated_at INTEGER NOT NULL, payload TEXT NOT NULL, UNIQUE(centre,entity,record_id)); CREATE TABLE IF NOT EXISTS sync_versions(entity TEXT NOT NULL, record_id TEXT NOT NULL, updated_at INTEGER NOT NULL, op TEXT NOT NULL, PRIMARY KEY(entity,record_id));`);
    this.run("UPDATE patients SET sync_id=lower(hex(randomblob(16))) WHERE sync_id IS NULL OR sync_id=''");
    this.run("UPDATE bookings SET sync_id=lower(hex(randomblob(16))) WHERE sync_id IS NULL OR sync_id=''");
    this.run('UPDATE bookings SET patient_sync_id=(SELECT sync_id FROM patients WHERE patients.id=bookings.patient_id) WHERE patient_sync_id IS NULL');
    this.run('UPDATE patients SET updated_at=COALESCE(updated_at,created_at,0) WHERE updated_at IS NULL');
    this.run('UPDATE bookings SET updated_at=COALESCE(updated_at,created_at,0) WHERE updated_at IS NULL');
    this.run('UPDATE doctor_appointments SET updated_at=COALESCE(updated_at,created_at,0) WHERE updated_at IS NULL');
    // v2 (floor view): arrival + session timers survive restarts; auto tags are distinguishable from manual ones
    add('patients', 'pref_time', 'TEXT'); add('bookings', 'arrived_at', 'INTEGER'); add('bookings', 'timer_start', 'INTEGER'); add('bookings', 'timer_min', 'INTEGER'); add('patient_tags', 'auto', 'INTEGER NOT NULL DEFAULT 0');
    add('therapists', 'schedule', 'TEXT'); add('doctors', 'schedule', 'TEXT'); add('doctor_appointments', 'wa_sent_at', 'INTEGER'); add('doctor_appointments', 'entered_at', 'INTEGER'); add('doctor_appointments', 'in_started', 'INTEGER'); add('doctor_appointments', 'consult_seconds', 'INTEGER NOT NULL DEFAULT 0'); add('doctor_appointments', 'away_count', 'INTEGER NOT NULL DEFAULT 0'); add('doctor_appointments', 'away_at', 'INTEGER');
    add('doctor_appointments', 'missing', 'TEXT'); add('doctor_appointments', 'kind', "TEXT NOT NULL DEFAULT 'doctor'"); add('doctor_appointments', 'time', 'TEXT'); add('doctor_appointments', 'client_id', 'TEXT'); add('doctor_appointments', 'note', 'TEXT'); add('patients', 'pref_hint', 'TEXT'); add('tags', 'mode', "TEXT NOT NULL DEFAULT 'both'"); add('patient_groups', 'system', 'INTEGER NOT NULL DEFAULT 0'); add('patients', 'session_min', 'INTEGER'); add('doctor_appointments', 'cc_alert', 'INTEGER NOT NULL DEFAULT 0'); add('doctor_appointments', 'cc_state', 'TEXT'); this.h.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_da_client ON doctor_appointments(client_id) WHERE client_id IS NOT NULL');
    if (!cols('sync_outbox').has('centre')) {
      this.h.exec('ALTER TABLE sync_outbox RENAME TO sync_outbox_legacy; CREATE TABLE sync_outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, centre TEXT NOT NULL DEFAULT \'\', entity TEXT NOT NULL, record_id TEXT NOT NULL, op TEXT NOT NULL, updated_at INTEGER NOT NULL, payload TEXT NOT NULL, UNIQUE(centre,entity,record_id)); INSERT OR IGNORE INTO sync_outbox(centre,entity,record_id,op,updated_at,payload) SELECT \'\',entity,record_id,op,updated_at,payload FROM sync_outbox_legacy; DROP TABLE sync_outbox_legacy;');
    }
    this.h.exec("UPDATE tags SET effect='vip' WHERE name='VIP' AND system=0 AND effect=''; UPDATE tags SET effect='committed',system=1 WHERE name='ملتزم' AND effect=''");
    for (const t of DEFAULT_TAGS) if (!this.get('SELECT 1 x FROM tags WHERE effect=? AND effect!=\'\'', t.effect) && t.effect) this.run('INSERT INTO tags(name,name_en,tone,effect,system,color,mode) VALUES(?,?,?,?,?,?,?)', t.name, t.name_en, t.tone, t.effect, t.system, t.color, t.mode || 'both');
    this.h.prepare("UPDATE settings SET value='2' WHERE key='schema_version'").run();
    if (!this.get("SELECT 1 x FROM settings WHERE key='mig_manual_tags'")) { for (const r of this.all("SELECT id,perms FROM secretaries")) { try { const pp = JSON.parse(r.perms || '[]'); if (pp.includes('edit_patient') && !pp.includes('manual_tags')) this.run('UPDATE secretaries SET perms=? WHERE id=?', JSON.stringify([...pp, 'manual_tags']), r.id); } catch { /* keep */ } } this.run("INSERT OR REPLACE INTO settings(key,value) VALUES('mig_manual_tags','1')"); }
    this.h.exec("UPDATE secretaries SET role='admin' WHERE role IN ('manager','god')"); // only secretary + admin exist now
    this._installSyncTriggers();
    this._seedSyncOutbox();
  }
  _seed() {
    if (!this.getSetting('seed.rulesV1', false)) { // default automatic-tag rules (editable in Settings > Tags)
      const tg = (e) => (this.get('SELECT id FROM tags WHERE effect=?', e) || {}).id; const lm = Number(this.getSetting('laggardMisses', 2)) || 2;
      for (const [eff, logic, conds] of [['late_slots', 'or', [{ type: 'missed', n: lm }]], ['absent', 'or', [{ type: 'absent_days', n: 7 }, { type: 'no_reply', n: 2 }]], ['dropout', 'or', [{ type: 'absent_days', n: 30 }, { type: 'no_reply', n: 4 }]]]) {
        const id = tg(eff); if (id && !this.get('SELECT 1 x FROM tag_rules WHERE tag_id=?', id)) this.run('INSERT INTO tag_rules(tag_id,logic,conds,enabled) VALUES(?,?,?,1)', id, logic, JSON.stringify(conds));
      }
      this.setSetting('seed.rulesV1', true);
    }
    if (!this.getSetting('seed.groupsV1', false)) { // built-in groups: فردي = Sun/Tue/Thu, زوجي = Mon/Wed/Sat (days drive the automatic schedule)
      for (const g of [{ name: 'فردي', days: [0, 2, 4], color: '#4a7fb5' }, { name: 'زوجي', days: [1, 3, 6], color: '#c58a3c' }]) {
        const ex = this.get('SELECT id FROM patient_groups WHERE name=?', g.name);
        if (ex) this.run('UPDATE patient_groups SET days=?,gap_days=1,repeat_weeks=1,system=1,active=1 WHERE id=?', JSON.stringify(g.days), ex.id);
        else this.run('INSERT INTO patient_groups(name,days,gap_days,per_day,repeat_weeks,color,active,system) VALUES(?,?,1,NULL,1,?,1,1)', g.name, JSON.stringify(g.days), g.color);
      }
      this.setSetting('seed.groupsV1', true);
    }
    if (!this.getSetting('seed.groupsV2', false)) { // يومي = every working day (closed days are skipped by the planner)
      if (!this.get('SELECT id FROM patient_groups WHERE name=?', 'يومي')) this.run('INSERT INTO patient_groups(name,days,gap_days,per_day,repeat_weeks,color,active,system) VALUES(?,?,1,NULL,1,?,1,1)', 'يومي', JSON.stringify([0, 1, 2, 3, 4, 5, 6]), '#3f8f6b');
      this.setSetting('seed.groupsV2', true);
    }
    if (this.h.prepare('SELECT COUNT(*) c FROM tags').get().c === 0) {
      const ins = this.h.prepare('INSERT INTO tags(name,name_en,tone,effect,system,color,mode) VALUES(?,?,?,?,?,?,?)');
      for (const t of DEFAULT_TAGS) ins.run(t.name, t.name_en, t.tone, t.effect, t.system, t.color, t.mode || 'both');
    }
  }
  _seedSyncOutbox() {
    if (this.getSetting('sync.outboxSeeded', false)) return;
    const enqueue = (entity, table, id, cols) => {
      for (const row of this.all(`SELECT * FROM ${table} WHERE sync_id IS NOT NULL`)) {
        const payload = Object.fromEntries(cols.filter((c) => c !== 'id' && row[c] !== undefined).map((c) => [c, row[c]]));
        const updatedAt = Number(row.updated_at || row.created_at || 0);
        this.run('INSERT OR IGNORE INTO sync_outbox(centre,entity,record_id,op,updated_at,payload) VALUES(?,?,?,?,?,?)', this.getSetting('account', {}).center || '', entity, String(row.sync_id), 'upsert', updatedAt, JSON.stringify(payload));
        this.run("INSERT OR IGNORE INTO sync_versions(entity,record_id,updated_at,op) VALUES(?,?,?,'upsert')", entity, String(row.sync_id), updatedAt);
      }
    };
    enqueue('patients', 'patients', 'sync_id', ['id', 'sync_id', 'name', 'age', 'gender', 'phone', 'phone2', 'address', 'notes', 'barcode', 'ext_ref', 'group_id', 'status', 'status_at', 'status_reason', 'created_at', 'updated_at', 'pref_time']);
    enqueue('bookings', 'bookings', 'sync_id', ['id', 'sync_id', 'patient_sync_id', 'series_id', 'type_id', 'device_id', 'therapist_id', 'date', 'time', 'end_time', 'seq', 'total', 'status', 'price', 'wa_status', 'note', 'attended_at', 'created_at', 'updated_at', 'arrived_at', 'timer_start', 'timer_min']);
    this.setSetting('sync.outboxSeeded', true);
  }
  _installSyncTriggers() {
    const tracked = {
      patients: ['id', 'sync_id', 'name', 'age', 'gender', 'phone', 'phone2', 'address', 'notes', 'barcode', 'ext_ref', 'group_id', 'status', 'status_at', 'status_reason', 'created_at', 'updated_at', 'pref_time'],
      bookings: ['id', 'sync_id', 'patient_id', 'patient_sync_id', 'series_id', 'type_id', 'device_id', 'therapist_id', 'date', 'time', 'end_time', 'seq', 'total', 'status', 'price', 'wa_status', 'note', 'attended_at', 'created_by', 'created_at', 'updated_at', 'arrived_at', 'timer_start', 'timer_min'],
    };
    for (const [table, cols] of Object.entries(tracked)) {
      const entity = table;
      const fields = cols.filter((c) => c !== 'id').map((c) => `'${c}',NEW.${c}`).join(',');
      const write = (op, id, updated, data) => `INSERT INTO sync_versions(entity,record_id,updated_at,op) VALUES('${entity}',${id},${updated},'${op}') ON CONFLICT(entity,record_id) DO UPDATE SET updated_at=excluded.updated_at,op=excluded.op; INSERT INTO sync_outbox(centre,entity,record_id,op,updated_at,payload) VALUES(COALESCE((SELECT json_extract(value,'$.center') FROM settings WHERE key='account'),(SELECT json_extract(value,'$') FROM settings WHERE key='sync.center'),''),'${entity}',${id},'${op}',${updated},${data}) ON CONFLICT(centre,entity,record_id) DO UPDATE SET op=excluded.op,updated_at=excluded.updated_at,payload=excluded.payload;`;
      this.h.exec(`
        DROP TRIGGER IF EXISTS ${table}_sync_insert;
        DROP TRIGGER IF EXISTS ${table}_sync_update;
        DROP TRIGGER IF EXISTS ${table}_sync_delete;
        CREATE TRIGGER ${table}_sync_insert AFTER INSERT ON ${table}
        WHEN COALESCE((SELECT value FROM settings WHERE key='sync.suppress'),'false')!='true'
        BEGIN
          UPDATE ${table} SET sync_id=COALESCE(NEW.sync_id,lower(hex(randomblob(16)))), updated_at=COALESCE(NEW.updated_at,CAST((julianday('now')-2440587.5)*86400000 AS INTEGER))${table === 'bookings' ? ', patient_sync_id=COALESCE(NEW.patient_sync_id,(SELECT sync_id FROM patients WHERE id=NEW.patient_id))' : ''} WHERE id=NEW.id;
          ${write('upsert', `(SELECT sync_id FROM ${table} WHERE id=NEW.id)`, `(SELECT updated_at FROM ${table} WHERE id=NEW.id)`, `(SELECT json_object(${fields.replace(/NEW\./g, table + '.')}) FROM ${table} WHERE id=NEW.id)`)}
        END;
        CREATE TRIGGER ${table}_sync_update AFTER UPDATE OF ${cols.filter((c) => !['id', 'sync_id', 'updated_at', ...(table === 'bookings' ? ['patient_sync_id'] : [])].includes(c)).join(',')} ON ${table}
        WHEN COALESCE((SELECT value FROM settings WHERE key='sync.suppress'),'false')!='true'
        BEGIN
          UPDATE ${table} SET updated_at=MAX(COALESCE(NEW.updated_at,0),CAST((julianday('now')-2440587.5)*86400000 AS INTEGER),COALESCE(OLD.updated_at,0)+1)${table === 'bookings' ? ', patient_sync_id=COALESCE(NEW.patient_sync_id,(SELECT sync_id FROM patients WHERE id=NEW.patient_id))' : ''} WHERE id=NEW.id;
          ${write('upsert', `NEW.sync_id`, `(SELECT updated_at FROM ${table} WHERE id=NEW.id)`, `(SELECT json_object(${fields.replace(/NEW\./g, table + '.')}) FROM ${table} WHERE id=NEW.id)`)}
        END;
        CREATE TRIGGER ${table}_sync_delete AFTER DELETE ON ${table}
        WHEN COALESCE((SELECT value FROM settings WHERE key='sync.suppress'),'false')!='true'
        BEGIN
          ${write('delete', `OLD.sync_id`, `MAX(COALESCE(OLD.updated_at,0)+1,CAST((julianday('now')-2440587.5)*86400000 AS INTEGER))`, "'{}'")}
        END;
      `);
    }
  }
  all(sql, ...p) { return this.h.prepare(sql).all(...p); }
  get(sql, ...p) { return this.h.prepare(sql).get(...p); }
  run(sql, ...p) {
    if (this.rewrite) sql = this.rewrite(sql); // core/repl.js: every new row gets an id from this PC's own range
    const result = this.h.prepare(sql).run(...p);
    if (this.onSyncQueued && /^(\s*)(INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE|DELETE\s+FROM)\s+["'`]?\s*(patients|bookings)\b/i.test(sql) && !this.syncApplying && !this.getSetting('sync.suppress', false)) { try { this.onSyncQueued(); } catch { /* sync wakeups must not break local writes */ } }
    return result;
  }
  setSyncWake(fn) { this.onSyncQueued = fn; }
  tx(fn) {
    this.h.exec('BEGIN IMMEDIATE');
    try { const r = fn(); this.h.exec('COMMIT'); return r; } catch (e) { this.h.exec('ROLLBACK'); throw e; }
  }
  // settings: deep-merged with defaults on read
  getSetting(key, fallback) {
    const r = this.get('SELECT value FROM settings WHERE key=?', key);
    return r ? json(r.value, fallback) : fallback;
  }
  setSetting(key, value) {
    this.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, JSON.stringify(value));
  }
  settings() {
    const out = JSON.parse(JSON.stringify(DEFAULTS));
    for (const r of this.all("SELECT key,value FROM settings WHERE key LIKE 's.%'")) {
      const k = r.key.slice(2); const v = json(r.value);
      out[k] = (v && typeof v === 'object' && !Array.isArray(v) && typeof out[k] === 'object' && out[k]) ? deepMerge(out[k], v) : v;
    }
    return out;
  }
  saveSettings(patch) { for (const [k, v] of Object.entries(patch)) this.setSetting('s.' + k, v); return this.settings(); }
  snapshot(destFile) { this.h.exec(`VACUUM INTO '${destFile.replace(/'/g, "''")}'`); }
  close() { try { this.h.close(); } catch { /* already closed */ } }
}
function deepMerge(a, b) {
  const o = { ...a };
  for (const k of Object.keys(b)) o[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) ? deepMerge(a[k], b[k]) : b[k];
  return o;
}
module.exports = { DB, SCHEMA_VERSION };
