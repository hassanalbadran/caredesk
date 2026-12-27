'use strict';
// Adapter between the Baileys library (the engine OpenWA also uses) and our core. It only sends when a person presses send.
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const skip = (jid) => !jid || jid.endsWith('@broadcast') || jid.endsWith('@newsletter');
const num = (v) => (v && typeof v.toNumber === 'function' ? v.toNumber() : Number(v || 0));
const TYPES = { conversation: 'text', extendedTextMessage: 'text', imageMessage: 'image', videoMessage: 'video', ptvMessage: 'video', audioMessage: 'audio', documentMessage: 'document', stickerMessage: 'sticker', locationMessage: 'location', liveLocationMessage: 'location', contactMessage: 'contact', contactsArrayMessage: 'contact' };
const HIDDEN = ['protocolMessage', 'reactionMessage', 'senderKeyDistributionMessage', 'messageContextInfo', 'pollUpdateMessage', 'keepInChatMessage', 'pinInChatMessage'];

// someone who arrived by tapping a click-to-WhatsApp advert carries the advert in the first message
function adOf(info) {
  if (!info) return null;
  const ad = info.externalAdReply; const src = `${info.conversionSource || ''} ${info.entryPointConversionSource || ''}`.toLowerCase();
  if (!(ad && (ad.sourceType === 'ad' || ad.ctwaClid)) && !/ctwa|(^|[_ ])ad($|[_ ])/.test(src)) return null;
  return { title: String(ad?.title || ad?.body || '').slice(0, 120), url: String(ad?.sourceUrl || '').slice(0, 300) };
}

// pure: raw WhatsApp message -> our shape (B = the baileys module)
function normalize(B, msg, jid) {
  const content = B.normalizeMessageContent(msg.message); if (!content) return null;
  const key = Object.keys(content).find((k) => !HIDDEN.includes(k) && content[k] !== null && content[k] !== undefined); if (!key) return null;
  const part = content[key]; const type = TYPES[key] || 'other';
  let text = typeof part === 'string' ? part : part.text || part.caption || '';
  if (type === 'document' && !text) text = part.fileName || '';
  if (type === 'contact') text = part.displayName || '';
  if (type === 'location') text = `${part.degreesLatitude},${part.degreesLongitude}`;
  const media = ['image', 'video', 'audio', 'document', 'sticker'].includes(type) ? { mime: part.mimetype || '', name: part.fileName || '', size: num(part.fileLength), seconds: part.seconds || 0 } : null;
  return { id: msg.key.id, jid, fromMe: !!msg.key.fromMe, senderName: msg.key.fromMe ? null : msg.pushName || null, ts: num(msg.messageTimestamp) * 1000 || Date.now(), type, text: String(text).slice(0, 20000),
    media, raw: media ? JSON.stringify({ key: msg.key, message: content }, B.BufferJSON.replacer) : null, ad: msg.key.fromMe ? null : adOf(part.contextInfo), status: num(msg.status) || null };
}

class BaileysEngine extends EventEmitter {
  constructor({ dir }) { super(); this.auth = path.join(dir, 'auth'); this.sock = null; this.stopped = true; this.tries = 0; this.sentCache = new Map(); this.line = Promise.resolve(); }
  step(fn) { this.line = this.line.then(fn).catch((e) => console.error('engine:', e && e.message)); return this.line; }

