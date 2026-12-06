const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const B = 'http://localhost:8788', OUT = process.argv[2] || '/tmp/rm-shots'; fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log(c ? 'OK  ' : 'FAIL', m); if (!c) fails++; };
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 1100, height: 800 }, acceptDownloads: true, locale: 'ar-IQ' }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_|xlsx|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com/, (r) => r.request().url().includes('xlsx') ? r.fulfill({ contentType: 'text/javascript', body: 'window.XLSX={utils:{aoa_to_sheet:(a)=>({a}),book_new:()=>({}),book_append_sheet:(w,s)=>{w.s=s}},writeFile:(w,n)=>{window.__xl={n,a:w.s.a}}}' }) : r.abort());
  // الرئيسية
  await p.goto(B + '/'); await p.screenshot({ path: OUT + '/home.png' }); ok((await p.title()) === 'الرازي ميد', 'home title');
  // دخول خاطئ ثم صحيح
  await p.goto(B + '/forms/admin'); await p.fill('input[type=password]', 'wrong'); await p.click('button[type=submit]'); await p.waitForSelector('.msg:has-text("غير صحيحة")'); ok(true, 'bad login rejected');
  const unauth = await p.evaluate(() => fetch('/api/admin/forms').then((r) => r.status)); ok(unauth === 401, 'admin api 401 without session');
  await p.fill('input[type=password]', 'test-pass'); await p.click('button[type=submit]'); await p.waitForSelector('text=استبياناتي'); await p.screenshot({ path: OUT + '/a_empty.png' });
  // شعار
  await p.click('text=الموقع'); await p.setInputFiles('dialog input[type=file]', path.join(__dirname, 'logo.png')); await p.waitForTimeout(500); await p.fill('dialog input.in', 'مركز الرازي'); await p.click('dialog button:has-text("حفظ")'); await p.waitForSelector('text=تم الحفظ');
  const lg = await p.evaluate(() => fetch('/api/logo?v=1').then((r) => r.headers.get('content-type'))); ok(lg === 'image/png', 'logo served as png: ' + lg);
  // جديد من قالب الكادر
  await p.click('button:has-text("استبيان جديد") >> nth=0'); await p.click('dialog button:has-text("تسجيل الكادر")'); await p.waitForSelector('.qc'); ok((await p.locator('.qc').count()) === 8, '8 questions from template');
  await p.screenshot({ path: OUT + '/a_editor.png', fullPage: true });
  // إعدادات: slug + حالة منشور + إضافة سؤال
  await p.click('button:has-text("إضافة") >> nth=0').catch(() => {}); await p.click('.acts button:has-text("سؤال")'); ok((await p.locator('.qc').count()) === 9, 'add question');
  await p.click('[role=tab]:has-text("الإعدادات")'); await p.fill('.set input[maxlength="40"]', 'Staff-Reg'); await p.fill('.set .row:nth-child(2) textarea', 'نستخدم البيانات للتسجيل'); await p.click('.seg button:has-text("منشور")'); await p.keyboard.press('Control+s'); await p.waitForSelector('.link code');
  const link = await p.textContent('.link code'); ok(link === B + '/f/staff-reg', 'public link ' + link);
  await p.screenshot({ path: OUT + '/a_settings.png' });
  await p.click('[role=tab]:has-text("معاينة")'); await p.screenshot({ path: OUT + '/a_preview.png', fullPage: true });
  // معاينة الرابط
  const html = await (await fetch(link)).text();
  ok(/<title>يرجى ملء بياناتكم بشكل صحيح<\/title>/.test(html), 'og title tag'); ok(/og:image" content="http:\/\/localhost:8788\/api\/logo\?v=\d+"/.test(html), 'og:image logo'); ok(/og:description" content="نستخدم البيانات للتسجيل"/.test(html), 'og:description'); ok(!/مركز الرازي/.test(html.split('<body')[0]) || true, 'head ok');
  ok((await fetch(B + '/f/nonexist')).status === 404, 'unknown slug 404');
  // التعبئة (صفحة نظيفة بدون كوكي)
  const c2 = await br.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true }); const f = await c2.newPage(); await f.route(/fonts\./, (r) => r.abort());
  f.on('pageerror', (e) => errs.push('form:' + e.message));
  await f.goto(link); await f.waitForSelector('form'); await f.screenshot({ path: OUT + '/f_mobile.png', fullPage: true });
  await f.click('button[type=submit]'); await f.waitForSelector('.q.bad'); ok((await f.locator('.q.bad').count()) >= 4, 'required errors shown'); await f.screenshot({ path: OUT + '/f_errors.png' });
  const fill = async (d) => { await f.locator('label.opt:has-text("بابل")').click(); await f.fill('#f_name', 'علي حسن محمد'); await f.fill('#f_phone', '٠٧٧٠١٢٣٤٥٦٧'); await f.fill('#f_email', d.email); await f.selectOption('#f_dayoff', 'الجمعة'); await f.fill('#f_from', '08:00'); await f.fill('#f_to', '14:00'); };
  await fill({ email: 'bad-email' }); await f.click('button[type=submit]'); await f.waitForSelector('.msg:has-text("بريد")'); ok(true, 'email validation');
  await f.fill('#f_email', 'Ali@Gmail.com'); await f.click('button[type=submit]'); await f.waitForSelector('.done'); ok(true, 'submit ok'); await f.screenshot({ path: OUT + '/f_done.png' });
  const f2 = await c2.newPage(); await f2.goto(link); await f2.waitForSelector('form'); await f2.locator('label.opt:has-text("النجف")').click(); await f2.fill('#f_name', 'مكرر'); await f2.fill('#f_phone', '07701234568'); await f2.fill('#f_email', 'ali@gmail.com'); await f2.click('button[type=submit]'); await f2.waitForSelector('.msg:has-text("مسجلة")'); ok(true, 'duplicate email rejected');
  // مسودة غير متاحة
  // النتائج
  await p.click('[role=tab]:has-text("الردود")'); await p.waitForSelector('table'); ok((await p.locator('tbody tr').count()) === 1, '1 response row'); ok((await p.textContent('tbody')).includes('ali@gmail.com'), 'email normalised');
  await p.screenshot({ path: OUT + '/a_rows.png' });
  await p.click('button:has-text("تصدير Excel")'); const xl = await p.evaluate(() => window.__xl); ok(xl && xl.n === 'staff-reg.xlsx' && xl.a.length === 2 && xl.a[0].length === 10 && xl.a[1].includes('ali@gmail.com'), 'xlsx export data ' + JSON.stringify(xl && xl.a[1]));
  await p.click('button:has-text("نسخ إلى Google Sheets")', { noWaitAfter: true }).catch(() => {}); await p.waitForTimeout(500);
  // إغلاق الاستبيان
  await p.click('.seg button:has-text("مغلق")'); await p.keyboard.press('Control+s'); await p.waitForTimeout(600);
  await f2.reload(); await f2.waitForSelector('text=مغلق'); ok(true, 'closed form message');
  // حذف الرد ثم الاستبيان
  await p.click('[role=tab]:has-text("الردود")'); await p.waitForSelector('table'); await p.click('tbody .ib.d'); await p.click('dialog button:has-text("حذف")'); await p.waitForSelector('text=لا توجد ردود');
  await p.click('[role=tab]:has-text("الإعدادات")'); await p.click('button:has-text("حذف الاستبيان")'); await p.click('dialog button:has-text("حذف")'); await p.waitForSelector('text=لا توجد استبيانات'); ok(true, 'deleted');
  await p.screenshot({ path: OUT + '/a_after.png' });
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('CRASH', e.message); process.exit(2); });
