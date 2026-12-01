# DECISIONS — SmartBoard AI

سجل القرارات (ADR مختصر). كل قرار: السياق، القرار، البدائل، العواقب/الحدود، والحالة.

---

## ADR-001 — استبدال D1 بـ Neon Postgres (معتمد من المالك)

**السياق:** الـ Worker الحالي (`worker/`) مبني على Cloudflare D1 مع auth بكلمات مرور محلية.
قواعد المشروع تفرض Neon (Postgres + Drizzle + Neon Auth) وتنص صراحة: «لا تستخدم D1: هذا القرار معتمد مني».

**القرار:** مسار الإنتاج الجديد هو `api/` (Hono) + Neon Postgres عبر Drizzle + Neon Auth.
`worker/` القديم يبقى في الريبو للقراءة فقط ولا يُحذف (قاعدة عدم الحذف بلا موافقة).

**العواقب:** جدولان متوازيان مؤقتاً؛ توثيق الاختلاف في STATE. لا كتابة مزدوجة ولا مزامنة بيانات.
**الحالة:** مُنفّذ.

## ADR-002 — سائق Postgres: `@neondatabase/serverless` (Pool عبر WebSocket) + Drizzle

**السياق:** نحتاج **transactions تفاعلية** لتنفيذ `SET LOCAL ROLE` + GUC للـ RLS، وledger atomic
لاحقاً. Workers Free لا يسمح بـ TCP عادي إلا مع Hyperdrive/`nodejs_compat`، و`neon-http` لا يدعم
الجلسات التفاعلية.

**القرار:**
- الـ API على Workers يستخدم `Pool` من `@neondatabase/serverless` فوق WebSocket (يدعم
  `BEGIN/COMMIT` و`SET LOCAL`)، مع `max: 2` و`maxLifetimeSeconds: 0` (يمنع تعليق الاتصال عبر
  سياقات الطلب في Workers).
- كل طلب ينشئ Pool خاصاً به ويُغلق بـ `executionCtx.waitUntil(db.end())`؛ لا مشاركة I/O بين الطلبات.
- سكربتات Node (migrations، isolation، realtime) تستخدم `pg` مباشرة مع `DATABASE_URL_UNPOOLED`.

**البدائل المرفوضة:** `neon-http` (لا transactions تفاعلية → لا RLS بـ GUC)؛ `pg` داخل Worker
بدون Hyperdrive (TCP غير مضمون على الخطة المجانية)؛ D1 (ممنوع بقرار المالك).

**العواقب/الحدود:** Pool لكل طلب يستهلك اتصالات؛ إن تجاوزنا حدود Neon ننتقل إلى Hyperdrive أو
نعيد تصميم العزل. موثّق كخطر في STATE.
**الحالة:** مُنفّذ ومُختبر end-to-end.

## ADR-003 — محرك السبورة: Konva للتطبيق الإنتاجي، React Flow للقديم فقط

**السياق:** Stack يفرض Konva. التطبيق القديم يستخدم React Flow وهو شغّال.

**القرار:** بناء سبورة إنتاجية جديدة في `src/board/` بـ Konva/react-konva، مع الحفاظ على القديم
على `/legacy`. لا إعادة كتابة للقديم ولا حذفه.

**العواقب:** كودان للسبورة مؤقتاً؛ القديم demo غير مُدعوم. الواجهة الجديدة هي مصدر الحقيقة.
**الحالة:** مُنفّذ.

## ADR-004 — Tailwind مبنية وقت البناء (v4) بدل CDN

**السياق:** `index.html` يحمّل `cdn.tailwindcss.com` (غير مناسب للإنتاج: شبكة، FOUC، لا tree-shaking).

**القرار:** `tailwindcss@4` + `@tailwindcss/vite`، مع إعادة تعريف tokens العلامة (emerald/cyan،
خطوط عربية) في CSS. إزالة CDN. `/legacy` يُعرض بنفس tokens بأفضل جهد.

