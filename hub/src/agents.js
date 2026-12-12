// Call-centre staff accounts, kept inside Cloudflare (one small Durable Object, no Google Sheet).
// storage keys: ag:<email> = {email,name,salt,hash,it,active,at} · lk:<email> = {n,until}
const enc = new TextEncoder();
export const PBKDF2_IT = 100000; // the Workers runtime allows at most 100000 iterations
const EMAIL = /^[^\s@|;]{1,64}@[^\s@|;]{1,120}$/, MAX_FAILS = 5, LOCK_MS = 15 * 60000;
const hex = (u) => [...new Uint8Array(u)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));
async function derive(pw, salt, it) { const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: it }, k, 256)); }
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const CENTER = /^[a-z0-9_-]{2,30}$/;
// links: which staff profile of which centre this account is (therapist accounts): [{center, kind, id}]
export const cleanLinks = (l) => (Array.isArray(l) ? l : []).map((x) => ({ center: String((x || {}).center || ''), kind: String((x || {}).kind || 'therapist'), id: Number((x || {}).id) })).filter((x) => CENTER.test(x.center) && ['therapist', 'secretary'].includes(x.kind) && Number.isSafeInteger(x.id) && x.id > 0).filter((x, i, a) => a.findIndex((y) => y.center === x.center) === i).slice(0, 6);
export const normEmail = (e) => String(e || '').trim().toLowerCase();

export class AgentsCore {
  constructor({ storage, now = Date.now, iterations = PBKDF2_IT }) { Object.assign(this, { storage, now, it: iterations }); }
  async _all() { return [...(await this.storage.list({ prefix: 'ag:' })).values()]; }
  async count() { return (await this._all()).length; }
  async list() { return (await this._all()).map((a) => ({ email: a.email, name: a.name, active: a.active !== false, at: a.at, links: a.links || [] })).sort((a, b) => a.email.localeCompare(b.email)); }
  async _hash(pw) { const salt = hex(crypto.getRandomValues(new Uint8Array(16))); return { salt, it: this.it, hash: await derive(pw, salt, this.it) }; }
  async get(email) { const a = await this.storage.get('ag:' + normEmail(email)); return a ? { email: a.email, name: a.name, active: a.active !== false, links: a.links || [] } : null; }
  async upsert({ email, name, password, active, links }) {
    email = normEmail(email); if (!EMAIL.test(email)) return { status: 400, body: { ok: false, error: 'البريد غير صالح' } };
    const cur = await this.storage.get('ag:' + email);
    if (!cur && !(typeof password === 'string' && password.length >= 6 && password.length <= 200)) return { status: 400, body: { ok: false, error: 'كلمة المرور 6 أحرف على الأقل' } };
    if (password != null && password !== '' && (typeof password !== 'string' || password.length < 6 || password.length > 200)) return { status: 400, body: { ok: false, error: 'كلمة المرور 6 أحرف على الأقل' } };
    const rec = { ...(cur || {}), email, name: String(name || (cur && cur.name) || email.split('@')[0]).trim().slice(0, 60), active: active == null ? (cur ? cur.active !== false : true) : !!active, at: this.now() };
    if (links !== undefined) rec.links = cleanLinks(links);
    if (password) Object.assign(rec, await this._hash(password));
    await this.storage.put('ag:' + email, rec); await this.storage.delete('lk:' + email); return { status: 200, body: { ok: true, created: !cur } };
  }
  async remove(email) { email = normEmail(email); const had = await this.storage.get('ag:' + email); await this.storage.delete(['ag:' + email, 'lk:' + email]); return { status: had ? 200 : 404, body: { ok: !!had } }; }
  async isActive(email) { const n = await this.count(); if (!n) return { ok: true, active: true, open: true }; const a = await this.storage.get('ag:' + normEmail(email)); return { ok: true, active: !!a && a.active !== false, open: false }; }
  // 'NO_AGENTS' tells the caller nobody is registered yet (so the old AGENTS variable may still be used); never reveals whether the email exists
  async login(email, password) {
    email = normEmail(email); password = String(password || '');
    if (!(await this.count())) return { status: 404, body: { ok: false, code: 'NO_AGENTS' } };
    const lk = await this.storage.get('lk:' + email); if (lk && lk.n >= MAX_FAILS && this.now() < lk.until) return { status: 429, body: { ok: false, code: 'LOCKED', error: 'محاولات كثيرة، أعد المحاولة بعد 15 دقيقة' } };
    const a = email && password.length <= 200 ? await this.storage.get('ag:' + email) : null;
    const good = a && a.active !== false && same(await derive(password, a.salt, a.it), a.hash);
    if (!good) { await this.storage.put('lk:' + email, { n: (lk && this.now() < lk.until ? lk.n : 0) + 1, until: this.now() + LOCK_MS }); return { status: 401, body: { ok: false, code: 'BAD', error: 'البريد أو كلمة المرور غير صحيحة' } }; }
    await this.storage.delete('lk:' + email); return { status: 200, body: { ok: true, email: a.email, name: a.name, links: a.links || [] } };
  }
  async changePassword(email, oldPw, newPw) {
    const r = await this.login(email, oldPw); if (r.status !== 200) return r.status === 404 ? { status: 400, body: { ok: false, error: 'تغيير كلمة المرور غير متاح' } } : { status: r.status, body: { ...r.body, error: r.status === 401 ? 'كلمة المرور الحالية غير صحيحة' : r.body.error } };
    return this.upsert({ email, password: String(newPw || '') });
  }
}
