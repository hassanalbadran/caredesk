'use strict';
const day = (on, open = '09:00', close = '17:00') => ({ on, open, close });
const DEFAULTS = {
  lang: 'ar',
  theme: 'system',            // system | light | dark | sand | ocean
  customCursor: true,
  reduceMotion: false,
  fontScale: 1,               // whole-interface size (browser-style zoom), 0.7 .. 1.6
  fontPack: 'classic',        // classic | zain | editorial | custom (font + theme bundles)
  fontUi: '', fontHead: '',   // font families chosen from <data>/fonts when fontPack is custom
  autoFit: true,              // also shrink the interface automatically on small / high-DPI screens
  countryCode: '964',
  currency: 'IQD',
  slotStep: 15,
  // Working hours per weekday (0=Sunday .. 6=Saturday). Friday differs by default (closed).
  hours: { 0: day(true), 1: day(true), 2: day(true), 3: day(true), 4: day(true), 5: day(false, '09:00', '13:00'), 6: day(true) },
  holidays: [],               // [{date, reason}] whole days the centre is closed
  blocks: [],                 // [{id, date, from, to, reason}] time ranges nobody can be booked into
  // Absence handling
  alertPersistTherapy: true,  // call-centre session requests stay on screen until acknowledged (else a normal 3 s toast)
  alertPersistDoctor: false,  // call-centre doctor bookings stay on screen
  alertPersistLate: true,     // late-patient urgent card stays on screen
  scanEnabled: true,          // barcode scans (keyboard-wedge) open the floating patient card
  scanGlobal: false,          // also listen while CareDesk is in the background (needs the optional rustcatch module)
  autoCheckinTherapyOnAssign: true, // assigning a therapist to a THERAPY session of today marks the patient as arrived (doctor visits are never affected; off = the secretary marks attendance by hand)
  maintenancePerMonth: 1,     // a patient set to maintenance (إدامة) keeps this many visits per month (1 or 2)
  lateAlertMin: 30,           // a booked patient who has not arrived this many minutes after the start gets an urgent alert
  absenceWarnAfter: 3,        // consecutive missed sessions => flagged as "dropped-out risk" (منقطع)
  absenceRemoveAfter: 5,      // consecutive missed sessions => remove future bookings
  lateTagPolicy: 'late_slots',// patients with tag effect 'late_slots' get late slots automatically
  backgroundOnMinimize: false, // minimise to tray and keep running
  backgroundOnClose: false,
  doctorQueue: { blankSlots: 3 }, // empty numbered rows kept at the top of each doctor's daily queue
  link: { enabled: false }, // CareDesk Link (hub connection) — default OFF until the owner turns it on
  callApi: { enabled: false, port: 3850, lan: false }, // call-centre HTTP API (keys are kept apart from settings)
  microsip: { enabled: false, path: '', port: 3848, prefix: '' }, // softphone link (Settings > Integrations)
  autoUpdate: true,           // download new versions in the background and install them when the app is closed
  updateChannel: 'stable',    // 'stable' | 'all' (also test/nightly versions); per PC, never synced
  sounds: true,
  autoTags: true,             // laggard / committed tags are given automatically (manual tags are never touched)
  laggardMisses: 2,           // misses within the last 8 sessions => laggard
  committedStreak: 6,         // consecutive attended sessions => committed
  timerWarnMin: 2,
  payroll: {},                // payroll policy overrides (cycleStart, graceMin, lateMode, absentDeduct, dayBasis, overtimeMultiplier, round)
  zkDevices: [],              // ZKTeco devices of this centre [{ id, name, ip, port, commKey }]
  sessionPatterns: [],        // recent drag-and-drop session patterns (max 12)
  ratingApi: { enabled: false, base: '', token: '' },
  ratingBase: '',             // public rating-form base URL (set when the form is published)
  reminderGapMin: 15,         // buffer shown next to times in reminder lists
  clinic: { name: '', logo: '', doctors: [], phones: [], socials: [] },
  eclinic: { enabled: false, path: '', table: '', map: {} },
  printer: { name: '', paper: 'A5', customW: 80, customH: 200 },
  receipt: null,              // layout filled by receipt designer (null => built-in default)
  msg: {
    ar: {
      reminder: 'مرحباً {title} {name}،\nهذه رسالة تذكيرية لكم بموعد جلساتكم القادمة والتي ستكون كالآتي:\n{sessions}\n\n{clinic}',
      call: 'هلا والله {title} {name}، شلونك؟ شلون صحتك وشخبارك؟ نتمنى تكون زين وبخير إن شاء الله. بس حبينا نتطمن عليك ونذكرك بموعد جلستك الجاية، يوم {date} الساعة {time}. نتشرف بيك دايماً.',
      dayReminder: 'مرحبًا {title} {name}، نتواصل معك لتذكيرك بموعد جلستك العلاجية القادمة وهو كالآتي: جلسة {sessionType} بتاريخ {date} عند الساعة {time}. يرجى حضوركم قبل موعدها بنصف ساعة، مع تمنياتنا لكم بالشفاء العاجل.\n{clinic}',
      doctorVisit: 'مرحباً {title} {name}،\nنذكّركم بموعدكم عند {doctor} يوم {date}{atTime}، ورقم دوركم {seq}.\nمع تمنياتنا لكم بالشفاء العاجل.\n{clinic}',
      titleM: 'السيد', titleF: 'السيدة'
    },
    en: {
      reminder: 'Hello {title} {name},\nThis is a reminder of your upcoming sessions:\n{sessions}\n\n{clinic}',
      call: 'Hello {title} {name}, how are you doing? We just wanted to check on you and remind you of your next session on {date} at {time}. We look forward to seeing you.',
      dayReminder: 'Hello {title} {name}, a reminder of your upcoming session: {sessionType} on {date} at {time}. Please arrive 30 minutes early.\n{clinic}',
      doctorVisit: 'Hello {title} {name},\nA reminder of your appointment with {doctor} on {date}{atTime}. Your number in the queue is {seq}.\n{clinic}',
      titleM: 'Mr.', titleF: 'Ms.'
    }
  },
  sessionLine: '- {type}: {date} — {time}'
};
const DEFAULT_TAGS = [
  { name: 'منقطع', name_en: 'Dropped-out risk', tone: 'neg', effect: 'dropout', system: 1, color: '#c0504d' },
  { name: 'غائب', name_en: 'Absent', tone: 'neg', effect: 'absent', system: 1, color: '#8a8a8a', mode: 'auto' },
  { name: 'متلكئ', name_en: 'Often late', tone: 'neg', effect: 'late_slots', system: 1, color: '#d89b3c' },
  { name: 'ملتزم', name_en: 'Committed', tone: 'pos', effect: 'committed', system: 1, color: '#2f9e6b' },
  { name: 'VIP', name_en: 'VIP', tone: 'pos', effect: 'vip', system: 1, color: '#4a7fb5' },
  { name: 'إدامة', name_en: 'Maintenance', tone: 'pos', effect: 'maintenance', system: 1, color: '#7b6bb5' }
];
const ROLES = ['secretary', 'admin']; // legacy 'manager'/'god' are migrated to 'admin'
const PERMS = ['view_today', 'mark_attendance', 'add_patient', 'edit_patient', 'delete_patient', 'view_calendar', 'view_stats', 'use_tools', 'print', 'view_income', 'reschedule', 'cancel_session', 'settings_look', 'manage_settings', 'manage_staff', 'backup', 'import_export', 'diagnostics', 'view_audit', 'view_payroll', 'manage_payroll', 'manual_tags', 'alert_settings'];
const ROLE_PERMS = {
  secretary: ['view_today', 'mark_attendance', 'add_patient', 'edit_patient', 'reschedule', 'view_calendar', 'use_tools', 'print', 'settings_look', 'manual_tags'],
  admin: PERMS,
  manager: PERMS, god: PERMS // legacy aliases (kept so old data/tokens still resolve)
};
module.exports = { DEFAULTS, DEFAULT_TAGS, ROLES, PERMS, ROLE_PERMS };