**العواقب:** احتمال فروق بصرية طفيفة في `/legacy`؛ موثّق.
**الحالة:** مُنفّذ.

## ADR-005 — المصادقة: Neon Auth (Managed Better Auth)، إيميل + كلمة مرور

**السياق:** مطلوب إيميل/باسورد بدون Google، وجلسات آمنة، وبيانات في Postgres.

**القرار:**
- `createAuthClient(VITE_NEON_AUTH_BASE_URL)` في المتصفح لـ `signUp.email` و`signIn.email`.
- **فخ:** `client.getJWTToken()` يعيد session token وليس JWT. الـ Worker يتحقق من JWT عبر JWKS،
  لذلك `readToken()` يقرأ `GET {baseUrl}/token` بـ `credentials: 'include'`.
- الـ Worker يتحقق من JWT (EdDSA/Ed25519، ~15 دقيقة) عبر `NEON_AUTH_JWKS_URL` باستخدام `jose`،
  مع `issuer`/`audience` = أصل `NEON_AUTH_BASE_URL`.
- لا hashing لكلمات المرور داخل الـ Worker (حدود CPU)؛ Neon Auth يملك كلمات المرور.

**العواقب:** التحقق من البريد في التطوير عبر SMTP مشترك؛ للإنتاج يلزم SMTP مخصص (قرار مفتوح).
**الحالة:** مُنفّذ ومُختبر (auth E2E).

## ADR-006 — عزل البيانات: طبقة استعلام واحدة + RLS

**القرار:**
1. كل استعلام تطبيقي يمر عبر `db/scoped.ts` ويأخذ `OrgContext {orgId, userId, role}`؛ غياب `orgId` = خطأ.
2. RLS مفعّل على جداول التطبيق بسياسات على `current_setting('app.current_org_id', true)::uuid`.
3. كل معاملة تطبيقية تنفّذ `SET LOCAL ROLE app_user; SET LOCAL app.current_org_id = ...` لتفعيل RLS
   على دور غير مالك. دور `app_user` يُنشأ في migration بصلاحيات CRUD فقط.
4. اختبارات عزل: مؤسستان + SQL خام بدور التطبيق للتأكد أن RLS يمنع التسريب.

**العواقب:** كل معاملة تدفع ثمن `SET LOCAL`؛ مقبول. المالك (`neondb_owner`) يتجاوز RLS، لذا
اختبارات RLS تستخدم `SET ROLE`.
**الحالة:** مُنفّذ.

## ADR-007 — التخزين: Neon Object Storage خلف `StorageProvider`

**القرار:** واجهة `StorageProvider` (`put/get/delete`) مع تنفيذ S3-compatible لـ Neon
(`AWS_ENDPOINT_URL_S3` + مفاتيح branch)، و`MemoryStorage` للاختبارات. المتصفح لا يرى مفاتيح S3:
الرفع يمر عبر `POST /api/orgs/:orgId/uploads` (حتى 10 MB)، والتنزيل عبر
`GET /api/orgs/:orgId/files?key=` بعد التحقق من بادئة `orgId`.
IndexedDB يُستخدم لنسخة السبورة محلياً، لا لتخزين الملفات الكبيرة بعد.

**الحدود:** bucket خاص؛ الرفع يستهلك CPU/ذاكرة الـ Worker (10 MB سقف) وليس presigned مباشراً؛
سعة Neon Object Storage 5 GB/مشروع على Free.
**الحالة:** مُنفّذ ومُختبر (رفع 201 + bytes متطابقة).

## ADR-008 — Realtime: Neon Realtime (sealed queries) لـ Live mode

**القرار:** الـ API يُصدر "sealed query" موقّعاً (`NEON_REALTIME_SECRET` يبقى في الخادم) لصفوف
`board_live` (إسقاط يتزامن بـ trigger من `boards`، لأن Realtime يرفض RLS). المتصفح سيشترك عبر
`@neon/realtime/client`؛ لا يُكشف السر أبداً.
**الحالة:** الطبقة الخلفية مثبتة بسكربت اشتراك/تحديث؛ واجهة Live الكاملة في المرحلة 2.

