'use strict';
// Plane settings card (one-click setup, therapist dropdowns, manual section) + today's board
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); }); await pg.goto(H.url); await pg.waitForSelector('#rail'); const ok = (c, m) => { if (!c) throw new Error(m); };
  const a = { id: 1, name: 'Admin' }; H.svc.saveCatalog({ kind: 'therapist', item: { name: 'أحمد', days: [0, 1, 2, 3, 4, 5, 6], active: 1, deviceIds: [] } }, a);
  await pg.evaluate(() => { document.body.append(CD.planeForm()); }); await pg.waitForSelector('text=إعداد تلقائي');
  ok(await pg.locator('select.in').count() === 1, 'one therapist dropdown'); ok(await pg.locator('details').count() === 1, 'manual section is collapsed');
  await pg.locator('button', { hasText: 'إعداد تلقائي' }).click(); await pg.waitForSelector('text=✅ المشروع');
  await pg.evaluate(() => CD.planeBoard()); await pg.waitForSelector('dialog'); ok(/الأوقات الفارغة/.test(await pg.locator('dialog').innerText()), 'board');
  await pg.screenshot({ path: process.env.SHOT || '/tmp/plane.png' }); console.log('ERRORS', errs.length, errs.slice(0, 3)); await b.close(); H.srv.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
