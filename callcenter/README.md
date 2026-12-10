# CareDesk Call Center (Cloudflare Pages)

Static dashboard (`public/`) + two small Pages Functions (`functions/`). Not part of the desktop installer.

**Why a proxy:** the clinic API keys must never reach the browser. The dashboard talks only to its own site; the Functions check the agent's sign-in and call the clinics' CareDesk API with the keys kept as Cloudflare secrets. The agent name stored on every booking comes from the signed session, not from the browser.

## Deploy (no KV, no wrangler needed)
1. **Expose each clinic's API** (CareDesk → Settings → Doctors → Call-centre API: enable, create a key with scopes read + add + edit). The API is plain HTTP on the clinic PC; publish it with a tunnel, e.g. `cloudflared tunnel --url http://localhost:3850` (named tunnel → `https://babil-api.example.com`). Do not open the port on the router.
2. Cloudflare → Workers & Pages → Create → Pages → connect the repo, **Root directory** `callcenter`, **Build output** `public`, no build command. (Or `wrangler pages deploy public`.)
3. Pages project → Settings → **Variables and Secrets** → add (type *Secret*), then **redeploy** (Deployments → Retry/Redeploy), because variables apply only to new deployments:
   - `SESSION_SECRET` = any long random text (16+ chars)
   - `AGENTS` = one agent per line: `email|password|Full name`, e.g.
     ```
     sara@call.co|Sara-2026!|Sara Ali
     omar@call.co|Omar-2026!|Omar Hasan
     ```
     (avoid `|` and `;` inside passwords). To add/remove/change an agent just edit this value and redeploy.
   - `BABIL_URL`, `BABIL_KEY`, `NAJAF_URL`, `NAJAF_KEY` = the tunnel URL and the `cdk_…` key of each clinic. (For more centers use a `CENTERS` JSON instead.)
4. Open `https://<your-site>/auth/health`: it lists the configured agents/centers (never the values). If something is missing it shows here.

The session is kept in the browser for 30 days.

`public/config.js` only holds the title and polling interval (default 30 s).

## Behaviour
- Tabs per center; calendar with a count badge per day; click a day → that day's bookings grouped by doctor.
- «إضافة حجز»: **Doctor appointment** (name, phone, doctor, day, time; days off and hours come from the doctor's profile, e.g. a doctor who starts at 4 PM never shows 8 AM) or **Therapy session** (name + phone required; age/address optional) which reaches the secretary as a "therapy session request" under the "No doctor" tab.
- A web worker polls every center in the background; new bookings flash, toast, and badge the other center's tab.
- Tests: `npm test` (functions) and `node test/ui.mjs` (browser, needs Playwright).

## Phone-first agent app
- Built for phones (agents work from home): bottom sheets, big buttons instead of dropdowns, day strip, doctor chips, floating «حجز جديد».
- Per-agent settings (saved on the device, per email): language AR/EN, main centre, list or tiles, drag & drop on/off.
- Drag the ⋮⋮ handle to re-order a day's queue (or use «تقديم/تأخير بمكان» in the detail sheet). Needs the clinic app online; offline bookings show as «بانتظار المركز».
- Two agents + the clinic desk booking at once: numbers are assigned in arrival order, double taps are de-duplicated (`clientId`), nothing is lost.

## الأرشيف الدائم + الموظفون من Google Sheet (اختياري، موصى به)
**المشكلة:** عند إطفاء جهاز المركز (مثلاً بابل من منتصف الليل حتى 10 صباحاً) كان الكول سنتر يرى فقط الحجوزات المنتظرة (الهَب يحتفظ بها 24 ساعة) وتختفي بقية الحجوزات والأطباء. **الحل:** كل ما يصل من المراكز يُنسخ تلقائياً إلى Google Sheet، ويُعرض منه عند انقطاع المركز؛ والحجز للأطباء يبقى يعمل ويُسلَّم للمركز عند اتصاله.

1. ملف `gas/Store.gs`: افتح الشيت ← Extensions ← Apps Script (أو مشروع جديد) ← الصق الملف (غيّر `SHEET_ID_DEFAULT` إن لزم) ← شغّل `setup()` ووافق على الصلاحيات ← Deploy ▸ New deployment ▸ Web app ▸ Execute as: **Me**, Access: **Anyone** ← انسخ `STORE_URL` (رابط `/exec`) و`STORE_KEY` من Execution log.
2. Cloudflare (مشروع الكول سنتر) ← Variables and Secrets ← أضف `STORE_URL` و`STORE_KEY` (Secret) ← Redeploy.
3. افتح `/auth/health`: يجب أن يظهر `store: { ok: true }`.
4. **الموظفون:** في ورقة `CC_Agents` (تُنشأ تلقائياً) اكتب صفاً لكل موظف: `email | password | name | active`. `active` فارغ أو `1` = مفعّل، `0` = موقوف (يخرج خلال دقيقة). يمكن كتابة الرمز كـ `sha256:<hex>` لإخفائه. ما دامت الورقة فارغة يُستعمل متغير `AGENTS` القديم؛ وبعد إضافة أول موظف تصبح الورقة هي المرجع الوحيد.
5. أوراق أخرى (لا تعدّلها يدوياً): `CC_Bookings` (نسخة الحجوزات، تحتفظ 400 يوماً)، `CC_Meta` (الأطباء). تنظيف يومي اختياري: شغّل `installHousekeeping()` مرة.

**السلوك:** عند تحديث المراكز (كل 30 ثانية عند وجود موظف يتصفح) تُكتب التغييرات فقط (إضافة/تعديل/حذف). المركز متصل ← تُعرض بياناته الحية. المركز مطفأ أو الهَب غير متاح ← تُعرض النسخة المحفوظة مع شريط «المركز مطفأ — الحجز متاح»، والتعديل/التقديم والتأخير يحتاج اتصال المركز. حجز جديد أثناء الانقطاع: يُحفظ في الهَب وفي الشيت، ولا يضيع بعد 24 ساعة. لو تعطل الشيت لا يتأثر العمل الحي.


## الحسابات والأرشيف داخل Cloudflare (v1.2.6)
الموظفون يُدارون من `/agents.html` (مفتاح `ADMIN_KEY` من الهَب) والأرشيف داخل الهَب؛ `STORE_URL/STORE_KEY/AGENTS` صارت اختيارية (احتياطي إلى أن يُضاف أول موظف). التفاصيل: `docs/CLOUDFLARE-ONLY-ar.md`.
