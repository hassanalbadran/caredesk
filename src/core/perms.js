'use strict';
// Staff permissions, grouped the way the app is laid out: one group per section / tab.
// The same catalogue feeds the permission editor (Settings > staff), the service dispatcher and the upgrade of older accounts.
const { ROLE_PERMS } = require('./defaults');

// [key, Arabic label, English label]
const GROUPS = [
  { id: 'sessions', icon: 'calendar', ar: 'الجلسات (اليوم والتقويم)', en: 'Sessions (Today and Calendar)', items: [
    ['today.view', 'فتح تبويب اليوم', 'Open the Today tab'], ['calendar.view', 'فتح تبويب التقويم', 'Open the Calendar tab'],
    ['sessions.add', 'حجز جلسات', 'Book sessions'], ['sessions.attend', 'تسجيل الحضور وتشغيل المؤقت', 'Mark attendance and run timers'],
    ['sessions.edit', 'تعديل الجلسة (المعالج، الجهاز، النوع، الملاحظة)', 'Edit a session (therapist, device, type, note)'], ['sessions.move', 'نقل وتأجيل المواعيد', 'Move and reschedule sessions'],
    ['sessions.cancel', 'حذف (إلغاء) جلسة', 'Delete (cancel) a session'], ['calendar.closures', 'غلق ساعات وإضافة عطل', 'Block hours and add holidays']] },
  { id: 'doctor', icon: 'steth', ar: 'حجوزات الطبيب', en: 'Doctor bookings', items: [
    ['doctor.view', 'فتح تبويب الطبيب', 'Open the Doctor tab'], ['doctor.add', 'حجز موعد', 'Book an appointment'], ['doctor.status', 'تغيير حالة المراجع (وصل، دخل، خرج)', 'Change status (arrived, in, out)'],
    ['doctor.edit', 'تعديل الموعد وترتيب الدور', 'Edit appointments and queue order'], ['doctor.archive', 'أرشفة موعد', 'Archive an appointment'], ['doctor.delete', 'حذف موعد نهائياً', 'Delete an appointment']] },
  { id: 'patients', icon: 'users', ar: 'ملفات المرضى', en: 'Patient files', items: [
    ['patients.view', 'صفحة المرضى (قائمة كل المرضى)', 'Patients page (the full list)'], ['patients.add', 'إضافة مريض', 'Add a patient'], ['patients.edit', 'تعديل بيانات المريض', 'Edit patient details'],
    ['patients.state', 'انقطاع وأرشفة واسترجاع', 'Drop, archive and restore'], ['patients.tags', 'ملاحظات المريض (الوسوم) اليدوية', 'Manual patient tags'], ['patients.delete', 'حذف ودمج الملفات', 'Delete and merge files']] },
  { id: 'wa', icon: 'chat', ar: 'واتساب', en: 'WhatsApp', items: [
    ['wa.view', 'فتح تبويب واتساب', 'Open the WhatsApp tab'], ['wa.send', 'إرسال الرسائل والتذكيرات', 'Send messages and reminders']] },
  { id: 'tools', icon: 'tools', ar: 'الأدوات', en: 'Tools', items: [
    ['tools.stats', 'الإحصائيات', 'Statistics'], ['tools.absent', 'متابعة الغائبين', 'Absence follow-up'], ['tools.calls', 'المقسم والمكالمات', 'Phone calls'], ['tools.rating', 'روابط التقييم', 'Rating links']] },
  { id: 'staff', icon: 'check', ar: 'الكادر والدوام', en: 'Staff and attendance', items: [
    ['staff.view', 'فتح صفحة الكادر', 'Open the Staff page'], ['staff.attend', 'تسجيل حضور وانصراف الكادر', 'Check staff in and out']] },
  { id: 'payroll', icon: 'wallet', ar: 'الرواتب', en: 'Payroll', items: [
    ['payroll.view', 'رؤية الرواتب', 'See payroll'], ['payroll.edit', 'تعديل الرواتب والإضافات والإجازات', 'Edit salaries, extras and leave'], ['payroll.close', 'إغلاق الشهر وإعادة فتحه', 'Close and reopen a month']] },
  { id: 'history', icon: 'refresh', ar: 'السجل', en: 'Journal', items: [['history.view', 'رؤية سجل كل العمليات', 'See the journal of all actions']] },
  { id: 'settings', icon: 'settings', ar: 'الإعدادات', en: 'Settings', items: [
    ['settings.look', 'المظهر واللغة', 'Appearance and language'], ['settings.alerts', 'التنبيهات', 'Alerts'], ['settings.clinic', 'العيادة (الأنواع، الأجهزة، المعالجون، الأطباء)', 'Clinic (types, devices, therapists, doctors)'],
    ['settings.system', 'الطباعة والرسائل والربط', 'Printing, messages and connections'], ['settings.staff', 'الموظفون وصلاحياتهم', 'Staff accounts and permissions'], ['settings.backup', 'النسخ الاحتياطي والاسترجاع', 'Backup and restore'],
    ['settings.data', 'استيراد وتصدير المرضى', 'Import and export patients'], ['settings.diag', 'الفحص والتشخيص', 'Diagnostics']] },
  { id: 'general', icon: 'shield', ar: 'عام', en: 'General', items: [['money.view', 'رؤية الأسعار والمبالغ', 'See prices and amounts'], ['print', 'الطباعة', 'Printing']] }
];
const ALL = GROUPS.flatMap((g) => g.items.map((i) => i[0]));

