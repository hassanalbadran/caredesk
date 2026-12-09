// CareDesk Link — full-data replication between the PCs of ONE centre (room). The hub is only a relay + durable store:
//   every row is kept as its newest version (last-writer-wins by (ts, dev)); every accepted change gets a growing sequence number,
//   so a PC that was off simply asks "give me everything after seq N". A brand-new PC asks after 0 and receives the whole centre.
// Frames  desktop -> hub: rep.init|rep.join|rep.hello|rep.reset {dev} · rep.push {dev,b,rows} · rep.pull {since} · rep.status
//         hub -> desktop: rep.ok {op,slot,seq} · rep.err {op,error} · rep.ack {b,n} · rep.rows {rows,seq,more,live?} · rep.reset {}
// row = {t: table, pk: string, ts: ms, dev, op: 'u'|'d', d: {col: value}|null, s: hub seq}
const PAD = (n) => String(n).padStart(12, '0');
export const MAX_ROWS = 400, MAX_BYTES = 900000, PULL_ROWS = 200, PULL_BYTES = 700000;
const TBL = /^[a-z_]{3,30}$/;

export class ReplCore {
  // send(ws, obj) · others(ws) -> sockets that joined · touch(ws, patch) · storage {get,put,delete,list} · mutex(fn)
  constructor({ storage, send, others, touch, mutex }) { Object.assign(this, { storage, send, others, touch, mutex }); }
  async meta() { return (await this.storage.get('rp.meta')) || { init: null, seq: 0, slots: {}, next: 1 }; }
  async status() { const m = await this.meta(); return { init: !!m.init, seq: m.seq, devices: Object.keys(m.slots).length }; }
  err(ws, op, error) { this.send(ws, { t: 'rep.err', op, error }); }

  async onMessage(ws, m) {
    const dev = String(m.dev || '').slice(0, 60);
    switch (m.t) {
      case 'rep.status': this.send(ws, { t: 'rep.ok', op: 'status', ...(await this.status()) }); return;
      case 'rep.init': case 'rep.join': case 'rep.hello': case 'rep.reset': return this.mutex(() => this.admin(ws, m.t.slice(4), dev));
      case 'rep.push': return this.mutex(() => this.push(ws, m, dev));
      case 'rep.pull': return this.pull(ws, Number(m.since) || 0, dev);
    }
  }
  async admin(ws, op, dev) {
    if (!dev) return this.err(ws, op, 'NO_DEV'); const m = await this.meta();
    if (op === 'init') { // this PC becomes the source of truth for an empty hub
      if (m.init && m.init.dev !== dev) return this.err(ws, op, 'ALREADY_INIT'); // someone else already uploaded the centre's data: join instead
      if (!m.init) { m.init = { dev, at: Date.now() }; m.slots[dev] = 0; await this.storage.put('rp.meta', m); }
      this.touch(ws, { rep: true, dev }); return this.send(ws, { t: 'rep.ok', op, slot: m.slots[dev] ?? 0, seq: m.seq });
    }
    if (op === 'join') {
      if (!m.init) return this.err(ws, op, 'NOT_INIT');
      if (m.slots[dev] === undefined) { m.slots[dev] = m.next++; await this.storage.put('rp.meta', m); }
      this.touch(ws, { rep: true, dev }); return this.send(ws, { t: 'rep.ok', op, slot: m.slots[dev], seq: m.seq });
    }
    if (op === 'hello') {
      if (!m.init || m.slots[dev] === undefined) return this.err(ws, op, 'NOT_JOINED');
      this.touch(ws, { rep: true, dev }); return this.send(ws, { t: 'rep.ok', op, slot: m.slots[dev], seq: m.seq });
    }
    if (op === 'reset') { // wipe the centre's replicated data on the hub (every PC keeps its own copy and is told to switch sync off)
      if (m.slots[dev] === undefined && m.init) return this.err(ws, op, 'NOT_JOINED');
      for (;;) { const l = await this.storage.list({ prefix: 'rp.', limit: 128 }); const ks = [...l.keys()]; if (!ks.length) break; await this.storage.delete(ks); }
      for (const o of this.others(ws)) this.send(o, { t: 'rep.reset' });
      return this.send(ws, { t: 'rep.ok', op });
    }
  }
  async push(ws, m, dev) {
    const meta = await this.meta(); if (!meta.init || meta.slots[dev] === undefined) return this.err(ws, 'push', 'NOT_JOINED');
    const rows = Array.isArray(m.rows) ? m.rows : []; if (rows.length > MAX_ROWS || JSON.stringify(rows).length > MAX_BYTES) return this.err(ws, 'push', 'TOO_BIG');
    const out = [];
    for (const r of rows) {
      if (!r || !TBL.test(String(r.t)) || typeof r.pk !== 'string' || !r.pk || r.pk.length > 120 || !Number.isFinite(r.ts) || (r.op !== 'u' && r.op !== 'd') || (r.op === 'u' && (!r.d || typeof r.d !== 'object'))) continue;
      const key = 'rp.r.' + r.t + '|' + r.pk, cur = await this.storage.get(key);
      if (cur && !(r.ts > cur.ts || (r.ts === cur.ts && dev >= cur.dev))) continue; // an equal or newer version is already stored
      if (cur && cur.s) await this.storage.delete('rp.i.' + PAD(cur.s));
      const row = { t: r.t, pk: r.pk, ts: r.ts, dev, op: r.op, d: r.op === 'u' ? r.d : null, s: ++meta.seq };
      await this.storage.put(key, row); await this.storage.put('rp.i.' + PAD(row.s), key); out.push(row);
    }
    if (out.length) await this.storage.put('rp.meta', meta);
    this.send(ws, { t: 'rep.ack', b: m.b, n: out.length, seq: meta.seq });
    if (out.length) for (const o of this.others(ws)) this.send(o, { t: 'rep.rows', rows: out, seq: meta.seq, live: true });
  }
  async pull(ws, since, dev) {
    const meta = await this.meta(); if (!meta.init || meta.slots[dev] === undefined) return this.err(ws, 'pull', 'NOT_JOINED');
    const l = await this.storage.list({ prefix: 'rp.i.', start: 'rp.i.' + PAD(since + 1), limit: PULL_ROWS }); const idx = [...l.entries()];
    const rows = []; let bytes = 0, last = since, more = idx.length >= PULL_ROWS;
    for (let i = 0; i < idx.length; i += 100) {
      const chunk = idx.slice(i, i + 100), got = await this.storage.get(chunk.map(([, k]) => k));
      for (const [ik, rk] of chunk) { const r = got.get(rk); const seq = Number(ik.slice(5)); if (!r) { last = seq; continue; } const sz = JSON.stringify(r).length; if (rows.length && bytes + sz > PULL_BYTES) { more = true; return this.send(ws, { t: 'rep.rows', rows, seq: last, more }); } rows.push(r); bytes += sz; last = seq; }
    }
    this.send(ws, { t: 'rep.rows', rows, seq: last, more, head: meta.seq });
  }
}
