'use strict';
// v1.4.1: slot click capture, name-similarity guard, suggest time, day reminders, tag modes
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  const A = { id: 1, name: 'Admin' }; const svc = H.svc; const { addDays } = require('../../src/core/util'); let day = addDays(svc.today(), 2); while (new Date(day + 'T12:00:00').getDay() === 5) day = addDays(day, 1); // Friday is closed
  const tid = (svc.getCatalog().types[0] || {}).id || svc.saveCatalog({ kind: 'type', item: { name: 'Traction', duration_min: 30, price: 25000, per_day: 1, min_gap_min: 0 } }, A);
  const dev = (svc.getCatalog().devices[0] || {}).id || svc.saveCatalog({ kind: 'device', item: { name: 'Dev A', typeIds: [tid] } }, A);
  const pat = svc.savePatient({ patient: { name: 'Ahmed Ali Hussein', phone: '07701234567', gender: 'M' } }, A);
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  const sel = { dlg: '.dlg', save: '.dlg .df .btn.pri' };
  // 1) similar name blocks Save; "same person" opens the profile
  await pg.evaluate(() => CD.quickPatient({}));
  await pg.locator('.dlg input').nth(0).fill('Ahmed Ali'); await pg.locator('.dlg input').nth(1).fill('07709990000'); await pg.waitForSelector('.dlg .ng');
  ok((await pg.locator('.dlg .ng').innerText()).includes('Ahmed Ali Hussein'), 'guard card names the existing patient');
  ok(await pg.locator(sel.save).isDisabled(), 'Save is disabled while the name is unresolved');
  await pg.locator('.dlg .ng .btn.sm.pri').click(); await pg.waitForTimeout(500);
  ok(await pg.locator('.dlg').filter({ hasText: 'Ahmed Ali Hussein' }).count() >= 1 && !(await pg.locator('.dlg .ng').count()), 'same person opens that profile');
  await pg.evaluate(() => { document.querySelectorAll('.dlg').forEach((d) => d.close_ ? d.close_() : d.remove()); });
  await pg.keyboard.press('Escape');
  // 2) really-new person needs a 4-part name
  await pg.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelectorAll('.dlg').forEach((d) => d.remove()); });
  await pg.evaluate(() => CD.quickPatient({}));
  await pg.locator('.dlg input').nth(0).fill('Ahmed Ali Hussein'); await pg.locator('.dlg input').nth(1).fill('07709990001'); await pg.waitForSelector('.dlg .ng');
  await pg.locator('.dlg .ng .btn:not(.pri)').first().click(); await pg.waitForTimeout(200);
  ok(await pg.locator(sel.save).isDisabled(), 'identical name stays blocked even after "really new"');
  await pg.locator('.dlg input').nth(0).fill('Ahmed Ali Hussein Kareem'); await pg.waitForTimeout(500);
  ok(await pg.locator(sel.save).isEnabled(), 'a 4-part name unlocks Save');
  const before = svc.db.get('SELECT COUNT(*) c FROM patients').c; await pg.locator(sel.save).click(); await pg.waitForTimeout(500);
  ok(svc.db.get('SELECT COUNT(*) c FROM patients').c === before + 1, 'new patient saved');
  // 3) add-session window: time / therapist fields; exact time and remembered hour
  await pg.evaluate(([d, t, v]) => CD.addSessionDialog({ date: d, hour: 10, typeId: t, deviceId: v, auto: true }), [day, tid, dev]);
  await pg.waitForSelector('.dlg input[type=time]'); ok((await pg.locator('.dlg input[type=time]').inputValue()) === '10:00', 'time is pre-captured from the slot');
  await pg.locator('.dlg input[type=time]').fill('10:20'); await pg.locator('.dlg input').first().fill('Ahmed'); const pick = pg.locator('.dlg button.btn.flat', { hasText: 'Ahmed Ali Hussein' }); await pick.first().waitFor(); await pick.first().click(); await pg.waitForTimeout(400);
  await pg.locator('.dlg .btn.pri').last().click(); await pg.waitForTimeout(500);
  const bk = svc.db.get('SELECT time FROM bookings WHERE patient_id=? AND date=?', pat.id, day); ok(bk && bk.time === '10:20', 'session booked at the exact captured/edited time ' + (bk && bk.time));
  ok(svc.getPatient({ id: pat.id }).pref_hint === '10:20', 'hour is remembered as a suggestion');
  // 4) suggest time on a CC card
  const r1 = svc.addDoctorAppt({ patientName: 'Ahmed Ali Hussein', phone: '07701234567', kind: 'therapy', date: day, note: 'الساعة 10 صباحا', ccAlert: true }, A);
  await pg.evaluate(() => document.querySelectorAll('.dlg').forEach((d) => d.remove()));
  await pg.evaluate((id) => CD.alerts.arrived({ id }), r1.id); await pg.waitForSelector('.ns-card');
  await pg.locator('.ns-card .btn', { hasText: /اقتراح وقت|Suggest time/ }).click(); await pg.waitForSelector('.dlg');
  const st = await pg.locator('.dlg').last().innerText(); ok(/10:00|١٠:٠٠|10/.test(st) && /(الجهاز|Device)/.test(st), 'suggestion shows requested time and a free device slot');
  ok(await pg.locator('.dlg .btn.pri').count() >= 1, 'apply-suggestion button present');
  // 5) day reminders list
  await pg.evaluate(() => document.querySelectorAll('.dlg').forEach((d) => d.remove()));
  await pg.evaluate(([d, t]) => CD.dayReminders({ date: d, typeId: t }), [day, tid]); await pg.waitForSelector('.dlg .rm-row');
  ok((await pg.locator('.dlg .rm-row').first().innerText()).includes('Ahmed Ali Hussein'), 'reminders list the day patients');
  // 6) tag modes: auto-only tag has no toggle in the editor
  const auto = svc.saveCatalog({ kind: 'tag', item: { name: 'AutoTag', tone: 'neg', mode: 'auto' } }, A); svc.saveCatalog({ kind: 'tag', item: { name: 'HandTag', tone: 'pos', mode: 'manual' } }, A);
  await pg.evaluate(() => { CD.catalogCache = null; document.querySelectorAll('.dlg').forEach((d) => d.remove()); });
  await pg.evaluate((id) => CD.editPatient(id), pat.id); await pg.waitForSelector('.dlg');
  await pg.evaluate(() => { const a = [...document.querySelectorAll('.dlg .acc-h')].find((x) => /الوسوم|Tags/.test(x.textContent)); a && a.click(); }); await pg.waitForTimeout(300);
  const lab = pg.locator('.dlg label.chk', { hasText: 'AutoTag' }); ok((await lab.count()) === 1 && !(await lab.locator('input').isVisible()), 'auto-only tag has no toggle');
  ok(await pg.locator('.dlg label.chk', { hasText: 'HandTag' }).locator('input').isVisible(), 'manual tag keeps its toggle');
  // 7) left click on a free hour of a device day opens the add window with the slot captured
  await pg.evaluate(() => document.querySelectorAll('.dlg').forEach((d) => d.remove()));
  await pg.evaluate(([d, v]) => CD.go('device', { date: d, deviceId: v }), [day, dev]); await pg.waitForSelector('.hr.work');
  await pg.locator('.hr.work').nth(1).click(); await pg.waitForSelector('.dlg input[type=time]'); ok(/^\d\d:00$/.test(await pg.locator('.dlg input[type=time]').inputValue()), 'left click on a free hour opens the add window with that hour');
  ok(errs.length === 0, 'no page errors ' + errs.join(';')); await b.close(); H.srv && H.srv.close && H.srv.close(); console.log('v13 done'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
