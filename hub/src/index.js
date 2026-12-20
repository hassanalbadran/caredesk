import { RoomCore, hmacOk } from './core.js';
import { authorize, verify, sign, safeEq } from './auth.js';
import { sendAll } from './fcm.js';
import { AgentsCore } from './agents.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const centersOf = (env) => String(env.CENTERS || 'babil:مركز بابل,najaf:مركز النجف').split(',').map((s) => { const [id, ...n] = s.split(':'); return { id: id.trim(), name: n.join(':').trim() || id.trim() }; }).filter((c) => c.id);
const TH_CMDS = new Set(['thWeek', 'thToday', 'thWaiting', 'thFinished', 'thSession', 'thAct']);
const SLUG = /^[a-z0-9_-]{2,30}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url); const p = url.pathname;
    if (p === '/' || p === '/health') return json({ ok: true, service: 'caredesk-link', centers: centersOf(env).map((c) => c.id), hubKey: !!env.HUB_KEY, adminKey: !!env.ADMIN_KEY, linkSecret: !!env.LINK_SECRET, fcm: !!env.FCM_SA });
    const room = (c) => env.ROOM.get(env.ROOM.idFromName(c));
    if (p === '/ws') { // desktop app, outbound connection
      const t = await verify(env.LINK_SECRET, url.searchParams.get('t')); if (!t || t.k !== 'dev' || !SLUG.test(String(t.c))) return json({ ok: false, error: 'unauthorized' }, 401);
      if (req.headers.get('Upgrade') !== 'websocket') return json({ ok: false, error: 'websocket only' }, 426);
      return room(t.c).fetch(new Request('https://room/ws?c=' + t.c, req));
    }
    if (p === '/v1/admin/login' && req.method === 'POST') { // centre manager: e-mail + the centre's own code -> a 30-day token for THAT centre only
      if (!env.LINK_SECRET || !env.CENTER_CODES) return json({ ok: false, error: 'CENTER_CODES is not set on the hub' }, 503);
      const b = await req.json().catch(() => ({})), email = String(b.email || '').trim().toLowerCase(), code = String(b.code || '').trim();
      if (!/^[^\s@]{1,64}@[^\s@]{1,120}$/.test(email) || code.length < 4 || code.length > 80) return json({ ok: false, error: 'bad input' }, 400);
      const ip = req.headers.get('CF-Connecting-IP') || '?', reg = env.REGISTRY.get(env.REGISTRY.idFromName('agents')), gate = async (op, key, max) => (await reg.fetch(new Request('https://reg/gate', { method: 'POST', body: JSON.stringify({ op, key, max }) }))).json();
      if ((await gate('check', 'ip:' + ip, 8)).locked || (await gate('check', 'all', 40)).locked) return json({ ok: false, error: 'too many attempts, try again later' }, 429);
      let hit = null; for (const e of String(env.CENTER_CODES).split(',')) { const i = e.indexOf(':'), id = e.slice(0, i).trim(), c = e.slice(i + 1).trim(); if (i > 0 && c && safeEq(c, code) && !hit) hit = id; } // compares against every code, no early exit
      const ctr = hit && centersOf(env).find((c) => c.id === hit);
      const list = ctr && String(env.CENTER_ADMINS || '').split(',').map((e) => e.split(':')).find((x) => x[0].trim() === hit); // optional allow-list "babil:a@x.com|b@y.com"
      if (!ctr || (list && !list[1].split('|').map((x) => x.trim().toLowerCase()).includes(email))) { await gate('fail', 'ip:' + ip, 8); await gate('fail', 'all', 40); return json({ ok: false, error: 'wrong email or centre code' }, 401); }
      await gate('ok', 'ip:' + ip, 8);
      return json({ ok: true, token: await sign(env.LINK_SECRET, { k: 'own', c: ctr.id, e: email, exp: Date.now() + 30 * 86400000 }), center: ctr.id, name: ctr.name });
    }
    if (p === '/v1/centers') { const thk = req.headers.get('X-Hub-Key'); const a = (await authorize(req, env)) || (thk && env.TH_KEY && safeEq(thk, env.TH_KEY) ? { role: 'th' } : null); if (!a) return json({ ok: false, error: 'unauthorized' }, 401); const all = centersOf(env); return json({ ok: true, data: a.role === 'own' ? all.filter((c) => c.id === a.center) : all }); }
    if (p === '/v1/push/register' && req.method === 'POST') { // Android registers its FCM token for the centres it may see
      const a = await authorize(req, env); if (!a || a.role === 'cc') return json({ ok: false, error: 'unauthorized' }, 401); const b = await req.json().catch(() => ({})); const tok = String(b.token || ''); if (tok.length < 20 || tok.length > 400) return json({ ok: false, error: 'bad token' }, 400);
      const ids = a.role === 'adm' ? centersOf(env).map((c) => c.id) : [a.center]; await Promise.all(ids.map((c) => room(c).fetch(new Request('https://room/push', { method: 'POST', body: JSON.stringify({ token: tok }) })))); return json({ ok: true });
    }
    if (p.startsWith('/v1/agents')) { // call-centre staff accounts (login for the Pages site, admin for the owner)
      const reg = env.REGISTRY.get(env.REGISTRY.idFromName('agents')); const call = (path, method, b) => reg.fetch(new Request('https://reg' + path, { method, body: b === undefined ? undefined : JSON.stringify(b) }));
      const sub = p.slice('/v1/agents'.length) || '/', key = req.headers.get('X-Hub-Key'), adminKey = req.headers.get('X-Admin-Key');
      const isCC = !!key && !!env.HUB_KEY && safeEq(key, env.HUB_KEY); const a = await authorize(req, env);
      const isAdmin = (!!adminKey && !!env.ADMIN_KEY && safeEq(adminKey, env.ADMIN_KEY)) || (a && a.role === 'adm');
      if (['/login', '/check', '/password'].includes(sub)) { if (!isCC) return json({ ok: false, error: 'unauthorized' }, 401); }
      else if (!isAdmin) return json({ ok: false, error: adminKey && !env.ADMIN_KEY ? 'ADMIN_KEY is not set on the hub' : 'unauthorized' }, 401);
      const b = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.json().catch(() => ({}));
      if (sub === '/login' && req.method === 'POST') return call('/login', 'POST', b);
      if (sub === '/password' && req.method === 'POST') return call('/password', 'POST', b);
      if (sub === '/check' && req.method === 'GET') return call('/check?email=' + encodeURIComponent(url.searchParams.get('email') || ''), 'GET');
      if (sub === '/' && req.method === 'GET') return call('/list', 'GET');
      if (sub === '/' && req.method === 'POST') return call('/upsert', 'POST', b);
      if (sub === '/' && req.method === 'DELETE') return call('/remove', 'POST', b);
      return json({ ok: false, error: 'not found' }, 404);
    }
    if (p.startsWith('/v1/therapists') || p === '/v1/th') { // therapist accounts + the therapist app's commands (the Pages site holds HUB_KEY; the owner manages accounts with the admin key)
      const reg = env.REGISTRY.get(env.REGISTRY.idFromName('therapists')); const call = (path, method, b) => reg.fetch(new Request('https://reg' + path, { method, body: b === undefined ? undefined : JSON.stringify(b) }));
      const key = req.headers.get('X-Hub-Key'), adminKey = req.headers.get('X-Admin-Key'); const isCC = !!key && ((!!env.HUB_KEY && safeEq(key, env.HUB_KEY)) || (!!env.TH_KEY && safeEq(key, env.TH_KEY))); const a = await authorize(req, env); // the therapist site may hold its own key (TH_KEY) that opens nothing else
      const isAdmin = (!!adminKey && !!env.ADMIN_KEY && safeEq(adminKey, env.ADMIN_KEY)) || (a && a.role === 'adm');
      const b = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.json().catch(() => ({}));
      if (p === '/v1/th') { // {email, center, cmd, args}: only the commands below, always for the staff profile this account is linked to
        if (!isCC || req.method !== 'POST') return json({ ok: false, error: 'unauthorized' }, 401);
        const acc = await (await call('/get?email=' + encodeURIComponent(String((b || {}).email || '')), 'GET')).json().catch(() => null);
        const me = acc && acc.ok && acc.data; if (!me || !me.active) return json({ ok: false, error: 'unauthorized', code: 'INACTIVE' }, 401);
        const link = me.links.find((l) => l.center === String(b.center || '')); if (!link || !centersOf(env).some((c) => c.id === link.center)) return json({ ok: false, error: 'not linked to this centre', code: 'NOT_LINKED' }, 403);
        if (b.cmd === 'pushRegister' || b.cmd === 'pushUnregister') { const tok = String(((b.args || {}).token) || ''); if (tok.length < 20 || tok.length > 400) return json({ ok: false, error: 'bad token' }, 400); return room(link.center).fetch(new Request('https://room/thpush', { method: 'POST', body: JSON.stringify({ therapistId: link.id, token: tok, off: b.cmd === 'pushUnregister' }) })); }
        if (!TH_CMDS.has(String(b.cmd))) return json({ ok: false, error: 'not allowed' }, 403);
        const args = { ...(b.args && typeof b.args === 'object' ? b.args : {}), therapistId: link.id, who: me.name }; // the profile always comes from the account, never from the request
        return room(link.center).fetch(new Request('https://room/cmd', { method: 'POST', headers: { 'X-Role': 'th' }, body: JSON.stringify({ cmd: String(b.cmd), args }) }));
      }
      const sub = p.slice('/v1/therapists'.length) || '/';
      if (sub === '/check' && req.method === 'GET') { if (!isCC) return json({ ok: false, error: 'unauthorized' }, 401); const acc = await (await call('/get?email=' + encodeURIComponent(url.searchParams.get('email') || ''), 'GET')).json().catch(() => null); const me = acc && acc.data; return me ? json({ ok: true, active: me.active, name: me.name, links: me.links }) : json({ ok: false, active: false, error: 'unauthorized' }, 401); }
      if (sub === '/login' || sub === '/password') { if (!isCC || req.method !== 'POST') return json({ ok: false, error: 'unauthorized' }, 401); return call(sub, 'POST', b); }
      if (!isAdmin) return json({ ok: false, error: adminKey && !env.ADMIN_KEY ? 'ADMIN_KEY is not set on the hub' : 'unauthorized' }, 401);
      if (sub === '/staff' && req.method === 'GET') { // the staff profiles on that centre's clinic PC, so the owner can link an account to one (needs the PC online)
        const c = url.searchParams.get('center') || ''; if (!centersOf(env).some((x) => x.id === c)) return json({ ok: false, error: 'unknown center' }, 404);
        return room(c).fetch(new Request('https://room/cmd', { method: 'POST', headers: { 'X-Role': 'adm' }, body: JSON.stringify({ cmd: 'thStaff', args: {} }) }));
      }
      if (sub === '/' && req.method === 'GET') return call('/list', 'GET');
      if (sub === '/' && req.method === 'POST') return call('/upsert', 'POST', b);
      if (sub === '/' && req.method === 'DELETE') return call('/remove', 'POST', b);
      return json({ ok: false, error: 'not found' }, 404);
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
  async push(d) { // a message for one therapist goes only to that therapist's phones; everything else goes to the admin/monitor phones
    const key = d.therapistId != null ? 'thpush:' + d.therapistId : 'push'; const toks = (await this.state.storage.get(key)) || []; const dead = await sendAll(this.env, toks, d).catch(() => []); if (dead.length) await this.state.storage.put(key, toks.filter((t) => !dead.includes(t)));
  }
  async fetch(req) {
    const u = new URL(req.url); const w = u.pathname.slice(1);
    if (w === 'ws') { const [c, s] = Object.values(new WebSocketPair()); this.state.acceptWebSocket(s); const now = Date.now(); s.serializeAttachment({ connectedAt: now, lastSeen: now, center: u.searchParams.get('c') }); await this.state.storage.deleteAlarm(); return new Response(null, { status: 101, webSocket: c }); }
    if (w === 'push') { const { token } = await req.json(); const l = ((await this.state.storage.get('push')) || []).filter((t) => t !== token); l.push(token); await this.state.storage.put('push', l.slice(-20)); return json({ ok: true }); }
    if (w === 'thpush') { const { therapistId, token, off } = await req.json(); const k = 'thpush:' + Number(therapistId); const l = ((await this.state.storage.get(k)) || []).filter((t) => t !== token); if (!off) l.push(token); await this.state.storage.put(k, l.slice(-5)); return json({ ok: true }); }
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

// One small Durable Object that holds the call-centre staff accounts.
export class Registry {
  constructor(state, env) { this.state = state; this.core = new AgentsCore({ storage: state.storage }); this.chain = Promise.resolve(); }
  mutex(fn) { const r = this.chain.then(fn, fn); this.chain = r.catch(() => {}); return r; } // password checks + lockout counters must not interleave
  async fetch(req) {
    const u = new URL(req.url), w = u.pathname.slice(1); const b = req.method === 'GET' ? {} : await req.json().catch(() => ({}));
    const out = (r) => json(r.body, r.status);
    if (w === 'check') return json(await this.core.isActive(u.searchParams.get('email')));
    if (w === 'list') return json({ ok: true, data: await this.core.list() });
    if (w === 'get') return json({ ok: true, data: await this.core.get(u.searchParams.get('email')) });
    return this.mutex(async () => {
      if (w === 'gate') { const k = 'gt:' + String(b.key || '').slice(0, 60), g = (await this.state.storage.get(k)) || { n: 0, until: 0 }, now = Date.now(); // failed-attempt counter for the admin login
        if (b.op === 'check') return json({ locked: g.until > now });
        if (b.op === 'ok') { await this.state.storage.delete(k); return json({ ok: true }); }
        g.n = g.until > now ? g.n : g.n + 1; if (g.n >= Math.max(3, Number(b.max) || 8)) { g.until = now + 15 * 60000; g.n = 0; } await this.state.storage.put(k, g); return json({ locked: g.until > now }); }
      if (w === 'login') return out(await this.core.login(b.email, b.password));
      if (w === 'password') return out(await this.core.changePassword(b.email, b.oldPassword, b.newPassword));
      if (w === 'upsert') return out(await this.core.upsert(b));
      if (w === 'remove') return out(await this.core.remove(b.email));
      return json({ ok: false, error: 'not found' }, 404);
    });
  }
}

export { hmacOk };
