'use strict';
const { chromium } = require('playwright'); const { start } = require('./harness');
const OUT = process.argv[2] || require('os').tmpdir(); // screenshots never land inside the repository
(async () => {
  const H = await start(); const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } }); const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text()));
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); }); await pg.goto(H.url); await pg.waitForSelector('#rail');
  const A = { id: 1, name: 'Admin' }; const th = H.svc.saveCatalog({ kind: 'therapist', item: { name: 'سارة', active: 1, deviceIds: [], schedule: { 0: [['09:00', '12:00'], ['14:00', '16:00']], 1: [['09:00', '16:00']], 2: [['09:00', '16:00']], 3: [['09:00', '16:00']], 4: [['09:00', '16:00']] } } }, A);
  H.svc.saveCatalog({ kind: 'doctor', item: { name: 'د. ريا', active: 1 } }, A);
  await pg.click('#nav-tools'); await pg.click('#tool-staff'); await pg.waitForSelector('.stf-p'); const n = await pg.$$eval('.stf-p', (e) => e.length); if (n !== 2) throw new Error('staff list ' + n);
  await pg.click('.stf-p >> nth=0'); await pg.waitForSelector('.stf-d'); await pg.click('.stf-main button:has-text("تسجيل حضور")'); await pg.waitForTimeout(700); await pg.screenshot({ path: OUT + '/staff0.png' }); await pg.waitForSelector('.stf-main button:has-text("تسجيل انصراف")');
  await pg.screenshot({ path: OUT + '/staff.png' });
  await pg.click('#nav-tools'); await pg.click('#tool-history'); await pg.waitForSelector('.stf-d.hist'); const ev = await pg.$$eval('.hist-ev .row', (e) => e.length); if (ev < 1) throw new Error('no journal events');
  await pg.screenshot({ path: OUT + '/history.png' });
  await pg.click('#nav-settings'); await pg.waitForTimeout(300);
  if (errs.length) throw new Error('console: ' + errs.join(' | ')); console.log('staff ui ok'); await b.close(); H.srv.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
