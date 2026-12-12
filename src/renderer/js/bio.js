'use strict';
/* Settings > Fingerprint: find the terminals on the network, choose which PC reads them, and link each person to the number the terminal knows them by. */
(() => {
const { h, t, ic } = CD;
CD.addDict({
  saved: 'تم الحفظ', 'set.bio': 'البصمة والحضور', 'set.bioSub': 'ربط أجهزة البصمة وتسجيل الحضور تلقائياً', 'bio.collector': 'هذا الحاسوب يقرأ جهاز البصمة', 'bio.collectorHelp': 'فعّل الخيار على حاسوب واحد فقط في المركز، وإلا سُجّلت كل بصمة أكثر من مرة. يبقى الحاسوب متصلاً بالجهاز ويلتقط البصمات لحظة حدوثها.',
  'bio.devices': 'أجهزة البصمة', 'bio.scan': 'بحث عن أجهزة', 'bio.scanning': 'جارٍ البحث في الشبكة…', 'bio.scanNone': 'لم يُعثر على جهاز. تأكد أن الجهاز موصول بنفس الشبكة، أو أضفه يدوياً بعنوانه.', 'bio.add': 'إضافة يدوية', 'bio.noDevices': 'لا يوجد جهاز بعد. ابدأ بالبحث في الشبكة.',
  'bio.found': 'أجهزة وُجدت في الشبكة', 'bio.use': 'إضافة', 'bio.known': 'مضاف', 'bio.locked': 'محمي بكلمة مرور', 'bio.test': 'فحص الاتصال', 'bio.pull': 'سحب السجلات', 'bio.remove': 'حذف الجهاز',
  'bio.state.off': 'غير متصل', 'bio.state.connecting': 'جارٍ الاتصال', 'bio.state.online': 'متصل', 'bio.state.offline': 'انقطع الاتصال', 'bio.lastPunch': 'آخر بصمة {t}', 'bio.err.AUTH': 'كلمة مرور الجهاز غير صحيحة', 'bio.err.NO_REPLY': 'الجهاز لا يرد',
  'bio.f.name': 'اسم الجهاز', 'bio.f.ip': 'عنوان IP', 'bio.f.port': 'المنفذ', 'bio.f.key': 'كلمة مرور الجهاز (إن وُجدت)', 'bio.tested': 'متصل بالجهاز: {n}', 'bio.pulled': 'سُحبت {n} بصمة جديدة', 'bio.saved': 'تم الحفظ',
  'bio.staff': 'الموظفون وأرقام البصمة', 'bio.col.name': 'الموظف', 'bio.col.id': 'رقم الجهاز', 'bio.col.act': 'الإجراء', 'bio.notLinked': 'غير مربوط', 'bio.enroll': 'ربط بالبصمة', 'bio.unlink': 'فك الربط', 'bio.manual': 'إدخال الرقم يدوياً', 'bio.fromDevice': 'اختيار من مستخدمي الجهاز',
  'bio.enrollTitle': 'ربط {name}', 'bio.enrollWait': 'اطلب من {name} أن يضع إصبعه على الجهاز الآن.', 'bio.enrollWait2': 'سيُربط أول رقم جديد يُسجَّل على الجهاز بهذا الموظف.', 'bio.enrollDone': 'تم ربط {name} بالرقم {id}', 'bio.enrollTimeout': 'انتهت المهلة دون بصمة. حاول مرة أخرى.', 'bio.enrollConflict': 'الرقم {id} مربوط بموظف آخر. اطلب بصمة أخرى أو اربط يدوياً.', 'bio.enrollCancel': 'إلغاء',
  'bio.needDevice': 'أضف جهاز بصمة أولاً.', 'bio.unknown': 'أرقام بصمت ولم تُربط بأحد', 'bio.unknownRow': 'الرقم {id} · {n} بصمة', 'bio.linkTo': 'ربط بـ…', 'bio.pickUser': 'اختر مستخدم الجهاز', 'bio.noUsers': 'لا يوجد مستخدمون على الجهاز.', 'bio.pickDev': 'الجهاز', 'bio.linkNow': 'ربط', 'bio.bioId': 'رقم الموظف على الجهاز',
}, {
  saved: 'Saved', 'set.bio': 'Fingerprint and attendance', 'set.bioSub': 'Connect fingerprint terminals and record attendance automatically', 'bio.collector': 'This computer reads the fingerprint terminal', 'bio.collectorHelp': 'Turn this on for one computer per centre only, otherwise every scan would be recorded more than once. That computer stays connected and picks up scans as they happen.',
  'bio.devices': 'Fingerprint terminals', 'bio.scan': 'Scan for devices', 'bio.scanning': 'Searching the network…', 'bio.scanNone': 'No device found. Check that it is on the same network, or add it by address.', 'bio.add': 'Add manually', 'bio.noDevices': 'No device yet. Start by scanning the network.',
  'bio.found': 'Devices found on the network', 'bio.use': 'Add', 'bio.known': 'Added', 'bio.locked': 'Password protected', 'bio.test': 'Test connection', 'bio.pull': 'Pull records', 'bio.remove': 'Remove device',
  'bio.state.off': 'Not connected', 'bio.state.connecting': 'Connecting', 'bio.state.online': 'Connected', 'bio.state.offline': 'Connection lost', 'bio.lastPunch': 'Last scan {t}', 'bio.err.AUTH': 'Wrong device password', 'bio.err.NO_REPLY': 'The device does not answer',
  'bio.f.name': 'Device name', 'bio.f.ip': 'IP address', 'bio.f.port': 'Port', 'bio.f.key': 'Device password (if any)', 'bio.tested': 'Connected to device: {n}', 'bio.pulled': '{n} new scans pulled', 'bio.saved': 'Saved',
  'bio.staff': 'Staff and fingerprint numbers', 'bio.col.name': 'Person', 'bio.col.id': 'Device number', 'bio.col.act': 'Action', 'bio.notLinked': 'Not linked', 'bio.enroll': 'Link by fingerprint', 'bio.unlink': 'Unlink', 'bio.manual': 'Enter the number', 'bio.fromDevice': 'Pick from device users',
  'bio.enrollTitle': 'Link {name}', 'bio.enrollWait': 'Ask {name} to place a finger on the terminal now.', 'bio.enrollWait2': 'The first new number that scans on the terminal is linked to this person.', 'bio.enrollDone': '{name} is linked to number {id}', 'bio.enrollTimeout': 'Timed out without a scan. Try again.', 'bio.enrollConflict': 'Number {id} already belongs to someone else. Ask for another finger or link by number.', 'bio.enrollCancel': 'Cancel',
  'bio.needDevice': 'Add a fingerprint terminal first.', 'bio.unknown': 'Numbers that scanned but belong to nobody', 'bio.unknownRow': 'Number {id} · {n} scans', 'bio.linkTo': 'Link to…', 'bio.pickUser': 'Pick a device user', 'bio.noUsers': 'No users on the device.', 'bio.pickDev': 'Device', 'bio.linkNow': 'Link', 'bio.bioId': 'Staff number on the device',
});
const field = (label, el) => h('label.fld', h('span', label), el);
const hm = (ms) => new Date(ms).toLocaleTimeString(CD.lang === 'en' ? 'en-GB' : 'ar-IQ-u-nu-latn', { hour: '2-digit', minute: '2-digit' });

CD.bioPanel = () => {
  const box = h('div.bio', { style: { display: 'grid', gap: '16px' } }); let status = null; let scanRes = null; let scanning = false;
  const st = () => CD.sys('zkStatus').then((s) => { status = s; }).catch(() => { status = { collector: false, devices: [], enroll: null }; });
  const saveDevices = (devices) => CD.try(async () => { status = await CD.sys('zkSaveDevices', { devices }); CD.toast(t('bio.saved')); await draw(); });
  const addDialog = (pre = {}) => {
    const name = h('input.in', { value: pre.name || '' }), ip = h('input.in', { dir: 'ltr', value: pre.ip || '' }), port = h('input.in', { dir: 'ltr', value: pre.port || 4370 }), key = h('input.in', { dir: 'ltr', type: 'password', placeholder: '0' });
    const d = CD.dialog({ title: t('bio.add'), cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, field(t('bio.f.name'), name), h('.grid.g2', field(t('bio.f.ip'), ip), field(t('bio.f.port'), port)), field(t('bio.f.key'), key)),
      foot: () => [h('button.btn', { onclick: () => CD.try(async () => { const r = await CD.sys('zkTest', { ip: ip.value.trim(), port: port.value, commKey: key.value }); if (r.error) throw new Error(t('bio.err.' + r.error)); CD.toast(t('bio.tested', { n: r.name || r.serial || ip.value })); }) }, t('bio.test')),
        h('button.btn.pri', { onclick: async () => { const list = [...status.devices.map((x) => ({ ...x })), { name: name.value.trim() || ip.value.trim(), ip: ip.value.trim(), port: Number(port.value) || 4370, commKey: Number(key.value) || 0 }]; d.close_(); await saveDevices(list); } }, ic('check', 's'), t('save'))] });
    setTimeout(() => ip.focus(), 30);
  };
  const runScan = async () => { scanning = true; scanRes = null; draw(); try { scanRes = await CD.sys('zkScan'); } catch (e) { CD.toast(e.message || String(e), 'bad'); scanRes = []; } scanning = false; draw(); };
  const enrollDialog = async (row) => {
    if (!status.devices.length) return CD.toast(t('bio.needDevice'), 'bad');
    const msg = h('div', { style: { display: 'grid', gap: '8px', textAlign: 'center', padding: '8px 0' } }, h('div.bio-pulse', { html: ic('fingerprint') }), h('b', t('bio.enrollWait', { name: row.name })), h('small.dim', t('bio.enrollWait2')));
    const d = CD.dialog({ title: t('bio.enrollTitle', { name: row.name }), cls: 'sm', body: msg, foot: () => [h('button.btn', { onclick: () => d.close_() }, t('bio.enrollCancel'))], onClose: () => { CD.sys('zkEnrollCancel').catch(() => {}); off(); } });
    const off = CD.on('zk:enrolled', (r) => { if (r.conflict) { CD.mount(msg, h('div.pay-warn', t('bio.enrollConflict', { id: r.bio_id })), h('small.dim', t('bio.enrollWait2'))); return; } if (r.timeout) { d.close_(); return CD.toast(t('bio.enrollTimeout'), 'bad'); } if (r.error) { d.close_(); return CD.toast(r.error, 'bad'); } d.close_(); CD.toast(t('bio.enrollDone', { name: r.name, id: r.bio_id })); draw(); });
    try { await CD.sys('zkEnrollStart', { kind: row.kind, id: row.id }); } catch (e) { d.close_(); CD.toast(e.message || String(e), 'bad'); }
  };
  const manualDialog = (row) => {
    const id = h('input.in', { dir: 'ltr', inputmode: 'numeric', value: row.bio_id || '' });
    const d = CD.dialog({ title: t('bio.enrollTitle', { name: row.name }), cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, field(t('bio.bioId'), id)), foot: () => [h('button.btn.pri', { onclick: () => CD.try(async () => { await CD.call('bioLink', { kind: row.kind, staff_id: row.id, bio_id: CD.nd(id.value.trim()) }); await CD.call('bioReplay', { bio_id: CD.nd(id.value.trim()) }); d.close_(); CD.toast(t('bio.saved')); draw(); }) }, ic('check', 's'), t('bio.linkNow'))] });
    setTimeout(() => id.focus(), 30);
  };
  const usersDialog = (row) => CD.try(async () => {
    const dev = status.devices[0]; if (!dev) throw new Error(t('bio.needDevice')); const users = await CD.sys('zkUsers', { id: dev.id }); const sel = h('select.in', users.map((u) => h('option', { value: u.bio_id }, `${u.name || '—'} · ${u.bio_id}`)));
    if (!users.length) return CD.toast(t('bio.noUsers'), 'bad');
    const d = CD.dialog({ title: t('bio.enrollTitle', { name: row.name }), cls: 'sm', body: h('div', { style: { display: 'grid', gap: '10px' } }, field(t('bio.pickUser'), sel)), foot: () => [h('button.btn.pri', { onclick: () => CD.try(async () => { await CD.call('bioLink', { kind: row.kind, staff_id: row.id, bio_id: sel.value }); await CD.call('bioReplay', { bio_id: sel.value }); d.close_(); CD.toast(t('bio.saved')); draw(); }) }, ic('check', 's'), t('bio.linkNow'))] });
  });
  const draw = async () => {
    if (!status) await st(); const staff = await CD.call('bioList'); const unknown = await CD.call('bioUnknown', { days: 14 });
    const devRows = status.devices.map((d) => {
      const r = h('.bio-dev', h('div', h('b', d.name), h('small.dim', ` ${d.ip}:${d.port}`), d.lastPunch ? h('small.dim', ' · ' + t('bio.lastPunch', { t: hm(d.lastPunch) })) : null), h('span.pill' + (d.state === 'online' ? '.ok' : d.state === 'offline' ? '.warn' : ''), t('bio.state.' + d.state)), d.error ? h('small.dim', t('bio.err.' + d.error) !== 'bio.err.' + d.error ? t('bio.err.' + d.error) : d.error) : null, h('.sp'),
        h('button.btn.sm.flat', { onclick: () => CD.try(async () => { const x = await CD.sys('zkPull', { id: d.id }); CD.toast(t('bio.pulled', { n: x.added })); draw(); }) }, ic('download', 's'), t('bio.pull')),
        h('button.btn.ico.sm.flat', { 'data-tip': t('bio.remove'), onclick: () => saveDevices(status.devices.filter((x) => x.id !== d.id)), html: ic('trash', 's') })); return r; });
    const found = scanRes ? (scanRes.length ? h('div.bio-found', h('b', t('bio.found')), ...scanRes.map((f) => h('.bio-dev', h('div', h('b', f.name || f.ip), h('small.dim', ` ${f.ip}${f.serial ? ' · ' + f.serial : ''}`)), f.locked || f.error === 'AUTH' ? h('span.pill.warn', t('bio.locked')) : null, h('.sp'), f.known ? h('span.pill', t('bio.known')) : h('button.btn.sm.pri', { onclick: () => (f.locked || f.error === 'AUTH' ? addDialog({ name: f.name, ip: f.ip, port: f.port }) : saveDevices([...status.devices, { name: f.name || f.ip, ip: f.ip, port: f.port }])) }, ic('plus', 's'), t('bio.use')))) ) : h('small.dim', t('bio.scanNone'))) : null;
    const staffRows = staff.map((s) => { const tr = h('tr', h('td', h('b', s.name)), h('td', s.bio_id ? h('span.pill', { dir: 'ltr' }, s.bio_id) : h('span.dim', t('bio.notLinked'))), h('td', h('.row.wrap', h('button.btn.sm' + (s.bio_id ? '.flat' : '.pri'), { onclick: () => enrollDialog(s) }, ic('fingerprint', 's'), t('bio.enroll')), s.bio_id ? h('button.btn.sm.flat', { onclick: () => CD.try(async () => { await CD.call('bioUnlink', { kind: s.kind, staff_id: s.id }); draw(); }) }, t('bio.unlink')) : null)));
      CD.onCtx(tr, () => [{ icon: 'fingerprint', label: t('bio.enroll'), onclick: () => enrollDialog(s) }, { icon: 'pencil', label: t('bio.manual'), onclick: () => manualDialog(s) }, status.devices.length && { icon: 'users', label: t('bio.fromDevice'), onclick: () => usersDialog(s) }, s.bio_id && { icon: 'x', label: t('bio.unlink'), onclick: () => CD.try(async () => { await CD.call('bioUnlink', { kind: s.kind, staff_id: s.id }); draw(); }) }]); return tr; });
    const coll = h('input', { type: 'checkbox', checked: status.collector, onchange: (e) => CD.try(async () => { status = await CD.sys('zkCollector', { on: e.target.checked }); draw(); }) });
    CD.mount(box, h('div', h('label.chk.row', coll, h('b', t('bio.collector'))), h('small.dim', t('bio.collectorHelp'))),
      h('div', { style: { display: 'grid', gap: '8px' } }, h('.row', h('b', t('bio.devices')), h('.sp'), h('button.btn.sm', { onclick: () => addDialog() }, ic('plus', 's'), t('bio.add')), h('button.btn.sm.pri', { disabled: scanning, onclick: runScan }, ic(scanning ? 'refresh' : 'search', 's'), t(scanning ? 'bio.scanning' : 'bio.scan'))), found, devRows.length ? devRows : h('small.dim', t('bio.noDevices'))),
      h('div', { style: { display: 'grid', gap: '8px' } }, h('b', t('bio.staff')), h('table.tbl', h('thead', h('tr', h('th', t('bio.col.name')), h('th', t('bio.col.id')), h('th', t('bio.col.act')))), h('tbody', staffRows))),
      unknown.length ? h('div', { style: { display: 'grid', gap: '6px' } }, h('b', t('bio.unknown')), ...unknown.map((u) => { const sel = h('select.in', h('option', { value: '' }, t('bio.linkTo')), staff.map((s) => h('option', { value: s.kind + ':' + s.id }, s.name))); sel.onchange = () => { if (!sel.value) return; const [k, i] = sel.value.split(':'); CD.try(async () => { await CD.call('bioLink', { kind: k, staff_id: Number(i), bio_id: u.bio_id }); await CD.call('bioReplay', { bio_id: u.bio_id }); draw(); }); }; return h('.row', h('span', t('bio.unknownRow', { id: u.bio_id, n: u.n })), h('.sp'), sel); })) : null);
  };
  CD.on('zk:state', (s) => { status = s; if (box.isConnected) draw(); }, box); draw(); return box;
};
})();
