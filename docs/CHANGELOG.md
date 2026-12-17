## v1.4.8
إصدار رسمي: صقل تجربة الاستعمال (لوحة المفاتيح، حالات الفراغ والتحميل والخطأ).

- **حلقة تركيز موحّدة:** أي زر أو حقل أو رابط يُستعمل بلوحة المفاتيح يظهر حوله إطار واضح بلون CareDesk (دون المساس بالأنماط الخاصة الموجودة).
- **اختصارات لوحة المفاتيح:** Alt+1 إلى 9 و0 للانتقال بين أقسام القائمة الجانبية (تظهر في تلميح كل زر)، Ctrl+K للبحث في الصفحة الحالية، Alt+N لإضافة مريض، F1 لشاشة الاختصارات. لا توجد اختصارات بحرف واحد عمدًا حتى لا تتعارض مع ماسح الباركود. لا تعمل أثناء فتح نافذة أو الجولة التعريفية.
- **حالات الفراغ:** صفحة المرضى تفرّق بين "لا يوجد مرضى بعد" (زر إضافة مريض) و"لا يوجد مرضى يطابقون بحثك" (زر مسح المرشحات). صفحة اليوم عند خلوّها تعرض شرحًا وزر الانتقال إلى التقويم.
- **التحميل:** الصفحات البطيئة (أكثر من 0.2 ثانية) تعرض هيكلًا رماديًا بدل صفحة فارغة.
- **الخطأ:** إذا فشل تحميل صفحة تظهر رسالة بالسبب وزر "إعادة التحميل" بدل صفحة بيضاء.

**اختبارات:** `tests/ui/v18.js`.

## v1.4.7
إصدار رسمي: جولة تعريفية تفاعلية للسكرتير تحلّ محل الجولة القديمة.

**الجولة التعريفية التفاعلية (27 خطوة في 8 مراحل)**
- المراحل: البداية، التقويم، المرضى، اليوم والجلسات، الأطباء، التنبيهات، الفريق والرسائل، الإعدادات.
- تُضيء العنصر الحقيقي على الشاشة وتظهر بطاقة صغيرة فيها اسم المرحلة، "الخطوة N من 27"، شريط تقدّم، وأزرار تخطي/السابق/التالي.
- التقدّم التلقائي: الخطوات التي تقول "افتح المرضى" أو "افتح اليوم" أو "افتح الأطباء" أو "افتح الإعدادات" أو "اضغط على الجرس" تنتقل وحدها عندما تضغط فعلًا على العنصر المضيء.
- لوحة المفاتيح: Esc للتخطي، وأسهم اليمين/اليسار للتنقل (حسب اتجاه اللغة).
- الأقسام التي لا تملك صلاحيتها (مثل الرواتب) تُحذف خطواتها تلقائيًا.
- يُحفظ التقدّم لكل مستخدم في الإعدادات (المفتاح `tutorial.progress`): إن أُغلق البرنامج في منتصف الجولة تستأنف من حيث توقفت، وإن أُكملت أو تُخطّيت لا تظهر مجددًا.
- إعادتها: الإعدادات ← حول البرنامج ← "إعادة الجولة التعريفية"، أو من القائمة السريعة.
- بلا أي إيموجي، وتستعمل ألوان وأنماط CareDesk الحالية، وتحترم تقليل الحركة.

**ملاحظات صريحة**
- أماكن العناصر المضيئة تعتمد على أسماء عناصر الواجهة الحالية؛ إن لم يُعثر على عنصر تُعرض الخطوة وسط الشاشة دون تمييز بدل أن تتعطل.
- جُرّبت آليًا في متصفح اختبار (التنقل، الرجوع، الأسهم، الضغط الحقيقي، Esc، الحفظ، الإعادة) ولم تُجرَّب على Windows الفعلي.

**اختبارات:** `tests/tutorial.test.js` (27 خطوة، 8 مراحل، نصوص عربية وإنجليزية، لا إيموجي، محفزات صحيحة) واختبار الواجهة `tests/ui/v17.js`.

## v1.4.6
إصدار رسمي: تسجيل الحضور التلقائي مع التوكيل يصبح افتراضيًا، عودة قارئ الباركود بشكل أذكى (بطاقة عائمة سريعة)، وتحسين إضافة أجهزة البصمة.

**1) تسجيل الحضور التلقائي للجلسات العلاجية عند توكيل معالج**
- أُعيدت تسمية الإعداد إلى `autoCheckinTherapyOnAssign` وصار **مفعّلًا افتراضيًا**: عند توكيل معالج لجلسة علاجية اليوم يُسجَّل المراجع حاضرًا تلقائيًا (والمسؤولية على المعالج).
- زيارات الطبيب لا تتأثر أبدًا، والقاعدة مطبّقة في طبقة الخدمة (service.js) وليس في الواجهة فقط.
- إيقافه يعيد التسجيل اليدوي من السكرتير. المكان: الإعدادات ← قواعد الغياب ← الإشعارات الدائمة والحضور، ويلزمه صلاحية تعديل التنبيهات.
- انتبه: الإعداد كان سابقًا مطفأً افتراضيًا. المراكز التي لم تغيّره سيتغير سلوكها بعد التحديث.

**2) ماسح الباركود (بطاقة عائمة)**
- تمرير باركود المراجع بالماسح يُظهر بطاقة صغيرة أسفل الشاشة فوق كل النوافذ، لا تأخذ التركيز: الاسم، الهاتف، الباركود، أقرب جلسة اليوم (الوقت، النوع، الجهاز، المعالج، الحالة).
- الأزرار: تسجيل حضور، بدء المؤقت، إضافة جلسة، حجز طبيب، فتح الملف. تُخفى الأزرار التي لا يملك المستخدم صلاحيتها، ويختفي زر الحضور بعد استعماله وتتحدث الحالة في مكانها.
- التعرّف على الماسح: حروف بفارق أقل من 30 ملّي ثانية تنتهي بـ Enter. الكتابة البطيئة تُهمَل، ونفس الباركود خلال 3 ثوانٍ يُهمَل. لا تظهر البطاقة إذا كنت تكتب داخل حقل في البرنامج. لا تظهر لأحد غير مسجّل الدخول.
- غير موجود: رسالة صغيرة "لم يتم العثور على مراجع بهذا الباركود".
- الإغلاق: Esc، زر الإغلاق، أو تلقائيًا بعد ثوانٍ.
- الإعدادات ← قواعد الغياب ← ماسح الباركود: تفعيل/إيقاف، وخيار العمل والبرنامج في الخلفية.

**3) أجهزة البصمة ZKTeco**
- نموذج الإضافة اليدوية: العنوان الافتراضي 192.168.1.201 والمنفذ 4370، وأزرار تعبئة سريعة للأجهزة المعروفة (Naji، Babil، Hila-MPLS)، وزر اختبار الاتصال يعرض الاسم/الرقم التسلسلي.
- عند عدم العثور على جهاز في البحث التلقائي تظهر مساعدة داخل الصفحة: قائمة الجهاز (Menu ← System Settings ← Network Settings ← TCP/IP)، واجهة الجهاز https://<IP> (admin/admin)، قائمة DHCP في الراوتر، والمنفذ 4370، مع زر الإضافة اليدوية.

