'use strict';
/* Right-click menus everywhere, special drag cursors, small synthesized sounds. */
(() => {
const { h, t, ic } = CD;
CD.addDict({ 'ctx.cut': 'قص', 'ctx.copy': 'نسخ', 'ctx.paste': 'لصق', 'ctx.selAll': 'تحديد الكل', 'ctx.refresh': 'تحديث الصفحة', 'ctx.pasteHere': 'لصق هنا', 'ctx.clipCut': 'مقصوص', 'ctx.clipCopy': 'منسوخ', },
  { 'ctx.cut': 'Cut', 'ctx.copy': 'Copy', 'ctx.paste': 'Paste', 'ctx.selAll': 'Select all', 'ctx.refresh': 'Refresh', 'ctx.pasteHere': 'Paste here', 'ctx.clipCut': 'cut', 'ctx.clipCopy': 'copied', });

// ---- special cursors: open grab (hover), closed grab (dragging), drop target
const baseCur = CD.applyCursor;
CD.applyCursor = (on) => {
  baseCur(on); const r = document.documentElement.style;
  const open = "<svg xmlns='http://www.w3.org/2000/svg' width='30' height='30' viewBox='0 0 30 30'><circle cx='15' cy='15' r='11' fill='%23235347' stroke='%23DAF1DE' stroke-width='2'/><path d='M9 15h12M15 9v12' stroke='%23DAF1DE' stroke-width='2' stroke-linecap='round' opacity='.9'/><circle cx='15' cy='15' r='2.4' fill='%238EB69B'/></svg>";
  const closed = "<svg xmlns='http://www.w3.org/2000/svg' width='30' height='30' viewBox='0 0 30 30'><circle cx='15' cy='15' r='8' fill='%238EB69B' stroke='%23051F20' stroke-width='2'/><circle cx='15' cy='15' r='3' fill='%23051F20'/><circle cx='15' cy='15' r='13' fill='none' stroke='%238EB69B' stroke-width='1.5' stroke-dasharray='3 4'/></svg>";
  if (on) { r.setProperty('--cgrab', `url("data:image/svg+xml;utf8,${open}") 15 15, grab`); r.setProperty('--cgrabbing', `url("data:image/svg+xml;utf8,${closed}") 15 15, grabbing`); } else { r.removeProperty('--cgrab'); r.removeProperty('--cgrabbing'); }
};
document.addEventListener('dragstart', () => document.body.classList.add('dragging')); document.addEventListener('dragend', () => document.body.classList.remove('dragging'));

// ---- sounds (WebAudio, no files)
let ac = null;
CD.beep = (kind = 'info') => {
  try {
    if (CD.S && CD.S.sounds === false) return; ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const seq = { info: [[660, 0.09]], ok: [[660, 0.08], [880, 0.12]], bad: [[220, 0.2]], timer: [[880, 0.14], [0, 0.06], [880, 0.14], [0, 0.06], [1175, 0.25]] }[kind] || [[660, 0.09]]; let at = ac.currentTime;
    for (const [f, d] of seq) { if (f) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.18, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + d); o.connect(g); g.connect(ac.destination); o.start(at); o.stop(at + d + 0.02); } at += d; }
  } catch { /* audio unavailable */ }
};

// ---- context menu
const reg = new WeakMap(); let menu = null; const subs = new Set();
CD.onCtx = (el, fn) => { reg.set(el, fn); return el; };
CD.closeCtx = () => { for (const x of subs) { try { x.hidePopover(); } catch { /* ok */ } x.remove(); } subs.clear(); if (menu) { try { menu.hidePopover(); } catch { /* ok */ } menu.remove(); menu = null; CD.stackPlace(); } };
// items may carry `need` (a permission key or a list of them); what is not allowed disappears, together with separators left hanging
const allowed = (list) => { const out = [];
  for (let it of list.filter(Boolean)) {
    if (it.need && !CD.can(it.need)) continue;
    if (it.sub) it = { ...it, sub: allowed(it.sub) };
    if (it.sep && (!out.length || out[out.length - 1].sep)) continue;
    out.push(it);
  }
  if (out.length && out[out.length - 1].sep) out.pop(); return out; };
