'use strict';
/* Title-bar bell: administrative vs organizational notifications + global timer watcher. */
(() => {
const { h, t, ic } = CD;
CD.addDict({ 'nf.att': 'تنبيهات الحضور', 'nf.conf': 'تنبيهات التعارض', 'nf.attNone': 'لا مراجعين متأخرين الآن', 'nf.attHelp': 'مراجعون تجاوزوا موعدهم بالحدّ المضبوط ولم يصلوا.', 'nf.confNone': 'لا تعارضات في الأيام السبعة القادمة', 'nf.confHelp': 'جلستان تتزاحمان على الجهاز أو المعالج أو المراجع نفسه. الإصلاح اليدوي هو الأسلم.', 'nf.manual': 'ترتيب يدوي', 'nf.auto': 'حل تلقائي', 'nf.autoAll': 'حل الكل تلقائيًا', 'nf.autoWarn': 'الدفع التلقائي قد يسبب خللًا بالترتيب الأساسي. يُفضّل الترتيب اليدوي. هل أنت متأكد؟', 'nf.autoGo': 'متابعة تلقائية', 'nf.autoCancel': 'إلغاء', 'nf.autoDone': 'تم نقل {n} جلسة', 'nf.autoSkip': 'تعذّر {n}', 'nf.moveTo': 'الانتقال المقترح', 'nf.noSug': 'لا يوجد موضع مقترح — رتّب يدويًا', 'nf.timers': 'المؤقتات', 'cf.device_overlap': 'تعارض جهاز', 'cf.therapist_overlap': 'تعارض معالج', 'cf.patient_overlap': 'المراجع نفسه في جلستين', 'cf.block_overlap': 'يقع في فترة محجوبة', 'cf.off_day': 'يوم إجازة', 'cf.outside_hours': 'خارج ساعات الدوام', 'cf.device_inactive': 'جهاز معطّل', 'nf.prob': 'مشاكل', 'nf.probHelp': 'مشاكل يمكن حلها تلقائيًا: أسماء مراجعين متشابهة جدًا (تكرار محتمل).', 'nf.dupTitle': 'أسماء متشابهة (تكرار محتمل)', 'nf.keep': 'يُبقى (الأكثر جلسات)', 'nf.leave': 'تركها', 'nf.merge': 'دمج تلقائيًا', 'nf.mergeQ': 'سيتم دمج {n} سجل في سجل «{name}»: تُنقل كل الجلسات والوسوم، ويُحذف السجل المكرر. لا يمكن التراجع. متابعة؟', 'nf.merged': 'تم الدمج ({n})', 'nf.noProb': 'لا توجد مشاكل' }, { 'nf.prob': 'Problems', 'nf.probHelp': 'Problems that can be fixed automatically: patient names that are nearly identical (possible duplicates).', 'nf.dupTitle': 'Similar names (possible duplicate)', 'nf.keep': 'kept (most sessions)', 'nf.leave': 'Leave', 'nf.merge': 'Merge automatically', 'nf.mergeQ': 'Merge {n} record(s) into “{name}”: all sessions and tags move over and the duplicate record is deleted. This cannot be undone. Continue?', 'nf.merged': 'Merged ({n})', 'nf.noProb': 'No problems' });
CD.addDict({
  'nf.delAll': 'حذف الكل', 'nf.delAllQ': 'حذف {n} من الإشعارات الإدارية؟', 'nf.delDone': 'حُذفت الإشعارات',
  'nf.all': 'الكل', 'nf.stop': 'إيقاف', 'nf.stopSure': 'اضغط للتأكيد', 'nf.stopped': 'أُوقف المؤقت', 'nf.finish': 'إنهاء الجلسة', 'nf.plus5': '+5 دقائق', 'nf.mins': 'دقائق', 'nf.clear': 'لا شيء ينتظرك الآن', 'nf.title': 'الإشعارات', 'nf.admin': 'إدارية', 'nf.org': 'المؤقتات', 'nf.none': 'لا توجد إشعارات', 'nf.running': 'جلسات جارية', 'nf.waiting': 'مرضى الساعة الحالية بلا مؤقت', 'nf.next': 'التالي', 'nf.set': 'ضبط المؤقت', 'nf.over': 'انتهى وقت', 'nf.done': 'تم', 'nf.noOrg': 'لا جلسات جارية الآن',
  'al.laggard_confirm': 'متلكئ — اتصل لتأكيد حضوره ({date})', 'al.dropped_call': 'منقطع — يحتاج اتصالاً أو رسالة اليوم', 'al.maintenance_remind': 'جلسة إدامة غداً — ذكّر المريض ({date})', 'alg.laggard_confirm': 'تأكيد حضور المتلكئين', 'alg.dropped_call': 'المنقطعون — اتصال يومي', 'alg.maintenance_remind': 'تذكير الإدامة'
}, {
  'nf.delAll': 'Delete all', 'nf.delAllQ': 'Delete {n} administrative notifications?', 'nf.delDone': 'Notifications deleted',
  'nf.att': 'Attendance alerts', 'nf.conf': 'Conflict alerts', 'nf.attNone': 'No late patients right now', 'nf.attHelp': 'Patients past their start time by the set limit who have not arrived.', 'nf.confNone': 'No conflicts in the next 7 days', 'nf.confHelp': 'Two sessions compete for the same device, therapist or patient. Manual fixing is safest.', 'nf.manual': 'Arrange manually', 'nf.auto': 'Auto-fix', 'nf.autoAll': 'Auto-fix all', 'nf.autoWarn': 'Automatic pushing may break the base schedule. Manual arrangement is recommended. Are you sure?', 'nf.autoGo': 'Continue automatically', 'nf.autoCancel': 'Cancel', 'nf.autoDone': '{n} sessions moved', 'nf.autoSkip': '{n} could not move', 'nf.moveTo': 'Suggested move', 'nf.noSug': 'No suggested slot — arrange manually', 'nf.timers': 'Timers', 'cf.device_overlap': 'Device clash', 'cf.therapist_overlap': 'Therapist clash', 'cf.patient_overlap': 'Same patient twice', 'cf.block_overlap': 'In a blocked period', 'cf.off_day': 'Day off', 'cf.outside_hours': 'Outside hours', 'cf.device_inactive': 'Device disabled',
  'nf.all': 'All', 'nf.stop': 'Stop', 'nf.stopSure': 'Press to confirm', 'nf.stopped': 'Timer stopped', 'nf.finish': 'Finish session', 'nf.plus5': '+5 min', 'nf.mins': 'min', 'nf.clear': 'Nothing is waiting for you', 'nf.title': 'Notifications', 'nf.admin': 'Administrative', 'nf.org': 'Timers', 'nf.none': 'No notifications', 'nf.running': 'Running sessions', 'nf.waiting': 'Current-hour patients without a timer', 'nf.next': 'Next', 'nf.set': 'Set timer', 'nf.over': 'Time is up for', 'nf.done': 'Done', 'nf.noOrg': 'No running sessions right now',
  'al.laggard_confirm': 'Laggard — call to confirm attendance ({date})', 'al.dropped_call': 'Dropped-out — needs a call or message today', 'al.maintenance_remind': 'Maintenance session tomorrow — remind the patient ({date})', 'alg.laggard_confirm': 'Confirm laggards', 'alg.dropped_call': 'Dropped-out — daily call', 'alg.maintenance_remind': 'Maintenance reminders'
});
let skew = 0, last = null; const warned = new Set();
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const remain = (b) => b.timer_start + b.timer_min * 60000 - (Date.now() + skew);
const clock = (r) => (r > 0 ? mmss(r) : '+' + mmss(-r));
// the running timer closest to its end stays visible on the bell, without opening anything
const bellClock = () => { const el = document.querySelector('#bell .bt'); if (!el) return; const run = ((last && last.running) || []).filter((b) => b.timer_start); el.hidden = !run.length; if (!run.length) return; const r = Math.min(...run.map(remain)); el.textContent = clock(r); el.classList.toggle('over', r <= 0); };
CD.bell = () => h('button.wb.lbl.bell#bell', { 'data-tip': t('nf.title'), onclick: (e) => CD.notifPanel(e.currentTarget), html: ic('bell', 's') + '<span class="bt" dir="ltr" hidden></span><span class="badge" hidden></span>' });
CD.badge = async () => { try { const n = (await CD.call('listNotifications', {})).length + (await CD.notices()).filter((x) => !x.seen).length + (CD.perms.includes('edit_patient') ? (await CD.call('duplicateGroups').catch(() => [])).length : 0) + (CD.perms.includes('view_today') ? (await CD.call('lateAlerts').catch(() => [])).length : 0) + (CD.perms.includes('view_calendar') ? (await CD.call('conflictAlerts', {}).catch(() => [])).length : 0); const b = document.querySelector('#bell .badge'); if (b) { b.hidden = !n; b.textContent = n; } } catch { /* ignore */ } };
CD.notifPanel = async (anchor, start = 'all') => {
  let tab = start, drawing = 0; const body = h('div.nf-body'); let pop, live = [];
  const seg = h('.seg.nf-seg', { role: 'tablist' });
  // order = what needs the secretary first
  const cats = ['org', CD.perms.includes('view_today') && 'att', CD.perms.includes('view_calendar') && 'conf', 'admin', CD.perms.includes('edit_patient') && 'prob'].filter(Boolean);
  const load = {
    att: async () => {
      const rows = await CD.call('lateAlerts').catch(() => []);
      return { n: rows.length, nodes: () => [h('small.dim', t('nf.attHelp')), rows.map((b) => h('.slot', { 'data-att': b.id, style: { display: 'grid', gap: '6px', border: '1px solid var(--bad, #c0392b)', borderRadius: '10px', padding: '8px' } }, h('.row', { style: { gap: '6px', alignItems: 'center' } }, ic('warn', 's'), h('b', b.name), h('.sp'), h('small', t('lt.late', { n: b.late, time: CD.fmtT(b.time) }))), h('small.dim', `${b.typeName}${b.deviceName ? ' · ' + b.deviceName : ''}`), CD.late.actions(b, () => draw())))], none: t('nf.attNone') };
    },
    conf: async () => {
      const list = await CD.call('conflictAlerts', {}).catch(() => []); const canFix = CD.perms.includes('edit_patient');
      const fix = (keys) => CD.try(async () => {
        if (!(await CD.confirm(t('nf.autoWarn'), { danger: true, ok: t('nf.autoGo') }))) return;
        const r = await CD.call('resolveConflicts', { keys }); CD.toast(t('nf.autoDone', { n: r.fixed }) + (r.skipped ? ' · ' + t('nf.autoSkip', { n: r.skipped }) : ''), r.skipped ? 'bad' : ''); CD.badge(); draw();
      });
      const fixable = list.filter((c) => c.suggestion);
      return { n: list.length, nodes: () => [h('.row', { style: { gap: '8px' } }, h('small.dim', { style: { flex: 1 } }, t('nf.confHelp')), canFix && fixable.length > 1 ? h('button.btn.sm.bad', { type: 'button', 'data-act': 'fix-all', onclick: () => fix(fixable.map((c) => c.key)) }, t('nf.autoAll')) : null),
        list.map((c) => h('.slot', { 'data-conf': c.key, style: { display: 'grid', gap: '6px', border: '1px solid var(--bad, #c0392b)', borderRadius: '10px', padding: '8px' } },
          h('.row', { style: { gap: '6px', alignItems: 'center' } }, ic('warn', 's'), h('b', t('cf.' + c.kind)), h('.sp'), h('small.dim', CD.fmtD(c.date))),
          c.items.map((i) => h('.row', { style: { gap: '8px' } }, h('span', { style: { flex: 1 } }, i.name), h('small.dim', `${CD.fmtT(i.time)} · ${i.typeName}${i.deviceName ? ' · ' + i.deviceName : ''}`))),
          h('small.dim', c.suggestion ? `${t('nf.moveTo')}: ${CD.fmtD(c.suggestion.date)} ${CD.fmtT(c.suggestion.time)}${c.suggestion.deviceName ? ' · ' + c.suggestion.deviceName : ''}` : t('nf.noSug')),
          h('.row', { style: { gap: '8px' } }, h('button.btn.sm.pri', { type: 'button', 'data-act': 'manual', onclick: () => { pop.hidePopover(); CD.go('type', { date: c.date, typeId: c.typeId }); } }, ic('calendar', 's'), t('nf.manual')),
            canFix && c.suggestion ? h('button.btn.sm', { type: 'button', 'data-act': 'auto', onclick: () => fix([c.key]) }, ic('refresh', 's'), t('nf.auto')) : null)))], none: t('nf.confNone') };
    },
    org: async () => {
      const d = await CD.call('listTimers').catch(() => ({ running: [], waiting: [], now: Date.now() })); skew = d.now - Date.now(); last = d;
      const canT = CD.perms.includes('mark_attendance');
      const doT = (fn, msg) => CD.try(async () => { await fn(); await CD.timerWatch(); if (msg) CD.toast(msg); CD.refresh(); draw(); });
      const btn = (cls, act, icon, label, onclick) => h('button.btn.sm' + cls, { type: 'button', 'data-act': act, onclick }, ic(icon, 's'), h('span', label));
      const run = d.running.map((b) => {
        const lv = h('b.nf-clock', { dir: 'ltr' }, ''), bar = h('i'); live.push([b, lv, bar]);
        const stop = btn('', 't-stop', 'x', t('nf.stop'), () => { // two presses: a stray click never loses a running session
          if (stop.dataset.armed) return doT(() => CD.call('cancelTimer', { id: b.id }), t('nf.stopped'));
          const say = stop.querySelector('span'); stop.dataset.armed = '1'; stop.classList.add('bad'); say.textContent = t('nf.stopSure');
          setTimeout(() => { delete stop.dataset.armed; stop.classList.remove('bad'); say.textContent = t('nf.stop'); }, 3500);
        });
        return h('.slot.nf-timer', { 'data-timer': b.id }, h('.nf-timer-top', h('div', h('b', b.patient_name), h('div.dim', { style: { fontSize: '12px' } }, `${b.device_name || '—'} · ${t('nf.next')}: ${b.next_name || '—'}`)), lv), h('.nf-bar', bar),
          canT ? h('.nf-timer-act', btn('.pri', 't-finish', 'check', t('nf.finish'), () => doT(() => CD.call('finishSession', { id: b.id }), t('nf.done'))), btn('', 't-plus', 'plus', t('nf.plus5'), () => doT(() => CD.call('setTimerMinutes', { id: b.id, minutes: (b.timer_min || 0) + 5 }))), stop) : null);
      });
      const wait = d.waiting.map((b) => { const mins = h('input.in.nf-min', { type: 'number', min: 1, max: 240, placeholder: t('nf.mins'), 'aria-label': t('nf.mins') }); return h('.slot', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, h('div', h('b', b.patient_name), h('div.dim', { style: { fontSize: '12px' } }, `${b.device_name || '—'} · ${CD.fmtT(b.time)}`)), h('.sp'), canT ? [mins, h('button.btn.sm.pri', { type: 'button', 'data-act': 't-start', onclick: () => doT(async () => { await CD.call('startTimer', { id: b.id, minutes: mins.value || undefined }); CD.beep('ok'); }) }, t('nf.set'))] : null); });
      return { n: run.length + wait.length, none: t('nf.noOrg'), nodes: () => [run.length ? [h('small.dim', t('nf.running')), run] : null, wait.length ? [h('small.dim', t('nf.waiting')), wait] : null] };
    },
    admin: async () => {
      const nts = await CD.notices(); const list = await CD.call('listNotifications', {}).catch(() => []); const text = (n) => t('al.' + n.kind, { n: n.payload.streak, date: n.payload.date ? CD.fmtD(n.payload.date) : '' });
      const wipe = () => CD.try(async () => {
        if (!(await CD.confirm(t('nf.delAllQ', { n: nts.length + list.length }), { danger: true, ok: t('nf.delAll') }))) return;
        await CD.call('resolveAllNotifications'); CD.dropNotices(nts); CD.badge(); CD.toast(t('nf.delDone')); CD.notifPanel(anchor, 'admin'); // the question closed the panel: bring it back
      });
      return { n: nts.length + list.length, none: t('nf.none'), nodes: () => [nts.length + list.length > 1 ? h('.row.nf-wipe', h('.sp'), h('button.btn.sm.bad', { type: 'button', 'data-act': 'del-all', onclick: wipe }, ic('trash', 's'), h('span', t('nf.delAll')))) : null, nts.length ? [h('small.dim', t('up.noticesT')), nts.map((n) => h('.slot', { style: { display: 'grid', gap: '2px' } }, h('b', n.title || ''), h('div.dim', { style: { fontSize: '12px', whiteSpace: 'pre-wrap' } }, n.body || ''))), CD.markNotices(nts) || null] : null, list.length ? list.map((n) => h('.slot', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, h('div', h('b', n.patientName || ''), h('div.dim', { style: { fontSize: '12px' } }, text(n))), h('.sp'), n.patientId ? h('button.btn.ico.sm', { onclick: () => { pop.hidePopover(); CD.openProfile(n.patientId); }, html: ic('users', 's') }) : null, h('button.btn.ico.sm', { 'data-tip': t('nf.done'), onclick: async () => { await CD.call('resolveNotification', { id: n.id }); CD.badge(); draw(); }, html: ic('check', 's') }))  ) : null] };
    },
    prob: async () => {
      const gs = await CD.call('duplicateGroups').catch(() => []);
      return { n: gs.length, nodes: () => [h('small.dim', t('nf.probHelp')), gs.map((g) => h('.slot', { style: { display: 'grid', gap: '6px', border: '1px solid var(--bad, #c0392b)', borderRadius: '10px', padding: '8px' } }, h('.row', { style: { gap: '6px', alignItems: 'center' } }, ic('warn', 's'), h('b', t('nf.dupTitle'))),
        g.patients.map((p) => h('.row', { style: { gap: '8px' } }, h('span', { style: { flex: 1 } }, p.name, p.id === g.keepId ? h('small.dim', ` — ${t('nf.keep')}`) : null), h('small.dim', { dir: 'ltr' }, p.phone || '—'), h('small.dim', `${p.sessions} ${t('ng.sess')}`), h('button.btn.sm.flat', { type: 'button', onclick: () => { pop.remove(); CD.openProfile(p.id); } }, ic('users', 's')))),
        h('.row', { style: { gap: '8px' } }, h('button.btn.sm', { type: 'button', onclick: () => CD.try(async () => { await CD.call('ignoreDuplicates', { ids: g.patients.map((p) => p.id) }); CD.badge(); draw(); }) }, ic('x', 's'), t('nf.leave')), h('button.btn.sm.pri', { type: 'button', onclick: () => CD.try(async () => { if (!(await CD.confirm(t('nf.mergeQ', { name: g.patients.find((p) => p.id === g.keepId).name, n: g.patients.length - 1 }), { danger: true }))) return; const r = await CD.call('mergeDuplicates', { keepId: g.keepId, ids: g.patients.map((p) => p.id) }); CD.toast(t('nf.merged', { n: r.merged })); CD.badge(); CD.refresh(); draw(); }) }, ic('check', 's'), t('nf.merge')))))], none: t('nf.noProb') };
    },
  };
  const draw = async () => {
    const turn = ++drawing; live = [];
    const res = {}; await Promise.all(cats.map(async (k) => { res[k] = await load[k](); }));
    if (turn !== drawing) return;
    const total = cats.reduce((n, k) => n + res[k].n, 0);
    CD.mount(seg, ['all', ...cats].map((k) => { const n = k === 'all' ? total : res[k].n; return h('button', { type: 'button', role: 'tab', 'data-tab': k, 'aria-selected': String(k === tab), class: k === tab ? 'on' : '', onclick: () => { tab = k; draw(); } }, h('span', t('nf.' + k)), n ? h('i.nf-n', String(n)) : null); }));
    if (tab !== 'all') CD.mount(body, res[tab].n ? res[tab].nodes() : h('p.dim', res[tab].none));
    else CD.mount(body, total ? cats.filter((k) => res[k].n).map((k) => h('section.nf-sec', h('h3', t('nf.' + k), h('i.nf-n', String(res[k].n))), res[k].nodes())) : h('p.dim.nf-clear', ic('check', 's'), ' ', t('nf.clear')));
    paint();
  };
  const paint = () => live.forEach(([b, el, bar]) => { const r = remain(b); el.textContent = clock(r); el.closest('.nf-timer')?.classList.toggle('over', r <= 0); if (bar) bar.style.width = Math.max(0, Math.min(100, 100 - r / (b.timer_min * 600))) + '%'; });
  // the panel opens at once with the tabs and a skeleton; the content follows (its width is fixed, so it does not move when it fills)
  CD.mount(seg, ['all', ...cats].map((k) => h('button', { type: 'button', role: 'tab', 'data-tab': k, 'aria-selected': String(k === tab), disabled: true }, h('span', t('nf.' + k)))));
  CD.mount(body, CD.skeleton(3));
  pop = CD.popover(anchor, h('div.nf-panel', h('b', t('nf.title')), seg, body));
  await draw();
  const iv = setInterval(() => { if (!pop.isConnected) return clearInterval(iv); paint(); }, 1000);
};
// global watcher: sound + toast once per overdue timer, from anywhere in the app
CD.timerWatch = async () => {
  if (!CD.user || !CD.perms.includes('view_today')) return;
  try { const d = await CD.call('listTimers'); skew = d.now - Date.now(); last = d; } catch { return; }
};
setInterval(() => {
  if (!CD.user || !last) return;
  bellClock();
  for (const b of last.running) { if (b.timer_start && remain(b) <= 0 && !warned.has(b.id + ':' + b.timer_start)) { warned.add(b.id + ':' + b.timer_start); if (CD.route.name !== 'device') { CD.beep('timer'); CD.toast(`${t('nf.over')} ${b.patient_name} · ${b.device_name || ''}`, 'bad'); } } }
}, 1000);
setInterval(() => CD.timerWatch(), 15000);
})();
