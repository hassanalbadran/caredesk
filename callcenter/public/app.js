'use strict';
(() => {
const CFG = Object.assign({ pollMs: 15000, apiBase: '', title: '' }, window.CC_CONFIG);
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, p, ...k) => { const e = document.createElement(tag); for (const [a, v] of Object.entries(p || {})) { if (a === 'class') e.className = v; else if (a.startsWith('on')) e.addEventListener(a.slice(2), v); else if (v !== false && v != null) e.setAttribute(a, v === true ? '' : v); } e.append(...k.flat(Infinity).filter((x) => x != null && x !== false)); return e; };
const pad = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, parse = (s) => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } } };
const ICON = { refresh: 'M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5', plus: 'M12 5v14M5 12h14', x: 'M18 6 6 18M6 6l12 12', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z', phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z', cal: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', grip: 'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01', chev: 'm9 18 6-6-6-6', clock: 'M12 6v6l4 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', warn: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', up: 'm18 15-6-6-6 6', down: 'm6 9 6 6 6-6', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9', bed: 'M3 11h18M3 11V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4M3 11v8M21 11v8' };
const svg = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[n]); s.append(p); return s; };

// ---------- languages ----------
const L = {
  ar: { app: 'مركز الاتصال', email: 'البريد الإلكتروني', password: 'كلمة المرور', login: 'تسجيل الدخول', newPassTitle: 'كلمة مرور جديدة', newPassHint: 'هذه أول مرة تدخل فيها بكلمة المرور المؤقتة. اختر كلمة مرور خاصة بك (8 أحرف على الأقل).', tempPass: 'كلمة المرور المؤقتة', newPass: 'كلمة المرور الجديدة', newPass2: 'تأكيد كلمة المرور', saveContinue: 'حفظ ومتابعة', passMismatch: 'كلمتا المرور غير متطابقتين',
    newBooking: 'حجز جديد', settings: 'الإعدادات', connCheck: 'فحص اتصال المراكز', connRun: 'فحص الآن', connLoading: 'جارٍ الفحص…', connUp: 'المركز متصل', connDown: 'المركز غير متصل', connQueued: (n, max) => `الطلبات المنتظرة ${n} من ${max}`, connDevice: 'جهاز', connLastSeen: 'آخر اتصال', connNoDevices: 'لا توجد أجهزة متصلة', today: 'اليوم', tomorrow: 'غداً', month: 'الشهر', all: 'الكل', therapy: 'جلسات علاجية', noDoctor: 'بدون طبيب', n: (n) => `${n} حجز`, close: 'إغلاق',
    emptyDay: 'لا توجد حجوزات في هذا اليوم', emptyAdd: 'إضافة حجز', st_booked: 'محجوز', st_arrived: 'حضر', st_finished: 'خرج', st_pending: 'بانتظار المركز', centreOffChip: 'المركز مطفأ — الحجز متاح', centreOff: 'المركز غير متصل الآن', sessionEnded: 'انتهت الجلسة', noConn: 'تعذر الاتصال',
    newBy: (n, by) => `حجز جديد: ${n}${by ? ' — ' + by : ''}`, queuedToast: (n) => n ? `المركز مطفأ — رقم المراجع ${n}، وسيُثبَّت تلقائياً عند اتصال المركز` : 'المركز مطفأ الآن — حُفظ الحجز وسيصل تلقائياً عند اتصاله', doneToast: (s) => `تم الحجز — رقم ${s}`, therapyToast: 'تم إرسال طلب الجلسة العلاجية',
    bookTitle: 'حجز جديد', kindDoctor: 'موعد طبيب', kindTherapy: 'جلسة علاجية', doctor: 'الطبيب', day: 'اليوم', time: 'الوقت', timeNone: 'حسب الدور', pickDoctor: 'اختر الطبيب أولاً', noSlots: 'لا توجد أوقات متاحة في هذا اليوم', preferredDay: 'اليوم المفضّل',
    name: 'الاسم', phone: 'رقم الهاتف', age: 'العمر (اختياري)', address: 'السكن (اختياري)', note: 'ملاحظات (اختياري)', save: 'حفظ الحجز', saving: 'جارٍ الحفظ…', nameReq: 'الاسم مطلوب', phoneBad: 'رقم الهاتف غير صحيح', docReq: 'اختر الطبيب', noDocs: 'لم يتصل هذا المركز بالنظام بعد، لذا لا تتوفر قائمة الأطباء. يمكنك حجز «جلسة علاجية» الآن، أو حاول لاحقاً.',
    call: 'اتصال', whatsapp: 'واتساب', age_l: 'العمر', address_l: 'السكن', time_l: 'الوقت', by: 'أضافه', number: 'التسلسل', date_l: 'التاريخ', moveUp: 'تقديم بمكان', moveDown: 'تأخير بمكان', pendingNote: 'الحجز محفوظ وسيصل للمركز تلقائياً عند اتصاله.', missing: 'معلومات ناقصة', mDoctor: 'الطبيب', mAge: 'العمر', mAddress: 'السكن', mPhone: 'الهاتف',
    sLang: 'اللغة', sHome: 'مركزي الأساسي', sHomeAuto: 'آخر مركز استخدمته', sView: 'عرض الأسماء', sList: 'قائمة', sTiles: 'مربعات', sDnd: 'تغيير التسلسل بالسحب والإفلات', sOn: 'مفعّل', sOff: 'متوقف', sDndHint: 'اسحب المقبض ⋮⋮ لتغيير ترتيب المراجعين. عند التعطيل لا يمكنك تغيير التسلسل.', logout: 'تسجيل الخروج', logoutAsk: 'تسجيل الخروج؟', youAre: 'مسجّل باسم',
    moveFail: 'تعذر تغيير الترتيب', moved: 'تم تغيير الترتيب', nextMonth: 'الشهر التالي', prevMonth: 'الشهر السابق', pickDay: 'اختر اليوم' },
  en: { app: 'Call centre', email: 'Email', password: 'Password', login: 'Sign in', newPassTitle: 'New password', newPassHint: 'This is your first sign-in with a temporary password. Choose your own (at least 8 characters).', tempPass: 'Temporary password', newPass: 'New password', newPass2: 'Confirm password', saveContinue: 'Save & continue', passMismatch: 'Passwords do not match',
    newBooking: 'New booking', settings: 'Settings', connCheck: 'Centre connection check', connRun: 'Check now', connLoading: 'Checking…', connUp: 'Clinic connected', connDown: 'Clinic offline', connQueued: (n, max) => `Queued ${n} of ${max}`, connDevice: 'Device', connLastSeen: 'Last seen', connNoDevices: 'No connected devices', today: 'Today', tomorrow: 'Tomorrow', month: 'Month', all: 'All', therapy: 'Therapy', noDoctor: 'No doctor', n: (n) => `${n} booking${n === 1 ? '' : 's'}`, close: 'Close',
    emptyDay: 'No bookings on this day', emptyAdd: 'Add a booking', st_booked: 'Booked', st_arrived: 'Arrived', st_finished: 'Done', st_pending: 'Waiting for clinic', centreOffChip: 'Clinic is offline — booking works', centreOff: 'The clinic is offline right now', sessionEnded: 'Session expired', noConn: 'Connection failed',
    newBy: (n, by) => `New booking: ${n}${by ? ' — ' + by : ''}`, queuedToast: (n) => n ? `Clinic is offline — patient number ${n}, confirmed automatically when the clinic connects` : 'Clinic is offline — saved, it will arrive automatically when it connects', doneToast: (s) => `Booked — number ${s}`, therapyToast: 'Therapy request sent',
    bookTitle: 'New booking', kindDoctor: 'Doctor visit', kindTherapy: 'Therapy session', doctor: 'Doctor', day: 'Day', time: 'Time', timeNone: 'In turn', pickDoctor: 'Choose a doctor first', noSlots: 'No times left on this day', preferredDay: 'Preferred day',
    name: 'Name', phone: 'Phone', age: 'Age (optional)', address: 'Address (optional)', note: 'Notes (optional)', save: 'Save booking', saving: 'Saving…', nameReq: 'Name is required', phoneBad: 'Invalid phone number', docReq: 'Choose a doctor', noDocs: 'This clinic has not connected yet, so the doctor list is not available. You can still book a therapy session, or try later.',
    call: 'Call', whatsapp: 'WhatsApp', age_l: 'Age', address_l: 'Address', time_l: 'Time', by: 'Added by', number: 'Queue no.', date_l: 'Date', moveUp: 'Move up one', moveDown: 'Move down one', pendingNote: 'Saved. It will reach the clinic automatically when it connects.', missing: 'Missing info', mDoctor: 'doctor', mAge: 'age', mAddress: 'address', mPhone: 'phone',
    sLang: 'Language', sHome: 'My main clinic', sHomeAuto: 'Last one I used', sView: 'Show names as', sList: 'List', sTiles: 'Tiles', sDnd: 'Re-order by drag & drop', sOn: 'On', sOff: 'Off', sDndHint: 'Drag the ⋮⋮ handle to change the order of patients. When off, you cannot change the order.', logout: 'Sign out', logoutAsk: 'Sign out?', youAre: 'Signed in as',
    moveFail: 'Could not change the order', moved: 'Order updated', nextMonth: 'Next month', prevMonth: 'Previous month', pickDay: 'Pick a day' }
};
const lang = () => (S.prefs ? S.prefs.lang : store.get('cc.lang')) === 'en' ? 'en' : 'ar';
const T = (k, ...a) => { const v = L[lang()][k] ?? L.ar[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
const loc = () => (lang() === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-GB');
const t12 = (hm) => { const [H, M] = hm.split(':').map(Number); return `${H % 12 || 12}:${pad(M)} ${lang() === 'ar' ? (H < 12 ? 'ص' : 'م') : (H < 12 ? 'AM' : 'PM')}`; };
const fmtDay = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => parse(s).toLocaleDateString(loc(), o);
const digits = (s) => String(s).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 1776);

// ---------- state ----------
const PD = { lang: 'ar', home: '', view: 'list', dnd: true };
const S = { me: null, prefs: null, centers: [], cid: null, day: iso(new Date()), ym: iso(new Date()).slice(0, 7), data: {}, docs: {}, cached: {}, offA: {}, nb: {}, fresh: new Set(), worker: null, filter: 'all', drag: false, deferred: null, timer: null, sheetRefresh: null };
const D = (id = S.cid) => (S.data[id] = S.data[id] || { rows: null });
const prefKey = () => 'cc.prefs.' + (S.me ? S.me.email : '');
const loadPrefs = () => { try { return { ...PD, ...JSON.parse(store.get(prefKey())) }; } catch { return { ...PD, lang: store.get('cc.lang') === 'en' ? 'en' : 'ar' }; } };
function setPref(k, v) { S.prefs[k] = v; store.set(prefKey(), JSON.stringify(S.prefs)); if (k === 'lang') { store.set('cc.lang', v); applyLang(); } render(); if (SH.open && SH.repaint) SH.repaint(); }
function applyLang() {
  const en = lang() === 'en'; document.documentElement.lang = en ? 'en' : 'ar'; document.documentElement.dir = en ? 'ltr' : 'rtl'; document.title = 'CareDesk · ' + T('app');
  document.querySelectorAll('[data-i]').forEach((e) => { e.textContent = T(e.dataset.i); }); document.querySelectorAll('[data-ia]').forEach((e) => { e.setAttribute('aria-label', T(e.dataset.ia)); e.replaceChildren(svg('gear')); });
  const g = $('#gateLang'); g.replaceChildren(...[['ar', 'العربية'], ['en', 'English']].map(([c, n]) => h('button', { type: 'button', class: lang() === c ? 'on' : '', onclick: () => { store.set('cc.lang', c); if (S.prefs) S.prefs.lang = c; applyLang(); } }, n)));
}
const toast = (m, bad) => { const e = h('div', { class: 'toast' + (bad ? ' bad' : '') }, m); $('#toasts').append(e); setTimeout(() => e.remove(), 4200); };
const mRange = (ym) => { const [y, m] = ym.split('-').map(Number); return [`${ym}-01`, `${y + (m === 12 ? 1 : 0)}-${pad(m === 12 ? 1 : m + 1)}-${pad(new Date(y, m + 1, 0).getDate())}`]; };
const pollRange = () => { const from = addDays(iso(new Date()), -6), to = addDays(iso(new Date()), 7); return { from, to }; };

// ---------- api ----------
async function api(path, o = {}) {
  let r; try { r = await fetch(CFG.apiBase + path, { method: o.method || 'GET', headers: { 'Content-Type': 'application/json', ...(S.me ? { Authorization: 'Bearer ' + S.me.token } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined, cache: 'no-store' }); } catch { throw new Error(T('noConn')); }
  let j = null; try { j = await r.json(); } catch { /* not json */ }
  if (r.status === 401 && S.me && !path.startsWith('/auth/')) { logout(); throw new Error(T('sessionEnded')); }
  if (!r.ok || !j || j.ok === false) { const e = new Error(j && j.error === 'offline' ? T('centreOff') : (j && j.error) || T('noConn')); e.needsFirstConnect = !!(j && j.needsFirstConnect); throw e; }
  return j;
}

// ---------- session ----------
function saveSession(j) { S.me = { token: j.token, name: j.name, email: j.email, must: !!j.must }; store.set('cc.session', JSON.stringify(S.me)); }
function loadSession() { try { const s = JSON.parse(store.get('cc.session')); const p = JSON.parse(atob(s.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))); return p.exp > Date.now() ? s : null; } catch { return null; } }
function logout() { if (S.worker) S.worker.postMessage({ cmd: 'stop' }); clearInterval(S.timer); closeSheet(true); S.me = null; S.prefs = null; S.data = {}; store.set('cc.session', null); $('#app').hidden = true; applyLang(); showGate('login'); }
function showGate(w) { $('#login').hidden = false; $('#loginForm').hidden = w !== 'login'; $('#changeForm').hidden = w !== 'change'; $('#lErr').textContent = $('#cErr').textContent = ''; (w === 'login' ? $('#lEmail') : $('#cNew')).focus(); }
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const email = $('#lEmail').value.trim().toLowerCase(), err = $('#lErr'), btn = $('#lGo'); err.textContent = '';
  btn.disabled = true; try { const j = await api('/auth/login', { method: 'POST', body: { email, password: $('#lPass').value } }); saveSession(j); $('#lPass').value = ''; j.must ? showGate('change') : enter(); } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
});
$('#changeForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const err = $('#cErr'), a = $('#cNew').value, b = $('#cNew2').value; err.textContent = ''; if (a !== b) { err.textContent = T('passMismatch'); return; }
  $('#cGo').disabled = true; try { const j = await api('/auth/password', { method: 'POST', body: { oldPassword: $('#cOld').value, newPassword: a } }); saveSession(j); enter(); } catch (x) { err.textContent = x.message; } finally { $('#cGo').disabled = false; }
});

