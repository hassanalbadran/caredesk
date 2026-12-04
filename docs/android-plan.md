# خطة تطبيق الأندرويد (Admin) — للتنفيذ على دفعات صغيرة

الحالة: الدفعة 1 فقط (تسجيل دخول، تقويم/إحصاءات، FCM)، دون ترجمة/تشغيل حقيقي. لا Room ولا hub ولا أوامر بعد.
الملفات الحالية: data/{GasClient,Repository,Models,AccountStore,SettingsStore}.kt · ui/{login,main,day,theme} · push/*.

## ترتيب التنفيذ (كل دفعة تُبنى في CI وتُختبر قبل التالية)
1. ✅ (كُتب، غير مترجم — شغّل CI) **HubClient** (data/HubClient.kt): OkHttp WebSocket لا حاجة له — استعمل REST للـhub: `GET /v1/centers`, `GET /v1/c/<id>/status|events?since=`, `POST /v1/c/<id>/cmd`. التوثيق بمفتاح المدير (`Authorization: Bearer`). نماذج: Center, Status{online,devices,queued}, Event. اختبار وحدة بـMockWebServer.
2. **شاشة المراكز** (ui/centers): بطاقة لكل مركز (متصل/مطفأ، آخر ظهور، طابور معلّق). سحب للتحديث + استطلاع كل 30 ث أثناء الفتح.
3. **الأوامر** (ui/commands): أزرار ping / stats / notify / backup لكل جهاز، مع نتيجة وسجل أخير.
4. **الأحداث والإشعارات**: قائمة events؛ FCM يوقظ التطبيق ← يجلب events?since. (FCM موجود في push/*؛ يلزم تسجيل التوكن `POST /v1/push/register`.)
5. **ملخص المدير (Plane)**: أمر جديد `planeSummary` في `linkCommand` (main.js) يعيد `plane.summary()` ← شاشة «اليوم»: سجل التأخير الأصفر، إجازات المعالجين، الأوقات الفارغة، عدد اللقطات. (الواجهة الخلفية جاهزة: SYS.planeSummary؛ المطلوب فقط إضافة الأمر في linkCommand + الشاشة.)
6. **Room + outbox** (offline-first): جداول centers/events/commands، قائمة انتظار أوامر.
7. **التصميم**: نظام Neo-tactile موحّد (ألوان #051F20…#DAF1DE)، RTL، خطوط Zain/Inter، حالات فارغة وتحميل.
8. **الودجت 4x1/4x2** ثم **المحدّث من GitHub** ثم حتى 3 حسابات.

## قبل البدء بأي دفعة
- شغّل CI الحالي وأصلح أخطاء البناء أولاً (لم تُبنَ منذ الدفعة 1 مع التعديلات).
- مفتاح المدير: يأتي من GAS (`linkToken`/adm) — حدد كيف يخزّنه التطبيق (EncryptedSharedPreferences).
- عقد الـhub ثابت في hub/README.md وhub/src/index.js.

## الدفعة 1 — ما أُنجز
- data/HubClient.kt (centers/status/events/command/registerPush، HubResult لا يرمي استثناءات، تجديد توكن عند 401 مرة واحدة) + HubClient في build.gradle: `HUB_URL` من متغير بيئة CI + تبعيات الاختبار.
- src/test/.../HubClientTest.kt (5 اختبارات).
- التوكن: `API.linkToken` في GAS مع `kind:'own'` وsession حساب المستخدم (14 يوماً) — الدفعة 2 تضيف دالة `GasClient.hubToken(force)` تستعمله وتخزّنه.
- مطلوب منك: ضع سرّ GitHub/متغير `HUB_URL` (رابط الـWorker) في android.yml، وتأكد أن حسابك مُسنَد لمركز (`center`) في GAS.

## الدفعة 2 (مكتوبة، غير مترجمة)
- HubSession (توكن own من GAS `linkToken` + المركز) + شاشة «ربط العيادات» (حالة متصل/مطفأ، أوامر ping/إشعار/نسخة احتياطية، ملخص اليوم من Plane بالأصفر، الأحداث) + تسجيل FCM في الـhub.
- إعادة التصميم: ui/theme/Glass.kt (خلفية متحركة بتوهجين، glass()، enter()، pressable()، OneTimeTip، Grid 8dp)، neo() صارت تعيد glass() فكل الشاشات تغيّرت معاً؛ شاشة إعدادات جديدة بصفوف مجمّعة بلا شروحات؛ تلميح واحد يظهر مرة ويختفي.
- الدفعة 3 المقترحة: Room/outbox للأوامر، تلميع شاشة اليوم (DayScreen بحالات حضر/متأخر)، الودجت، المحدّث. ثم نسخة رسمية (tag android-v1.0.0) بعد اختبارك.

## الدفعة 3 (مكتوبة، غير مترجمة) — التصميم v2 + بيانات المركز
- الجهاز المكتبي: src/main/linkcmd.js (قراءة فقط) يخدم أوامر day/month/patients/patient/team/activity عبر الـhub؛ tests/linkcmd.test.js.
- التطبيق: AppShell بشريط تنقّل زجاجي عائم (الرئيسية، التقويم، المجلدات، المزيد)، HomeScreen (تحية، حبوب تصفية بعدّاد، شريط أسبوع، مخطط زمني بحالات ملوّنة)، MonthScreen (دوائر بحسب الازدحام)، المجلدات: المرضى (بحث + ملف + جلساته)، الفريق (معالجون/أجهزة/أطباء)، السجل؛ المزيد: ربط العيادات، الإعدادات، الحسابات.
- العزل: توكن الحساب من GAS (`linkToken`) مربوط بمركز الحساب فقط؛ الـhub لا يعطي مركزاً آخر.
- حدود 1.0: للقراءة فقط، يتطلب جهاز المركز شغّالاً (لا كاش Room بعد)، تحديث كل 30 ث (بدون دفع لحظي)، ورقة تفاصيل الجلسة والودجت والمحدّث لاحقاً.
- google-services.json موجود في android/app (لا حاجة لإرسال شيء لـFCM).
