'use strict';

const ENTITIES = {
  patients: {
    table: 'patients', id: 'sync_id', localId: 'id',
    cols: ['name', 'age', 'gender', 'phone', 'phone2', 'address', 'notes', 'barcode', 'ext_ref', 'group_id', 'status', 'status_at', 'status_reason', 'created_at', 'updated_at', 'pref_time'],
  },
  bookings: {
    table: 'bookings', id: 'sync_id', localId: 'id',
    cols: ['patient_sync_id', 'series_id', 'type_id', 'device_id', 'therapist_id', 'date', 'time', 'end_time', 'seq', 'total', 'status', 'price', 'wa_status', 'note', 'attended_at', 'created_at', 'updated_at', 'arrived_at', 'timer_start', 'timer_min'],
  },
};
const PUSH_BATCH = 100;
const asJSON = (s) => { try { return JSON.parse(s); } catch { return null; } };

function create({ db, request, center = () => (db.getSetting('account', {}) || {}).center || '', role = () => db.getSetting('sync.role', 'primary'), onStatus = () => {}, setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout, setIntervalFn = setInterval, clearIntervalFn = clearInterval, now = Date.now }) {
  let debounce = null, retryTimer = null, periodicTimer = null, running = false, closed = false, rerun = false, activeCenter = '';
  let lastState = 'up-to-date';
  const setState = (state, extra = {}) => { lastState = state; try { onStatus({ state, at: now(), ...extra }); } catch { /* UI notification must not interrupt sync */ } };
  const queuePush = (delay = 2000) => {
    if (closed) return;
    clearTimeoutFn(debounce);
    debounce = setTimeoutFn(() => { debounce = null; run().catch(() => {}); }, delay);
  };
  const applyChange = (change) => {
    const spec = ENTITIES[change.entity]; if (!spec) return false;
    const local = db.get(`SELECT * FROM ${spec.table} WHERE ${spec.id}=?`, String(change.id));
    const outbox = db.get('SELECT updated_at,op,payload FROM sync_outbox WHERE centre=? AND entity=? AND record_id=?', activeCenter, change.entity, String(change.id));
    const version = db.get('SELECT updated_at,op FROM sync_versions WHERE entity=? AND record_id=?', change.entity, String(change.id));
    const localAt = Math.max(local ? Number(local.updated_at || local.created_at || 0) : -1, version ? Number(version.updated_at) : -1, outbox ? Number(outbox.updated_at) : -1);
    if (localAt >= Number(change.updatedAt) && (local || version || outbox)) {
      if (localAt > Number(change.updatedAt)) {
        if (local) enqueue(change.entity, local);
        else if (outbox) db.run('UPDATE sync_outbox SET updated_at=? WHERE centre=? AND entity=? AND record_id=?', localAt, activeCenter, change.entity, String(change.id));
        else if (version && version.op === 'delete') db.run('INSERT INTO sync_outbox(centre,entity,record_id,op,updated_at,payload) VALUES(?,?,?,?,?,?) ON CONFLICT(centre,entity,record_id) DO UPDATE SET op=excluded.op,updated_at=excluded.updated_at,payload=excluded.payload', activeCenter, change.entity, String(change.id), 'delete', localAt, '{}');
      }
      return false;
    }
    db.tx(() => {
      db.run("INSERT INTO settings(key,value) VALUES('sync.suppress','true') ON CONFLICT(key) DO UPDATE SET value='true'");
      try {
        db.run('INSERT INTO sync_versions(entity,record_id,updated_at,op) VALUES(?,?,?,?) ON CONFLICT(entity,record_id) DO UPDATE SET updated_at=excluded.updated_at,op=excluded.op', change.entity, String(change.id), Number(change.updatedAt), change.op);
        if (change.op === 'delete') {
          if (change.entity === 'patients' && local) {
            db.run('DELETE FROM bookings WHERE patient_id=?', local.id);
            db.run('DELETE FROM patient_tags WHERE patient_id=?', local.id);
            db.run('DELETE FROM rating_links WHERE patient_id=?', local.id);
          }
          if (local) db.run(`DELETE FROM ${spec.table} WHERE id=?`, local.id);
          return;
        }
        const data = change.data || {};
        if (change.entity === 'bookings' && data.patient_sync_id) {
          const p = db.get('SELECT id FROM patients WHERE sync_id=?', String(data.patient_sync_id));
          if (!p) { // Wait for the referenced patient change before applying this booking.
            throw Object.assign(new Error('SYNC_PARENT_MISSING'), { code: 'SYNC_PARENT_MISSING' });
          }
          data.patient_id = p.id;
        }
        const values = { ...data, [spec.id]: String(change.id), updated_at: Number(change.updatedAt) };
        if (change.entity === 'patients' && !values.name) throw new Error('sync patient missing name');
        if (change.entity === 'bookings' && (!values.patient_id || !values.date || !values.time || !values.end_time)) throw new Error('sync booking missing required fields');
        if (local) {
          const cols = spec.cols.filter((c) => Object.hasOwn(values, c));
          db.run(`UPDATE ${spec.table} SET ${cols.map((c) => `${c}=?`).join(',')} WHERE id=?`, ...cols.map((c) => values[c] ?? null), local.id);
        } else {
          const cols = [spec.id, ...spec.cols.filter((c) => Object.hasOwn(values, c))];
          db.run(`INSERT INTO ${spec.table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`, ...cols.map((c) => values[c] ?? null));
        }
      } finally {
        db.run("DELETE FROM settings WHERE key='sync.suppress'");
      }
    });
    return true;
  };
  const enqueue = (entity, row) => {
    const spec = ENTITIES[entity]; if (!spec || !row || !row[spec.id]) return;
    const payload = Object.fromEntries(spec.cols.filter((c) => row[c] !== undefined).map((c) => [c, row[c]]));
    const centre = (db.getSetting('account', {}) || {}).center || activeCenter || center() || '';
    db.run('INSERT INTO sync_outbox(centre,entity,record_id,op,updated_at,payload) VALUES(?,?,?,?,?,?) ON CONFLICT(centre,entity,record_id) DO UPDATE SET op=excluded.op,updated_at=excluded.updated_at,payload=excluded.payload', centre, entity, String(row[spec.id]), 'upsert', Number(row.updated_at || row.created_at || now()), JSON.stringify(payload));
    db.run('INSERT INTO sync_versions(entity,record_id,updated_at,op) VALUES(?,?,?,?) ON CONFLICT(entity,record_id) DO UPDATE SET updated_at=excluded.updated_at,op=excluded.op', entity, String(row[spec.id]), Number(row.updated_at || row.created_at || now()), 'upsert');
  };
  const pushOutbox = async () => {
    const rows = db.all('SELECT * FROM sync_outbox WHERE centre=? ORDER BY id LIMIT ?', activeCenter, PUSH_BATCH);
    if (!rows.length) return 0;
    const changes = rows.map((r) => ({ entity: r.entity, id: r.record_id, op: r.op, updatedAt: Number(r.updated_at), ...(r.op === 'upsert' ? { data: asJSON(r.payload) || {} } : {}) }));
    const response = await request('POST', '/sync', { changes });
    if (!response || response.status < 200 || response.status >= 300) throw new Error(`SYNC_PUSH_${response && response.status || 'OFFLINE'}`);
    for (let i = 0; i < rows.length; i++) db.run('DELETE FROM sync_outbox WHERE id=? AND updated_at=?', rows[i].id, rows[i].updated_at);
    return rows.length;
  };
  const pullChanges = async () => {
    let cursor = Number(db.getSetting('last_sync_cursor:' + activeCenter, db.getSetting('last_sync_cursor', 0))) || 0, applied = 0;
    const deferred = [];
    for (let page = 0; page < 100; page++) {
      const response = await request('GET', `/sync?since=${cursor}&limit=200`);
      if (!response || response.status < 200 || response.status >= 300) throw new Error(`SYNC_PULL_${response && response.status || 'OFFLINE'}`);
      const result = response.data || response.json && (response.json.data || response.json);
      if (!result || !Array.isArray(result.changes) || !Number.isSafeInteger(Number(result.cursor))) throw new Error('SYNC_BAD_RESPONSE');
      let pending = [...deferred.splice(0), ...result.changes];
      for (let pass = 0; pass < 3 && pending.length; pass++) {
        const again = [];
        for (const change of pending) {
          try { if (applyChange(change)) applied++; }
          catch (e) { if (e.code === 'SYNC_PARENT_MISSING') { again.push(change); continue; } throw e; }
        }
        pending = again;
      }
      deferred.push(...pending);
      cursor = Number(result.cursor);
      if (!deferred.length) { db.setSetting('last_sync_cursor:' + activeCenter, cursor); db.setSetting('last_sync_cursor', cursor); }
      if (!result.hasMore || cursor >= Number(result.latestCursor || cursor)) break;
    }
    if (deferred.length) throw Object.assign(new Error('SYNC_PARENT_MISSING'), { code: 'SYNC_PARENT_MISSING' });
    return { cursor, applied };
  };
  async function run() {
    if (closed) return { ok: false, closed: true };
    if (running) { rerun = true; return { ok: false, busy: true }; }
    activeCenter = String(center() || (db.getSetting('account', {}) || {}).center || '');
    if (!activeCenter) { setState('offline', { error: 'NO_CENTER', queued: db.get('SELECT COUNT(*) n FROM sync_outbox').n }); return { ok: false, error: 'NO_CENTER' }; }
    // Older local data created before the first linked sign-in has no centre association yet.
    db.run("UPDATE sync_outbox SET centre=? WHERE centre=''", activeCenter);
    const mode = role() === 'receiver' ? 'receiver' : 'primary';
    const initKey = 'sync.initialized:' + activeCenter;
    const initial = !db.getSetting(initKey, false);
    const prePullRows = db.all('SELECT id,updated_at FROM sync_outbox WHERE centre=?', activeCenter);
    running = true; setState('syncing', { role: mode }); let pushed = 0;
    try {
      do {
        rerun = false;
        if (mode === 'primary' || !initial) pushed += await pushOutbox();
        const pulled = await pullChanges();
        if (mode === 'receiver' && initial) {
          // First contact is pull-only; discard pre-existing local snapshots so they cannot replace the chosen primary dataset.
          for (const row of prePullRows) db.run('DELETE FROM sync_outbox WHERE centre=? AND id=? AND updated_at=?', activeCenter, row.id, row.updated_at);
        }
        if (initial) db.setSetting(initKey, true);
        if (pulled.applied) rerun = true; // push locally newer conflict winners after pull
      } while (rerun && !closed);
      clearTimeoutFn(retryTimer); retryTimer = null; setState('up-to-date', { pushed, cursor: Number(db.getSetting('last_sync_cursor:' + activeCenter, db.getSetting('last_sync_cursor', 0))) || 0 });
      return { ok: true, pushed, cursor: Number(db.getSetting('last_sync_cursor', 0)) || 0 };
    } catch (e) {
      setState('offline', { error: String(e.message || e), queued: db.get('SELECT COUNT(*) n FROM sync_outbox').n });
      if (!closed && !retryTimer) retryTimer = setTimeoutFn(() => { retryTimer = null; run().catch(() => {}); }, 60000);
      return { ok: false, error: String(e.message || e) };
    } finally { running = false; if (rerun && !closed) queuePush(0); }
  }
  const wake = () => queuePush(2000);
  db.setSyncWake(wake);
  const api = {
    start() { closed = false; db.setSyncWake(wake); if (!periodicTimer) periodicTimer = setIntervalFn(() => { if (!closed) run().catch(() => {}); }, 60000); if (!closed) queuePush(0); },
    onReconnect() { return run(); },
    onLocalChange: wake,
    syncNow: run,
    status: () => ({ state: running ? 'syncing' : (lastState || 'up-to-date'), cursor: Number(db.getSetting('last_sync_cursor:' + activeCenter, db.getSetting('last_sync_cursor', 0))) || 0, queued: activeCenter ? db.get('SELECT COUNT(*) n FROM sync_outbox WHERE centre=?', activeCenter).n : db.get('SELECT COUNT(*) n FROM sync_outbox').n }),
    stop() { closed = true; lastState = 'offline'; clearTimeoutFn(debounce); clearTimeoutFn(retryTimer); clearIntervalFn(periodicTimer); db.setSyncWake(null); },
  };
  return api;
}

module.exports = { create, ENTITIES };
