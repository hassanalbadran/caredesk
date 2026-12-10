// CareDesk Link — room logic (one room per centre). Pure JS: the Durable Object only supplies sockets + storage, so it is unit-testable.
// Wire protocol (JSON text frames):
//   desktop -> hub : {t:'hello',name,version} | {t:'hb'} | {t:'res',id,status,json} | {t:'event',name,data,push?}
//   hub -> desktop : {t:'req',id,method,path,body} (== the local HTTP API)  | {t:'cmd',id,cmd,args}
import { ReplCore } from './repl.js';
export const LIVE_MS = 120000, CALL_MS = 12000, QUEUE_MAX = 300, QUEUE_TTL = 7 * 24 * 3600000, EV_MAX = 100, MAX_TRIES = 8, QUEUE_HEADROOM_MIN = 100; // a call-centre runs 24/7: bookings wait up to a week (closed days) for the clinic PC
const SYNC_BATCH_MAX = 200, SYNC_BODY_MAX = 800000, SYNC_ENTITY_MAX = 200000, SYNC_LOG = 'syncChange:', SYNC_ENTITIES = new Set(['patients', 'bookings', 'doctor_appointments']), SYNC_OPS = new Set(['upsert', 'delete']);
const syncLogKey = (cursor) => SYNC_LOG + String(cursor).padStart(16, '0');
const stable = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}') : JSON.stringify(v));
const DAY = /^\d{4}-\d{2}-\d{2}$/, CID = /^[\w-]{6,40}$/;
const QUEUABLE = /^POST api\/appointments$/;
export const ARCHIVE_DAYS = 400, AP = 'ap:', ARCHIVE_MAX_ROWS = 3000; // bookings the clinic PC reported are kept so the call-centre can still read them while the PC is off