## ADR-009 — إبقاء التطبيق القديم على `/legacy`

**القرار:** لا حذف لكود شغّال. `/legacy` يعرض `App.tsx` القديم. أي تنظيف لاحق يحتاج موافقة صريحة.
**الحالة:** مُنفّذ.

## ADR-010 — رخصة المرجع `whiteboard-ai-tutor`

**القرار:** المرجع MIT. يُحفظ نص الرخصة عند نسخ أي كود/بروتوكول منه في `THIRD_PARTY_NOTICES.md`.
لا كود منسوخ بعد في المرحلة 1 (البروتوكول الحالي أصلي في `src/protocol`).
**الحالة:** مُنفّذ.

## ADR-011 — سياسة مزودي النماذج (المرحلة 2)

**القرار المسبق (ملزم):**
- Workers AI أساسي (binding، بلا مفتاح)، OpenRouter `:free`، Pollinations (مفتاح)، CodeCraft للتطوير فقط.
- **Gemini ممنوع** (شروط API تمنع التطبيقات الموجّهة لمن هم أقل من 18).
- لا يدخل production أي مزود شروطه غير واضحة أو لا تسمح بالاستخدام التجاري/أقل من 18.
- keyless طبقة احتياطية فقط، وبعد اختبار من Worker منشور.
- لكل مزود: رابط الشروط، السماح التجاري، أقل من 18، التدريب على البيانات — تُوثّق قبل التفعيل.
**حالة المراجعة (2026-12-01):** لم تُراجع الشروط بعد. لذلك **كل المزودين مقفولون في production**
حتى تُعبّأ `AI_APPROVED_PROVIDERS` بأسمائهم بعد مراجعة بشرية. في التطوير يعمل mock افتراضياً.

| المزود | رابط الشروط | تجاري | أقل من 18 | التدريب على البيانات | الحالة |
|---|---|---|---|---|---|
| Workers AI | https://www.cloudflare.com/terms/ | غير مُتحقق | غير مُتحقق | غير مُتحقق | production blocked |
| OpenRouter | https://openrouter.ai/terms | غير مُتحقق | غير مُتحقق | يختلف حسب الموديل | production blocked |
| Pollinations | https://pollinations.ai/terms | غير مُتحقق | غير مُتحقق | غير مُتحقق | production blocked |
| CodeCraft | https://codecraftapi.com/terms | غير مُتحقق | غير مُتحقق | غير مُتحقق | تطوير فقط |

**الحالة:** المبدأ منفّذ؛ مراجعة الشروط وbenchmark العربي ما زالا مطلوبين قبل الإطلاق.

## ADR-012 — حدود المجاني وماذا يحدث عند نفادها

مصدر أرقام Neon: <https://neon.com/pricing> (فُحص 2026-11-27؛ الخطة الدائمة Free بلا بطاقة).

| الخدمة | الحد المجاني | عند النفاد | البديل |
|---|---|---|---|
| Neon Postgres | 100 مشروع/مؤسسة، 10 فروع/مشروع، **100 CU-hour/مشروع/شهر**، 1 GB تخزين/مشروع و20 GB للحساب، 5 GB شبكة/مشروع/شهر | تعليق compute حتى التجديد (SQLSTATE 53000 / HTTP 402)؛ البيانات لا تُحذف | انتظار التجديد؛ تقليل الاستعلامات/الفهارس |
| Neon Auth | حتى **60k MAU/مشروع** | تسجيل/دخول يتوقف | مزود Auth بديل (خارج النطاق المجاني) |
| Neon Object Storage | **5 GB/مشروع** | فشل رفع/تخزين | حذف ملفات قديمة؛ IndexedDB محلي مؤقت |
| Neon Functions | **10 active + 400 waiting Capacity-Hours**، 1M invocation/مشروع | فشل تنفيذ | تنفيذ في Worker/المتصفح |
| Neon Realtime | مجاني أثناء beta | انقطاع المزامنة | polling/إعادة اتصال |
| Cloudflare Workers | 10ms CPU/طلب، 100k طلب/يوم، 50 subrequest | طلبات تفشل | معالجة في المتصفح، streaming، تخفيف |
| Cloudflare Pages | بناء/نشر ثابت ضمن حد Pages | نشر يفشل | إعادة النشر لاحقاً |
| Workers AI (م2) | 10,000 Neurons/يوم | فشل الطلبات | مزود احتياطي ثم تعطيل الميزة |
| Wikipedia API (م2) | مجاني بحدود مهذبة | 429 | تخزين مؤقت + إبلاغ |
| OpenFreeMap (م3) | بدون ضمان | فشل الخرائط | تبديل المصدر |

