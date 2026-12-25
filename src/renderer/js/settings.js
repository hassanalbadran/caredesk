'use strict';
(() => {
const { h, t, ic } = CD;
CD.addDict({ 'rs.tags': 'ترسيت الأوسمة', 'rs.tagsQ': 'يزيل كل الوسوم عن كل المراجعين ويبدأ العدّ من اليوم كأنهم بلا أوسمة.', 'rs.tags1': 'تُحذف الوسوم اليدوية والتلقائية لكل المراجعين.', 'rs.tags2': 'القواعد التلقائية تحسب من جلسات اليوم فصاعدًا فقط، فلا يعود الغياب القديم.', 'rs.tagsDone': 'أُزيلت {n} وسوم', 'rs.notif': 'ترسيت الإشعارات', 'rs.notifQ': 'يغلق كل تنبيهات الكول سنتر المعلّقة ويعيد حالات التذكير إلى (لم يُرسل).', 'rs.notif1': 'تُغلق بطاقات الكول سنتر المعلّقة.', 'rs.notif2': 'تُمسح علامات (تم الإرسال) على الجلسات.', 'rs.notifDone': 'أُغلق {a} تنبيه، وأُعيد ضبط {w} تذكير', 'rs.sys': 'ترسيت النظام', 'rs.sysQ': 'يعيد إعدادات الأتمتة إلى الافتراضي: القواعد والعتبات ومدة التنبيه ونصوص الرسائل.', 'rs.sys1': 'لا يُمسّ المراجعون ولا الجلسات ولا ملف العيادة ولا ساعات العمل.', 'rs.sys2': 'تعود قواعد الوسوم والعتبات والرسائل للقيم الافتراضية.' }, { 'rs.tags': 'Reset tags', 'rs.tagsQ': 'Removes every tag from every patient and starts counting from today as if nobody had tags.', 'rs.tags1': 'Manual and automatic tags are deleted for all patients.', 'rs.tags2': 'Automatic rules only count sessions from today on, so old absences do not come back.', 'rs.tagsDone': '{n} tags removed', 'rs.notif': 'Reset notifications', 'rs.notifQ': 'Closes all pending call-centre alerts and sets reminder markers back to not sent.', 'rs.notif1': 'Pending call-centre cards are closed.', 'rs.notif2': 'Sent markers on sessions are cleared.', 'rs.notifDone': '{a} alerts closed, {w} reminders reset', 'rs.sys': 'Reset system', 'rs.sysQ': 'Restores the automation settings to their defaults: rules, thresholds, alert time and message texts.', 'rs.sys1': 'Patients, sessions, the clinic profile and working hours are not touched.', 'rs.sys2': 'Tag rules, thresholds and messages go back to the defaults.' });
CD.addDict({ 'mp.title': 'زيارات الإدامة في الشهر', 'mp.n1': 'زيارة واحدة', 'mp.n2': 'زيارتان', 'mp.help': 'عند وسم المراجع بـ«إدامة» تُنقل جلساته المتبقية إلى هذا العدد من الزيارات شهرياً.', 'lt.min': 'تنبيه عاجل لتأخر المراجع (دقيقة)', 'lt.minHelp': 'إذا لم يصل المراجع المحجوز خلال هذه المدة بعد موعده يظهر تنبيه عاجل للسكرتير.' }, { 'lt.min': 'Urgent late-patient alert (minutes)', 'lt.minHelp': 'If a booked patient has not arrived this long after the start, the secretary gets an urgent alert.' });
CD.addDict({ 'tr.title': 'قواعد الوسوم التلقائية', 'tr.help': 'يضع النظام الوسم تلقائيًا عندما تتحقق الشروط ويزيله عندما لا تتحقق. تعمل القواعد عند فتح البرنامج وكل ساعة. لا تلمس الوسوم اليدوية فقط، والمراجع الملتزم لا يحصل على وسم سلبي تلقائي.', 'tr.tag': 'الوسم', 'tr.logic': 'الشروط', 'tr.or': 'أي شرط (أو)', 'tr.and': 'كل الشروط (و)', 'tr.enabled': 'مفعّلة', 'tr.addCond': 'إضافة شرط', 'tr.add': 'قاعدة جديدة', 'tr.apply': 'تطبيق القواعد الآن', 'tr.applied': 'تم تطبيق القواعد، التغييرات: {n}', 'tr.missed': 'عدد الجلسات الفائتة (آخر 8 جلسات) ≥', 'tr.absent': 'أيام متتالية بلا حضور ≥', 'tr.noReply': 'تذكيرات أُرسلت بلا رد (للجلسات الفائتة) ≥', 'tr.noNotify': 'جلسات فائتة لم يُرسل لها تذكير ≥' }, { 'tr.title': 'Automatic tag rules', 'tr.help': 'The tag is applied automatically when the conditions hold and removed when they stop holding. Rules run when the app opens and every hour. Manual-only tags are never touched, and a committed patient never gets an automatic negative tag.', 'tr.tag': 'Tag', 'tr.logic': 'Conditions', 'tr.or': 'Any (OR)', 'tr.and': 'All (AND)', 'tr.enabled': 'Enabled', 'tr.addCond': 'Add condition', 'tr.add': 'New rule', 'tr.apply': 'Apply rules now', 'tr.applied': 'Rules applied, changes: {n}', 'tr.missed': 'Missed sessions (last 8) ≥', 'tr.absent': 'Consecutive days without attending ≥', 'tr.noReply': 'Reminders sent with no reply (missed sessions) ≥', 'tr.noNotify': 'Missed sessions with no reminder sent ≥' });
CD.addDict({ 'gr.builtin': 'مجموعة مدمجة، أيامها ثابتة وتُوزَّع الجلسات تلقائيًا عليها' }, { 'gr.builtin': 'Built-in group, its days are fixed and sessions are scheduled on them automatically' });
CD.addDict({ 'sc.title': 'ماسح الباركود', 'sc.help': 'مرّر باركود المراجع بالماسح فتظهر بطاقة صغيرة فوق كل النوافذ: الاسم وأقرب جلسة اليوم وأزرار سريعة. لا تأخذ البطاقة التركيز ولا تظهر إذا كنت تكتب داخل حقل في البرنامج. تُغلق بـ Esc أو زر الإغلاق أو بعد ثوانٍ.', 'sc.on': 'تفعيل ماسح الباركود', 'sc.global': 'العمل والبرنامج في الخلفية (التقاط لوحة المفاتيح على مستوى النظام)', 'sc.globalHelp': 'يحتاج الوحدة الاختيارية rustcatch وهي تلتقط ضغطات المفاتيح في كل البرامج، لذلك تبقى مطفأة افتراضيًا. من دونها يعمل الماسح والبرنامج هو النافذة النشطة فقط.', 'sc.avail': 'الوحدة الاختيارية متوفرة', 'sc.unavail': 'الوحدة الاختيارية غير مثبتة على هذا الجهاز', 'sc.last': 'آخر مسح: {c}', 'sc.test': 'تجربة البطاقة' }, { 'sc.title': 'Barcode scanner', 'sc.help': 'Scan a patient barcode and a small card appears above all windows: name, nearest session today and quick buttons. It never takes focus and stays hidden while you type in a CareDesk field. Close it with Esc, the close button, or wait a few seconds.', 'sc.on': 'Enable barcode scanner', 'sc.global': 'Work while the app is in the background (system-wide key capture)', 'sc.globalHelp': 'Needs the optional rustcatch module, which captures keystrokes in every app, so it is off by default. Without it the scanner works only while CareDesk is the active window.', 'sc.avail': 'Optional module available', 'sc.unavail': 'Optional module is not installed on this PC', 'sc.last': 'Last scan: {c}', 'sc.test': 'Try the card' });
CD.addDict({ 'msgDoctor': 'تذكير مراجعي الطبيب', 'msgDoctorVars': 'المتغيرات: {name} {title} {doctor} {date} {atTime} {seq} {clinic}', 'al.sx.title': 'الإشعارات الدائمة والحضور', 'al.sx.help': 'الإشعار الدائم يبقى على الشاشة حتى يُغلق. المعطَّل يظهر ثلاث ثوانٍ فقط ويبقى في قائمة الإشعارات العلوية.', 'al.sx.therapy': 'حجز جلسة من الكول سنتر دائم', 'al.sx.doctor': 'حجز طبيب من الكول سنتر دائم', 'al.sx.late': 'تأخر المراجع دائم', 'al.sx.assign': 'تسجيل الحضور التلقائي للجلسات العلاجية عند توكيل معالج', 'al.sx.assignHelp': 'عند توكيل معالج لجلسة علاجية اليوم يُسجَّل المراجع حاضرًا، ويصبح استقباله مسؤولية المعالج. عند الإيقاف يسجّل السكرتير الحضور يدويًا من قائمة اليوم أو من بطاقة الجلسة. زيارات الطبيب لا تتأثر أبدًا: حضورها يدوي دائمًا.', 'p.alert_settings': 'تعديل إعدادات الإشعارات والحضور', 'tg.mode': 'طريقة الإضافة', 'tg.both': 'كلاهما', 'tg.manualOnly': 'يدوي فقط', 'tg.autoOnly': 'تلقائي فقط', 'p.manual_tags': 'إضافة/إزالة الوسوم يدويًا', 'pd.manual_tags': 'السماح بإضافة الوسوم أو إزالتها من المراجع يدويًا. الوسوم التلقائية فقط لا يمكن تغييرها يدويًا.' }, { 'msgDoctor': 'Doctor visit reminder', 'msgDoctorVars': 'Variables: {name} {title} {doctor} {date} {atTime} {seq} {clinic}', 'al.sx.title': 'Persistent alerts & attendance', 'al.sx.help': 'A persistent alert stays on screen until dismissed. A disabled one shows for 3 seconds and stays in the top notification list.', 'al.sx.therapy': 'Call-centre session booking is persistent', 'al.sx.doctor': 'Call-centre doctor booking is persistent', 'al.sx.late': 'Late patient is persistent', 'al.sx.assign': 'Auto-mark attendance for therapy sessions when a therapist is assigned', 'al.sx.assignHelp': "Assigning a therapist to today's session marks the patient as arrived, and receiving him becomes the therapist's job. When off, attendance stays manual by the secretary.", 'p.alert_settings': 'Edit alert & attendance settings', 'tg.mode': 'How it is applied', 'tg.both': 'Both', 'tg.manualOnly': 'Manual only', 'tg.autoOnly': 'Automatic only', 'p.manual_tags': 'Add/remove tags by hand', 'pd.manual_tags': 'Allows adding or removing patient tags by hand. Automatic-only tags can never be changed by hand.' });
CD.addDict({ 'msgDay': 'تذكير جلسة اليوم (من الكالندر)', 'msgDayVars': 'المتغيرات: {name} {title} {sessionType} {date} {time} {clinic} {therapist}' }, { 'msgDay': 'Day reminder (from the calendar)', 'msgDayVars': 'Variables: {name} {title} {sessionType} {date} {time} {clinic} {therapist}' });
CD.addDict({
  'set.repl': 'المزامنة السحابية', 'set.replSub': 'ربط المركز عبر CareDesk Link ومزامنة كل الحاسبات',
  'rp.help': 'الحاسبة الأولى (الرئيسية) تكون «المصدر» فترفع كل بياناتها مرة واحدة. بقية الحاسبات تنضم وتستورد كل شيء. بعدها أي تغيير على أي حاسبة يظهر على الباقي خلال ثوانٍ، وإن كانت حاسبة مطفأة تلحق بالباقي عند تشغيلها. يلزم تفعيل الربط السحابي أولاً.',
  'rp.on': 'المزامنة تعمل', 'rp.off': 'المزامنة متوقفة', 'rp.role.source': 'هذا الجهاز هو المصدر', 'rp.role.join': 'منضم', 'rp.pending': 'تغييرات بانتظار الإرسال', 'rp.link': 'الاتصال بالسحابة', 'rp.linkOn': 'متصل', 'rp.linkOff': 'غير متصل',
  'rp.lost': 'تم إيقاف المزامنة من جهاز آخر (أو مُسحت نسخة المركز). بيانات هذا الجهاز محفوظة كما هي.',
  'rp.src': 'هذا الجهاز هو الأساس: ارفع بياناته', 'rp.join': 'انضمام: استورد بيانات المركز',
  'rp.srcQ': 'سيرفع هذا الجهاز كل بياناته (مرضى، حجوزات، معالجون، سكرتارية، إعدادات) كنسخة المركز، وتأخذها بقية الحاسبات. تأكد أن هذا الجهاز هو الذي يحوي أحدث وأكمل البيانات. متابعة؟',
  'rp.joinQ': 'سيتم استبدال كل بيانات هذا الجهاز ببيانات المركز القادمة من السحابة (مع حفظ نسخة احتياطية من بياناتك الحالية قبل ذلك)، ثم يعاد تشغيل البرنامج. إذا كان على هذا الجهاز بيانات غير موجودة في المركز فاجعل هذا الجهاز هو المصدر بدلاً من ذلك. متابعة؟',
  'rp.stopBtn': 'إيقاف المزامنة على هذا الجهاز', 'rp.stopQ': 'سيتوقف هذا الجهاز عن الإرسال والاستقبال وتبقى بياناته كما هي. متابعة؟',
  'rp.resetBtn': 'مسح نسخة المركز من السحابة', 'rp.resetQ': 'سيتم مسح نسخة المركز من السحابة وإيقاف المزامنة على كل الحاسبات (تبقى بيانات كل حاسبة عندها). استخدمه للبدء من جديد فقط. متابعة؟',
  'rp.started': 'بدأت المزامنة', 'rp.importing': 'جارٍ استيراد بيانات المركز…', 'rp.done': 'اكتمل الاستيراد. سيُعاد تشغيل البرنامج الآن.', 'rp.applied': 'وصلت تغييرات من حاسبة أخرى',
  'rp.LINK_OFFLINE': 'فعّل الربط السحابي وانتظر حتى يظهر «متصل» ثم أعد المحاولة.', 'rp.ALREADY_INIT': 'رُفعت بيانات المركز من حاسبة أخرى. استخدم «انضمام» على هذا الجهاز.', 'rp.NOT_INIT': 'لم تُرفع بيانات المركز بعد. شغّل «المصدر» على الحاسبة الرئيسية أولاً.',
  'rp.HUB_TIMEOUT': 'لم يرد الخادم. تأكد من الاتصال وأعد المحاولة.', 'rp.REPL_ALREADY_ON': 'المزامنة تعمل بالفعل.', 'rp.ERR': 'تعذر تنفيذ العملية.',
}, {
  'mp.title': 'Maintenance visits per month', 'mp.n1': 'One visit', 'mp.n2': 'Two visits', 'mp.help': 'When a patient gets the Maintenance label, their remaining sessions are moved to this many visits per month.',
  'set.repl': 'Cloud sync', 'set.replSub': 'Connect the centre through CareDesk Link and sync every PC',
  'rp.help': 'The first (main) PC is the “source” and uploads all its data once. The other PCs join and import everything. After that every change on any PC appears on the others within seconds, and a PC that was off catches up when it starts. Cloud link must be on first.',
  'rp.on': 'Sync is on', 'rp.off': 'Sync is off', 'rp.role.source': 'This PC is the source', 'rp.role.join': 'Joined', 'rp.pending': 'changes waiting to send', 'rp.link': 'Cloud connection', 'rp.linkOn': 'connected', 'rp.linkOff': 'not connected',
  'rp.lost': 'Sync was stopped from another PC (or the centre copy was cleared). This PC keeps its data as it is.',
  'rp.src': 'This PC is the main one: upload its data', 'rp.join': 'Join: import the centre data',
  'rp.srcQ': 'This PC will upload all its data (patients, bookings, therapists, staff, settings) as the centre copy and the other PCs will take it. Make sure this PC holds the newest, most complete data. Continue?',
  'rp.joinQ': 'All data on this PC will be replaced with the centre data from the cloud (your current data is backed up first) and the app restarts. If this PC holds data that the centre does not have, make it the source instead. Continue?',
  'rp.stopBtn': 'Stop sync on this PC', 'rp.stopQ': 'This PC stops sending and receiving; its data stays as it is. Continue?',
  'rp.resetBtn': 'Clear the centre copy in the cloud', 'rp.resetQ': 'The centre copy in the cloud is deleted and sync stops on every PC (each PC keeps its own data). Use only to start over. Continue?',
  'rp.started': 'Sync started', 'rp.importing': 'Importing the centre data…', 'rp.done': 'Import finished. The app restarts now.', 'rp.applied': 'Changes arrived from another PC',
  'rp.LINK_OFFLINE': 'Turn on the cloud link and wait for “connected”, then try again.', 'rp.ALREADY_INIT': 'The centre data was already uploaded from another PC. Use “Join” on this PC.', 'rp.NOT_INIT': 'The centre data has not been uploaded yet. Run “source” on the main PC first.',
  'rp.HUB_TIMEOUT': 'The server did not answer. Check the connection and try again.', 'rp.REPL_ALREADY_ON': 'Sync is already on.', 'rp.ERR': 'The operation failed.',
});
CD.addDict({
  'sch.title': 'الدوام الأسبوعي',
  'h.dur': 'كم تستغرق جلسة واحدة على الجهاز. النظام يحجز هذه المدة كاملة ولا يضع مريضين فوق بعض.', 'h.perDay': 'كم جلسة يحق للمريض الواحد في اليوم نفسه (مثلاً 2 = جلستان بنفس اليوم). فارغ = جلسة واحدة.', 'h.minGap': 'الوقت الذي يُترك بين جلستي المريض إذا حُجزت له جلستان في نفس اليوم.',
  'h.gapDays': 'عدد الأيام الفارغة بين زيارة وأخرى. 0 = كل يوم، 1 = يوم بعد يوم، 2 = زيارة كل ثلاثة أيام. تُتجاهل إن حدّدت أيام المجموعة.', 'h.repeatW': '1 = تتكرر الأيام كل أسبوع، 2 = كل أسبوعين. مفيد للمرضى الذين يأتون بالتناوب.', 'h.gdays': 'الأيام الثابتة التي يزور فيها مرضى هذه المجموعة (مثل أحد/ثلاثاء/خميس). النظام يوزّع الجلسات عليها أولاً.',
}, {
  'sch.title': 'Weekly schedule',
  'h.dur': 'How long one session takes on the device. The whole length is reserved; two patients never overlap.', 'h.perDay': 'How many sessions one patient may have on the same day (2 = two sessions in one day). Empty = one.', 'h.minGap': 'Time left between a patient\'s two sessions when he has two on the same day.',
  'h.gapDays': 'Empty days between two visits. 0 = every day, 1 = every other day, 2 = every third day. Ignored when group days are set.', 'h.repeatW': '1 = the days repeat every week, 2 = every two weeks. Useful for patients who come in turns.', 'h.gdays': 'The fixed days this group visits (e.g. Sun/Tue/Thu). The planner uses them first.',
});
CD.addDict({
  'set.title': 'الإعدادات', 'set.general': 'عام والمظهر', 'set.generalSub': 'اللغة، الثيم، المؤشر، الحركة، حجم الخط', 'set.clinic': 'ملف العيادة', 'set.clinicSub': 'الاسم، الشعار، الأطباء، الهواتف، التواصل', 'set.hours': 'ساعات الدوام', 'set.hoursSub': 'لكل يوم أو لجميع الأيام', 'set.catalog': 'الجلسات والأجهزة', 'set.catalogSub': 'أنواع الجلسات ومددها وأسعارها، والأجهزة وربطها بالأنواع', 'set.doctors': 'الأطباء وطابور الحجز', 'set.doctorsSub': 'الاسم، الدوام، العطلة، مدة المراجع، الكشفية، الأسطر الفارغة', 'doc.name': 'الاسم الكامل', 'doc.est': 'مدة المراجع التقديرية (د)', 'doc.fee': 'الكشفية', 'doc.blank': 'الأسطر الفارغة أعلى الطابور', 'doc.blankH': 'عدد الأرقام التي تُترك فارغة قبل أول اسم (مثلاً 3 ← أول اسم يأخذ الرقم 4).', 'set.groups': 'فئات المرضى', 'set.groupsSub': 'فردي (أحد/ثلاثاء/خميس)، زوجي… — أضف وعدّل وسمِّ الأيام', 'set.tags': 'الوسوم والغياب', 'set.tagsSub': 'وسوم المرضى وتأثيرها، ومتى يصبح المريض منقطعاً', 'set.absence': 'قواعد الغياب والانقطاع', 'set.absenceSub': 'متى يصبح المريض منقطعاً أو يُزال',
  'srv.title': 'خادم الحسابات والدعم', 'srv.help': 'رابط لوحة الدعم (Apps Script) لتسجيل الدخول بحساب، تقارير الأخطاء والإشعارات. اتركه فارغاً للعمل بدون حساب.', 'srv.fixed': 'الرابط مضبوط من إعدادات النسخة.',
  'ph.title': 'الربط مع الهاتف (نفس شبكة الواي فاي)', 'ph.help': 'يفتح صفحة على هاتفك لمتابعة جلسات اليوم وتأشير الوصول وبدء الجلسة وإنهائها، بدون إنترنت. افتح الرابط في متصفح الهاتف وأدخل رمز الربط. قد يطلب ويندوز السماح للبرنامج بالشبكة الخاصة.', 'ph.enable': 'تفعيل الربط مع الهاتف', 'ph.pin': 'رمز الربط', 'ph.new': 'رمز جديد (يفصل الأجهزة)', 'ph.url': 'الرابط', 'ph.off': 'الربط متوقف',
  clinicAddr: 'عنوان المركز', 'ap.channel': 'الإصدارات التي تصلك', 'ap.channelH': 'المستقرة: نسخ مجرَّبة فقط. كل الإصدارات: تصلك النسخ التجريبية أيضاً وقد تحوي أخطاء.', 'ap.chStable': 'المستقرة فقط (موصى به)', 'ap.chAll': 'كل الإصدارات، ومنها التجريبية', 'ap.check': 'تحقق الآن', 'ap.autoUp': 'تحديث تلقائي (تنزيل بالخلفية وتثبيت عند الإغلاق)', 'ap.autoUpH': 'يتحقق التطبيق من الإصدارات الجديدة وينزّلها بصمت، ثم يثبّتها عند إغلاقك للتطبيق. بياناتك تُحفظ نسخة منها قبل كل تحديث.', 'set.app': 'التطبيق والنظام', 'set.appSub': 'التشغيل مع ويندوز، الخلفية، الأصوات', 'ap.auto': 'تشغيل التطبيق مع بدء ويندوز', 'ap.autoH': 'يفتح CareDesk تلقائياً (مصغّراً في الخلفية) عند تشغيل الحاسبة.', 'ap.bgMin': 'العمل في الخلفية عند التصغير', 'ap.bgMinH': 'عند التصغير يختفي التطبيق من الشريط ويبقى في منطقة الإشعارات ليستمر المؤقت والتذكيرات.', 'ap.bgClose': 'العمل في الخلفية عند الإغلاق', 'ap.bgCloseH': 'زر الإغلاق (×) يخفي التطبيق بدل إنهائه. للإنهاء الكامل استعمل أيقونة منطقة الإشعارات ← خروج.', 'ap.sound': 'الأصوات', 'ap.soundH': 'نغمات المؤقت والتنبيهات. أطفئها للكتم الكامل.', 'ap.test': 'تجربة الصوت', 'ap.desktop': 'متاح في نسخة سطح المكتب فقط','set.data': 'استيراد وتصدير الأسماء', 'set.dataSub': 'Excel، CSV، JSON، vCard، SQL، SQLite…', 'io.import': 'استيراد أسماء', 'io.importSub': 'يدعم: Excel (xlsx)، CSV/TSV/TXT، JSON، جهات الاتصال vCard، ملفات SQL (INSERT)، وقواعد SQLite. الأعمدة تُكتشف تلقائياً ويمكنك تعديلها.', 'io.pick': 'اختر ملفاً…', 'io.rows': '{n} سجل', 'io.mapHelp': 'طابِق أعمدة الملف مع حقول المريض. الاسم مطلوب. المكرَّرون (نفس الهاتف) يُتجاوزون.', 'io.skipDup': 'تجاوز المكرَّرين', 'io.go': 'استيراد', 'io.needName': 'اختر عمود الاسم', 'io.done': 'أُضيف {a} مريض — تُجوهل {s} مكرَّر', 'io.export': 'تصدير الأسماء', 'io.exportSub': 'كل المرضى بأرقامهم وحالتهم.', 'io.exported': 'تم تصدير {n} مريض', 'io.f.name': 'الاسم', 'io.f.phone': 'الهاتف', 'io.f.phone2': 'هاتف ثانٍ', 'io.f.age': 'العمر', 'io.f.gender': 'الجنس', 'io.f.address': 'العنوان', 'io.f.notes': 'ملاحظات','set.account': 'الحساب والنسخ الاحتياطي', 'set.accountSub': 'حساب CareDesk، النسخ الاحتياطي، استيراد وتصدير المرضى', 'set.msgs': 'الرسائل والنصوص', 'set.msgsSub': 'التذكير، المكالمة، سطر الجلسة', 'set.print': 'الطباعة والوصل', 'set.printSub': 'الطابعة، الورق، مصمم الوصل', 'set.staff': 'الموظفون والصلاحيات', 'set.staffSub': 'حسابات السكرتارية وصلاحيات كل شخص وأجهزة البصمة', 'set.integ': 'الربط الخارجي', 'set.support': 'الدعم الفني', 'set.supportSub': 'المساعدة عن بعد', 'sup.btn': 'المساعدة عن بعد (HopToDesk)', 'sup.sub': 'افتح هذه الأداة للسماح للدعم الفني بالاتصال بجهازك وإصلاح المشاكل عن بعد.', 'sup.opening': 'جارٍ فتح الأداة…', 'sup.opened': 'تم فتح أداة المساعدة عن بعد', 'sup.NO_REMOTE_TOOL': 'ملف الأداة غير موجود في مجلد Tools. أعد تثبيت البرنامج.', 'sup.BLOCKED': 'تم حظر تشغيل الأداة (مضاد فيروسات أو صلاحيات). اسمح بها ثم أعد المحاولة.', 'sup.LAUNCH_FAILED': 'تعذّر فتح الأداة.', 'set.integSub': 'e-clinic، الهاتف (MicroSIP)، واجهة الكول سنتر، Plane، منصة التقييم', 'set.license': 'الترخيص والنسخ الاحتياطي', 'set.licenseSub': 'الترخيص، النسخ الاحتياطي، استيراد وتصدير المرضى', 'set.audit': 'سجل النشاط', 'set.auditSub': 'من فعل ماذا ومتى', 'set.about': 'حول', 'set.aboutSub': 'الإصدار والمطوّر والمكتبات المفتوحة المصدر',
  language: 'اللغة', theme: 'الثيم', pack: 'حزمة المظهر (خطوط + ثيم)', 'pk.classic': 'كلاسيكي — Zain', 'pk.zain': 'زين — Zain', 'pk.editorial': 'تحريري — Playfair + Inter (ثيم رملي)', 'pk.custom': 'خطوطي الخاصة', 'pk.ui': 'خط الواجهة', 'pk.head': 'خط العناوين', 'pk.dir': 'فتح مجلد الخطوط', 'pk.reload': 'إعادة قراءة الخطوط', 'pk.help': 'ضع ملفات الخطوط (ttf / otf / woff2) في مجلد الخطوط — اسم الملف هو اسم الخط، مثل Zanjabeel.ttf أو WastedVindey.otf — ثم اضغط «إعادة قراءة الخطوط».', 'pk.none': '— الافتراضي —', 'th.system': 'حسب النظام', 'th.dark': 'داكن', 'th.light': 'فاتح', 'th.sand': 'رملي', 'th.ocean': 'محيطي', cursor: 'مؤشر الماوس المخصص', reduceMotion: 'تقليل الحركة', fontScale: 'حجم الواجهة (يكبّر ويصغّر كل شيء — أو Ctrl + / Ctrl −)', autoFit: 'ملاءمة تلقائية لحجم الشاشة ودقتها', country: 'رمز الدولة (واتساب)', currency: 'العملة',
  clinicName: 'اسم المركز', logo: 'الشعار', pickLogo: 'اختيار صورة', doctors: 'الأطباء (سطر لكل طبيب)', phones: 'أرقام الهاتف (سطر لكل رقم)', socials: 'حسابات التواصل (اسم: معرّف، سطر لكل حساب)',
  open: 'يبدأ', close_: 'ينتهي', applyAll: 'تطبيق على كل الأيام عدا الجمعة', applyEvery: 'تطبيق على جميع الأيام', fridaySep: 'الجمعة مستقلة دائماً',
  durMin: 'مدة الجلسة الواحدة (دقيقة)', price: 'السعر', perDay: 'عدد الجلسات في اليوم للمريض', minGap: 'استراحة بين جلستين في نفس اليوم (دقيقة)', color: 'اللون', avgMin: 'متوسط الجلسة (د)', 'dev.types': 'أنواع الجلسات المربوطة', 'th.devices': 'الأجهزة', from: 'من', to: 'إلى', gapDays: 'أيام الراحة بين الزيارات', repeatW: 'التكرار كل كم أسبوع', gdays: 'أيام زيارة هذه المجموعة', 'gr.perDay': 'عدد الجلسات في اليوم (اختياري)',
  types: 'أنواع الجلسات', devices: 'الأجهزة', therapists: 'المعالجون', newItem: 'جديد', saveItem: 'حفظ', delItem: 'حذف', active: 'فعّال', tagName: 'الاسم', tagNameEn: 'الاسم (إنكليزي)', tone: 'النوع', pos: 'إيجابي', neg: 'سلبي', effect: 'التأثير التلقائي', 'ef.none': 'بدون', 'ef.late_slots': 'مواعيد متأخرة', 'ef.dropout': 'تنبيه انقطاع',
  warnAfter: 'غيابات متتالية = معرّض للانقطاع', removeAfter: 'غيابات متتالية = إزالة من الجدول', earlyMin: 'دقائق الحضور المبكر لإظهار الساعات الشاغرة', 'abs.help': 'عند الوصول للأول يُوسَم المريض ويُنبَّه، وعند الثاني تُلغى مواعيده القادمة ويُنقل لقائمة المنقطعين.',
  msgReminder: 'رسالة التذكير', msgCall: 'نص المكالمة', msgLine: 'سطر الجلسة', titleM: 'لقب الذكر', titleF: 'لقب الأنثى', vars: 'المتغيرات: {title} {name} {clinic} {sessions} {type} {date} {time}', ratingBase: 'رابط نموذج التقييم', 'msg.ar': 'العربية', 'msg.en': 'English',
  printer: 'الطابعة', defaultPrinter: 'الافتراضية', paper: 'الورق', custom: 'مخصص', customW: 'العرض (مم)', customH: 'الطول (مم)', designer: 'مصمم الوصل', 'dz.help': 'اسحب الكتل على الشبكة (تلتصق بالخلايا) وغيّر حجمها من الزاوية.', addBlock: 'إضافة كتلة', 'bk.logo': 'شعار', 'bk.clinic': 'اسم المركز', 'bk.field': 'حقل مريض', 'bk.sessions': 'الجلسات', 'bk.barcode': 'باركود', 'bk.social': 'تواصل', 'bk.text': 'نص حر', 'bk.divider': 'فاصل', fSize: 'حجم الخط', fAlign: 'المحاذاة', fFont: 'الخط', resetRc: 'استعادة التصميم الافتراضي', delBlock: 'حذف الكتلة', field: 'الحقل',
  staffName: 'الاسم', role: 'الدور', 'r.secretary': 'سكرتير', 'r.admin': 'مسؤول', 'r.manager': 'مسؤول', 'r.god': 'مسؤول', permsT: 'الصلاحيات', selAll: 'تحديد الكل', selNone: 'إلغاء الكل', newPin: 'رمز سري جديد (اتركه فارغاً بدون تغيير)',
  'p.view_payroll': 'عرض الرواتب', 'p.manage_payroll': 'إدارة الرواتب', 'p.view_today': 'عرض اليوم', 'p.mark_attendance': 'تسجيل الحضور', 'p.add_patient': 'إضافة مريض', 'p.edit_patient': 'تعديل مريض', 'p.delete_patient': 'حذف مريض', 'p.view_calendar': 'التقويم', 'p.view_stats': 'الإحصاءات', 'p.view_income': 'رؤية المبالغ', 'p.reschedule': 'سحب وإعادة جدولة', 'p.cancel_session': 'حذف جلسة', 'p.settings_look': 'تخصيص المظهر والتحديث فقط', 'p.import_export': 'استيراد/تصدير', 'p.diagnostics': 'التشخيص والإصلاح', 'p.use_tools': 'الأدوات', 'p.print': 'الطباعة', 'p.manage_settings': 'الإعدادات', 'p.manage_staff': 'إدارة الموظفين', 'p.backup': 'النسخ الاحتياطي', 'p.view_audit': 'سجل النشاط',
  eEnable: 'تفعيل ربط e-clinic', ePath: 'ملف قاعدة البيانات (SQLite)', ePick: 'اختيار الملف', eTable: 'جدول المرضى', eProbe: 'فحص الملف', eHelp: 'اختر ملف قاعدة بيانات e-clinic المحلي (للقراءة فقط). يُقرأ آخر ٥ مرضى ويمكن البحث بالاسم أو الهاتف عند إضافة مريض. لا يُعدَّل أي شيء داخل ملف e-clinic.', android: 'ربط جهاز أندرويد', soon: 'قريباً',
  licStatus: 'حالة الترخيص', plan: 'الخطة', expires: 'ينتهي', account: 'الحساب', noAccount: 'بدون حساب (وضع التجربة)', redeem: 'تفعيل رمز', signout: 'تسجيل خروج الحساب', backupExp: 'تصدير نسخة احتياطية (ZIP)', backupImp: 'استيراد نسخة احتياطية', reqBackup: 'طلب نسخة من الخادم', reqDelete: 'طلب حذف كل بياناتي', backupDone: 'تم الحفظ', importDone: 'تم الاستيراد', reqSent: 'تم إرسال الطلب', delSent: 'أُرسل رابط تأكيد الحذف إلى بريدك', delQ: 'سيُرسل رابط تأكيد لحذف حسابك وبياناتك من الخادم. متابعة؟', heartbeatNow: 'مزامنة الآن', 'imp.q': 'سيتم دمج/استبدال بيانات النسخة. المتابعة؟',
  auditEmpty: 'السجل فارغ', 'au.when': 'الوقت', 'au.who': 'المنفّذ', 'au.what': 'الإجراء',
  maker: 'المطوّرون', makerName: 'Elaph Adnan', site: 'الموقع', version: 'الإصدار', credits: 'الاعتمادات والمصادر المفتوحة', 'cr.fonts': 'الخطوط: Cairo (SIL OFL 1.1)', 'cr.icons': 'الأيقونات: Lucide (ISC)', 'cr.rt': 'المحرك: Electron (MIT) و Node.js (MIT)', 'cr.sqlite': 'قاعدة البيانات: SQLite', 'cr.note': 'كل مكتبة أو خط أو أيقونة مفتوحة المصدر مستخدمة في CareDesk مذكورة هنا.', rights: 'برنامج مغلق المصدر — جميع الحقوق محفوظة.', saved: 'تم الحفظ', delConfirm: 'حذف هذا العنصر؟', noItems: 'لا توجد عناصر.'
}, {
  'set.title': 'Settings', 'set.general': 'General & appearance', 'set.generalSub': 'Language, theme, cursor, motion, font size', 'set.clinic': 'Clinic profile', 'set.clinicSub': 'Name, logo, doctors, phones, socials', 'set.hours': 'Working hours', 'set.hoursSub': 'Per weekday or all at once', 'set.catalog': 'Sessions & devices', 'set.catalogSub': 'Session types, durations, prices and devices', 'set.doctors': 'Doctors & booking queue', 'set.doctorsSub': 'Name, hours, days off, time per patient, fee, blank slots', 'doc.name': 'Full name', 'doc.est': 'Estimated time per patient (min)', 'doc.fee': 'Consultation fee', 'doc.blank': 'Blank rows at top of queue', 'doc.blankH': 'Numbers left empty before the first name (e.g. 3 → the first name gets number 4).', 'set.groups': 'Patient classes', 'set.groupsSub': 'Individual, paired… — add, edit, name and set days', 'set.tags': 'Tags & absence', 'set.tagsSub': 'Patient tags, their effect and when a patient is flagged', 'set.absence': 'Absence & dropout rules', 'set.absenceSub': 'When a patient is flagged or removed',
  'srv.title': 'Accounts & support server', 'srv.help': 'Apps Script dashboard URL, used for account sign-in, error reports and notices. Leave empty to work without an account.', 'srv.fixed': 'The address is set by this build.',
  'ph.title': 'Phone link (same Wi-Fi)', 'ph.help': 'Opens a page on your phone to follow today\'s sessions, mark arrival, start and finish — no internet needed. Open the link in the phone browser and enter the pairing code. Windows may ask to allow the app on the private network.', 'ph.enable': 'Enable phone link', 'ph.pin': 'Pairing code', 'ph.new': 'New code (signs devices out)', 'ph.url': 'Link', 'ph.off': 'Link is off',
  clinicAddr: 'Centre address', 'ap.channel': 'Versions you receive', 'ap.channelH': 'Stable: tested versions only. All: test versions too, which may have bugs.', 'ap.chStable': 'Stable only (recommended)', 'ap.chAll': 'All versions, including test builds', 'ap.check': 'Check now', 'ap.autoUp': 'Automatic updates (download in background, install on close)', 'ap.autoUpH': 'The app checks for new versions, downloads them quietly and installs them when you close it. A copy of your data is saved before every update.', 'set.app': 'App & system', 'set.appSub': 'Start with Windows, background, sounds', 'ap.auto': 'Start with Windows', 'ap.autoH': 'Opens CareDesk automatically (minimised in the background) when the computer starts.', 'ap.bgMin': 'Run in background when minimised', 'ap.bgMinH': 'Minimising hides the app from the taskbar and keeps it in the tray so timers and reminders continue.', 'ap.bgClose': 'Run in background when closed', 'ap.bgCloseH': 'The close button (×) hides the app instead of quitting. To quit fully use the tray icon > Exit.', 'ap.sound': 'Sounds', 'ap.soundH': 'Timer and alert tones. Turn off to mute everything.', 'ap.test': 'Test sound', 'ap.desktop': 'Available in the desktop app only','set.data': 'Import & export names', 'set.dataSub': 'Excel, CSV, JSON, vCard, SQL, SQLite…', 'io.import': 'Import names', 'io.importSub': 'Supports Excel (xlsx), CSV/TSV/TXT, JSON, vCard contacts, SQL (INSERT) dumps and SQLite databases. Columns are detected automatically and can be changed.', 'io.pick': 'Choose a file…', 'io.rows': '{n} rows', 'io.mapHelp': 'Match the file columns to patient fields. Name is required. Duplicates (same phone) are skipped.', 'io.skipDup': 'Skip duplicates', 'io.go': 'Import', 'io.needName': 'Choose the name column', 'io.done': '{a} patients added — {s} duplicates ignored', 'io.export': 'Export names', 'io.exportSub': 'All patients with their codes and status.', 'io.exported': '{n} patients exported', 'io.f.name': 'Name', 'io.f.phone': 'Phone', 'io.f.phone2': 'Phone 2', 'io.f.age': 'Age', 'io.f.gender': 'Gender', 'io.f.address': 'Address', 'io.f.notes': 'Notes','set.account': 'Account & backup', 'set.accountSub': 'CareDesk account, backup, patient import and export', 'set.msgs': 'Messages & texts', 'set.msgsSub': 'Reminder, call script, session line', 'set.print': 'Printing & receipt', 'set.printSub': 'Printer, paper, receipt designer', 'set.staff': 'Staff & permissions', 'set.staffSub': 'Secretary accounts, per-person access and fingerprint devices', 'set.integ': 'Integrations', 'set.support': 'Support', 'set.supportSub': 'Remote assistance', 'sup.btn': 'Remote assistance (HopToDesk)', 'sup.sub': 'Open this tool to let technical support connect to your device and fix problems remotely.', 'sup.opening': 'Opening the tool…', 'sup.opened': 'Remote assistance tool opened', 'sup.NO_REMOTE_TOOL': 'The tool is missing from the Tools folder. Reinstall the app.', 'sup.BLOCKED': 'Launching the tool was blocked (antivirus or permissions). Allow it and try again.', 'sup.LAUNCH_FAILED': 'Could not open the tool.', 'set.integSub': 'e-clinic, phone (MicroSIP), call-centre API, Plane, rating platform', 'set.license': 'Licence & backup', 'set.licenseSub': 'Licence, backup, patient import and export', 'set.audit': 'Activity log', 'set.auditSub': 'Who did what and when', 'set.about': 'About', 'set.aboutSub': 'Version, developer and open-source credits',
  language: 'Language', theme: 'Theme', pack: 'Look pack (fonts + theme)', 'pk.classic': 'Classic — Zain', 'pk.zain': 'Zain', 'pk.editorial': 'Editorial — Playfair + Inter (sand theme)', 'pk.custom': 'My own fonts', 'pk.ui': 'Interface font', 'pk.head': 'Headings font', 'pk.dir': 'Open fonts folder', 'pk.reload': 'Reload fonts', 'pk.help': 'Drop font files (ttf / otf / woff2) into the fonts folder — the file name is the font name, e.g. Zanjabeel.ttf or WastedVindey.otf — then press “Reload fonts”.', 'pk.none': '— default —', 'th.system': 'System', 'th.dark': 'Dark', 'th.light': 'Light', 'th.sand': 'Sand', 'th.ocean': 'Ocean', cursor: 'Custom mouse cursor', reduceMotion: 'Reduce motion', fontScale: 'Interface size (scales everything — or Ctrl + / Ctrl −)', autoFit: 'Fit automatically to the screen size and resolution', country: 'Country code (WhatsApp)', currency: 'Currency',
  clinicName: 'Centre name', logo: 'Logo', pickLogo: 'Choose image', doctors: 'Doctors (one per line)', phones: 'Phone numbers (one per line)', socials: 'Socials (name: handle, one per line)',
  open: 'Opens', close_: 'Closes', applyAll: 'Apply to all days except Friday', applyEvery: 'Apply to every day', fridaySep: 'Friday is always separate',
  durMin: 'Length of one session (min)', price: 'Price', perDay: 'Sessions per day for a patient', minGap: 'Break between two sessions on the same day (min)', color: 'Colour', avgMin: 'Avg session (min)', 'dev.types': 'Linked session types', 'th.devices': 'Devices', from: 'From', to: 'To', gapDays: 'Rest days between visits', repeatW: 'Repeat every N weeks', gdays: 'Visit days of this group', 'gr.perDay': 'Sessions/day (optional)',
  types: 'Session types', devices: 'Devices', therapists: 'Therapists', newItem: 'New', saveItem: 'Save', delItem: 'Delete', active: 'Active', tagName: 'Name', tagNameEn: 'Name (English)', tone: 'Kind', pos: 'Positive', neg: 'Negative', effect: 'Automatic effect', 'ef.none': 'None', 'ef.late_slots': 'Late slots', 'ef.dropout': 'Dropout warning',
  warnAfter: 'Consecutive misses = at risk of dropout', removeAfter: 'Consecutive misses = remove from schedule', earlyMin: 'Early-arrival minutes that trigger the free-hours notice', 'abs.help': 'At the first limit the patient is tagged and flagged; at the second, future sessions are cancelled and the patient moves to the dropped-out list.',
  msgReminder: 'Reminder message', msgCall: 'Call script', msgLine: 'Session line', titleM: 'Male title', titleF: 'Female title', vars: 'Variables: {title} {name} {clinic} {sessions} {type} {date} {time}', ratingBase: 'Rating form URL', 'msg.ar': 'Arabic', 'msg.en': 'English',
  printer: 'Printer', defaultPrinter: 'Default', paper: 'Paper', custom: 'Custom', customW: 'Width (mm)', customH: 'Height (mm)', designer: 'Receipt designer', 'dz.help': 'Drag blocks on the grid (they snap to cells) and resize from the corner.', addBlock: 'Add block', 'bk.logo': 'Logo', 'bk.clinic': 'Centre name', 'bk.field': 'Patient field', 'bk.sessions': 'Sessions', 'bk.barcode': 'Barcode', 'bk.social': 'Socials', 'bk.text': 'Free text', 'bk.divider': 'Divider', fSize: 'Font size', fAlign: 'Alignment', fFont: 'Font', resetRc: 'Restore default layout', delBlock: 'Delete block', field: 'Field',
  staffName: 'Name', role: 'Role', 'r.secretary': 'Secretary', 'r.admin': 'Admin', 'r.manager': 'Admin', 'r.god': 'Admin', permsT: 'Permissions', selAll: 'Select all', selNone: 'Select none', newPin: 'New PIN (leave empty to keep)',
  'p.view_payroll': 'View payroll', 'p.manage_payroll': 'Manage payroll', 'p.view_today': 'View today', 'p.mark_attendance': 'Mark attendance', 'p.add_patient': 'Add patient', 'p.edit_patient': 'Edit patient', 'p.delete_patient': 'Delete patient', 'p.view_calendar': 'Calendar', 'p.view_stats': 'Statistics', 'p.view_income': 'See amounts', 'p.reschedule': 'Drag & reschedule', 'p.cancel_session': 'Delete a session', 'p.settings_look': 'Appearance & updates only', 'p.import_export': 'Import / export', 'p.diagnostics': 'Diagnostics & repair', 'p.use_tools': 'Tools', 'p.print': 'Printing', 'p.manage_settings': 'Settings', 'p.manage_staff': 'Manage staff', 'p.backup': 'Backup', 'p.view_audit': 'Activity log',
  eEnable: 'Enable e-clinic link', ePath: 'Database file (SQLite)', ePick: 'Choose file', eTable: 'Patients table', eProbe: 'Inspect file', eHelp: 'Pick the local e-clinic database file (read-only). The last 5 patients load and you can search by name or phone when adding a patient. Nothing inside e-clinic is ever modified.', android: 'Link an Android device', soon: 'Coming soon',
  licStatus: 'Licence status', plan: 'Plan', expires: 'Expires', account: 'Account', noAccount: 'No account (trial mode)', redeem: 'Redeem code', signout: 'Sign out account', backupExp: 'Export backup (ZIP)', backupImp: 'Import backup', reqBackup: 'Request server copy', reqDelete: 'Request deletion of all my data', backupDone: 'Saved', importDone: 'Imported', reqSent: 'Request sent', delSent: 'A deletion confirmation link was emailed to you', delQ: 'A confirmation link will be emailed to delete your account and server data. Continue?', heartbeatNow: 'Sync now', 'imp.q': 'Backup data will be merged/replace current data. Continue?',
  auditEmpty: 'Log is empty', 'au.when': 'When', 'au.who': 'Who', 'au.what': 'Action',
  maker: 'Developers', makerName: 'Elaph Adnan', site: 'Website', version: 'Version', credits: 'Open-source credits', 'cr.fonts': 'Fonts: Cairo (SIL OFL 1.1)', 'cr.icons': 'Icons: Lucide (ISC)', 'cr.rt': 'Runtime: Electron (MIT) & Node.js (MIT)', 'cr.sqlite': 'Database: SQLite', 'cr.note': 'Every open-source library, font and icon used in CareDesk is listed here.', rights: 'Closed-source software — all rights reserved.', saved: 'Saved', delConfirm: 'Delete this item?', noItems: 'No items.'
});
CD.addDict({
  'sx.g.profile': 'الملف والعيادة',
  'sx.g.resources': 'الموارد',
  'sx.g.staff': 'الموظفون',
  'sx.g.tools': 'الأدوات',
  'sx.g.system': 'النظام',
  'sx.c.look': 'المظهر واللغة',
  'sx.c.region': 'المنطقة والعملة',
  'sx.c.clinic': 'بيانات المركز',
  'sx.c.hours': 'جدول الدوام الأسبوعي',
  'sx.c.queue': 'طابور الحجز',
  'sx.c.doctors': 'قائمة الأطباء',
  'sx.c.groups': 'فئات المرضى',
  'sx.c.tags': 'وسوم المرضى',
  'sx.c.absence': 'قواعد الغياب والانقطاع',
  'sx.c.staff': 'حسابات الموظفين',
  'sx.c.bio': 'بصمة الحضور',
  'sx.c.audit': 'سجل النشاط',
  'sx.c.msgs': 'قوالب الرسائل',
  'sx.c.printer': 'الطابعة والورق',
  'sx.c.eclinic': 'ربط e-clinic',
  'sx.c.link': 'الربط السحابي CareDesk Link',
  'sx.c.phone': 'الربط مع الهاتف',
  'sx.c.microsip': 'MicroSIP',
  'sx.c.api': 'واجهة الكول سنتر',
  'sx.c.rating': 'منصة التقييم',
  'sx.c.app': 'خيارات التطبيق',
  'sx.c.repl': 'مزامنة كل الحاسبات',
  'sx.c.support': 'المساعدة عن بعد',
  'sx.c.diag': 'فحص التطبيق',
  'sx.c.license': 'حالة الترخيص',
  'sx.c.account': 'الحساب',
  'sx.c.backup': 'النسخ الاحتياطي',
  'sx.c.data': 'استيراد وتصدير المرضى',
  'sx.c.about': 'عن التطبيق',
  'sx.danger': 'منطقة الخطر',
  'sx.dangerSub': 'إجراءات لا يمكن التراجع عنها، ولا تُنفَّذ إلا بعد تأكيد كامل.',
  'sx.search': 'ابحث في الإعدادات',
  'sx.noResults': 'لا توجد نتائج',
  'sx.pageWord': 'صفحة',
  'sx.understand': 'أفهم أن هذا الإجراء لا يمكن التراجع عنه',
  'sx.auto': 'تُحفظ هذه الخيارات تلقائياً عند تغييرها.',
  'sx.diagSub': 'يفحص قاعدة البيانات والإعدادات ويصلح المشاكل الشائعة.',
  'sx.bkSub': 'نسخة كاملة من بيانات هذا الجهاز في ملف واحد.',
  'sx.imp1': 'تُستبدل بيانات هذا الجهاز بمحتوى الملف.',
  'sx.imp2': 'يُنصح بتصدير نسخة احتياطية جديدة قبل المتابعة.',
  'sx.del1': 'يُحذف حسابك وبياناته من الخادم نهائياً.',
  'rp.reset1': 'تُمسح نسخة المركز من السحابة.',
  'rp.reset2': 'تتوقف المزامنة على كل الحاسبات وتبقى بيانات كل حاسبة عندها.',
  'sx.clinicDocs': 'أسماء الأطباء المطبوعة على الوصل (سطر لكل طبيب)',
  'set.therapists': 'المعالجون',
  'set.therapistsSub': 'الدوام الأسبوعي والأجهزة المرتبطة بكل معالج',
  'cr.name': 'المكوّن',
  'cr.lic': 'الترخيص',
  'cr.use': 'الاستخدام',
  'cr.third': 'طرف ثالث (غير معدَّل)',
  'cr.u.shell': 'نواة التطبيق ونافذته',
  'cr.u.db': 'قاعدة البيانات المحلية',
  'cr.u.font': 'خط الواجهة',
  'cr.u.fontpkg': 'حزم الخطوط',
  'cr.u.icons': 'أيقونات الواجهة (SVG مضمّنة)',
  'cr.u.remote': 'أداة الدعم عن بعد المرفقة',
  'cr.u.build': 'بناء المثبّت (وقت البناء فقط)',
  'cr.u.test': 'اختبار الواجهة (التطوير فقط)',
}, {
  'sx.g.profile': 'Profile & Clinic',
  'sx.g.resources': 'Resources',
  'sx.g.staff': 'Staff',
  'sx.g.tools': 'Tools',
  'sx.g.system': 'System',
  'sx.c.look': 'Appearance & language',
  'sx.c.region': 'Region & currency',
  'sx.c.clinic': 'Clinic details',
  'sx.c.hours': 'Weekly hours',
  'sx.c.queue': 'Booking queue',
  'sx.c.doctors': 'Doctors',
  'sx.c.groups': 'Patient classes',
  'sx.c.tags': 'Patient tags',
  'sx.c.absence': 'Absence & dropout rules',
  'sx.c.staff': 'Staff accounts',
  'sx.c.bio': 'Attendance fingerprint',
  'sx.c.audit': 'Activity log',
  'sx.c.msgs': 'Message templates',
  'sx.c.printer': 'Printer & paper',
  'sx.c.eclinic': 'e-clinic link',
  'sx.c.link': 'CareDesk Link (cloud)',
  'sx.c.phone': 'Phone link',
  'sx.c.microsip': 'MicroSIP',
  'sx.c.api': 'Call-centre API',
  'sx.c.rating': 'Rating platform',
  'sx.c.app': 'App options',
  'sx.c.repl': 'Sync all PCs',
  'sx.c.support': 'Remote assistance',
  'sx.c.diag': 'App check',
  'sx.c.license': 'Licence status',
  'sx.c.account': 'Account',
  'sx.c.backup': 'Backup',
  'sx.c.data': 'Import & export patients',
  'sx.c.about': 'About',
  'sx.danger': 'Danger zone',
  'sx.dangerSub': 'These actions cannot be undone and need a full confirmation.',
  'sx.search': 'Search settings',
  'sx.noResults': 'No results',
  'sx.pageWord': 'Page',
  'sx.understand': 'I understand this cannot be undone',
  'sx.auto': 'These options save automatically when changed.',
  'sx.diagSub': 'Checks the database and settings and repairs common problems.',
  'sx.bkSub': 'A full copy of this PC\'s data in one file.',
  'sx.imp1': 'This PC\'s data is replaced by the file\'s content.',
  'sx.imp2': 'Export a fresh backup first.',
  'sx.del1': 'Your account and its data are deleted from the server for good.',
  'rp.reset1': 'The centre copy in the cloud is deleted.',
  'rp.reset2': 'Sync stops on every PC; each PC keeps its own data.',
  'sx.clinicDocs': 'Doctor names printed on receipts (one per line)',
  'set.therapists': 'Therapists',
  'set.therapistsSub': 'Weekly hours and devices of each therapist',
  'cr.name': 'Component',
  'cr.lic': 'Licence',
  'cr.use': 'Used for',
  'cr.third': 'Third party (unmodified)',
  'cr.u.shell': 'App shell and window',
  'cr.u.db': 'Local database',
  'cr.u.font': 'Interface font',
  'cr.u.fontpkg': 'Font packaging',
  'cr.u.icons': 'Interface icons (inline SVG)',
  'cr.u.remote': 'Bundled remote-support tool',
  'cr.u.build': 'Installer build (build time only)',
  'cr.u.test': 'UI tests (development only)',
});
const fld = (label, input, help) => h('label.fld', h('span', label, help ? CD.help(help) : null), input);
const DAYN = [0, 1, 2, 3, 4, 5, 6].map((d) => 'days' + d);
const save = (patch) => CD.try(async () => { CD.S = await CD.call(CD.perms.includes('manage_settings') ? 'saveSettings' : 'saveLook', { patch }); CD.applyLook(); CD.renderMeta(); CD.toast(t('saved')); return true; });
const daysPicker = (val) => { const set = new Set(val); const box = h('.row.wrap', [0, 1, 2, 3, 4, 5, 6].map((d) => { const b = h('button.btn.sm', { class: set.has(d) ? 'pri' : '', onclick: () => { set.has(d) ? set.delete(d) : set.add(d); b.classList.toggle('pri', set.has(d)); } }, t(DAYN[d])); return b; })); box.get = () => [...set].sort(); return box; };

// ---- generic catalog item editor (nested accordion: one expandable card per item + "new") ----------------
function catalog(kind, fields, titleOf, defaults = {}) {
  const host = h('div'); const reload = async () => { const c = await CD.call('getCatalog'); draw(kind === 'tag' ? c.tags : c[{ type: 'types', device: 'devices', therapist: 'therapists', group: 'groups', doctor: 'doctors' }[kind]], c); };
  function form(item, c, isNew) {
    const inputs = {};
    const body = h('div', { style: { display: 'grid', gap: '10px' } }, kind === 'group' && item.system ? h('small.dim', `${t('gr.builtin')}: ${(item.days || []).map((d) => t('days' + d)).join(' · ')}`) : null, h('.grid.g2', fields.filter((f) => !(f.pat && item.system)).map((f) => {
      let el;
      if (f.type === 'days') el = daysPicker(item[f.k] || []);
      else if (f.type === 'schedule') { el = CD.scheduleEditor(item, f.kind); }
      else if (f.type === 'checks') { const sel = new Set(item[f.k] || []); el = h('.row.wrap', (f.opts(c) || []).map((o) => { const cb = h('input', { type: 'checkbox', checked: sel.has(o.id) }); cb.onchange = () => (cb.checked ? sel.add(o.id) : sel.delete(o.id)); return h('label.chk.row', cb, o.name); })); el.get = () => [...sel]; }
      else if (f.type === 'select') el = h('select.in', f.opts.map(([v, l]) => h('option', { value: v, selected: String(item[f.k] ?? '') === String(v) }, l)));
      else if (f.type === 'textarea') el = h('textarea.in', { rows: 2 }, item[f.k] ?? '');
      else if (f.type === 'bool') el = h('input.switch', { type: 'checkbox', checked: item[f.k] !== 0 && item[f.k] !== false });
      else if (f.type === 'color') el = h('input', { type: 'color', value: item[f.k] || '#8EB69B', style: { width: '60px', height: '34px', border: 0, background: 'none' } });
      else el = h('input.in', { type: f.type || 'text', value: item[f.k] ?? '', placeholder: f.ph || '', ...(f.type === 'number' ? { step: 'any' } : {}) });
      inputs[f.k] = [el, f]; return h('div', { style: f.wide ? { gridColumn: '1/-1' } : {} }, fld(f.label, el, f.help));
    })), h('.row', h('button.btn.pri', { onclick: () => CD.try(async () => {
      const out = { ...defaults, ...item }; for (const [k, [el, f]] of Object.entries(inputs)) out[k] = f.type === 'days' || f.type === 'checks' || f.type === 'schedule' ? el.get() : f.type === 'bool' ? (el.checked ? 1 : 0) : f.type === 'number' ? (el.value === '' ? null : Number(el.value)) : f.type === 'select' && f.num ? (el.value === '' ? null : Number(el.value)) : el.value;
      await CD.call('saveCatalog', { kind, item: out }); CD.toast(t('saved')); reload();
    }) }, ic('save', 's'), t('saveItem')), !isNew && !item.system ? h('button.btn.bad', { onclick: () => CD.try(async () => { if (await CD.confirm(t('delConfirm'), { danger: true })) { await CD.call('deleteCatalog', { kind, id: item.id }); reload(); } }) }, ic('trash', 's'), t('delItem')) : null));
    return body;
  }
  function draw(list, c) {
    const items = list.filter((x) => x.active !== 0).map((x) => ({ id: kind + x.id, icon: 'list', title: titleOf(x), body: () => form(x, c, false) }));
    items.push({ id: kind + 'new', icon: 'plus', title: t('newItem'), body: () => form({}, c, true) });
    CD.mount(host, CD.accordion(items));
  }
  reload(); return host;
}
const hoursBody = () => {
  const S = CD.S, hrs = JSON.parse(JSON.stringify(S.hours)); const rows = h('div', { style: { display: 'grid', gap: '8px' } }); const ins = {};
  [0, 1, 2, 3, 4, 5, 6].forEach((d) => { const on = h('input.switch', { type: 'checkbox', checked: hrs[d].on }), o = h('input.in', { type: 'time', value: hrs[d].open, style: { width: '130px' } }), c = h('input.in', { type: 'time', value: hrs[d].close, style: { width: '130px' } }); ins[d] = { on, o, c };
    rows.append(h('.slot', h('b', { style: { width: '90px' } }, t(DAYN[d])), on, h('span.dim', t('open')), o, h('span.dim', t('close_')), c)); });
  const apply = (skipFri) => { const s = ins[0]; [0, 1, 2, 3, 4, 5, 6].forEach((d) => { if (skipFri && d === 5) return; ins[d].on.checked = s.on.checked; ins[d].o.value = s.o.value; ins[d].c.value = s.c.value; }); };
  return h('div', { style: { display: 'grid', gap: '12px' } }, CD.help(t('fridaySep')), rows, h('.row.wrap', h('button.btn.sm', { onclick: () => apply(true) }, t('applyAll')), h('button.btn.sm', { onclick: () => apply(false) }, t('applyEvery')), h('.sp'),
    h('button.btn.pri', { onclick: () => { const out = {}; [0, 1, 2, 3, 4, 5, 6].forEach((d) => { out[d] = { on: ins[d].on.checked, open: ins[d].o.value, close: ins[d].c.value }; }); save({ hours: out }); } }, ic('save', 's'), t('save'))));
};
const typesF = [{ k: 'name', label: t('name') }, { k: 'duration_min', label: t('durMin'), type: 'number', help: t('h.dur') }, { k: 'price', label: t('price'), type: 'number' }, { k: 'per_day', label: t('perDay'), type: 'number', help: t('h.perDay') }, { k: 'min_gap_min', label: t('minGap'), type: 'number', help: t('h.minGap') }, { k: 'color', label: t('color'), type: 'color' }];
const devF = [{ k: 'name', label: t('name') }, { k: 'avg_min', label: t('avgMin'), type: 'number' }, { k: 'typeIds', label: t('dev.types'), type: 'checks', wide: true, opts: (c) => c.types.filter((x) => x.active) }];
const thF = [{ k: 'name', label: t('name') }, { k: 'schedule', label: t('sch.title'), type: 'schedule', kind: 'therapist', wide: true }, { k: 'deviceIds', label: t('th.devices'), type: 'checks', wide: true, opts: (c) => c.devices.filter((x) => x.active) }];
const docF = [{ k: 'name', label: t('doc.name') }, { k: 'schedule', label: t('sch.title'), type: 'schedule', kind: 'doctor', wide: true }, { k: 'est_min', label: t('doc.est'), type: 'number' }, { k: 'fee', label: t('doc.fee'), type: 'number' }];
const grF = [{ k: 'name', label: t('name') }, { k: 'days', label: t('gdays'), type: 'days', wide: true, help: t('h.gdays'), pat: true }, { k: 'gap_days', label: t('gapDays'), type: 'number', help: t('h.gapDays'), pat: true }, { k: 'repeat_weeks', label: t('repeatW'), type: 'number', help: t('h.repeatW'), pat: true }, { k: 'per_day', label: t('gr.perDay'), type: 'number' }, { k: 'color', label: t('color'), type: 'color' }];
const tagF = [{ k: 'name', label: t('tagName') }, { k: 'name_en', label: t('tagNameEn') }, { k: 'tone', label: t('tone'), type: 'select', opts: [['neg', t('neg')], ['pos', t('pos')]] }, { k: 'effect', label: t('effect'), type: 'select', opts: [['', t('ef.none')], ['late_slots', t('ef.late_slots')], ['dropout', t('ef.dropout')]] }, { k: 'mode', label: t('tg.mode'), type: 'select', opts: [['both', t('tg.both')], ['manual', t('tg.manualOnly')], ['auto', t('tg.autoOnly')]] }, { k: 'color', label: t('color'), type: 'color' }];

// Full-screen confirmation for destructive actions: nothing runs until the checkbox is ticked and the red button is pressed
CD.dangerConfirm = ({ title, text, points = [], ok }) => new Promise((res) => {
  const chk = h('input', { type: 'checkbox' }), go = h('button.btn.bad', { disabled: true, onclick: () => fin(true) }, ok), d = h('dialog.dlg.full'); let done = false;
  const fin = (v) => { if (done) return; done = true; d.close(); d.remove(); res(v); }; chk.onchange = () => { go.disabled = !chk.checked; };
  d.append(h('.dz', h('.dz-ic', { html: ic('warn') }), h('h2', title), h('p', text), points.length ? h('ul', points.map((p) => h('li', p))) : null, h('label.chk.row', chk, t('sx.understand')), h('.row.c', h('button.btn', { onclick: () => fin(false) }, t('cancel')), go)));
  d.addEventListener('cancel', (e) => { e.preventDefault(); fin(false); }); document.body.append(d); d.showModal(); chk.focus();
});

CD.views.settings = (root, arg) => {
  const S = () => CD.S;
  const sel = (opts, cur) => h('select.in', opts.map(([v, l]) => h('option', { value: v, selected: String(cur) === String(v) }, l)));
  // Appearance: every control saves itself the moment it changes (and shows the "saved" toast)
  const look = () => { const lang = sel([['ar', 'العربية'], ['en', 'English']], S().lang), th = sel(['system', 'dark', 'light', 'sand', 'ocean'].map((k) => [k, t('th.' + k)]), S().theme), cur = h('input.switch', { type: 'checkbox', checked: S().customCursor }), rm = h('input.switch', { type: 'checkbox', checked: S().reduceMotion }), fs = h('input', { type: 'range', min: 0.7, max: 1.6, step: 0.05, value: S().fontScale || 1 }), af = h('input.switch', { type: 'checkbox', checked: S().autoFit !== false });
    const packSel = sel(['classic', 'zain', 'editorial', 'custom'].map((k) => [k, t('pk.' + k)]), S().fontPack || 'classic');
    const fontOpts = (c) => [h('option', { value: '' }, t('pk.none')), ...CD.customFonts.map((f) => h('option', { value: f, selected: c === f }, f))];
    const uiSel = h('select.in'), headSel = h('select.in'), customBox = h('div', { style: { display: 'grid', gap: '8px' } });
    const drawCustom = () => { CD.mount(uiSel, fontOpts(CD.S.fontUi)); CD.mount(headSel, fontOpts(CD.S.fontHead)); customBox.style.display = packSel.value === 'custom' ? 'grid' : 'none'; };
    customBox.append(h('.grid.g2', fld(t('pk.ui'), uiSel), fld(t('pk.head'), headSel)), h('.row.wrap', h('button.btn.sm', { onclick: () => CD.sys('openFontsDir') }, t('pk.dir')), h('button.btn.sm', { onclick: async () => { await CD.loadCustomFonts(); drawCustom(); } }, t('pk.reload'))), h('small.dim', t('pk.help')));
    lang.onchange = async () => { if (await save({ lang: lang.value })) { CD.layout(); CD.refresh(); } };
    th.onchange = () => { CD.S.theme = th.value; CD.applyLook(); save({ theme: th.value }); };
    packSel.onchange = () => { CD.S.fontPack = packSel.value; const pk = CD.PACKS[packSel.value]; if (pk && pk.theme) { th.value = pk.theme; CD.S.theme = pk.theme; } CD.applyLook(); drawCustom(); save({ fontPack: packSel.value, theme: CD.S.theme }); };
    uiSel.onchange = () => { CD.S.fontUi = uiSel.value; CD.applyFonts(); save({ fontUi: uiSel.value }); }; headSel.onchange = () => { CD.S.fontHead = headSel.value; CD.applyFonts(); save({ fontHead: headSel.value }); };
    fs.oninput = () => { CD.S.fontScale = Number(fs.value); CD.applyZoom(); }; fs.onchange = () => save({ fontScale: Number(fs.value) });
    af.onchange = () => { CD.S.autoFit = af.checked; CD.applyZoom(); save({ autoFit: af.checked }); };
    cur.onchange = () => save({ customCursor: cur.checked }); rm.onchange = () => save({ reduceMotion: rm.checked }); drawCustom();
    return grid(h('.grid.g2', fld(t('language'), lang), fld(t('theme'), th), fld(t('pack'), packSel), fld(t('fontScale'), fs)), customBox, h('label.chk.row', af, t('autoFit')), h('label.chk.row', cur, t('cursor')), h('label.chk.row', rm, t('reduceMotion')), h('small.dim', t('sx.auto'))); };
  // Country code and currency are typed values, so they use an explicit Save
  const region = () => { const cc = h('input.in', { value: S().countryCode, style: { direction: 'ltr' } }), cu = h('input.in', { value: S().currency });
    return grid(h('.grid.g2', fld(t('country'), cc), fld(t('currency'), cu)), h('.row', h('button.btn.pri', { onclick: async () => { if (await save({ countryCode: CD.nd(cc.value), currency: cu.value })) CD.refresh(); } }, ic('save', 's'), t('save')))); };
  const queue = () => { const n = h('input.in', { type: 'number', min: 0, max: 30, value: S().doctorQueue?.blankSlots ?? 3, style: { width: '120px' } });
    return grid(fld(t('doc.blank'), n, t('doc.blankH')), h('.row', h('button.btn.pri', { onclick: () => save({ doctorQueue: { blankSlots: Math.max(0, Math.min(30, Number(n.value) || 0)) } }) }, ic('save', 's'), t('save')))); };
  const backup = () => grid(h('small.dim', t('sx.bkSub')), h('.row.wrap', h('button.btn', { onclick: () => CD.try(async () => { const f = await CD.sys('exportBackup'); if (f) CD.toast(t('backupDone')); }) }, ic('download', 's'), t('backupExp')),
    CD.account ? h('button.btn', { onclick: () => CD.try(async () => { const r = await CD.cloud('requestBackup'); if (!r.ok) throw Object.assign(new Error(r.code), { code: r.code }); CD.toast(t('reqSent')); }) }, t('reqBackup')) : null));
  const about = () => { const box = h('div', { style: { display: 'grid', gap: '12px' } }); CD.sys('info').then((i) => CD.mount(box, h('.grid.g3', h('.stat', h('small', t('maker')), h('b', { style: { fontSize: '18px' } }, t('makerName'))), h('.stat', h('small', t('version')), h('b', { style: { fontSize: '18px', direction: 'ltr' } }, i.version)), h('.stat', h('small', t('site')), h('a.clk', { onclick: () => CD.sys('open', i.site), style: { color: 'var(--acc)' } }, 'github.com/hassanalbadran/caredesk'))),
    h('.row.wrap', h('button.btn.sm', { onclick: () => CD.checkUpdate() }, ic('refresh', 's'), t('checkUpdate')), h('button.btn.sm', { onclick: () => CD.tour(true) }, ic('info', 's'), t('tour.replay'))), h('small.dim', t('rights')))); return box; };
  // every third-party component that ships inside the installer (or builds/tests it)
  const CREDITS = [['Electron', 'MIT', 'cr.u.shell'], ['Chromium', 'BSD-3-Clause', 'cr.u.shell'], ['Node.js', 'MIT', 'cr.u.shell'], ['SQLite', 'Public Domain', 'cr.u.db'], ['Zain', 'SIL OFL 1.1', 'cr.u.font'], ['Cairo', 'SIL OFL 1.1', 'cr.u.font'], ['Inter', 'SIL OFL 1.1', 'cr.u.font'], ['Playfair Display', 'SIL OFL 1.1', 'cr.u.font'],
    ['Fontsource', 'MIT', 'cr.u.fontpkg'], ['Lucide', 'ISC', 'cr.u.icons'], ['HopToDesk Portable', 'cr.third', 'cr.u.remote'], ['electron-builder', 'MIT', 'cr.u.build'], ['Playwright', 'Apache-2.0', 'cr.u.test']];
  const credits = () => grid(h('small.dim', t('cr.note')), h('table.tbl', h('thead', h('tr', h('th', t('cr.name')), h('th', t('cr.lic')), h('th', t('cr.use')))), h('tbody', CREDITS.map(([n, l, u]) => h('tr', h('td', h('b', n)), h('td.dim', { style: { direction: 'ltr', textAlign: 'start' } }, l.startsWith('cr.') ? t(l) : l), h('td.dim', t(u)))))));
  const clinic = () => { const c = S().clinic || {}; const nm = h('input.in', { value: c.name || '' }), ad = h('input.in', { value: c.address || '' }), docs = h('textarea.in', { rows: 3 }, (c.doctors || []).join('\n')), ph = h('textarea.in', { rows: 3 }, (c.phones || []).join('\n')), so = h('textarea.in', { rows: 3 }, (c.socials || []).map((x) => x.name + ': ' + x.handle).join('\n')); let logo = c.logo || ''; const prev = h('img', { src: logo, style: { maxHeight: '70px', display: logo ? '' : 'none', borderRadius: '8px', background: '#fff' } });
    return h('div', { style: { display: 'grid', gap: '12px' } }, fld(t('clinicName'), nm), fld(t('clinicAddr'), ad), h('.row', prev, h('button.btn.sm', { onclick: () => CD.try(async () => { const d = await CD.sys('pickImage'); if (d) { logo = d; prev.src = d; prev.style.display = ''; } }) }, ic('upload', 's'), t('pickLogo'))), h('.grid.g2', fld(t('sx.clinicDocs'), docs), fld(t('phones'), ph)), fld(t('socials'), so),
      h('button.btn.pri', { onclick: () => save({ clinic: { name: nm.value, address: ad.value.trim(), logo, doctors: docs.value.split('\n').map((x) => x.trim()).filter(Boolean), phones: ph.value.split('\n').map((x) => CD.nd(x.trim())).filter(Boolean), socials: so.value.split('\n').map((x) => { const [a, ...b] = x.split(':'); return { name: a.trim(), handle: b.join(':').trim() }; }).filter((x) => x.name) } }) }, ic('save', 's'), t('save'))); };
  const alertsCard = () => { const mk = (k, lbl, help) => { const cb = h('input', { type: 'checkbox', 'data-k': k, checked: !!S()[k] }); return [cb, h('label.chk.row', { style: { alignItems: 'flex-start' } }, cb, h('span', h('b', lbl), help ? h('small.dim', { style: { display: 'block' } }, help) : null))]; };
    const rows = [mk('alertPersistTherapy', t('al.sx.therapy')), mk('alertPersistDoctor', t('al.sx.doctor')), mk('alertPersistLate', t('al.sx.late')), mk('autoCheckinTherapyOnAssign', t('al.sx.assign'), t('al.sx.assignHelp'))];
    return h('div', { style: { display: 'grid', gap: '10px' } }, h('small.dim', t('al.sx.help')), rows.map((r) => r[1]), h('button.btn.pri', { 'data-act': 'save-alerts', onclick: () => CD.try(async () => { const patch = {}; rows.forEach((r) => { patch[r[0].dataset.k] = r[0].checked; }); CD.S = await CD.call('saveAlertSettings', { patch }); CD.toast(t('saved')); CD.alerts && CD.alerts.filter(); }) }, ic('save', 's'), t('save')));
  };
  const scanCard = () => { const en = h('input', { type: 'checkbox', checked: S().scanEnabled !== false }), gl = h('input', { type: 'checkbox', checked: !!S().scanGlobal }), info = h('small.dim');
    CD.sys('scanStatus').then((st) => { gl.disabled = !st.globalAvailable; info.textContent = (st.globalAvailable ? t('sc.avail') : t('sc.unavail')) + (st.last ? ' · ' + t('sc.last', { c: st.last.code }) : ''); }).catch(() => {});
    return h('div', { style: { display: 'grid', gap: '10px' } }, h('small.dim', t('sc.help')),
      h('label.chk.row', en, h('b', t('sc.on'))), h('label.chk.row', { style: { alignItems: 'flex-start' } }, gl, h('span', h('b', t('sc.global')), h('small.dim', { style: { display: 'block' } }, t('sc.globalHelp')))), info,
      h('.row', h('button.btn.pri', { 'data-act': 'save-scan', onclick: () => CD.try(async () => { await CD.sys('scanSet', { enabled: en.checked, global: gl.checked && !gl.disabled }); CD.S = await CD.call('getSettings'); CD.toast(t('saved')); }) }, ic('save', 's'), t('save')), h('button.btn', { onclick: () => CD.try(() => CD.sys('scanTest')) }, ic('barcode', 's'), t('sc.test'))));
  };
  const absence = () => { const a = h('input.in', { type: 'number', min: 1, value: S().absenceWarnAfter }), b = h('input.in', { type: 'number', min: 1, value: S().absenceRemoveAfter }), e = h('input.in', { type: 'number', min: 0, value: S().earlyArrivalMin ?? 10 }), lt = h('input.in', { type: 'number', min: 5, max: 180, value: S().lateAlertMin ?? 30 }), mp = h('select.in', [1, 2].map((n) => h('option', { value: n, selected: (S().maintenancePerMonth || 1) === n }, t('mp.n' + n))));
    return h('div', { style: { display: 'grid', gap: '12px' } }, h('.grid.g2', fld(t('warnAfter'), a, t('abs.help')), fld(t('removeAfter'), b, t('abs.help')), fld(t('earlyMin'), e), fld(t('lt.min'), lt, t('lt.minHelp')), fld(t('mp.title'), mp, t('mp.help'))), h('button.btn.pri', { onclick: () => save({ absenceWarnAfter: Number(a.value), absenceRemoveAfter: Math.max(Number(b.value), Number(a.value)), earlyArrivalMin: Number(e.value), lateAlertMin: Math.max(5, Number(lt.value) || 30), maintenancePerMonth: Number(mp.value) === 2 ? 2 : 1 }) }, ic('save', 's'), t('save'))); };
  const msgs = () => { const m = JSON.parse(JSON.stringify(S().msg)), line = h('input.in', { value: S().sessionLine }), base = h('input.in', { value: S().ratingBase || '', style: { direction: 'ltr' } }); const ins = {};
    const lang = (l) => { ins[l] = { reminder: h('textarea.in', { rows: 5 }, m[l].reminder), dayReminder: h('textarea.in', { rows: 5 }, m[l].dayReminder || ''), doctorVisit: h('textarea.in', { rows: 5 }, m[l].doctorVisit || ''), call: h('textarea.in', { rows: 4 }, m[l].call), titleM: h('input.in', { value: m[l].titleM }), titleF: h('input.in', { value: m[l].titleF }) }; return { id: 'm' + l, icon: 'chat', title: t('msg.' + l), body: () => h('div', { style: { display: 'grid', gap: '10px' } }, fld(t('msgReminder'), ins[l].reminder), fld(t('msgDay'), ins[l].dayReminder), CD.help(t('msgDayVars')), fld(t('msgDoctor'), ins[l].doctorVisit), CD.help(t('msgDoctorVars')), fld(t('msgCall'), ins[l].call), h('.grid.g2', fld(t('titleM'), ins[l].titleM), fld(t('titleF'), ins[l].titleF))) }; };
    const acc = CD.accordion([lang('ar'), lang('en')]); acc.querySelectorAll('.acc-item').forEach((el) => el.querySelector('.acc-h').click()); // build both so values can be read
    return h('div', { style: { display: 'grid', gap: '12px' } }, CD.help(t('vars')), acc, fld(t('msgLine'), line), fld(t('ratingBase'), base), h('button.btn.pri', { onclick: () => { const out = {}; for (const l of ['ar', 'en']) out[l] = { reminder: ins[l].reminder.value, dayReminder: ins[l].dayReminder.value, doctorVisit: ins[l].doctorVisit.value, call: ins[l].call.value, titleM: ins[l].titleM.value, titleF: ins[l].titleF.value }; save({ msg: out, sessionLine: line.value, ratingBase: base.value.trim() }); } }, ic('save', 's'), t('save'))); };
  const printing = () => { const sel = h('select.in', h('option', { value: '' }, t('defaultPrinter'))), paper = h('select.in', ['A4', 'A5', 'thermal', 'sticker', 'custom'].map((k) => h('option', { value: k, selected: S().printer.paper === k }, k === 'custom' ? t('custom') : k))), w = h('input.in', { type: 'number', value: S().printer.customW }), hh = h('input.in', { type: 'number', value: S().printer.customH });
    CD.sys('printers').then((l) => l.forEach((p) => sel.append(h('option', { value: p.name, selected: S().printer.name === p.name }, p.name)))).catch(() => {});
    return h('div', { style: { display: 'grid', gap: '12px' } }, h('.grid.g2', fld(t('printer'), sel), fld(t('paper'), paper), fld(t('customW'), w), fld(t('customH'), hh)), h('button.btn.pri', { onclick: () => save({ printer: { name: sel.value, paper: paper.value, customW: Number(w.value), customH: Number(hh.value) } }) }, ic('save', 's'), t('save'))); };
  const staff = () => { const host = h('div'); const reload = async () => { const c = await CD.call('getCatalog'); draw(c.secretaries); };
    const form = (s) => { const nm = h('input.in', { value: s.name || '' }), role = h('select.in', ['secretary', 'admin'].map((r) => h('option', { value: r, selected: (s.role || 'secretary') === r }, t('r.' + r)))), pin = h('input.in', { type: 'password', placeholder: t('newPin') }); const sel = new Set(s.perms || []); const cbs = {};
      const permBox = h('.perm', ['view_today', 'mark_attendance', 'add_patient', 'edit_patient', 'delete_patient', 'view_calendar', 'view_stats', 'use_tools', 'print', 'manage_settings', 'manage_staff', 'backup', 'view_audit', 'view_payroll', 'manage_payroll', 'manual_tags', 'alert_settings'].map((p) => { const cb = h('input', { type: 'checkbox', checked: sel.has(p) }); cb.onchange = () => (cb.checked ? sel.add(p) : sel.delete(p)); cbs[p] = cb; return h('label.chk.row', cb, t('p.' + p), CD.permNote(p)); }));
      const applyRole = () => { const pre = new Set(CD.rolePreset(role.value)); Object.entries(cbs).forEach(([p, cb]) => { cb.checked = pre.has(p); pre.has(p) ? sel.add(p) : sel.delete(p); }); }; role.addEventListener('change', applyRole); if (!s.id) applyRole();
      const all = (v) => Object.entries(cbs).forEach(([p, cb]) => { cb.checked = v; v ? sel.add(p) : sel.delete(p); });
      return h('div', { style: { display: 'grid', gap: '10px' } }, h('.grid.g2', fld(t('staffName'), nm), fld(t('role'), role), fld(t('pin'), pin)), h('.row', h('b', t('permsT')), h('.sp'), h('button.btn.sm', { onclick: () => all(true) }, t('selAll')), h('button.btn.sm', { onclick: () => all(false) }, t('selNone'))), permBox,
        h('.row', h('button.btn.pri', { onclick: () => CD.try(async () => { await CD.call('saveSecretary', { id: s.id, name: nm.value.trim(), role: role.value, perms: [...sel], code: pin.value || undefined, active: 1 }); CD.toast(t('saved')); reload(); }) }, ic('save', 's'), t('save')), s.id ? h('button.btn.bad', { onclick: () => CD.try(async () => { if (await CD.confirm(t('delConfirm'), { danger: true })) { await CD.call('saveSecretary', { id: s.id, name: s.name, role: s.role, perms: s.perms, active: 0 }); reload(); } }) }, ic('trash', 's'), t('delItem')) : null)); };
    const draw = (list) => CD.mount(host, CD.accordion([...list.filter((x) => x.active).map((x) => ({ id: 's' + x.id, icon: 'users', title: x.name, sub: t('r.' + x.role), body: () => form(x) })), { id: 'snew', icon: 'plus', title: t('newItem'), body: () => form({}) }]));
    reload(); return host; };
  CD.phoneForm = () => { const box = h('.card.inset', { style: { padding: '12px', display: 'grid', gap: '10px' } }); const en = h('input.switch', { type: 'checkbox' }); const info = h('div', { style: { display: 'grid', gap: '6px' } });
    const draw = (st) => { en.checked = !!st.running; CD.mount(info, st.running ? [h('.row', h('small.dim', t('ph.url')), ...st.urls.map((u) => h('b', { style: { direction: 'ltr', userSelect: 'text' } }, u))), h('.row', h('small.dim', t('ph.pin')), h('b', { style: { fontSize: '22px', letterSpacing: '4px', direction: 'ltr', userSelect: 'text' } }, st.pin), h('button.btn.sm', { onclick: () => CD.try(async () => draw(await CD.sys('phonePin'))) }, t('ph.new')))] : h('small.dim', t('ph.off'))); };
    let touched = false; en.addEventListener('change', () => { touched = true; CD.try(async () => draw(await CD.sys('phoneSet', { enabled: en.checked }))); }); CD.sys('phoneStatus').then((st) => { if (!touched) draw(st); }).catch(() => {});
    CD.mount(box, [h('.row', ic('phone', 's'), h('b', t('ph.title'))), h('small.dim', t('ph.help')), h('label.chk.row', en, t('ph.enable')), info]); return box; };
  const licensing = () => { const st = CD.lic || {}; const code = h('input.in', { placeholder: 'XXXX-XXXX-XXXX' }); CD.sys('license').then((x) => { CD.lic = x; });
    if (!CD.PAID) return h('div', { style: { display: 'grid', gap: '12px' } }, h('.card.inset.stat', h('small', t('account')), h('b', { style: { fontSize: '16px' } }, (CD.account && CD.account.username) || t('noAccount'))), h('.row.wrap', CD.account ? h('button.btn', { onclick: async () => { await CD.sys('signOut'); CD.account = null; CD.refresh(); } }, t('signout')) : [h('button.btn.pri', { onclick: () => CD.Auth.openFrom(CD.Auth.login) }, t('login')), h('button.btn', { onclick: () => CD.Auth.openFrom(CD.Auth.register) }, t('create'))]));
    return h('div', { style: { display: 'grid', gap: '12px' } }, h('.grid.g2', h('.card.inset.stat', h('small', t('licStatus')), h('b', { style: { fontSize: '18px' } }, st.status || '—')), h('.card.inset.stat', h('small', t('plan')), h('b', { style: { fontSize: '18px' } }, st.plan || '—')), h('.card.inset.stat', h('small', t('expires')), h('b', { style: { fontSize: '18px' } }, st.expiresAt ? new Date(st.expiresAt).toLocaleDateString('en-GB') : '∞')), h('.card.inset.stat', h('small', t('account')), h('b', { style: { fontSize: '16px' } }, (CD.account && CD.account.username) || t('noAccount')))),
      h('.row.wrap', fld(t('actcode'), code), h('button.btn.pri', { style: { alignSelf: 'end' }, onclick: () => CD.try(async () => { if (!CD.account) return CD.toast(t('act.needLogin'), 'bad'); const r = await CD.cloud('redeem', { code: code.value }); if (!r.ok) throw Object.assign(new Error(r.code), { code: r.code }); CD.toast(t('saved')); CD.lic = await CD.sys('license'); CD.renderMeta(); CD.refresh(); }) }, t('redeem')), h('button.btn', { style: { alignSelf: 'end' }, onclick: () => CD.try(async () => { CD.lic = await CD.sys('heartbeat'); CD.renderMeta(); CD.refresh(); }) }, ic('refresh', 's'), t('heartbeatNow')),
        CD.account ? h('button.btn', { style: { alignSelf: 'end' }, onclick: async () => { await CD.sys('signOut'); CD.account = null; CD.refresh(); } }, t('signout')) : h('button.btn', { style: { alignSelf: 'end' }, onclick: () => CD.Auth.openFrom(CD.Auth.login) }, t('login')))); };
  const audit = () => { const box = h('div'); CD.call('listAudit', { limit: 200 }).then((rows) => CD.mount(box, rows.length ? h('table.tbl', h('thead', h('tr', h('th', t('au.when')), h('th', t('au.who')), h('th', t('au.what')))), h('tbody', rows.map((r) => h('tr', h('td.dim', new Date(r.ts).toLocaleString('en-GB')), h('td', r.actor), h('td', r.action + (r.entity ? ' · ' + r.entity + (r.entity_id ? ' #' + r.entity_id : '') : '')))))) : h('p.dim', t('auditEmpty')))); return box; };
  const replCard = () => {
    const info = h('div', { style: { display: 'grid', gap: '8px' } }), acts = h('.row.wrap'); const msg = (e) => t('rp.' + (e.code && ['LINK_OFFLINE', 'ALREADY_INIT', 'NOT_INIT', 'HUB_TIMEOUT', 'REPL_ALREADY_ON'].includes(e.code) ? e.code : 'ERR'));
    const go = (role) => CD.try(async () => { if (!(await CD.confirm(t(role === 'source' ? 'rp.srcQ' : 'rp.joinQ'), { danger: role === 'join' }))) return; try { await CD.sys('replStart', { role }); CD.toast(t(role === 'join' ? 'rp.importing' : 'rp.started'), 'ok'); } catch (e) { CD.toast(msg(e), 'bad'); } draw(await CD.sys('replStatus')); });
    const draw = (st) => {
      CD.mount(info, [h('.row.wrap', h('b', t(st.on ? 'rp.on' : 'rp.off')), st.on ? h('small.dim', t('rp.role.' + st.role)) : null, h('small.dim', t('rp.link') + ': ' + t(st.link === 'online' ? 'rp.linkOn' : 'rp.linkOff'))), st.on ? h('small.dim', st.pending + ' ' + t('rp.pending') + (st.pulling ? ' · ' + t('rp.importing') : '')) : null, st.lost && !st.on ? h('small', { style: { color: 'var(--warn, var(--acc))' } }, t('rp.lost')) : null]);
      CD.mount(acts, st.on ? [h('button.btn.sm', { onclick: () => CD.try(async () => { if (await CD.confirm(t('rp.stopQ'))) draw(await CD.sys('replOff')); }) }, t('rp.stopBtn'))] : [h('button.btn.pri', { onclick: () => go('source') }, t('rp.src')), h('button.btn', { onclick: () => go('join') }, t('rp.join'))]);
    };
    CD.sys('replStatus').then(draw).catch(() => {}); const rootEl = h('div', { style: { display: 'grid', gap: '12px' } }, h('small.dim', t('rp.help')), info, acts); CD.on('repl:state', draw, rootEl); CD.on('repl:done', () => CD.toast(t('rp.done'), 'ok'), rootEl);
    return rootEl;
  };
  const support = () => { const b = h('button.btn.pri', { onclick: async () => { b.disabled = true; CD.toast(t('sup.opening')); try { await CD.sys('remoteAssist'); CD.toast(t('sup.opened'), 'ok'); } catch (e) { CD.toast(t('sup.' + (['NO_REMOTE_TOOL', 'BLOCKED'].includes(e.code) ? e.code : 'LAUNCH_FAILED')), 'err'); } setTimeout(() => { b.disabled = false; }, 1500); } }, ic('link', 's'), t('sup.btn')); return h('div', { style: { display: 'grid', gap: '10px', justifyItems: 'start' } }, b, h('small.dim', t('sup.sub'))); };
  // which releases this PC receives; checking right after a change shows the newest one and installs it from inside the app
  const channelRow = () => { const s = sel([['stable', t('ap.chStable')], ['all', t('ap.chAll')]], S().updateChannel || 'stable');
    s.onchange = () => save({ updateChannel: s.value }).then(() => CD.checkUpdate(false));
    s.disabled = !(CD.perms || []).includes('manage_settings');
    return h('.row.wrap.upd-ch', fld(t('ap.channel'), s, t('ap.channelH')), h('button.btn', { onclick: () => CD.checkUpdate(false) }, ic('refresh', 's'), t('ap.check'))); };
  const appOpts = () => { const box = h('div', { style: { display: 'grid', gap: '12px' } }); const sw = (checked, label, help, fn) => { const c = h('input.switch', { type: 'checkbox', checked, onchange: () => fn(c) }); return h('label.chk.row', c, label, help ? CD.help(help) : null); };
    CD.sys('autostart', {}).then((a) => CD.mount(box,
      sw(!!a.on, t('ap.auto'), t('ap.autoH'), async (c) => { try { await CD.sys('autostart', { on: c.checked }); CD.toast(t('saved')); } catch (e) { c.checked = !c.checked; CD.toast(e.message, 'bad'); } }),
      sw(S().autoUpdate !== false, t('ap.autoUp'), t('ap.autoUpH'), (c) => save({ autoUpdate: c.checked })),
      channelRow(),
      sw(!!S().backgroundOnMinimize, t('ap.bgMin'), t('ap.bgMinH'), (c) => save({ backgroundOnMinimize: c.checked })),
      sw(!!S().backgroundOnClose, t('ap.bgClose'), t('ap.bgCloseH'), (c) => save({ backgroundOnClose: c.checked })),
      sw(S().sounds !== false, t('ap.sound'), t('ap.soundH'), (c) => { save({ sounds: c.checked }).then(() => { if (c.checked) CD.beep('ok'); }); }),
      h('button.btn.sm', { onclick: () => CD.beep('timer') }, ic('bell', 's'), t('ap.test')))).catch(() => CD.mount(box, h('p.dim', t('ap.desktop')))); return box; };
  const dataIO = () => {
    const F = ['name', 'phone', 'phone2', 'age', 'gender', 'address', 'notes'];
    const imp = () => CD.try(async () => { const r = await CD.sys('importPick'); if (!r) return; const sel = {}; const opt = (cols, f) => [h('option', { value: '' }, '—'), ...cols.map((c, i) => h('option', { value: i, selected: r.map[f] === i }, c))];
      const dup = h('input', { type: 'checkbox', checked: true }); let d;
      F.forEach((f) => { sel[f] = h('select.in', opt(r.columns, f)); });
      d = CD.dialog({ title: t('io.import'), cls: 'wide', body: h('div', { style: { display: 'grid', gap: '12px' } }, h('.row', h('b', r.file), h('span.pill', r.format.toUpperCase()), h('span.pill.ok', t('io.rows', { n: r.count }))),
        CD.help(t('io.mapHelp')), h('.grid.g3', F.map((f) => h('label.fld', h('span', t('io.f.' + f) + (f === 'name' ? ' *' : '')), sel[f]))),
        h('div', { style: { overflow: 'auto', maxHeight: '200px' } }, h('table.tbl', h('thead', h('tr', r.columns.map((c) => h('th', c)))), h('tbody', r.preview.map((row) => h('tr', row.map((c) => h('td.dim', c))))))), h('label.chk.row', dup, t('io.skipDup'))),
        foot: (close) => [h('button.btn', { onclick: () => close() }, t('cancel')), h('button.btn.pri', { onclick: () => CD.try(async () => { const map = {}; F.forEach((f) => { if (sel[f].value !== '') map[f] = Number(sel[f].value); }); if (map.name === undefined) throw new Error(t('io.needName')); const res = await CD.sys('importRun', { map, skipDuplicates: dup.checked }); close(); CD.toast(t('io.done', { a: res.added, s: res.skipped }), 'ok'); }) }, ic('download', 's'), t('io.go'))] }); });
    const exp = (format) => CD.try(async () => { const r = await CD.sys('exportPatients', { format }); if (r) CD.toast(t('io.exported', { n: r.count })); });
    return h('div', { style: { display: 'grid', gap: '14px' } }, h('div', { style: { display: 'grid', gap: '6px' } }, h('b', t('io.import')), h('small.dim', t('io.importSub')), h('div', h('button.btn.pri', { onclick: imp }, ic('download', 's'), t('io.pick')))),
      h('div', { style: { display: 'grid', gap: '6px' } }, h('b', t('io.export')), h('small.dim', t('io.exportSub')), h('.row.wrap', ['xlsx', 'csv', 'json', 'vcf'].map((f) => h('button.btn', { onclick: () => exp(f) }, ic('save', 's'), f.toUpperCase())))));
  };
  // ===================== settings v2: fixed sidebar + one page at a time =====================
  const P = (p) => CD.perms.includes(p);
  const ms = () => P('manage_settings');
  const tagRules = () => {
    const box = h('div', { style: { display: 'grid', gap: '10px' } }); const types = [['missed', t('tr.missed')], ['absent_days', t('tr.absent')], ['no_reply', t('tr.noReply')], ['no_notify', t('tr.noNotify')]];
    const draw = () => CD.try(async () => {
      const [rules, cat] = [await CD.call('listTagRules'), await CD.call('getCatalog')]; CD.catalogCache = cat;
      const row = (r) => {
        const tagSel = h('select.in', cat.tags.map((g) => h('option', { value: g.id, selected: g.id === r.tag_id }, g.name))), logic = h('select.in', h('option', { value: 'or', selected: r.logic !== 'and' }, t('tr.or')), h('option', { value: 'and', selected: r.logic === 'and' }, t('tr.and'))), en = h('input', { type: 'checkbox', checked: !!r.enabled }); const conds = [...r.conds];
        const list = h('div', { style: { display: 'grid', gap: '6px' } });
        const paint = () => CD.mount(list, conds.map((c, i) => h('.row', { style: { gap: '8px', alignItems: 'center' } }, h('select.in', { onchange: (e) => { c.type = e.target.value; } }, types.map(([k, l]) => h('option', { value: k, selected: k === c.type }, l))), h('input.in', { type: 'number', min: 1, max: 365, value: c.n, style: { width: '84px' }, oninput: (e) => { c.n = Number(e.target.value); } }), h('button.btn.sm.flat', { type: 'button', onclick: () => { conds.splice(i, 1); paint(); } }, ic('x', 's')))));
        paint();
        return h('.card.ins', { style: { padding: '10px', display: 'grid', gap: '8px' } }, h('.row.wrap', { style: { gap: '8px', alignItems: 'center' } }, h('label', { style: { display: 'grid', gap: '4px' } }, h('small.dim', t('tr.tag')), tagSel), h('label', { style: { display: 'grid', gap: '4px' } }, h('small.dim', t('tr.logic')), logic), h('label.chk.row', en, t('tr.enabled'))), list,
          h('.row.wrap', { style: { gap: '8px' } }, h('button.btn.sm', { type: 'button', onclick: () => { conds.push({ type: 'missed', n: 2 }); paint(); } }, ic('plus', 's'), t('tr.addCond')), h('.sp'), h('button.btn.sm.pri', { type: 'button', onclick: () => CD.try(async () => { await CD.call('saveTagRule', { id: r.id, tagId: Number(tagSel.value), logic: logic.value, conds, enabled: en.checked }); CD.toast(t('ok')); draw(); }) }, ic('save', 's'), t('save')), r.id ? h('button.btn.sm', { type: 'button', onclick: () => CD.try(async () => { await CD.call('deleteTagRule', { id: r.id }); draw(); }) }, ic('trash', 's'), t('delete')) : null));
      };
      CD.mount(box, [h('small.dim', t('tr.help')), ...rules.map(row),
        h('.row.wrap', { style: { gap: '8px' } }, h('button.btn.sm', { type: 'button', onclick: () => CD.try(async () => { const g = cat.tags[0]; if (!g) return; await CD.call('saveTagRule', { tagId: g.id, logic: 'or', conds: [{ type: 'missed', n: 2 }], enabled: 1 }); draw(); }) }, ic('plus', 's'), t('tr.add')), h('button.btn.sm.pri', { type: 'button', onclick: () => CD.try(async () => { const r = await CD.call('applyTagRules'); CD.toast(t('tr.applied', { n: r.changes })); }) }, ic('refresh', 's'), t('tr.apply')))]);
    }); draw(); return box;
  };
  const card = (k, title, body, sub) => h('section.sx-card', { 'data-k': k }, title ? h('header', h('b', title), sub ? h('small.dim', sub) : null) : null, h('.sx-in', body));
  const grid = (...kids) => h('div.sx-form', ...kids);
  const danger = (items) => h('section.sx-card.sx-danger', { 'data-k': 'danger' }, h('header', ic('warn'), h('b', t('sx.danger')), h('small', t('sx.dangerSub'))),
    items.filter(Boolean).map((it) => h('.sx-drow', h('div', h('b', it.title), h('small.dim', it.text)), h('button.btn.bad', { onclick: () => CD.try(async () => { if (await CD.dangerConfirm({ title: it.title, text: it.confirm || it.text, points: it.points, ok: it.btn })) await it.run(); }) }, ic(it.icon || 'trash', 's'), it.btn))));
  const eclinic = () => { const e = S().eclinic || {}; const en = h('input.switch', { type: 'checkbox', checked: e.enabled }), p = h('input.in', { value: e.path || '', style: { direction: 'ltr' } }), tb = h('select.in'), info = h('div.dim');
    const probe = () => CD.try(async () => { if (!p.value) return; const r = await CD.sys('eclinicProbe', { path: p.value }); CD.mount(tb, r.tables.map((x) => h('option', { value: x.name, selected: e.table === x.name }, `${x.name} (${x.columns.length})`))); info.textContent = r.tables.length + ' tables'; });
    if (e.path) probe();
    return grid(CD.help(t('eHelp')), h('label.chk.row', en, t('eEnable')), fld(t('ePath'), h('.row', p, h('button.btn.sm', { onclick: () => CD.try(async () => { const f = await CD.sys('pickFile'); if (f) { p.value = f; probe(); } }) }, t('ePick')))), fld(t('eTable'), tb), info,
      h('.row', h('button.btn.sm', { onclick: probe }, t('eProbe')), h('button.btn.pri', { onclick: () => save({ eclinic: { enabled: en.checked, path: p.value, table: tb.value, map: {} } }) }, ic('save', 's'), t('save')))); };
  const PAGES = [
    { g: 'profile', items: [
      { id: 'general', icon: 'settings', ok: () => ms() || P('settings_look'), cards: () => [card('look', t('sx.c.look'), look()), card('region', t('sx.c.region'), region()), CD.perms.includes('alert_settings') ? card('alerts', t('al.sx.title'), alertsCard()) : null] },
      { id: 'clinic', icon: 'building', ok: ms, cards: () => [card('clinic', t('sx.c.clinic'), clinic())] },
      { id: 'hours', icon: 'clock', ok: ms, cards: () => [card('hours', t('sx.c.hours'), hoursBody())] }] },
    { g: 'resources', items: [
      { id: 'catalog', icon: 'calendar', ok: ms, cards: () => [card('types', t('types'), catalog('type', typesF, (x) => `${x.name} · ${x.duration_min}′ · ${CD.money(x.price)}`, {})), card('devices', t('devices'), catalog('device', devF, (x) => x.name))] },
      { id: 'therapists', icon: 'steth', ok: ms, cards: () => [card('therapists', t('therapists'), catalog('therapist', thF, (x) => x.name))] },
      { id: 'doctors', icon: 'users', ok: ms, cards: () => [card('queue', t('sx.c.queue'), queue()), card('doctors', t('sx.c.doctors'), catalog('doctor', docF, (x) => x.name + (x.est_min ? ` · ${x.est_min}′` : ''), {}))] },
      { id: 'groups', icon: 'layers', ok: ms, cards: () => [card('groups', t('sx.c.groups'), catalog('group', grF, (x) => x.name))] },
      { id: 'tags', icon: 'tag', ok: ms, cards: () => [card('tags', t('sx.c.tags'), catalog('tag', tagF, (x) => (CD.lang === 'en' && x.name_en ? x.name_en : x.name))), card('rules', t('tr.title'), tagRules()), card('absence', t('sx.c.absence'), absence()), ms() ? card('scan', t('sc.title'), scanCard()) : null, danger([{ title: t('rs.tags'), text: t('rs.tagsQ'), btn: t('rs.tags'), points: [t('rs.tags1'), t('rs.tags2')], run: async () => { const r = await CD.call('resetTags'); CD.toast(t('rs.tagsDone', { n: r.removed })); CD.refresh(); } }, { title: t('rs.notif'), text: t('rs.notifQ'), btn: t('rs.notif'), icon: 'bell', points: [t('rs.notif1'), t('rs.notif2')], run: async () => { const r = await CD.call('resetNotifications'); CD.toast(t('rs.notifDone', { a: r.alerts, w: r.reminders })); CD.refresh(); } }, { title: t('rs.sys'), text: t('rs.sysQ'), btn: t('rs.sys'), icon: 'refresh', points: [t('rs.sys1'), t('rs.sys2')], run: async () => { await CD.call('resetAutomation'); CD.toast(t('saved')); CD.refresh(); } }])] }] },
    { g: 'staff', items: [
      { id: 'staff', icon: 'lock', ok: () => P('manage_staff'), cards: () => [card('staff', t('sx.c.staff'), staff()), card('bio', t('sx.c.bio'), CD.bioPanel())] },
      { id: 'audit', icon: 'activity', ok: () => P('view_audit'), cards: () => [card('audit', t('sx.c.audit'), audit())] }] },
    { g: 'tools', items: [
      { id: 'msgs', icon: 'chat', ok: ms, cards: () => [card('msgs', t('sx.c.msgs'), msgs())] },
      { id: 'print', icon: 'printer', ok: ms, cards: () => [card('printer', t('sx.c.printer'), printing()), card('designer', t('designer'), CD.receiptDesigner())] },
      { id: 'integ', icon: 'plug', ok: ms, cards: () => [card('eclinic', t('sx.c.eclinic'), eclinic()), card('phone', null, CD.phoneForm()), card('microsip', null, CD.microsipForm()), card('api', null, CD.callApiForm()), card('rating', null, CD.ratingApiForm(save))] }] },
    { g: 'system', items: [
      { id: 'app', icon: 'monitor', ok: () => ms() || P('settings_look'), cards: () => [card('app', t('sx.c.app'), appOpts())] },
      { id: 'repl', icon: 'cloud', ok: ms, cards: () => [card('link', null, CD.linkForm()), card('repl', t('set.repl'), replCard()), danger([{ title: t('rp.resetBtn'), text: t('rp.resetQ'), btn: t('rp.resetBtn'), points: [t('rp.reset1'), t('rp.reset2')], run: async () => { try { await CD.sys('replReset'); CD.toast(t('saved')); CD.refresh(); } catch (e) { CD.toast(t('rp.' + (e.code && ['LINK_OFFLINE', 'HUB_TIMEOUT'].includes(e.code) ? e.code : 'ERR')), 'bad'); } } }])] },
      { id: 'support', icon: 'life', ok: () => true, cards: () => [card('support', t('sx.c.support'), support()), card('diag', t('sx.c.diag'), h('div', { style: { display: 'grid', gap: '10px', justifyItems: 'start' } }, h('small.dim', t('sx.diagSub')), h('button.btn', { onclick: () => CD.diagPanel() }, ic('tools', 's'), t('dg.open'))))] },
      { id: 'license', icon: 'shield', ok: () => true, cards: () => [card('license', t(CD.PAID ? 'sx.c.license' : 'sx.c.account'), licensing()), card('backup', t('sx.c.backup'), backup()), P('import_export') ? card('data', t('sx.c.data'), dataIO()) : null, danger([
        { title: t('backupImp'), text: t('imp.q'), btn: t('backupImp'), icon: 'upload', points: [t('sx.imp1'), t('sx.imp2')], run: async () => { const r = await CD.sys('importBackup'); if (r) { CD.toast(t('importDone')); CD.refresh(); } } },
        CD.PAID && CD.account ? { title: t('reqDelete'), text: t('delQ'), btn: t('reqDelete'), points: [t('sx.del1')], run: async () => { const r = await CD.cloud('requestDelete'); if (!r.ok) throw Object.assign(new Error(r.code), { code: r.code }); CD.toast(t('delSent')); } } : null])] },
      { id: 'about', icon: 'info', ok: () => true, cards: () => [card('about', t('sx.c.about'), about()), card('credits', t('credits'), credits())] }] },
  ];
  // search index: [page, card, ...label keys]; every label is looked up in the current language
  const IDX = [['general', 'look', 'language', 'theme', 'pack', 'fontScale', 'cursor', 'reduceMotion', 'autoFit', 'pk.ui', 'pk.head'], ['general', 'region', 'country', 'currency'], ['general', 'alerts', 'al.sx.title', 'al.sx.therapy', 'al.sx.doctor', 'al.sx.late', 'al.sx.assign'], ['clinic', 'clinic', 'clinicName', 'clinicAddr', 'logo', 'doctors', 'phones', 'socials'], ['hours', 'hours', 'open', 'close_', 'applyAll', 'fridaySep'],
    ['catalog', 'types', 'durMin', 'price', 'perDay', 'minGap'], ['catalog', 'devices', 'avgMin', 'dev.types'], ['therapists', 'therapists', 'th.devices', 'sch.title'], ['doctors', 'queue', 'doc.blank'], ['doctors', 'doctors', 'doc.name', 'doc.est', 'doc.fee'], ['groups', 'groups', 'gdays', 'gapDays', 'repeatW', 'gr.perDay'],
    ['tags', 'tags', 'tagName', 'tone', 'effect'], ['tags', 'rules', 'tr.title', 'tr.missed', 'tr.absent', 'tr.noReply', 'tr.noNotify'], ['tags', 'scan', 'sc.title', 'sc.on', 'sc.global'], ['tags', 'absence', 'warnAfter', 'removeAfter', 'earlyMin'], ['staff', 'staff', 'staffName', 'role', 'pin', 'permsT'], ['staff', 'bio', 'sx.c.bio'], ['audit', 'audit', 'sx.c.audit'],
    ['msgs', 'msgs', 'msgReminder', 'msgCall', 'msgLine', 'titleM', 'titleF', 'ratingBase'], ['print', 'printer', 'printer', 'paper', 'customW', 'customH'], ['print', 'designer', 'designer'], ['integ', 'eclinic', 'eEnable', 'ePath', 'eTable'], ['integ', 'phone', 'ph.title', 'ph.enable'], ['integ', 'microsip', 'ms.title'],
    ['integ', 'api', 'api.title', 'api.enable', 'api.port', 'api.keys'], ['integ', 'rating', 'ra.title', 'ra.base'], ['app', 'app', 'ap.auto', 'ap.autoUp', 'ap.channel', 'ap.bgMin', 'ap.bgClose', 'ap.sound'], ['repl', 'link', 'lk.title', 'lk.enable', 'lk.role'], ['repl', 'repl', 'set.repl', 'rp.src', 'rp.join'], ['repl', 'danger', 'rp.resetBtn'],
    ['support', 'support', 'sup.btn'], ['support', 'diag', 'dg.open'], ['license', 'license', 'licStatus', 'plan', 'expires', 'actcode'], ['license', 'backup', 'backupExp', 'backupImp', 'reqBackup'], ['license', 'data', 'io.import', 'io.export'], ['license', 'danger', 'reqDelete'], ['about', 'about', 'version', 'checkUpdate', 'tour.replay'], ['about', 'credits', 'credits']];
  const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

    const LEGACY = { absence: 'tags', data: 'license', bio: 'staff', account: 'license' };
    const groups = PAGES.map((g) => ({ ...g, items: g.items.filter((p) => p.ok()) })).filter((g) => g.items.length);
    const all = groups.flatMap((g) => g.items); const byId = (id) => all.find((p) => p.id === (LEGACY[id] || id));
    let cur = (byId(arg) || byId(sessionStorage.getItem('sx.page')) || all[0]);
    const title = (p) => t(p.id === 'license' && !CD.PAID ? 'set.account' : 'set.' + p.id), sub = (p) => t(p.id === 'license' && !CD.PAID ? 'set.accountSub' : 'set.' + p.id + 'Sub');
    const buttons = new Map(); const ph = h('.sx-ph'), pg = h('.sx-page'), scroller = h('.sx-scroll', ph, pg);
    const show = (p, cardKey) => {
      cur = p; try { sessionStorage.setItem('sx.page', p.id); } catch { /* ok */ }
      buttons.forEach((b, id) => { b.classList.toggle('on', id === p.id); b.setAttribute('aria-current', id === p.id ? 'page' : 'false'); });
      CD.mount(ph, h('h2', title(p)), h('small.dim', sub(p))); CD.mount(pg, p.cards().filter(Boolean)); scroller.scrollTop = 0;
      if (cardKey) { const el = pg.querySelector(`[data-k="${cardKey}"]`); if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); } }
    };
    const nav = h('nav.sx-nav', { 'aria-label': t('set.title') }, groups.map((g) => h('div.sx-g', h('small.sx-gl', t('sx.g.' + g.g)), g.items.map((p) => { const b = h('button.sx-it', { 'data-tip': sub(p), 'aria-label': title(p), onclick: () => show(p) }, h('span.sx-ic', { html: ic(p.icon) }), h('span', title(p))); buttons.set(p.id, b); return b; }))));
    // expandable search
    const inp = h('input.in', { type: 'search', placeholder: t('sx.search'), 'aria-label': t('sx.search'), autocomplete: 'off' }), res = h('.sx-res', { hidden: true }), top = h('.sx-top');
    let hits = [], at = -1;
    const closeSearch = () => { top.classList.remove('open'); res.hidden = true; inp.value = ''; };
    const draw = () => { CD.mount(res, hits.length ? hits.map((x, i) => h('button.sx-hit', { class: i === at ? 'on' : '', onmousedown: (e) => e.preventDefault(), onclick: () => { closeSearch(); show(x.p, x.card); } }, h('b', x.label), h('small.dim', title(x.p) + ' › ' + x.cardTitle))) : h('.sx-none', t('sx.noResults'))); res.hidden = !inp.value.trim(); };
    const ctitle = (ck) => { for (const k of ['sx.c.' + ck, ck]) if (t(k) !== k) return t(k); return ''; };
    const run = () => { const q = norm(inp.value.trim()); hits = []; at = -1; if (q) { const seen = new Set(); const add = (p, card, label, cardTitle) => { const key = p.id + '|' + card + '|' + label; if (!seen.has(key)) { seen.add(key); hits.push({ p, card, label, cardTitle }); } };
      for (const p of all) if (norm(title(p)).includes(q)) add(p, null, title(p), t('sx.pageWord'));
      for (const [pid, ck, ...keys] of IDX) { const p = all.find((x) => x.id === pid); if (!p) continue; const ct = ctitle(ck) || title(p); for (const label of [ct, ...keys.map((k) => t(k))]) if (norm(label).includes(q)) add(p, ck, label, ct); }
      hits = hits.slice(0, 9); if (hits.length) at = 0; } draw(); };
    inp.addEventListener('input', run);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSearch(); e.stopPropagation(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) { at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; draw(); } } else if (e.key === 'Enter' && hits[at]) { const x = hits[at]; closeSearch(); show(x.p, x.card); } });
    inp.addEventListener('blur', () => setTimeout(closeSearch, 120));
    const sbtn = h('button.btn.ico.flat.sx-sb', { 'data-tip': t('sx.search'), 'aria-label': t('sx.search'), onclick: () => { if (top.classList.contains('open') && !inp.value) return closeSearch(); top.classList.add('open'); inp.focus(); } }, h('span', { html: ic('search', 's') }));
    CD.mount(top, h('b.sx-t', t('set.title')), inp, sbtn);
    CD.mount(root, h('.sx', h('aside.sx-side', top, res, nav), h('.sx-main', scroller)));
    show(cur);
};

})();
