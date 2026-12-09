'use strict';
// Plane integration: settings card + "Plane today" board (day off, free time, late log, day snapshots)
(() => {
const { h, t } = CD; const ic = CD.ic || ((n) => '');
CD.addDict({ 'pl.title': 'ربط Plane (مهام المعالجين)', 'pl.help': 'يرسل قائمة اليوم لمنصة Plane كمهام عربية، وتظهر للمعالج فقط بعد أن تضغط «حضر». شاهد دليل الإعداد.', 'pl.enable': 'تفعيل الربط', 'pl.url': 'عنوان Plane', 'pl.ws': 'Workspace slug', 'pl.pr': 'Project ID', 'pl.key': 'API Key', 'pl.sec': 'Webhook secret', 'pl.st': 'معرّفات الحالات (State IDs)', 'pl.users': 'معرّف مستخدم Plane لكل معالج', 'pl.test': 'فحص الاتصال', 'pl.send': 'إرسال قائمة اليوم الآن', 'pl.save': 'حفظ', 'pl.board': 'لوحة اليوم', 'pl.waiting': 'بانتظار الحضور', 'pl.arrived': 'وصل المريض', 'pl.inSession': 'قيد الجلسة', 'pl.done': 'مكتملة', 'pl.grace': 'دقائق السماح قبل تنبيه التأخير', 'pl.free': 'أقل مدة فراغ تُعرض (دقيقة)' },
  { 'pl.title': 'Plane link (therapist tasks)', 'pl.help': "Sends today's list to Plane as Arabic tasks; a therapist sees a patient only after you press Arrived.", 'pl.enable': 'Enable', 'pl.url': 'Plane URL', 'pl.ws': 'Workspace slug', 'pl.pr': 'Project ID', 'pl.key': 'API key', 'pl.sec': 'Webhook secret', 'pl.st': 'State IDs', 'pl.users': 'Plane user ID per therapist', 'pl.test': 'Test connection', 'pl.send': "Send today's list now", 'pl.save': 'Save', 'pl.board': "Today's board", 'pl.waiting': 'Waiting', 'pl.arrived': 'Arrived', 'pl.inSession': 'In session', 'pl.done': 'Done', 'pl.grace': 'Grace minutes before late alert', 'pl.free': 'Min free gap shown (min)' });
const inp = (v, o = {}) => h('input.in', { value: v || '', dir: 'ltr', ...o });
CD.planeForm = () => {
  let acct = 'main';
  const box = h('.card.inset', { style: { padding: '12px', display: 'grid', gap: '10px' } }); const out = h('div', { style: { display: 'grid', gap: '4px', fontSize: '13px' } });
  const draw = (c) => {
    const en = h('input.switch', { type: 'checkbox', checked: !!c.enabled }), url = inp(c.baseUrl), ws = inp(c.workspace), pr = inp(c.projectId), key = inp(c.apiKey, { type: 'password' }), sec = inp(c.webhookSecret, { type: 'password' });
    const st = Object.fromEntries(['waiting', 'arrived', 'inSession', 'done'].map((k) => [k, inp(c.states[k])])); const sUser = inp(c.secretaryUser); const grace = inp(c.graceMin, { type: 'number' }), free = inp(c.minFreeMin, { type: 'number' });
    const sel = (cur) => h('select.in', { dir: 'auto' }, h('option', { value: '' }, '— بلا ربط —'), ...(c.members || []).map((m) => h('option', { value: m.id, selected: m.id === cur }, `${m.name}${m.email ? ' · ' + m.email : ''}`)));
    const us = c.therapists.filter((x) => x.owner === c.id).map((x) => [x.id, sel(c.users[x.id]), x.name]);
    const lab = (k, el) => h('label', { style: { display: 'grid', gap: '4px' } }, h('small.dim', typeof k === 'string' && k.startsWith('pl.') ? t(k) : k), el);
    const data = () => ({ enabled: en.checked, baseUrl: url.value.trim(), workspace: ws.value.trim(), projectId: pr.value.trim(), apiKey: key.value, webhookSecret: sec.value, secretaryUser: sUser.value.trim(), graceMin: Number(grace.value) || 10, minFreeMin: Number(free.value) || 30, states: Object.fromEntries(Object.entries(st).map(([k, e]) => [k, e.value.trim()])), users: Object.fromEntries(us.map(([id, e]) => [id, e.value]).filter((x) => x[1])) });
    const save = () => CD.try(async () => { await CD.sys('planeSave', { ...data(), acct }); CD.toast(t('saved')); });
    const auto = () => CD.try(async () => {
      out.textContent = '…'; await CD.sys('planeSave', { ...data(), enabled: true, acct }); const r = await CD.sys('planeSetup', { acct });
      CD.mount(out, r.steps.map((x) => h('div', { style: { color: x.ok ? '' : '#B45309' } }, `${x.ok ? '✓' : '!'} ${x.name}: ${x.detail}`)));
      draw(r.state); // `out` (the step report) is kept; therapist dropdowns now show the automatic matches
    });
    const send = () => CD.try(async () => { await CD.sys('planeSave', { ...data(), acct }); const r = await CD.sys('planeMorning', {}); CD.toast(`+${r.created} / ${r.skipped} / ${r.errors}`); });
    const test = () => CD.try(async () => { await CD.sys('planeSave', { ...data(), acct }); const r = await CD.sys('planeTest', { acct }); CD.mount(out, r.states.map((s) => h('div', { dir: 'ltr' }, `${s.name} [${s.group}] ${s.id}`))); });
    const go = (a) => CD.try(async () => { acct = a; draw(await CD.sys('planeGet', { acct })); });
    const tabs = h('.row.wrap', ...c.accounts.map((a) => h('button.btn' + (a.id === c.id ? '.pri' : ''), { onclick: () => go(a.id) }, `${a.name || 'حساب'} · ${a.therapists.length}`)), h('button.btn', { onclick: () => CD.try(async () => { const n = prompt('اسم الحساب (مثال: الشفت المسائي)'); if (!n) return; const r = await CD.sys('planeAddAccount', { name: n }); acct = r.id; draw(r.state); }) }, '+ حساب Plane'));
    const mine = c.id === 'main' ? null : h('details', { open: true }, h('summary', 'معالجو هذا الحساب'), h('div.grid.g2', { style: { marginTop: '8px' } }, ...c.therapists.map((x) => { const cb = h('input', { type: 'checkbox', checked: x.owner === c.id, onchange: () => CD.try(async () => { draw(await CD.sys(cb.checked ? 'planeAssign' : 'planeUnassign', { acct: c.id, therapistIds: [x.id] })); }) }); return h('label.chk.row', cb, x.name + (x.owner !== c.id && x.owner !== 'main' ? ' (حساب آخر)' : '')); })), h('.row', h('button.btn', { onclick: () => CD.try(async () => { if (confirm('حذف هذا الحساب؟ يعود معالجوه للحساب الرئيسي.')) { acct = 'main'; draw(await CD.sys('planeRemoveAccount', { acct: c.id })); } }) }, 'حذف هذا الحساب')));
    const lists = h('.row.wrap', h('small.dim', 'قوائم المعالجين (كل واحد قائمته وحده):'), h('button.btn', { onclick: () => CD.try(async () => { const r = await CD.sys('planeSend', { kind: 'day' }); CD.toast(`قائمة اليوم → ${r.sent.length}${r.failed.length ? ' · فشل ' + r.failed.length : ''}`); }) }, 'أرسل قائمة اليوم للجميع'), h('button.btn', { onclick: () => CD.try(async () => { const r = await CD.sys('planeSend', { kind: 'week' }); CD.toast(`قائمة الأسبوع → ${r.sent.length}${r.failed.length ? ' · فشل ' + r.failed.length : ''}`); }) }, 'أرسل قائمة الأسبوع للجميع'));
    CD.mount(box, [h('.row', h('b', t('pl.title')), CD.help && CD.help(t('pl.help'))), tabs, h('label.chk.row', en, t('pl.enable')),
      h('small.dim', '١) أنشئ حساب Plane وWorkspace (مجاني)، ٢) من Profile ← Personal Access Tokens انسخ مفتاحاً، ٣) الصق ثلاثة حقول فقط واضغط «إعداد تلقائي».'),
      h('.grid.g2', lab('pl.url', url), lab('pl.ws', ws), lab('pl.key', key)),
      h('.row.wrap', h('button.btn.pri', { onclick: auto }, ic('settings', 's'), 'إعداد تلقائي'), h('button.btn', { onclick: send }, t('pl.send')), h('button.btn', { onclick: CD.planeBoard }, t('pl.board'))), out,
      mine, h('b', t('pl.users')), h('.grid.g2', ...us.map(([, e, n]) => lab(n, e))), lists,
      h('details', h('summary', 'متقدّم / يدوي (إن فشل شيء تلقائياً)'), h('div', { style: { display: 'grid', gap: '10px', marginTop: '8px' } }, h('.grid.g2', lab('pl.pr', pr), lab('pl.sec', sec), lab('Secretary (Plane user ID)', sUser), lab('pl.grace', grace), lab('pl.free', free)), h('b', t('pl.st')), h('.grid.g2', ...['waiting', 'arrived', 'inSession', 'done'].map((k) => lab(t('pl.' + k), st[k]))), h('button.btn', { onclick: test }, t('pl.test')))),
      h('.row', h('button.btn.pri', { onclick: save }, t('pl.save')))]);
  };
  CD.sys('planeGet').then(draw).catch(() => {}); return box;
};
CD.planeBoard = () => CD.try(async () => {
  const date = CD.iso(); const [off, free, late, snaps] = await Promise.all([CD.sys('planeOff', { date }), CD.sys('planeFree', { date }), CD.sys('planeLate', { date }), CD.sys('planeSnapshots', { date })]);
  const body = h('div', { style: { display: 'grid', gap: '14px', minWidth: '320px' } });
  const sec = (title, kids) => h('.card.inset', { style: { padding: '10px', display: 'grid', gap: '6px' } }, h('b', title), ...kids);
  const offKids = off.map((o) => { const picks = {}; const rows = o.options.map((r) => { const sel = h('select.in', h('option', { value: '' }, '—'), ...r.options.map((x) => h('option', { value: x.id }, x.name))); picks[r.id] = sel; return h('.row', h('span', `${r.time} ${r.patient}`), h('.sp'), sel); });
    const all = h('select.in', h('option', { value: '' }, 'تحديد الكل → معالج'), ...(o.options[0] ? o.options[0].options : []).map((x) => h('option', { value: x.id }, x.name))); all.onchange = () => { for (const s of Object.values(picks)) s.value = all.value; };
    const go = () => CD.try(async () => { const by = {}; for (const [id, s] of Object.entries(picks)) if (s.value) (by[s.value] = by[s.value] || []).push(Number(id)); for (const [to, ids] of Object.entries(by)) await CD.sys('planeReassign', { ids, toTherapistId: Number(to) }); CD.toast(t('saved')); });
    return h('div', { style: { display: 'grid', gap: '6px' } }, h('b', `اليوم المعالج ${o.name} في إجازة`), all, ...rows, h('button.btn.pri', { onclick: go }, 'نقل المرضى'));
  });
  body.append(sec('إجازات المعالجين', offKids.length ? offKids : [h('small.dim', '—')]),
    sec('الأوقات الفارغة', free.map((f) => h('.row.wrap', h('b', f.name), ...f.gaps.map((g) => h('span.pill', `${g.start}–${g.end}`))))),
    sec('سجل التأخير (دائم)', late.length ? late.map((l) => h('div', { style: { background: '#FFF4C2', padding: '4px 8px', borderRadius: '8px' } }, l.text)) : [h('small.dim', '—')]),
    sec('لقطات اليوم (كما كان قبل التغيير)', snaps.map((s) => h('button.btn', { onclick: async () => { const x = await CD.sys('planeSnapshot', { id: s.id }); CD.dialog({ title: new Date(s.ts).toLocaleTimeString() + ' · ' + (s.reason || ''), cls: 'sm', body: h('div', { style: { display: 'grid', gap: '4px' } }, h('small.dim', x.data.hours ? `${x.data.hours.open}–${x.data.hours.close}` : ''), ...x.data.rows.map((r) => h('.row', h('b', r.time), h('span', r.patient), h('.sp'), h('small.dim', `${r.therapist || ''} · ${r.status}${r.late ? ' · +' + r.late + 'د' : ''}`)))) }); } }, `${new Date(s.ts).toLocaleTimeString()} · ${s.reason || ''}`))));
  CD.dialog({ title: t('pl.board'), body });
});
})();