CD.ctx = (e, items) => {
  CD.closeCtx(); items = allowed(items); if (!items.length) return;
  const host = CD.layerHost(e.target); // inside the open modal dialog if there is one, otherwise the dialog would make the menu unclickable
  const mk = (list, sub) => h('div.cmenu' + (sub ? '.sub' : ''), { role: 'menu' }, list.filter(Boolean).map((it) => {
    if (it.sep) return h('hr');
    const row = h('button.ci', { type: 'button', role: 'menuitem', disabled: !!it.disabled, class: it.danger ? 'bad' : '', onmousedown: (ev) => ev.preventDefault() }, it.icon ? ic(it.icon, 's') : h('i'), h('span', it.label), it.hint ? h('small.dim', it.hint) : null, it.sub ? h('span.arr', '›') : null);
    if (it.sub) { let sm = null; let tmr = 0; const cancel = () => clearTimeout(tmr);
      const shut = () => { cancel(); tmr = setTimeout(() => { if (sm) { try { sm.hidePopover(); } catch { /* ok */ } sm.remove(); subs.delete(sm); sm = null; } }, 200); };
      // sub-menus live in their own top-layer popover: a popover clips its children (overflow:auto), which hid the side menu
      const open = () => { cancel(); if (sm) return; sm = h('div.pop.ctxpop.ctxsub', { popover: 'manual' }, mk(it.sub, true)); subs.add(sm); host.append(sm); sm.showPopover();
        const r = row.getBoundingClientRect(), w = sm.offsetWidth, hh = sm.offsetHeight, rtl = getComputedStyle(document.documentElement).direction === 'rtl';
        const right = r.right + 2, left = r.left - w - 2; let x = rtl ? (left >= 6 ? left : right) : (right + w <= innerWidth - 6 ? right : left); x = Math.max(6, Math.min(x, innerWidth - w - 6));
        sm.style.left = x + 'px'; sm.style.top = Math.max(6, Math.min(r.top - 6, innerHeight - hh - 6)) + 'px'; sm.addEventListener('mouseenter', cancel); sm.addEventListener('mouseleave', shut); };
      row.addEventListener('mouseenter', open); row.addEventListener('click', (ev) => { ev.stopPropagation(); open(); }); row.addEventListener('mouseleave', shut); }
    else row.addEventListener('click', () => { CD.closeCtx(); it.onclick && it.onclick(); });
    return row; }));
  menu = h('div.pop.ctxpop', { popover: 'manual' }, mk(items)); host.append(menu); menu.showPopover();
  const r = menu.getBoundingClientRect(); menu.style.left = Math.max(6, Math.min(e.clientX, innerWidth - r.width - 6)) + 'px'; menu.style.top = Math.max(6, Math.min(e.clientY, innerHeight - r.height - 6)) + 'px';
  const first = menu.querySelector('.ci:not([disabled])'); if (first) first.focus();
  menu.addEventListener('keydown', (k) => { const all = [...menu.querySelectorAll('.cmenu:not(.sub) > .ci:not([disabled])')]; const i = all.indexOf(document.activeElement); if (k.key === 'ArrowDown') { all[(i + 1) % all.length].focus(); k.preventDefault(); } else if (k.key === 'ArrowUp') { all[(i - 1 + all.length) % all.length].focus(); k.preventDefault(); } else if (k.key === 'Escape') CD.closeCtx(); });
};
const away = (e) => { if (menu && !menu.contains(e.target) && !(e.target.closest && e.target.closest('.ctxsub'))) CD.closeCtx(); };
document.addEventListener('pointerdown', away, true); window.addEventListener('blur', () => CD.closeCtx()); window.addEventListener('resize', () => CD.closeCtx());

