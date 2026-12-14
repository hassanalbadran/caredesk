'use strict';
/* Staff page (therapists + doctors): attendance, month squares with sessions, right-click "send my list"; Journal page (permanent history); weekly schedule editor. */
(() => {
const { h, t, ic } = CD;
const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
CD.addDict({
  'nav.staff': 'الكادر', 'nav.history': 'السجل', 'st.in': 'تسجيل حضور', 'st.out': 'تسجيل انصراف', 'st.th': 'المعالجون', 'st.doc': 'الأطباء', 'st.today': 'اليوم', 'st.sendDay': 'أرسل قائمة اليوم', 'st.sendWeek': 'أرسل قائمة الأسبوع', 'st.sent': 'تم إرسال القائمة',
  'st.s.in': 'داخل الدوام', 'st.s.out': 'انصرف', 'st.s.off': 'عطلة', 'st.s.absent': 'غائب', 'st.s.late_absent': 'لم يحضر بعد', 'st.s.expected': 'لم يبدأ', 'st.s.extra': 'حضر في يوم عطلة',
  'st.worked': 'أيام الدوام', 'st.absent': 'غياب', 'st.late': 'تأخير', 'st.sess': 'الجلسات', 'st.done': 'المنجزة', 'st.nosess': 'لا جلسات', 'st.pick': 'اختر شخصاً من القائمة', 'st.lateMin': 'تأخر {n} دقيقة',
  'hi.title': 'السجل الدائم', 'hi.sub': 'كل ما جرى في أي يوم — يبقى محفوظاً', 'hi.all': 'الكل', 'hi.pat': 'المرضى', 'hi.doc': 'الأطباء', 'hi.staff': 'الكادر', 'hi.noev': 'لا أحداث في هذا اليوم', 'hi.visits': 'مراجعات الأطباء', 'hi.attend': 'دوام الكادر', 'hi.snap': 'لقطات اليوم',
  'sch.title': 'الدوام الأسبوعي', 'sch.add': 'إضافة فترة', 'sch.all': 'نسخ لكل الأيام', 'sch.off': 'عطلة', 'sch.hint': 'كل يوم يمكن أن يحوي فترة أو أكثر (صباحية ومسائية). يوم بلا فترات = عطلة.',
}, {
  'nav.staff': 'Staff', 'nav.history': 'Journal', 'st.in': 'Check in', 'st.out': 'Check out', 'st.th': 'Therapists', 'st.doc': 'Doctors', 'st.today': 'Today', 'st.sendDay': 'Send today list', 'st.sendWeek': 'Send week list', 'st.sent': 'List sent',
  'st.s.in': 'On duty', 'st.s.out': 'Left', 'st.s.off': 'Day off', 'st.s.absent': 'Absent', 'st.s.late_absent': 'Not here yet', 'st.s.expected': 'Not started', 'st.s.extra': 'Came on a day off',
  'st.worked': 'Days worked', 'st.absent': 'Absences', 'st.late': 'Late', 'st.sess': 'Sessions', 'st.done': 'Done', 'st.nosess': 'No sessions', 'st.pick': 'Pick someone from the list', 'st.lateMin': 'Late {n} min',
  'hi.title': 'Permanent journal', 'hi.sub': 'Everything that happened on any day — kept forever', 'hi.all': 'All', 'hi.pat': 'Patients', 'hi.doc': 'Doctors', 'hi.staff': 'Staff', 'hi.noev': 'No events on this day', 'hi.visits': 'Doctor visits', 'hi.attend': 'Staff attendance', 'hi.snap': 'Day snapshots',
  'sch.title': 'Weekly schedule', 'sch.add': 'Add shift', 'sch.all': 'Copy to all days', 'sch.off': 'Off', 'sch.hint': 'Each day may hold one or more shifts (morning and evening). A day with none is a day off.',
});
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const ym0 = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthName = (ym) => new Date(ym + '-01T12:00').toLocaleDateString(CD.S && CD.S.lang === 'en' ? 'en' : 'ar', { month: 'long', year: 'numeric' });
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const TONE = { in: 'ok', out: 'ok', off: 'mute', absent: 'bad', late_absent: 'warn', expected: 'mute', extra: 'acc' };

// ---------- weekly schedule editor (used inside the therapist / doctor forms) ----------
CD.scheduleEditor = (item, kind) => {
  const sc = {};
  if (item.schedule && Object.keys(item.schedule).length) for (const [d, r] of Object.entries(item.schedule)) sc[d] = r.map((x) => [...x]);
  else if (kind === 'doctor') { const off = (item.days_off || []).map(Number); for (let d = 0; d < 7; d++) if (!off.includes(d) && d !== 5 && (item.start || item.end)) sc[d] = [[item.start || '09:00', item.end || '17:00']]; }
  else if ((item.days || []).length) for (const d of item.days) sc[d] = [[item.start || '09:00', item.end || '17:00']];
  const box = h('div', { class: 'sch' }); const draw = () => CD.mount(box, [h('small.dim', t('sch.hint')), ...DAYS_AR.map((n, d) => {
    const rs = sc[d] || [];
    return h('.sch-row', h('b.sch-day', n), h('.sch-rs', ...rs.map((r, i) => { const a = h('input.in', { type: 'time', value: r[0], onchange: () => { r[0] = a.value; } }), b = h('input.in', { type: 'time', value: r[1], onchange: () => { r[1] = b.value; } }); return h('.sch-r', a, h('span', '–'), b, h('button.btn.ico.sm.flat.bad', { type: 'button', onclick: () => { rs.splice(i, 1); sc[d] = rs; draw(); } }, ic('x', 's'))); }), rs.length ? null : h('small.dim', t('sch.off'))),
      h('.row', { style: { gap: '4px' } }, h('button.btn.sm.flat', { type: 'button', onclick: () => { (sc[d] = rs).push(rs.length ? ['16:00', '20:00'] : ['09:00', '17:00']); draw(); } }, '+ ' + t('sch.add')), rs.length ? h('button.btn.sm.flat', { type: 'button', onclick: () => { for (let k = 0; k < 7; k++) if (k !== 5 || d === 5) sc[k] = rs.map((x) => [...x]); draw(); } }, t('sch.all')) : null));
  })]);
  draw(); box.get = () => { const o = {}; for (const [d, r] of Object.entries(sc)) { const rr = r.filter((x) => x[0] && x[1] && x[1] > x[0]); if (rr.length) o[d] = rr; } return Object.keys(o).length ? o : null; }; return box;
};

// ---------- staff page ----------
CD.views.staff = async (root) => {
  const can = CD.perms.includes('mark_attendance'); let sel = null, ym = ym0(), pickedDay = today();
  const list = h('.stf-list'), main = h('.stf-main');
  const send = (s, kind) => CD.try(async () => { const r = await CD.sys('planeSend', { therapistId: s.id, kind }); CD.toast(r.sent ? t('st.sent') : '—'); });
  const check = (s, action) => CD.try(async () => { await CD.call('staffCheck', { kind: s.kind, id: s.id, action }); await draw(); });
  // "Copy session" (right-click a session) then "Paste session" here: assigns that booking to this therapist, so it shows up in their app at once.
  const pasteSession = (s) => CD.try(async () => { const c = CD.clip; if (!c) return; await CD.call('updateBooking', { id: c.id, therapistId: s.id }); CD.clip = null; CD.toast(t('st.pasted', { n: c.name, t: s.name })); await draw(); });
  const pasteBtn = (s) => h('button.btn' + (CD.clip ? '.pri' : ''), { disabled: !CD.clip, title: CD.clip ? CD.clip.name : t('st.pasteNone'), onclick: () => pasteSession(s) }, t('st.paste'), CD.clip ? h('small', ' (' + CD.clip.name + ')') : null);
  const drawList = (rows) => CD.mount(list, ['therapist', 'doctor'].map((k) => h('div', h('small.dim', t(k === 'therapist' ? 'st.th' : 'st.doc')), ...rows.filter((r) => r.kind === k).map((s) => {
    const b = h('button.stf-p' + (sel && sel.id === s.id && sel.kind === s.kind ? '.on' : ''), { class: 'stf-p ' + TONE[s.status], onclick: () => { sel = s; draw(); } }, h('i.stf-dot'), h('b', s.name), h('small.dim', t('st.s.' + s.status)));
    CD.onCtx(b, () => [s.kind === 'therapist' && CD.clip && { icon: 'download', label: `${t('st.paste')} (${CD.clip.name})`, onclick: () => pasteSession(s) }, s.kind === 'therapist' && { icon: 'users', label: t('mn.assignPat'), onclick: () => CD.therapistAssignPatient(s, () => draw()) }, s.kind === 'therapist' && { icon: 'today', label: t('mn.schedule'), onclick: () => CD.therapistSchedule(s) }, s.kind === 'therapist' && { icon: 'bell', label: t('st.sendDay'), onclick: () => send(s, 'day') }, s.kind === 'therapist' && { icon: 'calendar', label: t('st.sendWeek'), onclick: () => send(s, 'week') }, can && s.status !== 'in' && { icon: 'check', label: t('st.in'), onclick: () => check(s, 'in') }, can && s.status === 'in' && { icon: 'check', label: t('st.out'), onclick: () => check(s, 'out') }].filter(Boolean)); return b;
  }))));
  const drawMain = async (rows) => {
    if (!sel) return CD.mount(main, [h('.card', { style: { padding: '24px', textAlign: 'center' } }, h('span.dim', t('st.pick')))]);
    const cur = rows.find((r) => r.id === sel.id && r.kind === sel.kind) || sel; const m = await CD.call('staffMonth', { kind: sel.kind, id: sel.id, ym }); const first = new Date(ym + '-01T12:00').getDay();
    const cells = [...Array(first).fill(null), ...Object.entries(m.days)];
    const grid = h('.stf-grid', ...DAYS_AR.map((n) => h('small.dim.stf-h', n.slice(0, 3))), ...cells.map((c) => { if (!c) return h('div'); const [d, x] = c; return h('button.stf-d', { class: 'stf-d ' + TONE[x.status] + (d === pickedDay ? ' pick' : '') + (d === today() ? ' now' : ''), onclick: () => { pickedDay = d; draw(); }, 'data-tip': t('st.s.' + x.status) }, h('b', Number(d.slice(8))), x.sessions ? h('small', `${x.done}/${x.sessions}`) : null, x.late ? h('i.stf-late') : null); }));
    const day = await CD.call('staffDay', { date: pickedDay }); const dd = day.find((r) => r.id === sel.id && r.kind === sel.kind);
    const det = dd ? h('.card.inset', { style: { padding: '12px', display: 'grid', gap: '8px' } }, h('.row', h('b', pickedDay), h('span.pill', t('st.s.' + dd.status)), dd.late ? h('span.pill.warn', t('st.lateMin', { n: dd.late })) : null), h('small.dim', dd.ranges.length ? dd.ranges.map((r) => r.join('–')).join('  ·  ') : t('st.s.off')), dd.att.length ? h('small', dd.att.map((a) => `${hhmm(a.in)}→${a.out ? hhmm(a.out) : '…'}`).join('   ')) : null,
      dd.sessions.length ? h('.stf-sess', ...dd.sessions.map((s) => h('.row', h('b', s.time || ('#' + s.seq)), h('span', s.patient), h('.sp'), h('span.pill', s.status)))) : h('small.dim', t('st.nosess'))) : null;
    CD.mount(main, [h('.row', h('h2.h2', sel.name), h('.sp'), sel.kind === 'therapist' ? pasteBtn(sel) : null, sel.kind === 'therapist' ? h('button.btn', { onclick: () => CD.therapistAssignPatient(sel, () => draw()) }, t('mn.assignPat')) : null, sel.kind === 'therapist' ? h('button.btn', { onclick: () => CD.therapistSchedule(sel) }, t('mn.schedule')) : null, can && cur.status !== 'in' ? h('button.btn.pri', { onclick: () => check(sel, 'in') }, t('st.in')) : null, can && cur.status === 'in' ? h('button.btn', { onclick: () => check(sel, 'out') }, t('st.out')) : null, sel.kind === 'therapist' ? h('button.btn.flat', { onclick: () => send(sel, 'day') }, t('st.sendDay')) : null, sel.kind === 'therapist' ? h('button.btn.flat', { onclick: () => send(sel, 'week') }, t('st.sendWeek')) : null),
      h('.row', h('button.btn.ico.sm.flat', { onclick: () => { ym = shift(ym, -1); draw(); } }, '›'), h('b', monthName(ym)), h('button.btn.ico.sm.flat', { onclick: () => { ym = shift(ym, 1); draw(); } }, '‹'), h('.sp'), ...[['worked', 'st.worked'], ['absent', 'st.absent'], ['late', 'st.late'], ['sessions', 'st.sess'], ['done', 'st.done']].map(([k, l]) => h('span.pill', `${t(l)}: ${m.totals[k]}`))), grid, det]);
  };
  const draw = async () => { const rows = await CD.call('staffDay', { date: today() }); drawList(rows); await drawMain(rows); };
  root.classList.add('stf'); CD.mount(root, [h('.hd', h('h1.h1', t('nav.staff'))), h('.stf-wrap', list, main)]); await draw();
};

// ---------- permanent journal ----------
CD.views.history = async (root) => {
  let ym = ym0(), day = today(), scope = 'all'; const lab = h('b'); const grid = h('.stf-grid'), panel = h('.card.inset', { style: { padding: '12px', display: 'grid', gap: '10px' } });
  const ACT = (a) => a.replace(/\./g, ' › ');
  const draw = async () => {
    lab.textContent = monthName(ym); const mo = await CD.call('historyMonth', { ym }); const first = new Date(ym + '-01T12:00').getDay(); const n = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate(); const max = Math.max(1, ...Object.values(mo.days).map((x) => x.total));
    CD.mount(grid, [...DAYS_AR.map((x) => h('small.dim.stf-h', x.slice(0, 3))), ...Array(first).fill(null).map(() => h('div')), ...Array.from({ length: n }, (_, i) => { const d = `${ym}-${pad(i + 1)}`; const x = mo.days[d]; return h('button.stf-d', { class: 'stf-d hist' + (d === day ? ' pick' : '') + (d === today() ? ' now' : ''), style: x ? { '--lv': Math.max(8, Math.round((x.total / max) * 60)) + '%' } : {}, onclick: () => { day = d; draw(); } }, h('b', i + 1), x ? h('small', x.total) : null, x && x.doctors ? h('i.hd-dot.doc') : null, x && x.staff ? h('i.hd-dot.stf') : null); })]);
    const H = await CD.call('historyDay', { date: day, scope });
    CD.mount(panel, [h('.row.wrap', h('b', day), ...['all', 'patients', 'doctors', 'staff'].map((k) => h('button.btn.sm' + (scope === k ? '.pri' : '.flat'), { onclick: () => { scope = k; draw(); } }, t({ all: 'hi.all', patients: 'hi.pat', doctors: 'hi.doc', staff: 'hi.staff' }[k])))),
      H.events.length ? h('.hist-ev', ...H.events.map((e) => h('.row', h('small.dim', hhmm(e.ts)), h('b', e.actor || ''), h('span', ACT(e.action)), h('small.dim', e.detail && typeof e.detail === 'object' ? Object.values(e.detail).filter((v) => typeof v !== 'object').join(' · ') : '')))) : h('small.dim', t('hi.noev')),
      H.doctors.length ? h('div', h('b', t('hi.visits')), ...H.doctors.map((v) => h('.row', h('span.pill', v.doctor || ''), h('span', `#${v.seq} ${v.patient}`), h('.sp'), h('small.dim', v.status)))) : null,
      H.staff.some((s) => s.att.length) ? h('div', h('b', t('hi.attend')), ...H.staff.filter((s) => s.att.length).map((s) => h('.row', h('span', s.name), h('.sp'), h('small', s.att.map((a) => `${hhmm(a.in)}→${a.out ? hhmm(a.out) : '…'}`).join('  '))))) : null,
      H.snapshots.length ? h('small.dim', `${t('hi.snap')}: ${H.snapshots.length}`) : null]);
  };
  root.classList.add('stf'); CD.mount(root, [h('.hd', h('h1.h1', t('hi.title')), h('small.dim', t('hi.sub'))), h('.row', h('button.btn.ico.sm.flat', { onclick: () => { ym = shift(ym, -1); draw(); } }, '›'), lab, h('button.btn.ico.sm.flat', { onclick: () => { ym = shift(ym, 1); draw(); } }, '‹')), grid, panel]); await draw();
};
})();
CD.addDict({ 'st.paste': 'لصق الجلسة', 'st.pasteNone': 'انسخ جلسة أولاً: انقر بزر الفأرة الأيمن على جلسة ثم "نسخ الجلسة"', 'st.pasted': 'أُسندت جلسة {n} إلى {t}' },
  { 'st.paste': 'Paste session', 'st.pasteNone': 'Copy a session first: right-click a session, then "Copy session"', 'st.pasted': 'Assigned {n} to {t}' });
