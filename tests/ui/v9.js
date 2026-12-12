'use strict';
// Payroll page and the Fingerprint settings panel: render with real data, open a payslip, drive the scan / link flow through stubbed device calls.
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 900 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  const a = { id: 1, name: 'Admin' };
  H.svc.saveCatalog({ kind: 'therapist', item: { name: 'سارة', days: [0, 1, 2, 3, 4, 5, 6], active: 1, deviceIds: [] } }, a);
  H.svc.saveCatalog({ kind: 'therapist', item: { name: 'علي', days: [0, 1, 2, 3, 4, 5, 6], active: 1, deviceIds: [] } }, a);
  const t0 = H.svc.staffList().find((s) => s.name === 'سارة'); H.svc.staffPaySave({ kind: t0.kind, id: t0.id, base: 900000 }, a);
  let devices = []; let linked = null;
  Object.assign(H.sys, {
    zkStatus: () => ({ collector: false, devices, enroll: null }),
    zkScan: () => [{ ip: '192.168.1.50', port: 4370, name: 'Terminal 1', serial: 'ABC123', known: false }],
    zkSaveDevices: ({ devices: d }) => { devices = d.map((x, i) => ({ ...x, id: x.id || 'zk' + i, state: 'off' })); return { collector: false, devices, enroll: null }; },
    zkCollector: ({ on }) => ({ collector: on, devices, enroll: null }), zkEnrollCancel: () => ({}), zkEnrollStart: ({ kind, id }) => { linked = { kind, id }; return {}; }, zkPull: () => ({ added: 3 }), zkUsers: () => [{ bio_id: '7', name: 'Sara' }],
  });
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); }); await pg.goto(H.url); await pg.waitForSelector('#rail');
  const ok = (c, m) => { if (!c) throw new Error(m); console.log('OK  ', m); };

  await pg.evaluate(() => CD.go('payroll')); await pg.waitForSelector('.pay .pay-r');
  ok((await pg.locator('.pay .pay-r').count()) === 2, 'payroll lists both people');
  await pg.locator('.pay .pay-r', { hasText: 'سارة' }).click(); await pg.waitForSelector('.pay-side .pay-eq');
  const side = await pg.locator('.pay-side').innerText(); ok(/900/.test(side), 'payslip shows the base salary');
  ok((await pg.locator('.pay-r', { hasText: 'علي' }).locator('.pill.warn').count()) === 1, 'a person without a base salary is flagged');
  // add a bonus from the panel
  await pg.locator('.pay-act button').nth(1).click(); await pg.waitForSelector('dialog[open]');
  await pg.locator('dialog[open] input').nth(1).fill('50000').catch(() => {}); await pg.keyboard.press('Escape');
  const emoji = /[\u{1F000}-\u{1FFFF}☀-➿]/u; ok(!emoji.test(await pg.locator('.pay').innerText()), 'no emoji on the payroll page');

  await pg.evaluate(() => CD.go('settings')); await pg.waitForSelector('.acc-item'); await pg.locator('.acc-h', { hasText: 'البصمة والحضور' }).click(); await pg.waitForSelector('.bio');
  await pg.locator('.bio button', { hasText: 'بحث عن أجهزة' }).click(); await pg.waitForSelector('.bio-found');
  await pg.locator('.bio-found button', { hasText: 'إضافة' }).click(); await pg.waitForSelector('.bio-dev:not(.bio-found .bio-dev)');
  ok(devices.length === 1 && devices[0].ip === '192.168.1.50', 'a found device is added with one click');
  ok((await pg.locator('.bio table tbody tr').count()) === 2, 'staff list is shown with their device numbers');
  await pg.locator('.bio table tbody tr', { hasText: 'سارة' }).locator('button', { hasText: 'ربط بالبصمة' }).click(); await pg.waitForSelector('dialog[open] .bio-pulse');
  ok(linked && linked.id === t0.id, 'enrolment starts for the chosen person'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  // manual link by number
  await pg.locator('.bio table tbody tr', { hasText: 'علي' }).click({ button: 'right' }); await pg.locator('.cmenu .ci', { hasText: 'إدخال الرقم' }).click(); await pg.waitForSelector('dialog[open] input');
  await pg.fill('dialog[open] input', '١٢'); await pg.locator('dialog[open] button.pri').click(); await pg.waitForFunction(() => document.querySelector('.bio table')?.innerText.includes('12'));
  ok(H.svc.bioList().find((x) => x.name === 'علي').bio_id === '12', 'manual link stores the number in Latin digits');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); H.srv.close(); console.log('v9 OK');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