export class RoomCore {
  // sockets(): [{ws, info}] · touch(ws, patch) · storage: {get,put,delete,list} · push(evt) · now() · callCenterIds: optional allow-list of call-centre labels
  constructor({ sockets, touch, storage, push = async () => {}, scheduleFlush = null, callCenterIds = [], now = Date.now }) { Object.assign(this, { sockets, touch, storage, push, scheduleFlush, now }); this.callCenterIds = new Set(callCenterIds); this.pending = new Map(); this.seq = 0; this.chain = Promise.resolve();
    this.repl = new ReplCore({ storage, mutex: (f) => this.mutex(f), touch: (ws, p) => this.touch(ws, p), send: (ws, o) => { try { ws.send(JSON.stringify(o)); } catch { /* closing */ } }, others: (ws) => this.sockets().filter((s) => s.ws !== ws && s.info.rep).map((s) => s.ws) }); }
  mutex(fn) { const r = this.chain.then(fn, fn); this.chain = r.catch(() => {}); return r; } // storage read-modify-write must not interleave
  live() { return this.sockets().filter((s) => this.now() - (s.info.lastSeen || 0) < LIVE_MS).sort((a, b) => (b.info.connectedAt || 0) - (a.info.connectedAt || 0)); }
  async status() { return this.queueSnapshot(); }
  async queueSnapshot() {
    const q = (await this.storage.get('q')) || []; const live = this.live();
    return { online: live.length > 0, queued: q.length, queueLimit: QUEUE_MAX, canAcceptCallCenter: q.length < QUEUE_MAX, reason: live.length ? 'clinic-online' : 'clinic-offline', lastOnline: (await this.storage.get('last')) || null,
      devices: this.sockets().map((s) => ({ name: s.info.name || '', version: s.info.version || '', connectedAt: s.info.connectedAt || 0, lastSeen: s.info.lastSeen || 0, live: this.now() - (s.info.lastSeen || 0) < LIVE_MS })) };
  }
  // ---- change log used by the Android app / PC sync (patients, bookings, doctor_appointments): the hub keeps the NEWEST version of every row and a cursor ----
  _validSyncChange(c) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return 'change must be an object'; if (!SYNC_ENTITIES.has(c.entity)) return 'unsupported entity';
    if (typeof c.id !== 'string' && !(Number.isSafeInteger(c.id) && c.id > 0)) return 'id must be a positive integer or non-empty string'; if (typeof c.id === 'string' && (!c.id.trim() || c.id.length > 160)) return 'invalid id';
    if (!SYNC_OPS.has(c.op)) return 'unsupported operation'; if (!Number.isSafeInteger(c.updatedAt) || c.updatedAt < 0) return 'updatedAt must be a non-negative integer timestamp';
    if (c.op === 'upsert' && (!c.data || typeof c.data !== 'object' || Array.isArray(c.data))) return 'upsert requires object data'; if (c.op === 'delete' && c.data != null) return 'delete must not include data';
    if (c.data && JSON.stringify(c.data).length > SYNC_ENTITY_MAX) return 'entity payload too large'; return null;
  }
  async syncPost(batch) {
    if (!batch || typeof batch !== 'object' || Array.isArray(batch) || !Array.isArray(batch.changes)) return { status: 400, body: { ok: false, error: 'changes must be an array' } };
    if (!batch.changes.length || batch.changes.length > SYNC_BATCH_MAX) return { status: 400, body: { ok: false, error: `changes must contain 1-${SYNC_BATCH_MAX} items` } };
    if (JSON.stringify(batch).length > SYNC_BODY_MAX) return { status: 413, body: { ok: false, error: 'sync batch too large' } };
    for (let i = 0; i < batch.changes.length; i++) { const err = this._validSyncChange(batch.changes[i]); if (err) return { status: 400, body: { ok: false, error: err, index: i } }; }
    return { status: 200, body: await this.mutex(async () => {
      let cursor = Number((await this.storage.get('syncCursor')) || 0); let applied = 0;
      for (const inc of batch.changes) {
        const key = 'syncRow:' + inc.entity + ':' + String(inc.id), cur = await this.storage.get(key);
        if (cur && (cur.updatedAt > inc.updatedAt || (cur.updatedAt === inc.updatedAt && stable(cur.change) >= stable({ entity: inc.entity, id: inc.id, op: inc.op, updatedAt: inc.updatedAt, ...(inc.op === 'upsert' ? { data: inc.data } : {}) })))) continue;
        const change = { entity: inc.entity, id: inc.id, op: inc.op, updatedAt: inc.updatedAt, ...(inc.op === 'upsert' ? { data: inc.data } : {}) }; cursor++;
        if (cur && cur.cursor) await this.storage.delete(syncLogKey(cur.cursor)); // only the newest version of a row is kept, so the log never grows past the number of rows
        await this.storage.put(key, { updatedAt: inc.updatedAt, change, cursor }); await this.storage.put(syncLogKey(cursor), { cursor, change }); applied++;
      }
      await this.storage.put('syncCursor', cursor);
      if (applied) for (const s of this.sockets()) { try { s.ws.send(JSON.stringify({ t: 'sync:available', cursor })); } catch { /* closing */ } }
      return { accepted: batch.changes.length, applied, cursor };
    }) };
  }
  async syncGet(since = 0, limit = 200) {
    const cursor = Number((await this.storage.get('syncCursor')) || 0); const rows = since < cursor ? await this.storage.list({ prefix: SYNC_LOG, start: syncLogKey(since + 1), limit }) : new Map();
    const changes = [...rows.values()].filter((x) => x.cursor > since && x.cursor <= cursor).sort((a, b) => a.cursor - b.cursor).slice(0, limit);
    const next = changes.length ? changes[changes.length - 1].cursor : cursor; // nothing left after `since` (older versions were compacted away): jump to the head instead of looping
    return { changes: changes.map((x) => ({ ...x.change, cursor: x.cursor })), cursor: next, latestCursor: cursor, hasMore: next < cursor };
  }

  // ---- archive: a copy of what the clinic PC last reported per day (replaces the old Google Sheet mirror). Writes only the rows that changed. ----
  _range(path) { const u = new URLSearchParams(path.split('?')[1] || ''); if ([...u.keys()].some((k) => !['date', 'from', 'to'].includes(k))) return null; /* a filtered query is not the whole day */ const date = u.get('date'), from = date || u.get('from'), to = date || u.get('to'); return DAY.test(String(from)) && DAY.test(String(to)) && from <= to ? { from, to } : null; }
  async mirror(path, rows) {
    const r = this._range(path); if (!r || !Array.isArray(rows)) return 0; const { from, to } = r; const keep = new Set(); const put = {}; let n = 0;
    for (const x of rows.slice(0, ARCHIVE_MAX_ROWS)) { const d = String(x.date || (from === to ? from : '')); if (!DAY.test(d) || d < from || d > to || x.id == null || x.pending || x.status === 'pending') continue; const k = AP + d + ':' + String(x.id).padStart(12, '0'); keep.add(k); put[k] = { ...x, date: d }; }
    return this.mutex(async () => {
      const old = await this.storage.list({ prefix: AP, start: AP + from, end: AP + to + '\uffff', limit: ARCHIVE_MAX_ROWS * 2 }); const del = [];
      for (const [k, v] of old) { if (!keep.has(k)) del.push(k); else if (stable(v) === stable(put[k])) delete put[k]; }
      for (const [k, v] of Object.entries(put)) { await this.storage.put(k, v); n++; }
      for (let i = 0; i < del.length; i += 100) { await this.storage.delete(del.slice(i, i + 100)); n += Math.min(100, del.length - i); }
      const day = Math.floor(this.now() / 864e5); if (Number(await this.storage.get('apPruned')) !== day) { await this.storage.put('apPruned', day); const cut = new Date(this.now() - ARCHIVE_DAYS * 864e5).toISOString().slice(0, 10); const dead = [...(await this.storage.list({ prefix: AP, end: AP + cut, limit: 100 })).keys()]; if (dead.length) await this.storage.delete(dead); }
      return n;
    });
  }
  async archived(path) { const r = this._range(path); if (!r) return []; return [...(await this.storage.list({ prefix: AP, start: AP + r.from, end: AP + r.to + '\uffff', limit: ARCHIVE_MAX_ROWS })).values()]; }

  roundTrip(frame, timeout = CALL_MS) {
    const dev = this.live()[0]; if (!dev) return Promise.resolve({ status: 503, json: { ok: false, error: 'offline' } });
    const id = 'r' + (++this.seq) + '_' + this.now().toString(36);
    return new Promise((resolve) => {
      const t = setTimeout(() => { this.pending.delete(id); resolve({ status: 504, json: { ok: false, error: 'timeout' } }); }, timeout);
      this.pending.set(id, (r) => { clearTimeout(t); resolve(r); });
      try { dev.ws.send(JSON.stringify({ ...frame, id })); } catch { clearTimeout(t); this.pending.delete(id); resolve({ status: 503, json: { ok: false, error: 'offline' } }); }
    });
  }
  // What the clinic PC tells the hub once (doctors + hours): tiny, kept so the call-centre keeps working while the PC is off.
  // Plane webhook: verified against the secret the clinic PC registered (or an optional env fallback), then handed to the PC; dropped (not queued) while it is off
  async planeWebhook(raw, sig, fallback) {
    const stored = (await this.storage.get('planeSecrets')) || []; const secs = [...(Array.isArray(stored) ? stored : []), (await this.storage.get('planeSecret')) || fallback].filter(Boolean); let good = false; for (const sec of secs) { if (await hmacOk(sec, raw, sig)) { good = true; break; } } if (!good) return { status: 401, json: { ok: false, error: 'bad signature' } };
    if (!this.live().length) return { status: 200, json: { ok: true, offline: true } };
    let b; try { b = JSON.parse(raw); } catch { return { status: 400, json: { ok: false, error: 'invalid JSON' } }; }
    return this.roundTrip({ t: 'req', method: 'POST', path: 'api/plane/webhook', body: b });
  }
  async doctors() { return (await this.storage.get('doctors')) || null; }
  // ---- bookings (the only write the call-centre may make) ----
  // Clinic PC on  -> delivered at once (the caller gets the real queue number). Clinic PC off -> stored here and delivered, in order, when it connects.
  // Who is a call-centre is decided by the key the request came with (role 'cc', set by index.js) — never by a field in the body.
  async _book(method, path, b, role) {
    const cc = role === 'cc' || (role == null && b.source === 'callcenter'); let body = b; // role is always set by index.js; the body fallback only serves direct calls (tests, tools)
    if (cc) {
      const id = String(b.callCenterId || 'callcenter'); if (!/^[a-z0-9_-]{2,40}$/.test(id) || (this.callCenterIds.size && !this.callCenterIds.has(id))) return { status: 403, json: { ok: false, error: `call-centre id "${id.slice(0, 40)}" is not registered`, code: 'CC_ID' } };
      body = { ...b, source: 'callcenter', callCenterId: id };
    }
    if (this.live().length) {
      if (((await this.storage.get('q')) || []).length) await this.flush(); // earlier bookings first, so queue numbers follow the order people pressed "save"
      if (this.live().length) { const r = await this.roundTrip({ t: 'req', method, path, body }); if (!(r.status === 503 && r.json && r.json.error === 'offline')) return r; } // 504 is NOT retried here: the clinic may have saved it; the caller retries with the same clientId and the PC de-duplicates
    }
    if (!String(body.patientName || body.name || '').trim() || !DAY.test(String(body.date || ''))) return { status: 400, json: { ok: false, error: 'patientName and date (YYYY-MM-DD) are required' } };
    let expired = 0;
    const res = await this.mutex(async () => {
      const all = (await this.storage.get('q')) || [], q = all.filter((x) => this.now() - x.at < QUEUE_TTL); expired = all.length - q.length; const cid = CID.test(String(body.clientId || '')) ? String(body.clientId) : null;
      if (cid && q.some((x) => x.qid === cid)) return { status: 202, json: { ok: true, queued: true, duplicate: true, data: { id: null, seq: (q.find((x) => x.qid === cid) || {}).seq || null, missing: [], provisional: true }, queuedCount: q.length, queueLimit: QUEUE_MAX } }; // double tap / retry
      const limit = cc ? QUEUE_MAX : QUEUE_MAX - QUEUE_HEADROOM_MIN; // ordinary traffic can never use the last places: they are reserved for the call-centre
      if (q.length >= limit) return { status: 429, json: { ok: false, error: 'queue full', code: 'QUEUE_FULL', queued: q.length, limit } };
      const seq = cc ? await this._provisionalSeq(body, q) : 0; const item = { qid: cid || 'q' + this.now().toString(36) + (++this.seq), at: this.now(), method, path, body: seq ? { ...body, preferredSeq: seq } : body, tries: 0, ...(seq ? { seq } : {}) }; q.push(item); await this.storage.put('q', q);
      return { status: 202, json: { ok: true, queued: true, data: { id: null, seq: seq || null, missing: [], provisional: !!seq }, queuedCount: q.length, queueLimit: QUEUE_MAX } };
    });
    if (expired) await this.addEvent({ name: 'queued.expired', data: { count: expired } });
    if (this.live().length) { try { Promise.resolve(this.scheduleFlush ? this.scheduleFlush() : this.flush()).catch(() => {}); } catch { /* next hello flushes */ } } // the PC came back while we were storing
    return res;
  }
  // Queue number for a booking taken while the clinic PC is off: the next number after what the clinic last reported for that doctor/day (archive) and what is already waiting here.
  // The clinic PC keeps this number when the booking arrives (call-centre numbers have priority), so what the agent tells the patient stays true.
  async _provisionalSeq(body, q) {
    const did = Number(body.doctorId) || 0; if (!did || body.type === 'therapy' || body.kind === 'therapy' || !DAY.test(String(body.date || ''))) return 0;
    const d = (await this.doctors()) || {}; const arch = await this.archived('api/appointments?date=' + body.date);
    let m = Math.max(Number(d.blank) || 0, ...arch.filter((x) => Number(x.doctor_id) === did && x.kind !== 'therapy').map((x) => Number(x.seq) || 0), ...q.filter((x) => x.seq && Number((x.body || {}).doctorId) === did && (x.body || {}).date === body.date).map((x) => x.seq));
    return m + 1;
  }
  _pendingRow(x) { const b = x.body || {}; return { id: x.qid, clientId: x.qid, doctor_id: Number(b.doctorId) || 0, patient_name: b.patientName || b.name || '', phone: b.phone || '', age: b.age == null ? null : b.age, address: b.address || '', date: b.date, seq: x.seq || null, provisional: !!x.seq, status: 'pending', wait_seconds: 0, added_by: b.agent || '', missing: [], kind: b.type === 'therapy' ? 'therapy' : 'doctor', time: b.time || '', pending: true }; }
  async call(method, path, body, role) {
    const key = method + ' ' + path.split('?')[0];
    if (QUEUABLE.test(key)) return this._book(method, path, body || {}, role);
    if (!this.live().length) {
      if (key === 'GET api/doctors') { const d = await this.doctors(); return d ? { status: 200, json: { ok: true, data: d.list, cached: true, cachedAt: d.at } } : { status: 503, json: { ok: false, error: 'offline', needsFirstConnect: true } }; }
      if (key === 'GET api/appointments') { // only what this call-centre has submitted and the clinic has not received yet
        const u = new URLSearchParams(path.split('?')[1] || ''); const date = u.get('date'), from = u.get('from'), to = u.get('to');
        const pend = ((await this.storage.get('q')) || []).filter((x) => { const d = (x.body || {}).date; return date ? d === date : (!from || d >= from) && (!to || d <= to); }).map((x) => this._pendingRow(x));
        const have = new Set(pend.map((x) => String(x.id))); const arch = (await this.archived(path)).filter((x) => !have.has(String(x.clientId || '')) && !have.has(String(x.id)));
        return { status: 200, json: { ok: true, data: [...pend, ...arch], offline: true, ...(arch.length ? { archive: true } : {}) } };
      }
      return { status: 503, json: { ok: false, error: 'offline' } };
    }
    const response = await this.roundTrip({ t: 'req', method, path, body });
    if (key === 'GET api/appointments' && response.status >= 200 && response.status < 300 && response.json && response.json.ok && Array.isArray(response.json.data)) { // add what is still waiting here
      const u = new URLSearchParams(path.split('?')[1] || ''); const date = u.get('date'), from = date || u.get('from'), to = date || u.get('to');
      const q = ((await this.storage.get('q')) || []).filter((x) => this.now() - x.at < QUEUE_TTL && (!from || (x.body || {}).date >= from) && (!to || (x.body || {}).date <= to));
      try { await this.mirror(path, response.json.data.filter((x) => !x.pending)); } catch { /* the archive is best-effort */ }
      const existing = new Set(response.json.data.flatMap((x) => [String(x.clientId || ''), String(x.id)])); const pending = q.map((x) => this._pendingRow(x)).filter((x) => !existing.has(String(x.id)));
      if (pending.length) response.json.data = [...pending, ...response.json.data];
    }
    return response;
  }
  cmd(cmd, args) { return this.roundTrip({ t: 'cmd', cmd, args: args || {} }); }

  async onMessage(ws, raw) {
    let m; try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
    const now = this.now();
    if (m.t === 'hello') { this.touch(ws, { name: String(m.name || '').slice(0, 60), version: String(m.version || '').slice(0, 20), lastSeen: now }); await this.flush(); }
    else if (m.t === 'hb') this.touch(ws, { lastSeen: now });
    else if (m.t === 'sync' && Array.isArray(m.doctors)) await this.storage.put('doctors', { at: now, blank: Math.max(0, Math.min(50, Number(m.blank) || 0)), list: m.doctors.slice(0, 50).map((d) => ({ id: Number(d.id) || 0, name: String(d.name || '').slice(0, 120), start: d.start || null, end: d.end || null, days_off: Array.isArray(d.days_off) ? d.days_off.slice(0, 400) : [], est_min: Number(d.est_min) || null })) });
    else if (m.t === 'plane') { const all = (Array.isArray(m.secrets) ? m.secrets : [m.secret]).map((x) => String(x || '').slice(0, 200)).filter((x) => x.length >= 8).slice(0, 10); if (all.length) { await this.storage.put('planeSecrets', all); await this.storage.put('planeSecret', all[0]); } }
    else if (m.t === 'cfgput') { const b = m.bundle; if (b && typeof b === 'object' && b.data && JSON.stringify(b).length < 900000) { const cur = await this.storage.get('cfg'); if (!cur || Number(b.v) > Number(cur.v)) { const nb = { v: Number(b.v) || 1, ts: now, by: String(m.name || '').slice(0, 60), data: b.data }; await this.storage.put('cfg', nb); for (const s of this.sockets()) if (s.ws !== ws) { try { s.ws.send(JSON.stringify({ t: 'cfg', bundle: nb })); } catch { /* closing */ } } } else { try { ws.send(JSON.stringify({ t: 'cfg', bundle: cur })); } catch { /* closing */ } } } }
    else if (m.t === 'cfgpull') { const cur = (await this.storage.get('cfg')) || null; try { ws.send(JSON.stringify({ t: 'cfg', bundle: cur })); } catch { /* closing */ } }
    else if (m.t === 'res') { const f = this.pending.get(m.id); if (f) { this.pending.delete(m.id); f({ status: Number(m.status) || 200, json: m.json }); } }
    else if (typeof m.t === 'string' && m.t.startsWith('rep.')) await this.repl.onMessage(ws, m);
    else if (m.t === 'event') await this.addEvent({ name: String(m.name || '').slice(0, 40), data: m.data || {}, push: !!m.push });
  }
  addEvent(e) { return this.mutex(() => this.addEvent_(e)); }
  async addEvent_(e) {
    const list = ((await this.storage.get('ev')) || []); list.push({ ts: this.now(), name: e.name, data: e.data }); await this.storage.put('ev', list.slice(-EV_MAX));
    if (e.push) await this.push({ type: e.data.type || e.name, title: e.data.title || e.name, body: e.data.body || '' });
  }
  async events(since = 0) { return ((await this.storage.get('ev')) || []).filter((e) => e.ts > since); }
  // Delivers the queue strictly in the order it was received (so queue numbers follow the order agents pressed "save"); stops at the first
  // failure and keeps the rest. Each item carries its qid as clientId, so a redelivery after a lost answer can never create a second booking.
  async flush() {
    if (this.flushing) return 0; this.flushing = true; let n = 0;
    try {
      const q = ((await this.storage.get('q')) || []).filter((x) => this.now() - x.at < QUEUE_TTL).sort((x, y) => ((x.body || {}).source === 'callcenter' ? 0 : 1) - ((y.body || {}).source === 'callcenter' ? 0 : 1) || x.at - y.at);
      for (const it of q) {
        if (!this.live().length) break;
        const r = await this.roundTrip({ t: 'req', method: it.method, path: it.path, body: { ...it.body, clientId: it.qid, queuedAt: it.at } });
        const ok = r.status < 300, rejected = r.status >= 400 && r.status < 500 && r.status !== 429;
        if (!ok && !rejected) { // the clinic could not take it right now
          if (r.status === 503) break; // PC vanished: not this booking's fault
          const tries = (it.tries || 0) + 1; if (tries < MAX_TRIES) { await this.mutex(async () => { await this.storage.put('q', ((await this.storage.get('q')) || []).map((x) => (x.qid === it.qid ? { ...x, tries } : x))); }); break; } // give up after MAX_TRIES so one bad row cannot block the rest forever
        }
        n++; await this.mutex(async () => { await this.storage.put('q', ((await this.storage.get('q')) || []).filter((x) => x.qid !== it.qid)); });
        await this.addEvent({ name: ok ? 'queued.delivered' : 'queued.rejected', data: { path: it.path, status: r.status, ...(ok ? {} : { error: String((r.json && r.json.error) || '').slice(0, 80), patient: String((it.body || {}).patientName || '').slice(0, 60) }) } });
      }
    } finally { this.flushing = false; }
    return n;
  }
  async onClose() { if (!this.live().length) await this.storage.put('last', this.now()); }
  // alarm: ~3 min after the last device left; tell the owner's phone if nobody came back
  async checkOffline(center) { if (!this.live().length) await this.push({ type: 'offline', title: 'المركز غير متصل', body: 'انقطع اتصال ' + (center || 'المركز') + ' بالنظام منذ دقائق' }); }
}

export async function hmacOk(secret, body, sig) {
  if (!sig) return false; const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(body))); const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  const x = String(sig).replace(/^sha256=/, '').toLowerCase(); if (x.length !== hex.length) return false; let d = 0; for (let i = 0; i < hex.length; i++) d |= hex.charCodeAt(i) ^ x.charCodeAt(i); return d === 0;
}
