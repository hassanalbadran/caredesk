'use strict';
(() => {
const CFG = Object.assign({ pollMs: 30000, apiBase: '', title: '' }, window.CC_CONFIG); if (CFG.title) document.title = CFG.title;
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, p, ...k) => { const e = document.createElement(tag); for (const [a, v] of Object.entries(p || {})) { if (a === 'class') e.className = v; else if (a.startsWith('on')) e.addEventListener(a.slice(2), v); else if (v !== false && v != null) e.setAttribute(a, v === true ? '' : v); } e.append(...k.flat(9).filter((x) => x != null && x !== false)); return e; };
const pad = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, parse = (s) => new Date(s + 'T12:00:00');
const ICON = { plus: 'M12 5v14M5 12h14', doc: 'M11 2v2M5 2v2M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1M8 15a6 6 0 0 0 12 0v-3', hand: 'M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.4L3 16a2 2 0 0 1 3-2.7L8 15', left: 'm15 18-6-6 6-6', right: 'm9 18 6-6-6-6', warn: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01' };
const svg = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[n]); s.append(p); return s; };
const t12 = (hm) => { const [H, M] = hm.split(':').map(Number); return `${H % 12 || 12}:${pad(M)} ${H < 12 ? 'ص' : 'م'}`; };
const fmtDay = (s) => parse(s).toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
const digits = (s) => String(s).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632).replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 1776);
const ST = { booked: ['bad', 'محجوز'], arrived: ['warn', 'حضر'], finished: ['ok', 'خرج'] };
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } } };

// ---------- state ----------
const S = { me: null, centers: [], cid: null, day: iso(new Date()), ym: iso(new Date()).slice(0, 7), data: {}, docs: {}, nb: {}, fresh: new Set(), worker: null };
const D = (id = S.cid) => (S.data[id] = S.data[id] || { rows: null, from: null });
const toast = (m, bad) => { const e = h('div', { class: 'toast' + (bad ? ' bad' : '') }, m); $('#toasts').append(e); setTimeout(() => e.remove(), 4200); };
const mRange = (ym) => { const [y, m] = ym.split('-').map(Number); return [`${ym}-01`, `${ym}-${pad(new Date(y, m, 0).getDate())}`]; };

// ---------- api ----------
async function api(path, o = {}) {
  const r = await fetch(CFG.apiBase + path, { method: o.method || 'GET', headers: { 'Content-Type': 'application/json', ...(S.me ? { Authorization: 'Bearer ' + S.me.token } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined, cache: 'no-store' });
  let j = null; try { j = await r.json(); } catch { /* not json */ }
  if (r.status === 401 && S.me && !path.startsWith('/auth/')) { logout(); throw new Error('انتهت الجلسة'); }
  if (!r.ok || !j || j.ok === false) throw new Error((j && j.error) || 'تعذر الاتصال');
  return j;
}

// ---------- session ----------
function saveSession(j) { S.me = { token: j.token, name: j.name, email: j.email, must: !!j.must }; store.set('cc.session', JSON.stringify(S.me)); }
function loadSession() { try { const s = JSON.parse(store.get('cc.session')); const p = JSON.parse(atob(s.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))); return p.exp > Date.now() ? s : null; } catch { return null; } }
function logout() { if (S.worker) S.worker.postMessage({ cmd: 'stop' }); S.me = null; store.set('cc.session', null); $('#app').hidden = true; showGate('login'); }
function showGate(w) { $('#login').hidden = false; $('#loginForm').hidden = w !== 'login'; $('#changeForm').hidden = w !== 'change'; $('#lErr').textContent = $('#cErr').textContent = ''; (w === 'login' ? $('#lEmail') : $('#cNew')).focus(); }
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const email = $('#lEmail').value.trim().toLowerCase(), err = $('#lErr'), btn = $('#lGo'); err.textContent = '';
  btn.disabled = true; try { const j = await api('/auth/login', { method: 'POST', body: { email, password: $('#lPass').value } }); saveSession(j); $('#lPass').value = ''; j.must ? showGate('change') : enter(); } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
});
$('#changeForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const err = $('#cErr'), a = $('#cNew').value, b = $('#cNew2').value; err.textContent = ''; if (a !== b) { err.textContent = 'كلمتا المرور غير متطابقتين'; return; }
  $('#cGo').disabled = true; try { const j = await api('/auth/password', { method: 'POST', body: { oldPassword: $('#cOld').value, newPassword: a } }); saveSession(j); enter(); } catch (x) { err.textContent = x.message; } finally { $('#cGo').disabled = false; }
});
$('#userBtn').addEventListener('click', () => { if (confirm('تسجيل الخروج؟')) logout(); });

