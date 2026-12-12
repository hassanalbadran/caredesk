'use strict';
const test = require('node:test');
const assert = require('node:assert');
const dgram = require('node:dgram');
const zk = require('../src/core/zk');
const { C } = zk;

// A pretend ZKTeco terminal that speaks the protocol as documented (not a real device: a real terminal still has to be tried once).
function fakeDevice({ rec = 40, key = null, punches, users }) {
  const srv = dgram.createSocket('udp4'); const SESSION = 4321; let client = null;
  const send = (cmd, reply, data) => srv.send(zk.packet(cmd, SESSION, reply, data || Buffer.alloc(0)), client.port, client.address);
  const encPunch = (p, o, b) => { if (rec === 40) { b.writeUInt16LE(Number(p.id), o); b.write(String(p.id), o + 2, 'ascii'); b[o + 26] = 1; b.writeUInt32LE(zk.encodeTime(p.ts), o + 28); } else if (rec === 16) { b.writeUInt32LE(Number(p.id), o); b.writeUInt32LE(zk.encodeTime(p.ts), o + 4); b[o + 8] = 1; } else { b.writeUInt16LE(Number(p.id), o); b[o + 2] = 1; b.writeUInt32LE(zk.encodeTime(p.ts), o + 4); } };
  let pendingTable = null;
  srv.on('message', (m, r) => {
    client = r; const h = zk.head(m);
    switch (h.cmd) {
      case C.CONNECT: return key === null ? send(C.ACK_OK, h.reply) : send(C.ACK_UNAUTH, h.reply);
      case C.AUTH: return send(h.data.equals(zk.commKey(key, SESSION)) ? C.ACK_OK : C.ACK_ERROR, h.reply);
      case C.OPTIONS_RRQ: { const k = h.data.toString().replace(/\0/g, ''); return send(C.ACK_OK, h.reply, Buffer.from(`${k}=${k === '~SerialNumber' ? 'SN-777' : k === '~DeviceName' ? 'K40' : 'x'}\0`)); }
      case C.GET_FREE_SIZES: { const b = Buffer.alloc(80); b.writeInt32LE(users.length, 16); b.writeInt32LE(punches.length, 32); return send(C.ACK_OK, h.reply, b); }
      case C.PREPARE_BUFFER: {
        const cmd = h.data.readInt16LE(1); let body;
        if (cmd === C.ATTLOG_RRQ) { body = Buffer.alloc(punches.length * rec); punches.forEach((p, i) => encPunch(p, i * rec, body)); }
        else { body = Buffer.alloc(users.length * 72); users.forEach((u, i) => { body.writeUInt16LE(u.uid, i * 72); body.write(u.name, i * 72 + 11, 'utf8'); body.write(String(u.id), i * 72 + 48, 'ascii'); }); }
        pendingTable = Buffer.concat([(() => { const b = Buffer.alloc(4); b.writeUInt32LE(body.length); return b; })(), body]);
        const d = Buffer.alloc(5); d[0] = 0; d.writeUInt32LE(pendingTable.length, 1); return send(C.ACK_OK, h.reply, d);
      }
      case C.READ_BUFFER: {
        const start = h.data.readInt32LE(0), size = h.data.readInt32LE(4); const chunk = pendingTable.subarray(start, start + size); const sz = Buffer.alloc(4); sz.writeUInt32LE(chunk.length); send(C.PREPARE_DATA, h.reply, sz);
        for (let o = 0; o < chunk.length; o += 1024) send(C.DATA, h.reply, chunk.subarray(o, o + 1024)); return send(C.ACK_OK, h.reply);
      }
      case C.REG_EVENT: { send(C.ACK_OK, h.reply); const d = Buffer.alloc(12); d.writeUInt32LE(55, 0); d[4] = 1; d[6] = 26; d[7] = 12; d[8] = 11; d[9] = 9; d[10] = 5; d[11] = 7; return setTimeout(() => send(C.REG_EVENT, 1, d), 30); }
      default: return send(C.ACK_OK, h.reply);
    }
  });
  return new Promise((res) => srv.bind(0, '127.0.0.1', () => res({ port: srv.address().port, close: () => srv.close() })));
}
const P = [{ id: 12, ts: new Date(2026, 11, 7, 8, 55, 3).getTime() }, { id: 12, ts: new Date(2026, 11, 7, 15, 2, 40).getTime() }, { id: 31, ts: new Date(2026, 11, 8, 9, 10, 0).getTime() }];
const U = [{ uid: 1, id: 12, name: 'Sara' }, { uid: 2, id: 31, name: 'Ali' }];

