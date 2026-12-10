import { hubOn, hubActive, _resetHub } from './_hub.js';
// الأرشيف الدائم (Google Sheet عبر Apps Script): STORE_URL + STORE_KEY. إن لم يُضبطا يعمل كل شيء كما كان.
export const storeOn = (env) => !!(env.STORE_URL && env.STORE_KEY);
export async function store(env, payload, ms = 9000) {
  const r = await fetch(env.STORE_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...payload, k: env.STORE_KEY }), redirect: 'follow', signal: AbortSignal.timeout(ms) });
  let j; try { j = JSON.parse(await r.text()); } catch { throw new Error('STORE_BAD_RESPONSE'); }
  if (!j.ok) { const e = new Error(j.err || 'STORE_ERROR'); e.code = j.err; throw e; }
  return j;
}
// لا نكتب للشيت إلا عند تغيّر المحتوى (بصمة لكل isolate) أو كل 30 دقيقة للترميم؛ فشل الكتابة لا يكسر الطلب.
const seen = new Map(); const HEAL_MS = 30 * 60000;
export async function mirror(env, key, sig, payload) {
  const s = seen.get(key); if (s && s.sig === sig && Date.now() - s.t < HEAL_MS) return false;
  await store(env, payload, 20000); seen.set(key, { sig, t: Date.now() }); return true;
}
export const rowsSig = (rows) => rows.map((x) => [x.id, x.status, x.seq, x.time, x.patient_name, x.phone, x.age, x.address, x.doctor_id, (x.missing || []).join()].join('|')).join('~');
// موظفون فعّالون: يُخزَّن 60 ثانية. إن فشل الاتصال أو كانت الورقة فارغة => لا قيد (لا نوقف الكول سنتر بسبب عطل).
let act = { at: 0, list: null };
export async function agentActive(env, email) {
  if (hubOn(env)) { const v = await hubActive(env, email); if (v !== null) return v; } // the hub's registry is the source of truth once it has agents
  if (!storeOn(env)) return true;
  if (Date.now() - act.at > 60000) { try { act = { at: Date.now(), list: (await store(env, { op: 'agents' }, 5000)).list }; } catch { act = { at: Date.now() - 45000, list: act.list }; } }
  return !act.list || !act.list.length || act.list.includes(String(email || '').toLowerCase());
}
export const _resetCache = () => { _resetHub(); seen.clear(); act = { at: 0, list: null }; };
