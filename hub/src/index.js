import { RoomCore, hmacOk } from './core.js';
import { authorize, verify } from './auth.js';
import { sendAll } from './fcm.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const centersOf = (env) => String(env.CENTERS || 'babil:مركز بابل,najaf:مركز النجف').split(',').map((s) => { const [id, ...n] = s.split(':'); return { id: id.trim(), name: n.join(':').trim() || id.trim() }; }).filter((c) => c.id);
const SLUG = /^[a-z0-9_-]{2,30}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url); const p = url.pathname;
    if (p === '/' || p === '/health') return json({ ok: true, service: 'caredesk-link', centers: centersOf(env).map((c) => c.id), hubKey: !!env.HUB_KEY, linkSecret: !!env.LINK_SECRET, fcm: !!env.FCM_SA });
    const room = (c) => env.ROOM.get(env.ROOM.idFromName(c));
    if (p === '/ws') { // desktop app, outbound connection
      const t = await verify(env.LINK_SECRET, url.searchParams.get('t')); if (!t || t.k !== 'dev' || !SLUG.test(String(t.c))) return json({ ok: false, error: 'unauthorized' }, 401);
      if (req.headers.get('Upgrade') !== 'websocket') return json({ ok: false, error: 'websocket only' }, 426);
      return room(t.c).fetch(new Request('https://room/ws?c=' + t.c, req));
    }
    if (p === '/v1/centers') { const a = await authorize(req, env); if (!a) return json({ ok: false, error: 'unauthorized' }, 401); const all = centersOf(env); return json({ ok: true, data: a.role === 'own' ? all.filter((c) => c.id === a.center) : all }); }
    if (p === '/v1/push/register' && req.method === 'POST') { // Android registers its FCM token for the centres it may see
      const a = await authorize(req, env); if (!a || a.role === 'cc') return json({ ok: false, error: 'unauthorized' }, 401); const b = await req.json().catch(() => ({})); const tok = String(b.token || ''); if (tok.length < 20 || tok.length > 400) return json({ ok: false, error: 'bad token' }, 400);
      const ids = a.role === 'adm' ? centersOf(env).map((c) => c.id) : [a.center]; await Promise.all(ids.map((c) => room(c).fetch(new Request('https://room/push', { method: 'POST', body: JSON.stringify({ token: tok }) })))); return json({ ok: true });
    }
    const pw = p.match(/^\/plane\/([a-z0-9_-]{2,30})$/); // Plane webhook receiver (verified inside the room with the secret the clinic PC registered)
    if (pw && req.method === 'POST') {
      const center = pw[1]; if (!centersOf(env).some((c) => c.id === center)) return json({ ok: false, error: 'unknown center' }, 404);
      return room(center).fetch(new Request('https://room/plane', { method: 'POST', headers: { 'X-Plane-Signature': req.headers.get('X-Plane-Signature') || '' }, body: await req.text() }));
    }
    const m = p.match(/^\/v1\/c\/([a-z0-9_-]{2,30})\/(status|queue|events|sync|cmd|api\/.+)$/); if (!m) return json({ ok: false, error: 'not found' }, 404);
    const [, center, what] = m; if (!centersOf(env).some((c) => c.id === center)) return json({ ok: false, error: 'unknown center' }, 404);
    let a = await authorize(req, env, center);
    if (!a && what === 'sync') { const h = req.headers.get('Authorization') || ''; const t = h.startsWith('Bearer ') ? await verify(env.LINK_SECRET, h.slice(7).trim()) : null; if (t && t.k === 'dev' && t.c === center) a = { role: 'dev', center }; } // a clinic PC may use the change log of ITS OWN centre
    if (!a) return json({ ok: false, error: 'unauthorized' }, 401);
    // the call-centre key can only use the booking API (doctors, appointments) and read the queue state — never the rest of the desktop API, the change log or commands
    if (a.role === 'cc' && !(what === 'queue' || /^api\/(doctors|appointments(\/\d+)?)$/.test(what))) return json({ ok: false, error: 'not allowed' }, 403);
    if (what === 'sync' && !['own', 'adm', 'dev'].includes(a.role)) return json({ ok: false, error: 'not allowed' }, 403);
    return room(center).fetch(new Request('https://room/' + what + url.search, { method: req.method, headers: { 'X-Role': a.role }, body: ['GET', 'HEAD'].includes(req.method) ? undefined : await req.text() }));
  },
};

