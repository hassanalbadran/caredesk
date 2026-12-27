'use strict';
// Stand-in for WhatsApp, used by the tests and by `npm run demo`. Never used in the packaged app.
const { EventEmitter } = require('node:events');
class FakeEngine extends EventEmitter {
  constructor() { super(); this.sent = []; this.read = []; this.cap = null; this.n = 0; this.broken = false; }
  async start() { this.emit('state', { status: 'online', me: { id: '9647700000000', name: 'العيادة' } }); }
  async stop() {}
  async logout() { this.emit('state', { status: 'qr', qr: 'demo-qr-code' }); }
  async send(jid, text) { if (this.broken) throw new Error('down'); this.sent.push({ jid, text }); return { id: 'S' + (++this.n) }; }
  async exists(num) { return num.endsWith('000') ? null : `${num}@s.whatsapp.net`; }
  async markRead(keys) { this.read.push(...keys); }
  async fetchCap() { return this.cap; }
  async fetchLock() {}
  async media() { return Buffer.from('demo'); }
}
module.exports = { FakeEngine };
