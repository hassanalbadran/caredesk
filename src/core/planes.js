'use strict';
// Several Plane accounts for one centre (e.g. morning shift / evening shift, 7 therapists each). Every account is a Plane instance with its own
// credentials, request budget (60/min per key) and therapist list; this manager routes each booking / webhook to the right one.
const { Plane } = require('./plane');

class Planes {
  constructor(svc, opts = {}) { this.svc = svc; this.opts = opts; this.db = svc.db; this.inst = new Map(); this._ensure(); }
  _meta() { return this.db.getSetting('plane_accounts', []) || []; } // [{id,key,name}] — 'main' always exists (key 'plane')
  _ensure() {
    const meta = this._meta(); const ids = new Set(['main', ...meta.map((m) => m.id)]);
    for (const id of ids) if (!this.inst.has(id)) this.inst.set(id, new Plane(this.svc, { ...this.opts, id, key: id === 'main' ? 'plane' : 'plane_' + id, owner: (tid) => this.ownerOf(tid) === id }));
    for (const id of [...this.inst.keys()]) if (!ids.has(id)) this.inst.delete(id);
  }
  main() { return this.inst.get('main'); }
  all() { this._ensure(); return [...this.inst.values()]; }
  get(id) { this._ensure(); return this.inst.get(id || 'main') || this.main(); }
  // explicit list of an extra account wins; everybody else belongs to the main account
  ownerOf(tid) { for (const m of this._meta()) { const c = this.db.getSetting('plane_' + m.id, {}) || {}; if ((c.therapists || []).map(Number).includes(Number(tid))) return m.id; } return 'main'; }
  forTherapist(tid) { return this.get(this.ownerOf(tid)); }
  addAccount(name) { const meta = this._meta(); const id = 'a' + (Math.max(0, ...meta.map((m) => Number(String(m.id).slice(1)) || 0)) + 1); meta.push({ id, name: String(name || 'حساب').slice(0, 40) }); this.db.setSetting('plane_accounts', meta); this._ensure(); this.get(id).saveCfg({ name: String(name || 'حساب').slice(0, 40), enabled: true }); return id; }
  removeAccount(id) { if (id === 'main') return false; this.db.setSetting('plane_accounts', this._meta().filter((m) => m.id !== id)); this._ensure(); return true; }
  accounts() { return this.all().map((p) => { const c = p.cfg(); return { id: p.id, name: p.id === 'main' ? (c.name || 'الحساب الرئيسي') : c.name, enabled: !!c.enabled, ready: p.ready(), therapists: this.db.all('SELECT id FROM therapists WHERE active=1').map((t) => t.id).filter((t) => this.ownerOf(t) === p.id) }; }); }
  secrets() { return this.all().map((p) => { const c = p.cfg(); return c.enabled ? c.webhookSecret : ''; }).filter(Boolean); }

  morning(date) { return Promise.all(this.all().map((p) => p.morning(date).catch((e) => ({ error: String(e.message) })))).then((r) => r.reduce((a, x) => ({ created: a.created + (x.created || 0), skipped: a.skipped + (x.skipped || 0), errors: a.errors + (x.errors || 0), lists: a.lists + (x.lists || 0) }), { created: 0, skipped: 0, errors: 0, lists: 0 })); }
  _bk(id) { return this.db.get('SELECT therapist_id FROM bookings WHERE id=?', id); }
  async onEvent(action, entity, id, detail) {
    if (entity !== 'booking') return; const b = this._bk(Number(id)); const p = b ? this.forTherapist(b.therapist_id) : this.main();
    await p.onEvent(action, entity, id, detail);
    if (p !== this.main() && ['arrive', 'timer.start', 'timer.finish', 'booking.move', 'booking.update'].includes(action)) this.main().snapshot(this.svc.today(), action); // the main instance keeps the day journal for every account
  }
  webhook(payload, actor) { const d = (payload && payload.data) || {}; const row = d.id && this.db.get('SELECT acct FROM plane_items WHERE item_id=?', d.id); return this.get(row && row.acct).webhook(payload, actor); }
  // a therapist's list (day|week); everyone: one item per therapist, name by name
  async sendList(tid, kind, date) { return this.forTherapist(tid).sendList(tid, kind, date); }
  async sendAll(kind, date = this.svc.today()) {
    const out = { sent: [], skipped: [], failed: [] };
    for (const t of this.db.all('SELECT id,name FROM therapists WHERE active=1')) { try { (await this.sendList(t.id, kind, date)) ? out.sent.push(t.name) : out.skipped.push(t.name); } catch (e) { out.failed.push({ name: t.name, error: String(e.message).slice(0, 80) }); } }
    return out;
  }
  // everything that is not tied to one account is answered by the main instance
  lateScan() { return this.main().lateScan(); } lateLog(d) { return this.main().lateLog(d); } offToday(d) { return this.main().offToday(d); } reassignOptions(d, t) { return this.main().reassignOptions(d, t); } reassign(a, b) { return this.main().reassign(a, b); } freeSlots(d, m) { return this.main().freeSlots(d, m); }
  snapshots(d) { return this.main().snapshots(d); } snapshotGet(i) { return this.main().snapshotGet(i); } summary(d) { return this.main().summary(d); } snapshot(d, r) { return this.main().snapshot(d, r); }
  budget() { return this.all().map((p) => ({ id: p.id, ...p.budget() })); }
}
module.exports = { Planes };
