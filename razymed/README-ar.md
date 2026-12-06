# الرازي ميد — الموقع + منصة الاستبيانات

**الهيكل:** Cloudflare Pages (الموقع + `/forms/admin` + الروابط `/f/<رابط>`) ⇄ Google Apps Script (تخزين فقط) ⇄ Google Sheet الخاص بك.

## 1) Google Apps Script (مرة واحدة)
1. افتح مشروع Apps Script المرتبط بالشيت ← الصق محتوى `gas/Code.gs` مكان القديم (احذف `Index.html` القديم إن وجد).
2. شغّل الدالة **setup** وامنح الصلاحيات. من *Execution log* انسخ `GAS_KEY` (وهو سري).
3. **Deploy ← New deployment ← Web app** — Execute as: **Me** — Who has access: **Anyone**. انسخ رابط `/exec` (`GAS_URL`).
   - عند أي تعديل لاحق على Code.gs: Deploy ← Manage deployments ← Edit ← Version: New version.
   - الرابط لا يفعل شيئاً بدون `GAS_KEY`.

## 2) GitHub + Cloudflare Pages
1. ضع مجلد `razymed` في مستودع (يمكن مستودع خاص).
2. Cloudflare ← Workers & Pages ← Create ← Pages ← Connect to Git. الاسم: **al-razy-med** (يعطي `al-razy-med.pages.dev`).
   - Root directory: `razymed` — Build command: *فارغ* — Output directory: `public`
3. Settings ← Variables and Secrets (نوع Secret) وأضفها بنفسك:
   | الاسم | القيمة |
   |---|---|
   | `GAS_URL` | رابط `/exec` |
   | `GAS_KEY` | المفتاح من setup |
   | `ADMIN_PASSWORD` | كلمة مرور لوحة الإدارة |
   | `SESSION_SECRET` | نص عشوائي طويل (32+ حرف) |
4. أعد النشر (Retry deployment) بعد إضافة المتغيرات.

## 3) التشغيل
- افتح `/api/health` — يجب أن يظهر `configured:true, admin:true, gas:"ok"`. غير ذلك يدلك على الخلل:
  - `NOT_CONFIGURED`: متغير ناقص/لم يُعد النشر. `GAS_BAD_RESPONSE`: النشر ليس Anyone أو الرابط ليس `/exec`. `AUTH`: `GAS_KEY` لا يطابق.
- ادخل `/forms/admin` ← **الموقع**: ارفع الشعار (يظهر مصغراً عند مشاركة الروابط) واسم الموقع.
- **استبيان جديد** (فارغ أو قالب «تسجيل الكادر») ← عدّل الأسئلة ← **منشور** ← احفظ ← انسخ الرابط `https://al-razy-med.pages.dev/f/xxxxxxx`.
- الردود: جدول + إحصاءات + **تصدير Excel** + **نسخ إلى Google Sheets** (ورقة `R-<رابط>`).
- الرابط المخصص: الإعدادات ← «آخر جزء من الرابط».

## ملاحظات
- معاينة الرابط (واتساب/تيليغرام) تأخذ العنوان والوصف والشعار؛ إن غيرت الشعار قد تحتفظ التطبيقات بالصورة القديمة قليلاً.
- حماية: كوكي موقّع HttpOnly، تأخير عند الخطأ، فخ روبوتات، تحقق كامل من الإجابات في الخادم.
- اختبار محلي: `node tests/dev.js` (يشغّل Code.gs الحقيقي على جداول وهمية) ثم `localhost:8788`.