**ملاحظات:**
- Neon AI Gateway **يحتاج بطاقة** → لا نستخدمه؛ الراوتر في المرحلة 2 داخل Worker.
- Compute يتوقف تلقائياً بعد 5 دقائق خمول (scale-to-zero)؛ هذا مقبول لتطبيق تعليمي.
- أي تجاوز لـ CU-hours يوقف الاتصال، لا يحذف البيانات؛ يجب مراقبة الاستهلاك قبل الإطلاق.
**الحالة:** موثّق.

## ADR-013 — لا خدمات مدفوعة ولا بطاقات

**القرار:** أي ميزة تحتاج دفعاً تُنفّذ في المتصفح أو بمكتبة مفتوحة أو بحصة مجانية؛ وإلا تُعلن
"غير متاحة" صراحةً. لا تعدد حسابات لتحايل الحصص، ولا cookies/اشتراكات شخصية، ولا endpoints مجهولة.
**الحالة:** ملزم لكل المراحل.

## ADR-014 — Cloudflare Pages: SPA fallback + security headers ثابتة

**السياق:** React Router يحتاج إعادة كل المسارات إلى `index.html`، وPages لا يطبّق رؤوس الـ Worker
على الملفات الثابتة.

**القرار:** `public/_redirects` بقاعدة `/* /index.html 200` (مع بقاء `/legacy.html` والملفات
الثابتة)، و`public/_headers` برؤوس nosniff/frame-options/referrer/permissions/HSTS.
رؤوس الـ API تبقى في Hono middleware.

**العواقب:** لا يمكن اختبار `_redirects` محلياً عبر `vite preview`؛ التحقق النهائي بعد أول نشر
على Pages (غير مختبر بعد).
**الحالة:** مُضاف، غير مختبر على Pages.

## ADR-015 — التعايش مع Worker القديم على D1

**السياق:** `worker/` يضم auth محلي + billing + push + API keys على D1، ويخالف stack Neon.

**القرار:** لا حذف ولا كتابة مزدوجة. `worker/` مرجعي غير منشور، والتطبيق القديم على `/legacy.html`.
خطة الجدول المقابل والترحيل في `docs/MIGRATION_D1_TO_NEON.md`. حذف/أرشفة `worker/` يحتاج موافقة
المالك.

**العواقب:** هويتان مؤقتاً (D1 vs Neon Auth)؛ من سجّل قديماً لا يدخل الجديد بنفس كلمة المرور.
**الحالة:** موثّق، بانتظار قرار المالك.

## ADR-016 — حدود Rate limiting في Workers Free

**القرار:** limiter داخلي (Map لكل isolate) بسقف 240 طلب/دقيقة/IP لكل `/api/*`، وحدود أضيق
للعمليات الحساسة (إنشاء مؤسسة، رفع). هذا **best-effort** ولا يُعتمد عليه وحده؛ الحماية الحقيقية
تكون بقواعد Cloudflare WAF/Rate limiting عند الإطلاق.

**العواقب:** العداد لا يُشارك بين الـ isolates؛ قد يمر طلب زائد. موثّق كقيد.
**الحالة:** مُنفّذ.


