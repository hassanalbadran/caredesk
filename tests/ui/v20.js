'use strict';
// v1.4.11: adding a new patient from a clicked hour is the SAME full form as everywhere (count, add package, planner, patterns, preview)
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 900 } });
  pg.on('pageerror', (e) => errs.push(e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  const svc = H.svc, A = { id: 1, name: 'Admin' }; const today = svc.today();
  const tid = svc.saveCatalog({ kind: 'type', item: { name: 'Traction', duration_min: 30, price: 25000, per_day: 1, min_gap_min: 0 } }, A);
  const dA = svc.saveCatalog({ kind: 'device', item: { name: 'Dev A', typeIds: [tid] } }, A);
  const { addDays } = require('../../src/core/util'); let d = today; while (new Date(d + 'T00:00:00Z').getUTCDay() === 5) d = addDays(d, 1);
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  const openSlot = async () => { await pg.evaluate(([date, tid, dev]) => CD.editPatient(null, null, { slot: { date, hour: 10, typeId: tid, deviceId: dev } }), [d, tid, dA]); await pg.waitForSelector('dialog[open] input.in'); await pg.waitForTimeout(300); };
  await openSlot();
  const dlg = pg.locator('dialog[open]');
  ok(await dlg.locator('input[type=number][min="1"]').count() >= 1, 'the number-of-sessions field is available from a clicked hour');
  ok((await dlg.innerText()).includes(await pg.evaluate(() => t('addPkg'))), 'add-package button is available');
  ok((await dlg.innerText()).includes(await pg.evaluate(() => t('plr.title'))), 'session planner button is available');
  ok(await dlg.locator('select[data-tip]').count() === 1, 'remembered patterns list is available');
  // three sessions from one clicked hour
  await dlg.locator('input.in').first().fill('زائر الساعة'); await dlg.locator('input.in').nth(1).fill('07701234567');
  const cnt = dlg.locator('input[type=number][min="1"]').first(); await cnt.fill('3'); await cnt.dispatchEvent('change');
  await pg.evaluate(() => { const b = [...document.querySelectorAll('dialog[open] .btn.pri')].find((x) => /حفظ|Save/.test(x.textContent)); b.click(); });
  await pg.waitForTimeout(1200);
  const pats = svc.searchPatients({ q: 'زائر', status: 'all', limit: 5 }); ok(pats.length === 1, 'patient saved');
  const full = svc.getPatient({ id: pats[0].id }); ok(full.bookings.length === 3, 'three sessions were created from one clicked hour, got ' + full.bookings.length);
  ok(full.bookings.some((x) => x.date === d && x.time === '10:00'), 'the first session sits on the clicked hour');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v20 done'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