  // one socket at a time: a second call while connected (or while connecting) does nothing
  start() { if (this.sock) return Promise.resolve(); return (this.opening ||= this.connect().finally(() => { this.opening = null; })); }
  async connect() {
    this.stopped = false; clearTimeout(this.timer);
    const B = this.B || (this.B = await import('@whiskeysockets/baileys'));
    const logger = this.logger || (this.logger = require('pino')({ level: 'silent' })); // never log message content
    const { state, saveCreds } = await B.useMultiFileAuthState(this.auth);
    let version; try { version = (await B.fetchLatestWaWebVersion({ signal: AbortSignal.timeout(8000) })).version; } catch { /* the bundled version */ }
    if (this.stopped) return; // stop() was called while we were still getting ready
    this.paired = !!state.creds.me;
    this.emit('state', { status: 'connecting' });
    const sock = this.sock = (B.makeWASocket || B.default)({
      auth: { creds: state.creds, keys: B.makeCacheableSignalKeyStore(state.keys, logger) }, logger, ...(version ? { version } : {}),
      browser: B.Browsers.windows('Desktop'), markOnlineOnConnect: false, syncFullHistory: false, generateHighQualityLinkPreview: false, // the phone keeps getting its notifications
      getMessage: async (key) => this.sentCache.get(key.id),
    });
    const on = (name, fn) => sock.ev.on(name, (x) => { if (sock === this.sock) this.step(() => fn(x)); });
    sock.ev.on('creds.update', () => { if (!sock.dead) saveCreds(); });
    sock.ev.on('connection.update', (u) => { if (sock === this.sock) this.connection(u); });
    on('messaging-history.set', async (h) => {
      for (const m of h.lidPnMappings || []) this.emit('lid', { lid: m.lid, pn: B.jidNormalizedUser(m.pn) });
      const chats = []; for (const c of h.chats || []) { const jid = await this.chatId(c.id, c.pnJid); if (jid) chats.push({ jid, name: c.name, unread: Math.max(0, c.unreadCount || 0) }); }
      this.names(h.contacts);
      this.emit('history', { chats, messages: await this.list(h.messages) });
    });
    // "append" here means it arrived while this computer was off (or we sent it): still new to the staff
    on('messages.upsert', async ({ messages }) => { const list = await this.list(messages); if (list.length) this.emit('messages', list); });
    on('messages.update', async (ups) => { for (const u of ups) { if (u.update.status === undefined || u.update.status === null) continue; const jid = await this.chatId(u.key.remoteJid, u.key.remoteJidAlt); if (jid) this.emit('status', { jid, id: u.key.id, status: num(u.update.status) }); } });
    on('contacts.upsert', (c) => this.names(c));
    on('contacts.update', (c) => this.names(c));
    on('groups.upsert', (g) => this.groups(g));
    on('groups.update', (g) => this.groups(g));
    on('lid-mapping.update', ({ lid, pn }) => this.emit('lid', { lid: B.jidNormalizedUser(lid), pn: B.jidNormalizedUser(pn) }));
    on('message-capping.update', (c) => this.emit('cap', c));
  }
  async connection({ connection, lastDisconnect, qr, reachoutTimeLock }) {
    const B = this.B;
    if (reachoutTimeLock) this.emit('lock', { active: !!reachoutTimeLock.isActive, until: reachoutTimeLock.timeEnforcementEnds ? new Date(reachoutTimeLock.timeEnforcementEnds).getTime() : null });
    if (qr) { this.tries = 0; this.emit('state', { status: 'qr', qr }); }
    if (connection === 'open') {
      this.tries = 0; this.emit('state', { status: 'online', me: { id: this.sock.user.id, name: this.sock.user.name || '' } });
      this.step(async () => this.groups(Object.values(await this.sock.groupFetchAllParticipating())));
    }
    if (connection !== 'close' || this.stopped) return;
    const code = lastDisconnect?.error?.output?.statusCode;
    const dead = this.sock; this.sock = null;
    if (code === B.DisconnectReason.connectionReplaced) return void this.emit('state', { status: 'replaced' });
    if (code === B.DisconnectReason.forbidden) return void this.emit('state', { status: 'banned' });
    if (code === B.DisconnectReason.loggedOut) { if (dead) dead.dead = true; fs.rmSync(this.auth, { recursive: true, force: true }); this.emit('state', { status: 'logged_out' }); } else this.emit('state', { status: 'connecting' });
    // while nobody has scanned yet, bring the next QR code back quickly
    const wait = code === B.DisconnectReason.restartRequired || code === B.DisconnectReason.loggedOut ? 500 : !this.paired ? 2000 : Math.min(30000, 2000 * 2 ** this.tries++);
    this.retryIn(wait);
  }
  retryIn(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.start().catch((e) => { console.error('engine:', e.message); this.retryIn(30000); }), ms); }
  // one id per person: the phone number whenever WhatsApp reveals it, otherwise its hidden id
  async chatId(jid, alt) {
    if (skip(jid)) return null;
    const B = this.B; let id = B.jidNormalizedUser(jid);
    if (id.endsWith('@lid')) {
      let pn = alt && alt.endsWith('@s.whatsapp.net') ? alt : null;
      if (!pn) pn = await this.sock?.signalRepository?.lidMapping?.getPNForLID(id).catch(() => null);
      if (pn) { pn = B.jidNormalizedUser(pn); this.emit('lid', { lid: id, pn }); return pn; }
    }
    return id;
  }
  async list(messages = []) { const out = []; for (const m of messages) { const jid = await this.chatId(m.key?.remoteJid, m.key?.remoteJidAlt); const n = jid && normalize(this.B, m, jid); if (n) out.push(n); } return out; }
  names(list = []) { const out = list.map((c) => ({ jid: c.phoneNumber || c.id, name: c.name || c.verifiedName || c.notify, weak: !c.name && !c.verifiedName })).filter((c) => c.name && c.jid && !skip(c.jid)).map((c) => ({ ...c, jid: this.B.jidNormalizedUser(c.jid) })); if (out.length) this.emit('names', out); }
  groups(list = []) { const out = list.filter((g) => g.id && g.subject).map((g) => ({ jid: g.id, name: g.subject })); if (out.length) this.emit('names', out); }

  async send(jid, text) {
    const r = await this.sock.sendMessage(jid, { text });
    this.sentCache.set(r.key.id, r.message); if (this.sentCache.size > 500) this.sentCache.delete(this.sentCache.keys().next().value);
    return { id: r.key.id, ts: num(r.messageTimestamp) * 1000 || Date.now() };
  }
  async exists(phone) { const [r] = (await this.sock.onWhatsApp(phone)) || []; return r?.exists ? this.B.jidNormalizedUser(r.jid) : null; }
  async markRead(keys) { if (keys.length) await this.sock.readMessages(keys); }
  async fetchCap() { return this.sock.fetchNewChatMessageCap(); }
  async fetchLock() { await this.sock.fetchAccountReachoutTimelock(); }
  async media(raw) { const m = JSON.parse(raw, this.B.BufferJSON.reviver); return this.B.downloadMediaMessage(m, 'buffer', {}, { logger: this.logger, reuploadRequest: this.sock.updateMediaMessage }); }
  async logout() {
    try { await this.sock?.logout(); } catch { /* already gone */ }
    await this.stop(); fs.rmSync(this.auth, { recursive: true, force: true }); await this.start();
  }
  async stop() { this.stopped = true; clearTimeout(this.timer); const s = this.sock; this.sock = null; try { s?.end(undefined); } catch { /* closed */ } }
}
module.exports = { BaileysEngine, normalize, adOf };