## ADR-017 — راوتر النماذج: TypeScript داخل Worker بلا خادم Node

**السياق:** OmniRoute وFreeLLMAPI خادمان Node، وWorkers Free لا يتحمل عملية Node دائمة.
**القرار:** بناء راوتر خفيف أصلي في `shared/ai/router.ts`:
- `ProviderAdapter` واحد متوافق OpenAI لكل مزود (`api/ai/providers.ts`).
- اختيار حسب المهمة (`draw/explain/vision/audio`)، ثم fallback عند 429/5xx/رد غير صالح.
- تحقق `BoardCommand`/`LessonScript` بـ Zod، وإعادة محاولة واحدة للرد غير الصالح (محاولتان).
- `CircuitBreaker` لكل مزود (3 إخفاقات → فتح 60 ثانية).
- تسجيل كل محاولة في `ai_usage` (نجاح/فشل/زمن/مزود/موديل) مع RLS.
- حدود يومية: 300/مؤسسة و60/مستخدم افتراضياً، قابلة للضبط بالبيئة.
- في production لا يُضمّن أي مزود إلا إذا كان في `AI_APPROVED_PROVIDERS`.
- mock للتطوير فقط (`AI_MOCK=1` أو `ENVIRONMENT!=production`).
**البدائل المرفوضة:** تشغيل OmniRoute/FreeLLMAPI كخدمة Node، أو استدعاء مزود من المتصفح بمفتاح.
**العواقب:** لا streaming حقيقي بعد؛ الرد كامل ثم يطبق batch. `[ai]` binding غير مستخدم لأن
`wrangler dev` يطلب توكن Cloudflare لفتح remote proxy؛ Workers AI عبر REST عند توفر حساب+توكن.
**الحالة:** مُنفّذ جزئياً، مختبر بـ mock واختبارات وحدة.

## ADR-018 — TTS: Web Speech API داخل المتصفح أولاً

**السياق:** مطلوب شرح صوتي عربي/إنجليزي بميزانية صفر، وPiper يحتاج مراجعة رخصة الصوت.
**القرار:** `src/ai/speech.ts` يغلّف `speechSynthesis` خلف interface بسيط، مع اختيار صوت عربي إن وُجد.
لا مفاتيح ولا شبكة. Piper بديل مستقبلي بعد مراجعة رخصة الصوت.
**العواقب:** جودة/توفر الأصوات تعتمد على المتصفح والجهاز؛ لا صوت على متصفحات بلا أصوات عربية.
**الحالة:** مُنفّذ، غير مختبر صوتياً على جهاز حقيقي.

## ADR-019 — البحث: Wikipedia API أولاً

**القرار:** `api/ai/search.ts` يستخدم `generator=search` + `prop=extracts` من `ar.wikipedia.org` أو
`en.wikipedia.org` فقط (allow-list للّغة يمنع SSRF)، مع كاش 5 دقائق، وحد 20 طلب/دقيقة/IP.
تُعاد المصادر بعنوانها ورابطها، وتُعرض في لوحة الوكيل وتُمرّر إلى الـ prompt. لا بحث ويب أوسع
بدون موافقة المالك.
**العواقب:** الاستعلامات الطويلة تُختصر بكلمات مفتاحية؛ قد تكون النتائج غير مناسبة إذا كان الطلب
غامضاً. لا تُرسم المصادر على السبورة بعد.
**الحالة:** مُنفّذ ومختبر (unit + E2E بحث حقيقي).

## ADR-020 — بث الدرس: SSE + OpScanner + إيقاف/أكمل

**القرار:**
- `POST /api/orgs/:orgId/ai/lesson/stream` يعيد SSE: `step` لكل خطوة مكتملة، ثم `done` أو `error`.
- `LessonStepScanner` يستخرج كائنات الخطوات من تدفق JSON ولا يقبل خطوة إلا بعد تحقق Zod.
- `ModelRouter.stream` يبث من أول مزود سليم. لا fallback بعد إرسال جزء (لا يمكن التراجع عن رسم ظهر)،
  لكن fallback يعمل إذا فشل المزود قبل أي مخرجات.