**ملاحظات صريحة (لم تُختبر على Windows الحقيقي)**
- العمل "والبرنامج في الخلفية" يحتاج وحدة اختيارية اسمها `rustcatch` تلتقط ضغطات المفاتيح على مستوى النظام. هي **غير مضافة كاعتماد أساسي**؛ يحاول بناء الإصدار تثبيتها (النسخة 0.3.3) دون أن يفشل الإصدار إن لم تُثبَّت. لم أستطع تجربتها هنا، فاعتبرها تجريبية. وبما أنها قادرة تقنيًا على التقاط كل ما يُكتب في أي برنامج فهي مطفأة افتراضيًا، ولا تُفعّل إلا بقرار المدير.
- من دونها يعمل الماسح عندما يكون CareDesk هو النافذة النشطة وليس فيها حقل مفتوح.
- نافذة غير نشطة لا تستطيع استقبال "نقرة خارجها" فلا يوجد إغلاق بالنقر خارج البطاقة، والبدائل: Esc وزر الإغلاق والإغلاق التلقائي.
- الماسح يكتب الحروف أيضًا في البرنامج النشط إن لم يكن CareDesk، وهذا سلوك لوحة المفاتيح العادي ولا نستطيع منعه.
- لم تُجرَّب أيضًا فعليًا: ماسح حقيقي، جهاز ZK حقيقي. الاختبارات الآلية غطّت المنطق والبطاقة والإعدادات.

**اختبارات:** اختبار وحدة لكاشف الباركود والبحث وقيد الكتابة داخل الحقول، واختبار واجهة v16 للبطاقة والإعدادات. وصُحّح اختبار v14 ليعتمد على اسم المراجع لا على ترتيب البطاقات.

## v1.4.5
إصدار رسمي: تنظيف شامل قبل المرحلة القادمة. لا ميزات جديدة، والمطلوب أن يصبح النظام أخفّ وأوضح.

**إزالة قارئ الباركود (مؤقتًا)**
- أُزيل مستمع لوحة المفاتيح الذي كان يلتقط الباركود داخل البرنامج، ولوحة "الباركود" من الأدوات، ودالة البحث بالباركود من الخدمة.
- حقل الباركود في قاعدة البيانات باقٍ كما هو، وتوليد الباركود وطباعته على الوصل وفي ملف المراجع ما زال يعمل. لذلك لا تضيع أي بيانات، وسيعود القارئ لاحقًا بتصميم جديد يعمل بالخلفية.

**إزالة Plane بالكامل**
- حُذف كل ما يخص Plane: وحدة المزامنة، المستقبل (webhook) في الجهاز وفي الـ Hub، بطاقة الإعدادات والبحث عنها، أزرار "إرسال قائمة اليوم/الأسبوع" في صفحة الكادر، وملفات الاختبار والتوثيق.
- زر "ترتيب يدوي على الكالندر" (المخطِّط) باقٍ ولا يتأثر.
- ملاحظة: نسخة الـ Hub المنشورة على Cloudflare لم تُحدَّث بعد، وهي لا تؤثر على العمل لأن المسار القديم لن يستدعيه أحد.

**تنظيف**
- إزالة مفاتيح الترجمة والأوصاف الخاصة بالباركود وPlane، وتحديث ملفات الاختبار.

**للعلم**
- الاختبارات كلها نجحت (نواة، واجهة، Hub). الحافظة في ويندوز، واتساب وMicroSIP والبصمة لم تُختبر في بيئة التطوير.

## v1.4.4
إصدار رسمي. القسم الثالث (إعادة هيكلة الواجهة) + طلباتك الجديدة (واجهة اليوم، الإشعارات الدائمة، الحضور بالتوكيل). تصميم مسطّح بلا إيموجي.

**واجهة "اليوم": أنواع الجلسات ثم الأجهزة ثم الساعات**
- صفحة اليوم لم تعد قائمة أسماء طويلة. كل نوع جلسة له بطاقة، وفي داخلها بطاقة لكل جهاز، وداخل كل جهاز أسطر الساعات ويظهر المراجعون في ساعتهم كشارات صغيرة.
- كل شارة: نقرة تفتح معلومات الجلسة، وزر صح صغير لتسجيل الحضور، ونقرة يمين بنفس قائمة الجلسة المعتادة (توكيل معالج، نقل، ملاحظة...). لون الشارة يبيّن الحالة (حضر، وصل، لم يحضر).
- زر في أعلى الصفحة يبدّل بين هذا العرض وعرض القائمة القديم (الفلاتر والبحث والترتيب كلها باقية). "إظهار الكل" يعرض القائمة لأنه عبر عدة أيام.

**الإشعارات الدائمة: إصلاح وتحكّم من الإعدادات**
- الإعدادات ← قواعد الغياب والانقطاع ← بطاقة "الإشعارات الدائمة والحضور": مفاتيح لكل نوع (حجز جلسة من الكول سنتر، حجز طبيب، تأخر المراجع). المعطَّل يظهر ثلاث ثوانٍ فقط ويبقى في قائمة الإشعارات العلوية. الافتراضي: الجلسات دائم، الطبيب غير دائم، التأخر دائم.
- صلاحية جديدة "تعديل إعدادات الإشعارات والحضور" تحدد من يستطيع تغيير هذه المفاتيح (المدير يمتلكها، ولا تكفي صلاحية الإعدادات العامة لتغييرها).
- الإشعار الدائم لم يعد يغطي الشاشة: أقصى ارتفاع نصف الشاشة مع تمرير داخلي، وعرض أصغر، ويبقى في الزاوية السفلية بجانب الشريط.
- إشعارات الجلسات والتأخر تظهر في صفحات الجلسات فقط (الكالندر، النوع، الجهاز، اليوم)، وإشعارات الطبيب في صفحة الطبيب فقط. العدّاد في الجرس يبقى يشمل الكل.
- أثناء فتح أي نافذة تختفي البطاقات الدائمة مؤقتًا حتى لا تغطي أزرارها، وترجع عند إغلاقها.

**تسجيل الحضور بالتوكيل (يُفعَّل من الإعدادات، مطفأ افتراضيًا)**
- عند التفعيل: نقرة يمين على جلسة اليوم ← توكيل معالج، فيُسجَّل المراجع حاضرًا تلقائيًا، وتصبح مسؤولية استقباله على المعالج (وسيُربط بتطبيق المعالج في الخطوات القادمة).
- عند الإيقاف يبقى تسجيل الحضور يدويًا من السكرتير كما كان. ينطبق فقط على جلسات اليوم غير المسجَّلة، وعلى خيار التوكيل بالقائمة، ولا يتأثر به التعديل الجماعي ولا بقية المحررات.

**مركز الإشعارات العلوي**
- التبويبات: المؤقتات، تنبيهات الحضور (المتأخرون مع اتصال وواتساب ولم يحضر وإعادة جدولة)، تنبيهات التعارض، الإدارية، المشاكل.
- تنبيهات التعارض تعرض تعارضات الأيام السبعة القادمة بأسماء المراجعين والجهاز والوقت والموضع المقترح. "ترتيب يدوي" يفتح صفحة النوع لذلك اليوم. "حل تلقائي" و"حل الكل تلقائيًا" يطلبان تأكيدًا بنافذة حمراء: الدفع التلقائي قد يسبب خللًا بالترتيب الأساسي، يُفضّل الترتيب اليدوي. ويُعاد التحقق من كل تعارض قبل نقله.

**الشريط الجانبي وبقية الواجهة**
- الترتيب الجديد: الكالندر، زيارات الطبيب، الكادر، سجل المراجعين، واتساب، اليوم، الرواتب، السجل، الأدوات، الإعدادات. واتساب صار له صفحة مستقلة بدل أن يكون داخل الأدوات.
- سجل المراجعين: فلاتر المجموعة والوسم و"جلسات بلا جهاز أو معالج" مع عدد النتائج وزر مسح الفلاتر.
- تعديل المراجع: نافذة بتبويبين "بيانات المراجع" و"الجلسات" (لا تضيع التعديلات عند التبديل بينهما). المراجع الجديد يبقى بالواجهة الواحدة.
- تسمية السحوبات: عند وجود باقتين أو أكثر من نفس النوع لنفس المراجع بنفس اليوم تظهر "سحب 1" و"سحب 2" في الكالندر ويوم الجهاز وملف المراجع والوصل. باقة واحدة لا تُسمّى.

