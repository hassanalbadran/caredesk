// Playwright check of the dashboard against a mocked proxy:  node test/ui.mjs
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public'); const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'text/plain' }); r.end(b); } }); }).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`; const ok = (c, m) => { if (!c) throw new Error(m); };
const pad = (n) => String(n).padStart(2, '0'), today = (() => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })();
const tok = (o) => Buffer.from(JSON.stringify(o)).toString('base64url') + '.sig';
const doctors = { babil: [{ id: 1, name: 'د. زيد', start: '16:00', end: '18:00', days_off: [5], est_min: 30 }, { id: 2, name: 'د. ثانٍ', start: null, end: null, days_off: [], est_min: null }], najaf: [{ id: 7, name: 'د. نجفي', start: '09:00', end: '12:00', days_off: [], est_min: 60 }] };
const rows = { babil: [{ id: 1, doctor_id: 1, patient_name: 'علي حسن', phone: '07701234567', age: 30, address: 'الحلة', date: today, seq: 4, status: 'arrived', added_by: 'Sara', missing: [], kind: 'doctor', time: '16:00' }, { id: 2, doctor_id: 0, patient_name: 'طلب علاج', phone: '0780', age: null, address: null, date: today, seq: 4, status: 'booked', added_by: 'Omar', missing: [], kind: 'therapy', time: null }], najaf: [] };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 860 } }); const pg = await ctx.newPage(); const errs = []; const posts = []; let logins = 0, must = true;
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|fonts/.test(m.text())) errs.push(m.text()); });
  await pg.addInitScript(() => { window.CC_CONFIG = { pollMs: 700 }; });
  await pg.route('**/fonts.g*/**', (r) => r.abort());
  await pg.route('**/auth/login', async (r) => { logins++; const j = r.request().postDataJSON(); if (j.password !== 'Temp-1234' && j.password !== 'New-pass-99') return r.fulfill({ status: 401, json: { ok: false, error: 'البريد أو كلمة المرور غير صحيحة' } }); r.fulfill({ json: { ok: true, token: tok({ e: j.email, n: 'Sara', m: must && j.password === 'Temp-1234', exp: Date.now() + 1e9 }), name: 'Sara', email: j.email, must: must && j.password === 'Temp-1234' } }); });
  await pg.route('**/auth/password', (r) => { must = false; r.fulfill({ json: { ok: true, token: tok({ e: 'sara@call.co', n: 'Sara', m: false, exp: Date.now() + 1e9 }), name: 'Sara', email: 'sara@call.co', must: false } }); });
  await pg.route('**/api/**', async (r) => { const u = new URL(r.request().url()), p = u.pathname.split('/').filter(Boolean).slice(1), m = r.request().method();
    if (p[0] === 'centers') return r.fulfill({ json: { ok: true, data: [{ id: 'babil', name: 'مركز بابل' }, { id: 'najaf', name: 'مركز النجف' }] } });
    if (p[1] === 'doctors') return r.fulfill({ json: { ok: true, data: doctors[p[0]] } });
    if (m === 'POST') { const body = r.request().postDataJSON(); posts.push({ c: p[0], body }); const id = 100 + posts.length; rows[p[0]].push({ id, doctor_id: body.doctorId || 0, patient_name: body.patientName, phone: body.phone, age: body.age, address: body.address, date: body.date, seq: 5, status: 'booked', added_by: 'Sara', missing: [], kind: body.type || 'doctor', time: body.time || null }); return r.fulfill({ status: 201, json: { ok: true, data: { id, seq: 5, missing: [], dayOff: false } } }); }
    r.fulfill({ json: { ok: true, data: rows[p[0]] } }); });
  await pg.goto(base); await pg.waitForSelector('#loginForm:not([hidden])');
  // 1) wrong domain / wrong password / temp password -> forced change -> app
  await pg.fill('#lEmail', 'x@gmail.com'); await pg.fill('#lPass', 'a'); await pg.click('#lGo'); ok(/call\.co/.test(await pg.textContent('#lErr')), 'domain rule'); ok(logins === 0, 'no request for foreign domain');
  await pg.fill('#lEmail', 'sara@call.co'); await pg.fill('#lPass', 'wrong'); await pg.click('#lGo'); await pg.waitForFunction(() => document.querySelector('#lErr').textContent.includes('غير صحيحة'));
  await pg.fill('#lPass', 'Temp-1234'); await pg.click('#lGo'); await pg.waitForSelector('#changeForm:not([hidden])');
  await pg.fill('#cOld', 'Temp-1234'); await pg.fill('#cNew', 'New-pass-99'); await pg.fill('#cNew2', 'different'); await pg.click('#cGo'); ok(/غير متطابقتين/.test(await pg.textContent('#cErr')), 'mismatch');
  await pg.fill('#cNew2', 'New-pass-99'); await pg.click('#cGo'); await pg.waitForSelector('#app:not([hidden])'); await pg.waitForSelector('.row');
  // 2) tabs, calendar chip, day list
  ok((await pg.locator('.tab').count()) === 2, 'two center tabs'); ok(/مركز بابل/.test(await pg.locator('.tab.on').textContent()), 'babil active');
  ok(await pg.locator('.d.today .c').textContent() === '2', 'calendar count'); ok((await pg.locator('.row').count()) === 2 && (await pg.locator('.grp').count()) === 2, 'rows grouped by doctor');
  ok(/جلسة علاجية/.test(await pg.locator('.row .chip.t').textContent()), 'therapy chip');
  // 3) layout
  const L = await pg.evaluate(() => { const a = document.querySelector('#dayCard').getBoundingClientRect(), c = document.querySelector('#calCard').getBoundingClientRect(); return [a.width / (a.width + c.width), Math.abs(a.bottom - c.bottom)]; }); console.log('LAYOUT', L.map((x) => +x.toFixed(2)).join(' ')); ok(L[0] > 0.58 && L[0] < 0.72 && L[1] < 2, 'layout 65/35');
  // 4) doctor appointment: times restricted to the doctor's schedule (16:00-18:00 every 30min), no Fridays, no 8 AM
  await pg.click('#addBtn'); await pg.click('.pk >> text=موعد طبيب'); await pg.selectOption('#modal select >> nth=0', '1');
  const times = await pg.locator('#modal select >> nth=2').locator('option').allTextContents(); console.log('TIMES', times.join(' | ')); const T = times.filter((x) => !/^$/.test(x));
  ok(T.every((x) => /^(4|5):\d\d م/.test(x)) && !T.some((x) => /8:00/.test(x)), 'only working hours'); ok(T.length <= 4 && T.length >= 1, 'slot count');
  const dayOpts = await pg.locator('#modal select >> nth=1').locator('option').evaluateAll((o) => o.map((x) => new Date(x.value + 'T12:00:00').getDay())); ok(dayOpts.length > 20 && !dayOpts.includes(5), 'Friday excluded');
  await pg.selectOption('#modal select >> nth=0', '2'); ok((await pg.locator('#modal select >> nth=2').locator('option').allTextContents())[0].includes('حسب الدور'), 'doctor without hours -> queue');
  await pg.selectOption('#modal select >> nth=0', '1'); await pg.click('#modal .btn.pri'); ok(/الاسم مطلوب/.test(await pg.textContent('#modal .err')), 'name required');
  await pg.fill('#modal input >> nth=0', 'مراجع جديد'); await pg.fill('#modal input >> nth=1', '٠٧٧٠١١١٢٢٢٣'); await pg.fill('#modal input[type=number]', '41'); await pg.click('#modal .btn.pri'); await pg.waitForSelector('#modal', { state: 'hidden' });
  ok(posts.length === 1 && posts[0].c === 'babil' && posts[0].body.doctorId === 1 && posts[0].body.phone === '07701112223' && posts[0].body.age === 41 && /^(16|17):\d\d$/.test(posts[0].body.time), 'doctor POST body ' + JSON.stringify(posts[0])); ok(await pg.locator('.row', { hasText: 'مراجع جديد' }).count() === 1, 'optimistic row');
  // 5) therapy request
  await pg.click('#addBtn'); await pg.click('.pk >> text=جلسة علاجية'); await pg.fill('#modal input >> nth=0', 'مريض علاج'); await pg.fill('#modal input >> nth=1', '07801234567'); await pg.click('#modal .btn.pri'); await pg.waitForSelector('#modal', { state: 'hidden' });
  ok(posts[1].body.type === 'therapy' && !('doctorId' in posts[1].body) && posts[1].body.age === null, 'therapy POST body');
  // 6) real-time: a booking made elsewhere appears within a poll, with a toast; other center gets a badge
  rows.najaf.push({ id: 900, doctor_id: 7, patient_name: 'من النجف', phone: '0770', age: 20, address: 'x', date: today, seq: 4, status: 'booked', added_by: 'Omar', missing: [], kind: 'doctor', time: '09:00' });
  rows.babil.push({ id: 901, doctor_id: 1, patient_name: 'وصل للتو', phone: '0771', age: 1, address: 'x', date: today, seq: 9, status: 'booked', added_by: 'Omar', missing: ['age'], kind: 'doctor', time: '16:30' });
  await pg.waitForSelector('.row:has-text("وصل للتو")', { timeout: 5000 }); await pg.waitForSelector('.tab .nb'); await pg.waitForSelector('.toast:has-text("حجز جديد")', { timeout: 3000 }); ok(await pg.locator('.row.new').count() >= 1, 'new row flash'); ok(await pg.locator('.chip.w').count() === 1, 'missing-info chip');
  // 7) other center tab + session survives reload
  await pg.click('.tab >> nth=1'); await pg.waitForSelector('.row:has-text("من النجف")'); ok(await pg.locator('.tab .nb').count() === 0, 'badge cleared');
  const before = logins; await pg.reload(); await pg.waitForSelector('#app:not([hidden])'); await pg.waitForSelector('.tab.on'); ok(logins === before, 'no new login after reload'); ok(/مركز النجف/.test(await pg.locator('.tab.on').textContent()), 'remembers center');
  await pg.screenshot({ path: process.env.SHOT2 || '/tmp/cc-app.png' }); await pg.click('#addBtn'); await pg.click('.pk >> text=موعد طبيب'); await pg.selectOption('#modal select >> nth=0', '7'); ok((await pg.locator('#modal select >> nth=2').locator('option').allTextContents()).length === 3, 'najaf 9-12 hourly'); await pg.screenshot({ path: process.env.SHOT3 || '/tmp/cc-modal.png' }); await pg.keyboard.press('Escape');
  // 8) logout
  pg.once('dialog', (d) => d.accept()); await pg.click('#userBtn'); await pg.waitForSelector('#loginForm:not([hidden])'); await pg.reload(); await pg.waitForSelector('#loginForm:not([hidden])');
  await pg.screenshot({ path: process.env.SHOT || '/tmp/cc-login.png' }); console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'OK'); await b.close(); srv.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