// ---------- bottom sheets ----------
const SH = { open: false, onClose: null, repaint: null };
function openSheet({ title, body, footer, onClose, repaint }) {
  const wasOpen = SH.open; if (wasOpen && SH.onClose) SH.onClose();
  $('#sheet').replaceChildren(...[h('div', { class: 'sheet-h' }, h('h3', {}, title), h('button', { class: 'icon-btn', 'aria-label': T('close'), onclick: () => closeSheet() }, svg('x'))), h('div', { class: 'sheet-b' }, body), footer ? h('div', { class: 'sheet-f' }, footer) : null].filter(Boolean));
  $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden'; if (!wasOpen) { try { history.pushState({ sheet: 1 }, ''); } catch { /* ignore */ } }
  SH.open = true; SH.onClose = onClose || null; SH.repaint = repaint || null; S.sheetRefresh = null;
}
function closeSheet(silent) {
  if (!SH.open) return; SH.open = false; $('#sheetWrap').hidden = true; document.body.style.overflow = ''; S.sheetRefresh = null; const cb = SH.onClose; SH.onClose = SH.repaint = null;
  if (!silent && history.state && history.state.sheet) { try { history.back(); } catch { /* ignore */ } } if (cb) cb();
}
window.addEventListener('popstate', () => { if (SH.open) closeSheet(true); });
$('#scrim').addEventListener('click', () => closeSheet()); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
const opt = (label, on, fn, p = {}) => h('button', { type: 'button', class: 'opt' + (on ? ' on' : ''), onclick: fn, ...p }, label);

