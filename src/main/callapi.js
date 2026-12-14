'use strict';
// Call-centre API: native HTTP in the main process. Bearer API keys (stored only as SHA-256 hashes) with scopes read / add / edit.
//   GET  /api/doctors                      -> doctors with working hours / days off          [read]
//   GET  /api/appointments?date= | from=&to= [&doctorId=]                                    [read]
//   POST /api/appointments                 -> {doctorId?, patientName, phone?, age?, address?, note?, date, time? (HH:MM), agent?, type?: 'therapy' = therapy-session request (name + phone, no doctor)}   [add]
//   PATCH /api/appointments/:id            -> same fields                                    [edit]
// Missing age / address / phone / doctor is flagged in the database and shown as a warning icon in the queue.
const http = require('http'); const crypto = require('crypto'); const { ips } = require('./phonelink');
const SCOPES = ['read', 'add', 'edit'];
const hashKey = (k) => crypto.createHash('sha256').update(String(k)).digest('hex');
const newKey = () => 'cdk_' + crypto.randomBytes(24).toString('hex');
const LINK_KEY = { id: 'link', name: 'Link', scopes: SCOPES }; // requests that arrive through the hub were already authorised there
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const txt = (v, n) => (v == null ? undefined : String(v).trim().slice(0, n));

function create({ svc, keys, touch = () => {}, onChange = () => {}, plane = null }) {
  let server = null; let port = 3850; let lan = false; const fails = new Map();
  const send = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, X-API-Key, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS' }); res.end(JSON.stringify(o)); };
  const err = (res, code, msg) => send(res, code, { ok: false, error: msg });
  const readBody = (req) => new Promise((ok, bad) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 16000) { bad(new Error('too large')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { bad(new Error('invalid JSON')); } }); });
  function auth(req) {
    const h = String(req.headers.authorization || ''); const k = h.startsWith('Bearer ') ? h.slice(7).trim() : String(req.headers['x-api-key'] || '').trim(); if (!k) return null;
    const hh = Buffer.from(hashKey(k)); return keys().find((x) => { const a = Buffer.from(x.hash); return a.length === hh.length && crypto.timingSafeEqual(a, hh); }) || null;
  }
  const fields = (b, key) => ({ doctorId: b.doctorId == null ? undefined : Number(b.doctorId) || 0, patientName: txt(b.patientName ?? b.name, 120), phone: txt(b.phone, 30), time: txt(b.time, 5), clientId: /^[\w-]{6,40}$/.test(String(b.clientId || '')) ? String(b.clientId) : null, source: key.id === 'link' && b.source === 'callcenter' ? 'callcenter' : 'clinic', preferredSeq: key.id === 'link' && b.source === 'callcenter' && Number.isInteger(Number(b.preferredSeq)) ? Number(b.preferredSeq) : null, status: ['booked', 'arrived', 'finished'].includes(b.status) ? b.status : undefined, kind: b.type === 'therapy' ? 'therapy' : undefined, age: b.age === undefined ? undefined : (b.age === null || b.age === '' ? null : Number(b.age)), address: txt(b.address, 200), note: txt(b.note ?? b.notes, 500), date: txt(b.date, 10), by: txt(b.agent ?? b.addedBy, 60) || key.name });
  const handler = async (req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204, {});
    const ip = (req.socket && req.socket.remoteAddress) || '?'; const f = fails.get(ip) || { n: 0, until: 0 }; if (Date.now() < f.until) return err(res, 429, 'too many failed attempts');
    const key = req.__link ? LINK_KEY : auth(req); if (!key) { f.n++; if (f.n >= 10) { f.n = 0; f.until = Date.now() + 5 * 60000; } fails.set(ip, f); return err(res, 401, 'invalid API key'); } fails.delete(ip);
    const u = new URL(req.url || '/', 'http://x'); const p = u.pathname.replace(/\/+$/, ''); const need = (s) => { if (!(key.scopes || []).includes(s)) { err(res, 403, 'key lacks scope: ' + s); return false; } return true; };
    const actor = { id: 0, name: 'API: ' + key.name }; touch(key.id);
    try {
      if (req.method === 'POST' && p === '/api/plane/webhook') { if (!req.__link || !plane) return err(res, 403, 'hub only'); const r = plane().webhook(await readBody(req)); onChange({ name: 'plane' }); return send(res, 200, r); }
      if (req.method === 'GET' && p === '/api/doctors') { if (!need('read')) return; return send(res, 200, { ok: true, data: svc().listDoctors().map((d) => ({ id: d.id, name: d.name, start: d.start, end: d.end, days_off: d.days_off, est_min: d.est_min })) }); }
      if (req.method === 'GET' && p === '/api/appointments') {
        if (!need('read')) return; const q = u.searchParams; const date = q.get('date') || (q.get('from') ? null : svc().today()); const from = q.get('from'), to = q.get('to');
        for (const v of [date, from, to]) if (v && !DATE.test(v)) return err(res, 400, 'dates must be YYYY-MM-DD');
        if (from && to && (new Date(to) - new Date(from)) / 864e5 > 62) return err(res, 400, 'range too large (max 62 days)');
        const ids = q.get('doctorId') != null ? [Number(q.get('doctorId')) || 0] : [0, ...svc().listDoctors().map((d) => d.id)];
        const rows = ids.flatMap((doctorId) => svc().listDoctorAppts({ doctorId, date, from, to })).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.doctor_id || 0) - (b.doctor_id || 0) || (a.source === 'callcenter' ? 0 : 1) - (b.source === 'callcenter' ? 0 : 1) || (a.priority_seq || a.seq) - (b.priority_seq || b.seq) || (a.created_at || 0) - (b.created_at || 0)).slice(0, 500).map((r) => ({ id: r.id, doctor_id: r.doctor_id, patient_name: r.patient_name, phone: r.phone, age: r.age, address: r.address, date: r.date, seq: r.seq, status: r.status, wait_seconds: r.wait_seconds, added_by: r.added_by, missing: r.missing, kind: r.kind, time: r.time, source: r.source, clientId: r.client_id }));
        return send(res, 200, { ok: true, data: rows });
      }
      if (req.method === 'POST' && p === '/api/appointments') {
        if (!need('add')) return; const b = fields(await readBody(req), key); if (!b.patientName) return err(res, 400, 'patientName is required'); if (!b.date || !DATE.test(b.date)) return err(res, 400, 'date (YYYY-MM-DD) is required');
        const r = svc().addDoctorAppt({ doctorId: b.doctorId, patientName: b.patientName, phone: b.phone, age: b.age, address: b.address, date: b.date, addedBy: b.by, kind: b.kind, time: b.time || null, clientId: b.clientId, source: b.source, preferredSeq: b.preferredSeq, note: b.note, ccAlert: true }, actor); onChange({ kind: 'add', id: r.id, name: b.patientName, by: b.by, missing: r.missing, duplicate: !!r.duplicate });
        return send(res, 201, { ok: true, data: r });
      }
      const m = /^\/api\/appointments\/(\d+)$/.exec(p);
      if (req.method === 'PATCH' && m) {
        if (!need('edit')) return; const raw = await readBody(req); const b = fields(raw, key);
        if (raw && Object.prototype.hasOwnProperty.call(raw, 'beforeId')) { const order = svc().moveDoctorAppt({ id: Number(m[1]), beforeId: raw.beforeId == null ? null : Number(raw.beforeId) }, actor); onChange({ kind: 'edit', id: Number(m[1]) }); return send(res, 200, { ok: true, order }); } // drag & drop: "put this one before that one"
        svc().updateDoctorAppt({ id: Number(m[1]), patientName: b.patientName, phone: b.phone, age: b.age, address: b.address, date: b.date, doctorId: b.doctorId, time: b.time }, actor); if (b.status) svc().setDoctorApptStatus({ id: Number(m[1]), status: b.status }, actor); onChange({ kind: 'edit', id: Number(m[1]) });
        return send(res, 200, { ok: true });
      }
      return err(res, 404, 'not found');
    } catch (e) { return err(res, e.message === 'not found' ? 404 : 400, String(e.message || e).slice(0, 120)); }
  };
  const status = () => ({ running: !!server, port, lan, urls: lan ? ips().map((a) => `http://${a}:${port}`) : [`http://127.0.0.1:${port}`] });
  // in-process call for CareDesk Link (no socket, no key): same routes, same validation, same scopes
  let chain = Promise.resolve(); // hub/agent requests run strictly one after the other, in arrival order
  const internal = (method, pathq, body) => { const run = () => internal_(method, pathq, body); const p = chain.then(run, run); chain = p.catch(() => {}); return p; };
  const internal_ = (method, pathq, body) => new Promise((ok) => {
    const { Readable } = require('stream'); const req = Object.assign(Readable.from(body == null ? [] : [JSON.stringify(body)]), { method, url: '/' + String(pathq).replace(/^\/+/, ''), headers: {}, socket: {}, __link: true });
    handler(req, { writeHead(c) { this.c = c; }, end(t) { let j = {}; try { j = JSON.parse(t || '{}'); } catch { /* empty */ } ok({ status: this.c, json: j }); } });
  });
  return {
    status, SCOPES, internal,
    start(o = {}) { if (server) return Promise.resolve(status()); port = Number(o.port) || port; lan = !!o.lan; return new Promise((ok, bad) => { const s = http.createServer((q, r) => { handler(q, r).catch((e) => err(r, 400, String(e.message || e).slice(0, 120))); }); s.once('error', (e) => bad(Object.assign(new Error(e.code === 'EADDRINUSE' ? 'PORT_BUSY' : 'LISTEN_FAILED'), { code: e.code === 'EADDRINUSE' ? 'PORT_BUSY' : 'LISTEN_FAILED' }))); s.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => { server = s; ok(status()); }); }); },
    stop() { if (!server) return Promise.resolve(status()); return new Promise((ok) => { const s = server; server = null; s.close(() => ok(status())); s.closeAllConnections && s.closeAllConnections(); }); }
  };
}
module.exports = { create, newKey, hashKey, SCOPES };