// an action only works when the page it lives on is open to the person (any one of the listed keys)
const NEEDS = {
  'sessions.add': ['today.view', 'calendar.view'], 'sessions.attend': ['today.view', 'calendar.view'], 'sessions.edit': ['today.view', 'calendar.view'], 'sessions.move': ['today.view', 'calendar.view'], 'sessions.cancel': ['today.view', 'calendar.view'],
  'calendar.closures': ['calendar.view'], 'doctor.add': ['doctor.view'], 'doctor.status': ['doctor.view'], 'doctor.edit': ['doctor.view'], 'doctor.archive': ['doctor.view'], 'doctor.delete': ['doctor.view'],
  'staff.attend': ['staff.view'], 'payroll.edit': ['payroll.view'], 'payroll.close': ['payroll.view']
};
const prune = (keys) => { const s = new Set(keys); return ALL.filter((k) => s.has(k) && (!NEEDS[k] || NEEDS[k].some((n) => s.has(n)))); };

const SECRETARY = ['today.view', 'calendar.view', 'sessions.add', 'sessions.attend', 'sessions.edit', 'sessions.move', 'calendar.closures', 'doctor.view', 'doctor.add', 'doctor.status', 'doctor.edit', 'doctor.archive',
  'patients.view', 'patients.add', 'patients.edit', 'patients.state', 'patients.tags', 'wa.view', 'wa.send', 'tools.absent', 'tools.calls', 'tools.rating', 'settings.look', 'print'];
const NOT_SUPERVISOR = ['settings.system', 'settings.staff', 'settings.backup', 'settings.data', 'settings.diag', 'payroll.edit', 'payroll.close'];
// ready-made starting points; the manager then ticks or unticks freely. ("Full manager" is the admin role, not a preset.)
const PRESETS = [
  { id: 'secretary', ar: 'سكرتير', en: 'Secretary', perms: SECRETARY },
  { id: 'sessions', ar: 'سكرتير جلسات', en: 'Sessions secretary', perms: ['today.view', 'calendar.view', 'sessions.add', 'sessions.attend', 'sessions.edit', 'sessions.move', 'patients.add', 'patients.edit', 'settings.look', 'print'] },
  { id: 'doctor', ar: 'حجوزات الطبيب فقط', en: 'Doctor bookings only', perms: ['doctor.view', 'doctor.add', 'doctor.status', 'doctor.edit', 'settings.look', 'print'] },
  { id: 'supervisor', ar: 'مسؤول', en: 'Supervisor', perms: ALL.filter((k) => !NOT_SUPERVISOR.includes(k)) },
  { id: 'viewer', ar: 'مشاهدة فقط', en: 'View only', perms: ['today.view', 'calendar.view', 'doctor.view'] }
];

