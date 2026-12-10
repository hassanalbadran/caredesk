// Playwright check of the phone-first dashboard against a mocked proxy:  node test/ui.mjs   (SHOTS=dir to keep screenshots)
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public'); const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(b); } }); }).listen(0);
await new Promise((ok) => srv.once('listening', ok));
const base = `http://127.0.0.1:${srv.address().port}`; const ok = (c, m) => { if (!c) throw new Error(m); };
const pad = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, today = iso(new Date());
const tok = (o) => Buffer.from(JSON.stringify(o)).toString('base64url') + '.sig'; const SH = process.env.SHOTS || '/tmp';
const doctors = { babil: [{ id: 1, name: 'د. زيد', start: '16:00', end: '18:00', days_off: [5], est_min: 30 }, { id: 2, name: 'د. ثانٍ', start: null, end: null, days_off: [], est_min: null }], najaf: [{ id: 7, name: 'د. نجفي', start: '09:00', end: '12:00', days_off: [], est_min: 60 }] };
const mk = (id, doc, name, seq, extra = {}) => ({ id, doctor_id: doc, patient_name: name, phone: '0770123456' + (id % 10), age: 30, address: 'الحلة', date: today, seq, status: 'booked', wait_seconds: 0, added_by: 'Omar', missing: [], kind: 'doctor', time: '', ...extra });
const rows = { babil: [mk(1, 1, 'علي حسن', 4, { time: '16:00' }), mk(2, 1, 'زينب كاظم', 5, { time: '16:30' }), mk(3, 1, 'حيدر نعيم', 6, { time: '17:00', status: 'arrived' }), mk(4, 1, 'سارة وليد', 7, { time: '17:30' }), mk(5, 0, 'مريض علاج', 1, { kind: 'therapy', missing: ['phone'] })], najaf: [mk(50, 7, 'من النجف', 4, { time: '09:00' })] };
let off = false, posts = [], moves = [];
const clock = (() => { const n = new Date(), t = new Date(n); t.setHours(8, 0, 0, 0); return t - n; })(); // browser clock pinned to 08:00 so past slots are not hidden
const names = (pg) => pg.locator('.item .nm').allTextContents();
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|fonts/.test(m.text())) errs.push(m.text()); });
  await pg.addInitScript(`(() => { const O = ${clock}, R = Date; class D extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + O); } static now() { return R.now() + O; } } globalThis.Date = D; })();`);
  await pg.addInitScript(() => { window.CC_CONFIG = { pollMs: 600 }; });
  await pg.route('**/fonts.g*/**', (r) => r.abort());
  await pg.route('**/auth/login', (r) => { const j = r.request().postDataJSON(); if (j.password !== 'Temp-1234') return r.fulfill({ status: 401, json: { ok: false, error: 'البريد أو كلمة المرور غير صحيحة' } }); r.fulfill({ json: { ok: true, token: tok({ e: j.email, n: 'Sara', m: false, exp: Date.now() + 1e9 }), name: 'Sara', email: j.email, must: false } }); });
  await pg.route('**/api/**', async (r) => { const u = new URL(r.request().url()), p = u.pathname.split('/').filter(Boolean).slice(1), m = r.request().method(), c = p[0];
    if (c === 'centers') return r.fulfill({ json: { ok: true, data: [{ id: 'babil', name: 'مركز بابل' }, { id: 'najaf', name: 'مركز النجف' }] } });
    if (p[1] === 'doctors') return r.fulfill({ json: { ok: true, data: doctors[c], ...(off ? { cached: true } : {}) } });
    if (m === 'POST') { const body = r.request().postDataJSON(); posts.push({ c, body }); if (rows[c].some((x) => x.cid && x.cid === body.clientId)) return r.fulfill({ status: 201, json: { ok: true, data: { id: rows[c].find((x) => x.cid === body.clientId).id, seq: 0, missing: [], duplicate: true } } });
      if (off) return r.fulfill({ status: 202, json: { ok: true, queued: true, data: { id: null, seq: null, missing: [] } } });
      const seq = Math.max(3, ...rows[c].filter((x) => x.doctor_id === (body.doctorId || 0) && x.date === body.date).map((x) => x.seq)) + 1, id = 100 + posts.length; rows[c].push(mk(id, body.doctorId || 0, body.patientName, seq, { date: body.date, phone: body.phone, age: body.age, address: body.address || '', time: body.time || '', kind: body.type === 'therapy' ? 'therapy' : 'doctor', added_by: 'Sara', cid: body.clientId })); return r.fulfill({ status: 201, json: { ok: true, data: { id, seq, missing: [] } } }); }
    if (m === 'PATCH') { const id = Number(p[2]), body = r.request().postDataJSON(); moves.push({ id, body }); if (off) return r.fulfill({ status: 503, json: { ok: false, error: 'offline' } });
      const t = rows[c].find((x) => x.id === id), grp = rows[c].filter((x) => x.doctor_id === t.doctor_id && x.date === t.date).sort((a, z) => a.seq - z.seq), seqs = grp.map((x) => x.seq), ord = grp.filter((x) => x.id !== id), at = body.beforeId == null ? ord.length : ord.findIndex((x) => x.id === body.beforeId); ord.splice(at < 0 ? ord.length : at, 0, t); ord.forEach((x, i) => { x.seq = seqs[i]; });
      return r.fulfill({ json: { ok: true, order: ord.map((x) => ({ id: x.id, seq: x.seq })) } }); }
    r.fulfill({ json: { ok: true, data: rows[c].filter((x) => (!u.searchParams.get('from') || x.date >= u.searchParams.get('from')) && (!u.searchParams.get('to') || x.date <= u.searchParams.get('to'))) } }); });
  await pg.goto(base); await pg.waitForSelector('#loginForm:not([hidden])');
  // 1) login (+ language toggle on the login screen)
  await pg.screenshot({ path: `${SH}/cc-login.png` }); await pg.click('#gateLang button >> text=English'); ok(/Sign in/.test(await pg.textContent('#lGo')) && (await pg.getAttribute('html', 'dir')) === 'ltr', 'english login'); await pg.click('#gateLang button >> text=العربية');
  await pg.fill('#lEmail', 'sara@call.co'); await pg.fill('#lPass', 'wrong'); await pg.click('#lGo'); await pg.waitForFunction(() => document.querySelector('#lErr').textContent.includes('غير صحيحة'));
  await pg.fill('#lPass', 'Temp-1234'); await pg.click('#lGo'); await pg.waitForSelector('#app:not([hidden])'); await pg.waitForSelector('.item');
  // 2) phone layout: no horizontal scroll, big tap targets, centre buttons, day strip with count, doctor chips
  const lay = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, fab: document.querySelector('#addBtn').getBoundingClientRect().height, tabs: document.querySelectorAll('#centers button').length, small: [...document.querySelectorAll('button,a.call,.opt')].filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 34 && e.getBoundingClientRect().width < 34)).length }));
  ok(lay.sw <= lay.cw, 'no horizontal overflow ' + JSON.stringify(lay)); ok(lay.fab >= 52 && lay.tabs === 2 && lay.small === 0, 'touch targets ' + JSON.stringify(lay));
  ok(await pg.locator('.dchip.on .c').textContent() === '5', 'day count chip'); ok((await pg.locator('.grp').count()) === 2, 'grouped by doctor / therapy');
  ok((await names(pg)).join() === 'مريض علاج,علي حسن,زينب كاظم,حيدر نعيم,سارة وليد' || (await names(pg)).join() === 'علي حسن,زينب كاظم,حيدر نعيم,سارة وليد,مريض علاج', 'queue order ' + (await names(pg)).join());
  await pg.screenshot({ path: `${SH}/cc-list.png` });
  // 3) doctor filter chips
  await pg.click('#docs .chip-btn >> nth=1'); ok((await pg.locator('.grp').count()) === 1, 'filter'); await pg.click('#docs .chip-btn >> nth=0');
  // 4) drag & drop: only booked rows have a grip; dragging "سارة" above "زينب" re-orders on the server; nobody is lost
  ok((await pg.locator('.grip').count()) === 4, 'grip only on booked rows (not the arrived one)');
  const box = async (sel) => (await pg.locator(sel).boundingBox());
  const grip = await box('.item:has-text("سارة وليد") .grip'), target = await box('.item:has-text("زينب كاظم")');
  await pg.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await pg.mouse.down(); await pg.mouse.move(grip.x + 10, (grip.y + target.y) / 2, { steps: 6 }); await pg.mouse.move(grip.x + 10, target.y + 8, { steps: 8 });
  await pg.screenshot({ path: `${SH}/cc-drag.png` }); await pg.mouse.up(); await pg.waitForFunction(() => document.querySelectorAll('.item .nm')[1] && document.querySelectorAll('.item .nm')[1].textContent === 'سارة وليد');
  ok(moves.length === 1 && moves[0].id === 4 && moves[0].body.beforeId === 2, 'move request ' + JSON.stringify(moves)); ok(rows.babil.filter((x) => x.doctor_id === 1).sort((a, z) => a.seq - z.seq).map((x) => x.id).join() === '1,4,2,3', 'server order');
  ok((await pg.locator('.item').count()) === 5, 'nobody lost');
  // 5) another agent books at the same moment: it appears at the end, existing order untouched
  rows.babil.push(mk(60, 1, 'من زميل', 8, { time: '17:30', added_by: 'Omar' })); await pg.waitForSelector('.item:has-text("من زميل")', { timeout: 5000 }); await pg.waitForSelector('.toast:has-text("من زميل")');
  ok((await names(pg)).filter((x) => /وليد|زميل|كاظم/.test(x)).join() === 'سارة وليد,زينب كاظم,من زميل', 'colleague booking appended');
  // 6) detail sheet: call/WhatsApp buttons, move-by-one buttons (no dragging needed)
  await pg.click('.item:has-text("زينب كاظم") .nm'); await pg.waitForSelector('#sheet .btn.wa'); ok((await pg.getAttribute('#sheet a.btn.pri', 'href')).startsWith('tel:07'), 'tel'); ok((await pg.getAttribute('#sheet .btn.wa', 'href')).startsWith('https://wa.me/9647'), 'wa');
  await pg.click('#sheet button:has-text("تقديم بمكان")'); await pg.waitForFunction(() => [...document.querySelectorAll('.item .nm')].map((x) => x.textContent).join().includes('زينب كاظم,سارة وليد')); await pg.screenshot({ path: `${SH}/cc-detail.png` }); await pg.keyboard.press('Escape'); await pg.waitForSelector('#sheetWrap', { state: 'hidden' });
  // 7) booking: everything is a button (no <select>), doctor -> day -> time, double tap = one booking (same clientId)
  await pg.click('#addBtn'); await pg.waitForSelector('#sheet .opt'); ok((await pg.locator('#sheet select').count()) === 0, 'no dropdowns'); await pg.screenshot({ path: `${SH}/cc-book0.png` });
  await pg.click('#sheet [data-doc="1"]'); const days = await pg.locator('#sheet [data-day]').evaluateAll((o) => o.map((x) => new Date(x.dataset.day + 'T12:00:00').getDay())); ok(days.length > 20 && !days.includes(5), 'Friday excluded');
  const times = await pg.locator('#sheet [data-t]').allTextContents(); ok(times.length === 5 && times[0] === 'حسب الدور' && times.slice(1).every((x) => /^(4|5):\d\d م/.test(x)), 'by-turn option first, then the doctor hours ' + times.join('|'));
  await pg.click('#sheet [data-t="17:00"]'); await pg.click('#sheet .btn.pri'); ok(/الاسم مطلوب/.test(await pg.textContent('#sheet .err')), 'name required');
  await pg.fill('#sheet input >> nth=0', 'مراجع جديد'); await pg.fill('#sheet input >> nth=1', '٠٧٧٠١١١٢٢٢٣'); await pg.fill('#sheet input[type=number]', '41'); await pg.screenshot({ path: `${SH}/cc-book1.png` });
  await pg.dblclick('#sheet .btn.pri'); await pg.waitForSelector('#sheetWrap', { state: 'hidden' }); await pg.waitForSelector('.item:has-text("مراجع جديد")');
  const mine = posts.filter((x) => x.body.patientName === 'مراجع جديد'); ok(mine.length >= 1 && new Set(mine.map((x) => x.body.clientId)).size === 1 && mine[0].body.phone === '07701112223' && mine[0].body.time === '17:00' && mine[0].body.doctorId === 1, 'booking body / one clientId ' + JSON.stringify(mine));
  ok(rows.babil.filter((x) => x.patient_name === 'مراجع جديد').length === 1, 'one booking on the server');
  // 8) therapy request via buttons
  await pg.click('#addBtn'); await pg.click('#sheet [data-k="therapy"]'); await pg.fill('#sheet input >> nth=0', 'مريض جلسات'); await pg.fill('#sheet input >> nth=1', '07801234567'); await pg.click('#sheet .btn.pri'); await pg.waitForSelector('.item:has-text("مريض جلسات")'); ok(posts.at(-1).body.type === 'therapy' && !('doctorId' in posts.at(-1).body), 'therapy body');
  // 9) settings: tiles view, drag off, home centre, language — per agent, remembered after reload
  await pg.click('#setBtn'); await pg.click('#sheet [data-v="tiles"]'); await pg.click('#sheet [data-v="off"]'); await pg.screenshot({ path: `${SH}/cc-settings.png` });
  await pg.click('#sheet [data-v="najaf"]'); await pg.keyboard.press('Escape'); await pg.waitForSelector('.grp-list.tiles'); ok((await pg.locator('.grip').count()) === 0, 'dnd off -> no grips'); ok(/النجف/.test(await pg.locator('#centers .on').textContent()), 'home centre applied'); await pg.screenshot({ path: `${SH}/cc-tiles.png` });
  await pg.reload(); await pg.waitForSelector('#app:not([hidden])'); await pg.waitForSelector('.grp-list.tiles'); ok(/النجف/.test(await pg.locator('#centers .on').textContent()), 'home centre remembered');
  await pg.click('#setBtn'); await pg.click('#sheet [data-v="en"]'); ok((await pg.getAttribute('html', 'dir')) === 'ltr' && /Settings/.test(await pg.textContent('#sheet h3')), 'english UI'); await pg.screenshot({ path: `${SH}/cc-en.png` }); await pg.click('#sheet [data-v="ar"]'); await pg.keyboard.press('Escape');
  // 10) month calendar
  await pg.click('.dchip.calbtn'); await pg.waitForSelector('#sheet .cal button.today'); await pg.screenshot({ path: `${SH}/cc-cal.png` }); await pg.click('#sheet .cal button.today'); await pg.waitForSelector('#sheetWrap', { state: 'hidden' });
  // 11) clinic PC off: cached doctors, booking accepted as pending, re-order refused with a clear message
  off = true; await pg.click('#centers button >> nth=0'); await pg.reload(); await pg.waitForSelector('#app:not([hidden])'); await pg.waitForSelector('.note:has-text("المركز مطفأ")');
  await pg.click('#addBtn'); await pg.click('#sheet [data-k="therapy"]'); await pg.fill('#sheet input >> nth=0', 'حجز بدون مركز'); await pg.fill('#sheet input >> nth=1', '07811112222'); await pg.click('#sheet .btn.pri');
  await pg.waitForSelector('.toast:has-text("المركز مطفأ")'); await pg.waitForSelector('.item.st-pending:has-text("حجز بدون مركز")'); await pg.screenshot({ path: `${SH}/cc-offline.png` }); off = false;
  // 12) desktop width still fine
  await pg.setViewportSize({ width: 1280, height: 800 }); const dw = await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth); ok(dw, 'desktop no overflow'); await pg.screenshot({ path: `${SH}/cc-desktop.png` });
  // 13) logout
  await pg.click('#setBtn'); pg.once('dialog', (d) => d.accept()); await pg.click('#sheet .btn.danger'); await pg.waitForSelector('#loginForm:not([hidden])');
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'OK'); await b.close(); srv.close(); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
