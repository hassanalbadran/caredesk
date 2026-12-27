'use strict';
// Domain of CareDesk Chat: staff, chats, messages, quota guard. No network and no Electron here, so it runs under node --test.
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

const DEFAULTS = { dailyNewLimit: 20, markRead: true, lan: false, port: 3860, autoStart: false };
const DAY = 86400e3;

class ChatError extends Error { constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; } }
const fail = (code, message, status) => { throw new ChatError(code, message, status); };
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const hashPass = (pass, salt = crypto.randomBytes(16).toString('hex')) => `${salt}:${crypto.scryptSync(String(pass), salt, 32).toString('hex')}`;
const checkPass = (pass, stored) => { const [salt, h] = String(stored).split(':'); return !!h && crypto.timingSafeEqual(Buffer.from(h, 'hex'), crypto.scryptSync(String(pass), salt, 32)); };

// 07XXXXXXXXX (Iraqi mobile) -> 9647XXXXXXXXX; international numbers are kept
function normalizePhone(raw) {
  let d = String(raw || '').replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x6f0).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^07\d{9}$/.test(d)) d = '964' + d.slice(1); else if (/^7\d{9}$/.test(d)) d = '964' + d;
  return d.length >= 8 && d.length <= 15 && !d.startsWith('0') ? d : null;
}
const isGroup = (jid) => jid.endsWith('@g.us');