test('time encoding round-trips and the checksum matches the documented example', () => {
  const t = new Date(2026, 11, 30, 23, 59, 58).getTime(); assert.strictEqual(zk.decodeTime(zk.encodeTime(t)), t);
  const pk = zk.packet(C.CONNECT, 0, 0); assert.strictEqual(pk.length, 8); assert.strictEqual(zk.head(pk).cmd, C.CONNECT);
  const bytes = Buffer.from(pk); bytes.writeUInt16LE(0, 2); bytes.writeUInt16LE(0, 6); assert.strictEqual(pk.readUInt16LE(2), zk.checksum(bytes));
});
for (const rec of [40, 16, 8]) {
  test(`reads device info, stored punches (${rec}-byte records) and users`, async () => {
    const dev = await fakeDevice({ rec, punches: P, users: U }); const c = new zk.ZKClient({ ip: '127.0.0.1', port: dev.port, timeout: 1500 });
    try {
      await c.connect(); const info = await c.info(); assert.strictEqual(info.serial, 'SN-777'); assert.strictEqual(info.name, 'K40');
      const got = await c.punches(); assert.deepStrictEqual(got.map((x) => [x.bio_id, x.ts]), P.map((x) => [String(x.id), x.ts]));
      const us = await c.users(); assert.deepStrictEqual(us.map((u) => [u.bio_id, u.name]), [['12', 'Sara'], ['31', 'Ali']]);
    } finally { await c.disconnect(); dev.close(); }
  });
}
test('a device with a communication key is unlocked with it, and refused with a wrong one', async () => {
  const dev = await fakeDevice({ key: 8899, punches: P, users: U });
  const ok = new zk.ZKClient({ ip: '127.0.0.1', port: dev.port, timeout: 1500, key: 8899 }); const bad = new zk.ZKClient({ ip: '127.0.0.1', port: dev.port, timeout: 1500, key: 1 });
  try { await ok.connect(); assert.ok(ok.alive); await assert.rejects(bad.connect(), (e) => e.code === 'AUTH'); } finally { await ok.disconnect(); await bad.disconnect(); dev.close(); }
});
test('live punches arrive as events and are acknowledged', async () => {
  const dev = await fakeDevice({ punches: P, users: U }); const c = new zk.ZKClient({ ip: '127.0.0.1', port: dev.port, timeout: 1500 });
  try { await c.connect(); const ev = await new Promise((res, rej) => { c.live(res).catch(rej); setTimeout(() => rej(new Error('no event')), 2000); }); assert.strictEqual(ev.bio_id, '55'); assert.strictEqual(ev.ts, new Date(2026, 11, 11, 9, 5, 7).getTime()); }
  finally { await c.disconnect(); dev.close(); }
});
test('the scan finds a device on the network and ignores silence', async () => {
  const dev = await fakeDevice({ punches: P, users: U }); const locked = await fakeDevice({ key: 5, punches: [], users: [] });
  try {
    const f = await zk.scan({ subnets: [{ base: '127.0.0', own: '127.0.0.250' }], port: dev.port, wait: 600 }); assert.deepStrictEqual(f.map((x) => [x.ip, x.locked]), [['127.0.0.1', false]]);
    const g = await zk.scan({ subnets: [{ base: '127.0.0', own: '127.0.0.250' }], port: locked.port, wait: 600 }); assert.strictEqual(g[0].locked, true);
    const p = await zk.probe({ ip: '127.0.0.1', port: dev.port }); assert.strictEqual(p.serial, 'SN-777');
    assert.strictEqual((await zk.probe({ ip: '127.0.0.1', port: locked.port })).error, 'AUTH');
  } finally { dev.close(); locked.close(); }
});
