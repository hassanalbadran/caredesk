'use strict';
// v1.4.4: sidebar order, today as types->devices->hours, persistent-alert switches + page filter + size cap, notification centre tabs, tabbed edit-patient modal, WhatsApp page
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  const A = { id: 1, name: 'Admin' }; const svc = H.svc; const today = svc.today();
  const tid = (svc.getCatalog().types[0] || {}).id || svc.saveCatalog({ kind: 'type', item: { name: 'Traction', duration_min: 30, price: 25000, per_day: 1, min_gap_min: 0 } }, A);
  const dev = (svc.getCatalog().devices[0] || {}).id || svc.saveCatalog({ kind: 'device', item: { name: 'Dev A', typeIds: [tid] } }, A);
  const p = svc.savePatient({ patient: { name: 'Tree Patient One', phone: '07715550001', gender: 'M' } }, A); const p2 = svc.savePatient({ patient: { name: 'Tree Patient Two', phone: '07715550002', gender: 'F' } }, A);
  svc.addBooking({ patientId: p.id, typeId: tid, date: today, hour: 10, time: '10:00', deviceId: dev }, A); svc.addBooking({ patientId: p2.id, typeId: tid, date: today, hour: 10, time: '10:30', deviceId: dev }, A);
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  // 1) sidebar order
  const order = await pg.evaluate(() => [...document.querySelectorAll('.rail button[id^=nav-]')].map((x) => x.id.slice(4)));
  ok(order.slice(0, 6).join() === 'today,calendar,doctors,whatsapp,tools,settings', 'sidebar order: ' + order.join());
  // 2) today = types -> devices -> hours
  await pg.click('#nav-today'); await pg.waitForSelector('[data-view=tree] [data-type]');
  ok(await pg.locator('[data-view=tree] [data-type] [data-dev]').count() >= 1, 'type card holds device cards');
  ok(await pg.locator('[data-dev] .tb-card').count() === 2, 'patients sit inside the device hour blocks');
  ok(!(await pg.locator('table.tbl').isVisible()), 'no long list by default');
  await pg.mouse.move(500, 500); await pg.waitForTimeout(300); // leave the hover-expanded sidebar, as a person would
  await pg.click('[data-act=mode]'); await pg.waitForSelector('table.tbl tbody tr'); ok(await pg.locator('[data-view=tree]').isHidden(), 'list view is still available');
  await pg.click('[data-act=mode]');
  // 3) WhatsApp has its own page
  await pg.click('#nav-whatsapp'); await pg.waitForTimeout(400); ok(/واتساب|WhatsApp/.test(await pg.locator('#main').innerText()), 'WhatsApp page opens');
  // 4) persistent alerts follow the switches and the page
  const day = svc.today(); const r1 = svc.addDoctorAppt({ patientName: 'Persist Person', phone: '07716660001', kind: 'therapy', date: day, note: 'x', ccAlert: true }, A);
  const r2 = svc.addDoctorAppt({ patientName: 'Doctor Person', phone: '07716660002', kind: 'doctor', date: day, ccAlert: true }, A);
  await pg.click('#nav-calendar'); await pg.waitForTimeout(300); await pg.evaluate(() => CD.alerts.load()); await pg.waitForTimeout(400);
  ok(await pg.locator('#nstack .ns-card[data-cat=therapy]:not([hidden])').count() === 1, 'session card shows on the calendar page');
  ok(await pg.locator('#nstack .ns-card[data-cat=doctor]').count() === 0, 'doctor card is off by default (setting)');
  await pg.click('#nav-tools'); await pg.click('#tool-patients'); await pg.waitForTimeout(300); ok(await pg.locator('#nstack .ns-card[data-cat=therapy]:not([hidden])').count() === 0, 'session card hidden outside the sessions pages');
  const box = await pg.evaluate(() => { CD.go('calendar'); const r = document.getElementById('nstack').getBoundingClientRect(); return { h: r.height, vh: innerHeight, bottom: r.bottom }; }); await pg.waitForTimeout(300);
  ok(box.h <= box.vh * 0.5 + 2, 'alert stack never exceeds half the screen height (' + Math.round(box.h) + ')');
  svc.saveAlertSettings({ patch: { alertPersistDoctor: true } }, A); await pg.evaluate(async () => { CD.S = await CD.call('getSettings'); await CD.alerts.load(); CD.go('doctors'); }); await pg.waitForTimeout(600);
  ok(await pg.locator('#nstack .ns-card[data-cat=doctor]:not([hidden])').count() === 1, 'doctor card appears on the Doctor page once enabled');
  await pg.evaluate(() => CD.go('calendar')); await pg.waitForTimeout(300); ok(await pg.locator('#nstack .ns-card[data-cat=doctor]:not([hidden])').count() === 0, 'doctor card hidden on the calendar page');
  svc.saveAlertSettings({ patch: { alertPersistTherapy: false } }, A); await pg.evaluate(async () => { CD.S = await CD.call('getSettings'); CD.alerts.filter(); }); ok(await pg.locator('#nstack .ns-card[data-cat=therapy]').count() === 0, 'switching the setting off removes the persistent session card');
  // 5) the alert switches need their own permission
  ok(await pg.evaluate(() => CD.perms.includes('settings.alerts')), 'admin holds the alert-settings permission');
  // 6) notification centre tabs
  await pg.evaluate(() => CD.go('calendar')); await pg.waitForTimeout(300); await pg.click('#bell, [data-act=bell], .bell').catch(() => {}); await pg.waitForTimeout(400);
  const tabs = await pg.evaluate(() => [...document.querySelectorAll('[popover] [data-tab], [popover] .seg button, [popover] button')].map((x) => x.textContent).join('|'));
  ok(/تنبيهات الحضور|Attendance alerts/.test(tabs) && /تنبيهات التعارض|Conflict alerts/.test(tabs), 'bell has attendance + conflict tabs');
  await pg.keyboard.press('Escape');
  // 7) edit patient modal has two tabs
  await pg.evaluate((id) => CD.editPatient(id), p.id); await pg.waitForSelector('.dlg [data-tab=data]'); ok(await pg.locator('.dlg [data-tab=sess]').count() === 1, 'edit modal has data + sessions tabs');
  await pg.click('.dlg [data-tab=sess]'); ok(/الجلسات الحالية|Existing sessions/.test(await pg.locator('.dlg').innerText()), 'sessions tab shows the sessions editor');
  console.log('ERRS', JSON.stringify(errs)); ok(errs.length === 0, 'no page errors'); await b.close(); process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
