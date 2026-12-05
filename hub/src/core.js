// CareDesk Link — room logic (one room per centre). Pure JS: the Durable Object only supplies sockets + storage, so it is unit-testable.
// Wire protocol (JSON text frames):
//   desktop -> hub : {t:'hello',name,version} | {t:'hb'} | {t:'res',id,status,json} | {t:'event',name,data,push?}
//   hub -> desktop : {t:'req',id,method,path,body} (== the local HTTP API)  | {t:'cmd',id,cmd,args}
export const LIVE_MS = 120000, CALL_MS = 12000, QUEUE_MAX = 200, QUEUE_TTL = 24 * 3600000, EV_MAX = 100;
const QUEUABLE = /^POST api\/appointments$/;

export class RoomCore {
  // sockets(): [{ws, info}] · touch(ws, patch) · storage: {get,put} · push(evt) · now()
  constructor({ sockets, touch, storage, push = async () => {}, now = Date.now }) { Object.assign(this, { sockets, touch, storage, push, now }); this.pending = new Map(); this.seq = 0; this.chain = Promise.resolve(); }
  mutex(fn) { const r = this.chain.then(fn, fn); this.chain = r.catch(() => {}); return r; } // storage read-modify-write must not interleave
  live() { return this.sockets().filter((s) => this.now() - (s.info.lastSeen || 0) < LIVE_MS).sort((a, b) => (b.info.connectedAt || 0) - (a.info.connectedAt || 0)); }
  async status() { const q = (await this.storage.get('q')) || []; return { online: this.live().length > 0, devices: this.sockets().map((s) => ({ name: s.info.name || '', version: s.info.version || '', connectedAt: s.info.connectedAt, lastSeen: s.info.lastSeen, live: this.now() - (s.info.lastSeen || 0) < LIVE_MS })), queued: q.length, lastOnline: (await this.storage.get('last')) || null }; }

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
  async call(method, path, body) {
    const key = method + ' ' + path.split('?')[0];
    if (!this.live().length) {
      if (key === 'GET api/doctors') { const d = await this.doctors(); return d ? { status: 200, json: { ok: true, data: d.list, cached: true, cachedAt: d.at } } : { status: 503, json: { ok: false, error: 'offline', needsFirstConnect: true } }; }
      if (key === 'GET api/appointments') { // only what this call-centre has submitted and the clinic has not received yet
        const u = new URLSearchParams(path.split('?')[1] || ''); const date = u.get('date'), from = u.get('from'), to = u.get('to'); const q = (await this.storage.get('q')) || [];
        const data = q.filter((x) => { const d = (x.body || {}).date; return date ? d === date : (!from || d >= from) && (!to || d <= to); }).map((x) => ({ id: x.qid, doctor_id: Number(x.body.doctorId) || 0, patient_name: x.body.patientName || x.body.name || '', phone: x.body.phone || '', age: x.body.age == null ? null : x.body.age, address: x.body.address || '', date: x.body.date, seq: null, status: 'pending', wait_seconds: 0, added_by: x.body.agent || '', missing: [], kind: x.body.type === 'therapy' ? 'therapy' : 'doctor', time: x.body.time || '', pending: true }));
        return { status: 200, json: { ok: true, data, offline: true } };
      }
      if (QUEUABLE.test(key)) { // store-and-forward: a booking made while the clinic PC is off is delivered when it comes back
        const b = body || {}; if (!String(b.patientName || b.name || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) return { status: 400, json: { ok: false, error: 'patientName and date (YYYY-MM-DD) are required' } };
        return this.mutex(async () => { const q = ((await this.storage.get('q')) || []).filter((x) => this.now() - x.at < QUEUE_TTL); if (q.length >= QUEUE_MAX) return { status: 429, json: { ok: false, error: 'queue full' } };
          const cid = /^[\w-]{6,40}$/.test(String(b.clientId || '')) ? String(b.clientId) : null; if (cid && q.some((x) => x.qid === cid)) return { status: 202, json: { ok: true, queued: true, duplicate: true, data: { id: null, seq: null, missing: [] } } }; // double tap / retry
          q.push({ qid: cid || 'q' + this.now().toString(36) + (++this.seq), at: this.now(), method, path, body: b }); await this.storage.put('q', q); return { status: 202, json: { ok: true, queued: true, data: { id: null, seq: null, missing: [] } } }; });
      }
      return { status: 503, json: { ok: false, error: 'offline' } };
    }
    return this.roundTrip({ t: 'req', method, path, body });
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
      const q = ((await this.storage.get('q')) || []).filter((x) => this.now() - x.at < QUEUE_TTL).sort((x, y) => x.at - y.at);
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
