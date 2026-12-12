// Browser test of /th-admin against a fake hub (Playwright routes). Run: node test/admin-ui.mjs  (needs playwright)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../public/', import.meta.url).pathname; const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = q.url.split('?')[0]; if (u.endsWith('/')) u += 'index.html'; fs.readFile(path.join(root, u), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise((r) => srv.listen(0, r)); const base = 'http://localhost:' + srv.address().port + '/th-admin/';
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ar-IQ', serviceWorkers: 'block' }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
const KEY = 'good-key'; const accounts = [{ email: 'sara@x.com', name: 'سارة', active: true, links: [{ center: 'babil', kind: 'therapist', id: 3 }] }]; const writes = []; let najafOnline = false;
await pg.route('**/fonts.googleapis.com/**', (r) => r.abort());
await pg.route('**/th-admin/api/**', async (r) => { const q = r.request(); const u = new URL(q.url()); const route = u.pathname.split('/').pop(); const key = q.headers()['x-admin-key'];
  if (key !== KEY) return r.fulfill({ status: 401, json: { ok: false, error: 'مفتاح الإدارة غير صحيح' } });
  if (route === 'centers') return r.fulfill({ json: { ok: true, data: [{ id: 'babil', name: 'مركز بابل' }, { id: 'najaf', name: 'مركز النجف' }] } });
  if (route === 'staff') return u.searchParams.get('center') === 'babil' ? r.fulfill({ json: { ok: true, data: { therapists: [{ id: 3, name: 'د. سارة', active: true }, { id: 4, name: 'علي', active: true }] } } }) : r.fulfill({ status: 503, json: { ok: false, error: 'offline' } });
  if (route === 'accounts' && q.method() === 'GET') return r.fulfill({ json: { ok: true, data: accounts } });
  const b = q.postDataJSON(); writes.push({ m: q.method(), ...b });
  if (q.method() === 'DELETE') accounts.splice(accounts.findIndex((a) => a.email === b.email), 1);
  else { const i = accounts.findIndex((a) => a.email === b.email); const nx = { email: b.email, name: b.name || (accounts[i] || {}).name || b.email, active: b.active ?? true, links: b.links || (accounts[i] || {}).links || [] }; if (i < 0) accounts.push(nx); else accounts[i] = nx; }
  r.fulfill({ json: { ok: true } }); });
const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
await pg.goto(base); await pg.waitForSelector('input[type=password]');
await pg.fill('input[type=password]', 'wrong'); await pg.click('button[type=submit]'); await pg.waitForFunction(() => document.querySelector('.err')?.textContent);
ok(/غير صحيح/.test(await pg.locator('.err').innerText()), 'wrong admin key is refused with a clear message');
await pg.fill('input[type=password]', KEY); await pg.click('button[type=submit]'); await pg.waitForSelector('.arow');
ok((await pg.locator('.arow').count()) === 1 && /سارة/.test(await pg.locator('.arow').innerText()), 'accounts listed'); ok(/مركز بابل: د\. سارة/.test(await pg.locator('.chips').innerText()), 'link shows the staff profile name');
ok(/تعذر قراءة ملفات الموظفين من مركز النجف/.test(await pg.locator('.note.warn').innerText()), 'offline centre explains itself');
await pg.screenshot({ path: '/tmp/thadm-list.png' });
// create
await pg.click('.bar .btn.pri'); await pg.waitForSelector('dialog[open]'); await pg.fill('#f-name', 'حسن'); await pg.fill('#f-mail', 'Hasan@X.com'); await pg.click('dialog .btn.ghost.sm'); const pw = await pg.inputValue('#f-pass'); ok(pw.length === 10, 'password generator');
await pg.locator('dialog select').selectOption('4'); await pg.locator('dialog input[type=number]').fill('9'); await pg.screenshot({ path: '/tmp/thadm-form.png' }); await pg.click('dialog button[type=submit]');
await pg.waitForFunction(() => document.querySelectorAll('.arow').length === 2); const w = writes.at(-1); ok(w.m === 'POST' && w.email === 'hasan@x.com' && w.password === pw, 'account created (email lower-cased)'); ok(JSON.stringify(w.links) === JSON.stringify([{ center: 'babil', id: 4 }, { center: 'najaf', id: 9 }]), 'linked to staff #4 in babil and manual #9 in najaf: ' + JSON.stringify(w.links));
// edit keeps password empty
await pg.locator('.arow').nth(0).locator('button', { hasText: 'تعديل' }).click(); await pg.waitForSelector('dialog[open]'); ok((await pg.inputValue('#f-mail')) === 'sara@x.com' && await pg.locator('#f-mail').isDisabled(), 'edit locks the email'); await pg.click('dialog button[type=submit]'); await pg.waitForFunction(() => !document.querySelector('dialog'));
ok(!('password' in writes.at(-1)), 'edit without a password does not send one');
// disable
await pg.locator('.arow').nth(0).locator('button', { hasText: 'تعطيل' }).click(); await pg.waitForSelector('.arow.off'); ok(writes.at(-1).active === false, 'account switched off');
// delete needs confirmation
await pg.locator('.arow').nth(1).locator('button', { hasText: 'حذف' }).click(); await pg.waitForSelector('dialog[open]'); ok(/حذف حساب حسن/.test(await pg.locator('dialog h2').innerText()), 'delete names the account'); await pg.click('dialog .btn.ghost'); await pg.waitForFunction(() => !document.querySelector('dialog')); ok((await pg.locator('.arow').count()) === 2, 'cancel keeps it');
await pg.locator('.arow').nth(1).locator('button', { hasText: 'حذف' }).click(); await pg.waitForSelector('dialog[open]'); await pg.click('dialog .btn.bad'); await pg.waitForFunction(() => document.querySelectorAll('.arow').length === 1); ok(writes.at(-1).m === 'DELETE', 'deleted after confirming');
// reload stays signed in for this tab; mobile layout has no horizontal scroll
await pg.reload(); await pg.waitForSelector('.arow'); ok(true, 'reload keeps the key for this tab'); await pg.setViewportSize({ width: 375, height: 800 }); await pg.waitForTimeout(100); ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll at 375px'); await pg.screenshot({ path: '/tmp/thadm-mobile.png' });
const txt = await pg.evaluate(() => document.body.innerText); ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(txt), 'no emoji'); ok(errs.length === 0, 'no page errors ' + errs.join('|'));
await b.close(); srv.close(); console.log('ALL OK');
