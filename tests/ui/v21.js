'use strict';
// v1.4.14: a doctor-queue patient's note is typed in place (no dialog), shown highlighted under the name; the name opens the profile
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 900 } });
  pg.on('pageerror', (e) => errs.push(e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  const svc = H.svc, A = { id: 1, name: 'Admin' }, today = svc.today();
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  const d1 = svc.saveCatalog({ kind: 'doctor', item: { name: 'Dr Note', start: '09:00', end: '13:00', est_min: 10, days_off: [] } }, A);
  const r = svc.addDoctorAppt({ doctorId: d1, patientName: 'مريض الملاحظة', phone: '07701112222', age: 40, address: 'Hilla', date: today }, A);
  await pg.evaluate(() => CD.go('doctors')); await pg.waitForSelector('.dq-row');
  ok(await pg.locator('.dq-row button.dq-note').count() === 0 && await pg.locator('.dq-row button.dq-addnote').count() === 1, 'empty note offers a one-click "add note"');
  await pg.locator('.dq-row button.dq-addnote').click({ force: true });
  await pg.locator('input.dq-ni').fill('يحتاج كرسي متحرك'); await pg.keyboard.press('Enter'); await pg.waitForSelector('.dq-row button.dq-note');
  ok((await pg.locator('.dq-row button.dq-note').innerText()).includes('كرسي متحرك'), 'note shows right under the name after Enter');
  ok(svc.listDoctorAppts({ doctorId: d1, date: today })[0].note === 'يحتاج كرسي متحرك', 'note saved in the database');
  await pg.locator('.dq-row button.dq-note').click(); await pg.locator('input.dq-ni').fill('تغيّرت'); await pg.keyboard.press('Escape');
  ok((await pg.locator('.dq-row button.dq-note').innerText()).includes('كرسي متحرك'), 'Esc cancels the edit');
  await pg.locator('.dq-row button.dq-note').click(); await pg.locator('input.dq-ni').fill(''); await pg.locator('input.dq-ni').blur(); await pg.waitForSelector('.dq-row button.dq-addnote');
  ok(!svc.listDoctorAppts({ doctorId: d1, date: today })[0].note, 'clearing the text removes the note');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v21 done'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