**للعلم (لم يُجرَّب في بيئة الاختبار)**
- الحافظة في ويندوز، واتساب وMicroSIP، والبصمة. تطبيق أندرويد لم يُبنَ بعد.
- باركود التشغيل بالخلفية (تمرير باركود المراجع فيظهر الحضور والملف والتوكيل) مسجَّل كخطة لاحقة؛ قارئ الباركود الحالي سيُزال في التنظيف ثم يُعاد بالتصميم الجديد.

## v1.4.3
تعديل سريع على زيارات الطبيب.

- زر "إضافة جلسة" بجانب المراجع في زيارات الطبيب صار يفتح الواجهة الكاملة للجلسات (المجموعة فردي/زوجي، عدد الجلسات، الجهاز، المعالج، الوقت) مع الاسم والهاتف معبّأين، فتُحجز كل جلساته دفعة واحدة وتُسلَّم لمعالج وجهاز محددين، بدل جلسة واحدة فقط.
- إن كان المراجع موجودًا مسبقًا في البرنامج يُفتح ملفه بالواجهة نفسها لإضافة جلسات جديدة أو تعديل جهاز ومعالج جلساته الحالية، بدل الاكتفاء بفتح الملف.

## v1.4.2
إصدار رسمي. القسم الثاني (الأتمتة الذكية) + طلباتك الجديدة التي أُضيفت كأولوية. تصميم مسطّح بلا إيموجي.

**واجهة واحدة لإضافة المراجع**
- دُمجت الواجهة المبسطة والكاملة في واجهة واحدة. تطلب الاسم ورقم الهاتف والمجموعة والوقت المفضل، وتحتها مباشرة خيارات الجلسات المعتادة.
- مجرد اختيار مجموعة "فردي" أو "زوجي" يوزّع كل الجلسات تلقائيًا حسب العدد على أيام المجموعة ويعرض الجدول تحتها فورًا. تغيير العدد أو تاريخ البداية أو الجهاز يعيد التوزيع.
- العمر والجنس والهاتف الثاني والعنوان والملاحظات ومدة الجلسة الخاصة صارت خلف كلمة صغيرة "تفاصيل"، تظهر عند الضغط عليها فقط.
- عند الضغط على ساعة محددة في جهاز ويوم محددين يُفتح نفس النموذج وقد التُقط نوع الجلسة والتاريخ والوقت والجهاز كخيارات مسبقة (قابلة للتعديل)، ويبقى عليك الاسم والهاتف والمعالج. الاسم المكرر يُكتشف هنا أيضًا ويُطلب اسم ثلاثي أو رباعي ليُعتبر شخصًا جديدًا.
- كل أزرار "مراجع جديد" في البرنامج (الكليك اليمين، بطاقة الكول سنتر، نافذة المتصل) تفتح هذه الواجهة نفسها.

**تعديل جلسات المراجع الحالية (بدون إعادة توزيع)**
- في ملف المراجع ← الجلسات قسم "الجلسات الحالية": لكل جلسة جهاز ومعالج قابلان للتعديل مباشرة، مع شريط جماعي: اختر جهازًا و/أو معالجًا ثم "تطبيق على المحدد" أو "تطبيق على الكل". مناسب لأكثر من 200 مراجع بلا جهاز ولا معالج. يمكن إظهار الجلسات الماضية أيضًا، ويُنبّه إن نتج تعارض.

**اكتشاف الأسماء المكررة**
- النظام يفحص أسماء المراجعين ويعرض المتشابهة جدًا تحت جرس الإشعارات ← تبويب "مشاكل" كمشكلة قابلة للحل تلقائيًا. لكل مجموعة زران: "تركها" (لا تظهر ثانية) و"دمج تلقائيًا" (تُنقل كل الجلسات والوسوم والروابط إلى السجل الأكثر جلسات، وتُكمَّل الحقول الفارغة، ويُحذف المكرر بعد تأكيد). يظهر عدّادها على الجرس.

**تنبيه عاجل لتأخر المراجع**
- إذا لم يصل مراجع محجوز بعد موعده بمدة محددة (الافتراضي 30 دقيقة، تُضبط من الإعدادات ← الوسوم ← الغياب) تظهر بطاقة حمراء عاجلة للسكرتير في أعلى كل الإشعارات، لا تُغلق وحدها، بأزرار: اتصال، واتساب (برسالة جاهزة)، لم يحضر، إعادة جدولة (أقرب وقت متاح). تختفي تلقائيًا عند الحضور أو النقل أو التسجيل. إذا كان نافذة مفتوحة تنتقل الإشعارات إلى أعلى الشاشة كي لا تغطي أزرار الحفظ.

**ترسيت (الإعدادات ← الوسوم ← منطقة الخطر)**
- ترسيت الأوسمة: تُزال كل الوسوم عن الجميع ويبدأ حسابها من اليوم فقط، فلا يعود الغياب القديم.
- ترسيت الإشعارات: تُغلق كل تنبيهات الكول سنتر المعلّقة وتُعاد حالات التذكير إلى "لم يُرسل".
- ترسيت النظام: يعيد إعدادات الأتمتة إلى الافتراضي (قواعد الوسوم، العتبات، مدة التنبيه، نصوص الرسائل). لا يمس المراجعين ولا الجلسات ولا ملف العيادة ولا ساعات العمل.
- كل زر يطلب تأكيدًا كاملًا بوضوح ما سيحدث.

**الجدولة التلقائية حسب المجموعة**
- مجموعتان مدمجتان: "فردي" = الأحد والثلاثاء والخميس، "زوجي" = الاثنين والأربعاء والسبت. أيامهما ثابتة وحقول النمط مخفية لهما ولا تُحذفان. تُضافان تلقائيًا للتثبيتات الجديدة والحالية.

**مدة جلسة خاصة بكل مراجع**
- حقل "مدة جلسة المراجع" (ضمن تفاصيل) تتجاوز مدة النوع. تظهر المدة الفعلية ومصدرها (الحزمة / المراجع / النوع) في كل حزمة، وتُستخدم في التوزيع والحجز والنقل. تغيير جهاز الجلسة أو نقلها يحافظ على طولها.

**قواعد الوسوم التلقائية**
- الإعدادات ← الوسوم ← "قواعد الوسوم التلقائية": لكل قاعدة وسم وشروط (أي/كل): عدد الجلسات الفائتة، أيام متتالية بلا حضور، تذكيرات أُرسلت بلا رد، جلسات فائتة بلا تذكير. قواعد افتراضية لـ"متلكئ" و"غائب" (وسم جديد) و"منقطع". زر "تطبيق القواعد الآن". تعمل عند فتح البرنامج وكل ساعة. لا تلمس الوسوم اليدوية فقط، ولا يُعطى الملتزم وسمًا سلبيًا تلقائيًا.
- ملاحظة صريحة: لا يوجد في البرنامج سجل لمحاولات الاتصال "بلا رد"، فشرط "بلا رد" يُحسب من حالة تذكير واتساب (أُرسل ولم يُسجَّل رد).

**المؤقت**
- قفل اليوم فقط (من 1.4.1) يمنع أيضًا تشغيل مؤقتين لنفس المراجع على جهازين.