class Chat extends EventEmitter {
  constructor({ file = ':memory:', now = () => Date.now(), engine = null } = {}) {
    super(); this.now = now; this.engine = engine; this.conn = { status: 'off', me: null, qr: null }; this.cap = null; this.lock = null; this.sending = Promise.resolve(); this.gap = 800; this.sendTimeout = 45000;
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chats(jid TEXT PRIMARY KEY, name TEXT, custom_name TEXT, note TEXT, last_ts INTEGER NOT NULL DEFAULT 0, last_text TEXT, last_from_me INTEGER NOT NULL DEFAULT 0,
        unread INTEGER NOT NULL DEFAULT 0, has_in INTEGER NOT NULL DEFAULT 0, has_out INTEGER NOT NULL DEFAULT 0, ad TEXT, assignee INTEGER, pinned INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS messages(jid TEXT NOT NULL, id TEXT NOT NULL, from_me INTEGER NOT NULL, sender_name TEXT, ts INTEGER NOT NULL, type TEXT NOT NULL, text TEXT, status INTEGER, staff_id INTEGER, media TEXT, raw TEXT, PRIMARY KEY(jid,id));
      CREATE INDEX IF NOT EXISTS messages_ts ON messages(jid, ts);
      CREATE TABLE IF NOT EXISTS newchats(jid TEXT PRIMARY KEY, ts INTEGER NOT NULL, staff_id INTEGER);
      CREATE TABLE IF NOT EXISTS quick(id INTEGER PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
    const c = this.kv('cap'); if (c) this.cap = c; const l = this.kv('lock'); if (l) this.lock = l;
    if (engine) this.attach(engine);
  }
  get(sql, ...p) { return this.db.prepare(sql).get(...p); }
  all(sql, ...p) { return this.db.prepare(sql).all(...p); }
  run(sql, ...p) { return this.db.prepare(sql).run(...p); }
  tx(fn) { this.db.exec('BEGIN'); try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }
  kv(k, v) { if (v === undefined) { const r = this.get('SELECT v FROM kv WHERE k=?', k); return r ? JSON.parse(r.v) : null; } this.run('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v)); return v; }
  settings() { return { ...DEFAULTS, ...(this.kv('settings') || {}) }; }
  saveSettings(p) {
    const s = this.settings();
    if (p.dailyNewLimit !== undefined) { const n = Number(p.dailyNewLimit); if (!Number.isInteger(n) || n < 1 || n > 1000) fail('limit', 'الحد اليومي رقم بين 1 و1000'); s.dailyNewLimit = n; }
    for (const k of ['markRead', 'lan', 'autoStart']) if (p[k] !== undefined) s[k] = !!p[k];
    this.kv('settings', s); this.emit('event', { type: 'state' }); return s;
  }

  // ---- staff ----
  needsSetup() { return !this.get('SELECT 1 FROM users LIMIT 1'); }
  users() { return this.all('SELECT id,name,role,active FROM users ORDER BY id'); }
  saveUser({ id, name, password, role = 'agent', active = true }) {
    name = String(name || '').trim(); if (!name || name.length > 40) fail('name', 'اكتب اسم الموظف');
    if (!['admin', 'agent'].includes(role)) fail('role', 'صلاحية غير معروفة');
    if (password && String(password).length < 6) fail('pass', 'كلمة المرور ستة أحرف على الأقل');
    const other = this.get('SELECT id FROM users WHERE name=?', name); if (other && other.id !== id) fail('dup', 'الاسم مستعمل');
    if (!id) { if (!password) fail('pass', 'اكتب كلمة المرور'); return Number(this.run('INSERT INTO users(name,pass,role,active) VALUES(?,?,?,?)', name, hashPass(password), role, active ? 1 : 0).lastInsertRowid); }
    const u = this.get('SELECT * FROM users WHERE id=?', id); if (!u) fail('none', 'الموظف غير موجود', 404);
    if (u.role === 'admin' && u.active && (role !== 'admin' || !active) && this.get("SELECT COUNT(*) n FROM users WHERE role='admin' AND active=1").n === 1) fail('lastadmin', 'لازم يبقى مدير واحد على الأقل');
    this.run('UPDATE users SET name=?, role=?, active=?, pass=? WHERE id=?', name, role, active ? 1 : 0, password ? hashPass(password) : u.pass, id);
    if (password || !active) this.run('DELETE FROM sessions WHERE user_id=?', id);
    return id;
  }
  setup(name, password) { if (!this.needsSetup()) fail('setup', 'الإعداد الأول تم سابقاً', 403); this.saveUser({ name, password, role: 'admin' }); return this.login(name, password); }
  login(name, password) {
    const u = this.get('SELECT * FROM users WHERE name=? AND active=1', String(name || '').trim());
    if (!u || !checkPass(password, u.pass)) fail('login', 'الاسم أو كلمة المرور غير صحيحة', 401);
    const token = crypto.randomBytes(32).toString('hex');
    this.run('DELETE FROM sessions WHERE expires<?', this.now());
    this.run('INSERT INTO sessions VALUES(?,?,?)', sha(token), u.id, this.now() + 14 * DAY);
    return { token, user: { id: u.id, name: u.name, role: u.role } };
  }
  session(token) { return token ? this.get('SELECT u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.active=1', sha(token), this.now()) || null : null; }
  logout(token) { this.run('DELETE FROM sessions WHERE token=?', sha(String(token || ''))); }

  // ---- engine ----
  attach(engine) {
    this.engine = engine;
    engine.on('state', (s) => {
      this.conn = { status: s.status, me: s.me || this.conn.me, qr: s.qr || null };
      if (s.status === 'online' && s.me) this.account(s.me.id);
      this.emit('event', { type: 'state' }); if (s.status === 'online') this.refreshQuota();
    });
    engine.on('messages', (list) => this.ingest(list));
    engine.on('history', (h) => this.ingest(h.messages, { history: true, chats: h.chats }));
    engine.on('names', (list) => this.tx(() => list.forEach((n) => this.setName(n.jid, n.name, n.weak))));
    engine.on('status', ({ jid, id, status }) => { // 0 means WhatsApp refused it; it only replaces "pending" or "sent", never "delivered"
      if (this.run(status === 0 ? 'UPDATE messages SET status=? WHERE jid=? AND id=? AND from_me=1 AND COALESCE(status,1) BETWEEN 1 AND ?' : 'UPDATE messages SET status=? WHERE jid=? AND id=? AND status IS NOT 0 AND COALESCE(status,0)<?', status, jid, id, status === 0 ? 2 : status).changes) this.emit('event', { type: 'chat', jid }); });
    engine.on('lid', ({ lid, pn }) => this.merge(lid, pn));
    engine.on('cap', (c) => this.setCap(c));
    engine.on('lock', (l) => { this.lock = l && l.active ? l : null; this.kv('lock', this.lock); this.emit('event', { type: 'state' }); });
  }
  // another phone number was linked: the old number's conversations must not mix with it (replies would go out from the wrong number)
  account(id) {
    const num = String(id).split(/[:@]/)[0]; const old = this.kv('account'); if (old === num) return;
    if (old) { this.tx(() => { for (const t of ['messages', 'chats', 'newchats']) this.run(`DELETE FROM ${t}`); }); this.cap = null; this.lock = null; this.kv('cap', null); this.kv('lock', null); this.emit('wipe'); this.emit('event', { type: 'sync' }); }
    this.kv('account', num);
  }
  ensure(jid) { this.run('INSERT OR IGNORE INTO chats(jid) VALUES(?)', jid); return this.get('SELECT * FROM chats WHERE jid=?', jid); }
  // weak = the name the person chose for themself; it never replaces the name saved in the clinic phone
  setName(jid, name, weak) { if (jid && name) { this.ensure(jid); this.run(weak ? 'UPDATE chats SET name=COALESCE(name,?) WHERE jid=?' : 'UPDATE chats SET name=? WHERE jid=?', String(name).slice(0, 100), jid); } }
  ingest(list, { history = false, chats = [], staffId = null } = {}) {
    const touched = new Set();
    this.tx(() => {
      for (const c of chats) { this.ensure(c.jid); if (c.name) this.run('UPDATE chats SET name=COALESCE(name,?) WHERE jid=?', String(c.name).slice(0, 100), c.jid); if (c.unread) this.run('UPDATE chats SET unread=? WHERE jid=?', c.unread, c.jid); }
      for (const m of [...list].sort((a, b) => a.ts - b.ts)) {
        const c = this.ensure(m.jid);
        const fresh = this.run('INSERT OR IGNORE INTO messages(jid,id,from_me,sender_name,ts,type,text,status,staff_id,media,raw) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
          m.jid, m.id, m.fromMe ? 1 : 0, m.senderName || null, m.ts, m.type, m.text || '', m.status || null, staffId, m.media ? JSON.stringify(m.media) : null, m.raw || null).changes;
        if (!fresh) continue;
        touched.add(m.jid);
        // a conversation we opened (from here or from the phone) counts against the new-chat limit once
        if (!history && m.fromMe && !isGroup(m.jid) && !c.has_in && !c.has_out) this.run('INSERT OR IGNORE INTO newchats VALUES(?,?,?)', m.jid, m.ts, staffId);
        this.run(`UPDATE chats SET has_in=MAX(has_in,?), has_out=MAX(has_out,?) WHERE jid=?`, m.fromMe ? 0 : 1, m.fromMe ? 1 : 0, m.jid);
        if (m.ts >= c.last_ts) this.run('UPDATE chats SET last_ts=?, last_text=?, last_from_me=? WHERE jid=?', m.ts, preview(m), m.fromMe ? 1 : 0, m.jid);
        const newest = !history && m.ts >= c.last_ts;
        if (newest && !m.fromMe) this.run('UPDATE chats SET unread=unread+1, done=0 WHERE jid=?', m.jid);
        if (newest && m.fromMe) this.run('UPDATE chats SET unread=0 WHERE jid=?', m.jid);
        if (!m.fromMe && !isGroup(m.jid) && m.senderName && !c.name) this.run('UPDATE chats SET name=? WHERE jid=?', m.senderName.slice(0, 100), m.jid);
        if (m.ad) this.run('UPDATE chats SET ad=? WHERE jid=?', JSON.stringify({ ...m.ad, at: m.ts }), m.jid);
      }
    });
    if (history) this.emit('event', { type: 'sync' });
    else for (const jid of touched) this.emit('event', { type: 'chat', jid, incoming: list.some((m) => m.jid === jid && !m.fromMe) });
  }
  // WhatsApp now addresses some contacts by a hidden id first; fold that chat into the phone-number chat once both are known
  merge(from, to) {
    if (!from || !to || from === to) return;
    const a = this.get('SELECT * FROM chats WHERE jid=?', from); if (!a) return;
    this.tx(() => {
      const b = this.ensure(to);
      this.run('UPDATE OR IGNORE messages SET jid=? WHERE jid=?', to, from); this.run('DELETE FROM messages WHERE jid=?', from);
      this.run(`UPDATE chats SET name=COALESCE(name,?), custom_name=COALESCE(custom_name,?), note=COALESCE(note,?), ad=COALESCE(ad,?), assignee=COALESCE(assignee,?), unread=unread+?, has_in=MAX(has_in,?), has_out=MAX(has_out,?), pinned=MAX(pinned,?) WHERE jid=?`,
        a.name, a.custom_name, a.note, a.ad, a.assignee, a.unread, a.has_in, a.has_out, a.pinned, to);
      if (a.last_ts > b.last_ts) this.run('UPDATE chats SET last_ts=?, last_text=?, last_from_me=? WHERE jid=?', a.last_ts, a.last_text, a.last_from_me, to);
      this.run('DELETE FROM chats WHERE jid=?', from);
      // the new-chat count moves with it, unless the phone-number chat already existed (then nothing new was opened)
      if (!b.has_in && !b.has_out) this.run('UPDATE OR IGNORE newchats SET jid=? WHERE jid=?', to, from);
      this.run('DELETE FROM newchats WHERE jid=?', from);
    });
    this.emit('event', { type: 'sync', from, to });
  }

  // ---- reading ----
  row(c) {
    return { jid: c.jid, name: c.custom_name || c.name || phoneOf(c.jid) || 'بدون اسم', phone: phoneOf(c.jid), group: isGroup(c.jid), lastTs: c.last_ts, lastText: c.last_text || '', lastFromMe: !!c.last_from_me, unread: c.unread,
      never: !isGroup(c.jid) && !c.has_in && !!c.has_out, waiting: !!c.last_ts && !c.last_from_me && !c.done, ad: c.ad ? JSON.parse(c.ad) : null, pinned: !!c.pinned, assignee: c.assignee, note: c.note || '', customName: c.custom_name || '' };
  }
  list({ tab = 'all', q = '', limit = 200 } = {}) {
    const where = { all: "jid NOT LIKE '%@g.us'", waiting: "jid NOT LIKE '%@g.us' AND last_from_me=0 AND done=0", ads: 'ad IS NOT NULL', never: "jid NOT LIKE '%@g.us' AND has_in=0 AND has_out=1", groups: "jid LIKE '%@g.us'" }[tab] || fail('tab', 'تبويب غير معروف');
    const like = `%${String(q).trim().replace(/[\\%_]/g, '\\$&')}%`;
    const digits = String(q).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/\D/g, '').replace(/^0+/, '');
    const order = tab === 'ads' || tab === 'waiting' ? 'pinned DESC, (last_from_me=0 AND done=0) DESC, (ad IS NOT NULL) DESC, last_ts DESC' : 'pinned DESC, last_ts DESC';
    return this.all(`SELECT * FROM chats WHERE ${where} AND last_ts>0 AND (COALESCE(custom_name,'') LIKE ? ESCAPE '\\' OR COALESCE(name,'') LIKE ? ESCAPE '\\' OR (?<>'' AND jid LIKE ?)) ORDER BY ${order} LIMIT ?`, like, like, digits, `%${digits}%`, limit).map((c) => this.row(c));
  }
  counts() {
    const n = (w) => this.get(`SELECT COUNT(*) n FROM chats WHERE last_ts>0 AND ${w}`).n;
    return { waiting: n("jid NOT LIKE '%@g.us' AND last_from_me=0 AND done=0"), ads: n('ad IS NOT NULL AND last_from_me=0 AND done=0'), never: n("jid NOT LIKE '%@g.us' AND has_in=0 AND has_out=1"), groups: n("jid LIKE '%@g.us' AND unread>0") };
  }
  open(jid, limit = 150) {
    limit = Math.min(2000, Math.max(1, Math.floor(limit) || 150));
    const c = this.get('SELECT * FROM chats WHERE jid=?', jid); if (!c) fail('none', 'المحادثة غير موجودة', 404);
    const messages = this.all('SELECT m.id,m.from_me fromMe,m.sender_name sender,m.ts,m.type,m.text,m.status,m.media,u.name staff FROM messages m LEFT JOIN users u ON u.id=m.staff_id WHERE m.jid=? ORDER BY m.ts DESC, m.rowid DESC LIMIT ?', jid, limit).reverse()
      .map((m) => ({ ...m, fromMe: !!m.fromMe, media: m.media ? JSON.parse(m.media) : null }));
    return { chat: this.row(c), messages, more: limit < 2000 && this.get('SELECT COUNT(*) n FROM messages WHERE jid=?', jid).n > messages.length };
  }
  markRead(jid) {
    const c = this.get('SELECT unread FROM chats WHERE jid=?', jid); if (!c || !c.unread) return;
    const keys = this.all('SELECT id FROM messages WHERE jid=? AND from_me=0 ORDER BY ts DESC LIMIT ?', jid, Math.min(c.unread, 20)).map((m) => ({ remoteJid: jid, id: m.id, fromMe: false }));
    this.run('UPDATE chats SET unread=0 WHERE jid=?', jid); this.emit('event', { type: 'chat', jid });
    if (this.settings().markRead && this.conn.status === 'online' && !isGroup(jid)) Promise.resolve(this.engine.markRead(keys)).catch(() => {});
  }
  update(jid, p) {
    if (!this.get('SELECT 1 FROM chats WHERE jid=?', jid)) fail('none', 'المحادثة غير موجودة', 404);
    if (p.name !== undefined) this.run('UPDATE chats SET custom_name=? WHERE jid=?', String(p.name).trim().slice(0, 100) || null, jid);
    if (p.note !== undefined) this.run('UPDATE chats SET note=? WHERE jid=?', String(p.note).slice(0, 2000), jid);
    if (p.pinned !== undefined) this.run('UPDATE chats SET pinned=? WHERE jid=?', p.pinned ? 1 : 0, jid);
    if (p.done !== undefined) this.run('UPDATE chats SET done=?, unread=CASE WHEN ? THEN 0 ELSE unread END WHERE jid=?', p.done ? 1 : 0, p.done ? 1 : 0, jid);
    if (p.assignee !== undefined) this.run('UPDATE chats SET assignee=? WHERE jid=?', p.assignee || null, jid);
    this.emit('event', { type: 'chat', jid }); return this.row(this.get('SELECT * FROM chats WHERE jid=?', jid));
  }

  // ---- quota ----
  setCap(c) {
    if (!c) return;
    const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
    const time = (v) => { const n = num(v); return n ? (n < 1e12 ? n * 1000 : n) : null; };
    this.cap = { total: num(c.total_quota), used: num(c.used_quota), status: c.capping_status || 'NONE', cycleEnd: time(c.cycle_end_timestamp), at: this.now() };
    this.kv('cap', this.cap); this.emit('event', { type: 'state' });
  }
  async refreshQuota() {
    if (!this.engine || this.conn.status !== 'online') return this.quota();
    try { this.setCap(await this.engine.fetchCap()); } catch { /* not offered for this account */ }
    try { await this.engine.fetchLock(); } catch { /* same */ }
    return this.quota();
  }
  quota() {
    const d = new Date(this.now()); const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); const month = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    const n = (from) => this.get('SELECT COUNT(*) n FROM newchats WHERE ts>=?', from).n;
    const msgs = (fromMe) => this.get('SELECT COUNT(*) n FROM messages WHERE from_me=? AND ts>=?', fromMe, day).n;
    const limit = this.settings().dailyNewLimit; const today = n(day);
    let cap = this.cap; if (cap && cap.cycleEnd && cap.cycleEnd < this.now()) cap = null;
    const known = !!(cap && cap.total > 0 && cap.used >= 0);
    const waFull = !!cap && (cap.status === 'CAPPED' || (known && cap.used >= cap.total));
    const waWarn = !!cap && (/WARNING/.test(cap.status) || (known && cap.used >= cap.total * 0.8));
    const locked = this.lock && (!this.lock.until || this.lock.until > this.now()) ? this.lock : null;
    const level = locked || waFull || today >= limit ? 'full' : waWarn || today >= limit * 0.8 ? 'warn' : 'ok';
    return { level, today, month: n(month), limit, sentToday: msgs(1), receivedToday: msgs(0), wa: cap && (known || cap.status !== 'NONE') ? cap : null, waFull, lock: locked };
  }

  // ---- sending ----
  guardNew() {
    const q = this.quota();
    if (q.lock) fail('locked', 'واتساب قيّد بدء المحادثات الجديدة حالياً. الرد على المحادثات الموجودة ممكن.', 429);
    if (q.waFull) fail('capped', 'وصلت حد واتساب للمحادثات الجديدة. انتظر بداية الدورة القادمة.', 429);
    if (q.today >= q.limit) fail('daily', `وصلت الحد اليومي للمحادثات الجديدة (${q.limit}). المدير يقدر يغيّره من الإعدادات.`, 429);
  }
  // one message at a time with a short gap: a double click or a stuck key must never turn into a burst
  queue(fn) { const run = this.sending.then(fn); this.sending = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, this.gap))); return run; }
  async send(user, jid, text) {
    text = String(text || '').trim(); if (!text) fail('empty', 'اكتب الرسالة'); if (text.length > 4000) fail('long', 'الرسالة أطول من 4000 حرف');
    if (!/^[\w.:-]+@(s\.whatsapp\.net|g\.us|lid)$/.test(String(jid))) fail('jid', 'محادثة غير صالحة');
    return this.queue(async () => {
      if (this.conn.status !== 'online') fail('offline', 'واتساب غير متصل الآن. الرسالة لم تُرسل.', 503);
      const c = this.get('SELECT has_in,has_out,last_ts FROM chats WHERE jid=?', jid);
      if (!isGroup(jid) && !(c && (c.has_in || c.has_out))) this.guardNew();
      let sent; let timer;
      // a hung connection must not block everyone else's messages for good
      const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new ChatError('slow', 'تأخر الإرسال. تأكد من المحادثة قبل أن تعيد الإرسال.', 504)), this.sendTimeout); });
      try { sent = await Promise.race([this.engine.send(jid, text), late]); } catch (e) { if (e instanceof ChatError) throw e; fail('send', 'تعذّر الإرسال. حاول مرة ثانية.', 502); } finally { clearTimeout(timer); }
      this.ingest([{ jid, id: sent.id, fromMe: true, ts: sent.ts || this.now(), type: 'text', text, status: 1 }], { staffId: user.id });
      // the engine may echo the message before send() returns, so record the author either way
      this.run('UPDATE messages SET staff_id=? WHERE jid=? AND id=?', user.id, jid, sent.id);
      // this computer's clock may be behind WhatsApp's: a reply still has to sit after the message it answers
      const at = Math.max(sent.ts || this.now(), c?.last_ts || 0);
      this.run('UPDATE messages SET ts=MAX(ts,?) WHERE jid=? AND id=?', at, jid, sent.id);
      this.run('UPDATE chats SET assignee=COALESCE(assignee,?), last_ts=MAX(last_ts,?), last_text=?, last_from_me=1, unread=0 WHERE jid=?', user.id, at, text.slice(0, 120), jid);
      this.emit('event', { type: 'chat', jid });
      return { id: sent.id, jid };
    });
  }
  async start(user, phone, text) {
    const num = normalizePhone(phone); if (!num) fail('phone', 'رقم الهاتف غير صحيح');
    if (this.conn.status !== 'online') fail('offline', 'واتساب غير متصل الآن.', 503);
    const jid = await this.engine.exists(num).catch(() => fail('check', 'تعذّر التحقق من الرقم.', 502));
    if (!jid) fail('nowa', 'هذا الرقم ليس عليه واتساب');
    return this.send(user, jid, text);
  }
  async media(jid, id) {
    const m = this.get('SELECT media,raw,type FROM messages WHERE jid=? AND id=?', jid, id);
    if (!m || !m.raw) fail('none', 'الملف غير متوفر', 404);
    if (this.conn.status !== 'online') fail('offline', 'واتساب غير متصل الآن.', 503);
    return { info: JSON.parse(m.media || '{}'), type: m.type, load: () => this.engine.media(m.raw) };
  }

  // ---- quick replies ----
  quick() { return this.all('SELECT * FROM quick ORDER BY id'); }
  saveQuick({ id, title, text }) {
    title = String(title || '').trim().slice(0, 60); text = String(text || '').trim().slice(0, 4000); if (!title || !text) fail('quick', 'اكتب العنوان والنص');
    if (id) this.run('UPDATE quick SET title=?, text=? WHERE id=?', title, text, id); else this.run('INSERT INTO quick(title,text) VALUES(?,?)', title, text);
    this.emit('event', { type: 'quick' });
  }
  deleteQuick(id) { this.run('DELETE FROM quick WHERE id=?', id); this.emit('event', { type: 'quick' }); }
  close() { this.db.close(); }
}
const phoneOf = (jid) => (jid.endsWith('@s.whatsapp.net') ? jid.split('@')[0].split(':')[0] : '');
const LABEL = { image: 'صورة', video: 'فيديو', audio: 'رسالة صوتية', document: 'ملف', sticker: 'ملصق', location: 'موقع', contact: 'جهة اتصال', other: 'رسالة' };
const preview = (m) => (m.type === 'text' ? m.text : LABEL[m.type] + (m.text ? ': ' + m.text : '')).slice(0, 120);

module.exports = { Chat, ChatError, normalizePhone, DEFAULTS };
