'use strict';
// v1.3.3: "Copy session" -> "Paste session" on a therapist's profile (assigns the booking); paste into fields that have no selection API (email / number)
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 }, colorScheme: 'dark' });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  const a = { id: 1, name: 'Admin' }; const svc = H.svc; const today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const type = svc.saveCatalog({ kind: 'type', item: { name: 'Physio', duration_min: 30, price: 1, per_day: 1 } }, a); const dev = svc.saveCatalog({ kind: 'device', item: { name: 'Device A', typeIds: [type], avg_min: 30 } }, a);
  const open = { on: true, open: '09:00', close: '17:00' }; svc.saveSettings({ patch: { hours: { 0: open, 1: open, 2: open, 3: open, 4: open, 5: open, 6: open } } }, a);
  const th = svc.saveCatalog({ kind: 'therapist', item: { name: 'Dr Ahmed', deviceIds: [dev] } }, a);
  const pid = svc.savePatient({ patient: { name: 'Pat One', phone: '07701234567' }, bookings: svc.previewPlan({ plans: [{ typeId: type, deviceId: dev, count: 1, startDate: today }] }).bookings }, a).id;
  const bk = H.db.get('SELECT id,therapist_id FROM bookings WHERE patient_id=?', pid); ok(!bk.therapist_id, 'the session starts unassigned');
  await pg.goto(H.url); await pg.waitForSelector('#rail'); await pg.evaluate(() => CD.go ? CD.go('staff') : (location.hash = '#staff')); await pg.waitForSelector('.stf-p');
  ok(await pg.locator('.stf-main button', { hasText: 'لصق الجلسة' }).count() === 0, 'no paste button until a therapist is picked');
  await pg.locator('.stf-p', { hasText: 'Dr Ahmed' }).click(); await pg.waitForSelector('.stf-main h2'); const btn = pg.locator('.stf-main button', { hasText: 'لصق الجلسة' }); ok(await btn.count() === 1 && await btn.isDisabled(), 'paste is disabled while nothing is copied');
  await pg.evaluate((id) => { CD.clip = { mode: 'copy', id, name: 'Pat One' }; }, bk.id); await pg.locator('.stf-p', { hasText: 'Dr Ahmed' }).click(); await pg.waitForTimeout(300);
  await pg.locator('.stf-main button', { hasText: 'لصق الجلسة' }).click(); await pg.waitForTimeout(600);
  ok(H.db.get('SELECT therapist_id t FROM bookings WHERE id=?', bk.id).t === th, 'pasting assigns the session to that therapist'); ok(await pg.evaluate(() => CD.clip === null), 'the clipboard is cleared after pasting');
  // the therapist app's own query now returns it
  const { create } = require('../../src/main/thcmd'); const c = create(svc); ok(c.thToday({ therapistId: th }).sessions.length + c.thWeek({ therapistId: th }).sessions.length > 0, 'the therapist app sees the session at once');
  // email field: no selection API, paste still works from the system clipboard
  await pg.evaluate(() => { CD.sys = (n) => n === 'pasteText' ? Promise.resolve('x@y.com') : Promise.resolve(true); const i = document.createElement('input'); i.type = 'email'; i.id = 'em'; document.body.append(i); i.focus(); });
  await pg.keyboard.press('Control+V'); await pg.waitForTimeout(250); ok((await pg.inputValue('#em')) === 'x@y.com', 'Ctrl+V fills an email field even when the browser does nothing');
  await pg.locator('#em').fill(''); await pg.locator('#em').click({ button: 'right' }); await pg.locator('.cmenu .ci', { hasText: 'لصق' }).first().click(); await pg.waitForTimeout(250); ok((await pg.inputValue('#em')) === 'x@y.com', 'the right-click Paste also works in an email field');
  ok(errs.length === 0, 'no page errors ' + errs.join('|')); await b.close(); H.srv.close(); console.log('v10 OK');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