**إصلاحات**
- تحميل ملف التنبيهات مرتين في الواجهة (من 1.4.1) أُزيل.
- تعديل نافذة الإشعارات: عند وجود نافذة مفتوحة تنتقل البطاقات إلى الأعلى.

## v1.4.1
إصدار رسمي. القسم الأول: العمليات اليومية. تصميم مسطّح بلا إيموجي.

**المؤقت**
- المؤقت يعمل لجلسات اليوم فقط. عند محاولة تشغيله لجلسة مستقبلية أو ماضية تظهر رسالة: "لا يمكن تشغيل المؤقت لجلسة مستقبلية. يمكنك إضافة جلسة لهذا اليوم أو سحب الجلسة إلى اليوم." ومعها زران: "أضف جلسة لليوم" و"اسحب الجلسة إلى اليوم". زر التشغيل معطّل لغير اليوم.
- لا يمكن تشغيل مؤقت لمراجع جلسته قيد التنفيذ على جهاز آخر (يمنع تشغيل جلستين له في نفس الوقت).
- الحماية في الخلفية أيضًا، فتشمل التشغيل من الهاتف وتطبيق المعالج.

**اقتراح وقت (بطاقة الكول سنتر)**
- زر "اقتراح وقت" على بطاقة طلب الجلسة. يقرأ الوقت المطلوب من الملاحظات (مثل: الساعة 5 مساءً، 17:30، ٤ ونصف) ويعرض أقرب وقت متاح في نفس اليوم على أي جهاز يخدم نوع الجلسة.
- زر "تطبيق الاقتراح" يفتح نافذة إضافة الجلسة بالوقت والجهاز والمراجع معبّأة.
- إذا لم توجد ساعات: "لا توجد ساعات متاحة — جرب اليوم التالي" مع سهم لليوم التالي (وكذلك للأيام المغلقة).

**حماية الأسماء المتشابهة**
- عند إنشاء مراجع جديد (النموذج الكامل والسريع) يُفحص الاسم تلقائيًا. إذا وُجد اسم مشابه تظهر بطاقة: "هذا الاسم موجود مسبقًا: [الاسم] — [الهاتف] — [عدد الجلسات] — هل تقصد نفس الشخص؟" وزر الحفظ معطّل.
- "هو نفس الشخص" يفتح ملف المراجع الموجود. "شخص جديد فعلاً" يتطلب كتابة اسم رباعي كامل قبل تفعيل الحفظ. الاسم المطابق تمامًا يبقى محجوبًا.

**التقاط الوقت والجهاز والنوع من النقر**
- النقر الأيسر على ساعة فارغة في يوم الجهاز يفتح نافذة إضافة جلسة بالوقت والجهاز والنوع ملتقطة (قابلة للتعديل)، مع حقل وقت دقيق (مثل 10:20) واختيار معالج اختياري وزر "مراجع جديد" بنفس القيم.
- ساعة الحجز بالنقر تُحفظ كاقتراح للمراجع، وتظهر في ملفه زر "استخدم الاقتراح" لتعيينها كساعة مفضّلة.
- في نافذة المراجع الجديد السريع أصبح الوقت الدقيق والمعالج يُحفظان.

**تذكيرات اليوم**
- كليك يمين على اسم نوع الجلسة داخل أي يوم في الكالندر الرئيسي ← "إرسال تذكيرات". تفتح نافذة "تذكيرات — [اليوم] — [نوع الجلسة]" فيها المراجعون (الاسم، الهاتف، الوقت، النوع).
- زر "التالي" يفتح واتساب بالرسالة الجاهزة للمراجع التالي ويعلّمه "تم الإرسال"، ولكل مراجع زر إرسال منفرد. الحالة تُحفظ في الجلسة.
- قالب الرسالة قابل للتعديل من الإعدادات ← قوالب الرسائل ("تذكير جلسة اليوم") بالمتغيرات {name} {title} {sessionType} {date} {time} {clinic} {therapist}.
- إن وُجدت جلسات بوقت غير معتاد (خارج ساعات العمل أو بلا وقت) يظهر تنبيه: "تنبيه: بعض الجلسات تبدو في وقت غير معتاد — تأكد من صحة الأوقات قبل الإرسال."

**صلاحيات الوسوم**
- لكل وسم طريقة إضافة: "يدوي فقط" أو "تلقائي فقط" أو "كلاهما" (الإعدادات ← الوسوم). الوسوم التلقائية فقط لا تُضاف ولا تُزال يدويًا (يُخفى مفتاحها في ملف المراجع وقائمة الكليك اليمين، ويُرفض أي تغيير في الخلفية). القواعد التلقائية لا تلمس الوسوم اليدوية فقط.
- صلاحية موظفين جديدة: "إضافة/إزالة الوسوم يدويًا" (تُمنح تلقائيًا للموظفين الحاليين الذين يملكون تعديل المراجعين).

**إصلاحات**
- كان ملف التنبيهات يُحمَّل مرتين في الواجهة، فأُزيل التحميل المكرر.
- لا شيء من أجهزة ويندوز (الحافظة، واتساب، MicroSIP، البصمة) يمكن اختباره من بيئة التطوير؛ الاختبارات الآلية غطّت المنطق والواجهة.

## v1.4.0
إصدار رسمي. يشمل كل ما في النسخة التجريبية 1.4.0-nightly.1 (الإعدادات الجديدة، القوائم اليمنى، العطل والوقت المحجوب، إصلاح النسخ واللصق) مع التالي:

**إصلاحات الواجهة**
- زر "ربط Plane (مهام المعالجين)" في نافذة الجلسات أصبح "ترتيب يدوي على الكالندر" (كان اسمه يتعارض مع نص Plane).
- أزرار أسفل النوافذ (مراجع جديد وغيرها) تلتف على أكثر من سطر ولا يُقطع الزر الثالث بعد الآن.

**توزيع الجلسات والتوفر**
- داخل كل حزمة جلسات: تقويم شهري صغير بنقطة لكل يوم (أخضر متاح، أصفر محدود، أحمر شبه ممتلئ)، وعند اختيار يوم تظهر أوقاته المتاحة كأزرار قابلة للضغط، دون إغلاق النافذة. الأوقات المشغولة تظهر بحدود متقطعة ويمكن اختيارها.
- نفس اللوحة في نافذة "ترتيب يدوي على الكالندر" مع نقاط التوفر على كل يوم.
- حقل "المدة (دقيقة)" لكل حزمة، الافتراضي مدة نوع الجلسة، والتوزيع التلقائي يحترمه.
- تنبيه غير مانع عند التداخل: "هذه الجلسة (80 د) تتداخل مع حجوزات موجودة. سينتظر المريض."
- علامة ساعة صغيرة على الجلسات الأطول من المعتاد في الكالندر وقائمة اليوم.

**مطابقة مراجعي الكول سنتر**
- رقم الهاتف أولاً: إذا تطابق مراجع واحد يُربط تلقائياً، وإذا تطابق أكثر من واحد تظهر قائمة بالأسماء (الأقرب اسماً أولاً).
- إن لم يوجد رقم مطابق: بحث تقريبي بالاسم (يتعامل مع الاسم الثنائي مقابل الثلاثي، والهمزات والتاء المربوطة و"عبد الله/عبدالله" والخطأ الإملائي البسيط).
- إن لم يوجد شيء: زر "إنشاء مراجع جديد بهذه البيانات".
- حقل "ملاحظات" جديد في نموذج حجز الكول سنتر (يحتاج نشر صفحة الكول سنتر لتظهر).

