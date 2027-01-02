'use strict';
/* Settings > staff: one account. A section tab per part of the app, each with its own on/off switch and actions.
   The catalogue, presets and dependencies come from core/perms.js through permSpec(). */
(() => {
const { h, t, ic } = CD;
CD.addDict({
  'sp.type': 'نوع الحساب', 'sp.custom': 'صلاحيات أحددها', 'sp.full': 'مدير كامل', 'sp.fullNote': 'المدير الكامل يملك كل شيء، ومنه ما يضاف في التحديثات القادمة.', 'sp.customT': 'موظف',
  'sp.noPin': 'حساب المدير بلا رمز سري: أي شخص على هذا الحاسوب يستطيع الدخول به. اكتب رمزاً.', 'sp.pin': 'الرمز السري', 'sp.pinNew': 'اتركه فارغاً بدون تغيير', 'sp.pinNone': 'بلا رمز',
  'sp.start': 'ابدأ من قالب', 'sp.sections': 'أقسام البرنامج', 'sp.show': 'إظهار قسم {s}', 'sp.hidden': 'مخفي عن هذا الموظف', 'sp.on': '{n} من {m}', 'sp.all': 'تحديد كل القسم', 'sp.none': 'إخفاء القسم',
  'sp.needs': 'يحتاج: {x}', 'sp.or': ' أو ', 'sp.notMine': 'ليست ضمن صلاحياتك', 'sp.above': 'صلاحيات هذا الحساب أعلى من صلاحياتك، فلا يمكنك تعديله.',
  'sp.sees': 'سيرى في القائمة', 'sp.seesNone': 'لن يرى أي صفحة غير الإعدادات.', 'sp.save': 'حفظ الموظف', 'sp.del': 'حذف الموظف', 'sp.delQ': 'حذف الموظف «{n}»؟ لن يستطيع الدخول بعدها.', 'sp.noName': 'اكتب اسم الموظف'
}, {
  'sp.type': 'Account type', 'sp.custom': 'Permissions I choose', 'sp.full': 'Full manager', 'sp.fullNote': 'A full manager has everything, including what later updates add.', 'sp.customT': 'Staff',
  'sp.noPin': 'This manager account has no PIN: anyone at this computer can sign in with it. Enter one.', 'sp.pin': 'PIN', 'sp.pinNew': 'Leave empty to keep', 'sp.pinNone': 'No PIN',
  'sp.start': 'Start from a template', 'sp.sections': 'Parts of the app', 'sp.show': 'Show the {s} section', 'sp.hidden': 'Hidden from this person', 'sp.on': '{n} of {m}', 'sp.all': 'Allow the whole section', 'sp.none': 'Hide the section',
  'sp.needs': 'Needs: {x}', 'sp.or': ' or ', 'sp.notMine': 'Not among your own permissions', 'sp.above': 'This account has more permissions than yours, so you cannot change it.',
  'sp.sees': 'Will see in the menu', 'sp.seesNone': 'Will see no page except Settings.', 'sp.save': 'Save staff member', 'sp.del': 'Delete staff member', 'sp.delQ': 'Delete “{n}”? They will no longer be able to sign in.', 'sp.noName': 'Enter the staff member’s name'
});

const FULL = ['admin', 'god', 'manager'];
// what the section switch turns on: opening the section, never a destructive action
const ON = { sessions: ['today.view', 'calendar.view'], doctor: ['doctor.view'], patients: ['patients.view'], wa: ['wa.view'], tools: ['tools.stats', 'tools.absent', 'tools.calls', 'tools.rating'], staff: ['staff.view'], payroll: ['payroll.view'], history: ['history.view'], settings: ['settings.look'], general: ['print'] };
const PAGES = [['today', 'today.view'], ['calendar', 'calendar.view'], ['doctors', 'doctor.view'], ['whatsapp', 'wa.view'], ['patients', 'patients.view'], ['staff', 'staff.view'], ['payroll', 'payroll.view'], ['history', 'history.view']];
let spec = null, uid = 0;

CD.staffForm = (s, reload) => {
  const host = h('div.sp', CD.skeleton ? CD.skeleton(4) : null);
  (async () => { spec = spec || await CD.call('permSpec'); build(host, s, reload); })().catch((e) => CD.toast(e.message, 'bad'));
  return host;
};

function build(host, s, reload) {
  const L = CD.lang === 'en' ? 'en' : 'ar', iAmFull = FULL.includes(CD.role), mine = new Set(CD.perms);
  const may = (k) => iAmFull || mine.has(k);
  const keyLabel = {}; for (const g of spec.groups) for (const [k, ar, en] of g.items) keyLabel[k] = L === 'en' ? en : ar;
  const preset = (id) => spec.presets.find((p) => p.id === id);
  const sel = new Set(s.id ? s.allowed || [] : preset('secretary').perms.filter(may));
  let full = FULL.includes(s.role), cur = spec.groups[0].id; const stash = {};
  const locked = !iAmFull && !!s.id && (FULL.includes(s.role) || (s.allowed || []).some((k) => !mine.has(k)));
  const n = ++uid;

  const nm = h('input.in', { value: s.name || '', autocomplete: 'off', disabled: locked });
  const pin = h('input.in', { type: 'password', placeholder: s.id && s.has_code ? t('sp.pinNew') : t('sp.pinNone'), autocomplete: 'new-password', disabled: locked });
  const pinWarn = h('p.note.sp-warn', { role: 'status' }, ic('warn', 's'), ' ', t('sp.noPin'));
  const type = h('div.seg', { role: 'radiogroup', 'aria-label': t('sp.type') });
  const body = h('div.sp-body'), sees = h('div.sp-sees', { 'aria-live': 'polite' });

  const alive = (k) => !spec.needs[k] || spec.needs[k].some((x) => sel.has(x)); // an action only counts while its page is open
  const chosen = () => spec.groups.flatMap((g) => g.items.map((i) => i[0])).filter((k) => sel.has(k) && alive(k));
  const drawType = () => {
    const opt = (val, label) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(full === val), class: full === val ? 'on' : '', disabled: locked, onclick: () => { full = val; draw(); } }, label);
    CD.mount(type, [opt(false, t('sp.custom')), iAmFull || full ? opt(true, t('sp.full')) : null]);
  };
  const drawWarn = () => { pinWarn.hidden = !(full && !pin.value && !(s.id && s.has_code)); };
  pin.addEventListener('input', drawWarn);
  const drawSees = () => {
    const keys = new Set(chosen()), pages = PAGES.filter(([, k]) => full || keys.has(k)).map(([p]) => t('nav.' + p));
    if (!pages.length && ['tools.stats', 'tools.absent', 'tools.calls', 'tools.rating'].some((k) => keys.has(k))) pages.push(t('nav.tools'));
    CD.mount(sees, pages.length ? [h('b', t('sp.sees') + ':'), ' ', pages.join(L === 'en' ? ', ' : '، ')] : h('b', t('sp.seesNone')));
  };

  const groupKeys = (g) => g.items.map((i) => i[0]);
  const count = (g) => { const keys = chosen(); return groupKeys(g).filter((k) => keys.includes(k)).length; };
  const setGroup = (g, on) => {
    const keys = groupKeys(g);
    if (on) { const back = (stash[g.id] || ON[g.id] || keys).filter(may); (back.length ? back : keys.filter(may)).forEach((k) => sel.add(k)); }
    else { const had = keys.filter((k) => sel.has(k)); if (had.length) stash[g.id] = had; keys.forEach((k) => { if (may(k)) sel.delete(k); }); }
  };

  const drawEditor = (focus) => {
    if (full) return CD.mount(body, h('p.note', t('sp.fullNote')));
    const now = chosen(), same = (p) => { const w = p.perms.filter(may); return w.length === now.length && w.every((k) => now.includes(k)); };
    const presets = h('div.sp-presets', h('span.dim', t('sp.start')), spec.presets.map((p) => h('button.btn.sm', { type: 'button', 'data-preset': p.id, class: same(p) ? 'pri' : '', 'aria-pressed': String(same(p)), disabled: locked, onclick: () => { sel.clear(); p.perms.filter(may).forEach((k) => sel.add(k)); drawEditor(`[data-preset="${p.id}"]`); } }, p[L])));

    const tabs = h('div.sp-tabs', { role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': t('sp.sections') });
    const go = (id) => { cur = id; drawEditor(`[data-tab="${id}"]`); };
    spec.groups.forEach((g, i) => {
      const c = count(g), name = g[L];
      const sw = h('input.switch', { type: 'checkbox', checked: c > 0, disabled: locked || !groupKeys(g).some(may), 'aria-label': t('sp.show', { s: name }), 'data-sw': g.id });
      sw.addEventListener('change', () => { setGroup(g, sw.checked); cur = g.id; drawEditor(`[data-sw="${g.id}"]`); });
      const tab = h('button.sp-tab', { type: 'button', role: 'tab', id: `sp${n}-t-${g.id}`, 'data-tab': g.id, 'aria-selected': String(g.id === cur), 'aria-controls': `sp${n}-p`, tabindex: g.id === cur ? '0' : '-1', onclick: () => go(g.id),
        onkeydown: (e) => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (d) { e.preventDefault(); go(spec.groups[(i + d + spec.groups.length) % spec.groups.length].id); } } },
        h('span', { html: ic(g.icon, 's') }), h('span.sp-name', name), h('small.sp-n', c ? `${c}/${g.items.length}` : '—'));
      tabs.append(h('div.sp-row', { class: (g.id === cur ? 'on' : '') + (c ? '' : ' off') }, tab, sw));
    });

    const g = spec.groups.find((x) => x.id === cur), c = count(g);
    const items = g.items.map(([k]) => {
      const why = !may(k) ? t('sp.notMine') : !alive(k) ? t('sp.needs', { x: spec.needs[k].map((x) => keyLabel[x]).join(t('sp.or')) }) : '';
      const cb = h('input', { type: 'checkbox', 'data-perm': k, checked: sel.has(k) && alive(k), disabled: locked || !!why });
      cb.addEventListener('change', () => { cb.checked ? sel.add(k) : sel.delete(k); drawEditor(`[data-perm="${k}"]`); });
      return h('label.sp-item', { class: why ? 'no' : '' }, cb, h('span', keyLabel[k], why ? h('small', why) : null));
    });
    const panel = h('div.sp-panel', { role: 'tabpanel', id: `sp${n}-p`, 'aria-labelledby': `sp${n}-t-${g.id}` },
      h('div.sp-ph', h('b', g[L]), h('small.dim', c ? t('sp.on', { n: c, m: g.items.length }) : t('sp.hidden')), h('span.sp-grow'),
        h('button.btn.sm.flat', { type: 'button', 'data-act': 'all', disabled: locked, onclick: () => { groupKeys(g).filter(may).forEach((k) => sel.add(k)); drawEditor('[data-act="all"]'); } }, t('sp.all')),
        h('button.btn.sm.flat', { type: 'button', 'data-act': 'none', disabled: locked || !c, onclick: () => { setGroup(g, false); drawEditor(`[data-tab="${g.id}"]`); } }, t('sp.none'))),
      items);
    CD.mount(body, [presets, h('div.sp-split', tabs, panel)]);
    drawSees();
    if (focus) { const el = body.querySelector(focus); if (el && !el.disabled) el.focus(); }
  };
  const draw = () => { drawType(); drawWarn(); drawEditor(); drawSees(); };

  const send = (extra) => CD.call('saveSecretary', { id: s.id, active: 1, ...extra });
  const save = () => CD.try(async () => {
    if (!nm.value.trim()) { nm.focus(); return CD.toast(t('sp.noName'), 'bad'); }
    await send({ name: nm.value.trim(), role: full ? 'admin' : 'secretary', perms: full ? ['v2'] : ['v2', ...chosen()], code: pin.value || undefined });
    CD.toast(t('saved'));
    const me = s.id && CD.user && s.id === CD.user.id ? await CD.call('whoami') : null; // my own account changed: rebuild the menu at once
    if (me) { CD.perms = me.perms; CD.role = me.role; CD.layout(); CD.go(CD.canOpen('settings') ? 'settings' : CD.home()); } else reload();
  });
  const remove = () => CD.try(async () => {
    if (!(await CD.confirm(t('sp.delQ', { n: s.name }), { danger: true, ok: t('sp.del') }))) return;
    await send({ name: s.name, role: s.role, perms: s.perms, active: 0 }); reload();
  });

  CD.mount(host, [
    locked ? h('p.note.sp-warn', ic('lock', 's'), ' ', t('sp.above')) : null,
    h('.grid.g2', h('label.fld', h('span', t('staffName')), nm), h('label.fld', h('span', t('sp.pin')), pin)),
    h('div.sp-type', h('span.dim', t('sp.type')), type), pinWarn, body, sees,
    h('.row.wrap', h('button.btn.pri', { type: 'button', 'data-act': 'save', disabled: locked, onclick: save }, ic('save', 's'), t('sp.save')), s.id ? h('button.btn.bad', { type: 'button', 'data-act': 'del', disabled: locked, onclick: remove }, ic('trash', 's'), t('sp.del')) : null)
  ]);
  draw();
}
})();