// ---------- data helpers ----------
const doctors = () => S.docs[S.cid] || [];
const rowsOf = (id = S.cid) => D(id).rows || [];
const sortRows = (a, b) => (a.seq == null) - (b.seq == null) || (a.seq || 0) - (b.seq || 0) || String(a.id).localeCompare(String(b.id));
const gkey = (r) => (r.doctor_id > 0 ? String(r.doctor_id) : (r.kind === 'therapy' ? 'therapy' : 'none'));
const movable = (r) => S.prefs.dnd && Number.isInteger(r.id) && r.status === 'booked';
const addLocal = (row) => { const d = D(); if (d.rows && !d.rows.some((x) => x.id === row.id)) d.rows.push(row); };
const slots = (doc, day) => { // the times a doctor actually works: start..end every est_min (clamped 5-120, default 15), minus the past when booking for today
  if (!doc.start || !doc.end) return null; const step = Math.min(120, Math.max(5, doc.est_min || 15)), [a, b] = [doc.start, doc.end].map((x) => { const [H, M] = x.split(':').map(Number); return H * 60 + M; }), out = [], now = new Date(), cut = day === iso(now) ? now.getHours() * 60 + now.getMinutes() : -1;
  for (let m = a; m < b; m += step) if (m > cut) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`); return out;
};
const workDays = (doc) => { const out = [], base = new Date(); for (let i = 0; i < 45 && out.length < 30; i++) { const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12); if (!(doc.days_off || []).includes(d.getDay())) out.push(iso(d)); } return out; };
const anyDays = (n = 21) => Array.from({ length: n }, (_, i) => addDays(iso(new Date()), i));
const waNumber = (p) => { let d = digits(p).replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('07')) d = '964' + d.slice(1); else if (d.startsWith('7') && d.length === 10) d = '964' + d; return d; };

// ---------- app ----------
async function loadDocs() { // S.cached[id]: 'cached' = the clinic PC is off (hub copy), 'first' = the clinic never connected yet
  await Promise.all(S.centers.map((c) => api(`/api/${c.id}/doctors`).then((j) => { S.docs[c.id] = j.data; S.cached[c.id] = j.cached ? 'cached' : ''; }).catch((x) => { S.docs[c.id] = S.docs[c.id] || []; S.cached[c.id] = x.needsFirstConnect || !S.docs[c.id].length ? 'first' : 'cached'; })));
}
async function enter() {
  S.prefs = loadPrefs(); applyLang(); $('#login').hidden = true; $('#app').hidden = false; S.day = iso(new Date()); S.ym = S.day.slice(0, 7); S.filter = 'all';
  try {
    S.centers = (await api('/api/centers')).data; const last = store.get('cc.center'); const pick = [S.prefs.home, last].find((x) => x && S.centers.some((c) => c.id === x));
    S.cid = pick || (S.centers[0] || {}).id; await loadDocs();
  } catch (x) { toast(x.message, true); }
  if (!S.worker) { S.worker = new Worker('worker.js'); S.worker.onmessage = onWorker; }
  S.worker.postMessage({ cmd: 'config', base: CFG.apiBase, token: S.me.token, pollMs: CFG.pollMs }); watch(); render();
  clearInterval(S.timer); S.timer = setInterval(() => loadDocs().then(() => { if (!SH.open) render(); }), 120000); // doctors/hours change rarely; the hub keeps the last copy, so this works with the clinic PC off
}
function watch() { const { from, to } = pollRange(); S.worker.postMessage({ cmd: 'watch', centers: S.centers.map((c) => c.id), from, to }); }
function setLive(ok, at) { const l = $('#live'); l.classList.toggle('off', !ok); l.title = ok && at ? new Date(at).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'; }
function onWorker(e) {
  const m = e.data; if (m.type === 'auth') return logout(); if (m.type === 'err') return setLive(false); if (m.at) setLive(true, m.at);
  if (m.center && m.off !== undefined) { const was = !!S.offA[m.center]; S.offA[m.center] = !!m.off; if (was !== !!m.off && m.type === 'ok' && m.center === S.cid) render(); } // المركز مطفأ: الأرشيف يعرض
  if (m.type === 'rows') { if (S.drag) { S.deferred = m; return; } applyRows(m); }
}
function applyRows(m) {
  const d = D(m.center); d.rows = m.rows;
  const fresh = (m.newRows || []).filter((x) => x.by !== (S.me && S.me.name)); for (const x of fresh) { S.fresh.add(x.id); setTimeout(() => S.fresh.delete(x.id), 9000); }
  if (fresh.length) { toast(T('newBy', fresh[0].name, fresh[0].by) + (fresh.length > 1 ? ` (+${fresh.length - 1})` : '')); if (m.center !== S.cid) { S.nb[m.center] = (S.nb[m.center] || 0) + fresh.length; renderBar(); } }
  if (m.center === S.cid) render(); if (S.sheetRefresh) S.sheetRefresh();
}

// ---------- render ----------
function render() { if (!S.cid) return; renderBar(); renderDocs(); renderList(); }
function renderBar() {
  $('#centers').replaceChildren(...S.centers.map((c) => h('button', { role: 'tab', 'aria-selected': c.id === S.cid, class: c.id === S.cid ? 'on' : '', onclick: () => { S.cid = c.id; S.nb[c.id] = 0; S.filter = 'all'; store.set('cc.center', c.id); render(); } }, c.name, S.nb[c.id] ? h('span', { class: 'nb' }, S.nb[c.id]) : null)));
  const cnt = {}; for (const r of rowsOf()) cnt[r.date] = (cnt[r.date] || 0) + 1; const today = iso(new Date()); let days = anyDays(30); if (!days.includes(S.day)) days = [S.day, ...days];
  const strip = $('#strip'); strip.replaceChildren(h('button', { class: 'dchip calbtn', 'aria-label': T('month'), onclick: openCalendar }, svg('cal'), h('small', {}, T('month'))),
    ...days.map((d) => h('button', { class: 'dchip' + (d === S.day ? ' on' : '') + (d === today ? ' today' : ''), 'data-d': d, role: 'option', 'aria-selected': d === S.day, onclick: () => pickDay(d) }, h('small', {}, d === today ? T('today') : d === addDays(today, 1) ? T('tomorrow') : fmtDay(d, { weekday: 'short' })), h('b', {}, parse(d).getDate()), cnt[d] ? h('span', { class: 'c' }, cnt[d]) : null)));
  const on = strip.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}
function pickDay(d) { S.day = d; if (d.slice(0, 7) !== S.ym) { S.ym = d.slice(0, 7); watch(); } render(); }
function groupsOf(rows) {
  const out = []; const docs = doctors(); const known = new Set(docs.map((d) => String(d.id)));
  for (const d of docs) out.push({ key: String(d.id), name: d.name, doc: d, rows: [] }); out.push({ key: 'therapy', name: T('therapy'), rows: [] }, { key: 'none', name: T('noDoctor'), rows: [] });
  for (const r of rows) { let k = gkey(r); if (/^\d+$/.test(k) && !known.has(k)) k = 'none'; out.find((g) => g.key === k).rows.push(r); }
  for (const g of out) g.rows.sort(sortRows); return out;
}
function renderDocs() {
  const rows = rowsOf().filter((r) => r.date === S.day), gs = groupsOf(rows).filter((g) => g.rows.length || g.doc), box = $('#docs');
  if (S.filter !== 'all' && !gs.some((g) => g.key === S.filter)) S.filter = 'all';
  box.replaceChildren(h('button', { class: 'chip-btn' + (S.filter === 'all' ? ' on' : ''), onclick: () => { S.filter = 'all'; render(); } }, T('all'), h('em', {}, rows.length)), ...gs.map((g) => h('button', { class: 'chip-btn' + (S.filter === g.key ? ' on' : ''), onclick: () => { S.filter = g.key; render(); } }, g.name, h('em', {}, g.rows.length))));
}
const ST = { booked: 'bad', arrived: 'warn', finished: 'ok', pending: 'warn' };
function item(r, view) {
  const st = ST[r.status] ? r.status : 'booked', badge = h('span', { class: `badge ${ST[st]}` }, T('st_' + st));
  const meta = h('div', { class: 'meta' }, r.time ? h('span', {}, t12(r.time)) : null, r.kind === 'therapy' ? h('span', { class: 'badge t' }, T('therapy')) : null, (r.missing || []).length ? h('span', { class: 'badge warn', title: T('missing') }, svg('warn'), r.missing.map((x) => T('m' + x[0].toUpperCase() + x.slice(1))).join('، ')) : null, view === 'list' && r.phone ? h('span', { dir: 'ltr' }, r.phone) : null);
  const call = r.phone ? h('a', { class: 'call', href: 'tel:' + r.phone, 'aria-label': T('call'), onclick: (e) => e.stopPropagation() }, svg('phone')) : null;
  const grip = movable(r) ? h('button', { class: 'grip', 'aria-label': T('sDnd'), onpointerdown: (e) => startDrag(e, el, r), onclick: (e) => e.stopPropagation() }, svg('grip')) : null;
  const seq = h('span', { class: 'seq' }, r.seq == null ? '…' : r.seq);
  const el = view === 'tiles'
    ? h('div', { class: `item st-${st}` + (S.fresh.has(r.id) ? ' new' : ''), 'data-id': r.id }, h('div', { class: 'top' }, seq, badge, grip), h('div', { class: 'main' }, h('div', { class: 'nm' }, r.patient_name), meta), h('div', { class: 'side' }, r.phone ? h('span', { class: 'dim', dir: 'ltr' }, r.phone) : h('span'), call))
    : h('div', { class: `item st-${st}` + (S.fresh.has(r.id) ? ' new' : ''), 'data-id': r.id }, grip, seq, h('div', { class: 'main' }, h('div', { class: 'nm' }, r.patient_name), meta), h('div', { class: 'side' }, badge, call));
  el.addEventListener('click', () => openDetail(r.id)); return el;
}
function renderList() {
  const rows = rowsOf().filter((r) => r.date === S.day), box = $('#list'); const view = S.prefs.view === 'tiles' ? 'tiles' : 'list';
  const gs = groupsOf(rows).filter((g) => (S.filter === 'all' ? g.rows.length : g.key === S.filter));
  const off = S.cached[S.cid] === 'cached' || S.offA[S.cid] ? h('p', { class: 'note' }, T('centreOffChip')) : null;
  if (!gs.length || !gs.some((g) => g.rows.length)) { box.replaceChildren(...[off, h('div', { class: 'empty' }, svg('bed'), h('p', {}, T('emptyDay')), h('button', { class: 'btn pri', onclick: () => openBook() }, T('emptyAdd')))].filter(Boolean)); return; }
  box.replaceChildren(...[off, ...gs.map((g) => h('section', { class: 'grp' }, h('div', { class: 'grp-h' }, h('b', {}, g.name), g.doc && g.doc.start ? h('small', {}, `${t12(g.doc.start)} – ${t12(g.doc.end)}`) : null, h('span', { class: 'n' }, T('n', g.rows.length))),
    h('div', { class: 'grp-list ' + view, 'data-g': g.key }, g.rows.map((r) => item(r, view)))))].filter(Boolean));
}

// ---------- drag & drop (touch + mouse; only the grip starts it, so the page still scrolls normally) ----------
function startDrag(e, el, r) {
  // The dragged card is never detached from the page (that would drop the touch/pointer capture); a dashed placeholder moves instead.
  e.preventDefault(); e.stopPropagation(); const grip = e.currentTarget, listEl = el.parentElement, rtl = document.documentElement.dir === 'rtl';
  try { grip.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  const rect = el.getBoundingClientRect(), ghost = el.cloneNode(true), ph = h('div', { class: 'item ph', style: `height:${rect.height}px` }); ghost.classList.add('ghost'); Object.assign(ghost.style, { width: rect.width + 'px', height: rect.height + 'px', left: rect.left + 'px', top: rect.top + 'px' }); document.body.append(ghost);
  const dx = e.clientX - rect.left, dy = e.clientY - rect.top, startNext = el.nextElementSibling; let px = e.clientX, py = e.clientY, raf = 0, done = false; listEl.insertBefore(ph, el); el.classList.add('drag-src'); S.drag = true;
  const after = () => { let n = ph.nextElementSibling; while (n === el) n = n.nextElementSibling; return n; };
  const reposition = () => {
    let before = null; for (const s of listEl.children) { if (s === el || s === ph) continue; const b = s.getBoundingClientRect(), cy = b.top + b.height / 2, cx = b.left + b.width / 2, sameRow = Math.abs(py - cy) < b.height / 2; if (sameRow ? (rtl ? px > cx : px < cx) : py < cy) { before = s; break; } }
    if (after() !== before) listEl.insertBefore(ph, before);
  };
  const loop = () => { if (done) return; const edge = 90; if (py < edge) window.scrollBy(0, -Math.ceil((edge - py) / 6)); else if (py > innerHeight - edge - 70) window.scrollBy(0, Math.ceil((py - (innerHeight - edge - 70)) / 6)); reposition(); raf = requestAnimationFrame(loop); };
  const move = (ev) => { px = ev.clientX; py = ev.clientY; ghost.style.left = px - dx + 'px'; ghost.style.top = py - dy + 'px'; reposition(); };
  const end = async (ev) => {
    if (done) return; done = true; cancelAnimationFrame(raf); for (const t of ['pointermove', 'pointerup', 'pointercancel']) window.removeEventListener(t, t === 'pointermove' ? move : end); ghost.remove();
    const next = after(), nid = next ? Number(next.dataset.id) : null, beforeId = next && String(nid) === next.dataset.id ? nid : null, cancelled = ev.type === 'pointercancel'; ph.remove(); el.classList.remove('drag-src');
    S.drag = false; if (cancelled || next === startNext) { flushDeferred(); render(); return; }
    await doMove(r, beforeId); flushDeferred();
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end); raf = requestAnimationFrame(loop);
}
function flushDeferred() { if (S.deferred) { const m = S.deferred; S.deferred = null; applyRows(m); } }
async function doMove(r, beforeId) { // "put r right before beforeId (null = last)": the server re-hands out the same queue numbers, so simultaneous moves/bookings by others are never lost
  try { const j = await api(`/api/${S.cid}/appointments/${r.id}`, { method: 'PATCH', body: { beforeId } }); const bySeq = new Map((j.order || []).map((x) => [x.id, x.seq])); for (const x of rowsOf()) if (bySeq.has(x.id)) x.seq = bySeq.get(x.id); S.worker.postMessage({ cmd: 'refresh' }); }
  catch (x) { toast(`${T('moveFail')}: ${x.message}`, true); }
  render(); if (S.sheetRefresh) S.sheetRefresh();
}

// ---------- booking ----------
function openBook(pre = {}) {
  const docs = doctors(), clientId = 'cc' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36), st = { kind: pre.kind || 'doctor', doc: null, day: null, time: '' };
  const pf = Number(S.filter); st.doc = docs.find((x) => x.id === pf) || (docs.length === 1 ? docs[0] : null); const ph = /^\d+$/.test(S.filter) ? null : null; void ph;
  const kindBox = h('div', { class: 'opts big' }), docBox = h('div'), dayBox = h('div'), timeBox = h('div');
  const inp = (p) => h('input', { autocomplete: 'off', ...p }), name = inp({ maxlength: 120, 'aria-label': T('name') }), phone = inp({ type: 'tel', dir: 'ltr', inputmode: 'tel', maxlength: 20, placeholder: '07xxxxxxxxx' }), age = inp({ type: 'number', min: 0, max: 120, inputmode: 'numeric' }), addr = inp({ maxlength: 200 }), note = inp({ maxlength: 300 });
  const err = h('p', { class: 'err', role: 'alert' }), go = h('button', { class: 'btn pri', type: 'button' }, T('save'));
  const dayList = () => (st.kind === 'therapy' ? anyDays(21) : st.doc ? workDays(st.doc) : []);
  const paint = () => {
    kindBox.replaceChildren(opt(T('kindDoctor'), st.kind === 'doctor', () => { st.kind = 'doctor'; st.day = null; paint(); }, { 'data-k': 'doctor' }), opt(T('kindTherapy'), st.kind === 'therapy', () => { st.kind = 'therapy'; st.day = null; paint(); }, { 'data-k': 'therapy' }));
    docBox.replaceChildren(...(st.kind === 'doctor' ? [h('span', { class: 'field-l' }, T('doctor')), docs.length ? h('div', { class: 'opts' }, docs.map((d) => opt(d.name, st.doc && st.doc.id === d.id, () => { st.doc = d; st.day = null; st.time = ''; paint(); }, { 'data-doc': d.id }))) : h('p', { class: 'note' }, T('noDocs'))] : []));
    const days = dayList(); if (!st.day || !days.includes(st.day)) st.day = days.includes(S.day) ? S.day : days[0] || null;
    dayBox.replaceChildren(...(st.kind === 'doctor' && !st.doc ? [h('p', { class: 'dim' }, T('pickDoctor'))] : [h('span', { class: 'field-l' }, st.kind === 'therapy' ? T('preferredDay') : T('day')), h('div', { class: 'opts days' }, days.map((d) => h('button', { type: 'button', class: 'opt' + (d === st.day ? ' on' : ''), 'data-day': d, onclick: () => { st.day = d; st.time = ''; paint(); } }, h('small', {}, d === iso(new Date()) ? T('today') : fmtDay(d, { weekday: 'short' })), h('b', {}, parse(d).getDate()), h('small', {}, fmtDay(d, { month: 'short' })))))]));
    if (st.kind === 'doctor' && st.doc && st.day) {
      const sl = slots(st.doc, st.day), taken = {}; for (const r of rowsOf()) if (r.doctor_id === st.doc.id && r.date === st.day && r.time) taken[r.time] = (taken[r.time] || 0) + 1;
      if (sl === null || (st.time && !sl.includes(st.time))) st.time = ''; // '' = by turn (default): works for every doctor, with or without working hours
      const turn = opt(T('timeNone'), !st.time, () => { st.time = ''; paint(); }, { 'data-t': '' });
      timeBox.replaceChildren(h('span', { class: 'field-l' }, T('time')), h('div', { class: 'opts times' }, turn, ...(sl || []).map((x) => h('button', { type: 'button', class: 'opt' + (x === st.time ? ' on' : ''), 'data-t': x, onclick: () => { st.time = x; paint(); } }, t12(x), taken[x] ? h('em', { class: 'tk', title: String(taken[x]) }, taken[x]) : null))));
    } else timeBox.replaceChildren();
  };
  const lbl = (txt, el, req) => h('label', { class: req ? 'req' : '' }, h('span', {}, txt), el);
  paint();
  go.addEventListener('click', async () => {
    err.textContent = ''; const ph = digits(phone.value).replace(/[\s()-]/g, ''), nm = name.value.trim();
    if (!nm) return void (err.textContent = T('nameReq')); if (!/^\+?\d{7,15}$/.test(ph)) return void (err.textContent = T('phoneBad'));
    const body = { patientName: nm, phone: ph, age: age.value === '' ? null : Number(age.value), address: addr.value.trim() || null, note: note.value.trim() || undefined, date: st.day || S.day, clientId };
    if (st.kind === 'doctor') { if (!st.doc) return void (err.textContent = T('docReq')); body.doctorId = st.doc.id; if (st.time) body.time = st.time; } else body.type = 'therapy';
    go.disabled = true; go.textContent = T('saving');
    try {
      const j = await api(`/api/${S.cid}/appointments`, { method: 'POST', body }); closeSheet();
      const base = { doctor_id: body.doctorId || 0, patient_name: nm, phone: ph, age: body.age, address: body.address, date: body.date, added_by: S.me.name, kind: st.kind === 'therapy' ? 'therapy' : 'doctor', time: body.time || '' };
      if (j.queued) { const qn = st.kind === 'doctor' && j.data ? j.data.seq : null; toast(T('queuedToast', qn)); addLocal({ ...base, id: clientId, seq: qn || null, status: 'pending', missing: [], pending: true }); }
      else { toast(st.kind === 'doctor' ? T('doneToast', j.data.seq) : T('therapyToast')); addLocal({ ...base, id: j.data.id, seq: j.data.seq, status: 'booked', missing: j.data.missing || [] }); }
      S.filter = 'all'; pickDay(body.date); S.worker.postMessage({ cmd: 'refresh' });
    } catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = T('save'); } // same clientId on retry: if the first try did land, the clinic returns the same booking instead of a second one
  });
  openSheet({ title: T('bookTitle'), body: [kindBox, docBox, dayBox, timeBox, lbl(T('name'), name, 1), lbl(T('phone'), phone, 1), h('div', { class: 'g2' }, lbl(T('age'), age), lbl(T('address'), addr)), lbl(T('note'), note), err], footer: [go], repaint: () => {} });
  setTimeout(() => { if (st.kind === 'therapy' || st.doc) name.focus({ preventScroll: true }); }, 60);
}

// ---------- detail ----------
function openDetail(id) {
  const find = () => rowsOf().find((x) => x.id === id), r0 = find(); if (!r0) return;
  const paint = () => {
    const r = find(); if (!r) return closeSheet(); const doc = doctors().find((d) => d.id === r.doctor_id); const peers = rowsOf().filter((x) => x.date === r.date && gkey(x) === gkey(r) && Number.isInteger(x.id)).sort(sortRows), i = peers.findIndex((x) => x.id === r.id);
    const kv = (k, v) => (v == null || v === '' ? null : h('div', { class: 'kv' }, h('small', {}, k), h('b', {}, v)));
    const canMove = movable(r) && peers.length > 1; const st = ST[r.status] ? r.status : 'booked';
    openSheet({ title: r.patient_name, repaint: paint, body: [
      h('div', {}, h('span', { class: `badge ${ST[st]}` }, T('st_' + st)), r.status === 'pending' ? h('p', { class: 'note' }, T('pendingNote')) : null),
      r.phone ? h('div', { class: 'act' }, h('a', { class: 'btn pri', href: 'tel:' + r.phone }, svg('phone'), T('call')), h('a', { class: 'btn wa', href: 'https://wa.me/' + waNumber(r.phone), target: '_blank', rel: 'noopener' }, T('whatsapp'))) : null,
      h('div', {}, kv(T('number'), r.seq), kv(T('doctor'), doc ? doc.name : (r.kind === 'therapy' ? T('therapy') : '')), kv(T('date_l'), fmtDay(r.date)), kv(T('time_l'), r.time ? t12(r.time) : ''), kv(T('phone'), r.phone), kv(T('age_l'), r.age), kv(T('address_l'), r.address), kv(T('by'), r.added_by), (r.missing || []).length ? kv(T('missing'), r.missing.map((x) => T('m' + x[0].toUpperCase() + x.slice(1))).join('، ')) : null),
      canMove ? h('div', { class: 'act' }, h('button', { class: 'btn', type: 'button', disabled: i <= 0, onclick: async () => { await doMove(r, peers[i - 1].id); paint(); } }, svg('up'), T('moveUp')), h('button', { class: 'btn', type: 'button', disabled: i >= peers.length - 1, onclick: async () => { const nx = peers[i + 2]; await doMove(r, nx ? nx.id : null); paint(); } }, svg('down'), T('moveDown'))) : null] });
    S.sheetRefresh = () => { if (find()) paint(); else closeSheet(); };
  };
  paint();
}

// ---------- month calendar ----------
const flip = (el, on) => { if (on) el.style.transform = 'scaleX(-1)'; return el; };
function openCalendar() {
  let cm = S.day.slice(0, 7);
  const paint = () => {
    const [y, m] = cm.split('-').map(Number), first = new Date(y, m - 1, 1, 12), lead = first.getDay() - (lang() === 'ar' ? 6 : 0), nd = new Date(y, m, 0).getDate(), cnt = {}; for (const r of rowsOf()) cnt[r.date] = (cnt[r.date] || 0) + 1; const today = iso(new Date());
    const wk = Array.from({ length: 7 }, (_, i) => parse(addDays('2026-11-01', i)).toLocaleDateString(loc(), { weekday: 'narrow' })); // 2026-11-01 is a Sunday
    const cells = []; for (let i = 0; i < ((first.getDay() + 7) % 7); i++) cells.push(h('button', { class: 'e', tabindex: -1, 'aria-hidden': true })); void lead;
    for (let d = 1; d <= nd; d++) { const s = `${cm}-${pad(d)}`; cells.push(h('button', { type: 'button', class: (s === S.day ? 'on ' : '') + (s === today ? 'today ' : '') + (cnt[s] ? 'has' : ''), 'data-d': s, onclick: () => { closeSheet(); pickDay(s); } }, d, cnt[s] ? h('i') : null)); }
    const nav = (n) => { const d = new Date(y, m - 1 + n, 1, 12); cm = iso(d).slice(0, 7); S.ym = cm; watch(); paint(); };
    openSheet({ title: T('pickDay'), repaint: paint, body: [h('div', { class: 'cal-h' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': T('prevMonth'), onclick: () => nav(-1) }, flip(svg('chev'), lang() === 'en')), h('b', {}, parse(cm + '-01').toLocaleDateString(loc(), { month: 'long', year: 'numeric' })), h('button', { class: 'icon-btn', type: 'button', 'aria-label': T('nextMonth'), onclick: () => nav(1) }, flip(svg('chev'), lang() === 'ar'))), h('div', { class: 'cal' }, wk.map((x) => h('div', { class: 'w' }, x)), cells)] });
    S.sheetRefresh = paint;
  };
  paint();
}

// ---------- my settings (per agent, saved on this device) ----------
async function connectionCheck() {
  const box = h('div', { class: 'connection-check' }), status = h('div', { class: 'dim' }), snapshots = {};
  const draw = (id, result) => {
    const card = h('section', { class: 'connection-card' });
    const count = result && result.data ? result.data.queued : null, max = result && result.data ? result.data.queueLimit : 50;
    card.append(h('div', { class: 'connection-head' }, h('b', {}, S.centers.find((c) => c.id === id)?.name || id), h('span', { class: 'badge ' + (result && result.data && result.data.online ? 'ok' : 'warn') }, result && result.data && result.data.online ? T('connUp') : T('connDown'))));
    if (result && result.data) {
      card.append(h('p', { class: 'connection-queue' }, T('connQueued', count, max)));
      const list = result.data.devices || [];
      card.append(list.length ? h('div', { class: 'connection-devices' }, list.map((d) => h('div', { class: 'connection-device' }, h('span', { class: 'device-dot ' + (d.live ? 'on' : '') }), h('b', {}, d.name || 'Device'), h('span', { class: 'dim' }, d.live ? T('connUp') : T('connLastSeen') + ': ' + (d.lastSeen ? new Date(d.lastSeen).toLocaleTimeString(loc()) : '—'))))) : h('p', { class: 'dim' }, T('connNoDevices')));
    } else card.append(h('p', { class: 'dim' }, result && result.error || T('noConn')));
    box.append(card);
  };
  const run = async () => { status.textContent = T('connLoading'); box.replaceChildren(); const results = await Promise.all(S.centers.map(async (c) => { try { return [c.id, await api(`/api/${c.id}/status`)]; } catch (e) { return [c.id, { error: e.message }]; } })); results.forEach(([id, r]) => { snapshots[id] = r; draw(id, r); }); status.textContent = ''; };
  const renderSnapshot = () => { box.replaceChildren(); for (const [id, r] of Object.entries(snapshots)) draw(id, r); };
  const button = h('button', { class: 'btn', type: 'button', onclick: run }, svg('refresh'), T('connRun'));
  await run(); return h('div', { class: 'connection-panel' }, h('div', { class: 'connection-title' }, h('b', {}, T('connCheck')), button), status, box);
}
function openSettings() {
  const paint = () => {
    const P = S.prefs, grp = (label, ...k) => h('div', {}, h('span', { class: 'field-l' }, label), ...k);
    openSheet({ title: T('settings'), repaint: paint, body: [
      h('p', { class: 'dim' }, `${T('youAre')} `, h('b', {}, S.me.name), ' · ', h('span', { dir: 'ltr' }, S.me.email)),
      grp(T('sLang'), h('div', { class: 'opts big' }, opt('العربية', P.lang === 'ar', () => setPref('lang', 'ar'), { 'data-v': 'ar' }), opt('English', P.lang === 'en', () => setPref('lang', 'en'), { 'data-v': 'en' }))),
      grp(T('sHome'), h('div', { class: 'opts' }, opt(T('sHomeAuto'), !P.home, () => setPref('home', ''), { 'data-v': '' }), S.centers.map((c) => opt(c.name, P.home === c.id, () => { setPref('home', c.id); S.cid = c.id; store.set('cc.center', c.id); S.filter = 'all'; render(); }, { 'data-v': c.id })))),
      connectionCheck(),
      grp(T('sView'), h('div', { class: 'opts big' }, opt([svg('list'), T('sList')], P.view !== 'tiles', () => setPref('view', 'list'), { 'data-v': 'list' }), opt([svg('grid'), T('sTiles')], P.view === 'tiles', () => setPref('view', 'tiles'), { 'data-v': 'tiles' }))),
      grp(T('sDnd'), h('div', { class: 'opts big' }, opt(T('sOn'), P.dnd, () => setPref('dnd', true), { 'data-v': 'on' }), opt(T('sOff'), !P.dnd, () => setPref('dnd', false), { 'data-v': 'off' })), h('p', { class: 'dim' }, T('sDndHint'))),
      h('button', { class: 'btn danger block', type: 'button', onclick: () => { closeSheet(); if (confirm(T('logoutAsk'))) logout(); } }, svg('out'), T('logout'))] });
  };
  paint();
}
$('#setBtn').addEventListener('click', openSettings); $('#addBtn').addEventListener('click', () => openBook());

// ---------- start ----------
applyLang(); const ses = loadSession(); if (ses) { S.me = ses; ses.must ? showGate('change') : enter(); } else showGate('login');
})();