**طابور الإشعارات**
- بطاقات دائمة للكول سنتر في الأعلى: لا تُغلق تلقائياً ولا بد من تأكيدها، الأحدث في الأسفل تدفع الأقدم للأعلى، وتبقى بعد إعادة تشغيل التطبيق.
- الإشعارات العابرة (مثل "تم الحفظ") تحتها، تختفي بعد 3 ثوانٍ ولا تتراكب.
- البطاقة تعرض الاسم والهاتف والملاحظات، مع أيقونة نسخ لكل منهما وأيقونة بحث لتصحيح خطأ الاسم، وزر لطيّ البطاقة.
- بعد تعيين الجلسة تتحول البطاقة إلى أربعة إجراءات: اتصال (MicroSIP)، محادثة واتساب، إرسال قالب الموعد، تم (إغلاق).

## v1.4.0-nightly.1
نسخة تجريبية (nightly) غير معلنة: لا تظهر في التحديث التلقائي، ولا تُثبَّت إلا يدوياً للاختبار.
- الإعدادات بتصميم جديد: شريط جانبي ثابت بخمس مجموعات (الملف والمركز، الموارد، الموظفون، الأدوات، النظام)، أيقونة بحث توسّع وتعرض النتائج مباشرة، وتلميح عند التمرير على كل صفحة.
- نقل كل خيار إلى مكانه الصحيح: ربط الكول سنتر في المزامنة السحابية، وواجهات الربط (الكول سنتر، Plane، الهاتف، MicroSip، eClinic) في صفحة التكاملات، والبصمة تحت الموظفين، والاستيراد والتصدير تحت الترخيص والنسخ الاحتياطي.
- الحفظ: المفاتيح والقوائم تحفظ نفسها مع إشعار، والنماذج المكتوبة لها زر حفظ. الإجراءات الخطرة في مربع أحمر ولا تعمل إلا بعد نافذة تأكيد كاملة الشاشة وتحديد "أفهم".
- القوائم اليمنى: على الجلسة (تعيين لمعالج، وسم طبي، نسخ، قص، ملاحظة، طباعة وصل، أرشفة) وعلى المريض، وعلى المعالج (لصق جلسة، تعيين مريض، عرض الجدول)، وعلى الخانة الفارغة في التقويم (إضافة جلسة هنا، حجب وقت، إضافة عطلة).
- العطل والوقت المحجوب (جديد): العطلة تغلق يوماً كاملاً، والحجب يزيل مدى زمنياً من الحجز؛ الجدولة وفحص التعارض يحترمانهما.
- إصلاح النسخ واللصق: اللصق يقرأ حافظة ويندوز مباشرة مع بديل احتياطي، والقائمة لا تفقد التحديد.
- صفحة "حول": جدول التراخيص المفتوحة المصدر (Electron، Chromium، Node.js، SQLite، الخطوط، Lucide وغيرها).
- تنظيف: حذف مفاتيح ترجمة وأوامر داخلية غير مستعملة وحزمة تطوير غير مستعملة.
- لا تغيير على الهب في هذا الإصدار.

## v1.3.3
- المعالج لا يرى إلا جلساته: الفلترة صارت صارمة على ملف المعالج في التطبيق المكتبي. الجلسة غير المسندة لأحد لا تظهر عند أي معالج، والجلسة المسندة لمعالج آخر ترفض مع رسالة "ليست لك". عند إسناد جلسة لمعالج من أي مكان في CareDesk تظهر في تطبيقه مباشرة بلا خطوات إضافية (التطبيق يحدّث نفسه: غرفة الانتظار كل 15 ثانية، جلسات اليوم كل 20 ثانية، الأسبوع كل 3 دقائق).
- نسخ الجلسة ولصقها في ملف المعالج: القائمة اليمنى على الجلسة في الأرضية صارت "نسخ الجلسة" و"قص الجلسة". في صفحة الموظفين، افتح ملف المعالج واضغط "لصق الجلسة" (أو من القائمة اليمنى على اسم المعالج) فتُربط الجلسة به فوراً وتظهر في تطبيقه.
- النسخ واللصق والقص: معالجة أقوى لاختصارات Ctrl+C/X/V والقائمة اليمنى داخل الحقول، بما فيها حقول البريد والأرقام التي لا تدعم تحديد النص، مع الرجوع إلى حافظة النظام إذا لم يستجب المتصفح. رُفع حد النص المنسوخ إلى 200 ألف حرف.
- نافذة المريض: خلفية مسطّحة بسيطة بدل الزجاجية الزرقاء (بلا تمويه ولا ظلال بارزة)، وأزرار وحقول وبطاقات مسطّحة. شريط أدوات الجلسات يلتف على أكثر من سطر فلا يخرج زر "..." ولا القوائم خارج النافذة.
- مصمم الوصل: شريط الأدوات أُعيد ترتيبه في مجموعات واضحة (الوضع، تراجع وإعادة، التكبير، الورقة، الالتصاق، المحاذاة، الترتيب والتكرار) بأيقونات SVG بدل النصوص، والاسم يظهر عند تمرير الفأرة.
- تطبيق المعالجين (الجوال): المؤقت يبدأ تلقائياً عند الضغط على زر بدء الجلسة، وأزرار -5 دقائق و"تعديل المدة" لتغيير الوقت يدوياً. عند انتهاء الوقت يرنّ منبه متكرر لا يتوقف إلا بزر "إيقاف المنبه" أو "إنهاء الجلسة". ملاحظة: المنبه يعمل ما دامت الصفحة مفتوحة ولا يعمل والتطبيق مغلق (إشعارات الخلفية Web Push غير مبرمجة بعد).
- يجب تثبيت هذا الإصدار على جهاز كل مركز كي تعمل الفلترة الصارمة ولصق الجلسة؛ لا تغيير على الهب في هذا الإصدار.

## v1.3.2
- صفحة إدارة حسابات المعالجين (موقع المعالجين، المسار /th-admin): تُفتح بمفتاح الإدارة (ADMIN_KEY) الذي تكتبه أنت عند الدخول ولا يُحفظ في الموقع. تنشئ حساب معالج (بريد وكلمة مرور مع زر توليد)، وتربطه بمركز بابل أو النجف أو الاثنين، وتختار له ملف المعالج من قائمة ملفات الموظفين في جهاز ذلك المركز، وتعدّل الحساب أو تعطّله أو تحذفه (الحذف يطلب تأكيداً باسم الحساب).
- التطبيق المكتبي: أمر جديد thStaff يُرجع ملفات المعالجين (الرقم والاسم وهل هو فعّال) ليستعمله موقع الإدارة عند الربط. يجب تثبيت هذا الإصدار على جهاز كل مركز كي تظهر القائمة؛ وإلا تستطيع إدخال رقم الملف يدوياً في الصفحة.
- الهب: مسار جديد GET /v1/therapists/staff?center= (للمالك فقط بمفتاح الإدارة) يسأل جهاز المركز عن ملفات المعالجين.
- إصلاح تسجيل دخول موقع المعالجين ("تعذر الاتصال بالخدمة"): قيم HUB_URL والمفتاح المنسوخة إلى لوحة Cloudflare قد تحمل مسافة أو سطراً جديداً أو علامات اقتباس فيرفض الطلب قبل وصوله؛ صار الموقع ينظّفها، ويقبل مفتاحاً خاصاً به TH_KEY (يُفضَّل على HUB_KEY)، وتظهر عند الفشل جملة قصيرة بالسبب بلا أي سر.
- ملاحظات الإصدار على GitHub صارت تُؤخذ من هذا الملف (القسم الذي يحمل رقم الإصدار) بدل جملة فارغة.

