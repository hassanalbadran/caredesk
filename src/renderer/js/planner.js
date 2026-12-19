'use strict';
/* Drag & drop session planner: drop the first few sessions on calendar days, the system infers the cycle and fills the rest. */
(() => {
const { h, t, ic } = CD;
CD.addDict({
  'plr.title': 'ترتيب يدوي على الكالندر', 'pl.hint': 'اسحب الجلسة من الأعلى وضعها على أول يوم أو يومين في التقويم (مثلاً: نيرو + سحب + سحب، ثم يوم فارغ، ثم نفس الشيء). النظام يفهم النمط ويكمل باقي الجلسات تلقائياً. اضغط زر الحذف أو اسحب الجلسة لسلة الحذف لإزالتها.',
  'pl.clear': 'مسح الكل', 'pl.apply': 'اعتماد الجدول', 'pl.trash': 'اسحب هنا للحذف', 'pl.pattern': 'النمط', 'pl.total': 'عدد الجلسات', 'pl.ends': 'آخر جلسة', 'pl.unplaced': 'تعذّر وضع {n} جلسة (ازدحام أو أيام مغلقة)', 'pl.none': 'ابدأ بسحب جلسة إلى يوم',
  'pl.past': 'يوم ماضٍ', 'pl.closed': 'يوم مغلق (خارج أوقات الدوام)', 'pl.prevPatterns': 'أنماط سابقة…', 'pl.noPkg': 'أضف نوع جلسة وعدداً أولاً', 'pl.today': 'اليوم', 'pl.usePattern': 'تطبيق نمط سابق', 'pl.applied': 'تم توزيع الجلسات'
}, {
  'plr.title': 'Arrange manually on the calendar', 'pl.hint': 'Drag a session from the top onto the first one or two days (e.g. Neuro + Pull + Pull, then an empty day, then the same again). The system learns the pattern and fills the remaining sessions. Press the remove button or drag a session to the bin to remove it.',
  'pl.clear': 'Clear all', 'pl.apply': 'Use this schedule', 'pl.trash': 'Drop here to delete', 'pl.pattern': 'Pattern', 'pl.total': 'Sessions', 'pl.ends': 'Last session', 'pl.unplaced': '{n} sessions could not be placed (busy or closed days)', 'pl.none': 'Start by dragging a session onto a day',
  'pl.past': 'Past day', 'pl.closed': 'Closed day (outside working hours)', 'pl.prevPatterns': 'Previous patterns…', 'pl.noPkg': 'Add a session type and count first', 'pl.today': 'Today', 'pl.usePattern': 'Apply a previous pattern', 'pl.applied': 'Sessions distributed'
});
const hue = (i) => `hsl(${(i * 67 + 150) % 360} 48% 36%)`;

// One package per row of the form. Rows that are exactly alike are merged; two of the same type with a different time/device/therapist/length stay separate,
// each with its own code (typeId + lane*100000) so the manual planner and the pattern can tell them apart.
CD.packagesOf = (pkgs) => { const out = []; const lanes = new Map(); pkgs.forEach((s) => { const k = Number(s.type.value); const c = Number(s.count.value) || 1; const dev = s.dev.value ? Number(s.dev.value) : null, th = s.th.value ? Number(s.th.value) : null; const st = s.time && s.time.value ? s.time.value : undefined; const du = s.dur && Number(s.dur.value) > 0 ? Number(s.dur.value) : undefined;
  const same = out.find((x) => x.typeId === k && x.deviceId === dev && x.therapistId === th && x.startTime === st && x.duration === du); if (same) { same.count += c; return; }
  const lane = lanes.get(k) || 0; lanes.set(k, lane + 1); out.push({ typeId: k, code: k + lane * 100000, lane, count: c, deviceId: dev, therapistId: th, startTime: st, duration: du }); }); out.forEach((p) => { p.multi = (lanes.get(p.typeId) || 0) > 1; }); return out; };

CD.sessionPlanner = async ({ packages, startDate, tags = [], patientId = null, onApply }) => {
  if (!packages.length) return CD.toast(t('pl.noPkg'), 'bad');
  const cat = await CD.call('getCatalog'); const S = CD.S; const today = CD.iso();
  const typeIdx = new Map(packages.map((p, i) => [p.code ?? p.typeId, i])); const pkgOf = (code) => packages.find((p) => (p.code ?? p.typeId) === code); const tname = (code) => { const base = (cat.types.find((x) => x.id === code % 100000) || {}).name || '?'; const p = pkgOf(code); return p && p.multi ? base + ' ' + (p.lane + 1) + (p.startTime ? ' · ' + CD.fmtT(p.startTime) : '') : base; };
  const ex = new Map(); let ghost = []; let result = null; let pick = null; let timer = 0;
  const first = startDate && startDate >= today ? startDate : today; let cur = new Date(first + 'T12:00:00'); cur.setDate(1);
  const isOpen = (iso) => { const hr = S.hours && S.hours[new Date(iso + 'T12:00:00').getDay()]; return !!(hr && hr.on); };
  const chip = (typeId, o = {}) => { const el = h('div.pl-chip', { style: { '--c': hue(typeIdx.get(typeId) ?? 0) }, draggable: o.ghost ? 'false' : 'true', class: o.ghost ? 'ghost' : '' }, h('span', tname(typeId)), o.time ? h('small', o.time) : null);
    if (!o.ghost) { el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', JSON.stringify(o.from ? { kind: 'move', ...o.from } : { kind: 'new', typeId })); e.dataTransfer.effectAllowed = 'copyMove'; }); }
    if (o.from) el.append(h('button.pl-x', { type: 'button', title: t('delItem'), onclick: (e) => { e.stopPropagation(); remove(o.from.date, o.from.idx); } }, '×')); return el; };
  const remove = (date, idx) => { const l = ex.get(date) || []; l.splice(idx, 1); if (!l.length) ex.delete(date); changed(); };
  const add = (date, typeId) => { if (date < today || !isOpen(date)) return; const l = ex.get(date) || []; l.push(typeId); ex.set(date, l); changed(); };
  const drop = (date) => (e) => { e.preventDefault(); e.currentTarget.classList.remove('over'); let d; try { d = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
    if (d.kind === 'new') add(date, d.typeId); else if (d.kind === 'move') { const l = ex.get(d.date) || []; const [tid] = l.splice(d.idx, 1); if (!l.length) ex.delete(d.date); if (tid != null) add(date, tid); changed(); } };
  let selDay = ''; const durIn = h('input.in', { type: 'number', min: 5, max: 480, step: 5, style: { width: '110px' } });
  const target = () => (pick != null ? packages.filter((p) => (p.code ?? p.typeId) === pick) : packages);
  const stdOf = () => { const p = target()[0]; return p ? ((cat.types.find((x) => x.id === p.typeId) || {}).duration_min || 30) : 30; };
  const picker = CD.availPicker({ calendar: false, get: () => { const p = target()[0] || packages[0]; return { typeId: p.typeId, deviceId: p.deviceId, therapistId: p.therapistId, patientId, duration: Number(durIn.value) > 0 ? Number(durIn.value) : undefined }; },
    onPick: ({ time }) => { if (!time) return; target().forEach((p) => { p.startTime = time; if (Number(durIn.value) > 0) p.duration = Number(durIn.value); }); picked.textContent = `${t('startTime')}: ${CD.fmtT(time)}`; changed(); } });
  const picked = h('small.dim'); durIn.addEventListener('input', () => { target().forEach((p) => { p.duration = Number(durIn.value) > 0 ? Number(durIn.value) : undefined; }); durIn.placeholder = String(stdOf()); picker.refresh(); changed(); });
  const availBox = h('.av-panel', h('.row', h('b', t('av.title')), h('.sp'), h('label.row', { style: { gap: '6px' } }, h('small.dim', t('av.dur')), durIn), picked), picker);
  const palette = h('.pl-pal'), grid = h('.pl-grid'), title = h('b'), info = h('div.pl-info');
  const trash = h('.pl-trash', ic('trash', 's'), t('pl.trash')); trash.addEventListener('dragover', (e) => { e.preventDefault(); trash.classList.add('over'); }); trash.addEventListener('dragleave', () => trash.classList.remove('over'));
  trash.addEventListener('drop', (e) => { e.preventDefault(); trash.classList.remove('over'); try { const d = JSON.parse(e.dataTransfer.getData('text/plain')); if (d.kind === 'move') remove(d.date, d.idx); } catch { /* ignore */ } });
  const loads = new Map(); const loadMonth = () => { const y = cur.getFullYear(), m = cur.getMonth(), n = new Date(y, m + 1, 0).getDate(); const ds = []; for (let d = 1; d <= n; d++) { const iso = CD.iso(new Date(y, m, d, 12)); if (iso >= today && !loads.has(iso)) ds.push(iso); } if (ds.length) { ds.forEach((d) => loads.set(d, 'green')); CD.call('dayLoads', { dates: ds }).then((r) => { ds.forEach((d) => loads.set(d, (r[d] || {}).level || 'green')); draw(); }).catch(() => {}); } };
  const draw = () => {
    loadMonth(); durIn.placeholder = String(stdOf()); title.textContent = cur.toLocaleDateString(CD.lang === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' });
    CD.mount(palette, packages.map((p) => { const el = chip(p.code ?? p.typeId); el.append(h('small', '×' + p.count)); el.addEventListener('click', () => { const c = p.code ?? p.typeId; pick = pick === c ? null : c; draw(); }); if (pick === (p.code ?? p.typeId)) el.classList.add('pick'); return el; }));
    const y = cur.getFullYear(), m = cur.getMonth(), lead = new Date(y, m, 1).getDay(), n = new Date(y, m + 1, 0).getDate(); const cells = [];
    for (let i = 0; i < 7; i++) cells.push(h('.pl-dn', new Date(2023, 0, 1 + i).toLocaleDateString(CD.lang === 'ar' ? 'ar-IQ' : 'en-GB', { weekday: 'short' })));
    for (let i = 0; i < lead; i++) cells.push(h('.pl-day.void'));
    const gh = new Map(); ghost.forEach((b) => { if (!gh.has(b.date)) gh.set(b.date, []); gh.get(b.date).push(b); });
    for (let d = 1; d <= n; d++) {
      const date = CD.iso(new Date(y, m, d, 12)); const past = date < today, closed = !isOpen(date), off = past || closed;
      const cell = h('.pl-day', { class: (off ? 'off ' : '') + (date === today ? 'today ' : '') + (!off && ['red', 'yellow'].includes(loads.get(date)) ? 'lv-' + loads.get(date) : ''), title: past ? t('pl.past') : closed ? t('pl.closed') : (['red', 'yellow'].includes(loads.get(date)) ? CD.lvText(loads.get(date)) : '') }, h('small.pl-n', String(d), ['red', 'yellow'].includes(loads.get(date)) && !off ? ' ' + CD.LV[loads.get(date)].dot : ''));
      if (!off) cell.append(h('i.av-dot.pl-dot', { class: 'lv-' + (loads.get(date) || 'green') }));
      if (date === selDay) cell.classList.add('sel');
      (ex.get(date) || []).forEach((tid, idx) => cell.append(chip(tid, { from: { date, idx } })));
      if (!ex.has(date)) (gh.get(date) || []).forEach((b) => cell.append(chip(b.pkg ?? b.type_id, { ghost: true, time: CD.fmtT(b.time) })));
      if (!off) { cell.addEventListener('dragover', (e) => { e.preventDefault(); cell.classList.add('over'); }); cell.addEventListener('dragleave', () => cell.classList.remove('over')); cell.addEventListener('drop', drop(date)); cell.addEventListener('click', () => { selDay = date; picker.setDate(date); if (pick != null) add(date, pick); else draw(); }); }
      cells.push(cell);
    }
    CD.mount(grid, cells);
    const r = result;
    CD.mount(info, r && r.pattern ? [h('div', h('b', t('pl.pattern') + ': '), r.info ? [h('b', { style: { color: 'var(--acc)' } }, r.info.title), r.info.detail ? h('span.dim', ' · ' + r.info.detail) : null] : r.name), h('div.dim', `${t('pl.total')}: ${r.bookings.length}` + (r.bookings.length ? ` · ${t('pl.ends')}: ${CD.fmtD(r.bookings[r.bookings.length - 1].date)}` : '')), r.unplaced ? h('span.pill.warn', ic('warn', 's'), t('pl.unplaced', { n: r.unplaced })) : null] : h('div.dim', t('pl.none')));
    apply.disabled = !(r && r.bookings && r.bookings.length);
  };
  const changed = () => { draw(); clearTimeout(timer); timer = setTimeout(async () => {
    const examples = [...ex.entries()].map(([date, types]) => ({ date, types }));
    if (!examples.length) { result = null; ghost = []; return draw(); }
    try { result = await CD.call('planFromExamples', { patientId, examples, packages, tags }); ghost = result.bookings; } catch (e) { CD.toast(e.message, 'bad'); }
    draw(); }, 120); };
  const nav = (n) => { cur = new Date(cur.getFullYear(), cur.getMonth() + n, 1, 12); draw(); };
  const apply = h('button.btn.pri', { disabled: true, onclick: () => CD.try(async () => { await CD.call('rememberPattern', { pattern: result.pattern }); onApply(result); win.close_ ? win.close_() : document.querySelector('dialog[open]').close(); CD.toast(t('pl.applied')); }) }, ic('check', 's'), t('pl.apply'));
  const win = CD.dialog({ title: t('plr.title'), cls: 'wide', body: h('div', { style: { display: 'grid', gap: '12px' } }, CD.help(t('pl.hint')), palette,
    h('.row', h('button.btn.ico', { onclick: () => nav(CD.lang === 'ar' ? 1 : -1), html: ic(CD.lang === 'ar' ? 'right' : 'left') }), title, h('button.btn.ico', { onclick: () => nav(CD.lang === 'ar' ? -1 : 1), html: ic(CD.lang === 'ar' ? 'left' : 'right') }), h('.sp'), trash), grid, availBox, info),
    foot: (close) => [h('button.btn', { onclick: () => { ex.clear(); result = null; ghost = []; draw(); } }, t('pl.clear')), h('button.btn', { onclick: () => close() }, t('cancel')), apply] });
  durIn.placeholder = String(stdOf()); draw();
};
})();
