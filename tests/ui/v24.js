'use strict';
// v1.4.15: a running timer is visible (bell + panel) and can be finished, extended or stopped from the notifications panel
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1080, height: 680 } });
  pg.on('pageerror', (e) => errs.push(e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  const svc = H.svc, A = { id: 1, name: 'Admin' }, today = svc.today();
  const type = svc.saveCatalog({ kind: 'type', item: { name: 'Physio', duration_min: 30, price: 25000, per_day: 1 } }, A);
  const plan = svc.previewPlan({ plans: [{ typeId: type, count: 1, startDate: today }] });
  svc.savePatient({ patient: { name: 'مراجع المؤقت', phone: '07701234567', gender: 'M' }, bookings: plan.bookings }, A);
  const bk = svc.db.get('SELECT id FROM bookings').id; const row = () => svc.db.get('SELECT status,timer_min,timer_start FROM bookings WHERE id=?', bk);
  if (svc.db.get('SELECT date FROM bookings WHERE id=?', bk).date !== today) svc.db.run('UPDATE bookings SET date=? WHERE id=?', today, bk);
  svc.startTimer({ id: bk, minutes: 20 }, A); await pg.evaluate(() => CD.timerWatch()); await pg.waitForTimeout(1300);
  ok(/^\d\d:\d\d$/.test(await pg.locator('#bell .bt').textContent()), 'the running countdown shows on the bell');
  const open = async () => { await pg.click('#bell'); await pg.waitForSelector('.nf-timer'); };
  await open(); ok(/^(19|20):/.test(await pg.locator('.nf-timer .nf-clock').textContent()), 'panel shows the live countdown first');
  await pg.screenshot({ path: process.env.SHOT || '/tmp/nf24.png' });
  await pg.click('[data-act=t-plus]'); await pg.waitForTimeout(500); ok(row().timer_min === 25, '+5 minutes');
  await pg.click('[data-act=t-stop]'); ok(row().status === 'in_session', 'one press on stop changes nothing yet');
  await pg.click('[data-act=t-stop]'); await pg.waitForTimeout(1200); ok(row().status === 'arrived' && !row().timer_start, 'second press stops it; patient is back to "arrived", not attended');
  ok(await pg.locator('#bell .bt').isHidden(), 'bell clock disappears');
  await pg.keyboard.press('Escape'); await pg.click('#bell'); await pg.waitForSelector('.nf-panel'); 
  if (await pg.locator('[data-act=t-start]').count()) { await pg.fill('.nf-min', '7'); await pg.click('[data-act=t-start]'); await pg.waitForTimeout(600); ok(row().timer_min === 7, 'can start again with chosen minutes'); await pg.click('[data-act=t-finish]'); await pg.waitForTimeout(600); ok(row().status === 'attended', 'finish from the panel'); }
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v24 done'); process.exit(0);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
