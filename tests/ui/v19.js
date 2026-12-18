'use strict';
// v1.4.9: Today board: hour blocks, show/hide empty hours, click an empty block to book, drag a card to another device/hour with the "this day / all later days" question
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 900 } });
  pg.on('pageerror', (e) => errs.push(e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  const svc = H.svc, A = { id: 1, name: 'Admin' }; const today = svc.today();
  const tid = svc.saveCatalog({ kind: 'type', item: { name: 'Traction', duration_min: 30, price: 25000, per_day: 1, min_gap_min: 0 } }, A);
  const dA = svc.saveCatalog({ kind: 'device', item: { name: 'Dev A', typeIds: [tid] } }, A); const dB = svc.saveCatalog({ kind: 'device', item: { name: 'Dev B', typeIds: [tid] } }, A);
  const { addDays } = require('../../src/core/util'); const open = (d) => new Date(d + 'T00:00:00Z').getUTCDay() !== 5; const days = []; for (let d = today; days.length < 3; d = addDays(d, 1)) if (open(d)) days.push(d);
  const p = svc.savePatient({ patient: { name: 'محمد علي حسن الجبوري الكعبي' }, bookings: days.map((date) => ({ type_id: tid, device_id: dA, date, time: '10:00' })) }, A);
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); localStorage.removeItem('cd.todayEmpty'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail'); await pg.evaluate((d) => CD.go('today', { date: d }), days[0]); await pg.waitForSelector('.tb-card');
  ok(await pg.locator('.tb-card').count() === 1, 'session shows as a card in its hour block');
  ok(await pg.locator('.tb-card .tb-name').innerText() === 'محمد علي حسن الجبوري الكعبي', 'the full name is shown, not cut');
  ok(await pg.locator('.tb-hr.empty').first().isHidden(), 'empty hours are hidden by default');
  ok(await pg.locator('.tb-gap').first().isVisible(), 'folded into a thin free line');
  await pg.locator('[data-act=empty]').click(); await pg.waitForTimeout(500);
  ok(await pg.locator('.tb-hr.empty').first().isVisible(), 'toggle shows empty hour blocks'); ok(await pg.evaluate(() => localStorage.getItem('cd.todayEmpty')) === '1', 'preference remembered');
  await pg.locator('.tb-col[data-dev="' + dB + '"] .tb-hr[data-hour="14"] .tb-add').click(); await pg.waitForSelector('dialog[open]'); ok(true, 'clicking an empty block opens the booking dialog'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  // drag to Dev B at 11
  await pg.locator('.tb-card').dragTo(pg.locator('.tb-col[data-dev="' + dB + '"] .tb-hr[data-hour="11"]'));
  await pg.waitForSelector('dialog[open]'); const q = await pg.locator('dialog[open]').innerText(); ok(/اليوم فقط|day only/.test(q) && /الأيام اللاحقة|later days/.test(q), 'drop asks: this day only or all later days');
  await pg.locator('dialog[open] button', { hasText: /الأيام اللاحقة|later days/ }).click(); await pg.waitForTimeout(900);
  const rows = H.db.all('SELECT date,time,device_id FROM bookings WHERE patient_id=? ORDER BY date', p.id);
  ok(rows.every((r) => r.device_id === dB && r.time === '11:00'), 'all three days moved to Dev B 11:00');
  ok(await pg.locator('.tb-col[data-dev="' + dB + '"] .tb-hr[data-hour="11"] .tb-card').count() === 1, 'board shows it in the new block');
  // single-day move back, other days stay
  await pg.locator('.tb-card').dragTo(pg.locator('.tb-col[data-dev="' + dA + '"] .tb-hr[data-hour="9"]')); await pg.waitForSelector('dialog[open]');
  await pg.locator('dialog[open] button', { hasText: /هذا اليوم فقط|This day only/ }).click(); await pg.waitForTimeout(900);
  const r2 = H.db.all('SELECT date,time,device_id FROM bookings WHERE patient_id=? ORDER BY date', p.id); ok(r2[0].device_id === dA && r2[0].time === '09:00' && r2[1].device_id === dB, 'this-day-only leaves later days alone');
  // many devices wrap into rows instead of scrolling sideways
  for (const n of ['Dev C', 'Dev D', 'Dev E']) svc.saveCatalog({ kind: 'device', item: { name: n, typeIds: [tid] } }, A);
  await pg.evaluate(() => CD.refresh()); await pg.waitForTimeout(700);
  ok(await pg.locator('.tb-col').count() === 5, 'five device columns'); ok(await pg.evaluate(() => { const c = document.querySelector('.tb-cols'); return c.scrollWidth <= c.clientWidth + 1 && document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1; }), 'no sideways scrolling with five devices');
  ok(await pg.locator('.tb-cols.dense').count() === 1, 'dense layout with 4+ devices');
  await pg.setViewportSize({ width: 900, height: 900 }); await pg.waitForTimeout(300); ok(await pg.evaluate(() => { const c = document.querySelector('.tb-cols'); return c.scrollWidth <= c.clientWidth + 1; }), 'still no sideways scrolling in a narrow window'); await pg.setViewportSize({ width: 1360, height: 900 });
  // background update download with a live percentage
  await pg.evaluate(() => { window.__cb = null; window.cd.on = (ch, cb) => { if (ch === 'update:progress') window.__cb = cb; return () => {}; }; CD.sys = (n) => (n === 'downloadUpdate' ? new Promise((r) => { window.__done = r; }) : Promise.resolve({})); CD.bgUpdate({ url: 'https://github.com/x.exe', version: '9.9.9' }); });
  await pg.evaluate(() => window.__cb({ pct: 42 })); ok(/42/.test(await pg.locator('.upd-chip').innerText()), 'update chip shows the percentage'); ok(await pg.locator('dialog[open]').count() === 0, 'no dialog blocks the screen while downloading');
  await pg.evaluate(() => window.__done({ file: 'x' })); await pg.waitForTimeout(200); ok(await pg.locator('.upd-chip .btn.pri').isVisible(), 'when done the chip offers restart and update');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v19 done'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
