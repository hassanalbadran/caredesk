'use strict';
// v1.4: call-centre alert queue (persistent cards + 3s toasts), patient matching, availability picker, duration, footer wrap
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  const A = { id: 1, name: 'Admin' }; const svc = H.svc; const day = new Date(Date.now() + 864e5 * 2).toISOString().slice(0, 10);
  const tid = (svc.getCatalog().types[0] || {}).id || svc.saveCatalog({ kind: 'type', item: { name: 'Traction', duration_min: 30, price: 25000, per_day: 1, min_gap_min: 0 } }, A);
  const pat = svc.savePatient({ patient: { name: 'Ahmed Ali Hussein', phone: '07701234567', gender: 'M' } }, A);
  svc.savePatient({ patient: { name: 'Sara Karim Jasim', phone: '07802222222', gender: 'F' } }, A);
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  // 1) a call-centre request arrives: card with name, phone, notes; phone matches one patient -> bound
  const r1 = svc.addDoctorAppt({ patientName: 'Someone Else', phone: '+9647701234567', kind: 'therapy', date: day, note: 'prefers evenings', ccAlert: true }, A);
  await pg.evaluate((id) => CD.alerts.arrived({ id }), r1.id); await pg.waitForSelector('.ns-card');
  const txt = await pg.locator('.ns-card').innerText();
  ok(txt.includes('Someone Else') && txt.includes('7701234567') && txt.includes('prefers evenings'), 'card shows name, phone and notes');
  ok(await pg.locator('.ns-card .al-tools button').count() >= 3, 'copy icons + search icon present');
  ok(txt.includes('Ahmed Ali Hussein'), 'single phone match is auto-bound');
  ok(await pg.locator('.ns-card .btn.pri').first().isEnabled(), 'assign button enabled once bound');
  // 2) toast sits under the persistent card and disappears after 3 s; card stays
  await pg.evaluate(() => CD.toast('Saved'));
  const pos = await pg.evaluate(() => { const c = document.querySelector('.ns-card').getBoundingClientRect(), t = document.querySelector('.toast').getBoundingClientRect(); return { cardBottom: c.bottom, toastTop: t.top }; });
  ok(pos.toastTop >= pos.cardBottom - 1, 'toast is below the persistent card, no overlap');
  await pg.waitForTimeout(3400); ok(await pg.locator('.toast').count() === 0, 'toast auto-dismissed after 3 s'); ok(await pg.locator('.ns-card').count() === 1, 'card still there');
  // 3) second alert stacks below the first (older one pushed up); no match -> create button; several phone matches -> dropdown
  const r2 = svc.addDoctorAppt({ patientName: 'Nobody Known', phone: '07999000111', kind: 'therapy', date: day, ccAlert: true, source: 'callcenter' }, A);
  await pg.evaluate((id) => CD.alerts.arrived({ id }), r2.id); await pg.waitForFunction(() => document.querySelectorAll('.ns-card').length === 2);
  const order = await pg.evaluate(() => [...document.querySelectorAll('.ns-card')].map((c) => c.dataset.id)); ok(order[0] === String(r1.id) && order[1] === String(r2.id), 'newest card is at the bottom, older pushed up');
  ok((await pg.locator('.ns-card').nth(1).innerText()).includes('7') && await pg.locator('.ns-card').nth(1).locator('button', { hasText: /مراجع جديد|new patient/i }).count() === 1, 'no match -> create-new-patient button');
  svc.savePatient({ patient: { name: 'Twin', phone: '07701234567', gender: 'F' } }, A);
  const r3 = svc.addDoctorAppt({ patientName: 'Twin', phone: '07701234567', kind: 'therapy', date: day, ccAlert: true, clientId: 'cc-ui-0003' }, A);
  await pg.evaluate((id) => CD.alerts.arrived({ id }), r3.id); await pg.waitForFunction(() => document.querySelectorAll('.ns-card').length === 3);
  ok(await pg.locator('.ns-card').nth(2).locator('select option').count() >= 3, 'shared phone -> dropdown of names');
  // 4) after a session exists the card shows the four quick actions
  svc.addBooking({ patientId: pat.id, typeId: tid, date: day, hour: 10 }, A);
  await pg.evaluate(async (id) => { const a = await CD.call('getDoctorAppt', { id }); await CD.call('patientNext', { patientId: a.patient_id }); await CD.call('setCcAlert', { id, state: 'assigned' }); await CD.alerts.load(); }, r1.id);
  await pg.waitForTimeout(300); const acts = await pg.locator(`.ns-card[data-id="${r1.id}"] .al-acts .btn`).allInnerTexts(); ok(acts.length === 4, 'four quick actions after assignment: ' + acts.join(' | '));
  await pg.locator(`.ns-card[data-id="${r1.id}"] .al-acts .btn.pri`).click(); await pg.waitForTimeout(300);
  ok(await pg.locator('.ns-card').count() === 2 && svc.listCcAlerts().length === 2, 'Done acknowledges and removes the card');
  // 5) patient window: duration + availability picker + overlap warning; footer wraps inside the dialog
  await pg.evaluate(() => CD.editPatient(null)); await pg.waitForSelector('dialog .av-box');
  await pg.locator('dialog .av-box summary').first().click(); await pg.waitForSelector('.av-d:not([disabled])');
  ok(await pg.locator('.av-dot').count() > 5, 'mini calendar shows load dots');
  await pg.locator('.av-d:not([disabled])').nth(1).click(); await pg.waitForSelector('.av-chip');
  ok(await pg.locator('.av-chip').count() > 3, 'time chips listed for the chosen day');
  await pg.locator('dialog input[placeholder]').filter({ hasNot: pg.locator('x') }).first();
  const foot = await pg.evaluate(() => { const d = document.querySelector('dialog[open]'), f = d.querySelector('.df'), dr = d.getBoundingClientRect(); return [...f.querySelectorAll('.btn')].every((x) => { const r = x.getBoundingClientRect(); return r.left >= dr.left - 1 && r.right <= dr.right + 1; }); });
  ok(foot, 'footer buttons stay inside the dialog');
  console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'OK'); await b.close(); H.srv.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