// ---- accounts saved by older versions (a flat list of broad names) ----
function upgrade(old) {
  const h = (k) => old.includes(k), out = [], add = (...k) => out.push(...k), tools = h('use_tools');
  if (h('view_today')) add('today.view', 'doctor.view', 'wa.view');
  if (h('view_today') && tools) add('patients.view');
  if (h('view_calendar')) add('calendar.view');
  if (h('view_calendar') && tools) add('staff.view'); // the tool pages need the tools permission
  if (h('mark_attendance')) add('sessions.attend', 'doctor.status', 'staff.attend');
  if (h('add_patient')) add('patients.add', 'sessions.add', 'doctor.add');
  if (h('edit_patient')) add('patients.edit', 'patients.state', 'sessions.add', 'sessions.edit', 'sessions.move', 'doctor.edit', 'doctor.archive');
  if (h('delete_patient')) add('patients.delete', 'doctor.delete');
  if (h('cancel_session')) add('sessions.cancel');
  if (h('reschedule')) add('sessions.move', 'calendar.closures');
  if (h('view_stats')) add('tools.stats', 'tools.absent');
  if (tools) add('wa.send', 'tools.calls', 'tools.rating', 'tools.absent');
  if (h('manual_tags')) add('patients.tags');
  if (h('view_payroll')) add('payroll.view');
  if (h('manage_payroll')) add('payroll.edit', 'payroll.close');
  if (h('view_audit')) add('history.view');
  if (h('manage_settings')) add('settings.clinic', 'settings.system');
  for (const [from, to] of [['settings_look', 'settings.look'], ['alert_settings', 'settings.alerts'], ['manage_staff', 'settings.staff'], ['backup', 'settings.backup'], ['import_export', 'settings.data'], ['diagnostics', 'settings.diag'], ['view_income', 'money.view'], ['print', 'print']]) if (h(from)) add(to);
  return prune(out);
}
// the same list in the old names, for a PC of the centre still on an older version: a name is given only when every part of it is allowed (never wider)
const OLD = {
  view_today: ['today.view', 'doctor.view', 'wa.view'], view_calendar: ['calendar.view', 'staff.view'], mark_attendance: ['sessions.attend', 'doctor.status', 'staff.attend'], add_patient: ['patients.add', 'sessions.add', 'doctor.add'],
  edit_patient: ['patients.edit', 'patients.state', 'sessions.add', 'sessions.edit', 'sessions.move', 'doctor.edit', 'doctor.archive'], delete_patient: ['patients.delete', 'doctor.delete'], cancel_session: ['sessions.cancel'],
  reschedule: ['sessions.move', 'calendar.closures'], view_stats: ['tools.stats', 'tools.absent'], use_tools: ['patients.view', 'wa.send', 'tools.calls', 'tools.rating', 'tools.absent'], manual_tags: ['patients.tags'],
  view_payroll: ['payroll.view'], manage_payroll: ['payroll.edit', 'payroll.close'], view_audit: ['history.view'], manage_settings: ['settings.clinic', 'settings.system'], settings_look: ['settings.look'], alert_settings: ['settings.alerts'],
  manage_staff: ['settings.staff'], backup: ['settings.backup'], import_export: ['settings.data'], diagnostics: ['settings.diag'], view_income: ['money.view']
};
const downgrade = (keys) => Object.keys(OLD).filter((o) => OLD[o].every((k) => keys.includes(k)));
// 'v2' marks a list written by this editor: it is taken exactly as saved, an empty one means "nothing"
const isNew = (list) => list.includes('v2');
const effective = (list) => (isNew(list) ? prune(list) : upgrade(list.length ? list : ROLE_PERMS.secretary));
const store = (list) => { if (!isNew(list)) return list; const keys = prune(list); return [...new Set(['v2', ...keys, ...downgrade(keys)])]; };