- العميل يرسل `doc` الحالي، والخادم يحوّل الخطوات إلى `BoardCommand` في الكود؛ الإيقاف عبر AbortController،
  و«أكمل» يعيد الطلب بـ `mode=continue` وحالة السبورة.
- المزودون: mock يبث أجزاء، OpenAI-compatible وWorkers AI REST يدعمان SSE.
**العواقب:** لا rollback تلقائي للخطوات عند خطأ جزئي (المستخدم يستخدم Undo)؛ المزودون الحقيقيون
لم يُختبروا بعد؛ `recordAiUsage` يسجل الإيقاف كخطأ.
**الحالة:** مُنفّذ ومختبر بـ mock وE2E.

## ADR-021 — إدخال صوتي عبر Web Speech API أولاً

**القرار:** `SpeechRecognizer` في `src/ai/recognition.ts` يغلّف `SpeechRecognition`/`webkitSpeechRecognition`
خلف interface مع `supported` و`start/stop`، ويرسل النص النهائي إلى حقل طلب الدرس. لا مفاتيح ولا خادم.
**الحدود:** الدعم يختلف بين المتصفحات (Chrome/Edge أساساً)، والخدمة قد تستخدم شبكة المتصفح؛
غير مختبر بميكروفون حقيقي. Whisper على Workers AI مؤجل حتى يتوفر اختبار صوت حقيقي وميزانية CPU.
**الحالة:** منفذ ومختبر بوحدات فقط؛ يبقى `[~]` حتى اختبار حقيقي.

## ADR-022 — PDF Lab داخل المتصفح مع سياق محدود للوكيل

**القرار:** `pdfjs-dist` يُحمَّل ديناميكياً عند فتح PDF Lab فقط، في worker مستقل. العرض على canvas،
والنص يُستخرج من `getTextContent` ويُعرض في textarea قابلة للتحديد. زر «أرسل المحدد/الصفحة/كل النص»
يمرر النص إلى `AgentPanel` ويُرسل مع طلب الدرس كـ `pdfText` (حد 12,000 حرف في العميل و20,000 في الخادم).
**لماذا:** لا رفع للملف ولا تخزين سحابي في هذه المرحلة؛ يقلل الخصوصية والتكلفة ويبقي المعالجة داخل المتصفح.
**حدود:** PDF الممسوح ضوئياً لا يُستخرج نصه (P2-PDF-02 OCR). ملفات أكبر من 25MB مرفوضة. النص المرسل
يُوسم كبيانات مرجعية غير موثوقة في الـ prompt، لكن لا يوجد ضمان ضد prompt injection كامل.
**التحقق:** E2E يستورد `tests/fixtures/simple.pdf`، يتأكد من ظهور `Water cycle`، ويرسل الطلب ويتحقق
من وجود النص في `POST /ai/lesson/stream`.

## ADR-023 — OCR عبر Tesseract.js داخل المتصفح

**القرار:** OCR للصفحة الحالية في PDF Lab عبر `tesseract.js` 7، مع اختيار لغة (`ara+eng` افتراضياً،
`ara`، `eng`). يُرسم canvas الحالي ويُمرر إلى worker التابع لـ Tesseract، ثم يُستبدل نص الصفحة
بالنتيجة ويمكن إرسالها للوكيل بنفس مسار `pdfText`.
**الرخصة:** Tesseract.js **Apache-2.0**. بيانات اللغة تُحمّل من `@tesseract.js-data/*` (MIT حسب npm،
مستودع naptha/tessdata) عبر jsDelivr. لا خدمة مدفوعة ولا مفتاح.
**الحدود:** التحميل الأول للغة يحتاج شبكة؛ jsDelivr/CDN بلا ضمان SLA. OCR للعربية لم يُقس؛
الاختبار E2E على صورة إنجليزية مولدة (`tests/fixtures/scanned.pdf`). الصفحات المتعددة تحتاج OCR لكل صفحة.
**التحقق:** E2E يرفع PDF بلا طبقة نص، يشغل OCR بلغة `eng`، يتحقق من `Water cycle OCR test`،
ثم يتحقق من وصول النص إلى `POST /ai/lesson/stream`.

