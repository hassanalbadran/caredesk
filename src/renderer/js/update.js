'use strict';
/* In-app updates (GitHub releases) + developer notices. No browser is ever opened. */
(() => {
const { h, t, ic, $ } = CD;
CD.addDict({ 'up.title': 'تحديث التطبيق', 'up.new': 'يتوفر إصدار جديد', 'up.cur': 'الإصدار الحالي', 'up.notes': 'ما الجديد', 'up.go': 'تنزيل وتثبيت الآن', 'up.bg': 'جارٍ تنزيل التحديث {p}%', 'up.bgReady': 'اكتمل تنزيل التحديث', 'up.bgRestart': 'إعادة التشغيل والتحديث', 'up.bgBackground': 'يعمل التنزيل في الخلفية، تابع عملك', 'up.dl': 'جارٍ التنزيل…', 'up.later': 'لاحقاً', 'up.none': 'أنت على أحدث إصدار', 'up.offline': 'تعذّر الاتصال — جرّب لاحقاً', 'up.norepo': 'مستودع التحديثات غير مضبوط بعد', 'up.noasset': 'لا يوجد ملف تثبيت في هذا الإصدار', 'up.fail': 'فشل التنزيل', 'up.noticesT': 'رسائل من المطوّر', 'up.installing': 'سيُغلق التطبيق ويبدأ التثبيت', 'up.ready': 'التحديث جاهز ومنزَّل. سيُثبَّت تلقائياً عند إغلاق التطبيق، أو الآن إن أردت.', 'up.restart': 'إعادة التشغيل والتحديث الآن', 'up.pre': 'نسخة تجريبية، قد تحوي أخطاء', 'up.lockT': 'جارٍ تحديث CareDesk', 'up.lockS': 'لا تطفئ الحاسوب ولا تفتح البرنامج من جديد، سيُغلق ويفتح وحده', 'up.lockF': 'تعذّر بدء التثبيت. بياناتك سليمة، حاول مرة أخرى' },
  { 'up.title': 'App update', 'up.new': 'A new version is available', 'up.cur': 'Current version', 'up.notes': "What's new", 'up.go': 'Download & install now', 'up.bg': 'Downloading update {p}%', 'up.bgReady': 'Update downloaded', 'up.bgRestart': 'Restart and update', 'up.bgBackground': 'Downloading in the background, keep working', 'up.dl': 'Downloading…', 'up.later': 'Later', 'up.none': 'You are on the latest version', 'up.offline': 'Could not connect — try later', 'up.norepo': 'Update repository is not configured yet', 'up.noasset': 'This release has no installer file', 'up.fail': 'Download failed', 'up.noticesT': 'Messages from the developer', 'up.installing': 'The app will close and the installer will start', 'up.ready': 'The update is downloaded. It installs automatically when you close the app, or now if you prefer.', 'up.restart': 'Restart and update now', 'up.pre': 'Test version, it may have bugs', 'up.lockT': 'Updating CareDesk', 'up.lockS': 'Do not shut down or reopen the app. It closes and opens by itself', 'up.lockF': 'The installer did not start. Your data is safe, try again' });
CD.updateDialog = (r) => {
  const st = h('small.dim', ''); const btn = h('button.btn.pri', '');
  const d = CD.dialog({ title: t('up.title'), cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, h('b', { style: { fontSize: '16px' } }, `${t('up.new')}: v${r.version}`), r.pre ? h('small.upd-pre', t('up.pre')) : null, h('small.dim', `${t('up.cur')}: v${r.current}`), r.ready ? h('small', { style: { color: 'var(--ok, #8EB69B)' } }, t('up.ready')) : null, r.notes ? h('div', h('small.dim', t('up.notes')), h('pre', { style: { whiteSpace: 'pre-wrap', margin: '4px 0 0', maxHeight: '180px', overflow: 'auto', fontFamily: 'inherit', fontSize: '13px' } }, r.notes)) : null, st),
    foot: (close) => [h('button.btn', { onclick: () => close() }, t('up.later')), Object.assign(btn, { textContent: r.ready ? t('up.restart') : t('up.go'), onclick: async () => { if (!r.url && !r.ready) return CD.toast(t('up.noasset'), 'bad'); if (r.ready) { btn.disabled = true; st.textContent = t('up.installing'); try { await CD.sys('installUpdate', { file: '' }); } catch (e) { btn.disabled = false; st.textContent = ''; CD.toast(t('up.fail') + ': ' + (e.message || ''), 'bad'); } return; } close(); CD.bgUpdate(r); } })] });
  return d;
};
// Download in the background: a small chip with a live percentage; when it is done the chip offers "restart and update" (nothing closes by itself)
CD.bgUpdate = (r) => {
  if (CD._bgUp) return; const bar = h('i'), lbl = h('span', t('up.bg', { p: 0 })), act = h('button.btn.pri.sm', { hidden: true, onclick: () => { act.disabled = true; CD.sys('installUpdate', { file: '' }).catch((e) => { act.disabled = false; CD.toast(t('up.fail') + ': ' + (e.message || ''), 'bad'); }); } }, t('up.bgRestart'));
  const chip = h('div.upd-chip', { role: 'status', 'aria-live': 'polite' }, h('div.upd-row', lbl, act), h('div.upd-bar', bar), h('small.dim', t('up.bgBackground'))); document.body.append(chip); CD._bgUp = chip; CD.stackPlace();
  const off = window.cd.on('update:progress', (p) => { if (p.done) return; lbl.textContent = t('up.bg', { p: p.pct || 0 }); bar.style.width = (p.pct || 0) + '%'; });
  CD.sys('downloadUpdate', { url: r.url }).then(() => { off && off(); lbl.textContent = t('up.bgReady') + ' v' + r.version; bar.style.width = '100%'; chip.classList.add('done'); act.hidden = false; chip.querySelector('small').remove(); CD.toast(t('up.bgReady')); })
    .catch((e) => { off && off(); chip.remove(); CD._bgUp = null; CD.toast(t('up.fail') + ': ' + (e.message || ''), 'bad'); });
};
CD.checkUpdate = async (silent) => {
  let r; try { r = await CD.sys('checkUpdates'); } catch (e) { r = { ok: false, code: 'OFFLINE' }; }
  const u = $('#upd'); if (u) u.classList.toggle('on', !!(r && r.ok && r.newer));
  if (!r.ok) { if (!silent) CD.toast(r.code === 'NO_REPO' ? t('up.norepo') : t('up.offline'), r.code === 'NO_REPO' ? '' : 'bad'); return r; }
  if (r.newer) { CD.latestUpdate = r; if (!silent || !sessionStorage.getItem('cd.upShown')) { sessionStorage.setItem('cd.upShown', '1'); CD.updateDialog(r); } } else if (!silent) CD.toast(t('up.none'));
  return r;
};
// notices pushed from the developer's server (GAS "notices" action): shown once, listed in the bell
// the server is asked in the background (every 10 minutes at most): opening the bell must never wait for the internet
let server = [], askedAt = 0;
const askNotices = () => { if (Date.now() - askedAt < 10 * 60000) return; askedAt = Date.now(); CD.sys('notices').then((r) => { if (!r || !r.ok) return; const had = JSON.stringify(server); server = r.items || []; if (JSON.stringify(server) !== had) CD.badge(); }).catch(() => {}); };
CD.notices = async () => { askNotices(); try { const seen = JSON.parse(localStorage.getItem('cd.notices') || '[]'); const gone = JSON.parse(localStorage.getItem('cd.noticesGone') || '[]'); return server.filter((n) => !gone.includes(n.id)).map((n) => ({ ...n, seen: seen.includes(n.id) })); } catch { return []; } };
// server notices cannot be deleted at the source: they are hidden on this computer
CD.dropNotices = (list) => { try { const gone = JSON.parse(localStorage.getItem('cd.noticesGone') || '[]'); localStorage.setItem('cd.noticesGone', JSON.stringify([...new Set([...gone, ...list.map((n) => n.id)])].slice(-200))); } catch { /* ok */ } };
CD.markNotices = (list) => { try { localStorage.setItem('cd.notices', JSON.stringify(list.map((n) => n.id))); } catch { /* ok */ } };
// full-screen lock while the installer takes over; dialogs live in the top layer, so it is a modal dialog too
let lock = null;
CD.updateLock = (on) => {
  if (!on) { const l = lock; lock = null; if (l) { l.close(); l.remove(); } return; }
  if (lock) return;
  lock = h('dialog.upd-lock', { 'aria-labelledby': 'upd-lock-t', 'aria-busy': 'true' }, h('div.upd-lock-card', h('b', { id: 'upd-lock-t' }, t('up.lockT')), h('div.upd-bar.run', h('i')), h('p', t('up.lockS'))));
  lock.addEventListener('cancel', (e) => e.preventDefault()); lock.addEventListener('close', () => { if (lock) lock.showModal(); }); document.body.append(lock); lock.showModal(); // Chromium lets a second Esc close a modal: reopen
};
CD.startUpdateWatch = () => {
  window.cd.on('update:installing', () => CD.updateLock(true));
  window.cd.on('update:failed', () => { CD.updateLock(false); CD.toast(t('up.lockF'), 'bad'); document.querySelectorAll('.upd-chip button').forEach((b) => { b.disabled = false; }); });
  // the main process downloads new versions by itself (Settings > App > automatic updates); here we only announce that one is ready
  window.cd.on('update:ready', (u) => { const u0 = $('#upd'); if (u0) u0.classList.add('on'); CD.latestUpdate = { ok: true, newer: true, ready: true, version: u.version, notes: u.notes, current: (CD.lic && CD.lic.version) || '' }; if (!sessionStorage.getItem('cd.upReady' + u.version)) { sessionStorage.setItem('cd.upReady' + u.version, '1'); CD.sys('info').then((i) => { CD.latestUpdate.current = i.version; CD.updateDialog(CD.latestUpdate); }).catch(() => {}); } });
  setTimeout(() => CD.checkUpdate(true), 8000); setInterval(() => CD.checkUpdate(true), 6 * 3600 * 1000); };
})();