// ---- which permission each service method needs ----
// a string = that key; an array = any one of them; a function returns a list whose every entry must be satisfied
const SES = ['today.view', 'calendar.view'];
const PATIENT_READ = [...SES, 'doctor.view', 'patients.view', 'wa.view', 'staff.view', 'patients.add', 'patients.edit'];
const PLAN = ['sessions.add', 'sessions.edit', 'sessions.move', 'patients.add', 'patients.edit'];
const ALERT_KEYS = ['alertPersistTherapy', 'alertPersistDoctor', 'alertPersistLate', 'autoCheckinTherapyOnAssign'];
const LOOK_KEYS = ['lang', 'theme', 'fontScale', 'autoFit', 'fontPack', 'fontUi', 'fontHead', 'customCursor', 'reduceMotion', 'sounds'];
const SYSTEM_KEYS = ['printer', 'receipt', 'msg', 'sessionLine', 'eclinic', 'ratingApi', 'ratingBase', 'scanEnabled', 'scanGlobal', 'callApi', 'microsip', 'link', 'zkDevices', 'autoUpdate', 'updateChannel', 'backgroundOnMinimize', 'backgroundOnClose'];
const RULES = {};
const rule = (need, names) => { for (const n of names.split(' ')) RULES[n] = need; };
rule(PATIENT_READ, 'getPatient searchPatients patientHints patientNext matchPatient lookupPatients similarPatients receiptData scanLookup callerLookup');
rule([...SES, 'patients.view'], 'listNotifications resolveNotification resolveAllNotifications patientList patientListCounts');
rule(SES, 'listBookings listTimers lateAlerts conflictAlerts listClosures compactionPreview phoneDay');
rule([...SES, ...PLAN], 'dayConflicts');
rule(PLAN, 'previewPlan slotCheck daySlots suggestTime planFromExamples planFromClass planFromPattern rememberPattern patternList sessionMinutes');
rule([...SES, ...PLAN, 'doctor.view'], 'dayLoad dayLoads dayHours');
rule('calendar.view', 'homeMonth monthCalendar typePage deviceDay');
rule('calendar.closures', 'addHoliday removeHoliday addBlock removeBlock');
rule('sessions.add', 'addBooking addSessionToday');
rule('sessions.attend', 'setAttendance markArrived noShow startTimer cancelTimer restartTimer setTimerMinutes finishSession');
rule('sessions.move', 'moveBooking moveSession pullToToday retimePatient compactionApply resolveConflicts');
rule('sessions.cancel', 'cancelBooking');
rule('patients.state', 'dropPatient archivePatient restorePatient setMaintenance');
rule('patients.tags', 'setPatientTags');
rule('patients.delete', 'deletePatient mergePatients mergeDuplicates duplicateGroups ignoreDuplicates');
rule('doctor.view', 'listDoctorAppts');
rule(['doctor.view', 'sessions.add', 'patients.add'], 'getDoctorAppt listCcAlerts'); // call-centre requests: each person sees only their kind (service._trim)
rule(['doctor.add', 'doctor.edit', 'sessions.add', 'patients.add'], 'setCcAlert');
rule('doctor.view', 'doctorApptPatient');
rule('doctor.add', 'addDoctorAppt');
rule('doctor.edit', 'updateDoctorAppt moveDoctorAppt setDoctorApptSeq');
rule('doctor.status', 'setDoctorApptStatus');
rule('doctor.delete', 'deleteDoctorAppt');
rule(['wa.view', 'wa.send'], 'dayReminders doctorReminders reminderList');
rule('wa.send', 'setWaStatus markDoctorReminder reminderUpcoming');
rule(['wa.send', 'tools.calls'], 'callScript');
rule('tools.rating', 'createRatingLinks');
rule('tools.stats', 'managerStats');
rule(['tools.stats', ...SES], 'dayStats'); // the counters at the top of the Today tab
rule(['tools.absent', 'tools.stats'], 'absentees');
rule('staff.view', 'staffList staffDay staffMonth');
rule('staff.attend', 'staffCheck');
rule('payroll.view', 'payrollPolicy staffPayGet payrollCycle payrollStaff payrollMonth');
rule('payroll.edit', 'savePayrollPolicy staffPaySave payAdjustSave payAdjustDelete leaveSave leaveDelete');
rule('payroll.close', 'payrollClose payrollReopen');
rule('history.view', 'listAudit historyMonth historyDay');
rule('settings.look', 'saveLook');
rule('settings.alerts', 'saveAlertSettings');
rule('settings.clinic', 'saveCatalog deleteCatalog listTagRules saveTagRule deleteTagRule applyTagRules resetTags resetNotifications resetAutomation');
rule('settings.staff', 'saveSecretary bioList bioLink bioUnlink bioOwner bioIngest bioUnknown bioReplay');
rule('settings.data', 'importPatients exportPatients');
RULES.savePatient = (a) => [a.patient && a.patient.id ? 'patients.edit' : 'patients.add', ...(a.bookings && a.bookings.length ? ['sessions.add'] : []), ...(a.bookings && a.replaceFuture ? ['sessions.move'] : [])];
RULES.updateBooking = (a, svc) => { // changing the day / hour is a move, changing anything else is an edit
  const b = (a.id && svc.db.get('SELECT date,time,device_id d,therapist_id th,type_id ty,note FROM bookings WHERE id=?', a.id)) || {}, chg = (v, old) => v !== undefined && (v ?? null) !== (old ?? null);
  const move = (a.date && a.date !== b.date) || (a.time && a.time !== b.time), edit = chg(a.deviceId, b.d) || chg(a.therapistId, b.th) || chg(a.typeId, b.ty) || chg(a.note, b.note);
  return [...(move ? ['sessions.move'] : []), ...(edit || !move ? ['sessions.edit'] : [])];
};
RULES.updateBookings = () => ['sessions.edit'];
// a call-centre session request is closed by whoever books it; a doctor appointment is archived only with that permission
RULES.archiveDoctorAppt = (a, svc) => ((svc.db.get('SELECT kind FROM doctor_appointments WHERE id=?', a.id ?? 0) || {}).kind === 'therapy' ? [['doctor.archive', 'sessions.add']] : ['doctor.archive']);
RULES.saveSettings = (a) => {
  const keys = Object.keys(a.patch || {}), rest = keys.filter((k) => !ALERT_KEYS.includes(k));
  if (keys.length && !rest.length) return ['settings.alerts'];
  const need = rest.map((k) => (LOOK_KEYS.includes(k) ? ['settings.look', 'settings.clinic', 'settings.system'] : SYSTEM_KEYS.includes(k) ? 'settings.system' : 'settings.clinic'));
  return need.length ? need : ['settings.clinic'];
};
// open to every signed-in person (their output is trimmed by the service where needed)
const OPEN = new Set(['getSettings', 'getCatalog', 'listDoctors', 'loginSecretary', 'sweep', 'permSpec']);
// screens poll these on their own: someone without the permission simply gets nothing
const SOFT = {
  listCcAlerts: () => [], listDoctorAppts: () => [], conflictAlerts: () => [], lateAlerts: () => [], listNotifications: () => [], duplicateGroups: () => [], patternList: () => [],
  listTimers: (svc) => ({ running: [], waiting: [], now: svc.now() })
};

