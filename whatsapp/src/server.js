'use strict';
// The one door into CareDesk Chat: serves the UI and a small JSON API. Listens on this computer only, unless the manager opens it to the clinic network.
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { ChatError } = require('./core/chat');

const UI = path.join(__dirname, 'ui');
const STATIC = { '/': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/app.css': ['app.css', 'text/css; charset=utf-8'] };
const CSP = "default-src 'self'; img-src 'self' data:; media-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const INLINE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'video/mp4']);
const MAX_MEDIA = 50 * 1024 * 1024;
const fontFile = (name) => { const m = /^(cairo|zain)-(arabic|latin)-(400|700)-normal\.woff2$/.exec(name); if (!m) return null; try { return path.join(path.dirname(require.resolve(`@fontsource/${m[1]}/package.json`)), 'files', name); } catch { return null; } };
const lanAddresses = () => Object.values(os.networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a.address);
const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

function createServer({ chat, mediaDir, version = '', onSettings = () => {}, port: fixedPort }) {
  const clients = new Map(); const fails = new Map(); let server = null; let port = fixedPort;

  const json = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers }); res.end(JSON.stringify(body)); };
  const cookie = (req) => /(?:^|;\s*)cdchat=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1] || '';
  const setCookie = (token, age) => ({ 'set-cookie': `cdchat=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}` });
  const allowedHost = (host) => {
    const names = ['127.0.0.1', 'localhost', ...(chat.settings().lan ? [...lanAddresses(), os.hostname().toLowerCase()] : [])];
    return names.some((n) => String(host || '').toLowerCase() === `${n}:${port}`);
  };
  const body = (req) => new Promise((resolve, reject) => {
    let s = ''; req.setEncoding('utf8');
    req.on('data', (d) => { s += d; if (s.length > 65536) { reject(new ChatError('big', 'الطلب كبير', 413)); req.destroy(); } });
    req.on('end', () => { try { const v = JSON.parse(s || '{}'); resolve(v && typeof v === 'object' ? v : {}); } catch { reject(new ChatError('json', 'طلب غير صالح')); } });
    req.on('error', reject);
  });
  const viewers = () => { const out = {}; for (const c of clients.values()) if (c.jid) (out[c.jid] ||= []).includes(c.user.name) || out[c.jid].push(c.user.name); return out; };
  const broadcast = (ev) => {
    for (const [id, c] of clients) {
      if (!chat.session(c.token)) { c.res.end(); clients.delete(id); continue; }
      c.res.write(`data: ${JSON.stringify(ev)}\n\n`);
    }
  };
  chat.on('event', broadcast);
  chat.on('wipe', () => fs.rmSync(mediaDir, { recursive: true, force: true }));
  const beat = setInterval(() => { for (const c of clients.values()) c.res.write(': .\n\n'); }, 25000); beat.unref();

  const state = (user) => {
    const s = chat.conn;
    return { conn: { status: s.status, me: s.me ? String(s.me.id).split(/[:@]/)[0] : null, name: s.me?.name || '', hasQr: !!s.qr }, quota: chat.quota(), counts: chat.counts(), version, staff: chat.users().map((u) => ({ id: u.id, name: u.name })), me: user };
  };

  async function media(res, q) {
    const jid = q.get('jid'); const id = q.get('id');
    const row = chat.get('SELECT media FROM messages WHERE jid=? AND id=?', jid, id); if (!row || !row.media) throw new ChatError('none', 'الملف غير متوفر', 404);
    const info = JSON.parse(row.media); const file = path.join(mediaDir, crypto.createHash('sha256').update(`${jid} ${id}`).digest('hex'));
    if (!fs.existsSync(file)) {
      if (info.size > MAX_MEDIA) throw new ChatError('big', 'الملف كبير، افتحه من الهاتف', 413);
      const m = await chat.media(jid, id);
      let buf; try { buf = await m.load(); } catch { throw new ChatError('gone', 'تعذّر تنزيل الملف. قد يكون قديماً؛ افتحه من الهاتف.', 502); }
      // written aside then renamed, so a second request never reads half a file
      fs.mkdirSync(mediaDir, { recursive: true }); const tmp = `${file}.${crypto.randomBytes(4).toString('hex')}`; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, file);
    }
    const mime = String(info.mime || '').split(';')[0].trim().toLowerCase(); const inline = INLINE.has(mime);
    const name = (info.name || 'file').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(-120);
    res.writeHead(200, { 'content-type': inline ? mime : 'application/octet-stream', 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}`, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, max-age=86400' });
    fs.createReadStream(file).on('error', (e) => { console.error('media:', e.code); res.destroy(); }).pipe(res);
  }

  async function handle(req, res) {
    if (!allowedHost(req.headers.host)) return json(res, 421, { error: 'host' });
    const url = new URL(req.url, 'http://x'); const p = url.pathname; const q = url.searchParams;
    if (req.method === 'GET') {
      const st = STATIC[p];
      if (st) { res.writeHead(200, { 'content-type': st[1], 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-cache' }); return res.end(fs.readFileSync(path.join(UI, st[0]))); }
      if (p.startsWith('/fonts/')) { const f = fontFile(p.slice(7)); if (!f || !fs.existsSync(f)) return json(res, 404, { error: 'none' }); res.writeHead(200, { 'content-type': 'font/woff2', 'cache-control': 'max-age=604800' }); return res.end(fs.readFileSync(f)); }
    } else if (req.method !== 'POST') return json(res, 405, { error: 'method' });
    // a web page from somewhere else can neither send this header nor match our origin
    if (req.method === 'POST' && (req.headers['x-cd'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '') || (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`))) return json(res, 403, { error: 'csrf', message: 'طلب مرفوض' });
    const data = req.method === 'POST' ? await body(req) : null;
    const token = cookie(req); const user = chat.session(token);

    if (p === '/api/me') return json(res, 200, { user, setup: chat.needsSetup(), local: isLocal(req) });
    if (p === '/api/setup' && data) { if (!isLocal(req)) throw new ChatError('local', 'الإعداد الأول من حاسوب العيادة نفسه', 403); const r = chat.setup(data.name, data.password); return json(res, 200, { user: r.user }, setCookie(r.token, 1209600)); }
    if (p === '/api/login' && data) {
      // wrong tries are counted per name and per device, before any password hashing, so guessing or flooding stops early
      const ip = req.socket.remoteAddress; const keys = [[`${ip} ${String(data.name).trim()}`, 5], [ip, 20]];
      const live = (k) => { const f = fails.get(k); return f && f.until > chat.now() ? f.n : 0; };
      if (keys.some(([k, max]) => live(k) >= max)) throw new ChatError('wait', 'محاولات كثيرة. انتظر خمس دقائق.', 429);
      try { const r = chat.login(data.name, data.password); fails.delete(keys[0][0]); return json(res, 200, { user: r.user }, setCookie(r.token, 1209600)); }
      catch (e) { if (e.code === 'login') { if (fails.size > 2000) for (const [k, f] of fails) if (f.until <= chat.now()) fails.delete(k); for (const [k] of keys) fails.set(k, { n: live(k) + 1, until: chat.now() + 300e3 }); } throw e; }
    }
    if (!user) return json(res, 401, { error: 'auth', message: 'سجّل الدخول' });
    const admin = () => { if (user.role !== 'admin') throw new ChatError('role', 'هذا الخيار للمدير', 403); };

    if (data) {
      switch (p) {
        case '/api/logout': chat.logout(token); broadcast({ type: 'presence', viewers: viewers() }); return json(res, 200, {}, setCookie('', 0));
        case '/api/view': { const c = clients.get(data.cid); if (c && c.user.id === user.id) { c.jid = data.jid || null; broadcast({ type: 'presence', viewers: viewers() }); } return json(res, 200, {}); }
        case '/api/send': return json(res, 200, await chat.send(user, data.jid, data.text));
        case '/api/new': return json(res, 200, await chat.start(user, data.phone, data.text));
        case '/api/chat': return json(res, 200, chat.update(data.jid, data));
        case '/api/read': chat.markRead(data.jid); return json(res, 200, {});
        case '/api/quota': return json(res, 200, await chat.refreshQuota());
        case '/api/quick': admin(); chat.saveQuick(data); return json(res, 200, {});
        case '/api/quick/delete': admin(); chat.deleteQuick(data.id); return json(res, 200, {});
        case '/api/users': admin(); chat.saveUser(data); broadcast({ type: 'state' }); return json(res, 200, {});
        case '/api/password':
          // not 401: the screen treats 401 as "signed out"
          try { chat.logout(chat.login(user.name, data.current).token); } catch { throw new ChatError('current', 'كلمة المرور الحالية غير صحيحة'); }
          chat.saveUser({ ...chat.users().find((u) => u.id === user.id), active: true, password: String(data.password || '') || ' ' }); return json(res, 200, {}, setCookie(chat.login(user.name, data.password).token, 1209600));
        case '/api/settings': { admin(); const before = chat.settings(); const s = chat.saveSettings(data); onSettings(s); json(res, 200, s); if (before.lan !== s.lan) setTimeout(relisten, 200); return; }
        case '/api/reconnect': admin(); await chat.engine.start(); return json(res, 200, {});
        case '/api/unlink': admin(); await chat.engine.logout(); return json(res, 200, {});
        default: return json(res, 404, { error: 'none' });
      }
    }
    switch (p) {
      case '/api/state': return json(res, 200, state(user));
      case '/api/chats': return json(res, 200, chat.list({ tab: q.get('tab') || 'all', q: q.get('q') || '' }));
      case '/api/chat': return json(res, 200, chat.open(q.get('jid'), Number(q.get('limit')) || 150));
      case '/api/quick': return json(res, 200, chat.quick());
      case '/api/media': return media(res, q);
      case '/api/users': admin(); return json(res, 200, chat.users());
      // the QR code links a phone to this app, so only the manager may see it
      case '/api/qr': { admin(); const qr = chat.conn.qr; return json(res, 200, { image: qr ? await require('qrcode').toDataURL(qr, { margin: 1, width: 280 }) : null }); }
      case '/api/settings': admin(); return json(res, 200, { ...chat.settings(), urls: lanAddresses().map((a) => `http://${a}:${port}`) });
      case '/api/events': {
        const cid = crypto.randomBytes(8).toString('hex');
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
        res.write(`retry: 2000\ndata: ${JSON.stringify({ type: 'hello', cid, viewers: viewers() })}\n\n`);
        clients.set(cid, { res, user, token, jid: null });
        req.on('close', () => { clients.delete(cid); broadcast({ type: 'presence', viewers: viewers() }); });
        return;
      }
      default: return json(res, 404, { error: 'none' });
    }
  }

  const listen = () => new Promise((resolve, reject) => {
    server = http.createServer((req, res) => handle(req, res).catch((e) => {
      if (!(e instanceof ChatError)) console.error('server:', e && e.stack);
      if (res.headersSent) return res.end();
      json(res, e instanceof ChatError ? e.status : 500, { error: e.code || 'error', message: e instanceof ChatError ? e.message : 'حدث خطأ غير متوقع' });
    }));
    server.headersTimeout = 15000; server.requestTimeout = 60000;
    server.once('error', reject);
    server.listen(port ?? chat.settings().port, chat.settings().lan ? '0.0.0.0' : '127.0.0.1', () => { port = server.address().port; resolve(port); });
  });
  const close = () => new Promise((resolve) => { clients.clear(); if (!server) return resolve(); server.closeAllConnections(); server.close(() => resolve()); });
  // if the network cannot be opened, fall back to this computer alone rather than leave the app without a server
  const relisten = () => close().then(listen).catch((e) => { console.error('server:', e.message); chat.saveSettings({ lan: false }); return listen(); }).catch((e) => console.error('server:', e.message));
  return { listen, close: async () => { clearInterval(beat); await close(); }, port: () => port, lanAddresses };
}
module.exports = { createServer };