// ---------- app ----------
async function enter() {
  $('#login').hidden = true; $('#app').hidden = false; $('#userName').textContent = S.me.name;
  try {
    S.centers = (await api('/api/centers')).data; S.cid = S.centers.some((c) => c.id === store.get('cc.center')) ? store.get('cc.center') : (S.centers[0] || {}).id;
    await Promise.all(S.centers.map((c) => api(`/api/${c.id}/doctors`).then((j) => { S.docs[c.id] = j.data; }).catch(() => { S.docs[c.id] = S.docs[c.id] || []; })));
  } catch (x) { toast(x.message, true); }
  if (!S.worker) { S.worker = new Worker('worker.js'); S.worker.onmessage = onWorker; }
  S.worker.postMessage({ cmd: 'config', base: CFG.apiBase, token: S.me.token, pollMs: CFG.pollMs }); watch(); render();
}
function watch() { const [from, to] = mRange(S.ym); S.worker.postMessage({ cmd: 'watch', centers: S.centers.map((c) => c.id), from, to }); }
function onWorker(e) {
  const m = e.data;
  if (m.type === 'auth') return logout();
  const live = $('#live'); if (m.type === 'err') { live.classList.add('off'); $('span', live).textContent = 'غير متصل'; return; }
  if (m.at) { live.classList.remove('off'); $('span', live).textContent = new Date(m.at).toLocaleTimeString('ar-IQ-u-nu-latn', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  if (m.type !== 'rows' || m.from !== mRange(S.ym)[0]) return;
  Object.assign(D(m.center), { rows: m.rows, from: m.from });
  const nr = m.newRows.filter((n) => n.by !== S.me.name); // my own bookings were already shown
  if (nr.length) {
    for (const n of nr) { S.fresh.add(n.id); setTimeout(() => S.fresh.delete(n.id), 12000); }
    if (m.center !== S.cid) S.nb[m.center] = (S.nb[m.center] || 0) + nr.length;
    toast(`حجز جديد (${centerName(m.center)}): ${nr[0].name}${nr.length > 1 ? ` +${nr.length - 1}` : ''}`);
  }
  render();
}
const centerName = (id) => (S.centers.find((c) => c.id === id) || {}).name || id;
const docName = (id, c = S.cid) => (S.docs[c].find((d) => d.id === id) || {}).name || 'بدون طبيب / طلبات جلسات';

function render() { renderTabs(); renderCal(); renderDay(); }
function renderTabs() {
  $('#tabs').replaceChildren(...S.centers.map((c) => h('button', { class: 'tab' + (c.id === S.cid ? ' on' : ''), role: 'tab', onclick: () => { S.cid = c.id; S.nb[c.id] = 0; store.set('cc.center', c.id); render(); } }, c.name, S.nb[c.id] ? h('span', { class: 'nb' }, S.nb[c.id]) : null)));
}
function renderCal() {
  const [y, m] = S.ym.split('-').map(Number), first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate(), rows = D().rows, cnt = {};
  for (const r of rows || []) cnt[r.date] = (cnt[r.date] || 0) + 1;
  const go = (k) => { const d = new Date(y, m - 1 + k, 1); S.ym = iso(d).slice(0, 7); S.day = `${S.ym}-01`; for (const id in S.data) S.data[id].rows = null; watch(); render(); };
  const cells = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'].map((x) => h('div', { class: 'dn' }, x)); for (let i = 0; i < first.getDay(); i++) cells.push(h('span'));
  for (let i = 1; i <= n; i++) { const d = `${S.ym}-${pad(i)}`; cells.push(h('button', { class: 'd' + (d === S.day ? ' sel' : '') + (d === iso(new Date()) ? ' today' : ''), onclick: () => { S.day = d; renderCal(); renderDay(); } }, String(i), cnt[d] ? h('span', { class: 'c' }, cnt[d]) : null)); }
  const g = h('div', { class: 'grid' }, cells); g.style.setProperty('--r', Math.ceil((first.getDay() + n) / 7));
  $('#calCard').replaceChildren(h('div', { class: 'ch' }, h('button', { class: 'ib', 'aria-label': 'السابق', onclick: () => go(-1) }, svg('right')), h('b', {}, first.toLocaleDateString('ar-IQ-u-nu-latn', { month: 'long', year: 'numeric' })), h('button', { class: 'ib', 'aria-label': 'التالي', onclick: () => go(1) }, svg('left'))), g);
}
function renderDay() {
  const d = D(), card = $('#dayCard'), list = h('div', { class: 'list' });
  const head = h('div', { class: 'dh' }, h('h2', {}, fmtDay(S.day)));
  if (!d.rows) list.append(h('div', { class: 'skel' }), h('div', { class: 'skel' }), h('div', { class: 'skel' }));
  else {
    const rows = d.rows.filter((r) => r.date === S.day); head.append(h('span', { class: 'chip' }, `${rows.length} حجز`));
    if (!rows.length) list.append(h('div', { class: 'empty' }, h('b', {}, 'لا توجد حجوزات لهذا اليوم'), h('small', {}, 'اضغط «إضافة حجز» لإنشاء أول حجز')));
    const by = {}; for (const r of rows) (by[r.doctor_id] = by[r.doctor_id] || []).push(r);
    for (const id of Object.keys(by).sort((a, b) => (a == 0) - (b == 0) || a - b)) {
      const doc = S.docs[S.cid].find((x) => x.id === Number(id));
      list.append(h('div', { class: 'grp' }, h('div', { class: 'gh' }, docName(Number(id)), doc && doc.start ? h('small', {}, `${t12(doc.start)} – ${t12(doc.end)}`) : null, h('span', { class: 'n' }, by[id].length)), by[id].sort((a, b) => a.seq - b.seq).map(row)));
    }
  }
  card.replaceChildren(head, list);
}
function row(r) {
  const [tone, label] = ST[r.status] || ST.booked;
  return h('div', { class: `row ${tone}` + (S.fresh.has(r.id) ? ' new' : '') }, h('span', { class: 'sq' }, r.seq),
    h('div', { class: 'nm' }, h('b', {}, r.patient_name), r.kind === 'therapy' ? h('span', { class: 'chip t' }, 'جلسة علاجية') : null, r.missing.length ? h('span', { class: 'chip w', title: 'معلومات ناقصة' }, svg('warn'), r.missing.map((x) => ({ doctor: 'الطبيب', age: 'العمر', address: 'السكن', phone: 'الهاتف' }[x])).join('، ')) : null, r.age || r.address ? h('small', {}, [r.age && r.age + ' سنة', r.address].filter(Boolean).join(' · ')) : null, r.added_by ? h('small', {}, 'بواسطة ' + r.added_by) : null),
    r.phone ? h('a', { class: 'ph', href: 'tel:' + r.phone }, r.phone) : h('span', { class: 'ph dim' }, '—'), h('span', { class: 'tm dim' }, r.time ? t12(r.time) : ''), h('span', { class: 'st ' + tone }, label));
}

// ---------- booking modal ----------
const slots = (doc, day) => { // the times a doctor actually works: start..end every est_min (clamped 5-120, default 15), minus the past when booking for today
  if (!doc.start || !doc.end) return null; const step = Math.min(120, Math.max(5, doc.est_min || 15)), [a, b] = [doc.start, doc.end].map((x) => { const [H, M] = x.split(':').map(Number); return H * 60 + M; }), out = [], now = new Date(), cut = day === iso(now) ? now.getHours() * 60 + now.getMinutes() : -1;
  for (let m = a; m < b; m += step) if (m > cut) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`); return out;
};
const days = (doc) => { const out = [], base = new Date(); for (let i = 0; i < 45 && out.length < 30; i++) { const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12); if (!(doc.days_off || []).includes(d.getDay())) out.push(iso(d)); } return out; };
function openModal(kind) {
  const dlg = $('#modal'), close = () => dlg.close(), head = (t) => h('div', { class: 'mh' }, h('h3', {}, t), h('button', { class: 'ib', 'aria-label': 'إغلاق', onclick: close }, '✕'));
  if (!kind) { dlg.replaceChildren(head('إضافة حجز'), h('div', { class: 'mb' }, h('div', { class: 'pick' }, h('button', { class: 'pk', onclick: () => openModal('doctor') }, svg('doc'), h('b', {}, 'موعد طبيب'), h('small', {}, 'حجز عند طبيب محدد في يوم ووقت دوامه')), h('button', { class: 'pk', onclick: () => openModal('therapy') }, svg('hand'), h('b', {}, 'جلسة علاجية'), h('small', {}, 'طلب جلسات علاجية، والسكرتير يحدد الجدول')))));
    if (!dlg.open) dlg.showModal(); return; }
  const doctors = S.docs[S.cid] || [], f = {};
  const field = (key, label, el, req) => { f[key] = el; return h('label', { class: req ? 'req' : '' }, h('span', {}, label), el); };
  const name = field('name', 'الاسم', h('input', { autocomplete: 'off', maxlength: 120 }), 1), phone = field('phone', 'رقم الهاتف', h('input', { type: 'tel', dir: 'ltr', inputmode: 'tel', maxlength: 20, placeholder: '07xxxxxxxxx' }), 1);
  const age = field('age', 'العمر (اختياري)', h('input', { type: 'number', min: 0, max: 120 })), addr = field('addr', 'السكن (اختياري)', h('input', { maxlength: 200 }));
  const err = h('p', { class: 'err', role: 'alert' }), go = h('button', { class: 'btn pri' }, 'حفظ الحجز'); let extra;
  if (kind === 'doctor') {
    const dSel = h('select', {}, h('option', { value: '' }, 'اختر الطبيب'), doctors.map((x) => h('option', { value: x.id }, x.name))), dayS = h('select', { disabled: true }), timeS = h('select', { disabled: true });
    const fillTimes = () => { const doc = doctors.find((x) => x.id === Number(dSel.value)); if (!doc) return; const sl = slots(doc, dayS.value), taken = {}; for (const r of D().rows || []) if (r.doctor_id === doc.id && r.date === dayS.value && r.time) taken[r.time] = (taken[r.time] || 0) + 1;
      timeS.replaceChildren(...(sl === null ? [h('option', { value: '' }, 'حسب الدور (بدون وقت محدد)')] : sl.length ? sl.map((x) => h('option', { value: x }, t12(x) + (taken[x] ? ` · ${taken[x]} محجوز` : ''))) : [h('option', { value: '' }, 'لا توجد أوقات متاحة في هذا اليوم')])); timeS.disabled = sl !== null && !sl.length; };
    const fillDays = () => { const doc = doctors.find((x) => x.id === Number(dSel.value)); dayS.disabled = timeS.disabled = !doc; if (!doc) { dayS.replaceChildren(); timeS.replaceChildren(); return; }
      const ds = days(doc); dayS.replaceChildren(...ds.map((x) => h('option', { value: x }, fmtDay(x)))); dayS.value = ds.includes(S.day) ? S.day : ds[0]; fillTimes(); };
    dSel.addEventListener('change', fillDays); dayS.addEventListener('change', fillTimes);
    extra = [h('label', { class: 'req' }, h('span', {}, 'الطبيب'), dSel), h('div', { class: 'g2' }, h('label', { class: 'req' }, h('span', {}, 'اليوم'), dayS), h('label', { class: 'req' }, h('span', {}, 'الوقت'), timeS))]; f.doc = dSel; f.day = dayS; f.time = timeS;
  } else { const dI = h('input', { type: 'date', value: S.day, min: iso(new Date()) }); extra = [h('label', {}, 'اليوم المفضّل (اختياري)', dI)]; f.day = dI; }
  const body = h('div', { class: 'mb' }, name, phone, extra, h('div', { class: 'g2' }, age, addr), err);
  dlg.replaceChildren(head(kind === 'doctor' ? 'موعد طبيب' : 'جلسة علاجية'), h('form', { onsubmit: (e) => e.preventDefault() }, body, h('div', { class: 'mf' }, h('button', { type: 'button', class: 'btn', onclick: () => openModal() }, 'رجوع'), go)));
  go.addEventListener('click', async () => {
    err.textContent = ''; const ph = digits(f.phone.value).replace(/[\s()-]/g, ''), nm = f.name.value.trim();
    if (!nm) return void (err.textContent = 'الاسم مطلوب'); if (!/^\+?\d{7,15}$/.test(ph)) return void (err.textContent = 'رقم الهاتف غير صحيح');
    const body = { patientName: nm, phone: ph, age: f.age.value === '' ? null : Number(f.age.value), address: f.addr.value.trim() || null, date: f.day.value || S.day };
    if (kind === 'doctor') { if (!f.doc.value) return void (err.textContent = 'اختر الطبيب'); if (f.time.disabled) return void (err.textContent = 'لا توجد أوقات متاحة، اختر يوماً آخر'); body.doctorId = Number(f.doc.value); if (f.time.value) body.time = f.time.value; } else body.type = 'therapy';
    go.disabled = true; go.textContent = 'جارٍ الحفظ…';
    try {
      const j = await api(`/api/${S.cid}/appointments`, { method: 'POST', body }); close();
      if (j.queued) { toast('المركز غير متصل الآن — حُفظ الحجز وسيصل تلقائياً عند عودته'); return; }
      toast(kind === 'doctor' ? `تم الحجز — رقم ${j.data.seq}` : 'تم إرسال طلب الجلسة العلاجية');
      const dd = D(); if (dd.rows && body.date.startsWith(S.ym)) { dd.rows.push({ id: j.data.id, doctor_id: body.doctorId || 0, patient_name: nm, phone: ph, age: body.age, address: body.address, date: body.date, seq: j.data.seq, status: 'booked', added_by: S.me.name, missing: j.data.missing, kind: kind === 'therapy' ? 'therapy' : 'doctor', time: body.time || null }); S.fresh.add(j.data.id); }
      if (body.date.startsWith(S.ym)) S.day = body.date; render(); S.worker.postMessage({ cmd: 'refresh' });
    } catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = 'حفظ الحجز'; }
  });
  if (!dlg.open) dlg.showModal(); setTimeout(() => name.querySelector('input').focus(), 40);
}
$('#addBtn').addEventListener('click', () => openModal());
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.worker && S.me) S.worker.postMessage({ cmd: 'refresh' }); });

// ---------- boot ----------
const saved = loadSession(); if (saved) { S.me = saved; saved.must ? showGate('change') : enter(); } else showGate('login');
})();
