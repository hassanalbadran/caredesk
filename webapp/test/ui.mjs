// Browser test of the therapist app against a fake hub (Playwright routes). Run: node test/ui.mjs  (needs playwright)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../public/', import.meta.url).pathname; const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const p = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); }); await new Promise((r) => srv.listen(0, r)); const base = 'http://localhost:' + srv.address().port;
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ar-IQ', serviceWorkers: 'block' }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
let now = Date.now(); const today = new Date().toISOString().slice(0, 10); const acts = [];
const S = { id: 11, date: today, time: '10:00', end: '10:30', status: 'arrived', seq: 1, total: 12, patient: 'أحمد علي', type: 'علاج طبيعي', device: 'جهاز 1', queue: 1, waitMin: 7 };
const state = { waiting: { next: S, others: [{ ...S, id: 12, patient: 'زينب حسن', queue: 2, waitMin: 3 }, { ...S, id: 13, patient: 'مريم كاظم', queue: 3, waitMin: 1 }], running: [] }, sess: { ...S, status: 'arrived', plannedMin: 30, timerStart: null, timerMin: null } };
await pg.route('**/fonts.googleapis.com/**', (r) => r.abort()); await pg.route('**/auth/login', (r) => r.fulfill({ json: { ok: true, token: 'tok', name: 'سارة', email: 'sara@x.com', centers: [{ id: 'babil', name: 'مركز بابل' }, { id: 'najaf', name: 'مركز النجف' }] } }));
await pg.route('**/auth/me', (r) => r.fulfill({ json: { ok: true, name: 'سارة', email: 'sara@x.com', centers: [{ id: 'babil', name: 'مركز بابل' }, { id: 'najaf', name: 'مركز النجف' }] } }));
await pg.route('**/api/**', async (r) => { const cmd = new URL(r.request().url()).pathname.split('/').pop(); const a = r.request().postDataJSON() || {}; const ok = (data) => r.fulfill({ json: { ok: true, data: { now: Date.now(), ...data } } });
  if (cmd === 'thWeek') return ok({ from: today, to: today, sessions: [{ ...S, status: 'booked' }, { ...S, id: 21, time: '11:00', patient: 'حسين جاسم', status: 'booked' }] });
  if (cmd === 'thToday') return ok({ date: today, sessions: [S, { ...S, id: 12, patient: 'زينب حسن' }, { ...S, id: 14, time: '13:00', patient: 'علي رضا', status: 'booked' }] });
  if (cmd === 'thWaiting') return ok(state.waiting); if (cmd === 'thFinished') return ok({ date: today, sessions: [{ ...S, id: 9, patient: 'كريم سعد', status: 'attended', attendedAt: Date.now() - 600000 }] });
  if (cmd === 'thSession') return ok(state.sess);
  if (cmd === 'thAct') { acts.push(a); const s = state.sess; if (a.action === 'start') Object.assign(s, { status: 'in_session', timerStart: Date.now(), timerMin: 30 }); if (a.action === 'add') s.timerMin += a.minutes; if (a.action === 'reset') s.timerStart = Date.now(); if (a.action === 'finish') Object.assign(s, { status: 'attended', timerStart: null, attendedAt: Date.now() }); return ok({ id: s.id, status: s.status, timerStart: s.timerStart, timerMin: s.timerMin }); }
  r.fulfill({ status: 404, json: { ok: false } }); });