// null = allowed, otherwise the key that is missing
function missing(method, args, svc, has) {
  if (OPEN.has(method)) return null;
  const r = RULES[method]; if (!r) return 'unlisted'; // a method nobody listed is closed to everyone but the full manager
  const list = typeof r === 'function' ? r(args, svc) : [r];
  for (const need of list) if (!(Array.isArray(need) ? need : [need]).some(has)) return Array.isArray(need) ? need[0] : need;
  return null;
}
// ---- desktop commands (main process) that need a permission too ----
const SYS_NEED = {
  exportBackup: 'settings.backup', importBackup: 'settings.backup', importPick: 'settings.data', importRun: 'settings.data', exportPatients: 'settings.data', signOut: 'settings.system',
  print: 'print', whatsapp: 'wa.send', ratingApi: 'tools.rating', eclinicQuery: ['patients.add', 'patients.edit'],
  zkStatus: ['settings.staff', 'settings.system'], zkScan: ['settings.staff', 'settings.system'], zkTest: ['settings.staff', 'settings.system'], zkSaveDevices: ['settings.staff', 'settings.system'], zkPull: ['settings.staff', 'settings.system'],
  zkUsers: ['settings.staff', 'settings.system'], zkCollector: ['settings.staff', 'settings.system'], zkEnrollStart: ['settings.staff', 'settings.system'], zkEnrollCancel: ['settings.staff', 'settings.system']
};
for (const n of 'apiStatus apiSet apiKeyCreate apiKeyDelete scanStatus scanSet scanTest linkSet syncRoleSet replStart replOff replReset remoteAssist msSet msPick msInstallHook msTest phoneStatus phoneSet phonePin eclinicProbe eclinicAutoMap'.split(' ')) SYS_NEED[n] = 'settings.system';
function sysMissing(name, args, has) {
  const need = name === 'diagnose' ? (args && args.fix ? 'settings.diag' : null) : name === 'autostart' ? (args && args.on !== undefined ? 'settings.system' : null) : SYS_NEED[name];
  return !need || (Array.isArray(need) ? need : [need]).some(has) ? null : Array.isArray(need) ? need[0] : need;
}
module.exports = { SYS_NEED, sysMissing, GROUPS, ALL, NEEDS, PRESETS, RULES, OPEN, SOFT, SES, ALERT_KEYS, LOOK_KEYS, upgrade, downgrade, effective, store, prune, missing };
