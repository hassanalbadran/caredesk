'use strict';
// v1.4.6: barcode card (scan.html) found / not found / actions, settings scanner card, ZK manual defaults + inline help
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  const A = { id: 1, name: 'Admin' }; const svc = H.svc; const today = svc.today();
  const tid = (svc.getCatalog().types[0] || {}).id || svc.saveCatalog({ kind: 'type', item: { name: 'Traction', duration_min: 30, price: 25000, per_day: 1, min_gap_min: 0 } }, A);
  const dev = (svc.getCatalog().devices[0] || {}).id || svc.saveCatalog({ kind: 'device', item: { name: 'Dev A', typeIds: [tid] } }, A);
  const p = svc.savePatient({ patient: { name: 'Scan Patient', phone: '07715559999', gender: 'M' } }, A);
  const bid = svc.addBooking({ patientId: p.id, typeId: tid, date: today, hour: 10, time: '10:00', deviceId: dev }, A);
  const code = svc.getPatient({ id: p.id }).barcode;
  // ---- overlay page with a fake bridge that records what the card asks the main process to do
  const ov = await b.newPage({ viewport: { width: 392, height: 316 } }); ov.on('pageerror', (e) => errs.push(e.message));
  await ov.addInitScript(() => { window.__sys = []; window.__on = {}; window.cd = { call: (m, a) => fetch('/rpc', { method: 'POST', body: JSON.stringify({ k: 'call', m, a }) }).then((r) => r.json()), sys: (m, a) => { window.__sys.push([m, a]); return Promise.resolve({ ok: true, data: true }); }, cloud: () => Promise.resolve({ ok: false }), on: (ch, cb) => { window.__on[ch] = cb; return () => {}; } }; });
  await ov.goto(H.url + '/scan.html'); await ov.waitForFunction(() => window.__on['scan:data']);
  await ov.evaluate(() => window.cd.call('autoLogin', {})); const who = await ov.evaluate(() => window.cd.call('whoami', {})); const found = svc.scanLookup({ code }); const can = who.data.perms;
  await ov.evaluate((d) => window.__on['scan:data'](d), { found: true, code, ...found, can });
  ok(/Scan Patient/.test(await ov.locator('.scn-nm').innerText()), 'card shows the patient name');
  ok(await ov.locator('.scn-row').count() === 1 && /10:00|١٠:٠٠/.test(await ov.locator('.scn-row').innerText()), 'card shows the nearest session time');
  const nb = await ov.locator('.scn-a .btn').allInnerTexts(); ok(nb.length === 5, 'five quick actions for an admin: ' + nb.join('|') + ' can=' + can.length);
  await ov.locator('.scn-a .btn', { hasText: /تسجيل حضور|Check in/ }).click(); await ov.waitForSelector('.scn-msg.ok');
  ok(H.db.get('SELECT status FROM bookings WHERE patient_id=?', p.id).status === 'arrived', 'check-in button marks the booking arrived');
  ok(await ov.locator('.scn-pill.st-arrived').count() === 1, 'status pill updates in place');
  ok(await ov.locator('.scn-a .btn', { hasText: /تسجيل حضور|Check in/ }).count() === 0, 'check-in button disappears once arrived');
  await ov.locator('.scn-a .btn', { hasText: /فتح الملف|Open file/ }).click();
  ok(await ov.evaluate(() => window.__sys.some(([m, a]) => m === 'scanAct' && a.act === 'profile' && a.patientId)), 'open file is forwarded to the main window');
  await ov.locator('.scn-x').click(); ok(await ov.evaluate(() => window.__sys.some(([m]) => m === 'scanClose')), 'close button asks main to hide the card');
  // a secretary without attendance rights gets no check-in/timer buttons
  await ov.evaluate((d) => window.__on['scan:data'](d), { found: true, code, ...found, booking: { ...found.booking, status: 'booked' }, can: ['view_today'] });
  ok(await ov.locator('.scn-a .btn').count() === 1, 'limited secretary only gets open file');
  await ov.evaluate(() => window.__on['scan:data']({ found: false, code: 'ZZ99' }));
  ok(/لم يتم العثور على مراجع بهذا الباركود|No patient found/.test(await ov.locator('.scn-nf').innerText()), 'not found shows the short message');
  // ---- main app: settings card + ZK manual form defaults and help
  const pg = await b.newPage({ viewport: { width: 1360, height: 860 } }); pg.on('pageerror', (e) => errs.push(e.message));
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail'); await pg.click('#nav-settings'); await pg.waitForTimeout(500);
  await pg.evaluate(() => CD.go('settings', 'tags')); await pg.waitForTimeout(600); const has = await pg.locator('[data-act=save-scan]').count() > 0;
  ok(has, 'settings has the scanner card');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); H.close && H.close(); console.log('v16 done'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
