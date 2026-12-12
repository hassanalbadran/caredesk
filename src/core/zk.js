'use strict';
// ZKTeco attendance devices over the standard "Ethernet communication" protocol (UDP 4370): connect, device info, users, stored punches, live punches, subnet scan.
// Dependency-free (node:dgram). The wire format is the one used by ZKTeco's own SDK and by the open pyzk / node-zklib libraries.
const dgram = require('node:dgram');
const os = require('node:os');
const C = {
  CONNECT: 1000, EXIT: 1001, ENABLE: 1002, DISABLE: 1003, AUTH: 1102, GET_FREE_SIZES: 50, OPTIONS_RRQ: 11, GET_TIME: 201, REG_EVENT: 500, USERTEMP_RRQ: 9, ATTLOG_RRQ: 13,
  PREPARE_DATA: 1500, DATA: 1501, FREE_DATA: 1502, PREPARE_BUFFER: 1503, READ_BUFFER: 1504, ACK_OK: 2000, ACK_ERROR: 2001, ACK_DATA: 2002, ACK_UNAUTH: 2005, EF_ATTLOG: 1,
};
const USHRT = 65535;
function checksum(p) {
  let s = 0, i = 0, l = p.length;
  while (l > 1) { s += p.readUInt16LE(i); i += 2; if (s > USHRT) s -= USHRT; l -= 2; }
  if (l) s += p[p.length - 1];
  while (s > USHRT) s -= USHRT;
  s = ~s; while (s < 0) s += USHRT; return s;
}
function packet(cmd, session, reply, data = Buffer.alloc(0)) {
  const b = Buffer.alloc(8 + data.length); b.writeUInt16LE(cmd, 0); b.writeUInt16LE(session, 4); b.writeUInt16LE(reply, 6); data.copy(b, 8);
  b.writeUInt16LE(checksum(b), 2); b.writeUInt16LE((reply + 1) % USHRT, 6); return b; // the checksum covers the reply id before it is advanced
}
const head = (b) => ({ cmd: b.readUInt16LE(0), session: b.readUInt16LE(4), reply: b.readUInt16LE(6), data: b.subarray(8) });
function commKey(key, session, ticks = 50) { // password handshake used by devices that have a communication key set
  let k = 0; for (let i = 0; i < 32; i++) k = ((k << 1) | ((key >>> i) & 1)) >>> 0; k = (k + session) >>> 0;
  const b = Buffer.alloc(4); b.writeUInt32LE(k); const x = Buffer.from([b[0] ^ 0x5a, b[1] ^ 0x4b, b[2] ^ 0x53, b[3] ^ 0x4f]);
  const sw = Buffer.from([x[2], x[3], x[0], x[1]]); const B = ticks & 0xff; return Buffer.from([sw[0] ^ B, sw[1] ^ B, B, sw[3] ^ B]);
}
const decodeTime = (t) => { const s = t % 60; t = Math.floor(t / 60); const mi = t % 60; t = Math.floor(t / 60); const h = t % 24; t = Math.floor(t / 24); const d = (t % 31) + 1; t = Math.floor(t / 31); const mo = (t % 12) + 1; t = Math.floor(t / 12); return new Date(t + 2000, mo - 1, d, h, mi, s).getTime(); };
const encodeTime = (ms) => { const d = new Date(ms); return ((((d.getFullYear() - 2000) * 12 + d.getMonth()) * 31 + d.getDate() - 1) * 24 * 60 + d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds(); };
const cstr = (b) => { const i = b.indexOf(0); return b.subarray(0, i < 0 ? b.length : i).toString('utf8').trim(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class ZKClient {
  constructor({ ip, port = 4370, timeout = 5000, key = 0 }) { Object.assign(this, { ip, port, timeout, key: Number(key) || 0 }); this.session = 0; this.reply = 0; this.sock = null; this.q = []; this.onEvent = null; this.alive = false; }
  _open() {
    return new Promise((res, rej) => {
      const s = dgram.createSocket('udp4'); this.sock = s; s.on('error', (e) => { this._fail(e); rej(e); }); s.on('message', (m, r) => { if (r.address === this.ip && m.length >= 8) this._msg(m); });
      s.bind(0, res);
    });
  }
  _fail(e) { const w = this.q.splice(0); for (const x of w) { clearTimeout(x.t); x.rej(e); } }
  _msg(m) {
    const h = head(m);
    if (h.cmd === C.REG_EVENT && this.onEvent) { this.sock.send(packet(C.ACK_OK, this.session, h.reply), this.port, this.ip); try { this.onEvent(h.data); } catch { /* handler errors never stop the stream */ } return; }
    const w = this.q[0];
    if (w && w.collect) { // PREPARE_DATA, DATA..., ACK_OK: finished at the closing ACK, or shortly after all announced bytes arrived if the device omits it
      w.parts.push(h); clearTimeout(w.t); if (h.cmd === C.DATA) w.got += h.data.length;
      if (h.cmd === C.ACK_OK || h.cmd === C.ACK_ERROR) { this.q.shift(); w.res(w.parts); } else if (w.got >= w.need) w.t = setTimeout(() => { this.q.shift(); w.res(w.parts); }, 300); else w.t = setTimeout(() => { this.q.shift(); w.rej(new Error('timeout')); }, this.timeout);
      return;
    }
    if (w) { clearTimeout(w.t); this.q.shift(); w.res(h); }
  }
  // one command, one reply (replies arrive in order; the device handles a single request at a time)
  _send(cmd, data) {
    return new Promise((res, rej) => {
      const w = { res, rej, t: setTimeout(() => { const i = this.q.indexOf(w); if (i >= 0) this.q.splice(i, 1); rej(new Error('timeout')); }, this.timeout) }; this.q.push(w);
      const p = packet(cmd, this.session, this.reply, data); this.reply = p.readUInt16LE(6); this.sock.send(p, this.port, this.ip, (e) => { if (e) rej(e); });
    });
  }
  // a command whose answer is several packets: PREPARE_DATA, DATA..., ACK_OK
  _stream(cmd, data, need) {
    return new Promise((res, rej) => {
      const w = { res, rej, collect: true, parts: [], got: 0, need, t: setTimeout(() => { const i = this.q.indexOf(w); if (i >= 0) this.q.splice(i, 1); rej(new Error('timeout')); }, this.timeout) };
      this.q.push(w); const p = packet(cmd, this.session, this.reply, data); this.reply = p.readUInt16LE(6); this.sock.send(p, this.port, this.ip);
    });
  }
  async connect() {
    await this._open(); this.session = 0; this.reply = 0; let r = await this._send(C.CONNECT);
    this.session = r.session; this.reply = r.reply;
    if (r.cmd === C.ACK_UNAUTH) { r = await this._send(C.AUTH, commKey(this.key, this.session)); if (r.cmd !== C.ACK_OK) throw Object.assign(new Error('device refused the communication key'), { code: 'AUTH' }); }
    else if (r.cmd !== C.ACK_OK) throw new Error('device did not accept the connection');
    this.alive = true; return this;
  }
  async disconnect() { try { if (this.alive) await this._send(C.EXIT); } catch { /* device already gone */ } this.alive = false; clearInterval(this._ka); if (this.sock) { try { this.sock.close(); } catch { /* closed */ } this.sock = null; } }
  async option(name) { const r = await this._send(C.OPTIONS_RRQ, Buffer.from(name + '\0')); if (r.cmd !== C.ACK_OK && r.cmd !== C.ACK_DATA) return ''; const s = cstr(r.data); const i = s.indexOf('='); return i < 0 ? s : s.slice(i + 1); }
  async info() { const [serial, name, platform, firmware] = await Promise.all([this.option('~SerialNumber'), this.option('~DeviceName'), this.option('~Platform'), this.option('~ZKFPVersion')].map((p) => p.catch(() => ''))); return { serial, name, platform, firmware }; }
  async sizes() { const r = await this._send(C.GET_FREE_SIZES); const d = r.data; const f = (i) => (d.length >= (i + 1) * 4 ? d.readInt32LE(i * 4) : 0); return { users: f(4), fingers: f(6), records: f(8) }; }
  // read a table (users or punches) through the buffered transfer: ask for it, read it in chunks, release it
  async _table(command, count) {
    await this._send(C.DISABLE);
    try {
      const a = await this._send(C.PREPARE_BUFFER, (() => { const b = Buffer.alloc(11); b.writeInt8(1, 0); b.writeInt16LE(command, 1); return b; })());
      let total; if (a.cmd === C.DATA) return this._rows(a.data, count); if (a.cmd !== C.ACK_OK || a.data.length < 5) throw new Error('device would not release its data'); total = a.data.readUInt32LE(1);
      const out = []; const CH = 16 * 1024;
      for (let start = 0; start < total; start += CH) {
        const size = Math.min(CH, total - start); const b = Buffer.alloc(8); b.writeInt32LE(start, 0); b.writeInt32LE(size, 4);
        const parts = await this._stream(C.READ_BUFFER, b, size + 0); let got = 0;
        for (const p of parts) { if (p.cmd === C.DATA) { out.push(p.data); got += p.data.length; } else if (p.cmd === C.PREPARE_DATA) { /* announces the size */ } }
        if (got < size) throw new Error('short read');
      }
      await this._send(C.FREE_DATA).catch(() => {}); return this._rows(Buffer.concat(out), count);
    } finally { await this._send(C.ENABLE).catch(() => {}); }
  }
  _rows(buf, count) { const size = buf.readUInt32LE(0); const body = buf.subarray(4, 4 + size); const rs = count ? Math.floor(size / count) : 0; return { body, rs }; }
  async punches() {
    const { records } = await this.sizes(); if (!records) return []; const { body, rs } = await this._table(C.ATTLOG_RRQ, records); const out = [];
    for (let o = 0; o + rs <= body.length; o += rs) {
      if (rs === 8) out.push({ bio_id: String(body.readUInt16LE(o)), state: body[o + 2], ts: decodeTime(body.readUInt32LE(o + 4)) });
      else if (rs === 16) out.push({ bio_id: String(body.readUInt32LE(o)), state: body[o + 8], ts: decodeTime(body.readUInt32LE(o + 4)) });
      else if (rs >= 40) out.push({ bio_id: cstr(body.subarray(o + 2, o + 26)), state: body[o + 26], ts: decodeTime(body.readUInt32LE(o + 28)) });
    }
    return out;
  }
  async users() {
    const { users } = await this.sizes(); if (!users) return []; const { body, rs } = await this._table(C.USERTEMP_RRQ, users); const out = [];
    for (let o = 0; o + rs <= body.length; o += rs) {
      if (rs === 28) out.push({ uid: body.readUInt16LE(o), name: cstr(body.subarray(o + 8, o + 16)), bio_id: String(body.readUInt32LE(o + 24)) });
      else if (rs >= 72) out.push({ uid: body.readUInt16LE(o), name: cstr(body.subarray(o + 11, o + 35)), bio_id: cstr(body.subarray(o + 48, o + 72)) });
    }
    return out;
  }
  // live punches: cb({ bio_id, ts, state }); the session is kept alive and the caller reconnects if onClose fires
  async live(cb, onClose = () => {}) {
    this.onEvent = (d) => {
      let id, st, tm;
      if (d.length === 12) { id = String(d.readUInt32LE(0)); st = d[4]; tm = d.subarray(6, 12); } else if (d.length >= 32) { id = cstr(d.subarray(0, 24)); st = d[24]; tm = d.subarray(26, 32); } else return;
      cb({ bio_id: id, state: st, ts: new Date(tm[0] + 2000, tm[1] - 1, tm[2], tm[3], tm[4], tm[5]).getTime() });
    };
    const b = Buffer.alloc(4); b.writeUInt32LE(C.EF_ATTLOG); const r = await this._send(C.REG_EVENT, b); if (r.cmd !== C.ACK_OK) throw new Error('device would not start live mode');
    this._ka = setInterval(() => { this._send(C.GET_TIME).catch((e) => { clearInterval(this._ka); this.alive = false; onClose(e); }); }, 30000); this._ka.unref();
  }
}

// ---- finding devices on the local network --------------------------------------------------------
function localSubnets() {
  const out = []; for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === 'IPv4' && !i.internal && i.netmask === '255.255.255.0') out.push({ base: i.address.split('.').slice(0, 3).join('.'), own: i.address });
  const seen = new Set(); return out.filter((s) => !seen.has(s.base) && seen.add(s.base));
}
// A device answers a connect request with "ok" or "unauthorised" (it has a communication key); anything else on port 4370 stays silent.
function scan({ subnets = localSubnets(), port = 4370, wait = 1800 } = {}) {
  return new Promise((resolve) => {
    const s = dgram.createSocket('udp4'); const found = new Map();
    s.on('error', () => {}); s.on('message', (m, r) => { if (m.length >= 8) { const h = head(m); if (h.cmd === C.ACK_OK || h.cmd === C.ACK_UNAUTH) found.set(r.address, { ip: r.address, port, locked: h.cmd === C.ACK_UNAUTH }); } });
    s.bind(0, () => {
      const p = packet(C.CONNECT, 0, 0); for (const sn of subnets) for (let i = 1; i < 255; i++) { const ip = `${sn.base}.${i}`; if (ip !== sn.own) s.send(p, port, ip, () => {}); }
      setTimeout(() => { try { s.close(); } catch { /* closed */ } resolve([...found.values()]); }, wait);
    });
  });
}
async function probe(dev) { // name + serial for a found device (best effort)
  const z = new ZKClient({ ip: dev.ip, port: dev.port, timeout: 2500, key: dev.key });
  try { await z.connect(); const i = await z.info(); return { ...dev, ...i }; } catch (e) { return { ...dev, error: e.code === 'AUTH' ? 'AUTH' : 'NO_REPLY' }; } finally { await z.disconnect(); }
}
module.exports = { ZKClient, scan, probe, localSubnets, checksum, packet, head, commKey, decodeTime, encodeTime, C, sleep };
