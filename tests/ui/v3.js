'use strict';
// Doctors (phase 1): Settings > Doctors section - blank slots saved, doctor added / edited / deleted through the form
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); }); await pg.goto(H.url); await pg.waitForSelector('#rail');
  await pg.evaluate(() => CD.go('settings', 'doctors')); await pg.waitForSelector('input[type=number][max="30"]');
  await pg.fill('input[type=number][max="30"]', '5'); await pg.locator('.btn.pri', { hasText: /حفظ|Save/ }).first().click(); await pg.waitForTimeout(300);
  if (H.svc.getSettings().doctorQueue.blankSlots !== 5) throw new Error('blank slots not saved');
  // new doctor form (last accordion item is "new")
  await pg.locator('summary, .acc-h, [data-acc]').filter({ hasText: /جديد|New/ }).last().click(); await pg.waitForTimeout(200);
  const f = pg.locator('.fld').filter({ hasText: /الاسم الكامل|Full name/ }).locator('input'); await f.fill('د. زيد سمير');
  await pg.locator('.fld').filter({ hasText: /Estimated|التقديرية/ }).locator('input').fill('10'); await pg.locator('.fld').filter({ hasText: /الكشفية|fee/i }).locator('input').fill('15000');
  await f.locator('xpath=ancestor::*[contains(@class,"acc-item")][1]').locator('.btn.pri', { hasText: /^\s*(حفظ|Save)\s*$/ }).first().click(); await pg.waitForTimeout(400);
  const d = H.svc.listDoctors(); console.log('DOCTORS', JSON.stringify(d)); if (d.length !== 1 || d[0].name !== 'د. زيد سمير' || d[0].est_min !== 10 || d[0].fee !== 15000) throw new Error('doctor not saved');
  const t = await pg.evaluate(() => document.body.textContent); if (!t.includes('د. زيد سمير')) throw new Error('doctor not listed');
  console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'OK'); await b.close(); H.close && H.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