// text fields: cut / copy / paste / select-all
// Right-click menu of a text box. The menu takes focus away from the box, so the selection is captured NOW and the system clipboard is used from the main process
// (execCommand needs focus; navigator.clipboard.readText is denied by the app's permission handler — both made cut/copy/paste silently do nothing).
const FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=button]):not([type=submit]),textarea';
// email / number inputs have no selection API (selectionStart is null and setRangeText throws), so they are handled as "the whole value" instead of silently doing nothing.
// the Windows clipboard, read by the main process; if that IPC call ever fails the renderer asks the browser for it directly
CD.readClip = async () => { try { const x = await CD.sys('pasteText'); if (typeof x === 'string') return x; } catch { /* fall through */ } try { return await navigator.clipboard.readText(); } catch { return ''; } };
const rangeOf = (el) => (el.selectionStart == null ? null : [el.selectionStart, el.selectionEnd]);
const textOf = (el) => { const r = rangeOf(el); return r ? String(el.value || '').slice(r[0], r[1]) : String(el.value || ''); };
const putIn = (el, v, r) => {
  el.focus();
  try { if (!r) throw new Error('no selection api'); el.setRangeText(v, r[0], r[1], 'end'); } catch { el.value = r ? el.value : v; if (r) el.value = String(el.value).slice(0, r[0]) + v + String(el.value).slice(r[1]); }
  el.dispatchEvent(new Event('input', { bubbles: true }));
};
const clean = (el, tx) => String(tx).replace(el.tagName === 'INPUT' ? /[\r\n]+/g : /$^/, ' ');
const fieldMenu = (el) => {
  const ro = el.readOnly || el.disabled; const r = rangeOf(el), sel = r ? r[1] > r[0] : !!el.value, txt = textOf(el);
  const copy = () => CD.sys('copyText', { text: txt }).catch(() => {});
  return [
    !ro && { icon: 'x', label: t('ctx.cut'), disabled: !sel, onclick: async () => { await copy(); putIn(el, '', r || null); if (!r) el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); } },
    { icon: 'save', label: t('ctx.copy'), disabled: !sel, onclick: () => { copy(); el.focus(); if (r) el.setSelectionRange(r[0], r[1]); } },
    !ro && { icon: 'download', label: t('ctx.paste'), onclick: async () => { let tx = ''; try { tx = await CD.readClip(); } catch { /* ignore */ } if (tx) putIn(el, clean(el, tx), r); else el.focus(); } },
    { sep: 1 }, { icon: 'check', label: t('ctx.selAll'), onclick: () => { el.focus(); try { el.select(); } catch { /* no selection api */ } } }];
};
// Keyboard: the browser handles Ctrl+C/X/V itself; when it does nothing (a field kind it cannot handle, or a window that lost its edit commands) the system clipboard of the main process does it.
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return; const k = String(e.key).toLowerCase(); if (!['c', 'x', 'v'].includes(k)) return;
  const el = e.target; if (!el || !el.matches || !el.matches(FIELD)) return; const before = el.value, r = rangeOf(el), txt = textOf(el), ro = el.readOnly || el.disabled;
  if (k === 'c') { if (txt) CD.sys('copyText', { text: txt }).catch(() => {}); return; }
  if (ro) return;
  setTimeout(async () => {
    if (el.value !== before) { if (k === 'x' && txt) CD.sys('copyText', { text: txt }).catch(() => {}); return; }
    if (k === 'x') { if (txt) { await CD.sys('copyText', { text: txt }).catch(() => {}); if (!r) el.value = ''; else putIn(el, '', r); el.dispatchEvent(new Event('input', { bubbles: true })); } return; }
    let tx = ''; try { tx = await CD.readClip(); } catch { /* ignore */ } if (tx) putIn(el, clean(el, tx), r);
  }, 80);
}, true);
document.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  for (let n = e.target; n && n !== document; n = n.parentNode) {
    const fn = reg.get(n); if (fn) { const items = fn(e); if (items && items.length) return CD.ctx(e, items); }
    if (n.matches && n.matches(FIELD)) return CD.ctx(e, fieldMenu(n));
  }
  const sel = String(window.getSelection()); CD.ctx(e, [sel && { icon: 'save', label: t('ctx.copy'), onclick: () => CD.sys('copyText', { text: sel }).catch(() => {}) }, CD.newPatientItem ? CD.newPatientItem({ onDone: () => CD.refresh() }) : null, { icon: 'refresh', label: t('ctx.refresh'), onclick: () => CD.refresh() }]);
});
})();