## v1.3.1
- تطبيق المعالجين (PWA يعمل على الجوال والتابلت، مجلد webapp): دخول بالبريد وكلمة المرور، اختيار المركز، ثلاثة تبويبات (الجلسات الأسبوعية، الجلسة التالية وغرفة الانتظار، المنتهية)، وشاشة جلسة كاملة بمؤقت كبير (تنازلي أو تصاعدي) وبدء وإنهاء وإضافة دقائق وإعادة وتبديل التنبيه. المؤقت هو نفس مؤقت العيادة فيتطابق مع شاشة السكرتير. جلسة الدخول سنة كاملة وتتجدد مع الاستخدام، ويمكن للمسؤول إيقاف أي حساب فيتوقف فوراً.
- المعالج لا يرى ولا يغيّر إلا جلساته: الهب يحدد ملف المعالج من الحساب وليس من الطلب، وتُرفض أي أوامر غير المسموحة.
- الهب: حسابات المعالجين (ربط كل حساب بملف معالج في كل مركز) ومفتاح مستقل لموقع المعالجين لا يفتح غير مساراته.

## v1.3.0
- الرواتب (صفحة جديدة): دورة من 25 إلى 24، راتب أساسي لكل موظف، احتساب نسبي لمن يبدأ أو ينتهي وسط الدورة، وقت إضافي ومكافآت وخصومات وسلف، إجازات بأجر وبلا أجر، وخصم التأخير والغياب من الحضور. كل مبلغ يظهر سطراً بسطر: الأساسي + الإضافات − الخصومات = الصافي. إغلاق الدورة يجمّد أرقامها، وقسيمة راتب للطباعة. صلاحيتان جديدتان: عرض الرواتب وإدارة الرواتب.
- من لا يوجد له أي حضور مسجّل في الدورة يظهر له تنبيه ولا تُخصم منه أيام الغياب، لأن ذلك نقص بيانات وليس غياباً.
- أجهزة البصمة ZKTeco: بحث تلقائي في الشبكة (UDP 4370)، إضافة بنقرة، حاسوب واحد في كل مركز يقرأ الجهاز ويلتقط البصمات لحظة حدوثها ويسجّل الدخول والخروج، ربط الموظف برقمه على الجهاز بوضع التسجيل (يُربط أول رقم يُبصم) أو يدوياً أو من مستخدمي الجهاز، وأرقام لم تُربط بعد مع إمكانية ربطها وإعادة تطبيق بصماتها السابقة. ملاحظة: التواصل مع الجهاز مبرمج حسب البروتوكول المعروف واختُبر على جهاز محاكى، ويحتاج تجربة على جهاز حقيقي.
- إزالة الرموز التعبيرية من الواجهة واستبدالها بنص أو أيقونات.

## v1.2.9
- إصلاح اللصق/النسخ/القص بالقائمة اليمنى داخل النوافذ (نافذة إضافة حجز الطبيب وغيرها): النافذة المنبثقة تجعل كل ما خارجها غير قابل للنقر، فكانت القائمة تظهر ولا تستجيب للفأرة. القوائم والنوافذ الطافية صارت تُنشأ داخل النافذة المفتوحة. نفس العلة كانت تمنع الضغط على بطاقة المكالمة الواردة أثناء فتح نافذة.
- E803 لم يعد يُسجَّل عند رفض قراءة بيانات (شاشة تحمّل ما لا يملك المستخدم صلاحية عرضه)، فقط عند محاولة تنفيذ إجراء بلا صلاحية. `linkStatus`/`replStatus` تُرجعان `not_logged_in` قبل تسجيل الدخول.

## Android (التالي: android-v1.1.0)
- التحديث الذاتي من GitHub Releases: فحص صامت عند التشغيل، نافذة «حدّث الآن / لاحقًا»، وقسم «التحديثات» في الإعدادات (تنزيل مع نسبة، ثم مثبّت النظام). النسخ التجريبية ترى التجريبية فقط، والمستقرة ترى المستقرة.
- ملاحظة: النسخ المثبّتة قبل هذه لا تحتوي المحدّث، فتُثبَّت هذه النسخة يدويًا مرة واحدة.

## v1.2.8
- إصلاح النشر: إصدارات GitHub غير قابلة للتعديل (immutable) فلا يُعاد استخدام وسم أُصدر سابقًا؛ الـ workflow لم يعد يحذف إصدارًا منشورًا، ويُنظّف المسودات العالقة فقط، ويعطي رسالة واضحة إن كان الوسم محروقًا.
- يتضمن كل ما في v1.2.7 (ترقيم الكول سنتر دون اتصال، "حسب الدور" لكل الأطباء، إصلاح القص/النسخ/اللصق).

## v1.2.6
- مزامنة كاملة بين حاسبات المركز (كل الجداول بما فيها السكرتارية والإعدادات): معرّفات بنطاق لكل جهاز، الأحدث يفوز، الحذف يبقى، انضمام آمن مع نسخة احتياطية. `src/core/repl.js` + `hub/src/repl.js` + بطاقة «مزامنة كل الحاسبات» في الإعدادات. انظر docs/REPLICATION-ar.md.
- الهَب: إصلاح رفض حجوزات الكول سنتر (المصدر من المفتاح لا من الجسم؛ CALLCENTER_IDS اختياري)، الحجز المباشر عند اتصال الحاسبة، طابور 300 / 7 أيام، إعادة محاولة محدودة، حصر صلاحيات مفتاح الكول سنتر، ضغط سجل المزامنة.
- Store.gs: إزالة فهرس Script Properties (يتجاوز الحد ويُفقد حجوزات).

# CareDesk — progress (v1.0.0) — resume from here
Stack: Electron 45.3.4 (Node 24, built-in `node:sqlite`) · vanilla JS renderer (classic scripts, one IIFE per file, shared `CD` namespace) · Google Apps Script dashboard (RSA-signed licences).
Sandbox has no npm network: Electron can't run here. Logic: `npm test` (31 green). UI: `npm run test:ui` (headless Chrome + real Service over a bridge, tests/ui/harness.js) — 0 JS errors.
NOTE: DeepSeek fragments (TS/React/better-sqlite3) were NOT adopted (conflict with the tested architecture); ideas reused: top-layer tooltips, barcode wedge, eClinic probe, printers.

