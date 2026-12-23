'use strict';
// v1.4.15: doctor board — readable names, drag & drop changes the queue number, a name can go into a reserved number, "more" menu
const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1080, height: 680 } });
  pg.on('pageerror', (e) => errs.push(e.message)); const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
  await pg.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  await pg.goto(H.url); await pg.waitForSelector('#rail');
  const svc = H.svc, A = { id: 1, name: 'Admin' }, today = svc.today();
  const d = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. زيد', days_off: [] } }, A);
  const add = (patientName, phone) => svc.addDoctorAppt({ doctorId: d, patientName, phone, date: today }, A).id;
  const a = add('مريم صالح عبد الكريم', '07701234567'), c = add('علي حسن', '07701112222'), e = add('سارة محمد', '');
  const seqs = () => svc.listDoctorAppts({ doctorId: d, date: today }).map((r) => r.patient_name + ':' + r.seq).join(' | ');
  await pg.evaluate(() => CD.go('doctors')); await pg.waitForSelector('.dq-row');
  const name = await pg.locator('.dq-row .dq-name').first().boundingBox();
  ok(name.height < 30, 'a full name stays on one line at the minimum window (' + Math.round(name.width) + 'px)');
  ok(await pg.evaluate(() => { const s = document.querySelector('.dq-scroll'); return s.scrollWidth <= s.clientWidth + 1; }), 'the table needs no sideways scrolling');
  await pg.screenshot({ path: process.env.SHOT || '/tmp/dq23.png' });
  await pg.setViewportSize({ width: 1080, height: 960 }); // tall enough that both ends of a drag are on screen (a person gets auto-scroll instead)
  // a real mouse drag (press, move in steps, release) — the same events a person produces
  const drag = async (who, target) => { const g = pg.locator('.dq-row', { hasText: who }).locator('.dq-grip'); await g.hover(); const s = await g.boundingBox(); await pg.mouse.down(); await pg.mouse.move(s.x - 30, s.y + 4, { steps: 4 }); const d = await target.boundingBox(); await pg.mouse.move(d.x + d.width / 2, d.y + d.height / 2, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(500); };
  await drag('سارة', pg.locator('.dq-blank').first()); ok(/سارة محمد:1 /.test(seqs()), 'dragging onto reserved number 1 gives it number 1: ' + seqs());
  await drag('علي', pg.locator('.dq-row', { hasText: 'سارة' })); ok(/علي حسن:1 \| سارة محمد:4 /.test(seqs()), 'dropping on a taken number takes it and shifts the others: ' + seqs());
  await drag('علي', pg.locator('.dq-row', { hasText: 'مريم' })); ok(/سارة محمد:1 \| مريم صالح عبد الكريم:4|مريم.*:1|علي حسن:4/.test(seqs()) && new Set(svc.listDoctorAppts({ doctorId: d, date: today }).map((r) => r.seq)).size === 3, 'dragging down keeps numbers unique: ' + seqs());
  await pg.locator('.dq-blank .dq-fill').first().click(); await pg.waitForSelector('dialog input.in'); await pg.locator('dialog input.in').first().fill('رقم محجوز'); await pg.locator('dialog .btn.pri').click(); await pg.waitForTimeout(500);
  const got = svc.listDoctorAppts({ doctorId: d, date: today }).find((r) => r.patient_name === 'رقم محجوز'); ok(got && got.seq <= 3, 'a new name typed into a reserved row takes that number: ' + seqs());
  await pg.locator('.dq-row', { hasText: 'رقم محجوز' }).locator('.dq-more').click(); await pg.locator('.cmenu .ci', { hasText: /تغيير رقم الدور|Change queue number/ }).click();
  await pg.locator('dialog input[type=number]').fill('9'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(500); ok(/رقم محجوز:9/.test(seqs()), 'the number can also be typed (no dragging needed)');
  // a call-centre number was told to the patient: moving it asks first
  svc.addDoctorAppt({ doctorId: d, patientName: 'مراجع الكول سنتر', date: today, source: 'callcenter' }, A); await pg.evaluate(() => CD.refresh()); await pg.waitForSelector('text=مراجع الكول سنتر');
  const before = seqs(); await drag('الكول', pg.locator('.dq-blank').first()); ok(await pg.locator('dialog[open]').count() === 1 && seqs() === before, 'moving a call-centre booking asks before changing anything');
  await pg.keyboard.press('Escape');
  let denied = false; try { svc.call('setDoctorApptSeq', { id: a, seq: 2 }, { id: 99, name: 'x' }); } catch { denied = true; } ok(denied, 'changing numbers needs the edit permission');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v23 done'); process.exit(0);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
