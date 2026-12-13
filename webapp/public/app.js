'use strict';
// CareDesk therapist app. One file, no build step. Talks only to /auth/* and /api/* of this site.
(() => {
const $root = document.getElementById('root');
const T = {
  app: 'CareDesk', email: 'البريد الإلكتروني', password: 'كلمة المرور', login: 'تسجيل الدخول', pickCenter: 'اختر المركز', week: 'الجلسات الأسبوعية', next: 'الجلسة التالية', done: 'المنتهية',
  today: 'اليوم', refresh: 'تحديث', updated: 'آخر تحديث', noWeek: 'لا توجد جلسات في هذا اليوم', noNext: 'لا يوجد مريض في الانتظار', noNextHint: 'عندما يصل مريض إلى المركز سيظهر هنا فوراً.', noDone: 'لم تنتهِ أي جلسة اليوم',
  stopAlarm: 'إيقاف المنبه', editTime: 'تعديل المدة', durMin: 'مدة الجلسة بالدقائق', saveDur: 'حفظ المدة', sub5: '-5',
  running: 'جلسات جارية', todayList: 'مرضى اليوم', waitingList: 'قائمة الانتظار', queue: 'رقم الدور', waited: 'ينتظر منذ {n} د', start: 'بدء الجلسة', open: 'فتح الجلسة', resume: 'متابعة الجلسة',
  finish: 'إنهاء الجلسة', finishQ: 'إنهاء الجلسة وحفظها؟', finishQ2: 'سيُسجَّل المريض كحاضر وتتوقف المدة.', yes: 'نعم، أنهِ', no: 'رجوع', reset: 'إعادة', add5: 'دقائق', alert: 'التنبيه', alertOn: 'التنبيه يعمل', alertOff: 'التنبيه متوقف',
  remaining: 'المتبقي', elapsed: 'المنقضي', over: 'تجاوز الوقت', planned: 'المدة', ended: 'انتهت الجلسة', at: 'عند', settings: 'الإعدادات', sound: 'صوت التنبيه', notif: 'إشعارات الجهاز', notifGo: 'تفعيل الإشعارات', notifOn: 'مفعّلة', notifDenied: 'محظورة من إعدادات المتصفح',
  notifHint: 'الإشعارات تصل عندما يكون التطبيق مفتوحاً أو في الخلفية. على الآيفون يجب أولاً إضافة التطبيق إلى الشاشة الرئيسية.', logout: 'تسجيل الخروج', center: 'المركز', switchCenter: 'تبديل المركز', offline: 'لا يوجد اتصال. تظهر آخر بيانات محفوظة.',
  bad: 'تعذر إكمال العملية', arrived: 'وصل المريض', patientArrived: 'وصل المريض: {n}', timeUp: 'انتهى وقت الجلسة: {n}', booked: 'محجوز', inSession: 'قيد الجلسة', attended: 'حضر', close: 'إغلاق',
  weekEmpty: 'لا توجد جلسات هذا الأسبوع', loadErr: 'تعذر تحميل البيانات', retry: 'إعادة المحاولة', signedOut: 'انتهت الجلسة، سجّل الدخول من جديد',
};
// ---- icons (inline, stroke) ----
const P = { minus: 'M5 12h14', cal: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8', check: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3', refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z', play: 'M6 3l14 9-14 9V3z', stop: 'M6 6h12v12H6z', plus: 'M12 5v14M5 12h14', undo: 'M3 12a9 9 0 1 1 3 6.7L3 16M3 21v-5h5', bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0', bellOff: 'M13.7 21a2 2 0 0 1-3.4 0M18.6 13A17 17 0 0 1 18 8a6 6 0 0 0-9.3-5M6.3 6.3A6 6 0 0 0 6 8c0 7-3 9-3 9h14M2 2l20 20', vol: 'M11 5 6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14', mute: 'M11 5 6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6', out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9', back: 'M9 18l6-6-6-6', x: 'M18 6 6 18M6 6l12 12', swap: 'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3', clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2' };
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const h = (tag, props, ...kids) => { if (props != null && (props.nodeType || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; } const [t, ...cl] = tag.split('.'); const e = document.createElement(t || 'div'); if (cl.length) e.className = cl.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'dataset') Object.assign(e.dataset, v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const mount = (el, ...kids) => { el.replaceChildren(...kids.flat().filter(Boolean)); };
// ---- storage (every access guarded: private windows and blocked storage must not break the app) ----
const ls = { get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } } };
const S = { token: ls.get('cd.t'), name: ls.get('cd.n', ''), email: ls.get('cd.e', ''), centers: ls.get('cd.cs', []), center: ls.get('cd.c'), tab: 'next', day: null, week: null, today: null, waiting: null, finished: null, stamps: {}, offline: false, sound: ls.get('cd.snd', true), alert: ls.get('cd.alert', true), skew: 0 };
const nowS = () => Date.now() + S.skew; // the clinic's clock, so a timer reads the same on every screen
const fmtT = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayName = (d) => new Intl.DateTimeFormat('ar-IQ-u-nu-latn', { weekday: 'short' }).format(new Date(d + 'T12:00:00'));
const dayNum = (d) => Number(d.slice(8));
const mmss = (sec) => { sec = Math.max(0, Math.floor(sec)); const m = Math.floor(sec / 60), s = sec % 60; return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'); };
let toastT = null; const toast = (m) => { document.querySelector('.toast')?.remove(); const e = h('div.toast', { role: 'status' }, m); document.body.append(e); clearTimeout(toastT); toastT = setTimeout(() => e.remove(), 2600); };
// ---- sound + notifications ----
let actx = null;
const unlockAudio = () => { try { if (!actx) { const A = window.AudioContext || window.webkitAudioContext; if (A) actx = new A(); } if (actx && actx.state === 'suspended') actx.resume(); } catch { /* ignore */ } };
['pointerdown', 'keydown', 'touchend'].forEach((e) => window.addEventListener(e, unlockAudio, { passive: true }));
const chime = (kind = 'arrive') => { if (!S.sound || !actx) return; try { const seq = kind === 'end' ? [[880, 0], [880, 0.28], [880, 0.56], [1175, 0.84]] : [[659, 0], [880, 0.16]]; const t0 = actx.currentTime;
  for (const [f, at] of seq) { const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.35, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.24); o.connect(g).connect(actx.destination); o.start(t0 + at); o.stop(t0 + at + 0.26); }
  if (navigator.vibrate) navigator.vibrate(kind === 'end' ? [200, 100, 200, 100, 300] : [120]); } catch { /* ignore */ } };
// The end-of-session alarm repeats until the therapist taps Stop alarm or finishes the session (a phone that locks its screen may still pause it: browsers cannot ring in the background without push).
let alarmTimer = null; const alarmOn = () => !!alarmTimer;
const alarmStop = () => { clearInterval(alarmTimer); alarmTimer = null; try { if (navigator.vibrate) navigator.vibrate(0); } catch { /* ignore */ } };
const alarmStart = () => { if (alarmTimer) return; chime('end'); alarmTimer = setInterval(() => chime('end'), 2600); };
const notify = async (title, body, kind) => { if (kind !== 'alarm') chime(kind); if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !document.hidden) return; try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) reg.showNotification(title, { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: kind || 'cd', lang: 'ar', dir: 'rtl', vibrate: [200, 100, 200] }); else new Notification(title, { body, icon: 'icon-192.png' }); } catch { /* ignore */ } };
// ---- api ----
class AuthErr extends Error {}
async function api(cmd, args = {}) {
  let r; try { r = await fetch('/api/' + cmd + '?center=' + encodeURIComponent(S.center), { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: JSON.stringify(args) }); } catch { S.offline = true; paintOffline(); throw new Error('offline'); }
  if (r.status === 401) throw new AuthErr('auth'); const j = await r.json().catch(() => null); if (!r.ok || !j || !j.ok) throw new Error((j && j.error) || 'error'); S.offline = false; paintOffline(); if (j.data && j.data.now) S.skew = j.data.now - Date.now(); return j.data;
}
const paintOffline = () => { document.querySelector('.off')?.toggleAttribute('hidden', !S.offline); };
const load = async (key, cmd, args) => { try { const d = await api(cmd, args); S[key] = d; S.stamps[key] = Date.now(); ls.set('cd.cache.' + S.center + '.' + key, { d, at: Date.now() }); return d; } catch (e) { if (e instanceof AuthErr) return signOut(true); const c = ls.get('cd.cache.' + S.center + '.' + key); if (c && !S[key]) { S[key] = c.d; S.stamps[key] = c.at; } throw e; } };
const refresh = {
  week: () => load('week', 'thWeek', {}), today: () => load('today', 'thToday'), finished: () => load('finished', 'thFinished'),
  waiting: async () => { const prev = S.waiting; const w = await load('waiting', 'thWaiting'); if (prev && w) { const ids = new Set([prev.next, ...prev.others].filter(Boolean).map((x) => x.id)); const fresh = [w.next, ...w.others].filter((x) => x && !ids.has(x.id)); if (fresh.length) notify(T.arrived, T.patientArrived.replace('{n}', fresh[0].patient), 'arrive'); } return w; },
};
// ---- auth ----
function signOut(expired) { for (const k of ['cd.t', 'cd.n', 'cd.e', 'cd.cs', 'cd.c']) ls.del(k); Object.assign(S, { token: null, week: null, today: null, waiting: null, finished: null }); stopPolling(); renderLogin(expired ? T.signedOut : ''); }
const saveSession = (j) => { S.token = j.token || S.token; S.name = j.name; S.email = j.email || S.email; if (j.centers) S.centers = j.centers; ls.set('cd.t', S.token); ls.set('cd.n', S.name); ls.set('cd.e', S.email); ls.set('cd.cs', S.centers); };
function renderLogin(msg = '') {
  const em = h('input.in', { type: 'email', name: 'email', autocomplete: 'username', required: true, value: S.email || '', inputmode: 'email' }), pw = h('input.in', { type: 'password', name: 'password', autocomplete: 'current-password', required: true }), er = h('p.err', { role: 'alert' }, msg);
  const go = h('button.btn.pri.block', { type: 'submit' }, T.login);
  const form = h('form.card', { onsubmit: async (e) => { e.preventDefault(); er.textContent = ''; go.disabled = true; unlockAudio();
    try { const r = await fetch('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em.value, password: pw.value }) }); const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error((j.error || T.bad) + (j.detail ? ' (' + j.detail + ')' : '')); saveSession(j); chooseCenter(); }
    catch (x) { er.textContent = x.message === 'Failed to fetch' ? T.offline : x.message; go.disabled = false; } } },
  h('div.logo', h('i', { html: ic('cal') }), T.app), h('label.f', T.email, em), h('label.f', T.password, pw), er, go);
  mount($root, h('main.gate', form)); em.value ? pw.focus() : em.focus();
}
function chooseCenter() {
  if (S.centers.length === 1) { S.center = S.centers[0].id; ls.set('cd.c', S.center); return renderApp(); }
  if (S.center && S.centers.some((c) => c.id === S.center)) return renderApp();
  mount($root, h('main.gate', h('div.card', h('div.logo', h('i', { html: ic('cal') }), T.pickCenter), h('div.pick', S.centers.map((c) => h('button', { onclick: () => { S.center = c.id; ls.set('cd.c', c.id); renderApp(); } }, c.name))))));
}
// ---- main shell ----
let pollers = []; const stopPolling = () => { pollers.forEach(clearInterval); pollers = []; };
const centerName = () => (S.centers.find((c) => c.id === S.center) || {}).name || '';
function renderApp() {
  stopPolling(); S.week = S.today = S.waiting = S.finished = null; for (const k of ['week', 'today', 'waiting', 'finished']) { const c = ls.get('cd.cache.' + S.center + '.' + k); if (c) { S[k] = c.d; S.stamps[k] = c.at; } }
  mount($root, h('div.shell', h('header.top', h('div', h('h1', S.name), h('small', centerName())), h('div.sp'), h('button.ib', { 'aria-label': T.refresh, onclick: () => reloadAll(true), html: ic('refresh') }), h('button.ib', { 'aria-label': T.settings, onclick: openSettings, html: ic('gear') })),
    h('div.off', { hidden: true }, T.offline), h('main.main', { id: 'main' }), h('nav.tabs', { role: 'tablist' }, ['week', 'next', 'done'].map((k) => h('button.tab', { role: 'tab', id: 'tab-' + k, 'aria-selected': String(S.tab === k), onclick: () => setTab(k) }, h('span', { html: ic({ week: 'cal', next: 'users', done: 'check' }[k]) }), T[k])))));
  setTab(S.tab); reloadAll();
  pollers.push(setInterval(() => { if (!document.hidden) refresh.waiting().then(paint).catch(() => {}); }, 15000), setInterval(() => { if (!document.hidden) refresh.today().then(paint).catch(() => {}); }, 20000), setInterval(() => { if (!document.hidden) refresh.week().then(paint).catch(() => {}); }, 3 * 60000));
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token && S.center) reloadAll(); });
window.addEventListener('online', () => { if (S.token && S.center) reloadAll(); });
async function reloadAll(manual) { const jobs = ['week', 'today', 'waiting', 'finished'].map((k) => refresh[k]().catch(() => null)); await Promise.all(jobs); paint(); if (manual) toast(S.offline ? T.offline : T.updated + ' ' + fmtT(Date.now())); }
function setTab(k) { S.tab = k; document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.id === 'tab-' + k))); paint(); if (k === 'done') refresh.finished().then(paint).catch(() => {}); }
function paint() { const m = document.getElementById('main'); if (!m || !S.token) return; ({ week: paintWeek, next: paintNext, done: paintDone })[S.tab](m); const w = S.waiting; const n = w ? w.others.length + (w.next ? 1 : 0) : 0; document.querySelector('#tab-next .bdg')?.remove(); if (n) document.getElementById('tab-next')?.append(h('b.bdg', String(n))); }
const stamp = (k, extra) => h('div.row', h('span.stamp', S.stamps[k] ? T.updated + ' ' + fmtT(S.stamps[k]) : ''), h('div.sp'), extra);
const skeleton = () => [h('div.skel'), h('div.skel'), h('div.skel')];
const statusPill = (s) => ({ booked: h('span.pill', T.booked), arrived: h('span.pill.warn', T.arrived), in_session: h('span.pill.acc', T.inSession), attended: h('span.pill.ok', T.attended) }[s] || h('span.pill', s));
function sesRow(s, onclick) { const e = h(onclick ? 'button.ses.clk' : 'div.ses', { onclick }, h('span.t.num', s.time), h('div', h('b', s.patient), h('small', [s.type, s.device].filter(Boolean).join(' - '))), statusPill(s.status)); return e; }
// ---- tab: weekly ----
function paintWeek(m) {
  const w = S.week; if (!w) return mount(m, skeleton());
  const days = [...new Set(Array.from({ length: 7 }, (_, i) => { const d = new Date(w.from + 'T12:00:00'); d.setDate(d.getDate() + i); return d.toISOString().slice(0, 10); }))]; const today = (S.today && S.today.date) || days[0]; if (!S.day || !days.includes(S.day)) S.day = days.includes(today) ? today : days[0];
  const by = (d) => w.sessions.filter((s) => s.date === d); const list = by(S.day);
  mount(m, stamp('week', h('button.btn', { onclick: () => refresh.week().then(() => { paint(); toast(T.updated + ' ' + fmtT(Date.now())); }).catch(() => toast(T.loadErr)), html: ic('refresh') + T.refresh })),
    h('div.days', { role: 'tablist' }, days.map((d) => h('button.day' + (d === today ? '.today' : ''), { role: 'tab', 'aria-selected': String(d === S.day), onclick: () => { S.day = d; paint(); } }, h('small', d === today ? T.today : dayName(d)), h('b.num', String(dayNum(d))), h('span.n', by(d).length ? by(d).length + '' : ' ')))),
    list.length ? h('div.col', list.map((s) => sesRow(s))) : h('div.empty', h('span', { html: ic('cal') }), T.noWeek));
}
// ---- tab: next patient / waiting room ----
function paintNext(m) {
  const w = S.waiting; if (!w) return mount(m, skeleton()); const nx = w.next; const body = [];
  if (w.running.length) body.push(h('h2', T.running), ...w.running.map((s) => sesRow(s, () => openSession(s.id))));
  if (nx) {
    const badge = w.others.length ? h('button.badge-btn', { 'aria-label': T.waitingList, onclick: () => { if (!lp.fired) showWaiting(); lp.fired = false; }, onpointerdown: () => lpStart(showWaiting), onpointerup: lpEnd, onpointerleave: lpEnd, onpointercancel: lpEnd, oncontextmenu: (e) => e.preventDefault() }, h('span', { html: ic('users') }), h('b', String(w.others.length)), h('span', T.waitingList)) : null;
    body.push(h('div.hero', h('div.row', h('span.q.num', String(nx.queue)), h('span.dim', T.next), h('div.sp'), badge), h('div.name', nx.patient), h('div.meta', h('span.pill', [nx.type, nx.device].filter(Boolean).join(' - ') || T.today), h('span.pill.warn', T.waited.replace('{n}', nx.waitMin)), nx.time ? h('span.pill.num', nx.time) : null), h('button.btn.pri.block', { style: 'min-height:60px;font-size:20px', onclick: () => openSession(nx.id, true), html: ic('play') + T.start })));
  } else if (!w.running.length) body.push(h('div.empty', h('span', { html: ic('users') }), h('b', T.noNext), h('span', T.noNextHint)));
  const t = S.today; if (t && t.sessions.length) body.push(h('h2', T.todayList), ...t.sessions.map((s) => sesRow(s, s.status === 'attended' ? null : () => openSession(s.id))));
  mount(m, stamp('waiting'), body);
}
const lp = { t: null, fired: false }; const lpStart = (fn) => { lp.fired = false; clearTimeout(lp.t); lp.t = setTimeout(() => { lp.fired = true; if (navigator.vibrate) navigator.vibrate(30); fn(); }, 450); }; const lpEnd = () => clearTimeout(lp.t);
function sheet(...kids) { const close = () => scrim.remove(); const scrim = h('div.scrim', { onclick: (e) => { if (e.target === scrim) close(); } }, h('div.sheet', { role: 'dialog', 'aria-modal': 'true' }, kids)); document.body.append(scrim); return close; }
function showWaiting() { const w = S.waiting; if (!w) return; const close = sheet(h('div.row', h('h2', T.waitingList), h('div.sp'), h('button.ib', { 'aria-label': T.close, onclick: () => close(), html: ic('x') })),
  ...[w.next, ...w.others].filter(Boolean).map((s) => h('div.ses', h('span.q.num', String(s.queue)), h('div', h('b', s.patient), h('small', T.waited.replace('{n}', s.waitMin))), h('button.btn', { onclick: () => { close(); openSession(s.id); } }, T.open)))); }
