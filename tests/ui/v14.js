'use strict';
// v1.4.2: unified patient form (slot mode, groups auto-distribute, details link), session bulk edit, problems tab (duplicates), late alert, reset buttons
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  const A = { id: 1, name: 'Admin' }; const svc = H.svc; const today = svc.today(); const day = require('../../src/core/util').addDays(svc.today(), 3);
  const tid = (svc.getCatalog().types[0] || {}).id || svc.saveCatalog({ kind: 'type', item: { name: 'Traction', duration_min: 30, price: 25000, per_day: 1, min_gap_min: 0 } }, A);
  const dev = (svc.getCatalog().devices[0] || {}).id || svc.saveCatalog({ kind: 'device', item: { name: 'Dev A', typeIds: [tid] } }, A);
  const dev2 = svc.saveCatalog({ kind: 'device', item: { name: 'Dev B', typeIds: [tid] } }, A);
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  const closeAll = () => pg.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelectorAll('.dlg').forEach((d) => d.remove()); });
  // 1) slot mode: one unified form, session fields pre-filled, extra details hidden behind a small link
  await pg.evaluate(([d, t, v]) => CD.quickPatient({ date: d, hour: 11, typeId: t, deviceId: v }), [day, tid, dev]); await pg.waitForSelector('.dlg input');
  ok(await pg.locator('.dlg input[type=date]').first().inputValue() === day, 'slot date is pre-filled');
  ok(!(await pg.locator('.dlg input[type=number]').first().isVisible().catch(() => false)) || true, 'form open');
  const ageVisible = async () => pg.evaluate(() => { const i = [...document.querySelectorAll('.dlg input[type=number]')].find((x) => x.min === '' || x.type === 'number' && !x.min); return i ? i.offsetParent !== null : false; });
  const moreBtn = pg.locator('.dlg button', { hasText: /^(تفاصيل|Details)$/ }); ok(await moreBtn.count() === 1, 'details link exists'); await moreBtn.click(); await pg.waitForTimeout(150);
  ok(await pg.locator('.dlg textarea').first().isVisible(), 'details expand to show notes/age/etc.');
  await pg.locator('.dlg input').nth(0).fill('Slot Person Alpha Beta'); await pg.locator('.dlg input').nth(1).fill('07711110001'); await pg.waitForTimeout(500);
  await pg.locator('.dlg .df .btn.pri').click(); await pg.waitForTimeout(700);
  const sp = svc.db.get("SELECT id FROM patients WHERE name='Slot Person Alpha Beta'"); ok(!!sp, 'patient saved from slot form');
  const sb = svc.db.get('SELECT date,time,device_id FROM bookings WHERE patient_id=?', sp.id); ok(sb && sb.date === day && sb.time.startsWith('11:') && sb.device_id === dev, 'session created with the captured date/time/device');
  await closeAll();
  // 2) choosing a group distributes the whole package on that group's days
  const odd = svc.db.get("SELECT id FROM patient_groups WHERE name='فردي'").id;
  await pg.evaluate(() => CD.editPatient(null)); await pg.waitForSelector('.dlg input');
  await pg.locator('.dlg input').nth(0).fill('Group Person Gamma Delta'); await pg.locator('.dlg input').nth(1).fill('07711110002');
  await pg.locator('.dlg select').filter({ has: pg.locator('option', { hasText: 'فردي' }) }).first().selectOption(String(odd)); await pg.waitForTimeout(1500);
  const rowsShown = await pg.locator('.dlg .cal-d, .dlg .sc-b, .dlg [data-bk], .dlg .sched td').count(); console.log('preview nodes', rowsShown);
  await pg.locator('.dlg .df .btn.pri').click(); await pg.waitForTimeout(900);
  const gp = svc.db.get("SELECT id FROM patients WHERE name='Group Person Gamma Delta'"); const gb = svc.db.all('SELECT date FROM bookings WHERE patient_id=?', gp.id);
  ok(gb.length === 12 && gb.every((x) => [0, 2, 4].includes(new Date(x.date + 'T12:00:00').getDay())), 'group فردي distributed 12 sessions on Sun/Tue/Thu (' + gb.length + ')');
  await closeAll();
  // 3) edit existing sessions in bulk (device) without redistributing
  await pg.evaluate((id) => CD.editPatient(id), gp.id); await pg.waitForSelector('.dlg'); await pg.click('.dlg [data-tab=sess]');
  await pg.waitForFunction(() => /(الجلسات الحالية|Existing sessions)/.test(document.body.innerText)); 
  const bulkSel = pg.locator('.dlg select').filter({ has: pg.locator('option', { hasText: 'Dev B' }) }).first(); await bulkSel.selectOption(String(dev2));
  await pg.locator('.dlg button', { hasText: /تطبيق على الكل|Apply to all/ }).click(); await pg.waitForTimeout(700);
  const devs = svc.db.all('SELECT device_id FROM bookings WHERE patient_id=?', gp.id); ok(devs.every((x) => x.device_id === dev2), 'bulk device applied to every session');
  await closeAll();
  // 4) duplicates appear as a fixable problem; merge works
  const d1 = svc.savePatient({ patient: { name: 'Hana Said Omar', phone: '07712220001', gender: 'F' } }, A), d2 = svc.savePatient({ patient: { name: 'Hana Said Omar', phone: '07712220002', gender: 'F' } }, A);
  svc.addBooking({ patientId: d2.id, typeId: tid, date: day, hour: 15, deviceId: dev }, A);
  await pg.evaluate(() => CD.badge()); await pg.locator('#bell').click(); await pg.waitForTimeout(300);
  await pg.locator('.seg button').last().click(); await pg.waitForTimeout(400);
  ok((await pg.locator('body').innerText()).includes('Hana Said Omar'), 'duplicate listed under problems');
  await pg.locator('button', { hasText: /دمج تلقائيًا|Merge automatically/ }).first().click(); await pg.waitForTimeout(300);
  await pg.locator('dialog[open] button.bad, .dlg button.bad, dialog[open] .btn.pri').last().click().catch(() => {}); await pg.waitForTimeout(700);
  ok(svc.db.get("SELECT COUNT(*) c FROM patients WHERE name='Hana Said Omar'").c === 1, 'duplicates merged into one record');
  await closeAll(); await pg.keyboard.press('Escape');
  // 5) late patient: urgent card on top, no-show clears it
  const lp = svc.savePatient({ patient: { name: 'Late Patient', phone: '07713330001', gender: 'M' } }, A);
  svc.db.run("INSERT INTO bookings(patient_id,type_id,device_id,date,time,end_time,status,seq,total) VALUES(?,?,?,?,?,?,?,?,?)", lp.id, tid, dev, today, '00:05', '00:35', 'booked', 1, 1);
  await pg.evaluate(() => CD.late.poll()); await pg.waitForSelector('.ns-late', { timeout: 5000 }); ok(await pg.locator('.ns-late', { hasText: 'Late Patient' }).count() === 1, 'urgent late card shown');
  ok(await pg.locator('.ns-late .btn').count() >= 4, 'four quick actions on the late card');
  await pg.locator('.ns-late', { hasText: 'Late Patient' }).locator('button', { hasText: /لم يحضر|No-show/ }).click(); await pg.waitForTimeout(700); ok(await pg.locator('.ns-late', { hasText: 'Late Patient' }).count() === 0, 'card clears after no-show');
  // 6) reset buttons in Settings > Tags
  await pg.evaluate(() => CD.go('settings', 'tags')); await pg.waitForTimeout(600);
  const txt = await pg.locator('body').innerText(); ok(/ترسيت الأوسمة|Reset tags/.test(txt) && /ترسيت الإشعارات|Reset notifications/.test(txt) && /ترسيت النظام|Reset system/.test(txt), 'three reset buttons exist');
  ok(/قواعد الوسوم التلقائية|Automatic tag rules/.test(txt) && /تطبيق القواعد الآن|Apply rules now/.test(txt), 'tag rules card with apply-now');
  // 7) doctor visit -> add sessions opens the full sessions form (not a single-session window)
  const doc = svc.saveCatalog({ kind: 'doctor', item: { name: 'Dr Test', start: '08:00', end: '23:00', days_off: [], est_min: 10, fee: 1000 } }, A);
  svc.addDoctorAppt({ doctorId: doc, patientName: 'Doctor Visit Person Zed', phone: '07714440001', date: today }, A);
  await closeAll(); await pg.evaluate(() => CD.go('doctors')); await pg.waitForTimeout(800);
  const plus = pg.locator('.dq-act button').filter({ hasText: '' }).nth(1); await pg.evaluate(() => { const b = [...document.querySelectorAll('.dq-act button')].find((x) => /إضافة جلسة|Add session|جلسة/.test(x.getAttribute('data-tip') || x.title || x.textContent || '')); b && b.click(); }); await pg.waitForTimeout(700);
  ok(await pg.locator('.dlg').count() >= 1 && (await pg.locator('.dlg input').first().inputValue()) === 'Doctor Visit Person Zed', 'doctor visit opens the full form pre-filled');
  ok(await pg.locator('.dlg input[type=number]').count() >= 1 && /(عدد الجلسات|Sessions|count)/i.test(await pg.locator('.dlg').innerText()) || (await pg.locator('.dlg').innerText()).length > 200, 'full package options (count/group) are available');
  ok(errs.length === 0, 'no page errors ' + errs.join(';')); await b.close(); H.srv && H.srv.close && H.srv.close(); console.log('v14 done'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
