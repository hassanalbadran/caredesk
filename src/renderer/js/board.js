'use strict';
/* Today board: session type -> device columns -> hour blocks. Sessions are cards inside their hour; empty hours can be shown (click to book) or folded into a thin
   "free" line. Drag a card onto any hour (or another device of the same type) to move it; the app then asks: this day only, or this and every later day. */
CD.addDict({
  'tb.showEmpty': 'إظهار الساعات الفارغة', 'tb.hideEmpty': 'إخفاء الساعات الفارغة', 'tb.free': 'فارغ', 'tb.book': 'حجز', 'tb.freeRange': 'فارغ {a} – {b}', 'tb.addHere': 'حجز جلسة في هذه الساعة',
  'tb.moveQ': 'نقل الجلسة', 'tb.moveWhere': 'من {a} إلى {b}', 'tb.scopeQ': 'هل تريد تغيير مكان الجلسة لهذا اليوم فقط أم لكل الأيام اللاحقة لهذا المريض؟', 'tb.one': 'هذا اليوم فقط', 'tb.all': 'هذا اليوم وكل الأيام اللاحقة',
  'tb.moved': 'تم نقل الجلسة', 'tb.movedN': 'تم نقل {n} جلسات', 'tb.skipped': 'تعذّر نقل {n} جلسة لاحقة لوجود تعارض: {d}', 'tb.cant': 'تعذّر النقل', 'tb.locked': 'الجلسة بدأت أو انتهت ولا يمكن نقلها',
  'tb.i.device': 'الجهاز محجوز مع {w} ({a}–{b})', 'tb.i.therapist': 'المعالج مشغول مع {w} ({a}–{b})', 'tb.i.patient': 'للمريض جلسة أخرى في هذا الوقت ({a}–{b})', 'tb.i.block': 'هذا الوقت محجوب', 'tb.i.off_day': 'اليوم مغلق', 'tb.i.outside_hours': 'خارج ساعات الدوام',
  'tb.devNone': 'بدون جهاز', 'tb.n': '{n} جلسات', 'tb.1': 'جلسة واحدة', 'tb.0': 'لا جلسات', 'tb.cancel': 'إلغاء', 'tb.dragHint': 'اسحب الجلسة إلى ساعة أخرى أو جهاز آخر لنقلها', 'tb.now': 'الآن'
}, {
  'tb.showEmpty': 'Show empty hours', 'tb.hideEmpty': 'Hide empty hours', 'tb.free': 'Free', 'tb.book': 'Book', 'tb.freeRange': 'Free {a} – {b}', 'tb.addHere': 'Book a session in this hour',
  'tb.moveQ': 'Move session', 'tb.moveWhere': 'from {a} to {b}', 'tb.scopeQ': 'Change this session for this day only, or for all later days of this patient?', 'tb.one': 'This day only', 'tb.all': 'This day and all later days',
  'tb.moved': 'Session moved', 'tb.movedN': '{n} sessions moved', 'tb.skipped': '{n} later sessions could not move because of a clash: {d}', 'tb.cant': 'Could not move', 'tb.locked': 'The session has started or finished and cannot be moved',
  'tb.i.device': 'The device is taken by {w} ({a}–{b})', 'tb.i.therapist': 'The therapist is busy with {w} ({a}–{b})', 'tb.i.patient': 'The patient has another session at this time ({a}–{b})', 'tb.i.block': 'This time is blocked', 'tb.i.off_day': 'The day is closed', 'tb.i.outside_hours': 'Outside working hours',
  'tb.devNone': 'No device', 'tb.n': '{n} sessions', 'tb.1': '1 session', 'tb.0': 'No sessions', 'tb.dragHint': 'Drag a session to another hour or device to move it', 'tb.now': 'Now'
});
(() => {
  const { h, t, ic } = CD; const hue = (i) => `hsl(${(Number(i) * 67 + 150) % 360} 48% 46%)`; const m = (x) => { const [a, b] = String(x).split(':').map(Number); return a * 60 + b; };
  const why = (i) => t('tb.i.' + i.kind, { w: i.with || '', a: i.from ? CD.fmtT(i.from) : '', b: i.to ? CD.fmtT(i.to) : '' });
  const problem = (r) => CD.dialog({ title: t('tb.cant'), cls: 'sm', body: h('ul', { style: { margin: 0, paddingInlineStart: '18px', display: 'grid', gap: '6px' } }, (r.issues || []).map((i) => h('li', why(i)))), foot: (close) => [h('button.btn.pri', { onclick: () => close() }, t('close'))] });

  CD.todayBoard = ({ wrap, rows, cat, st, hours, reload, onAtt }) => {
    const today = st.date === CD.iso(); const nowH = today ? new Date().getHours() : -1; const searching = !!(st.q || st.therapistId);
    const show = !!st.showEmpty && !searching; let drag = null;
    const openH = Math.floor(m(hours.open) / 60), closeH = Math.ceil(m(hours.close) / 60);
    const byType = new Map(); for (const b of rows) { const k = b.type_id || 0; if (!byType.has(k)) byType.set(k, []); byType.get(k).push(b); }
    const types = cat.types.filter((x) => byType.has(x.id) || show).filter((x) => !st.typeId || String(x.id) === String(st.typeId)); if (byType.has(0)) types.push({ id: 0, name: '—' });
    const devName = (id) => (cat.devices.find((d) => d.id === id) || {}).name || t('tb.devNone');

    const nextFree = (list, hour, dur) => { let tt = hour * 60; for (const o of list) { const s = m(o.time), e = m(o.end_time); if (s < tt + dur && e > tt) tt = e; } return tt; };
    async function drop(b, dev, hour, devRows) {
      const tt = nextFree(devRows.filter((x) => x.id !== b.id), hour, m(b.end_time) - m(b.time)); const time = String(Math.floor(tt / 60)).padStart(2, '0') + ':' + String(tt % 60).padStart(2, '0');
      if (dev === (b.device_id || null) && time === b.time) return;
      const ask = await new Promise((res) => { const d = CD.dialog({ title: t('tb.moveQ'), cls: 'sm', onClose: () => res(null), body: h('div', { style: { display: 'grid', gap: '10px' } }, h('b', b.patient_name), h('div.dim', t('tb.moveWhere', { a: `${devName(b.device_id)} ${CD.fmtT(b.time)}`, b: `${devName(dev)} ${CD.fmtT(time)}` })), h('p', { style: { margin: 0, lineHeight: 1.8 } }, t('tb.scopeQ'))),
        foot: (close) => [h('button.btn.pri', { onclick: () => { res('one'); close(); } }, t('tb.one')), h('button.btn', { onclick: () => { res('following'); close(); } }, t('tb.all')), h('button.btn.flat', { onclick: () => { res(null); close(); } }, t('tb.cancel'))] }); });
      if (!ask) return;
      await CD.try(async () => {
        let r; try { r = await CD.call('moveSession', { id: b.id, time, deviceId: dev, scope: ask }); } catch (e) { if (/LOCKED/.test(String(e.message || e.code))) { CD.toast(t('tb.locked')); return; } throw e; }
        if (!r.ok) { problem(r); return; }
        CD.toast(r.moved > 1 ? t('tb.movedN', { n: r.moved }) : t('tb.moved'));
        if (r.skipped && r.skipped.length) CD.toast(t('tb.skipped', { n: r.skipped.length, d: r.skipped.slice(0, 3).map((s) => CD.fmtD(s.date)).join('، ') }));
        reload();
      });
    }

    const card = (b) => { const locked = !CD.can('sessions.move') || b.eff === 'attended' || b.status === 'in_session'; const on = b.eff === 'attended';
      const el = h('div.tb-card', { 'data-id': b.id, 'data-s': b.eff === 'missed' ? 'missed' : b.eff === 'attended' ? 'attended' : b.status, draggable: locked ? 'false' : 'true', tabindex: 0, role: 'button', 'aria-label': `${b.patient_name} ${CD.fmtT(b.time)}`,
        onclick: (e) => { if (!e.target.closest('.att')) CD.bookingInfo(b, b.device_name || ''); }, onkeydown: (e) => { if (e.key === 'Enter' && e.target === el) CD.bookingInfo(b, b.device_name || ''); } },
        h('div.tb-main', h('b.tb-name', b.patient_name), h('div.tb-meta', h('span.ltr', `${CD.fmtT(b.time)}–${CD.fmtT(b.end_time)}`), b.therapist_name ? h('span', b.therapist_name) : null, b.pack ? h('span', CD.packTag(b)) : null, CD.longMark ? CD.longMark(b) : null)),
        h('button.att', { type: 'button', class: on ? 'on' : '', disabled: !CD.can('sessions.attend'), 'aria-label': t('attended'), 'data-tip': CD.can('sessions.attend') ? t('attended') : t('err.FORBIDDEN'), html: ic('check', 's'), onclick: () => CD.try(async () => { if (on && !(await CD.confirm(t('undoAtt')))) return; const r = await CD.call('setAttendance', { id: b.id, attended: !on }); reload(); CD.badge(); if (r.notice) CD.showGap(r.notice); }) }));
      if (!locked) { el.addEventListener('dragstart', (e) => { drag = b; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(b.id)); setTimeout(() => { wrap.classList.add('dragging'); el.classList.add('is-drag'); }); }); el.addEventListener('dragend', () => { drag = null; wrap.classList.remove('dragging'); wrap.querySelectorAll('.drop-ok').forEach((x) => x.classList.remove('drop-ok')); el.classList.remove('is-drag'); }); }
      return CD.onCtx(el, () => CD.sessionMenu(b, { onDone: () => reload() })); };

    const target = (el, ty, dev, hour, devRows) => { el.addEventListener('dragover', (e) => { if (drag && (drag.type_id || 0) === ty) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; el.classList.add('drop-ok'); } }); el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('drop-ok'); });
      el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('drop-ok'); if (drag && (drag.type_id || 0) === ty) { const b = drag; drag = null; drop(b, dev, hour, devRows); } }); return el; };
    const book = (ty, dev, hour) => () => CD.addSessionDialog({ date: st.date, hour, typeId: ty || undefined, deviceId: dev || undefined, onDone: () => reload() });

    const column = (ty, dv, tr) => {
      const dr = tr.filter((b) => (b.device_id || null) === dv.id); const hs = new Set(dr.map((b) => Number(b.time.slice(0, 2)))); const lo = Math.min(openH, ...hs), hi = Math.max(closeH, ...[...hs].map((x) => x + 1));
      const col = h('.tb-col', { 'data-dev': dv.id }, h('.tb-colh', h('b', dv.name), h('.sp'), h('small.dim', dr.length ? (dr.length === 1 ? t('tb.1') : t('tb.n', { n: dr.length })) : t('tb.0'))));
      let run = null; const flush = () => { if (run) { const a = run; run = null; const add = CD.can('sessions.add'); const g = h(add ? 'button.tb-gap' : 'div.tb-gap.ro', add ? { type: 'button', 'aria-label': t('tb.addHere'), onclick: book(ty.id, dv.id, a.from) } : {}, h('span', t('tb.freeRange', { a: CD.fmtT(String(a.from).padStart(2, '0') + ':00'), b: CD.fmtT(String(a.to + 1).padStart(2, '0') + ':00') }))); col.append(target(g, ty.id, dv.id, a.from, dr)); } };
      for (let hr = lo; hr < hi; hr++) {
        const here = dr.filter((b) => Number(b.time.slice(0, 2)) === hr);
        if (!here.length && !hours.closed) { run = run ? { ...run, to: hr } : { from: hr, to: hr }; } else flush();
        const used = here.reduce((n, b) => n + (m(b.end_time) - m(b.time)), 0);
        const row = h('.tb-hr', { class: (here.length ? '' : 'empty ') + (hr === nowH ? 'now' : ''), 'data-hour': hr }, h('.tb-t', CD.fmtT(String(hr).padStart(2, '0') + ':00'), hr === nowH ? h('i', t('tb.now')) : null),
          h('.tb-body', here.map(card), !here.length ? (!CD.can('sessions.add') ? h('div.tb-add.ro', h('span.tb-lbl', t('tb.free'))) : h('button.tb-add', { type: 'button', 'aria-label': t('tb.addHere'), onclick: book(ty.id, dv.id, hr) }, h('span', { html: ic('plus', 's') }), h('span.tb-lbl', t('tb.book')))) : (used < 50 && show && CD.can('sessions.add') ? h('button.tb-add.slim', { type: 'button', 'aria-label': t('tb.addHere'), onclick: book(ty.id, dv.id, hr), html: ic('plus', 's') }) : null)));
        col.append(target(row, ty.id, dv.id, hr, dr));
      }
      flush(); return col;
    };
    wrap.classList.toggle('show-empty', show);
    if (!rows.length && searching) return CD.mount(wrap, CD.empty({ icon: 'search', title: t('td.empty') }));
    CD.mount(wrap, CD.can('sessions.move') ? h('small.dim.tb-hint', t('tb.dragHint')) : null, types.map((ty) => { const tr = byType.get(ty.id) || []; const dn = tr.filter((b) => b.eff === 'attended').length;
      const devs = cat.devices.filter((d) => (d.typeIds || []).includes(ty.id) && (!st.deviceId || String(d.id) === String(st.deviceId))).map((d) => ({ id: d.id, name: d.name })); if (tr.some((b) => !b.device_id)) devs.push({ id: null, name: t('td.noDev') });
      for (const b of tr) if (b.device_id && !devs.some((d) => d.id === b.device_id)) devs.push({ id: b.device_id, name: b.device_name || '#' + b.device_id });
      return h('section.tb-type', { 'data-type': ty.id, style: { '--c': hue(ty.id) } }, h('header.tb-th', h('i.tb-dot'), h('b', ty.name), h('span.pill', `${tr.length} ${t('td.sessions')}`), h('span.pill.ok', `${dn} ${t('td.done')}`)), h('.tb-cols', { class: devs.length >= 4 ? 'dense' : '' }, devs.map((dv) => column(ty, dv, tr))));
    }));
  };
})();