## DONE
- src/core (all logic + tests), gas/ (Code.gs + Index.html admin UI + mock tests), scripts/gen-keys.js
- src/main: main.js (sandbox, CSP, gate on licence, cloud+sys IPC, print, backup, heartbeat), preload.js, cloud.js; config/app.json (gasUrl empty)
- src/renderer: auth (welcome/plans/login/register/verify/forgot/lock/picker), app shell, today (filters, lazy scroll, attendance confirm, gap notice), calendar (+detailed stats), patients (accordion lists, profile, editor, auto-distribute preview), tools (WhatsApp, PBX guide, rating links, barcode, absentees), alerts, settings (nested accordion: general/clinic/hours/catalog/groups/tags/absence/messages/print+receipt designer/staff/integration/licence+backup/audit/about), accordion component, receipt render, themes (dark/light/sand/ocean/system), custom cursor, top-layer dialogs/tooltips
- build/icon.png, .github/workflows/release.yml, README.md
## TODO
1. Run on a real PC: `npm install`, gen-keys, deploy GAS, set gasUrl, `npm start`; fix Electron-only issues (print, fonts path, sandbox preload)
2. QR codes on receipt (social block prints text only; add `qrcode-generator` MIT)
3. e-clinic: column-mapping UI (auto-map exists), need owner's DB sample
4. OAuth (Google/Microsoft) — needs client IDs; Android link disabled
5. Legal terms/privacy text; in-app update download (currently opens release URL)
6. Security review pass with npm audit once installed; EN translations proof-read
- Admin UI = static admin/index.html on Cloudflare Pages (owner's keyboard-safe version is canonical; GAS doPost action 'adm' is the API). Do NOT reintroduce prompt(), <base>, all:unset, inputmode=numeric.

## v0.1.1 (2026-11-21) — done
- UI: real switches/checkboxes (CSS specificity bug), cursors, help = "?" click popover (CD.help), designer per-block delete (× + Delete key) + centered labels
- Sign-out now shows picker + account login (was auto re-login); quick menu on name click (extras.js); F12 dev panel (code hash in extras.js, network toggle, errors, devtools); first-run tour + replay in Settings>About
- Tiers: trial/pro/max (src/core/plans.js -> js/plans.js via `node scripts/sync-plans.js`), GAS Licenses/Codes have `tier` column (re-run setup() once), seat/secretary limits, trial watermark on receipts, plan cards UI
- Roles auto-fill permissions + per-permission notes; Rating API (Pro+) settings + sys.ratingApi (expects POST {base}/ratings/create -> {links:{token:url}}; platform spec unknown)
- Session planner (planner.js + core/pattern.js + scheduler.distributePattern): drag chips on month calendar, infers cycle, fills from first day; saved patterns dropdown (settings.sessionPatterns, max 12, dedup)
- Admin page: parallel server calls; keyboard bug was onkeydown returning false
- Tests: 40 node + UI flows/smoke 0 errors
## Still TODO
- Not run on real Electron; F12 hash is client-side only (weak by nature); admin speed limited by GAS latency (~1-3s/call)
- Main screen "sections" complaint unclear (today is default) — ask Hasn for screenshot; QR on receipt; e-clinic mapping; OAuth; legal text

## 2026-11-24
- DONE: pattern.describe (smart plain-language names), core dayLoad/dayLoads (red/yellow/green), CD.addSessionDialog (hour right-click: search→profile→add/paste, type/device pre-filled, coloured), CD.lvPaint on patient-editor package selects, red/yellow borders in schedcal + planner, CD.dialog "null" fix. 62 tests; UI smoke/flows/floor/load all 0 errors.
- NEXT: diagnostics UI (CD.diagPanel, Ctrl+Shift+D, auto-prompt, reportError), tutorial update, GAS (notices/report/ErrorReports/catalog/terms email), Android in-app link, icon, README/LICENSE, release workflow, final zip.
- DONE (11-24 pm): diag.js (CD.diagPanel Ctrl+Shift+D + quick menu, auto prompt throttled 6h, UI error → reportError), devPanel now uses CD.sys('devUnlock') (no hash in renderer), tour rewritten for new home (11 steps incl. maintenance), FIXED CD.confirm always returning false (onClose raced res(true)). tests/ui/diag.js added.
- NEXT: GAS (notices/report/ErrorReports/catalog tab/terms+thanks email/account creation fix/remove code activation), Android link, icon, README/LICENSE, release workflow, final zip.
- DONE: GAS Code.gs (report/notices actions, ErrorReports+Notices sheets, tamper mail alert, redeem removed, terms+thanks mail on verifyEmail, adm_errors/handleError/errorCatalog/notices) + Index.html (Errors tab with catalog+handling steps, Notices tab; codes tab removed). User must re-run setup() after pasting.
- 2026-11-25 RELEASE CUT: community edition, integrity=warn, MIT LICENSE+README, phonelink.js (LAN phone page, tested, NOT wired in UI yet), 63 tests + 5 UI scripts green. Hasn to publish 0.1.0-beta.1; later updates via in-app update.
- 2026-11-25 BETA 2: login msgs+server address field (Settings→Account), roles secretary/admin only (manager/god migrated), ctx submenu own popover, Ctrl+Shift+D via e.code + main forward, dev code hash updated, phone link wired in Settings, About = Elaph Adnan only, docs/index.html + README for GitHub (repo hassanalbadran/caredesk), version 0.1.0-beta.2. 63 tests + 7 UI scripts green. Left for beta 3: icon polish, Hasn tests.

- 2026-11-27 v1.0.0 (first official release): fixed/pinned session start time per patient (pref_time + retime), 2 sessions same day, whole-interface zoom + fit-to-window calendar, 'add new patient' in every context menu, cold-start fix (no sync reg/PowerShell before window; fingerprint cached; splash), GAS URL box removed (config/app.json), cloud client error classification, new icon, look packs (Zain / Playfair+Inter / custom fonts in <data>/fonts), AUTOMATIC UPDATES (main process checks every 4 h, downloads+verifies installer, installs silently when the app is closed or on 'restart now'; data is copied to %APPDATA%/CareDesk/update-backup before install and restored if the data folder is missing). Release: tag v1.0.0 (no prerelease flag, --latest).

- 2026-11-28 v1.1.0: new SVG icon (build/icon.svg -> png/ico), MicroSIP link (src/main/microsip.js, core/callerid.js, renderer/js/call.js; click-to-call + incoming-call card via loopback HTTP hook), CareDesk Doctor (doctor/*: PowerShell UI, deep-check.js, catalog.json, crash-patterns.json; installed to <install>\Doctor with a desktop shortcut via build/installer.nsh), --safe launch flag, hidden tray instance now shown on second launch, build/icon.png packed for tray icon. Doctor PS script and NSIS shortcuts are UNTESTED on Windows (no PowerShell here).

- 2026-11-29 v1.2.0: Doctor manifest-based file check (no false libEGL/libGLESv2), call-card close fix (popover display), title bar follows theme, Settings sign-in via lock screen + Google/Microsoft OAuth (src/main/oauth.js, GAS oauthLogin), Doctor queue: tables doctors/doctor_appointments (+missing/kind/time), Settings > Doctors (+blank slots), view "حجوزات الأطباء" (src/renderer/js/doctors.js), incoming-call "book doctor" form, call-centre HTTP API (src/main/callapi.js, hashed keys, scopes read/add/edit, therapy requests + time slots, docs/call-center-api.md), tools/eclinic-export + tools/eclinic_scraper.py (SQL Server Windows auth, read-only), callcenter/ (Cloudflare Pages dashboard + Functions proxy). NOT installer content: tools/, callcenter/, docs/. UNTESTED on real Windows: Doctor PS GUI, NSIS shortcuts, OAuth live, API through firewall/tunnel, SQL Server scraper against the real e-clinic DB (table names unknown -> schema-report.json).

## CareDesk Link (hub) — v1.3 work
- `hub/` Cloudflare Worker + Durable Object (outbound WebSocket from each clinic PC; store-and-forward bookings; commands; events; FCM push).
- `src/main/link.js` client + `callapi.internal()`; Settings → «الربط السحابي»; SYS `linkStatus/linkSet`; `config/app.json` `hubUrl`.
- GAS: `center` on accounts, `API.linkToken`, `adm_setCenter`, `adm_linkToken`; private helper functions renamed with `_` (closes the google.script.run exposure).
- Call-centre: hub mode (`HUB_URL`+`HUB_KEY`), `AGENTS` login without KV, `/auth/health`.
- NOT built yet: Android hub client/screens; dashboard rewrite (speed, password-only login, composer, transfer relay).

## v1.2.1 (fixes)
- Data now lives in %APPDATA%\CareDesk\data (was <install>\data, wiped by every installer run). One-time copy from the old folder on first start; in-app update backup still restores if needed. NOTE: updating a 1.2.0 PC by running the installer by hand still wipes its old <install>\data → export a backup (Settings) or copy that folder first. From 1.2.1 on updates keep everything.
- Login SERVER_ERROR fixed in GAS (licence-token/bookkeeping failures no longer block a correct login; SERVER_ERROR now carries the reason).
- Copy buttons use the main-process clipboard (CD.copy). Real version shown on login/terms (no hard-coded "beta").
- Light updates: release asset CareDesk-<ver>-patch-<shell8>.asar (app.asar only) used when config/shell.json matches; otherwise the full installer. src/main/patch.js, scripts/make-shell.js, release.yml. Swap-on-exit script is untested on real Windows.

## Call-centre works while the clinic PC is off
- Desktop sends `{t:'sync', doctors:[…]}` on connect + when doctors change (link.js `snapshot`/`sync`); hub (core.js) stores it, serves `GET api/doctors` from it, lists queued bookings as pending rows, validates bookings before queueing.
- Call-centre UI: «بانتظار المركز» status, «المركز مطفأ — الحجز متاح» chip, doctors refreshed every 2 min, clear message if a clinic never connected.

## Call-centre phone-first redesign + concurrency
- callcenter/public rewritten (index.html, style.css, app.js): mobile-first, buttons not selects, bottom sheets, DnD with placeholder (pointer events, grip only), per-agent prefs (lang/home/view/dnd), AR/EN.
- Backend: doctor_appointments.client_id (unique) + `moveDoctorAppt` + PATCH `{beforeId}`; callapi.internal serialized; hub flush sequential, dedupes by clientId, 'duplicate' on double tap.
- Tests: tests/callapi.test.js (parallel bookings/moves), hub.test.mjs (ordered delivery), callcenter/test/ui.mjs (390px phone flow + screenshots).

## v1.2.2 — Plane integration
- Fix: themes (light/sand/ocean) now override the whole `--f1..f4/--s1/--s2` palette, so no UI stays dark green. Default font is now Zain (desktop + Android).
- src/core/plane.js: Arabic work items at 00:00 (unassigned until «حضر»), arrival => assign + state, timer/finish sync, webhook -> startTimer/finishSession (event_id dedupe), therapist day-off alert + reassignOptions/reassign, freeSlots, lateScan + permanent late_log, day_snapshots, summary() for the manager app.
- Request budget: one queue, 'high' (live) ≤55/min, 'low' (bulk) ≤33/min, 429 => wait+retry; no comments call (assignment notifies).
- plane.setup(): one-click project/4 states/therapist matching/webhook; secret handed to the hub over the link socket ({t:'plane'}); hub verifies HMAC in the Room (core.planeWebhook) and drops events while the PC is off.
- Hooks: Service.onEvent from _log; main.js planeTick (every minute + after midnight); SYS plane*; callapi POST /api/plane/webhook (hub only); renderer js/plane.js (settings card + board).
- Tests: tests/plane.test.js (7), hub.test.mjs (13), tests/ui/plane.js. NOT tried against a real Plane account. Docs: docs/plane-setup-ar.md.

## v1.2.3 — Link, staff, Plane multi-account
- Cloud link on by default; HUB_URL default in Android build; config/app.json carries hubUrl.
- Centre config sync (src/main/cfgsync.js + hub `cfgput/cfgpull/cfg` frames): set the centre up once on one PC, other PCs download catalogs (types/devices/therapists/doctors/groups/tags + weekly schedules) and clinic settings. Versioned, no deletes, no echo. Patients/bookings/Plane keys/secretaries are NOT synced.
- Plane: several accounts per centre (e.g. morning/evening), each therapist owned by one account; one work item per therapist = day/week list, refreshed on arrival; right-click send day/week per name or all.
- Doctor visit flow: booked → arrived → in room → away (test) → finished, with wait/consult timers.
- Staff page: month squares, attendance (several shifts/day), per-day sessions; History page (journal by date, never pruned); weekly hour schedules for therapists & doctors drive the scheduler.
- GAS admin shows centre (select babil/najaf). Release workflow creates draft → uploads → publishes (immutable releases). Tests: 117 + hub 14.

## v1.2.4
- Fix: admin accounts with an old saved permission list were refused moveBooking (E803); admin now always has every permission.
- Auto-update: release workflow no longer publishes the *-patch-*.asar asset, so installed 1.2.1/1.2.2 clients (which still contain the light-update code) fall back to the full installer.
- New tool ClinicPull (clinicpull/, installed to Tools\ClinicPull + start-menu shortcut): SQL Server / FTP read-only export of patients to CSV for CareDesk import; credentials typed at run time, never saved. Untested on Windows.
- Android: new folders Staff & attendance, Doctor queues, Plane follow-up, Day journal (desktop link commands staff/doctors/history). Not compiled here — CI will compile.

## v1.2.5
- HopToDesk Portable bundled: package.json extraFiles `tools/HopToDeskPortable.exe` -> `<install>\Tools\` (the exe itself is NOT in the zip; keep your copy in tools/ before `npm run dist`). SYS.remoteAssist (admin only, spawn detached, errors NO_REMOTE_TOOL/BLOCKED/LAUNCH_FAILED) + Settings > الدعم الفني button.
- Receipt designer: free "Canvas" mode (0.5 mm grid, snap 0.5/1/2/5 mm, zoom, align L/C/R/T/M/B, duplicate Ctrl+D, z-order, undo/redo Ctrl+Z/Y, arrows 0.5 mm / Shift 5 mm), grid<->canvas conversion, print HTML gap fix (receipt.js). Drag listeners moved to window (blocks were repainted mid-drag).
- Tests: 119 unit + UI smoke/flows/floor/load/diag/ctx/phone/v1-v5 green (v3 test fixed to click the doctor form's own Save; tests/ui/v5.js new).

- (v1.2.6, same release) Cloudflare-only: hub Registry DO (call-centre agents, PBKDF2, lockout, ADMIN_KEY) + bookings archive in Room (replaces Google Sheet Store); Pages login/password/agents via hub with AGENTS/GAS fallback; `callcenter/public/agents.html`. See docs/CLOUDFLARE-ONLY-ar.md.
- (v1.2.6) Anti-freeze: src/main/watchdog.js (window probe + auto reload, lag monitor, health.log), Chromium no-throttle switches, powerSaveBlocker, sweep throttled, diagnose quick_check, single diag timer, CD.on defined (listeners were no-ops). Tests: 135 unit (+watchdog), hub 36, callcenter 14, UI v1-v6.

## v1.2.7
- Call-centre offline numbering: hub gives a provisional queue number (after the clinic's last reported number for that doctor/day + numbers already waiting; blank slots sent by the desktop in the `sync` frame) and stores it as `preferredSeq`; desktop `Service._claimSeq` keeps it on delivery (call-centre priority: clinic rows move to the next free numbers, never another call-centre row). Call-centre UI shows the number in the toast/list.
- Call-centre booking form: "حسب الدور" (by turn) is offered for every doctor, default; hours are optional. Fixed missing `refresh` icon.
- health.log notes `call-in` events (freeze at incoming call investigation). Tests: root 136, hub 37, callcenter 14 + ui.mjs.
- Right-click menus: cut/copy/paste in text boxes were silently broken (menu stole focus; clipboard.readText denied by the permission handler) → now use main-process clipboard (SYS copyText/pasteText) with the selection captured at open; doctor-queue rows got a right-click menu (copy name/number, edit, WhatsApp, call); remaining navigator.clipboard calls moved to CD.copy. UI test tests/ui/v7.js.
