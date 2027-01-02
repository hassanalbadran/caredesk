'use strict';
// Staff permissions: the editor (one tab per section), and what each restricted account can see and do.
const path = require('path'); const { chromium } = require('playwright'); const { start } = require('./harness');
(async () => {
  const H = await start(); const errs = []; const refused = []; const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 760 } });
  const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); }; const out = process.env.SHOTS || '';
  await ctx.addInitScript(() => { localStorage.setItem('cd.welcomed', '1'); localStorage.setItem('cd.tour', '1'); });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push(e.message));
  // any refusal the screens run into by themselves means a button or a page calls something the account may not do
  pg.on('response', async (r) => { if (!r.url().endsWith('/rpc')) return; const j = await r.json().catch(() => null); if (j && j.code === 'FORBIDDEN') refused.push(JSON.parse(r.request().postData()).m); });
  const shot = async (n) => { if (out) { await pg.waitForTimeout(250); await pg.screenshot({ path: path.join(out, n + '.png') }); } };
  await pg.goto(H.url); await pg.waitForSelector('#rail'); const svc = H.svc, A = { id: 1, name: 'Admin' };
  const typeId = svc.saveCatalog({ kind: 'type', item: { name: 'مساج', duration_min: 30, price: 25000 } }, A);
  svc.saveCatalog({ kind: 'device', item: { name: 'جهاز 1', typeIds: [typeId] } }, A); svc.saveCatalog({ kind: 'therapist', item: { name: 'معالج أول' } }, A);
  const docId = svc.saveCatalog({ kind: 'doctor', item: { name: 'د. علي', fee: 25000 } }, A);
  const day = svc.today();
  svc.savePatient({ patient: { name: 'مراجع الجلسات', phone: '07701112223' }, bookings: [{ type_id: typeId, date: day, time: '10:00' }] }, A);
  svc.addDoctorAppt({ doctorId: docId, patientName: 'مراجع الطبيب', phone: '07704445556', date: day }, A);

  // ---- the editor ----
  await pg.evaluate(() => CD.go('settings', 'staff')); await pg.waitForSelector('[data-k="staff"] .acc-item');
  const item = pg.locator('[data-k="staff"] .acc-item').last(); await item.locator('.acc-h').click(); await item.locator('.sp-split').waitFor();
  const form = item.locator('.sp');
  ok(await form.locator('.sp-tab').count() === 10, 'one tab per section');
  await form.locator('[data-preset="doctor"]').click();
  ok(await form.locator('[data-sw="doctor"]').isChecked() && !(await form.locator('[data-sw="sessions"]').isChecked()), 'doctor-only template leaves sessions off');
  ok(/الطبيب/.test(await form.locator('.sp-sees').innerText()) && !/التقويم/.test(await form.locator('.sp-sees').innerText()), 'the summary lists what the account will see');
  await form.locator('input.in').first().fill('سكرتير الطبيب');
  await form.locator('[data-tab="sessions"]').click(); ok(await form.locator('[data-perm="sessions.cancel"]').isDisabled(), 'an action is locked while its tab is closed');
  ok(/يحتاج/.test(await form.locator('.sp-item.no small').first().innerText()), 'and says why');
  await form.locator('[data-sw="sessions"]').check(); ok(await form.locator('[data-perm="sessions.cancel"]').isEnabled() && !(await form.locator('[data-perm="sessions.cancel"]').isChecked()), 'switching a section on opens its tabs only, never delete');
  await form.locator('[data-sw="sessions"]').uncheck();
  await form.locator('[data-tab="doctor"]').focus(); await pg.keyboard.press('ArrowDown'); ok(await form.locator('[data-tab="patients"][aria-selected="true"]').count() === 1, 'arrow keys move between section tabs');
  await form.locator('[data-tab="doctor"]').click(); await form.locator('[data-perm="doctor.edit"]').scrollIntoViewIfNeeded(); await shot('perm-doctor');
  await form.locator('[data-act="save"]').click(); await pg.waitForFunction(() => document.querySelectorAll('[data-k="staff"] .acc-item').length === 3);
  const saved = svc.getCatalog().secretaries.find((s) => s.name === 'سكرتير الطبيب');
  ok(saved && saved.allowed.join() === 'doctor.view,doctor.add,doctor.status,doctor.edit,settings.look,print', 'saved exactly what was ticked: ' + (saved && saved.allowed.join()));

  const mk = (name, perms) => svc.saveSecretary({ name, role: 'secretary', perms: ['v2', ...perms] }, A);
  const spec = svc.permSpec(); const preset = (id) => spec.presets.find((p) => p.id === id).perms;
  const signIn = async (id, name) => { H.as(id, name); refused.length = 0; await pg.reload(); await pg.waitForSelector('#rail'); await pg.waitForTimeout(500); };
  const rail = () => pg.$$eval('#rail button', (l) => l.map((x) => (x.id || x.dataset.act).replace('nav-', '').replace('-btn', '')).join());
  const blocked = async (v, arg) => { await pg.evaluate(([n, a]) => CD.go(n, a), [v, arg]); await pg.waitForTimeout(250); return (await pg.locator('#main .empty-st').count()) === 1 && (await pg.locator('#main .empty-st svg, #main .empty-st .empty-ic').count()) > 0; };
  const visit = async (v) => { await pg.click('#nav-' + v); await pg.waitForTimeout(700); };

  // ---- doctor bookings only ----
  await signIn(saved.id, saved.name);
  ok(await rail() === 'doctors,settings,logout', 'doctor-only menu: ' + await rail());
  for (const v of ['today', 'calendar', 'tools', 'patients', 'staff', 'payroll', 'history', 'whatsapp']) ok(await blocked(v), v + ' is closed');
  await visit('doctors'); await pg.waitForSelector('.dq-row'); await shot('doc-only');
  await pg.locator('.dq-row .dq-more').first().click(); await pg.waitForSelector('.cmenu'); const menu = await pg.locator('.cmenu').innerText();
  ok(!/حذف|أرشفة|واتساب/.test(menu), 'no delete, archive or WhatsApp in the row menu'); await pg.keyboard.press('Escape');
  await visit('settings'); ok(await pg.locator('.sx-it').count() >= 1 && await pg.locator('.sx-it[aria-label="الموظفون"], .sx-it[aria-label="الصلاحيات"]').count() === 0, 'no staff settings');
  await pg.click('#bell'); await pg.waitForSelector('.nf-panel'); await pg.waitForTimeout(400); await pg.keyboard.press('Escape');
  ok(refused.length === 0, 'doctor-only screens never call anything refused: ' + refused.join());

  // ---- sessions secretary: books and attends, cannot delete ----
  const ses = mk('سكرتير جلسات', preset('sessions')); await signIn(ses, 'سكرتير جلسات');
  ok(await rail() === 'new-booking,today,calendar,settings,logout', 'sessions menu: ' + await rail());
  for (const v of ['doctors', 'tools', 'payroll', 'whatsapp', 'patients']) ok(await blocked(v), v + ' is closed');
  await visit('today'); await pg.waitForSelector('.tb-card'); await shot('ses-today');
  ok(await pg.locator('.tb-card .att').first().isEnabled(), 'can mark attendance');
  await pg.locator('.tb-card').first().click({ button: 'right' }); await pg.waitForSelector('.cmenu'); ok(!/حذف|أرشفة|انقطاع|واتساب/.test(await pg.locator('.cmenu').innerText()), 'no delete / archive / WhatsApp on a session'); await pg.keyboard.press('Escape');
  await visit('calendar'); await pg.waitForSelector('.fday.today'); await pg.locator('.fday.today .tbtn').first().click(); await pg.waitForSelector('.dcard'); await pg.locator('.dcard:has(.pill.ok)').first().click(); await pg.waitForSelector('.pc');
  await pg.locator('.pc').first().click({ button: 'right' }); await pg.waitForSelector('.cmenu'); const m2 = await pg.locator('.cmenu').innerText(); ok(!/حذف/.test(m2) && /قص/.test(m2), 'can move but not delete on the device page'); await pg.keyboard.press('Escape');
  await pg.locator('.pc').first().click(); await pg.waitForTimeout(250); await pg.keyboard.press('Escape');
  const pid = svc.searchPatients({ q: 'مراجع الجلسات' })[0].id;
  await pg.evaluate((id) => CD.openProfile(id), pid); await pg.waitForSelector('dialog.dlg .acc-item'); const prof = await pg.locator('dialog.dlg').innerText(); ok(!/حجوزات الطبيب/.test(prof), 'the profile hides doctor visits'); await pg.keyboard.press('Escape');
  await pg.evaluate((id) => CD.editPatient(id), pid); await pg.waitForSelector('dialog.dlg .acc-item'); await shot('ses-edit'); await pg.keyboard.press('Escape');
  await pg.click('#bell'); await pg.waitForSelector('.nf-panel'); await pg.waitForTimeout(500); await pg.keyboard.press('Escape');
  ok(refused.length === 0, 'sessions screens never call anything refused: ' + refused.join());

  // ---- view only ----
  const view = mk('مشاهد', preset('viewer')); await signIn(view, 'مشاهد');
  await visit('today'); await pg.waitForSelector('.tb-card'); ok(await pg.locator('.tb-card .att').first().isDisabled() && await pg.locator('button.tb-add').count() === 0, 'view only: no attendance, no booking');
  ok(!/IQD/.test(await pg.locator('#main').innerText()), 'and no money');
  await visit('calendar'); await pg.waitForSelector('.fday.today .tbtn'); await pg.locator('.fday.today .tbtn').first().click(); await pg.waitForSelector('.dcard'); await pg.locator('.dcard:has(.pill.ok)').first().click(); await pg.waitForSelector('.pc');
  ok(await pg.locator('.pc').first().getAttribute('draggable') === 'false', 'cannot drag a session');
  await visit('doctors'); await pg.waitForSelector('.dq-row'); ok(await pg.locator('.dq-head .btn.pri').count() === 0 && await pg.locator('.dq-row input[type=checkbox]').first().isDisabled(), 'doctor page is read only');
  await visit('settings');
  ok(refused.length === 0, 'view-only screens never call anything refused: ' + refused.join());

  // ---- the reported hole: calendar only must not reach tools or payroll ----
  const cal = mk('تقويم فقط', ['calendar.view']); await signIn(cal, 'تقويم فقط');
  ok(await rail() === 'calendar,settings,logout', 'calendar-only menu: ' + await rail());
  for (const v of ['tools', 'payroll', 'staff', 'patients', 'history']) ok(await blocked(v), v + ' is closed to calendar only');
  await shot('cal-blocked');

  // ---- every other template walks all its own pages without a refusal ----
  for (const id of ['secretary', 'supervisor']) {
    const who = mk(id, preset(id)); await signIn(who, id);
    for (const v of (await rail()).split(',').filter((x) => !['new-booking', 'logout'].includes(x))) await visit(v);
    for (const v of ['patients', 'staff', 'payroll', 'history']) if (await pg.evaluate((n) => CD.canOpen(n), v)) { await pg.evaluate((n) => CD.go(n), v); await pg.waitForTimeout(600); }
    await visit('settings'); const n = await pg.locator('.sx-it').count(); for (let i = 0; i < n; i++) { await pg.locator('.sx-it').nth(i).click(); await pg.waitForTimeout(300); }
    ok(refused.length === 0, id + ' template: no refused call on any page ' + refused.join());
  }

  // ---- narrow window ----
  H.as(1, 'Admin'); await pg.setViewportSize({ width: 900, height: 640 }); await pg.reload(); await pg.waitForSelector('#rail'); await pg.evaluate(() => CD.go('settings', 'staff')); await pg.waitForSelector('[data-k="staff"] .acc-item');
  const it2 = pg.locator('[data-k="staff"] .acc-item').nth(2); await it2.locator('.acc-h').click(); await it2.locator('.sp-split').waitFor(); await it2.locator('.sp-split').scrollIntoViewIfNeeded(); await shot('perm-narrow');
  ok(await pg.evaluate(() => { const s = document.querySelector('.sx-scroll'); return s.scrollWidth <= s.clientWidth; }), 'no sideways scroll when narrow');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  await b.close(); console.log('v28 done'); process.exit(0);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