## ADR-024 — Lesson mode بمؤقت وجمهور

**القرار:** مؤقت درس في `AgentPanel` بمدة 1–90 دقيقة، مع بدء/إيقاف مؤقت/استئناف/تصفير وشريط تقدم،
واختيار جمهور `class` أو `student` يُرسل كـ `audience` إلى الخادم ويظهر في سياق الـ prompt.
**لماذا:** P2-AGT-05 يتطلب درساً بمدة محددة لطالب أو فصل مع تقدم زمني، والمدة وحدها في الـ prompt لا تكفي.
**الحدود:** المؤقت واجهة محلية ولا يوقف توليد الخطوات تلقائياً عند الصفر؛ يوقف الصوت فقط.
لا يوجد جدولة خطوات حسب الزمن (الخطوات تُرسم عند وصولها من البث). لا يُختبر إلا بمزود mock في E2E.
**التحقق:** `createLessonClock` 3 اختبارات، plus اختبار audience في `ai.test.ts`، وE2E يتحقق من `09:5x`
ومن `"audience":"class"` في طلب البث.

## ADR-025 — لا نقل PDF/OCR إلى Neon Functions الآن

**القرار:** إبقاء PDF/OCR في المتصفح، وتوثيق Neon Functions كخيار للمهام الطويلة (وكيل/تقارير)
في `docs/OFFLOAD.md`، دون نقل إنتاجي في هذه المرحلة.
**لماذا:** Neon Functions المجانية قوية (1M استدعاء، 2GB RAM، 15 دقيقة، 10+400 Capacity-Hours)،
لكنها لا تخفف حزمة الواجهة، وتضيف رفع ملفات الطلاب ومخاطر خصوصية و5GB egress.
**البدائل المرفوضة:** نقل OCR افتراضياً إلى الخادم (خصوصية/رفع)، أو تحويل كل الـ AI إلى Function
(تكرار المصادقة والحدود والـ ledger). **التحقق:** تقييم موثق؛ لا ادعاء اختبار Function منشورة.

## ADR-026 — Live mode read-only عبر Neon Realtime

**القرار:** زر Live في `BoardEditor` يفتح `LivePanel` برابط `/app/boards/:id?live=1`؛ الرابط يفتح
`LiveBoardPage` التي تشترك في `board_live` عبر sealed query من `POST /boards/:id/live`، وتستقبل
تحديثات Realtime وترسم السبورة بـ`BoardEditor readOnly`.
**لماذا:** `board_live` إسقاط trigger بلا RLS (لأن Realtime يرفض RLS)، والقراءة تمر عبر sealed query
مفلترة بـ`org_id`؛ لا يُكشف السر في المتصفح. الرابط ليس عاماً: يلزم تسجيل دخول وعضوية في المؤسسة.
**الحدود:** لا حضور/مؤشرات/قائمة طلاب، ولا طلاب مجهولون. التحديث يعتمد على حفظ المدرس (debounce ثانية)،
والعرض للقراءة فقط على مستوى الواجهة؛ API يظل يفرض صلاحية `board.read` للاشتراك. لا يوجد fallback polling
إذا انقطع Realtime (تظهر حالة الخطأ). حزمة Live تُحمَّل lazy (≈31.8KB gzip، القياس 31.76KB) ولا تدخل حزمة السبورة الأساسية.
**التحقق:** `parseLiveRow` اختباران (JSONB صالح/تالف)، وE2E `live-board.spec.ts` يفتح صفحة ثانية،
يرى عنصر البداية، يرسم المدرس، ثم يتحقق من زيادة `data-element-count` عند المشاهد واختفاء أدوات القلم.
