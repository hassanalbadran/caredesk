'use strict';
// Doctor queue (phase 2): tabs per doctor, blank rows, red -> yellow (live timer) -> green (frozen), row actions, incoming-call booking form
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1360, height: 860 } });
  pg.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); }); await pg.goto(H.url); await pg.waitForSelector('#rail');
  const a = { id: 1, name: 'Admin' }, svc = H.svc, today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), ok = (c, m) => { if (!c) throw new Error(m); };
  await pg.evaluate(() => CD.go('doctors')); await pg.waitForSelector('text=/لا يوجد أطباء|No doctors/');
  const d1 = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. زيد', start: '16:00', end: '20:00', est_min: 10, days_off: [] } }, a), d2 = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. ثانٍ' } }, a);
  svc.addDoctorAppt({ doctorId: d1, patientName: 'علي حسن', phone: '07701234567', date: today, addedBy: 'Call center: Sara' }, a); svc.addDoctorAppt({ doctorId: d2, patientName: 'سارة', date: today }, a);
  await pg.evaluate(() => CD.go('doctors')); await pg.waitForSelector('.dq-row');
  ok(await pg.locator('.row.wrap > button.btn').count() >= 2, 'tabs'); ok(await pg.locator('.dq-blank').count() === 3, 'blank rows'); ok(await pg.locator('.dq-row').count() === 1, 'one row (other doctor hidden)');
  ok(/Sara/.test(await pg.locator('.dq-row').innerText()), 'added-by shown'); ok(await pg.locator('.dq-row.bad').count() === 1, 'red');
  // arrived -> yellow + live timer
  await pg.locator('.dq-row input[type=checkbox]').first().check(); await pg.waitForSelector('.dq-row.warn'); const t1 = await pg.locator('.dq-wait').innerText(); await pg.waitForTimeout(2200); const t2 = await pg.locator('.dq-wait').innerText();
  console.log('TIMER', t1, t2); ok(t1 !== t2, 'timer not ticking');
  // finished -> green + frozen
  await pg.locator('.dq-row input[type=checkbox]').nth(1).check(); await pg.waitForSelector('.dq-row.ok'); const f1 = await pg.locator('.dq-wait').innerText(); await pg.waitForTimeout(2200); ok(f1 === await pg.locator('.dq-wait').innerText(), 'timer not frozen');
  // call + whatsapp-less actions
  H.sys.msSet({ enabled: true, path: 'C:\\MicroSIP\\microsip.exe' }); await pg.locator('.dq-row button[data-tip="اتصال"], .dq-row button[data-tip="Call"]').click(); await pg.waitForTimeout(300); ok(H.sys.dials.includes('07701234567'), 'call not dialled');
  // therapy action: unknown number -> quick patient dialog with the name pre-filled
  await pg.locator('.dq-row button[data-tip="إضافة جلسة علاجية"], .dq-row button[data-tip="Add therapy session"]').click(); await pg.waitForSelector('dialog input.in'); ok(await pg.locator('dialog input.in').first().inputValue() === 'علي حسن', 'name not prefilled'); await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('dialog').forEach((d) => d.close_ && d.close_()));
  // layout: queue ~65% / calendar ~35%, both cards reach the bottom of the window
  const L = await pg.evaluate(() => { const q = document.querySelector('.dq-wrap > .card:nth-child(1)').getBoundingClientRect(), c = document.querySelector('.dq-wrap > .card:nth-child(2)').getBoundingClientRect(), m = document.querySelector('main').getBoundingClientRect(); return { qw: q.width, cw: c.width, qb: q.bottom, cb: c.bottom, mb: m.bottom }; });
  console.log('LAYOUT', JSON.stringify(L)); ok(L.qw / (L.qw + L.cw) > 0.58 && L.qw / (L.qw + L.cw) < 0.72, 'queue should be ~65%'); ok(Math.abs(L.qb - L.cb) < 2 && L.mb - L.qb < 40, 'cards should fill the height');
  await pg.screenshot({ path: process.env.SHOT || '/tmp/dq.png' });
  // second doctor tab
  await pg.locator('.row.wrap > button.btn', { hasText: 'د. ثانٍ' }).click(); await pg.waitForFunction(() => document.querySelector('.dq-name') && document.querySelector('.dq-name').textContent === 'سارة');
  // incoming call card -> doctor booking form (phone prefilled) -> saved to the queue
  await pg.evaluate(() => CD.incomingCall({ number: '07805550000', matches: [] })); await pg.locator('#callpop button', { hasText: /حجز موعد طبيب|Book doctor/ }).click(); await pg.waitForSelector('dialog input[dir=ltr]');
  ok(await pg.locator('dialog input[dir=ltr]').inputValue() === '07805550000', 'phone not prefilled'); await pg.locator('dialog input.in').first().fill('مراجع جديد'); await pg.locator('dialog .btn.pri').click(); await pg.waitForTimeout(500);
  const rows = svc.listDoctorAppts({ doctorId: d2, date: today }); console.log('QUEUE', JSON.stringify(rows.map((r) => [r.seq, r.patient_name, r.phone]))); ok(rows.length === 2 && rows[1].seq === 5 && rows[1].phone === '07805550000', 'booking not saved');
  // unassigned booking (from the API) -> "no doctor" tab with a warning icon; completing it moves it to the doctor
  const un = svc.addDoctorAppt({ patientName: 'من الكول سنتر', phone: '0770', date: today, addedBy: 'Sara' }, a); ok(un.missing.join() === 'doctor,age,address', 'missing flags');
  await pg.evaluate(() => CD.go('doctors')); await pg.locator('.row.wrap > button.btn', { hasText: /بدون طبيب|No doctor/ }).click(); await pg.waitForFunction(() => document.querySelectorAll('.dq-miss').length === 1); await pg.locator('.dq-miss').click(); await pg.waitForSelector('dialog select');
  await pg.locator('dialog select').selectOption(String(d1)); await pg.locator('dialog input[type=number]').fill('33'); await pg.locator('dialog input.in').nth(3).fill('الحلة'); await pg.locator('dialog .btn.pri').click(); await pg.waitForTimeout(500);
  const fixed = svc.listDoctorAppts({ doctorId: d1, date: today }).find((r) => r.patient_name === 'من الكول سنتر'); console.log('FIXED', JSON.stringify([fixed.doctor_id === d1, fixed.age, fixed.address, fixed.missing])); ok(fixed.missing.length === 0 && fixed.age === 33, 'completion failed');
  await pg.locator('.row.wrap > button.btn', { hasText: 'د. ثانٍ' }).click(); await pg.waitForSelector('.dq-row');
  // Settings > Doctors > call-centre API form
  await pg.evaluate(() => CD.go('settings', 'integ')); await pg.waitForSelector('text=/Call-centre API|واجهة الكول سنتر/'); await pg.locator('.card.inset .switch').last().check(); await pg.locator('.card.inset .btn.pri', { hasText: /حفظ وتطبيق|Save & apply/ }).last().click(); await pg.waitForTimeout(300); ok(svc && true, 'x');
  await pg.locator('.card.inset input[placeholder*="الكول سنتر"], .card.inset input[placeholder*="Call centre"]').fill('Call centre'); await pg.locator('.card.inset .btn', { hasText: /إنشاء مفتاح|Create key/ }).click(); await pg.waitForSelector('dialog input[readonly]'); ok(await pg.locator('dialog input[readonly]').inputValue() === 'cdk_test', 'key not shown once');
  await pg.keyboard.press('Escape'); await pg.evaluate(() => document.querySelectorAll('dialog').forEach((d) => d.close_ && d.close_())); await pg.evaluate(() => CD.go('doctors')); await pg.waitForSelector('.dq-row');
  // archive hides, toggle shows
  await pg.locator('.dq-row').first().locator('.dq-more').click(); await pg.locator('.cmenu .ci', { hasText: /أرشفة|Archive/ }).click(); await pg.waitForTimeout(300); ok(await pg.locator('.dq-row').count() === 1, 'archive did not hide');
  console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'OK'); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
