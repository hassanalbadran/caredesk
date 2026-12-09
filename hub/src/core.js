// CareDesk Link — room logic (one room per centre). Pure JS: the Durable Object only supplies sockets + storage, so it is unit-testable.
// Wire protocol (JSON text frames):
//   desktop -> hub : {t:'hello',name,version} | {t:'hb'} | {t:'res',id,status,json} | {t:'event',name,data,push?}
//   hub -> desktop : {t:'req',id,method,path,body} (== the local HTTP API)  | {t:'cmd',id,cmd,args}
export const LIVE_MS = 120000, CALL_MS = 12000, QUEUE_MAX = 50, QUEUE_TTL = 24 * 3600000, EV_MAX = 100;
export const QUEUE_HEADROOM_MIN = 20;
export const SYNC_BATCH_MAX = 200, SYNC_BODY_MAX = 800000, SYNC_ENTITY_MAX = 200000;
const SYNC_ENTITIES = new Set(['patients', 'bookings', 'doctor_appointments']);
const SYNC_OPS = new Set(['upsert', 'delete']);
const SYNC_LOG_PREFIX = 'syncChange:';
const syncLogKey = (cursor) => SYNC_LOG_PREFIX + String(cursor).padStart(16, '0');
const QUEUABLE = /^POST api\/appointments$/;
const STATUS_PATH = /^GET api\/(?:appointments|doctors)$/;

export class RoomCore {
  // sockets(): [{ws, info}] · touch(ws, patch) · storage: {get,put} · push(evt) · now()
  constructor({ sockets, touch, storage, push = async () => {}, scheduleFlush = () => {}, callCenterIds = [], now = Date.now }) { Object.assign(this, { sockets, touch, storage, push, scheduleFlush, now }); this.callCenterIds = new Set(callCenterIds); this.pending = new Map(); this.seq = 0; this.chain = Promise.resolve(); }
  mutex(fn) { const r = this.chain.then(fn, fn); this.chain = r.catch(() => {}); return r; } // storage read-modify-write must not interleave
  live() { return this.sockets().filter((s) => this.now() - (s.info.lastSeen || 0) < LIVE_MS).sort((a, b) => (b.info.connectedAt || 0) - (a.info.connectedAt || 0)); }
  async status() { return this.queueSnapshot(); }
  async queueSnapshot() { const q = ((await this.storage.get('q')) || []).filter((x) => this.now() - x.at < QUEUE_TTL); const live = this.live(); return { online: live.length > 0, queued: q.length, queueLimit: QUEUE_MAX, lastOnline: (await this.storage.get('last')) || null, devices: this.sockets().map((s) => ({ name: s.info.name || '', version: s.info.version || '', connectedAt: s.info.connectedAt || 0, lastSeen: s.info.lastSeen || 0, live: this.now() - (s.info.lastSeen || 0) < LIVE_MS })), canAcceptCallCenter: q.length < QUEUE_MAX, reason: live.length ? 'clinic-online' : 'clinic-offline' }; }

