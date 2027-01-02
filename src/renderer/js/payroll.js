'use strict';
/* Payroll page: one cycle (25th -> 24th by default), a table of people with their net pay, and a panel that explains every figure of the selected person. */
(() => {
const { h, t, ic } = CD;
CD.addDict({
  'nav.payroll': 'الرواتب', 'err.CYCLE_CLOSED': 'هذه الدورة مغلقة. أعد فتحها لتعديلها.', 'pay.it.overtime': 'وقت إضافي', 'pay.it.bonus': 'مكافأة', 'pay.it.deduction': 'خصم', 'pay.it.advance': 'سلفة', 'pay.title': 'الرواتب', 'pay.cycle': 'دورة {m}', 'pay.range': 'من {a} إلى {b}', 'pay.open': 'مفتوحة', 'pay.closed': 'مغلقة', 'pay.close': 'إغلاق الدورة', 'pay.reopen': 'إعادة فتح',
  'pay.closeAsk': 'إغلاق دورة {m}؟ تُجمَّد كل الأرقام ولا يمكن تعديل الإضافات أو الإجازات بعدها (يمكنك إعادة فتحها).', 'pay.closedDone': 'أُغلقت الدورة', 'pay.reopenAsk': 'إعادة فتح دورة {m}؟ ستُحسب الأرقام من جديد.',
  'pay.net': 'صافي الرواتب', 'pay.adds': 'إضافات', 'pay.cuts': 'خصومات', 'pay.people': 'الموظفون', 'pay.noBase': '{n} بلا راتب أساسي',
  'pay.col.name': 'الاسم', 'pay.col.base': 'الأساسي', 'pay.col.adds': 'إضافات', 'pay.col.cuts': 'خصومات', 'pay.col.net': 'الصافي', 'pay.count': '{n} موظف', 'pay.none': 'لا يوجد موظفون. أضف معالجين أو أطباء من الإعدادات أولاً.',
  'pay.pick': 'اختر موظفاً لترى كيف حُسب راتبه', 'pay.formula': 'الأساسي + الإضافات − الخصومات = الصافي', 'pay.setBase': 'حدد الراتب الأساسي', 'pay.warn.no_attendance': 'لا توجد أي بصمة أو حضور مسجّل لهذا الموظف في الدورة، لذلك لم تُخصم أيام الغياب.', 'pay.warn.no_base': 'لم يُحدَّد راتب أساسي لهذا الموظف.', 'pay.warn.negative': 'الخصومات أكبر من المستحق.',
  'pay.l.base': 'الراتب الأساسي', 'pay.l.base.full': 'عن الدورة كاملة', 'pay.l.base.part': '{a} من {b} يوم دوام (بدأ/انتهى خلال الدورة)', 'pay.l.overtime': 'عمل إضافي', 'pay.l.bonus': 'مكافآت', 'pay.l.absent': 'غياب بلا إجازة', 'pay.l.absent.d': '{n} يوم × {r}',
  'pay.l.unpaid_leave': 'إجازة بدون راتب', 'pay.l.late': 'تأخير عن الدوام', 'pay.l.late.d': '{n} دقيقة (بعد سماح {g} دقائق)', 'pay.l.short': 'فترات دوام لم يحضرها', 'pay.l.short.d': '{n} دقيقة', 'pay.l.deduction': 'خصومات أخرى', 'pay.l.advance': 'سلف', 'pay.l.rounding': 'تقريب', 'pay.l.rounding.d': 'إلى أقرب {s}',
  'pay.add.overtime': 'إضافة وقت إضافي', 'pay.add.bonus': 'إضافة مكافأة', 'pay.add.deduction': 'إضافة خصم', 'pay.add.advance': 'تسجيل سلفة', 'pay.leave': 'تسجيل إجازة', 'pay.setup': 'الراتب والتعيين', 'pay.policy': 'قواعد الاحتساب', 'pay.slip': 'طباعة كشف الراتب',
  'pay.f.date': 'التاريخ', 'pay.f.amount': 'المبلغ', 'pay.f.hours': 'عدد الساعات', 'pay.f.note': 'ملاحظة', 'pay.f.amountOrHours': 'أدخل المبلغ، أو الساعات ليُحسب المبلغ تلقائياً', 'pay.f.hint': '≈ {n} (الساعة × {m})', 'pay.f.base': 'الراتب الأساسي الشهري', 'pay.f.hire': 'تاريخ المباشرة', 'pay.f.end': 'تاريخ ترك العمل', 'pay.f.from': 'من', 'pay.f.to': 'إلى (اختياري)', 'pay.f.type': 'النوع',
  'pay.leave.paid': 'إجازة مدفوعة', 'pay.leave.unpaid': 'إجازة بدون راتب', 'pay.items': 'الحركات المسجلة', 'pay.noItems': 'لا إضافات أو خصومات يدوية في هذه الدورة.', 'pay.days': 'أيام تحتاج انتباه', 'pay.saved': 'تم الحفظ', 'pay.deleted': 'حُذفت الحركة',
  'pay.d.absent': 'غياب', 'pay.d.late': 'تأخر {n} د', 'pay.d.short': 'نقص فترة {n} د', 'pay.d.paid_leave': 'إجازة مدفوعة', 'pay.d.unpaid_leave': 'إجازة بدون راتب', 'pay.info.extra': 'عمل بعد الدوام {n} دقيقة — أضفه كوقت إضافي إن كان معتمداً.',
  'pay.p.cycleStart': 'يوم بدء الدورة', 'pay.p.graceMin': 'سماح التأخير (دقائق)', 'pay.p.lateMode': 'خصم التأخير', 'pay.p.lateMode.minute': 'بالدقيقة', 'pay.p.lateMode.none': 'بلا خصم', 'pay.p.absentDeduct': 'خصم أيام الغياب بلا إجازة', 'pay.p.dayBasis': 'أساس سعر اليوم', 'pay.p.dayBasis.workdays': 'أيام الدوام في الدورة', 'pay.p.dayBasis.30': '30 يوماً ثابتة',
  'pay.p.overtimeMultiplier': 'معامل الوقت الإضافي', 'pay.p.round': 'تقريب الصافي إلى', 'pay.p.hint': 'تُطبَّق على الدورات المفتوحة. الدورات المغلقة تبقى كما أُغلقت.', 'pay.err.cycle closed': 'الدورة مغلقة. أعد فتحها أولاً.', 'pay.nodevices': 'لا يوجد جهاز بصمة. أضف جهازاً من الإعدادات › البصمة.',
  'pay.ctx.open': 'عرض التفاصيل', 'pay.prev': 'الدورة السابقة', 'pay.next': 'الدورة التالية', 'pay.today': 'الدورة الحالية', 'pay.kind.therapist': 'معالج', 'pay.kind.doctor': 'طبيب', 'pay.loadErr': 'تعذّر تحميل الرواتب', 'pay.retry': 'إعادة المحاولة',
}, {
  'nav.payroll': 'Payroll', 'err.CYCLE_CLOSED': 'This cycle is closed. Reopen it to change it.', 'pay.it.overtime': 'Overtime', 'pay.it.bonus': 'Bonus', 'pay.it.deduction': 'Deduction', 'pay.it.advance': 'Advance', 'pay.title': 'Payroll', 'pay.cycle': '{m} cycle', 'pay.range': '{a} to {b}', 'pay.open': 'Open', 'pay.closed': 'Closed', 'pay.close': 'Close cycle', 'pay.reopen': 'Reopen',
  'pay.closeAsk': 'Close the {m} cycle? Every figure is frozen and adjustments or leave can no longer be edited (you can reopen it).', 'pay.closedDone': 'Cycle closed', 'pay.reopenAsk': 'Reopen the {m} cycle? Figures will be calculated again.',
  'pay.net': 'Net payroll', 'pay.adds': 'Additions', 'pay.cuts': 'Deductions', 'pay.people': 'People', 'pay.noBase': '{n} without a base salary',
  'pay.col.name': 'Name', 'pay.col.base': 'Base', 'pay.col.adds': 'Additions', 'pay.col.cuts': 'Deductions', 'pay.col.net': 'Net', 'pay.count': '{n} people', 'pay.none': 'No staff yet. Add therapists or doctors in Settings first.',
  'pay.pick': 'Pick a person to see how their pay was worked out', 'pay.formula': 'Base + additions − deductions = net', 'pay.setBase': 'Set base salary', 'pay.warn.no_attendance': 'No attendance is recorded for this person in the cycle, so absent days were not deducted.', 'pay.warn.no_base': 'No base salary is set for this person.', 'pay.warn.negative': 'Deductions are larger than what is owed.',
  'pay.l.base': 'Base salary', 'pay.l.base.full': 'Full cycle', 'pay.l.base.part': '{a} of {b} working days (joined or left during the cycle)', 'pay.l.overtime': 'Overtime', 'pay.l.bonus': 'Bonuses', 'pay.l.absent': 'Absent without leave', 'pay.l.absent.d': '{n} days × {r}',
  'pay.l.unpaid_leave': 'Unpaid leave', 'pay.l.late': 'Late arrivals', 'pay.l.late.d': '{n} minutes (after {g} minutes grace)', 'pay.l.short': 'Missed shifts', 'pay.l.short.d': '{n} minutes', 'pay.l.deduction': 'Other deductions', 'pay.l.advance': 'Advances', 'pay.l.rounding': 'Rounding', 'pay.l.rounding.d': 'to the nearest {s}',
  'pay.add.overtime': 'Add overtime', 'pay.add.bonus': 'Add bonus', 'pay.add.deduction': 'Add deduction', 'pay.add.advance': 'Record advance', 'pay.leave': 'Record leave', 'pay.setup': 'Salary and hiring', 'pay.policy': 'Calculation rules', 'pay.slip': 'Print pay slip',
  'pay.f.date': 'Date', 'pay.f.amount': 'Amount', 'pay.f.hours': 'Hours', 'pay.f.note': 'Note', 'pay.f.amountOrHours': 'Enter an amount, or hours to have the amount calculated', 'pay.f.hint': '≈ {n} (hourly rate × {m})', 'pay.f.base': 'Monthly base salary', 'pay.f.hire': 'Start date', 'pay.f.end': 'Leaving date', 'pay.f.from': 'From', 'pay.f.to': 'To (optional)', 'pay.f.type': 'Type',
  'pay.leave.paid': 'Paid leave', 'pay.leave.unpaid': 'Unpaid leave', 'pay.items': 'Recorded entries', 'pay.noItems': 'No manual additions or deductions in this cycle.', 'pay.days': 'Days that need attention', 'pay.saved': 'Saved', 'pay.deleted': 'Entry removed',
  'pay.d.absent': 'Absent', 'pay.d.late': 'Late {n} min', 'pay.d.short': 'Short by {n} min', 'pay.d.paid_leave': 'Paid leave', 'pay.d.unpaid_leave': 'Unpaid leave', 'pay.info.extra': 'Stayed {n} minutes after hours — add it as overtime if approved.',
  'pay.p.cycleStart': 'Cycle starts on day', 'pay.p.graceMin': 'Late grace (minutes)', 'pay.p.lateMode': 'Late deduction', 'pay.p.lateMode.minute': 'Per minute', 'pay.p.lateMode.none': 'None', 'pay.p.absentDeduct': 'Deduct days absent without leave', 'pay.p.dayBasis': 'Day rate based on', 'pay.p.dayBasis.workdays': 'Working days in the cycle', 'pay.p.dayBasis.30': 'Fixed 30 days',
  'pay.p.overtimeMultiplier': 'Overtime multiplier', 'pay.p.round': 'Round net pay to', 'pay.p.hint': 'Applies to open cycles. Closed cycles keep what they were closed with.', 'pay.err.cycle closed': 'The cycle is closed. Reopen it first.', 'pay.nodevices': 'No fingerprint device yet. Add one in Settings › Fingerprint.',
  'pay.ctx.open': 'Show details', 'pay.prev': 'Previous cycle', 'pay.next': 'Next cycle', 'pay.today': 'Current cycle', 'pay.kind.therapist': 'Therapist', 'pay.kind.doctor': 'Doctor', 'pay.loadErr': 'Could not load payroll', 'pay.retry': 'Try again',
});
const pad = (n) => String(n).padStart(2, '0');
const N = (v) => (Number(v) || 0).toLocaleString('en-US');
const ymNow = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthName = (ym) => new Date(ym + '-01T12:00').toLocaleDateString(CD.lang === 'en' ? 'en' : 'ar-IQ-u-nu-latn', { month: 'long', year: 'numeric' });
const dshort = (iso) => new Date(iso + 'T12:00').toLocaleDateString(CD.lang === 'en' ? 'en-GB' : 'ar-IQ-u-nu-latn', { day: 'numeric', month: 'short' });
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const field = (label, el, hint) => h('label.fld', h('span', label), el, hint || null);
const numIn = (v = '', ph = '') => h('input.in', { type: 'text', inputmode: 'decimal', dir: 'ltr', value: v === null ? '' : String(v), placeholder: ph });
const dateIn = (v) => h('input.in', { type: 'date', dir: 'ltr', value: v || '' });
const num = (el) => { const s = CD.nd(el.value.trim()).replace(/[, ]/g, ''); return s === '' ? null : Number(s); };

// ----- the explanation lines of one person -----
function lineText(l) {
  const money = (n) => N(n);
  switch (l.key) {
    case 'base': return l.fullWork && l.effWork === l.fullWork || (!l.fullWork && l.effDays === l.cycleDays) ? t('pay.l.base.full') : t('pay.l.base.part', { a: l.fullWork ? l.effWork : l.effDays, b: l.fullWork || l.cycleDays });
    case 'absent': case 'unpaid_leave': return t('pay.l.absent.d', { n: l.days, r: money(l.dayRate) });
    case 'late': return t('pay.l.late.d', { n: l.minutes, g: l.grace });
    case 'short': return t('pay.l.short.d', { n: l.minutes });
    case 'rounding': return t('pay.l.rounding.d', { s: N(l.step) });
    default: return l.items ? l.items.map((i) => `${dshort(i.date)}${i.hours ? ` · ${i.hours}h` : ''}${i.note ? ` · ${i.note}` : ''}`).join('  |  ') : '';
  }
}
const dayText = (d) => (d.status === 'absent' ? t('pay.d.absent') : d.status === 'paid_leave' ? t('pay.d.paid_leave') : d.status === 'unpaid_leave' ? t('pay.d.unpaid_leave') : d.late ? t('pay.d.late', { n: d.late }) : d.miss ? t('pay.d.short', { n: d.miss }) : '');

CD.views.payroll = async (root) => {
  const can = CD.can('payroll.edit'), canClose = CD.can('payroll.close'); let ym = ymNow(); let M = null; let sel = null; let q = '';
  const kpis = h('.grid.g4.pay-kpi'), tbl = h('.card.pay-tbl'), side = h('.card.pay-side'), head = h('.row.wrap.pay-head');
  const reload = async () => { try { M = await CD.call('payrollMonth', { ym }); } catch (e) { M = null; CD.mount(tbl, h('.pay-empty', h('b', t('pay.loadErr')), h('small.dim', String(e.message || e)), h('button.btn', { onclick: reload }, ic('refresh', 's'), t('pay.retry')))); return; } draw(); };
  const find = () => (M && sel ? M.rows.find((r) => r.kind === sel.kind && r.id === sel.id) : null);
  const run = (fn) => CD.try(async () => { await fn(); await reload(); });

  // ---- dialogs ----
  const adjDialog = (kind, row, type, item) => {
    const date = dateIn(item ? item.date : (M.cycle.to < todayISO() ? M.cycle.to : todayISO())); const amount = numIn(item && item.amount != null ? item.amount : ''); const hours = numIn(item && item.hours != null ? item.hours : ''); const note = h('input.in', { value: item ? item.note || '' : '' });
    const hint = h('small.dim'); const upd = () => { const hr = num(hours); hint.textContent = type === 'overtime' && hr ? t('pay.f.hint', { n: N(Math.round(hr * row.hourRate * (M.policy ? M.policy.overtimeMultiplier : 1.5))), m: M.policy ? M.policy.overtimeMultiplier : 1.5 }) : ''; }; hours.oninput = upd;
    const d = CD.dialog({ title: t('pay.add.' + type) + ' — ' + row.name, cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, field(t('pay.f.date'), date), type === 'overtime' ? h('.grid.g2', field(t('pay.f.hours'), hours), field(t('pay.f.amount'), amount)) : field(t('pay.f.amount'), amount), type === 'overtime' ? h('small.dim', t('pay.f.amountOrHours')) : null, hint, field(t('pay.f.note'), note)),
      foot: () => [h('button.btn.pri', { onclick: () => CD.try(async () => { await CD.call('payAdjustSave', { id: item && item.id, kind: row.kind, staff_id: row.id, date: date.value, type, amount: num(amount), hours: num(hours), note: note.value.trim() }); d.close_(); CD.toast(t('pay.saved')); await reload(); }) }, ic('check', 's'), t('save'))] });
    setTimeout(() => (type === 'overtime' ? hours : amount).focus(), 30);
  };
  const leaveDialog = (row) => {
    const from = dateIn(todayISO()); const to = dateIn(''); const type = h('select.in', h('option', { value: 'paid' }, t('pay.leave.paid')), h('option', { value: 'unpaid' }, t('pay.leave.unpaid'))); const note = h('input.in');
    const d = CD.dialog({ title: t('pay.leave') + ' — ' + row.name, cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, h('.grid.g2', field(t('pay.f.from'), from), field(t('pay.f.to'), to)), field(t('pay.f.type'), type), field(t('pay.f.note'), note)),
      foot: () => [h('button.btn.pri', { onclick: () => CD.try(async () => { await CD.call('leaveSave', { kind: row.kind, staff_id: row.id, from: from.value, to: to.value || null, type: type.value, note: note.value.trim() }); d.close_(); CD.toast(t('pay.saved')); await reload(); }) }, ic('check', 's'), t('save'))] });
  };
  const setupDialog = async (row) => {
    const p = await CD.call('staffPayGet', { kind: row.kind, id: row.id }); const base = numIn(p.base || ''); const hire = dateIn(p.hire_date); const end = dateIn(p.end_date);
    const d = CD.dialog({ title: t('pay.setup') + ' — ' + row.name, cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, field(t('pay.f.base') + ' (' + (CD.S.currency || 'IQD') + ')', base), h('.grid.g2', field(t('pay.f.hire'), hire), field(t('pay.f.end'), end))),
      foot: () => [h('button.btn.pri', { onclick: () => CD.try(async () => { await CD.call('staffPaySave', { kind: row.kind, id: row.id, base: num(base) || 0, hire_date: hire.value || null, end_date: end.value || null }); d.close_(); CD.toast(t('pay.saved')); await reload(); }) }, ic('check', 's'), t('save'))] });
    setTimeout(() => base.focus(), 30);
  };
  const policyDialog = async () => {
    const p = await CD.call('payrollPolicy'); const f = { cycleStart: numIn(p.cycleStart), graceMin: numIn(p.graceMin), overtimeMultiplier: numIn(p.overtimeMultiplier), round: numIn(p.round) };
    const lateMode = h('select.in', ['minute', 'none'].map((k) => h('option', { value: k, selected: p.lateMode === k }, t('pay.p.lateMode.' + k)))); const dayBasis = h('select.in', ['workdays', '30'].map((k) => h('option', { value: k, selected: p.dayBasis === k }, t('pay.p.dayBasis.' + k))));
    const absent = h('input', { type: 'checkbox', checked: !!p.absentDeduct });
    const d = CD.dialog({ title: t('pay.policy'), cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, h('.grid.g2', field(t('pay.p.cycleStart'), f.cycleStart), field(t('pay.p.graceMin'), f.graceMin)), h('.grid.g2', field(t('pay.p.lateMode'), lateMode), field(t('pay.p.dayBasis'), dayBasis)), h('.grid.g2', field(t('pay.p.overtimeMultiplier'), f.overtimeMultiplier), field(t('pay.p.round'), f.round)), h('label.chk.row', absent, t('pay.p.absentDeduct')), h('small.dim', t('pay.p.hint'))),
      foot: () => [h('button.btn.pri', { onclick: () => CD.try(async () => { await CD.call('savePayrollPolicy', { patch: { cycleStart: num(f.cycleStart), graceMin: num(f.graceMin), overtimeMultiplier: num(f.overtimeMultiplier), round: num(f.round), lateMode: lateMode.value, dayBasis: dayBasis.value, absentDeduct: absent.checked } }); d.close_(); CD.toast(t('pay.saved')); await reload(); }) }, ic('check', 's'), t('save'))] });
  };
  const slip = (r) => CD.try(async () => {
    const row = (a, b, c) => `<tr><td>${a}</td><td style="color:#666">${b || ''}</td><td style="text-align:end">${c}</td></tr>`; const cur = M.currency;
    const html = `<html dir="${CD.lang === 'en' ? 'ltr' : 'rtl'}"><body style="font-family:Cairo,Tahoma,sans-serif;padding:24px;max-width:560px"><h2 style="margin:0">${(CD.S.clinic && CD.S.clinic.name) || 'CareDesk'}</h2><p style="margin:2px 0 14px;color:#666">${t('pay.cycle', { m: monthName(ym) })} · ${t('pay.range', { a: M.cycle.from, b: M.cycle.to })}</p><h3>${r.name}</h3><table style="width:100%;border-collapse:collapse" cellpadding="6">${r.lines.map((l) => `<tr style="border-top:1px solid #ddd"><td>${t('pay.l.' + l.key)}</td><td style="color:#666;font-size:12px">${lineText(l)}</td><td style="text-align:end">${l.sign < 0 ? '−' : '+'} ${N(l.amount)}</td></tr>`).join('')}<tr style="border-top:2px solid #000;font-weight:700"><td>${t('pay.col.net')}</td><td></td><td style="text-align:end">${N(r.totals.net)} ${cur}</td></tr></table></body></html>`; void row;
    await CD.sys('print', { html, silent: false });
  });

  // ---- drawing ----
  const kpi = (label, value, tone, sub) => h('.card.stat' + (tone ? '.' + tone : ''), h('small', label), h('b', value), sub ? h('small.dim', sub) : null);
  const drawHead = () => {
    const closed = M && M.closed; const cyc = M ? M.cycle : { from: '', to: '' };
    CD.mount(head, h('button.btn.ico.sm.flat', { 'data-tip': t('pay.prev'), onclick: () => { ym = shift(ym, -1); reload(); } }, ic('right', 's')), h('div.pay-cyc', h('b', t('pay.cycle', { m: monthName(ym) })), h('small.dim', t('pay.range', { a: dshort(cyc.from || todayISO()), b: dshort(cyc.to || todayISO()) }))),
      h('button.btn.ico.sm.flat', { 'data-tip': t('pay.next'), onclick: () => { ym = shift(ym, 1); reload(); } }, ic('left', 's')), ym !== ymNow() ? h('button.btn.sm.flat', { onclick: () => { ym = ymNow(); reload(); } }, t('pay.today')) : null,
      h('span.pill' + (closed ? '' : '.ok'), t(closed ? 'pay.closed' : 'pay.open')), h('.sp'), can ? h('button.btn.ico.flat', { 'data-tip': t('pay.policy'), onclick: policyDialog, html: ic('settings') }) : null,
      canClose && M ? (closed ? h('button.btn', { onclick: async () => { if (await CD.confirm(t('pay.reopenAsk', { m: monthName(ym) }))) run(() => CD.call('payrollReopen', { ym })); } }, t('pay.reopen')) : h('button.btn.pri', { onclick: async () => { if (await CD.confirm(t('pay.closeAsk', { m: monthName(ym) }), { ok: t('pay.close') })) run(async () => { await CD.call('payrollClose', { ym }); CD.toast(t('pay.closedDone')); }); } }, ic('lock', 's'), t('pay.close'))) : null);
  };
  const drawTable = () => {
    if (!M) return;
    const rows = M.rows.filter((r) => !q || r.name.includes(q)); const noBase = M.rows.filter((r) => r.warnings.includes('no_base')).length;
    CD.mount(kpis, kpi(t('pay.net'), CD.money(M.totals.net), 'big'), kpi(t('pay.adds'), CD.money(M.totals.additions)), kpi(t('pay.cuts'), CD.money(M.totals.deductions), M.totals.deductions ? 'bad' : ''), kpi(t('pay.people'), String(M.rows.length), noBase ? 'warn' : '', noBase ? t('pay.noBase', { n: noBase }) : null));
    if (!M.rows.length) return CD.mount(tbl, h('.pay-empty', h('span.dim', t('pay.none'))));
    const th = (k, cls) => h('th', { class: cls || '' }, t('pay.col.' + k));
    const body = rows.map((r) => {
      const adds = r.totals.additions - (r.lines.find((l) => l.key === 'base') || { amount: 0 }).amount; const tr = h('tr.pay-r' + (sel && sel.kind === r.kind && sel.id === r.id ? '.on' : ''), { tabindex: 0, 'aria-selected': sel && sel.kind === r.kind && sel.id === r.id ? 'true' : 'false', onclick: () => { sel = { kind: r.kind, id: r.id }; draw(); }, onkeydown: (e) => { if (e.key === 'Enter') { sel = { kind: r.kind, id: r.id }; draw(); } } },
        h('td', h('b', r.name), h('small.dim', ' ' + t('pay.kind.' + r.kind)), r.warnings.length ? h('span.pill.warn', { 'data-tip': r.warnings.map((w) => t('pay.warn.' + w)).join(' ') }, ic('warn', 's')) : null), h('td.num', r.base ? N(r.base) : '—'), h('td.num', adds ? '+' + N(adds) : '—'), h('td.num', r.totals.deductions ? '−' + N(r.totals.deductions) : '—'), h('td.num.net', N(r.totals.net)));
      CD.onCtx(tr, () => [{ icon: 'eye', label: t('pay.ctx.open'), onclick: () => { sel = { kind: r.kind, id: r.id }; draw(); } }, can && !M.closed && { sep: true }, can && !M.closed && { icon: 'plus', label: t('pay.add.overtime'), onclick: () => adjDialog(r.kind, r, 'overtime') }, can && !M.closed && { icon: 'plus', label: t('pay.add.bonus'), onclick: () => adjDialog(r.kind, r, 'bonus') }, can && !M.closed && { icon: 'minus', label: t('pay.add.deduction'), onclick: () => adjDialog(r.kind, r, 'deduction') }, can && !M.closed && { icon: 'minus', label: t('pay.add.advance'), onclick: () => adjDialog(r.kind, r, 'advance') }, can && !M.closed && { icon: 'calendar', label: t('pay.leave'), onclick: () => leaveDialog(r) }, can && { icon: 'pencil', label: t('pay.setup'), onclick: () => setupDialog(r) }, { icon: 'printer', label: t('pay.slip'), onclick: () => slip(r) }]);
      return tr;
    });
    CD.mount(tbl, h('.row.pay-bar', h('input.in.pay-q', { type: 'search', placeholder: t('search'), value: q, oninput: (e) => { q = e.target.value.trim(); drawTable(); } })), h('.pay-scroll', h('table.tbl', h('thead', h('tr', th('name'), th('base', 'num'), th('adds', 'num'), th('cuts', 'num'), th('net', 'num'))), h('tbody', body))), h('small.dim.pay-count', { role: 'status' }, t('pay.count', { n: rows.length })));
  };
  const drawSide = () => {
    const r = find(); if (!r) return CD.mount(side, h('.pay-empty', h('span.dim', t('pay.pick'))));
    const closed = M.closed; const adds = r.totals.additions; const cuts = r.totals.deductions;
    const lines = r.lines.map((l) => h('.pay-l', h('div', h('b', t('pay.l.' + l.key)), lineText(l) ? h('small.dim', lineText(l)) : null), h('span.num' + (l.sign < 0 ? '.neg' : ''), (l.sign < 0 ? '−' : '+') + N(l.amount))));
    const attention = r.days.filter((d) => ['absent', 'late', 'short', 'paid_leave', 'unpaid_leave'].includes(d.status));
    const adj = r.items.map((i) => h('.pay-l', h('div', h('b', t('pay.it.' + i.type)), h('small.dim', `${dshort(i.date)}${i.hours ? ' · ' + i.hours + 'h' : ''}${i.note ? ' · ' + i.note : ''}`)), h('span.num', N(i.amount)), can && !closed ? h('button.btn.ico.sm.flat', { 'aria-label': t('delete'), onclick: () => run(async () => { await CD.call('payAdjustDelete', { id: i.id }); CD.toast(t('pay.deleted')); }), html: ic('trash', 's') }) : null));
    CD.mount(side, h('.row', h('h2.h2', r.name), h('span.pill', t('pay.kind.' + r.kind)), h('.sp'), h('button.btn.ico.sm.flat', { 'data-tip': t('pay.slip'), onclick: () => slip(r), html: ic('printer', 's') })),
      r.warnings.includes('no_base') ? h('.pay-warn', h('span', t('pay.warn.no_base')), can ? h('button.btn.sm', { onclick: () => setupDialog(r) }, t('pay.setBase')) : null) : null, r.warnings.includes('negative') ? h('.pay-warn', t('pay.warn.negative')) : null,
      h('.pay-eq', h('div', h('small.dim', t('pay.col.base')), h('b', N((r.lines.find((l) => l.key === 'base') || { amount: 0 }).amount))), h('i', '+'), h('div', h('small.dim', t('pay.col.adds')), h('b', N(adds - ((r.lines.find((l) => l.key === 'base') || { amount: 0 }).amount)))), h('i', '−'), h('div', h('small.dim', t('pay.col.cuts')), h('b', N(cuts))), h('i', '='), h('div.net', h('small.dim', t('pay.col.net')), h('b', N(r.totals.net)))),
      h('.pay-lines', lines),
      r.info && r.info.extraMin >= 30 ? h('small.dim', t('pay.info.extra', { n: r.info.extraMin })) : null,
      can && !closed ? h('.row.wrap.pay-act', ...['overtime', 'bonus', 'deduction', 'advance'].map((k) => h('button.btn.sm', { onclick: () => adjDialog(r.kind, r, k) }, ic(k === 'overtime' || k === 'bonus' ? 'plus' : 'minus', 's'), t('pay.add.' + k))), h('button.btn.sm', { onclick: () => leaveDialog(r) }, ic('calendar', 's'), t('pay.leave')), h('button.btn.sm.flat', { onclick: () => setupDialog(r) }, ic('pencil', 's'), t('pay.setup'))) : (can ? h('.row.wrap.pay-act', h('button.btn.sm.flat', { onclick: () => setupDialog(r) }, ic('pencil', 's'), t('pay.setup'))) : null),
      h('div', h('b', t('pay.items')), adj.length ? h('.pay-lines', adj) : h('small.dim', t('pay.noItems'))),
      attention.length ? h('div', h('b', t('pay.days')), h('.pay-lines', attention.map((d) => h('.pay-l', h('span', dshort(d.date)), h('small.dim', dayText(d)))))) : null);
  };
  const draw = () => { drawHead(); drawTable(); drawSide(); };
  root.classList.add('pay'); CD.mount(root, h('.hd', h('h1.h1', t('pay.title'))), head, kpis, h('.pay-wrap', tbl, side));
  await reload();
};
})();