export class Room {
  constructor(state, env) {
    this.state = state; this.env = env;
    this.core = new RoomCore({
      sockets: () => state.getWebSockets().map((ws) => ({ ws, info: ws.deserializeAttachment() || {} })),
      touch: (ws, patch) => ws.serializeAttachment({ ...(ws.deserializeAttachment() || {}), ...patch }),
      storage: state.storage,
      push: (d) => this.push(d),
      scheduleFlush: () => Promise.resolve().then(() => this.core.flush()),
      callCenterIds: String(env.CALLCENTER_IDS || '').split(',').map((x) => x.trim()).filter(Boolean), // optional allow-list of call-centre labels; empty = any holder of the call-centre key
    });
  }
  async push(d) { const toks = (await this.state.storage.get('push')) || []; const dead = await sendAll(this.env, toks, d).catch(() => []); if (dead.length) await this.state.storage.put('push', toks.filter((t) => !dead.includes(t))); }
  async fetch(req) {
    const u = new URL(req.url); const w = u.pathname.slice(1);
    if (w === 'ws') { const [c, s] = Object.values(new WebSocketPair()); this.state.acceptWebSocket(s); const now = Date.now(); s.serializeAttachment({ connectedAt: now, lastSeen: now, center: u.searchParams.get('c') }); await this.state.storage.deleteAlarm(); return new Response(null, { status: 101, webSocket: c }); }
    if (w === 'push') { const { token } = await req.json(); const l = ((await this.state.storage.get('push')) || []).filter((t) => t !== token); l.push(token); await this.state.storage.put('push', l.slice(-20)); return json({ ok: true }); }
    if (w === 'plane') { const r = await this.core.planeWebhook(await req.text(), req.headers.get('X-Plane-Signature'), this.env.PLANE_SECRET); return json(r.json, r.status); }
    if (w === 'status') return json({ ok: true, data: await this.core.status() });
    if (w === 'queue' && req.method === 'GET') { if (req.headers.get('X-Role') !== 'cc') return json({ ok: false, error: 'not allowed' }, 403); return json({ ok: true, data: await this.core.queueSnapshot() }); }
    if (w === 'events') return json({ ok: true, data: await this.core.events(Number(u.searchParams.get('since')) || 0) });
    if (w === 'sync') {
      if (!['own', 'adm', 'dev'].includes(req.headers.get('X-Role'))) return json({ ok: false, error: 'not allowed' }, 403);
      if (req.method === 'GET') {
        const raw = u.searchParams.get('since'); if (raw !== null && (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)))) return json({ ok: false, error: 'invalid since cursor' }, 400);
        const lim = u.searchParams.get('limit'); if (lim !== null && (!/^\d+$/.test(lim) || Number(lim) < 1 || Number(lim) > 500)) return json({ ok: false, error: 'invalid limit' }, 400);
        return json({ ok: true, data: await this.core.syncGet(raw === null ? 0 : Number(raw), lim === null ? 200 : Number(lim)) });
      }
      if (req.method !== 'POST') return json({ ok: false, error: 'method not allowed' }, 405);
      let batch; try { batch = await req.json(); } catch { return json({ ok: false, error: 'invalid JSON' }, 400); }
      const r = await this.core.syncPost(batch); return json(r.body, r.status);
    }
    let b; if (req.method !== 'GET') { try { b = JSON.parse(await req.text() || '{}'); } catch { return json({ ok: false, error: 'invalid JSON' }, 400); } }
    if (w === 'cmd') { if (req.headers.get('X-Role') === 'cc') return json({ ok: false, error: 'not allowed' }, 403); const r = await this.core.cmd(String((b || {}).cmd || ''), (b || {}).args); return json(r.json, r.status); }
    if (w.startsWith('api/')) { const r = await this.core.call(req.method, w + u.search, b, req.headers.get('X-Role')); return json(r.json, r.status); }
    return json({ ok: false, error: 'not found' }, 404);
  }
  async webSocketMessage(ws, msg) { try { await this.core.onMessage(ws, msg); } catch (e) { console.error('ws message', e && e.message); } } // one bad frame must never take the room down
  async webSocketClose(ws) { try { ws.close(); } catch { /* closed */ } await this.core.onClose(); if (!this.core.live().length) await this.state.storage.setAlarm(Date.now() + 3 * 60000); }
  async webSocketError(ws) { return this.webSocketClose(ws); }
  async alarm() { await this.core.checkOffline(); }
}

export { hmacOk };
