'use strict';
/* Interactive secretary tutorial: a spotlight on the real screen, one small card, progress saved per user (settings key tutorial.progress).
   A step moves on by itself when the person does the real thing (opens the page, clicks the lit element), or with Next / the arrow keys.
   Esc skips. Steps whose menu item the user has no permission for are dropped. Strings live next to each step: [stage, page, selector, advance, 'ar title|ar text', 'en title|en text'] */
(() => {
  const { h, t } = CD;
  const STAGES = [['البداية', 'Start'], ['التقويم', 'Calendar'], ['المرضى', 'Patients'], ['اليوم والجلسات', 'Today'], ['الأطباء', 'Doctors'], ['التنبيهات', 'Alerts'], ['الفريق والرسائل', 'Team'], ['الإعدادات', 'Settings']];
  const STEPS = [
    [1, 'calendar', null, null, 'أهلاً بك في CareDesk|جولة قصيرة على روتين السكرتير الفعلي. اضغط على العنصر المضيء لتتقدم، أو استعمل "التالي". Esc للتخطي، وتستطيع إعادتها من الإعدادات ← حول البرنامج.', 'Welcome to CareDesk|A short tour of the secretary routine. Click the lit element to move on, or use Next. Esc skips it, and you can replay it from Settings > About.'],
    [1, 'calendar', '#rail', null, 'القائمة الجانبية|كل أقسام العمل هنا. تظهر الأقسام بحسب صلاحياتك.', 'Side menu|Every work area is here. You only see the areas you have permission for.'],
    [1, 'calendar', '#ttl-meta', null, 'شريط الحالة|اسم المركز وحالة المزامنة والمستخدم الحالي.', 'Status bar|Centre name, sync state and the current user.'],
    [2, 'calendar', '#nav-calendar', 'route:calendar', 'التقويم|شاشتك الرئيسية. اضغط عليه للعودة إليه من أي مكان.', 'Calendar|Your home screen. Click it to come back from anywhere.'],
    [2, 'calendar', '#main .fcal', null, 'ألوان الأيام|اللون يدل على ازدحام اليوم: الأخضر متاح، والأحمر ممتلئ.', 'Day colours|The colour shows how busy a day is: green is free, red is full.'],
    [2, 'calendar', '#main .fday .tbtn, #main .fcal', null, 'فتح يوم|اضغط على يوم ثم نوع الجلسة لترى الأجهزة وساعاتها.', 'Open a day|Click a day, then a session type, to see its devices and hours.'],
    [2, 'calendar', '#main .fcal', null, 'حجز ونقل سريع|داخل اليوم اضغط ساعة فارغة لإضافة جلسة، أو اسحب الدائرة إلى ساعة أخرى لنقلها.', 'Book and move fast|Inside a day, click a free hour to add a session, or drag a circle to another hour to move it.'],
    [3, 'calendar', '#nav-tools', 'route:tools', 'افتح الأدوات|سجل المراجعين والفريق والرواتب كلها داخل الأدوات.', 'Open Tools|Patient records, team and payroll are all inside Tools.'],
    [3, 'tools', '#tool-patients', 'route:patients', 'افتح سجل المراجعين|اضغط عليه لننتقل إلى القائمة.', 'Open Patient records|Click it to see the list.'],
    [3, 'patients', '#main input.in', null, 'البحث|ابحث بالاسم أو الهاتف أو الباركود. المرشحات بجانبه تضيّق القائمة.', 'Search|Search by name, phone or barcode. The filters next to it narrow the list.'],
    [3, 'patients', '#main .btn.pri', null, 'إضافة مريض|نموذج واحد للبيانات والجلسات، وينبّهك إن كان الاسم مكررًا.', 'Add a patient|One form for details and sessions, and it warns you about duplicate names.'],
    [3, 'patients', '#main table.tbl tbody tr', null, 'ملف المريض|انقر بزر الفأرة الأيمن على الصف لقائمة الإجراءات، أو افتح الملف لتعديل الجلسات وطباعتها.', 'Patient file|Right-click a row for its actions, or open the file to edit and print sessions.'],
    [4, 'patients', '#nav-today', 'route:today', 'افتح اليوم|اضغط على "اليوم" لترى جلسات اليوم كلها.', 'Open Today|Click Today to see all of today\'s sessions.'],
    [4, 'today', '[data-view=tree]', null, 'لوحة اليوم|نوع الجلسة ثم الجهاز ثم بلوكات الساعات، وكل جلسة بطاقة داخل ساعتها.', 'Today board|Session type, then device, then hour blocks, and each session is a card in its hour.'],
    [4, 'today', '[data-act=empty]', null, 'الساعات الفارغة|أظهر الساعات الفارغة أو أخفها. انقر على ساعة فارغة لحجز جلسة فيها.', 'Empty hours|Show or hide the empty hours. Click an empty hour to book a session in it.'],
    [4, 'today', '[data-view=tree] .tb-card, #main', null, 'نقل وحضور|اسحب بطاقة الجلسة إلى ساعة أو جهاز آخر لنقلها (وسيسأل: اليوم فقط أم كل الأيام اللاحقة). الزر الأيمن للحضور والمؤقت.', 'Move and check-in|Drag a session card to another hour or device to move it (it asks: this day only or all later days). Right-click for check-in and the timer.'],
    [5, 'today', '#nav-doctors', 'route:doctors', 'افتح الأطباء|اضغط على "الأطباء" لطابور زيارات الطبيب.', 'Open Doctors|Click Doctors for the doctor visit queue.'],
    [5, 'doctors', '#main .card', null, 'طابور الطبيب|المراجعون الواصلون بالترتيب. زيارات الطبيب منفصلة عن الجلسات العلاجية.', 'Doctor queue|Arrivals in order. Doctor visits are separate from therapy sessions.'],
    [5, 'doctors', '#main .btn.pri', null, 'حجز زيارة|أضف زيارة طبيب جديدة أو حوّل حجزًا من مركز الاتصال.', 'Book a visit|Add a doctor visit or turn a call-centre booking into one.'],
    [6, 'doctors', '#bell', 'click', 'مركز التنبيهات|اضغط على الجرس لتفتحه.', 'Notification centre|Click the bell to open it.'],
    [6, 'calendar', '#bell', null, 'تبويبات التنبيهات|المؤقتات، الحضور، التعارضات، الإدارة، المشاكل. كل تنبيه له زر يحلّه مباشرة.', 'Notification tabs|Timers, attendance, conflicts, admin, problems. Each alert has a button that fixes it right there.'],
    [6, 'calendar', '#nav-settings', null, 'التنبيهات الدائمة|من الإعدادات يمكن تفعيل أو إيقاف كل نوع، وهي تظهر في صفحتها فقط.', 'Persistent alerts|In Settings you can switch each kind on or off, and it only shows on its own page.'],
    [7, 'calendar', '#nav-tools', null, 'الكادر والرواتب|داخل الأدوات: الكادر وبصمة الدوام، ودورة الرواتب من 25 إلى 24.', 'Team and payroll|Inside Tools: staff and fingerprint attendance, and the 25th to 24th payroll cycle.'],
    [7, 'calendar', '#nav-whatsapp', null, 'واتساب|تذكيرات الجلسات ورسائل جاهزة بضغطة واحدة.', 'WhatsApp|Session reminders and ready messages in one click.'],
    [8, 'calendar', '#nav-settings', 'route:settings', 'افتح الإعدادات|اضغط على "الإعدادات".', 'Open Settings|Click Settings.'],
    [8, 'settings', '#main .sx-nav, #main', null, 'أقسام الإعدادات|الأقسام على الجانب، وفي الأعلى بحث يوصلك لأي خيار.', 'Settings areas|Areas on the side, and a search on top that finds any option.'],
    [8, 'settings', null, null, 'جاهز للعمل|ماسح الباركود والحضور التلقائي مع التوكيل يُضبطان من الإعدادات. أعد هذه الجولة متى شئت من حول البرنامج.', 'You are ready|The barcode scanner and automatic check-in are set in Settings. Replay this tour any time from About.']
  ];
  const S = (CD.TUTORIAL_STEPS = STEPS);
  const L = () => (CD.lang === 'en' ? 1 : 0);
  const txt = (s) => s[4 + L()].split('|');
  const KEY = 'tutorial.progress'; let run = null;
  const who = () => (CD.user && (CD.user.name || CD.user.id)) || '_';
  const load = async () => { try { const v = await CD.sys('tutGet'); if (v) return v; } catch { /* use the local copy */ } try { return JSON.parse(localStorage.getItem('cd.tut.' + who()) || 'null'); } catch { return null; } };
  const save = (v) => { try { localStorage.setItem('cd.tut.' + who(), JSON.stringify(v)); } catch { /* ignore */ } CD.sys('tutSet', { v }).catch(() => {}); };
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2; };

  function stop(done) { if (!run) return; const r = run; run = null; clearInterval(r.timer); document.removeEventListener('keydown', r.key, true); document.removeEventListener('click', r.click, true); removeEventListener('resize', r.pos); r.ring.remove(); try { r.card.hidePopover(); } catch { /* ok */ } r.card.remove(); if (done) { try { localStorage.setItem('cd.tour', '1'); } catch { /* ignore */ } save({ i: r.i, done: true }); } if (r.prevFocus && r.prevFocus.focus) r.prevFocus.focus(); }

  CD.tutorial = {
    steps: () => STEPS.length,
    active: () => !!run,
    async start({ force } = {}) {
      if (run) return; let i = 0;
      if (!force) { if (localStorage.getItem('cd.tour')) return; const p = await load(); if (p && p.done) return; if (p && p.i > 0) i = p.i; }
      const list = STEPS.filter((s) => !/^#nav-[a-z]+$/.test(s[2] || '') || document.querySelector(s[2])); // no permission, no step
      const ring = h('div.tut-ring'); const card = h('div.pop.tut-card', { popover: 'manual', role: 'dialog', 'aria-label': t('tour.title') }); document.body.append(ring, card);
      run = { list, i: Math.min(i, list.length - 1), ring, card, prevFocus: document.activeElement };
      run.key = (e) => { if (!run) return; if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.preventDefault(); e.stopPropagation(); stop(true); return; } if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.target.isContentEditable) return; const rtl = document.documentElement.dir === 'rtl'; if (e.key === 'ArrowRight') { e.preventDefault(); rtl ? back() : next(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); rtl ? next() : back(); } };
      run.click = (e) => { const s = run && run.list[run.i]; if (!s || s[3] !== 'click' || !run.el) return; if (run.el.contains(e.target)) setTimeout(() => { if (run && run.list[run.i] === s) go(run.i + 1); }, 200); };
      run.pos = () => place(false);
      document.addEventListener('keydown', run.key, true); document.addEventListener('click', run.click, true); addEventListener('resize', run.pos);
      run.timer = setInterval(tick, 300); show(true);
    }
  };
  const back = () => { if (run && run.i > 0) go(run.i - 1); };
  const next = () => { if (!run) return; const s = run.list[run.i]; if (s[3] && s[3].startsWith('route:') && CD.route.name !== s[3].slice(6)) CD.go(s[3].slice(6)); if (run.i >= run.list.length - 1) stop(true); else go(run.i + 1); };
  const go = (n) => { if (!run) return; run.i = Math.max(0, Math.min(run.list.length - 1, n)); save({ i: run.i, done: false }); show(true); };
  const tick = () => { if (!run) return; const s = run.list[run.i]; if (s[3] && s[3].startsWith('route:') && CD.route.name === s[3].slice(6) && !run.advanced) { run.advanced = true; setTimeout(() => { if (run && run.list[run.i] === s) go(run.i + 1); }, 250); return; } place(false); };
  function show(fresh) {
    const s = run.list[run.i]; run.advanced = false;
    const routeStep = s[3] && s[3].startsWith('route:'); if (!routeStep && CD.route.name !== s[1] && CD.perms.includes('view_today')) CD.go(s[1]);
    setTimeout(() => { if (!run) return; draw(); place(fresh); }, 160);
  }
  function draw() {
    const { list, i, card } = run; const s = list[i]; const [title, body] = txt(s); const last = i === list.length - 1; const st = STAGES[s[0] - 1][L()];
    const pct = Math.round(((i + 1) / list.length) * 100);
    const primary = h('button.btn.pri.sm', { onclick: next }, last ? t('tour.done') : t('tour.next'));
    card.replaceChildren(h('div', { style: { display: 'grid', gap: '10px' } },
      h('.row', h('small.dim', st), h('.sp'), h('small.dim', t('tour.of', { a: i + 1, b: list.length }))),
      h('.tut-bar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': list.length, 'aria-valuenow': i + 1 }, h('i', { style: { width: pct + '%' } })),
      h('b', title), h('div', { style: { lineHeight: 1.8 } }, body),
      s[3] ? h('small.dim', t('tour.doIt')) : null,
      h('.row', h('button.btn.flat.sm', { onclick: () => stop(true) }, t('tour.skip')), h('.sp'), i ? h('button.btn.sm', { onclick: back }, t('tour.prev')) : null, primary)));
    try { card.hidePopover(); } catch { /* ok */ } card.showPopover(); primary.focus({ preventScroll: true });
  }
  function place() {
    if (!run) return; const s = run.list[run.i]; const el = s[2] ? [...document.querySelectorAll(s[2])].find(visible) : null; run.el = el; const { ring, card } = run;
    const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2 - 1, top: innerHeight / 2 - 1, width: 2, height: 2 };
    Object.assign(ring.style, { display: el ? '' : 'none', left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
    const cr = card.getBoundingClientRect(); let top = r.top + r.height + 14; if (top + cr.height > innerHeight - 10) top = Math.max(10, r.top - cr.height - 14); if (!el || r.height > innerHeight * 0.6) top = innerHeight - cr.height - 24; if (!el) top = innerHeight / 2 - cr.height / 2;
    card.style.top = Math.max(10, top) + 'px'; card.style.left = Math.min(Math.max(10, r.left + r.width / 2 - cr.width / 2), innerWidth - cr.width - 10) + 'px';
  }
  CD.addDict({ 'tour.title': 'الجولة التعريفية', 'tour.doIt': 'جرّب بنفسك: اضغط على العنصر المضيء للمتابعة.' }, { 'tour.title': 'Guided tour', 'tour.doIt': 'Try it yourself: click the lit element to continue.' });
  CD.tour = (force) => CD.tutorial.start({ force: !!force });
  const baseEnter = CD.enterApp; CD.enterApp = async (...a) => { await baseEnter(...a); setTimeout(() => CD.tutorial.start(), 800); };
})();