  _validSyncChange(change) {
    if (!change || typeof change !== 'object' || Array.isArray(change)) return 'change must be an object';
    if (!SYNC_ENTITIES.has(change.entity)) return 'unsupported entity';
    if (typeof change.id !== 'string' && !(Number.isSafeInteger(change.id) && change.id > 0)) return 'id must be a positive integer or non-empty string';
    if (typeof change.id === 'string' && (!change.id.trim() || change.id.length > 160)) return 'invalid id';
    if (!SYNC_OPS.has(change.op)) return 'unsupported operation';
    if (!Number.isSafeInteger(change.updatedAt) || change.updatedAt < 0) return 'updatedAt must be a non-negative integer timestamp';
    if (change.op === 'upsert' && (!change.data || typeof change.data !== 'object' || Array.isArray(change.data))) return 'upsert requires object data';
    if (change.op === 'delete' && change.data !== undefined && change.data !== null) return 'delete must not include data';
    if (change.data && JSON.stringify(change.data).length > SYNC_ENTITY_MAX) return 'entity payload too large';
    return null;
  }
  async syncPost(batch) {
    if (!batch || typeof batch !== 'object' || Array.isArray(batch) || !Array.isArray(batch.changes)) return { status: 400, body: { ok: false, error: 'changes must be an array' } };
    if (!batch.changes.length || batch.changes.length > SYNC_BATCH_MAX) return { status: 400, body: { ok: false, error: `changes must contain 1-${SYNC_BATCH_MAX} items` } };
    if (JSON.stringify(batch).length > SYNC_BODY_MAX) return { status: 413, body: { ok: false, error: 'sync batch too large' } };
    for (let i = 0; i < batch.changes.length; i++) { const err = this._validSyncChange(batch.changes[i]); if (err) return { status: 400, body: { ok: false, error: err, index: i } }; }
    return { status: 200, body: await this.mutex(async () => {
      let cursor = Number((await this.storage.get('syncCursor')) || 0); const applied = [];
      for (const incoming of batch.changes) {
        const key = `${incoming.entity}:${String(incoming.id)}`; const current = await this.storage.get('syncRow:' + key);
        if (current && (current.updatedAt > incoming.updatedAt || (current.updatedAt === incoming.updatedAt && JSON.stringify(current.change) >= JSON.stringify(incoming)))) continue;
        const change = { entity: incoming.entity, id: incoming.id, op: incoming.op, updatedAt: incoming.updatedAt, ...(incoming.op === 'upsert' ? { data: incoming.data } : {}) };
        cursor++;
        const row = { cursor, change };
        await this.storage.put('syncRow:' + key, { updatedAt: incoming.updatedAt, change });
        await this.storage.put(syncLogKey(cursor), row); applied.push(change);
      }
      await this.storage.put('syncCursor', cursor);
      if (applied.length) for (const s of this.sockets()) { try { s.ws.send(JSON.stringify({ t: 'sync:available', cursor })); } catch { /* socket closing */ } }
      return { accepted: batch.changes.length, applied: applied.length, cursor };
    }) };
  }
  async syncGet(since = 0, limit = 200) {
    const cursor = Number((await this.storage.get('syncCursor')) || 0);
    const rows = since < cursor ? await this.storage.list({ prefix: SYNC_LOG_PREFIX, start: syncLogKey(since + 1), limit }) : new Map();
    const changes = [...rows.values()].filter((x) => x.cursor > since && x.cursor <= cursor).sort((a, b) => a.cursor - b.cursor).slice(0, limit);
    const nextCursor = changes.length ? changes[changes.length - 1].cursor : Math.min(since, cursor);
    return { changes: changes.map((x) => ({ ...x.change, cursor: x.cursor })), cursor: nextCursor, latestCursor: cursor, hasMore: nextCursor < cursor };
  }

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
  async _queueCallCenter(method, path, body) {
    if (!String(body.patientName || body.name || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.date || ''))) return { status: 400, json: { ok: false, error: 'patientName and date (YYYY-MM-DD) are required' } };
    const callCenterId = String(body.callCenterId || '');
    const authorizedSource = body.source === 'callcenter' && /^[a-z0-9_-]{2,40}$/.test(callCenterId) && this.callCenterIds.has(callCenterId);
    if (!authorizedSource) return { status: 403, json: { ok: false, error: 'call-centre source is not authorized' } };
    const result = await this.mutex(async () => {
      const q = ((await this.storage.get('q')) || []).filter((x) => this.now() - x.at < QUEUE_TTL);
      const cid = /^[\\w-]{6,40}$/.test(String(body.clientId || '')) ? String(body.clientId) : null;
      if (cid && q.some((x) => x.qid === cid)) return { result: { status: 202, json: { ok: true, queued: true, duplicate: true, data: { id: null, seq: null, missing: [] }, queuedCount: q.length, queueLimit: QUEUE_MAX } }, flush: false };
      if (q.length >= QUEUE_MAX) return { result: { status: 429, json: { ok: false, error: 'queue full', code: 'QUEUE_FULL', queued: q.length, limit: QUEUE_MAX } }, flush: false };
      const qid = cid || 'q' + this.now().toString(36) + (++this.seq);
      q.push({ qid, at: this.now(), method, path, body: { ...body, source: 'callcenter', callCenterId } }); await this.storage.put('q', q);
      return { result: { status: 202, json: { ok: true, queued: true, data: { id: null, seq: null, missing: [] }, queuedCount: q.length, queueLimit: QUEUE_MAX } }, flush: this.live().length > 0 };
    });
    if (result.flush) { try { const flushing = this.scheduleFlush ? this.scheduleFlush() : this.flush(); Promise.resolve(flushing).catch(() => {}); } catch { /* durable queue remains; reconnect hello retries */ } }
    return result.result;
  }
  async call(method, path, body) {
    const key = method + ' ' + path.split('?')[0];
    const incoming = body || {};
    if (QUEUABLE.test(key) && incoming.source === 'callcenter') return this._queueCallCenter(method, path, incoming);
    if (!this.live().length) {
      if (key === 'GET api/doctors') { const d = await this.doctors(); return d ? { status: 200, json: { ok: true, data: d.list, cached: true, cachedAt: d.at } } : { status: 503, json: { ok: false, error: 'offline', needsFirstConnect: true } }; }
      if (key === 'GET api/appointments') { // only what this call-centre has submitted and the clinic has not received yet
        const u = new URLSearchParams(path.split('?')[1] || ''); const date = u.get('date'), from = u.get('from'), to = u.get('to'); const q = (await this.storage.get('q')) || [];
        const data = q.filter((x) => { const d = (x.body || {}).date; return date ? d === date : (!from || d >= from) && (!to || d <= to); }).map((x) => ({ id: x.qid, doctor_id: Number(x.body.doctorId) || 0, patient_name: x.body.patientName || x.body.name || '', phone: x.body.phone || '', age: x.body.age == null ? null : x.body.age, address: x.body.address || '', date: x.body.date, seq: null, status: 'pending', wait_seconds: 0, added_by: x.body.agent || '', missing: [], kind: x.body.type === 'therapy' ? 'therapy' : 'doctor', time: x.body.time || '', pending: true }));
        return { status: 200, json: { ok: true, data, offline: true } };
      }
      if (QUEUABLE.test(key)) { // store-and-forward: preserve call-centre first-come numbering
        const b = body || {}; if (!String(b.patientName || b.name || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return { status: 400, json: { ok: false, error: 'patientName and date (YYYY-MM-DD) are required' } };
        return this.mutex(async () => { const q = ((await this.storage.get('q')) || []).filter((x) => this.now() - x.at < QUEUE_TTL); if (q.length >= QUEUE_MAX - QUEUE_HEADROOM_MIN) return { status: 429, json: { ok: false, error: 'queue full', code: 'QUEUE_FULL', queued: q.length, limit: QUEUE_MAX - QUEUE_HEADROOM_MIN } };
          const cid = /^[\w-]{6,40}$/.test(String(b.clientId || '')) ? String(b.clientId) : null; if (cid && q.some((x) => x.qid === cid)) return { status: 202, json: { ok: true, queued: true, duplicate: true, data: { id: null, seq: null, missing: [] } } }; // double tap / retry
          q.push({ qid: cid || 'q' + this.now().toString(36) + (++this.seq), at: this.now(), method, path, body: b }); await this.storage.put('q', q); return { status: 202, json: { ok: true, queued: true, data: { id: null, seq: null, missing: [] } } }; });
      }
      return { status: 503, json: { ok: false, error: 'offline' } };
    }
    const response = await this.roundTrip({ t: 'req', method, path, body });
    if (key === 'GET api/appointments' && response.status >= 200 && response.status < 300 && response.json && response.json.ok && Array.isArray(response.json.data)) {
      const u = new URLSearchParams(path.split('?')[1] || ''); const date = u.get('date'), from = date || u.get('from'), to = date || u.get('to');
      const q = ((await this.storage.get('q')) || []).filter((x) => this.now() - x.at < QUEUE_TTL && (!from || (x.body || {}).date >= from) && (!to || (x.body || {}).date <= to));
      const existing = new Set(response.json.data.flatMap((x) => [String(x.clientId || ''), String(x.id)]));
      const pending = q.filter((x) => x.method === 'POST' && x.path === 'api/appointments').map((x) => ({ id: x.qid, clientId: x.qid, doctor_id: Number(x.body.doctorId) || 0, patient_name: x.body.patientName || x.body.name || '', phone: x.body.phone || '', age: x.body.age == null ? null : x.body.age, address: x.body.address || '', date: x.body.date, seq: null, status: 'pending', wait_seconds: 0, added_by: x.body.agent || '', missing: [], kind: x.body.type === 'therapy' ? 'therapy' : 'doctor', time: x.body.time || '', pending: true })).filter((x) => !existing.has(String(x.id)));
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
    else if (m.t === 'sync' && Array.isArray(m.doctors)) await this.storage.put('doctors', { at: now, list: m.doctors.slice(0, 50).map((d) => ({ id: Number(d.id) || 0, name: String(d.name || '').slice(0, 120), start: d.start || null, end: d.end || null, days_off: Array.isArray(d.days_off) ? d.days_off.slice(0, 400) : [], est_min: Number(d.est_min) || null })) });
    else if (m.t === 'plane') { const all = (Array.isArray(m.secrets) ? m.secrets : [m.secret]).map((x) => String(x || '').slice(0, 200)).filter((x) => x.length >= 8).slice(0, 10); if (all.length) { await this.storage.put('planeSecrets', all); await this.storage.put('planeSecret', all[0]); } }
    else if (m.t === 'cfgput') { const b = m.bundle; if (b && typeof b === 'object' && b.data && JSON.stringify(b).length < 900000) { const cur = await this.storage.get('cfg'); if (!cur || Number(b.v) > Number(cur.v)) { const nb = { v: Number(b.v) || 1, ts: now, by: String(m.name || '').slice(0, 60), data: b.data }; await this.storage.put('cfg', nb); for (const s of this.sockets()) if (s.ws !== ws) { try { s.ws.send(JSON.stringify({ t: 'cfg', bundle: nb })); } catch { /* closing */ } } } else { try { ws.send(JSON.stringify({ t: 'cfg', bundle: cur })); } catch { /* closing */ } } } }
    else if (m.t === 'cfgpull') { const cur = (await this.storage.get('cfg')) || null; try { ws.send(JSON.stringify({ t: 'cfg', bundle: cur })); } catch { /* closing */ } }
    else if (m.t === 'res') { const f = this.pending.get(m.id); if (f) { this.pending.delete(m.id); f({ status: Number(m.status) || 200, json: m.json }); } }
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
        if (!(r.status < 300 || (r.status >= 400 && r.status < 500 && r.status !== 429))) break; n++;
        await this.mutex(async () => { await this.storage.put('q', ((await this.storage.get('q')) || []).filter((x) => x.qid !== it.qid)); });
        await this.addEvent({ name: r.status < 300 ? 'queued.delivered' : 'queued.rejected', data: { path: it.path, status: r.status } });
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