const ok = (c, m) => { if (!c) throw new Error('FAIL ' + m); console.log('OK  ', m); };
await pg.goto(base); await pg.waitForSelector('form'); await pg.fill('input[name=email]', 'sara@x.com'); await pg.fill('input[name=password]', 'secret1'); await pg.click('button[type=submit]');
await pg.waitForSelector('.pick'); ok((await pg.locator('.pick button').count()) === 2, 'two centres to choose from'); await pg.locator('.pick button', { hasText: 'النجف' }).click();
await pg.waitForSelector('.hero'); ok((await pg.locator('.hero .name').innerText()) === 'أحمد علي', 'next patient is shown'); ok((await pg.locator('.badge-btn b').innerText()) === '2', 'badge counts the others waiting');
ok((await pg.locator('#tab-next .bdg').innerText()) === '3', 'tab badge shows everyone waiting'); await pg.screenshot({ path: '/tmp/th-next.png' });
// long press on the badge lists everyone
const bb = await pg.locator('.badge-btn').boundingBox(); await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await pg.mouse.down(); await pg.waitForTimeout(650); await pg.mouse.up(); await pg.waitForSelector('.sheet');
ok((await pg.locator('.sheet .ses').count()) === 3, 'long-press opens the full waiting list'); const sheetTxt = await pg.locator('.sheet').innerText(); ok(/زينب حسن/.test(sheetTxt) && /ينتظر منذ 3/.test(sheetTxt), 'list shows names and waiting time'); await pg.screenshot({ path: '/tmp/th-list.png' }); await pg.click('.sheet .ib');
// session
await pg.addInitScript(() => { window.__osc = 0; const A = window.AudioContext || window.webkitAudioContext; if (A) { const o = A.prototype.createOscillator; A.prototype.createOscillator = function () { window.__osc++; return o.call(this); }; } });
await pg.reload(); await pg.waitForSelector('.hero');
await pg.click('.hero .btn.pri'); await pg.waitForSelector('.sess'); await pg.waitForFunction(() => document.querySelector('.sess .btn.bad'));
ok(acts[0].action === 'start', 'the big Start button on the next-patient card starts the timer by itself'); await pg.waitForTimeout(1300); const t1 = await pg.locator('#big').innerText(); ok(/^29:5\d$/.test(t1), 'countdown runs: ' + t1);
await pg.locator('.sq[aria-label="+5"]').click(); await pg.waitForTimeout(300); ok(acts.at(-1).action === 'add' && acts.at(-1).minutes === 5, '+5 minutes sent'); ok(/^34:5\d$/.test(await pg.locator('#big').innerText()), 'timer extended');
await pg.locator('.sq[aria-label="-5"]').click(); await pg.waitForTimeout(300); ok(acts.at(-1).minutes === -5, '-5 minutes sent');
await pg.locator('.sq', { hasText: 'تعديل المدة' }).click(); await pg.waitForSelector('.sheet input'); await pg.fill('.sheet input', '40'); await pg.locator('.sheet .btn.pri').click(); await pg.waitForTimeout(300); ok(acts.at(-1).action === 'add' && acts.at(-1).minutes === 10, 'manual edit to 40 min sends +10: ' + JSON.stringify(acts.at(-1))); ok(/^39:5\d$/.test(await pg.locator('#big').innerText()), 'timer shows the edited length');
await pg.click('#big'); ok(/^00:0\d$/.test(await pg.locator('#big').innerText()), 'tap switches to elapsed'); await pg.screenshot({ path: '/tmp/th-session.png' });
// persistent alarm: a session already past its time rings again and again until Stop alarm
await pg.locator('.sess .btn.bad').click(); await pg.waitForSelector('.sheet'); await pg.locator('.sheet .btn.bad').click(); await pg.waitForFunction(() => !document.querySelector('.sess'), null, { timeout: 4000 }); ok(acts.at(-1).action === 'finish', 'finish confirmed and saved');
Object.assign(state.sess, { status: 'in_session', timerStart: Date.now() - 31 * 60000, timerMin: 30 }); const f = state.sess; await pg.locator('#tab-week').click(); await pg.locator('#tab-next').click(); await pg.waitForSelector('.hero'); await pg.click('.hero .btn.pri'); await pg.waitForSelector('.sess .btn.warn', { timeout: 4000 }); ok(true, 'Stop alarm button appears when the time is up');
const c0 = await pg.evaluate(() => window.__osc); await pg.waitForTimeout(6000); const c1 = await pg.evaluate(() => window.__osc); ok(c1 - c0 >= 8, 'the alarm keeps ringing (notes in 6s: ' + (c1 - c0) + ')');
await pg.locator('.sess .btn.warn').click(); await pg.waitForTimeout(300); const c2 = await pg.evaluate(() => window.__osc); await pg.waitForTimeout(3500); ok((await pg.evaluate(() => window.__osc)) === c2 && !(await pg.locator('.sess .btn.warn').count()), 'Stop alarm silences it');
await pg.locator('.sess .ib').first().click(); await pg.waitForFunction(() => !document.querySelector('.sess')); Object.assign(state.sess, { status: 'arrived', timerStart: null, timerMin: null });
await pg.locator('#tab-week').click(); await pg.waitForSelector('.day'); ok((await pg.locator('.main .ses').count()) === 2, 'weekly tab lists the day'); await pg.screenshot({ path: '/tmp/th-week.png' });
await pg.locator('#tab-done').click(); await pg.waitForSelector('.ses'); ok(/كريم سعد/.test(await pg.locator('.main').innerText()), 'finished tab lists today');
await pg.locator('.top .ib').nth(1).click(); await pg.waitForSelector('.sheet .sw'); ok(await pg.locator('.sheet').innerText().then((t) => /تسجيل الخروج/.test(t)), 'settings opens'); await pg.screenshot({ path: '/tmp/th-set.png' }); await pg.locator('.sheet .ib').click();
const emoji = /[\u{1F000}-\u{1FFFF}☀-➿]/u; ok(!emoji.test(await pg.locator('body').innerText()), 'no emoji in the UI');
// reload keeps the user signed in (1-year session)
await pg.reload(); await pg.waitForSelector('.shell'); ok((await pg.locator('.top h1').innerText()) === 'سارة', 'a reload stays signed in');
ok(errs.length === 0, 'no page errors ' + errs.join('|')); await b.close(); srv.close(); console.log('webapp ui OK');