// ---- tab: finished ----
function paintDone(m) { const f = S.finished; if (!f) return mount(m, skeleton()); mount(m, stamp('finished'), f.sessions.length ? h('div.col', f.sessions.map((s) => h('div.ses', h('span.t.num', s.attendedAt ? fmtT(s.attendedAt) : s.time), h('div', h('b', s.patient), h('small', [s.type, s.device].filter(Boolean).join(' - '))), statusPill('attended')))) : h('div.empty', h('span', { html: ic('check') }), T.noDone)); }
// ---- settings ----
function openSettings() {
  const sw = (key, on, fn) => h('button.sw', { role: 'switch', 'aria-checked': String(on), onclick: (e) => { const v = e.currentTarget.getAttribute('aria-checked') !== 'true'; e.currentTarget.setAttribute('aria-checked', String(v)); fn(v); } });
  const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission; const state = h('span.dim', perm === 'granted' ? T.notifOn : perm === 'denied' ? T.notifDenied : '');
  const askBtn = perm === 'default' ? h('button.btn.pri', { onclick: async () => { const r = await Notification.requestPermission(); state.textContent = r === 'granted' ? T.notifOn : r === 'denied' ? T.notifDenied : ''; askBtn.remove(); if (r === 'granted') chime('arrive'); }, html: ic('bell') + T.notifGo }) : null;
  const close = sheet(h('div.row', h('h2', T.settings), h('div.sp'), h('button.ib', { 'aria-label': T.close, onclick: () => close(), html: ic('x') })),
    h('div.set', h('span', { html: ic('vol') }), h('b', T.sound), h('div.sp'), sw('snd', S.sound, (v) => { S.sound = v; ls.set('cd.snd', v); if (v) { unlockAudio(); chime('arrive'); } })),
    perm === 'unsupported' ? null : h('div.col', h('div.set', h('span', { html: ic('bell') }), h('b', T.notif), h('div.sp'), state, askBtn), h('small.dim', T.notifHint)),
    S.centers.length > 1 ? h('button.btn.block', { onclick: () => { close(); S.center = null; ls.del('cd.c'); stopPolling(); chooseCenter(); }, html: ic('swap') + T.switchCenter }) : null,
    h('button.btn.block', { onclick: () => { close(); signOut(false); }, html: ic('out') + T.logout }), h('small.dim', centerName() + ' - ' + S.email));
}
// ---- session screen ----
let sessTick = null, sessSync = null;
async function openSession(id, autoStart) {
  unlockAudio(); let d; try { d = await api('thSession', { id }); } catch (e) { if (e instanceof AuthErr) return signOut(true); return toast(T.bad); }
  const st = { ...d, mode: 'down', alerted: false, snap: d }; const el = h('section.sess', { role: 'dialog', 'aria-modal': 'true', 'aria-label': d.patient }); document.body.append(el); document.body.style.overflow = 'hidden';
  const close = () => { alarmStop(); clearInterval(sessTick); clearInterval(sessSync); el.remove(); document.body.style.overflow = ''; refresh.waiting().then(paint).catch(() => {}); refresh.today().then(paint).catch(() => {}); refresh.finished().then(paint).catch(() => {}); };
  const act = async (action, minutes) => { try { const r = await api('thAct', { id, action, minutes }); if (action !== 'start') alarmStop(); Object.assign(st, r, { alerted: action === 'reset' || action === 'add' ? false : st.alerted }); if (action === 'start') st.alerted = false; draw(); tick(); } catch (e) { if (e instanceof AuthErr) { close(); return signOut(true); } toast(T.bad); } };
  const running = () => st.status === 'in_session' && st.timerStart; const planned = () => (st.timerMin || st.plannedMin || 30) * 60;
  const elapsed = () => Math.max(0, (nowS() - st.timerStart) / 1000);
  function draw() {
    const run = running(), fin = st.status === 'attended';
    mount(el, h('div.row', h('button.ib', { 'aria-label': T.no, onclick: close, html: ic('back') }), h('div.sp'), h('span.pill', T.planned + ' ' + Math.round(planned() / 60) + ' د'), statusPill(st.status)),
      h('div.clock', h('div.nm', st.patient), h('div.sub', [st.type, st.device].filter(Boolean).join(' - ')), h('button.big.num', { id: 'big', 'aria-live': 'off', onclick: () => { st.mode = st.mode === 'down' ? 'up' : 'down'; tick(); } }, '00:00'), h('div.lbl', { id: 'lbl' })),
      h('div.ctl', fin ? h('div.empty', h('span', { html: ic('check') }), T.ended + (st.attendedAt ? ' ' + T.at + ' ' + fmtT(st.attendedAt) : '')) : [
        run ? h('button.btn.bad.block.go', { onclick: askFinish, html: ic('stop') + T.finish }) : h('button.btn.pri.block.go', { onclick: () => act('start'), html: ic('play') + T.start }),
        alarmOn() ? h('button.btn.warn.block', { style: 'min-height:56px;font-size:19px', onclick: () => { alarmStop(); draw(); }, html: ic('bellOff') + T.stopAlarm }) : null,
        h('div.r2', h('button.sq', { disabled: !run, onclick: () => act('add', 5), 'aria-label': '+5' }, h('span', { html: ic('plus') }), '+5 ' + T.add5), h('button.sq', { disabled: !run, onclick: () => act('add', -5), 'aria-label': '-5' }, h('span', { html: ic('minus') }), T.sub5 + ' ' + T.add5), h('button.sq', { disabled: !run, onclick: editTime }, h('span', { html: ic('clock') }), T.editTime)),
        h('div.r2.two', h('button.sq', { disabled: !run, onclick: () => act('reset') }, h('span', { html: ic('undo') }), T.reset), h('button.sq' + (S.alert ? '.on' : ''), { 'aria-pressed': String(S.alert), onclick: () => { S.alert = !S.alert; ls.set('cd.alert', S.alert); if (!S.alert) alarmStop(); if (S.alert) { unlockAudio(); chime('arrive'); } draw(); tick(); } }, h('span', { html: ic(S.alert ? 'bell' : 'bellOff') }), S.alert ? T.alertOn : T.alertOff))]));
  }
  function editTime() {
    const inp = h('input.in', { type: 'number', inputmode: 'numeric', min: 1, max: 240, value: Math.round(planned() / 60), 'aria-label': T.durMin, style: 'font-size:28px;text-align:center;min-height:64px' });
    const c = sheet(h('h2', T.editTime), h('label.f', T.durMin, inp), h('div.row', h('button.btn.pri', { style: 'flex:1', onclick: () => { const v = Math.round(Number(inp.value)); if (!(v >= 1 && v <= 240)) return inp.focus(); c(); const d = Math.max(-60, Math.min(120, v - Math.round(planned() / 60))); if (d) act('add', d); } }, T.saveDur), h('button.btn', { style: 'flex:1', onclick: () => c() }, T.no)));
    setTimeout(() => { inp.focus(); inp.select(); }, 50);
  }
  function askFinish() { const c = sheet(h('h2', T.finishQ), h('p.dim', { style: 'margin:0' }, T.finishQ2), h('div.row', h('button.btn.bad', { style: 'flex:1', onclick: async () => { c(); await act('finish'); setTimeout(close, 900); } }, T.yes), h('button.btn', { style: 'flex:1', onclick: () => c() }, T.no))); }
  function tick() {
    const big = el.querySelector('#big'), lbl = el.querySelector('#lbl'); if (!big) return; const p = planned();
    if (!running()) { big.className = 'big num idle'; big.textContent = mmss(st.status === 'attended' ? 0 : p); lbl.textContent = st.status === 'attended' ? '' : T.planned; return; }
    const e = elapsed(), left = p - e; const over = left < 0;
    if (st.mode === 'down') { big.textContent = over ? '+' + mmss(-left) : mmss(left); lbl.textContent = over ? T.over : T.remaining; } else { big.textContent = mmss(e); lbl.textContent = T.elapsed; }
    big.className = 'big num' + (over ? ' over' : '');
    if (over && !st.alerted) { st.alerted = true; if (S.alert) { alarmStart(); notify(T.timeUp.replace('{n}', st.patient), '', 'alarm'); draw(); tick(); } }
    if (!over && alarmOn()) { alarmStop(); draw(); }
  }
  draw(); tick(); sessTick = setInterval(tick, 250);
  if (autoStart && !running() && st.status !== 'attended') act('start'); // the big Start button on the next-patient card starts the timer straight away; the other entries open the screen first
  sessSync = setInterval(async () => { try { const r = await api('thSession', { id }); if (r.status !== st.status || r.timerStart !== st.timerStart || r.timerMin !== st.timerMin) { Object.assign(st, r); if (!running()) alarmStop(); draw(); tick(); } } catch { /* offline: keep counting locally */ } }, 20000);
}
// ---- boot ----
async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!S.token) return renderLogin();
  if (!S.centers.length) return renderLogin();
  try { const r = await fetch('/auth/me', { headers: { Authorization: 'Bearer ' + S.token } }); if (r.status === 401) return signOut(true); const j = await r.json().catch(() => null); if (j && j.ok && !j.offline) { saveSession({ ...j, token: j.token || S.token }); if (S.center && !S.centers.some((c) => c.id === S.center)) { S.center = null; ls.del('cd.c'); } } } catch { /* offline: carry on with what is stored */ }
  chooseCenter();
}
boot();
})();
