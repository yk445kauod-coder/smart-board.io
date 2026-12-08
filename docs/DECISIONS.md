# DECISIONS — TAB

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
لا كود منسوخ؛ كان البروتوكول الأصلي في `src/protocol` ثم نُقل للـD1 القديم فقط، والمنتج يستخدم `shared/ai/protocol.ts`.
**الحالة:** ملغى بـADR-063 (2026-12-06)؛ لم يُنسخ كود المنتج، ونُقلت بقايا الـD1 إلى `worker/src/protocol`.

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
**فحص حي 2026-12-02:** انظر ADR-038؛ Pollinations صُحح، وCodeCraft يرفض بـ402 فوترة، والشروط ما زالت غير مراجعة.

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
يمرر النص إلى `AgentPanel` ويُرسل مع طلب الدرس كـ `pdfText` (حد 16,000 حرف في العميل و20,000 في الخادم).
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

## ADR-027 — Agent control معاملة واحدة لكل خطوة

**القرار:** `commitBatch` في `shared/board/reducer.ts` يطبق كل أوامر خطوة الوكيل دفعة واحدة،
ويضيف مدخلاً واحداً فقط إلى `past`. إذا فشل أي أمر لا تُحفظ أي أوامر جزئية. تحتفظ لوحة الوكيل
بمفتاح «تحكم الوكيل» (افتراضي: مفعل) وسجل خطوات (عنوان، عدد العمليات، طُبقت/معاينة، الوقت).
زر «تراجع عن آخر خطوة للوكيل» يستدعي `undo` فقط إذا لم تتغير عمق التاريخ منذ آخر خطوة وكيل؛
أي إذا رسم المستخدم بعدها لا يتراجع بالخطأ عن رسمه.

**لماذا:** «خطوات قابلة للتراجع» تعني أن الخطوة وحدة ذرية، لا سلسلة أوامر متفرقة.
`commitBatch` يمنع أيضاً سبورة نصف مرسومة عند وصول op تالفة.

**الحدود:** السجل في الذاكرة فقط ولا يُحفظ بعد إغلاق اللوحة. التراجع لآخر خطوة فقط، ولا إعادة
تنفيذ خطوة من السجل. وضع المعاينة ما زال يشغّل الصوت لكنه لا يعدّل السبورة. لا تفويض تلقائي
متعدد الخطوات دون طلب مستخدم.

**التحقق:** اختبارا `commitBatch` (تراجع واحد، رفض كامل عند أمر تالف)، وE2E يتحقق من ظهور السجل،
تراجع القلم/العنصر، وتعطيل «أعد الرسم» عند إيقاف التحكم.

## ADR-028 — اختبارات صلاحيات المسارات وفحص الأسرار

**القرار:** `tests/unit/api-permissions.test.ts` يرسل 28 مساراً محمياً بلا `Authorization` ويتوقع 401،
ويقارن قائمة المسارات المعلنة في `api/index.ts` بالقائمة المختبرة حتى لا يُضاف مسار بلا اختبار.
`tests/unit/api-rbac.test.ts` يبدّل `requireAuth` و`getMembership` في الاختبار فقط إلى دور `student`،
ويتوقع 403 على 12 مساراً محظوراً، وليس 403 على مسارات `board.write/read` المسموحة.
`scripts/check-secrets.mjs` داخل `pnpm verify` يفشل إذا تتبع Git ملف `.env`/`.dev.vars` أو ظهر نمط
مفتاح معروف/private key/connection string بكلمة مرور؛ لا يطبع القيم.

**لماذا:** اختبار 401 فقط لا يثبت أن RBAC يعمل، ووجود `permit` في الكود لا يثبت أنه يُنفّذ.
الاختباران يثبتان الطبقتين معاً. فحص الأسرار يمنع خطأ commit شائعاً قبل CI.

**الحدود:** دور `student` هو الدور السلبي المستخدم؛ لا نختبر كل دور على كل مسار.
`getMembership` مُستبدل في الاختبار (لا قاعدة بيانات)؛ القائمة الثابتة تحتاج تحديثاً عند إضافة مسار،
وهذا مقصود لأن فشل المصفوفة هو الإشارة. فحص Cloudflare secrets الفعلي يحتاج توكن نشر.

## ADR-029 — offline shell وحفظ الجلسة محلياً

**القرار:** Service Worker في `public/sw.js` (v6) يسجّل في production فقط. عند التثبيت يقرأ
`/index.html` ويستخرج أصول `/assets/*` ويخزنها مع shell في Cache Storage. التنقل offline يعود إلى
`/index.html` المخزّن، والأصول تُطابق بـ`ignoreVary` لأن Vite يرسل `Vary` يجعل المطابقة الافتراضية تفشل.
`AuthProvider` يخزّن ملف المستخدم فقط في `localStorage` لفتح الواجهة offline، و`WorkspaceProvider`
يخزّن ملخص المؤسسات. لا يُخزّن التوكن؛ كل طلب API يحتاج جلسة جديدة. عند `online` يُحدّث الاثنان،
و`BoardPage` يعيد دفع نسخة IndexedDB إلى الخادم بعد عودة التوكن. عنوان السبورة يُخزّن منفصلاً مع المستند.

**لماذا:** إعادة تحميل الصفحة بلا شبكة كانت تعطي شاشة بيضاء، ولو فُتحت واجهة قديمة بلا مزامنة لاحقة
تضيع تعديلات offline. هذا يحقق «لا ضياع بيانات عند التحديث» دون ادّعاء offline-first كامل.

**الحدود:** لا تُفتح صفحات جديدة لم تُزر من قبل offline (فقط shell وأصول الصفحة الحالية)؛
لا PDF/OCR/AI offline؛ لا Service Worker في `pnpm dev`؛ لا اختبار جهاز/قلم فعلي؛
الإصدار المخبأ يحتاج رفع `CACHE` عند نشر جديد. بيانات المستخدم/المؤسسة المخزنة ليست أسراراً،
لكنها تُمسح عند تسجيل الخروج.

## ADR-030 — مسودات قانونية وإقرار ولي الأمر

**القرار:** أضفنا `/privacy` و`/terms` و`/guardian-consent` كنصوص عربية موسومة صراحة بأنها
مسودة تحتاج مراجعة قانونية. التسجيل يطلب اختيار الفئة العمرية، وموافقة على الشروط والخصوصية،
وإقراراً منفصلاً بموافقة ولي الأمر لمن هم أقل من 18. منذ 2026-11-27 يُحفظ الإقرار في
`user_consents` (فئة العمر، إقرار الولي، بريد الولي، نسخة الشروط) عبر `POST /api/consent`،
و`/api/me` يعيد `consentRequired`، و`ConsentGate` يمنع المتابعة قبل حفظه.
لا تُتحقق هوية الولي؛ هذا حد معروف لا يُخفى.

**لماذا:** لا يمكن ادّعاء امتثال قانوني بلا مراجعة بشرية، لكن يمكن منع التسجيل الصامت
لطفل بلا أي إقرار وإظهار النقص بوضوح. النصوص تذكر Neon وCloudflare ومزودي الاستدلال
وحدود الاحتفاظ والحذف بدلاً من وعود عامة.

**قبل الإطلاق:** اعتماد الصياغة، تحديد سن الموافقة الرقمية، آلية تحقق وحفظ موافقة الولي،
وقناة دعم/مسؤول حماية بيانات، ومراجعة الاحتفاظ في `neon_auth` والسجلات.

## ADR-031 — حذف حساب Neon Auth عبر دالة security-definer

**القرار:** `DELETE /api/me` يحذف أولاً بيانات المنصة (عضويات، مساحات فردية، محتواها)،
ثم يستدعي `delete_auth_user(uuid)` المحمية بـ`SECURITY DEFINER`، التي تحذف `session` و`account`
و`member` و`invitation` و`verification` و`user` من `neon_auth` بعد التحقق أن المعرّف يطابق
`app.current_user_id`. لا يحصل `app_user` على صلاحية مباشرة على schema المصادقة.

**السبب:** `POST {NEON_AUTH_BASE_URL}/delete-user` يعيد 404 في هذا النشر، و`client.deleteUser()`
يفشل. حذف الصفوف مباشرة من خلال دالة مقيدة هو الحل الذي أمكن اختباره فعلياً: E2E بحساب جديد
ينشئ الحساب، يحذفه (200)، ثم يحاول الدخول فيفشل 401.

**الحدود:** هذا يتجاوز واجهة Neon Auth العامة وقد يتغير مخططها؛ الدالة تحتاج مراجعة عند ترقية
Neon Auth. إذا كانت المنصة تتيح حذف الحساب رسمياً لاحقاً، تُستبدل الدالة بنداء API. لا تُحذف
سجلات `audit_log` بل تُستبدل مراجع المستخدم بـ`deleted-user`؛ سياسة الاحتفاظ تحتاج اعتماداً.

## ADR-032 — كاش ملفات التخزين وegress

**القرار:** كل كائن يُكتب في S3 بـ`Cache-Control: private, max-age=31536000, immutable`،
والـ API يعيد نفس الترويسة مع `ETag` و`Last-Modified` و`Vary: Authorization`. الطلب
بـ`If-None-Match` يعيد **304 بلا جسم**. المفاتيح UUID داخل `orgId/` لا تُعاد كتابتها،
لذلك `immutable` صحيح. لا نستخدم كاش CDN عام للملفات الخاصة، ولا نضع `CDN-Cache-Control`
عاماً: الملفات مقيّدة بالمؤسسة، وأي كاش مشترك قد يسرّبها. المتصفح يحتفظ بالنسخة لكل
توكن بفضل `Vary: Authorization`، والـ Worker لا يقرأ S3 إلا عند miss.

**لماذا:** هذا يقلل S3 egress المتكرر دون كسر العزل. طلب 304 لا ينقل الجسم من S3؛
الـ cache المتصفح يمنع الطلب من الأصل. لا يوجد كاش edge مشترك في هذه النسخة؛
إذا احتجنا لاحقاً نستخدم Cache API بعد المصادقة أو R2 مع signed cookies، لا كاش عاماً.

**الحدود:** `private` يعني أن Cloudflare لا يخزّن الملف على الحافة؛ كل مستخدم جديد يدفع
أول تنزيل. القائمة بحد 1000 كائن. حذف الحساب ينظف حتى 40 كائناً/مساحة، ويُعاد
`storageWarning` إن تجاوز العدد. الرفع ما زال يمر عبر Worker (10 MB) وليس presigned.
**الحالة:** منفذ ومختبر: E2E يرفع PNG، يتحقق من `cache-control` وETag، ثم 304، ثم حذف.

## ADR-033 — سقف تخزين ذري (Q-01)

**القرار:** `storage_usage` لكل مؤسسة و`storage_budget` صف واحد للمشروع كله. قبل رفع أي ملف
يُحجز الحجم داخل معاملة واحدة: قفل صف الميزانية ثم صف المؤسسة بترتيب ثابت، والتحقق من
`used + reserved + size <= cap`. بعد نجاح S3 يُحوَّل الحجز إلى `used`; عند فشل S3 يُحرَّر.
الحذف ينقص `used` من الصفين. السقف الافتراضي **4.5 GB** لكل من المؤسسة والمنصة (هامش
أمان تحت 5 GB المجانية)، ويمكن تجاوزهما بمتغيري `STORAGE_ORG_LIMIT_BYTES` و
`STORAGE_PLATFORM_LIMIT_BYTES` عند الحاجة.

**لماذا:** الفحص ثم الرفع بدون حجز يسمح لطلبات متزامنة بتجاوز السقف. القفل المتسلسل يمنع
ذلك ولو كان الطلبان في نفس اللحظة. السقف على مستوى المنصة ضروري لأن Neon يحد المشروع كله،
لا كل مؤسسة.

**الحدود:** الـ Worker يدفع ثمن معاملة DB لكل رفع؛ مقبول. الحجز المعلق إذا مات الـ Worker
بعد الحجز يبقى محسوباً (آمن، لا يتجاوز السقف) ويحتاج `pnpm storage:backfill` بعد إيقاف
الرفع للمصالحة. الرفع عبر Worker لا presigned. لا يوجد تنظيف تلقائي للحجوزات المعلقة بعد.
**الحالة:** منفذ ومختبر: 10 حجوزات متوازية على سقف 5 بايت → 5 فقط، ثم تحرير؛ ورفع/حذف
حقيقيان عبر E2E. `storage:backfill` شُغّل: كائن واحد 68 بايت.

## ADR-034 — Tauri 2 للديسكتوب واللينكس

**القرار:** إضافة `src-tauri` كغلاف Tauri 2 حول نفس React/Vite build. لا نستبدل React،
ولا نعيد كتابة السبورة. الواجهة تبقى web، وRust مسؤول عن النافذة والتغليف فقط في هذه المرحلة.

**لماذا:** Tauri يستخدم WebView النظام بدل تضمين Chromium، فالمثبت `.deb`/`.rpm` أصغر
بكثير من Electron. لا يوجد Node runtime داخل التطبيق.

**القيود:** Linux يعتمد WebKitGTK، وAppImage يحزم مكتبات WebKit/GStreamer فيكبر. macOS
يحتاج Apple Developer للـnotarization، وWindows يحتاج شهادة توقيع. لا توزيع إنتاجي للمدارس
بدون ذلك. لا ندعي نسبة «10×» قبل قياس Windows/macOS.

**الحالة:** منفذ ومختبر على Linux: `cargo check`، `tauri build`، `.deb`/`.rpm`/`.AppImage`،
وتشغيل تحت Xvfb مع لقطة شاشة. Windows/macOS/webOS/ROS/MCP ليست منفذة بعد.

## ADR-035 — APK Studio ليس أداة بناء، وAndroid عبر Tauri 2

**الرفض:** APK Studio (LGPL-3.0) IDE لهندسة عكسية وتعديل APK موجود، وليس builder لتطبيق
React/Vite. لا يدعم بناءً قابلاً للتكرار ولا CI، واستخدامه لإعادة تغليف تطبيقنا غير آمن.

**القرار:** بناء Android عبر Tauri 2 Android من نفس الواجهة، أو Capacitor كبديل مثبت
إذا فشل Tauri على الأجهزة المستهدفة. تطبيق واحد بصلاحيات حسب الدور. التوزيع المدرسي
عبر APK مباشر/MDM؛ Google Play ليس ضمن ميزانية الصفر.

## ADR-036 — توزيع Android مباشر بـAPK موقّع، بدون Google Play

**القرار:** نوزّع نسخة Android كـAPK مباشر (أو عبر MDM المدرسة)، لا عبر Google Play.
نبني حزمة عالمية `arm64-v8a` + `armeabi-v7a` بـTauri 2، ونوقّعها بمفتاح إصدار محلي
خارج الريبو عبر `scripts/android-release.sh` (zipalign + apksigner، v2/v3).

**لماذا:**
- Google Play يطلب رسوم تسجيل لمرة واحدة ومراجعة؛ الاثنان يخالفان ميزانية الصفر
  وسرعة التوزيع المدرسي.
- APK مباشر يعمل على أجهزة Android 7+ بدون حساب متجر، ويمكن تثبيته بـ`adb install -r`
  أو رابط تنزيل أو MDM.
- Tauri يعيد استخدام نفس واجهة React/Vite؛ لا نعيد كتابة السبورة، ولا نضيف WebView
  جديداً كاملاً كما في Electron.
- APK Studio مرفوض (ADR-035): ليس أداة بناء قابلة للتكرار.

**البدائل المرفوضة:** Google Play (رسوم/مراجعة)، PWA فقط (لا تغليف APK/تثبيت مؤسسي
موحّد)، إعادة تغليف APK موجود (هش وغير قابل للتدقيق)، Capacitor الآن (لا داعي بعد
نجاح Tauri).

**التوقيع:** المفتاح في `~/.config/smartboard-android/` افتراضياً، وكلمة المرور في
`release-password` بصلاحية 600. لا يُرفع أي منهما إلى Git. يجب نسخهما احتياطياً؛
فقدان المفتاح يمنع تحديث التطبيق المثبت. السكربت ينشئ المفتاح عند أول تشغيل.
`versionCode` مشتق من `version` في `tauri.conf.json`؛ يجب رفعه قبل كل تحديث.

**القيود:** لا تحديث تلقائي (لا متجر)، ولا تحقق من التوقيع من جهة خارجية، ولا توزيع
iOS. يجب اختبار التثبيت والتحديث على جهاز Android حقيقي؛ لم يحدث بعد. APK العالمي
79MiB لأن فيه أربع معماريات.

**الحالة:** منفذ: `pnpm android:release` أنتج `dist-android/smartboard-ai-1.0.0-universal.apk`
موقّعاً v2/v3، `minSdk 24`، `targetSdk 37`، SHA-256 موثّق. غير مختبر على جهاز.

## ADR-037 — حجز AI ذري، سقف منصة، وزر إيقاف عام (QTA-02)

**القرار:**
- جدول `ai_quota_reservations` منفصل عن `ai_usage`. الأول يحمي الحصة والثاني سجل تفصيلي
  لكل محاولة. الجدول **خارج RLS عمداً** لأن الدالة تحتاج عدّ المنصة كلها، ولا تُمنح
  `app_user` أي صلاحية مباشرة عليه؛ الوصول فقط عبر دوال `SECURITY DEFINER` تتحقق من
  `app.current_org_id` و`app.current_user_id`.
- كل طلب AI يحجز مقعداً قبل مزود النموذج عبر `reserve_ai_usage`، التي تأخذ
  `pg_advisory_xact_lock` واحداً ثم تفحص السقف العام/المؤسسة/المستخدم وتُدرج الصف.
  عند نجاح المزود أو فشله يُغلق الحجز `finish_ai_usage` (كلاهما يستهلك المحاولة)؛
  الطلب الذي لم يصل للمزود يُحرَّر. الحجز المعلق ينتهي بعد 900 ثانية ولا يُحتسب.
  `finish_ai_usage` يكتب أيضاً صفاً في `ai_usage` (المصدر التفصيلي) بنفس الحالة والمزود/الموديل/الزمن.
- اليوم UTC، والحدود الافتراضية: **3000/منصة، 300/مؤسسة، 60/مستخدم** يومياً، قابلة
  للتغيير بـ`AI_DAILY_PLATFORM_LIMIT` و`AI_DAILY_ORG_LIMIT` و`AI_DAILY_USER_LIMIT`.
- `ai_platform_settings` صف واحد (`global`) فيه `enabled`. زر الإيقاف في `/app/settings`
  يظهر فقط لبريد/معرّف داخل `PLATFORM_ADMIN_EMAILS` أو `PLATFORM_ADMIN_USER_IDS`،
  ويتطلب أيضاً `org.manage`. تغيير الزر يُسجَّل في `audit_log` باسم `ai.control`.
- الإيقاف يمنع الدروس والبحث والـ providers فقط؛ السبورة والحفظ والـ PDF المحلي تعمل.

**لماذا:** الفحص ثم التسجيل القديم كان يسمح لطلبات متوازية بتجاوز السقف. القفل الواحد
يجعل القرار والعدّ والإدراج ذرّياً. فصل الحصة عن السجل يمنع خلط بيانات الاستخدام
التفصيلية ببيانات العدّ العامة.

**الحدود:** القفل يعمل على مستوى المشروع كله، فذروة عالية جداً قد تصطف؛ مقبول لحجم
مدرسة/سنتر. `ai_quota_reservations` لا يخضع لـRLS لكنه غير ممنوح للتطبيق. لا يوجد
cron لتنظيف الصفوف القديمة؛ الصفوف المنتهية تُعلَّم `released` عند أول حجز/قراءة.
`PLATFORM_ADMIN_EMAILS` غير مضبوط افتراضياً، لذلك الزر مخفي حتى يضيف المالك بريده
في متغيرات Worker. لا تُخزَّن بيانات طالب في هذا الجدول، فقط `user_id` و`org_id`.

**الحالة:** منفذ ومختبر: `ISOLATION PASS` (10 حجوزات متوازية على حد 5 → 5 فقط،
سقف المنصة يرفض التالي، `app_user` لا يقرأ الجدول، دالة ترفض org غير مطابق،
تعطيل/تشغيل عام)، و4 اختبارات API عند حد المسار + 5 اختبارات حدود + 3 محولات.
`pnpm verify` ناجح. **واجهة الإعدادات لم تُختبر بمستخدم إنسان** لأن بيانات E2E غير متاحة.

## ADR-038 — فحص حي لمزودي AI (2026-12-02)

**الغرض:** لا نرتّب المزودين بالاسم. فحصنا endpoints الفعلية من بيئة التطوير، دون
تسجيل المفاتيح. النتائج:

| المزود | الفحص | النتيجة | القرار |
|---|---|---|---|
| OpenRouter | `POST /api/v1/chat/completions` موديل `openrouter/free` | 200، JSON صحيح، ~10.9s | يبقى مرشحاً؛ الشروط ما زالت غير مراجعة، production blocked |
| Pollinations | المسار القديم `text.pollinations.ai/chat/completions` | 404 | صُحّح إلى `https://text.pollinations.ai/openai` وموديل `openai-fast` |
| Pollinations | `POST /openai/chat/completions` | 200، JSON صحيح، ~1.8s | يعمل بالمفتاح؛ حد مجاني مرصود: رد واحد/45 ثانية/IP، ثم 402 |
| CodeCraft | `GET /v1/models` | 200، 33 موديلاً (مثل `gpt-5.5`، `deepseek-v4-flash-0731`، `gemini-3.7-flash`) | القائمة تعمل |
| CodeCraft | `POST /v1/chat/completions` للموديلين أعلاه | **402 `insufficient_quota` / Billing verification failed** | لا يصلح للإنتاج؛ dev فقط، والمفتاح الحالي يحتاج تفعيل الخطة المجانية أو رصيد |
| CodeCraft | نفس الطلب بـ`x-api-key` بدل Bearer | 402 نفسه | المشكلة ليست في طريقة الإرسال |
| CodeCraft | `Authorization: Bearer` + موديلات `claude-opus-4.8` و`gpt-5.5` و`deepseek-v4-flash-0731` | 402 لكل موديل، مع `x-ratelimit-remaining: 97–99` | الحساب يرفض الفوترة قبل اختيار الموديل |

**تغيير الكود:** Pollinations base/model صُححا؛ CodeCraft يستخدم `CODECRAFT_MODEL`
(افتراضي `gpt-5.5`) بدل `gpt-4o-mini` غير الموجود؛ سكربت `pnpm ai:probe:codecraft`
يعيد الفحص دون طباعة المفتاح. اختبارات المحولات تثبت المسار والموديل وتمنع CodeCraft
من production.

**تشخيص CodeCraft 402 (2026-12-02):** المفتاح صالح لأن `GET /v1/models` يعيد 200 و33
موديلاً. كل محاولات الإكمال تعيد 402 بالرمز `insufficient_quota` ورسالة
«Billing verification failed. Please check your payment method.»، سواء أُرسل المفتاح
كـBearer أو `x-api-key`، وسواء كان الموديل رخيصاً أو غالياً. لا يوجد خطأ في المسار أو
الموديل أو `response_format`؛ الرفض يحدث عند حساب المزود. خطة CodeCraft المجانية
(0.5M tokens/شهر بلا بطاقة) تحتاج تفعيلاً من لوحة التحكم، أو يجب إضافة رصيد/انتظار
تجديد الشهر. **إصلاح الكود الممكن:** المحول يصنّف 402 كخطأ غير قابل لإعادة المحاولة
(`ProviderError.retryable=false`)، فيتجاوزه الراوتر فوراً إلى مزود آخر؛ `pnpm
ai:probe:codecraft` يعرض `errorCode` و`hint` ولا يطبع المفتاح. لا يمكن للكود تجاوز
رفض الفوترة، ولا نستخدم حسابات متعددة أو حيل حصص.

**ما لم يتغير:** شروط Workers AI/OpenRouter/Pollinations لم تُراجع قانونياً بعد، لذلك
`AI_APPROVED_PROVIDERS` يبقى فارغاً في production ويعمل mock فقط. لا ندّعي أن أي مزود
جاهز للإنتاج.

## ADR-039 — OVHcloud keyless كمزود أساسي مع fallback (2026-12-02، محدث 2026-12-03)

**الطلب:** مزود موثوق، مجاني بالكامل، بلا مفتاح، بموديلات قوية؛ ويكون OVHcloud هو
**المزود الأساسي**، والـfallback هو المزودون ذوو المفاتيح (Workers AI/OpenRouter/
Pollinations/CodeCraft). بعد benchmark عربي، رُفع OVHcloud إلى المرتبة الأولى **عند
تفعيله**، مع إبقاء بوابة production القانونية.

**المرشح:** OVHcloud AI Endpoints، واجهة متوافقة مع OpenAI:
`https://oai.endpoints.kepler.ai.cloud.ovh.net/v1` — لا تسجيل ولا مفتاح في الوضع
المجهول. الكتالوج يعيد 33 موديلاً، منها:
`Mistral-Small-3.2-24B-Instruct-2506`، `Meta-Llama-3_3-70B-Instruct`،
`Qwen3.5-397B-A17B`، `Qwen3.6-27B`، `gpt-oss-120b`.

**الشروط والحدود (راجعناها في 2026-12-02):**
- [الوثائق الرسمية للحدود](https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-capabilities):
  المجهول **2 requests/min لكل IP ولكل موديل**؛ المفتاح 400/min لكل مشروع/موديل، لكن
  المفتاح يحتاج Public Cloud project بطريقة دفع — لا نستخدمه.
- [الشروط الخاصة](https://storage.gra.cloud.ovh.net/v1/AUTH_325716a587c64897acbef9a4a4726e38/contracts/85e9214-Conditions_particulieres_OVH_Stack-ALL-27.0.pdf)
  (نسخة 18 نوفمبر 2026، الملحق 10): لا بند يمنع الاستخدام التجاري؛ OVH لا تدرّب على
  Inputs/Outputs، ولا تخزّنها (عدا سجلات API التقنية سنة، وبيانات الفوترة). النماذج
  مملوكة لأطراف ثالثة وتخضع لرخصها. **لا يوجد بند صريح لمن هم أقل من 18**، والوضع
  المجهول موصوف للاختبار/الـsandbox وليس كاتفاقية إنتاج. لذلك: **غير معتمد للإنتاج
  حتى مراجعة قانونية بشرية**، رغم كونه الأساسي عند التفعيل في التطوير.
- لا نسجّل المفتاح ولا نرسل بيانات طلاب؛ الـprompt قد يحتوي نص الدرس فقط.

**Benchmark عربي (2026-12-02/03):** التفاصيل والخام في
`docs/benchmarks/ovh-arabic-2026-12-02.md` و`.jsonl`. نفس `buildLessonMessages` و
`parseLessonScript` و`opsToCommands`، موضوع دورة الماء، 3 دقائق:

| الموديل | HTTP | الزمن | JSON | خطوات/عمليات | أنواع رسم | النقاط |
|---|---:|---:|---|---:|---:|---:|
| `Mistral-Small-3.2-24B-Instruct-2506` | 200 | 23.1s | ✅ | 3/12 | 4 | **100** |
| `Meta-Llama-3_3-70B-Instruct` | 200 | 25.8s | ✅ | 4/12 | 4 | **100** |
| `Qwen3.5-397B-A17B` | 200 | 35.3s | ❌ | — | — | 0 |
| `Qwen3.6-27B` | 200 | 37.0s | ❌ (content فارغ) | — | — | 0 |

- Qwen 397B: JSON غير صالح وتسرب لغوي روسي؛ Qwen3.6: reasoning استهلك المحتوى.
- محاولة موضوع ثانٍ (التمثيل الضوئي) أعادت **429** لكل الموديلات بعد إعادة محاولة؛
  التوافر غير مضمون، وهذا سبب وجود fallback.
- التقييم بنيوي (JSON/ops/BoardCommand)، وليس مراجعة بصرية بشرية.

**القرار:**
- محول واحد `ovhcloud` بلا `Authorization`، موديل افتراضي
  `Mistral-Small-3.2-24B-Instruct-2506` (أسرع من Llama في التعادل)، و`OVH_AI_MODEL`
  للتبديل إلى `Meta-Llama-3_3-70B-Instruct` أو غيره.
- عند `OVH_AI_ENABLED=1` يأتي **أولاً** في `buildProviders`، ثم fallback:
  BlockRun ← Free.ai ← Kilo ← Workers AI ← OpenRouter ← Pollinations ← CodeCraft
  (تطوير فقط) ← mock. تفاصيل ADR-040.
- المهام: `draw` و`explain` و`vision` فقط.
- في production يلزم `AI_APPROVED_PROVIDERS` يحتوي `ovhcloud`؛ الافتراضي يبقى مقفولاً.
  هذا يمنع تشغيله قبل مراجعة الشروط والسن، ولا يتعارض مع اختياره كأساسي في التطوير.
- 2/min لكل IP مشترك تعني أن OVH قد يفشل 429؛ الـfallback هو ما يحافظ على الخدمة،
  وليس OVH وحده.

**الحالة:** منفذ في PR #40 (`d5fa71c`) ثم ترقية الترتيب/الـbenchmark في PR #42 (`0655252`)؛
4 اختبارات وحدة للترتيب/الغياب/الإنتاج + 112 اختباراً كلياً. **الحدود:** لا SLA،
429 متكرر من عناوين مشتركة، ولا تقييم بصري عربي كامل. رخصة Mistral Small 3.2
(Apache 2.0 حسب صفحة الموديل) وLlama 3.3 Community License؛ يجب مراجعة الرخصة لكل
موديل قبل الإنتاج.

## ADR-040 — إضافة BlockRun وKilo وFree.ai إلى راوتر المزودين (2026-12-03)

**الطلب:** بعد بحث مزودين keyless إضافيين، وافق المالك على **Kilo** و**BlockRun**
و**Free.ai**، على أساس أن المنصة لا ترسل بيانات شخصية للطلاب إلى الوكيل.

**القرار:**
- إضافة ثلاثة محولات OpenAI-compatible:
  - `blockrun`: `https://blockrun.ai/api/v1`، موديل `nvidia/nemotron-3-ultra-550b`،
    بلا مفتاح، 30 req/min + 300/hr لكل IP.
  - `kilo`: `https://api.kilo.ai/api/gateway`، موديل
    `nvidia/nemotron-3-ultra-550b-a55b:free`، بلا مفتاح، 200 req/hr لكل IP.
  - `freeai`: `https://api.free.ai/v1`، موديل `qwen7b`، **بلا مفتاح** (مفتاح
    `FREEAI_API_KEY` اختياري)، 60 RPM / 30K tokens/day / 1000 req/month.
- الترتيب عند التفعيل: `ovhcloud` ← `blockrun` ← `freeai` ← `kilo` ← Workers AI ←
  OpenRouter ← Pollinations ← CodeCraft (تطوير) ← mock.
- كل الثلاثة `contextPolicy: 'full'`: يُرسل `boardSummary` و`pdfText` والصف/الجمهور
  كاملة، لأنها مهمة جداً للرسم والشرح. **قرار المالك 2026-12-03:** عملياً لا تحتوي
  بيانات شخصية؛ لذلك لا نُسقط السياق. يبقى شرط المنتج: لا تضع اسم طالب/بريد/هاتف
  في prompt أو PDF.
- كل الثلاثة خلف flags: `BLOCKRUN_ENABLED=1`، `FREEAI_ENABLED=1`، `KILO_ENABLED=1`.
  `FREEAI_API_KEY` اختياري. وفي production يلزم أيضاً وجود المعرّف في
  `AI_APPROVED_PROVIDERS`؛ الافتراضي مقفول.
- BlockRun/Kilo/Free.ai لا تدخل production قبل مراجعة شروط الاستخدام والسن.

**الأدلة الحية (2026-12-03):**
- BlockRun عبر `buildProviders`/`ModelRouter` و`buildLessonMessages` مع boardSummary
  وPDF وهميين: 200، 25.6s، JSON صالح، 4 خطوات/13 عملية، `provider=blockrun`.
- Free.ai بلا مفتاح عبر نفس المسار: 200، 28.9s، JSON صالح، 4 خطوات/16 عملية.
- Kilo عبر نفس المسار: 200، 35.7s، JSON صالح، 4 خطوات/10 عمليات، `provider=kilo`.
- اختبارات الوحدة: لا `Authorization` لـBlockRun/Kilo/Free.ai keyless؛ Free.ai بالمفتاح يرسل Bearer؛
  الترتيب صحيح؛ production gate يمنع الثلاثة؛ `full` يرسل boardSummary/pdfText للثلاثة.
- `npm run lint` و`npm run typecheck` و`npm run build` ناجحة.

**الحدود:** BlockRun/Kilo/Free.ai طبقات مجانية قد تسجل/تستخدم الـprompt؛ لا PII.
لا SLA، والـ429 وارد. لا تقييم بصري عربي كامل.


## ADR-041 — التحكم بالمزودين والموديلات على مستوى المنصة (2026-12-03)

**الطلب:** يكون التحكم في نظام الموديلات والمزودين داخل نظام التحكم على مستوى المنصة،
لا في الكود أو متغيرات البيئة فقط.

**القرار:**
- جدول `ai_provider_config` (migration 0005): `provider_id` (PK)، `enabled`، `model`،
  `base_url`، `priority` 0–999، `updated_by`، `updated_at`.
- لا grants مباشرة لـ`app_user`; القراءة/الكتابة عبر `list_ai_provider_configs()`،
  `set_ai_provider_config()`، `delete_ai_provider_config()` (security definer في
  `db/extra.sql`). الدوال تتحقق من `app.current_user_id` وتسجل `updated_by`.
- API: `GET/PATCH/DELETE /api/admin/providers` محمي بـ`requireAuth` + allow-list
  `PLATFORM_ADMIN_EMAILS`/`PLATFORM_ADMIN_USER_IDS`، مع Zod وrate limit.
- الواجهة: `/app/admin/providers` تظهر في تنقّل مالك المنصة وفي صفحة المؤسسة.
  تعرض الحالة (يعمل/موقوف/مفتاح ناقص/غير معتمد للإنتاج/تطوير فقط) وتسمح بتعديل
  الموديل وBase URL والترتيب، وإعادة الافتراضي.
- `buildProviders(env, overrides)` يطبّق التخصيصات بعد شروط البيئة: المفتاح/الـbinding،
  و`AI_APPROVED_PROVIDERS` في production. لا يمكن لمنصة غير معتمدة أن تدخل production
  من الواجهة. المفاتيح لا تُخزن ولا تُعرض أبداً.
- عند تعذر قراءة الجدول (نشر أقدم من migration)، يسقط الـAPI إلى الإعدادات
  الافتراضية بدل تعطيل الـAI، ويُسجل `ai_provider_config_unavailable`.

**الحدود:** لا audit log مستقل لهذه الجلسة (يكفي `updated_by`/`updated_at`)؛
لا يمكن تغيير اسم المزود أو نوع المحول من الواجهة؛ المفاتيح تُدار في Cloudflare فقط.

**الأدلة:** migration + `db/extra.sql` مطبّقان على production؛ roundtrip DB
(`set` → `list` → `delete`) ناجح؛ `app_user` لا يملك SELECT مباشراً على الجدول
(`has_table_privilege=false`) بينما يملك EXECUTE على الدالة؛ 123 اختبار وحدة؛
`npm run lint/typecheck/build` ناجحة.

## ADR-042 — تحويل مسار `/api` إلى Worker Neon ونشر إدارة المزودين (2026-12-03)

**القرار:**
- `smartboard-ai-api` ينشر `api/index.ts` (Hono + Neon) بدلاً من الـWorker القديم
  `/api/chat`/`/api/tts` على D1.
- `functions/api/[[path]].ts` يمرّر المسار كما هو (`/api/...`) إلى
  `https://smartboard-ai-api.yk445kauod.workers.dev`، ولا يحذف بادئة `/api`.
- `wrangler-api.toml`: `ENVIRONMENT=production`،
  `AI_APPROVED_PROVIDERS=workers-ai,openrouter,pollinations`،
  `PLATFORM_ADMIN_EMAILS=yk445kauod@gmail.com`، و`APP_ORIGIN` يشمل Pages وTauri.
- أسرار Worker المضافة: `DATABASE_URL`، `NEON_AUTH_BASE_URL`، `NEON_AUTH_JWKS_URL`،
  `AWS_ACCESS_KEY_ID`، `AWS_SECRET_ACCESS_KEY`، `AWS_ENDPOINT_URL_S3`، `AWS_REGION`،
  `NEON_REALTIME_URL`، `NEON_REALTIME_SECRET`، `POLLINATIONS_API_KEY`، مع تحديث
  `CLOUDFLARE_ACCOUNT_ID`/`CLOUDFLARE_API_TOKEN`.

**الأدلة:**
- Worker version `f714ea40-9188-423a-b8f5-a226ce24d88b` (ثم تحديث الأسرار بعده).
- `GET /api/health` → 200 `{"ok":true,"db":true}`.
- `GET /api/admin/providers` → 401 `missing bearer token` (ليس 404).
- `GET /api/me` → 401.
- `GET https://smartboard-eg.pages.dev/api/health` → 200،
  و`/api/admin/providers` → 401، و`/app/admin/providers` → 200.
- نفس النتائج على `https://smartboardai.pages.dev`.

**الحدود:** لم يُختبر تسجيل دخول مالك حقيقي من المتصفح في هذه الجلسة (لا كلمة مرور).
المراجعة القانونية لشروط Workers AI/OpenRouter/Pollinations ما زالت مفتوحة؛
الاعتماد الحالي تشغيلي بناءً على قائمة المالك، وليس إغلاقاً لبوابة الإطلاق.

## ADR-043 — تهيئة مصادقة الإنتاج والنطاقات الموثوقة (2026-12-03)

**القرار:**
- نضع روابط Neon Auth/Realtime العامة في `.env.production` وقت البناء، لأنها ليست أسراراً
  ولا يجوز وضعها في `VITE_*` كقيم سرية. `.env.production` مستثنى صراحةً من `.gitignore`.
- النطاقات الموثوقة في Neon Auth تُضبط في `neon_auth.project_config.trusted_origins` عبر
  `pnpm auth:origins`، وتشمل Pages الإنتاجية والمعاينات وlocalhost وTauri.
- لا نستخدم `NEON_API_KEY` في التطبيق؛ السكربت يستخدم `DATABASE_URL` المحلي فقط.

**الأدلة:**
- قبل الإصلاح: صفحة `/login` عرضت «إعداد المصادقة غير مكتمل» ثم `Invalid origin`.
- بعد الإصلاح: لا تحذير تهيئة، ومحاولة بيانات خاطئة ترجع `Invalid email or password`.
- `pnpm auth:origins` يرجع قائمة النطاقات المحفوظة.

**الحدود:** لم يُختبر تسجيل دخول ناجح لحساب مالك حقيقي (لا كلمة مرور في البيئة)؛
الاختبار يثبت وصول الطلب إلى Neon Auth ورفضه للبيانات الخاطئة فقط.

## ADR-044 — staging بقاعدة منفصلة وWorker/Pages مستقلين (2026-12-03)

**القرار:**
- staging = قاعدة `smartboard_staging` داخل مشروع Neon نفسه، لأن `NEON_API_KEY` غير
  متاح في البيئة ولا يمكن إنشاء Branch عبر CLI/API. production يبقى `neondb`.
- Worker مستقل `smartboard-ai-api-staging` عبر `[env.staging]` في `wrangler-api.toml`،
  وPages مستقل `smartboard-ai-staging`، و`APP_ORIGIN` و`trusted_origins` يشملان نطاق staging.
- بيانات staging لا تُنسخ من production؛ قاعدة فارغة + migrations.

**الأدلة:**
- `GET /health` على staging → 200 `{"ok":true,"db":true}`.
- تسجيل حساب جديد من أصل staging ثم `GET /api/me` → 200 ومساحة `Staging E2E` (independent).
- `smartboard-ai-staging.pages.dev` → 200، و`/api/chat` → 410.

**الحدود:** Neon Auth وObject Storage مشتركان مع production. مستخدمو Auth عالميون،
والملفات في bucket واحد (لكن مفاتيحها تحت `orgId/`). العزل الكامل يحتاج مشروع Neon ثانياً
أو Branch، وهو قرار مالك ومفتاح `NEON_API_KEY`. لا نعتبر G-02 «عزلاً كاملاً»، بل
«قواعد بيانات منفصلة» كما ينص البند.

## ADR-045 — backup منطقي يدوي واسترجاع في قاعدة منفصلة (2026-12-03)

**القرار:**
- لا نفترض توفر `pg_dump` (غير مثبت، ولا صلاحية root). نستخدم عميل `pg` لقراءة كل جداول
  `public` إلى JSON، ثم استرجاعها بترتيب المفاتيح الأجنبية.
- نثبت الاسترجاع في قاعدة `smartboard_restore_test` منفصلة بعد تطبيق migrations،
  ونقارن أعداد الصفوف، ثم نحذف قاعدة الاختبار.
- rollback الكود عبر `wrangler rollback <version-id>` وPages rollback؛ لا rollback مخططات
  لأن migrations additive.

**الأدلة:**
- 13 جدولاً / 576 صفاً → استرجاع → كل الأعداد متطابقة (`mismatches: none`) → حذف ناجح.
- آخر نسخة Worker سليمة: `f714ea40-9188-423a-b8f5-a226ce24d88b`.

**الحدود:** النسخة يدوية وغير مجدولة، وتستثني `neon_auth` (خدمة مُدارة) وبيانات
Realtime. لا تنبيه عند فشلها. PITR من Neon يبقى طبقة إضافية.

## ADR-046 — إغلاق مسارات Gemini القديمة وحتمية mock في التطوير (2026-12-03)

**القرار:**
- `/api/chat` و`/api/tts` القديمان على Pages يعيدان 410 ولا يستدعيان أي مزود.
  المسار المدعوم هو Worker Hono `/api/v1/chat/stream` وTTS المتصفح.
- حذف `GEMINI_API_KEY` من Worker وPages، وحذف مفاتيح Pages غير المستخدمة
  (OpenRouter/Pollinations/Cloudflare) بعد انتقال كل المنطق إلى Worker.
- عند `AI_MOCK=1` خارج production، يُقدَّم mock أولاً في سلسلة المزودين،
  مع إبقاء المزودين الحقيقيين كـfallback. production لا يتأثر.

**الأدلة:**
- `curl /api/chat` و`/api/tts` على production وstaging → 410 `legacy_endpoint_removed`.
- `wrangler secret delete GEMINI_API_KEY` → success؛ `pages secret delete` للمفاتيح الخمسة → success.
- اختبار Vitest جديد: mock أولاً عند `AI_MOCK=1`، و`buildProviders` في production بلا mock.
- `pnpm verify` → 124 اختباراً + 13 E2E.

**الحدود:** كود `App.tsx`/`services/` القديم ما زال يستدعي `/api/chat` نظرياً، لكنه
غير مُقدَّم في التطبيق الإنتاجي (المدخل `index.tsx` → `src/app/App.tsx`). لم نحذف
الملفات القديمة احتراماً لقاعدة «لا حذف كود شغّال بدون موافقة»؛ عُطّل المسار فقط.

## ADR-047 — خطط وأرصدة بميزانية صفر: catalog في Postgres وledger ذري (2026-12-03)

**القرار:**
- الخطط بيانات في جدول `plans` (لا constants في الكود): `free` (0$، 20 AI/يوم، 50 MB)،
  `school` (49$، 30 مقعداً، 300 AI/يوم، 5 GB، 5000 اعتماد)، `center` (99$، 100 مقعد،
  20 GB، 20000 اعتماد)، `enterprise` (299$، 500 مقعد، 100 GB، 100000 اعتماد).
  الأسعار فرضيات بيعية وليست مدفوعات؛ لا بوابة دفع في هذه المرحلة.
- `org_billing` يحمل الخطة والحالة والمقاعد والرصيد. `null` في `credit_balance` يعني
  «غير محدود» للمؤسسات القديمة، وليس رصيداً صفرياً.
- `credit_ledger` append-only: كل خصم/استرداد/تعديل إداري يكتب صفاً بـ`delta` و
  `balance_after` و`reason` و`ref` و`created_by`. لا تحديث/حذف من `app_user`.
- الخصم داخل `billing_consume_credit` يقفل صف `org_billing` (`for update`) ويخصم ويكتب
  ledger في نفس المعاملة؛ الرفض عند نقص الرصيد لا يكتب شيئاً.
- كل طلب AI يخصم اعتماداً واحداً قبل حجز الحصة اليومية. إذا فشل الحجز (حد يومي/إيقاف)
  يُسترد الاعتماد. إذا فشل المزود بعد الحجز يبقى الخصم لأن المحاولة استهلكت مزوداً؛
  هذا قرار محاسبي قابل للتغيير عند إضافة تكلفة فعلية لكل مزود.
- `/api/admin/billing` محمي بـ`PLATFORM_ADMIN_EMAILS` وليس بدور المؤسسة؛
  `/api/orgs/:orgId/billing` محمي بـ`billing.read` (owner/admin فقط).
- لا دفع حقيقي ولا أكواد تفعيل بعد؛ التعديل الإداري اليدوي فقط. هذا يبقي المنتج
  ضمن «ميزانية صفر» ولا يخترع تكامل دفع غير مختبر.

**الحدود:**
- لا تجديد شهري تلقائي للاعتمادات؛ `monthly_credits` بيانات خطة فقط حتى يُنفّذ cron.
- لا فواتير/إيصالات/ضرائب. لا استرداد تلقائي عند فشل مزود بعد الحجز.
- لا يمكن تغيير خطة من واجهة المؤسسة نفسها؛ مالك المنصة فقط.
- `db/extra.sql` أصبح يتخطى دوال `neon_auth` إذا لم يوجد schema (مفيد لقاعدة staging
  المنفصلة التي لا تحتوي خدمة Auth). في production تبقى الدوال تُنشأ عادةً.

**الأدلة:**
- `ISOLATION PASS` مع 8 فحوص billing (رصيد 10 → خصم 3 → 7 → رفض 8 → استرداد 2 → 9،
  وعزل ledger بين مؤسستين، وقائمة المنصة تضم المؤسستين).
- `pnpm verify`: 128 اختبار وحدة، 15 E2E، build ناجح.
- API production: `GET /api/orgs/:id/billing` 200 بخطة free، و`GET /api/admin/billing`
  403 `platform_admin_required` لحساب غير إداري.

## ADR-048 — أكواد تفعيل مُهشّرة ودفع يدوي داخل Postgres (2026-11-27)

**القرار:** أكواد التفعيل تُولَّد في الـ Worker، ويُخزَّن SHA-256 للكود بعد تطبيع (حروف كبيرة،
إزالة `-` والمسافات)، مع آخر 4 أحرف فقط كتلميح. الاستبدال يتم في دالة `billing_redeem_code`
ذرّية: قفل صف الكود، منع الاستبدال المكرر للمؤسسة بقيد فريد، ثم تحديث الخطة والرصيد وledger
في معاملة واحدة. الدفع اليدوي يُسجَّل في `manual_payments` للتقارير فقط ولا يغيّر الرصيد تلقائياً.

**البدائل المرفوضة:** تخزين الكود الخام (تسريب قاعدة = أكواد صالحة)؛ التحقق في الـ Worker ثم
الكتابة في عدة طلبات (سباق)؛ بوابة دفع مدفوعة (خارج ميزانية الصفر).

**الحدود:** لا إرسال بريد تلقائي، لا استرداد، لا تحقق من التحويل البنكي. هذه إجراءات بشرية.

## ADR-049 — Atlas: MapLibre + OpenFreeMap مع مصدر قابل للتبديل (2026-11-27)

**القرار:** MapLibre GL JS (`BSD-3-Clause`) مع نمط OpenFreeMap الافتراضي
`https://tiles.openfreemap.org/styles/liberty`، ويمكن تغييره عبر `VITE_MAP_STYLE_URL`.
OpenFreeMap يعلن: الاستخدام التجاري مسموح، لا مفاتيح/حسابات، لا حد لعدد المشاهدات،
لكن **بلا SLA** ويمكن إيقاف الخدمة دون إشعار. بيانات OSM تحت ODbL وتتطلب الإسناد.

**حدود:** التحميل دون اتصال محدود بـ3,000 tile أو 50 MB لكل تنزيل، 4 طلبات متوازية،
وUser-Agent فريد. لا نستخدم التحميل الجماعي. عند توقف OpenFreeMap نبدّل النمط أو نستضيف
البلاطات (الكود مفتوح).

**المرجع:** https://openfreemap.org (آخر تحقق 2026-11-27).

## ADR-050 — Science Lab: 3Dmol.js + جدول دوري محلي، وPhET خارج الإصدار (2026-11-27)

**القرار:** عارض الجزيئات 3Dmol.js `3.0.0` (`BSD-3-Clause`) داخل المتصفح، وبيانات 118 عنصراً
مكتوبة في `src/science/elements.ts` (أسماء عربية ورموز وكتل). لا تُرسل بنية الجزيء إلى خادم.

**PhET:** لم يُدمج. موقعه يسمح بالاستخدام التعليمي لكن شروط الاستخدام التجاري وإعادة التوزيع
تحتاج مراجعة قانونية؛ لا نضع iframe تجارياً قبل ذلك. الرابط الخارجي فقط إن أضيف لاحقاً.

**الحدود:** لا محاكاة فيزيائية كاملة، لا حفظ لمساحات العمل، و3Dmol يستخدم `eval` داخلياً
(تحذير build)؛ يُحمَّل كحزمة منفصلة عند فتح الصفحة فقط.

## ADR-051 — لوحة `/admin` عبر دوال SECURITY DEFINER وRLS (2026-11-27)

**القرار:** كل قراءات/كتابات المنصة تمر عبر دوال `security definer` في `db/admin.sql`،
مع `search_path = public, pg_temp` و`app_user` بلا صلاحيات مباشرة على جداول الإدارة.
كل دالة إدارية تتحقق من `app.current_user_id` (من جلسة Hono) وتكتب `platform_audit`.
الـ Worker يتحقق من `PLATFORM_ADMIN_EMAILS`/`PLATFORM_ADMIN_USER_IDS` قبل الاستدعاء.

**البدائل المرفوضة:** منح `app_user` قراءة مباشرة لـ`activation_codes`/`platform_audit`؛
الاعتماد على إخفاء الرابط في الواجهة؛ Impersonation بجلسة كاملة (نستخدم معاينة قراءة فقط).

**الحدود:** المالك الأعلى صلاحية يمكنه تغيير أدوار أي مؤسسة؛ لا فصل صلاحيات بين مالكي المنصة
(كلهم في القائمة). الحماية النهائية هي قائمة البريد/المعرّف في إعدادات Worker.

## ADR-052 — إصلاحات إنتاج 2026-12-03: Workers AI، دفعات الوكيل، وMapLibre worker (2026-12-03)

**السياق:** على `https://smartboard-eg.pages.dev` فشل توليد الدرس برسالة «تعذّر توليد الدرس من
المزودين». سجل Worker أظهر `workers-ai#1.1: response is not valid JSON` و
`ai_quota_finish_failed: Cannot use a pool after calling end on the pool`. وبعد إصلاح AI ظهرت
السبورة فارغة رغم «طُبقت»، ثم فشل Atlas بـ `Worker failed to load`.

**القرارات:**
1. Workers AI يستخدم `complete()` (REST غير streaming) لأن مسار streaming في حسابنا يرجع
   أحداثاً لا تُطابق `response`/JSON؛ النموذج الافتراضي `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
   و`AI_MODEL` صار متغيراً صريحاً في `wrangler-api.toml`. OpenRouter/Pollinations يحتفظان بـstreaming.
2. إنهاء حجز الحصة يستخدم pool جديداً بعد انتهاء stream، لأن pool الطلب يُغلق في `waitUntil`.
3. `BoardPage` يحتفظ بـ`agentBatches[]` و`BoardEditor` يطبّق كل الدفعات المعلّقة في تحديث واحد؛
   هذا يمنع React batching من إسقاط الخطوات السريعة (كان آخر عنصر فقط يُطبّق).
4. Vite ينسخ `maplibre-gl-worker.mjs` إلى `dist/assets` بعد البناء، لأن MapLibre 6 يحل worker
   نسبياً إلى الـchunk المجزّأ؛ بدونه تظهر الخريطة فارغة مع خطأ worker.

**البدائل المرفوضة:** إبقاء streaming مع parser متسامح (يخفي رداً غير صالح)؛ إبطاء SSE صناعياً
لإجبار React على الرسم (هش)؛ استضافة worker من CDN خارجي (كسر CSP/الخصوصية).

**الحدود:** Workers AI أبطأ (6–10s) ويعطي تخطيطاً أبسط من OpenRouter؛ الأسهم قد تقطع النصوص.
هذا قيد جودة تخطيط يُعالج في المرحلة 2، وليس عطلاً في الحفظ. MapLibre worker يزيد `dist` ~544KB.

## ADR-053 — حساب المؤسس وصلاحية المنصة الكاملة (2026-12-03)

**القرار:** `yk445kauod@gmail.com` هو المالك/المؤسس وصاحب صلاحية المنصة الكاملة. أُنشئ الحساب
عبر `/signup` (بريد/كلمة مرور، 18+، موافقة على الشروط)، وأُضيف إلى
`PLATFORM_ADMIN_EMAILS` في `wrangler-api.toml` (production وstaging). التحقق يتم في
`shared/auth/platform.ts` بمقارنة البريد (case-insensitive) أو `PLATFORM_ADMIN_USER_IDS`.

**لماذا لا جدول `founder`:** لا يوجد جدول مستخدمين في Postgres؛ الهوية في Neon Auth، والصلاحية
في Worker env. إضافة دور «مؤسس» في DB كانت ستضيف مساراً ثانياً للصلاحية بلا حاجة.

**الحدود:** كل من في القائمة يملك صلاحية كاملة (لا فصل أدوار بين مالكي المنصة). كلمة المرور
غير محفوظة في الريبو أو docs؛ استخدم مدير كلمات مرور. تغيير القائمة يحتاج نشر Worker.


## ADR-054 — جودة درس الوكيل: تخطيط حتمي، منع المسح، وموبايل (2026-12-05)

**السياق:** بعد نشر المرحلة 1 ظهرت دروس وكيل سيئة: لوحة فارغة لأن سكربت الدرس انتهى بـ`clear`،
نصوص متراكبة لأن الموديل يضع إحداثيات متقاربة، أسهم تمر فوق النصوص، وتخطيط يتغير أثناء
الـstreaming لأن التطبيع كان يعتمد على عدد الخطوات الكلي. على الموبايل كان زر الوكيل مخفياً
داخل «المزيد»، ولوحة الوكيل تغطي السبورة.

**القرار:**
1. **التحقق قبل العرض:** `requireVisual` يرفض أي درس بلا `line/rect/ellipse/path/tool/sticky`،
   ويعيد المحاولة عند المزود (محاولتان) بدل قبول سبورة نصية.
2. **السبورة لا تُمسح:** `clear` من سكربت الدرس يُتجاهل، و`erase` مقيد بعناصر `ai-*` التي
   أنشأها الوكيل. مسح السبورة يبقى قرار المستخدم من أدواته.
3. **التخطيط في الكود:** `flowLayout` يبني عنواناً وبطاقات (حتى 7) على شبكة 3 أعمدة بصفوف
   متعرجة، بمواضع تعتمد على رقم الخطوة، وأسهم بين البطاقات، وإزالة تكرار العنوان. لا نثق
   في إحداثيات الموديل للتخطيط النهائي.
4. **منع التداخل:** `findFreeSpot` يعتبر النص/الـsticky/الأدوات فقط عوائق؛ المستطيلات
   والأسهم لا تدفع التسمية خارج بطاقتها. `avoidTextForLine` يحرّك الخط إن قطع نصاً.
5. **الملاءمة:** `fitToContent` يعمل بعد كل دفعة وكيل وعند تغيّر حجم المسرح (فتح اللوحة).
6. **الموبايل:** زر وكيل مباشر في شريط الأدوات السفلي، ولوحة بحد أقصى `62dvh`.

**البدائل المرفوضة:** الاعتماد على prompt فقط (الموديلات الصغيرة لا تلتزم)؛ تمرير مخرجات
الموديل إلى LLM ثانٍ للتنسيق (تكلفة/زمن وحصة)؛ إبقاء `clear` (يدمر السبورة)؛ إخفاء اللوحة
على الموبايل (يمنع الميزة الأساسية).

**الحدود:** البطاقات تخطيط تعليمي عام وليست رسماً حراً؛ الدروس التي تحتاج مخططاً علمياً
دقيقاً (Science Lab) تحتاج أدوات `tool` لاحقاً. تفاصيل البطاقة قد تكون جملة `say` عامة إذا
لم يعطِ الموديل نصاً مستقلاً. الصوت ما زال Web Speech API، وجودة النطق العربي تعتمد على
الأصوات المثبتة على جهاز المستخدم.


## ADR-055 — أسعار عامة بالجنيه المصري (2026-12-05)

**السياق:** الصفحة الرئيسية كانت تعرض «0 ريال» لمنتج مصري، وصفحة `/pricing` لم تكن موجودة
(404)، بينما قاعدة `plans` كانت تخزّن `school` بـ4,900 سنت دولار و`center` بـ9,900 دولار.
هذا يجعل السعر غير قابل للتحقق، ويخالف السوق المصري.

**القرار:**
1. النشر العام بالجنيه المصري: مجاني 0، المعلم 299/شهر، المدرسة 1,499/شهر، المؤسسة حسب الطلب.
2. السنوي = 10 أشهر: 2,990 للمعلم و14,990 للمدرسة، ويُفعّل يدوياً بكود 365 يوماً.
3. الكتالوج العام في `shared/billing/public-plans.ts`، ويُعكس في `plans` بـ`price_cents`
   بالقرش المصري (`pro` 29,900، `school` 149,900).
4. حدود الخطة المجانية المنشورة: 50 طلب AI يومياً، ملفا PDF يومياً، 50 MB تخزين سحابي، ومقعد واحد؛ وهي نفس قيم `plans` المفروضة في الـDB.
5. لا نعرض خصم إطلاق أو «Export packs» أو SSO قبل تنفيذها؛ الصفحة تعرض فقط ما هو موجود.

**البدائل المرفوضة:** إبقاء «0 ريال» (عملة خاطئة)، الأسعار بالدولار (صرف وتعميد شراء أصعب
للمعلم المصري)، إخفاء السعر (يثير الشك ويمنع المقارنة)، عرض خصم 30% غير قابل للتنفيذ.

**الحدود:** لا بوابة دفع ولا تجديد تلقائي؛ التفعيل يدوي بعد تأكيد الدفع. الأسعار لا تشمل
ضريبة أو رسوم تحويل. خطة `center` الداخلية غير معروضة. أي تغيير سعري لاحق يحتاج تعديل
الكتالوج والـDB معاً واختبار E2E.


## ADR-056 — إصلاحات مراجعة 2026-12-05: الحفظ، الدخول، والوكيل (2026-12-05)

**السياق:** مراجعة مستقلة على الإنتاج وجدت: بطاقة دخول مقطوعة على 390px، «Failed to fetch»
عند كلمة مرور خاطئة، شارة «محفوظ» قبل تثبيت نص المحرر، درس وكيل ثانٍ يُكدّس فوق الأول،
تعريف/مقدمة/خلاصة مفقودة في التخطيط، معرّف موديل ظاهر، وشريط أدوات مقطوع في 993px.

**القرار:**
1. **الحفظ الصادق:** `onEditingChange` يبلّغ `BoardPage` بوجود نص غير مثبت، فيصبح `saveState`
   `dirty` ويظهر «تغييرات غير محفوظة» ويمنع `beforeunload` الصامت. لا تُعرض «محفوظ» إلا بعد
   نجاح PATCH أو كتابة localStorage للضيف.
2. **أخطاء الدخول:** `authError()` يفرّق بين فشل الشبكة (`تعذّر الاتصال…`) وبيانات خاطئة
   (`البريد الإلكتروني أو كلمة المرور غير صحيحة`). لا نعرض رسائل fetch الإنجليزية.
3. **الوكيل لا يكدّس الدروس:** عند وجود أي عنصر على السبورة، يظهر تأكيد قبل بناء درس جديد؛
   «موافق» يمسح كل عناصر السبورة (`board.clear`) ثم يبني الدرس، و«إلغاء» يضيف فوقها.
   «أعد الرسم» يمسح كل العناصر ثم يرسم النسخة الجديدة.
4. **التخطيط يحفظ البنية:** `normalizeFlowLayout` يعالج كل الخطوات (بما فيها الأولى)، ويحتفظ
   بأول 3 وآخر 4 عند تجاوز 7 بطاقات، حتى لا تسقط المقدمة أو الخلاصة.
5. **إخفاء التفاصيل الداخلية:** واجهة المدرس تعرض زمن التوليد فقط، لا provider/model.
6. **شريط الأدوات:** تمرير أفقي بدل الالتفاف/القطع، مع `flex-shrink: 0` لكل زر.

**البدائل المرفوضة:** حفظ نص المحرر في كل ضغطة كأمر `BoardCommand` (يفخّم undo ويبطئ)،
استخدام `window.alert` لكل خطأ (يزعج)، حذف كل السبورة عند درس جديد (يدمر عمل المستخدم)،
الاعتماد على الموديل لإخفاء معرّفه (لا يضمن).

**الحدود:** لا يزال نص المحرر غير المثبت يُفقد إذا اختار المستخدم مغادرة الصفحة بعد التحذير؛
الحل الكامل يحتاج حفظ مسودة منفصل. لم يُختبر صوت/حركة على جهاز حقيقي، ولا بريد تحقق، ولا
دفع. جودة المحتوى تظل معتمدة على الموديل؛ الإصلاح يضمن البنية والتحقق لا صحة كل معلومة.


## ADR-057 — مراجعة الأدوار الأربعة، ملاءمة الموبايل، وطلب TTS/Gemini (2026-12-05)

**السياق:** اختبار إنتاجي بحسابات معلم/طالب/مؤسسة كشف ثلاث مشاكل: تسميات درس الوكيل تخرج
عن بطاقاتها عند استبدال درس قديم، السبورة على الموبايل تفتح بمقياس 100% وتُقطع، ونص واجهة
حذف الحساب يعرض `«deleted-user»` حرفياً. وفي الطلب الأخير: TTS «حقيقي» وGemini وGroq ومزود
keyless إضافي.

**القرار:**
1. **الاستبدال على أساس فارغ:** عند تأكيد مسح السبورة، يرسل `AgentPanel` نسخة
   `{...doc, elements: []}` إلى `opsToCommands` وإلى الخادم. السبب: `findFreeSpot` يرى نص
   الدرس القديم إن بقي في `doc`، فيدفع تسميات البطاقات الجديدة خارجها. أُضيف اختبار يحتوي
   التسميات داخل مستطيلاتها.
2. **ملاءمة أولية:** `BoardEditor` يلائم السبورة الفارغة/المحمّلة عند أول تحميل وعند تغيّر
   حجم النافذة، بدل الانتظار حتى فتح لوحة الوكيل. الموبايل يعرض اللوحة كاملة (النص صغير
   بطبيعتها الأفقية، والتكبير متاح).
3. **نص الحذف:** استُبدل `«deleted-user»` بـ«مستخدم محذوف» في `Settings.tsx` و`Legal.tsx`.
4. **TTS:** يبقى Web Speech API في المتصفح. لم نعلن TTS خادمياً؛ Piper يحتاج مراجعة رخصة
   الصوت وحجم النموذج، وGroq TTS يحتاج مفتاحاً ومراجعة شروط، وWorkers AI (MeloTTS/Aura)
   لا يغطي العربية بثقة.
5. **Gemini:** لم يُضف. قواعد المشروع تمنعه (ADR-014/ADR-046) لأن شروط API تمنع التطبيقات
   الموجّهة لمن هم أقل من 18. المفتاح المُلصق في المحادثة لم يُستخدم ولم يُكتب في أي ملف.
6. **Groq/keyless:** لا `GROQ_API_KEY` في البيئة، ولا أضيف مزوداً بلا مفتاح/شروط موثقة.
   OVHcloud وBlockRun وKilo وFree.ai موجودون كطبقات تطوير، وPollinations بمفتاح.

**البدائل المرفوضة:** تمرير `doc` القديم مع `board.clear` (يسبب الخلل)، ملاءمة عند كل تغيير
في العناصر (تقفز السبورة أثناء الرسم)، إضافة Gemini «مؤقتاً» في production (يخالف الشروط
والقواعد)، ادعاء TTS حقيقي بلا اختبار صوت عربي.

**الحدود:** جودة محتوى الوكيل تبقى متغيرة؛ ظهرت أخطاء «اللاسم»، و«3/8 → 1/2 لتر»، و«المرور»
بدل «التصريف». تحتاج مراجعة بشرية أو قواعد تحقق مصطلحي/وحدات. لم يُختبر قلم/جهاز فعلي،
ولا TTS عربي خادمي، ولا دعوة جماعية/قاعدة فصل. «1 مقعد» مع مالك وطالب يحتاج توضيحاً:
هل المقعد للمعلمين فقط أم لكل الأعضاء؟


## ADR-058 — إضافة Gemini بقرار المالك، وTTS keyless عربي (2026-12-05)

**السياق:** طلب المالك صراحةً إضافة **Gemini فقط** وتجاوز قاعدة المنع السابقة، وأمر بعدم إضافة
Groq، وطلب البحث عن مزود TTS مجاني keyless عربي/مصري ولو كان من وزارة الاتصالات.
المفاتيح لا تُكتب في الريبو؛ تُقرأ من بيئة Worker/Cloudflare secrets.

**القرار:**
1. **Gemini:** `api/ai/providers.ts` يضم محولاً مستقلاً (ليس OpenAI-compatible) يستخدم
   `POST /v1beta/models/{model}:generateContent` للطلب، و`streamGenerateContent?alt=sse` للبث،
   مع `systemInstruction` و`contents` (تحويل `assistant` إلى `model`) و
   `generationConfig.responseMimeType=application/json`. الموديل الافتراضي `gemini-2.5-flash`
   وقابل للتغيير بـ`GEMINI_MODEL`. المفتاح `GEMINI_API_KEY` في Cloudflare secrets فقط،
   و`AI_APPROVED_PROVIDERS` يضم `gemini` في production وstaging. **هذا تجاوز موثّق لقاعدة
   المنع بناءً على طلب المالك، وليس استنتاجاً من الفريق.**
2. **TTS keyless:** `src/ai/tts.ts` يغلّف TextToSpeechH (`https://www.texttospeechh.com/api/generate`)
   بلا مفتاح. الصوت الافتراضي `ar-SA-ZariyahNeural` (MSA) و`en-US-JennyNeural` للإنجليزية.
   `src/ai/speech.ts` يشغّل السحابة أولاً، ويسلسل الطلبات، ويعود إلى Web Speech عند أي فشل.
3. **BelMasry (وزارة الاتصالات):** تم التحقق من أنه مجاني للأفراد والمؤسسات والمطورين ويدعم
   ECA/MSA وTTS، لكنه يتطلب تسجيل دخول Keycloak (`identity.aic.gov.eg`) وليس keyless؛
   لم يُدمج. يمكن إضافته لاحقاً إذا وافق المالك على حساب/مفتاح.

**شروط المزودين (مراجعة 2026-12-05):**

| المزود | الرابط | تجاري | أقل من 18 | التدريب/البيانات | القرار |
|---|---|---|---|---|---|
| Gemini API | https://ai.google.dev/gemini-api/terms | وفق شروط Google | **ممنوع** للتطبيقات الموجّهة لهم | الطبقة المجانية قد تُستخدم لتحسين المنتجات | أُضيف بقرار المالك؛ لا بيانات طلاب حقيقية قبل مراجعة قانونية |
| TextToSpeechH | https://www.texttospeechh.com/terms | **نعم** صراحةً للملفات المولدة | غير مذكور | النص يُرسل للخدمة؛ راجع https://www.texttospeechh.com/privacy-policy | keyless مع بديل المتصفح؛ endpoint غير رسمي بلا SLA |
| BelMasry (MCIT/AIC) | https://belmasry.aic.gov.eg | مجاني للأفراد/المؤسسات/المطورين | غير محدد في صفحة الإطلاق | خدمة سيادية؛ راجع شروطها | لم يُدمج لأنه ليس keyless |

**الأدلة:** `pnpm test` = **145/145** (منها اختبارا Gemini و4 لـTTS)؛ اختبار حي Gemini
`provider=gemini chars=81` وبث `chunks=2`؛ TTS من أصل الإنتاج: 200، MP3 **3.7s**،
`canPlayType=probably`.

**البدائل المرفوضة:** Groq (بطلب المالك)؛ BelMasry بلا حساب (غير متاح)؛ Workers AI TTS
(MeloTTS/Aura لا يغطي العربية بثقة)؛ Piper (حجم/رخصة)؛ إخفاء تحذير أقل من 18.

**الحدود:** Gemini قد يرفض المحتوى أو يعيد JSON غير صالح (الراوتر يعيد المحاولة ثم يسقط
لمزود آخر). TextToSpeechH قد يتوقف أو يغيّر الـendpoint؛ عندها يعود المتصفح لصوته المحلي.
لا يوجد TTS مصري بلهجة قاهرية keyless موثوق؛ الصوت الحالي MSA. أي استخدام مع طلاب حقيقيين
يحتاج مراجعة قانونية وموافقة ولي أمر.

## ADR-059 — إلغاء تخطيط البطاقات، قوالب رسم تعليمية، ومراجع المنافسة (2026-12-06)

**السياق:** تقييم المالك للإنتاج كان قاسياً: دروس الوكيل خرجت «نصوص وشخبطة» وبطاقات
مستطيلة، وواجهة الموبايل سيئة. السبب المباشر أن `normalizeFlowLayout` كان يحوّل كل خطوة
إلى بطاقة (مستطيل + عنوان + سطر) ويرمي `line/ellipse/path` القادمة من الموديل. طلب المالك
أيضاً بناء منتج ينافس Miro وClaude Whiteboard والاستفادة من `learnharness` كمرجع.

**القرار:**
1. **حذف التخطيط المفروض:** أُزيل `normalizeFlowLayout` وخيار `flowLayout` من `opsToCommands`.
   كل عملية رسم يخرجها الموديل تصل إلى السبورة بعد التحقق، مع `findFreeSpot` ومنع الأسهم
   التي تقطع النص. هذا يعيد الرسم الحر ويجعل القوالب هي الضامن للجودة.
2. **قوالب رسم حتمية:** `shared/ai/visuals.ts` يطابق سبعة موضوعات شائعة (كسور، دورة الماء،
   بناء ضوئي، خلية، هندسة، مجموعة شمسية، حالات المادة) ويستبدل `ops` الضعيفة برسم حقيقي،
   مع الاحتفاظ بـ`say` من الموديل. القوالب مكتوبة من الصفر داخل الريبو.
3. **برومبت diagram-first:** يمنع استخدام المستطيل كخلفية نص، ويطلب رسماً لكل خطوة، ويطلب
   تمريناً/سؤالاً في النهاية.
4. **موبايل:** لوحة الوكيل bottom sheet على الشاشات الصغيرة، وpinch-to-zoom بإصبعين.
5. **المراجع:** `whiteboard-ai-tutor` (MIT) و`kamiazya/whiteboard` (Apache-2.0) للقراءة
   والمفاهيم. `amosblomqvist/learnharness` **AGPL-3.0**: لم يُنسخ منه أي كود؛ استُخدمت
   مفاهيمه التربوية فقط (قياس → خطة → تعليم → تدريب) لأن AGPL لا يناسب توزيع SaaS مغلق.
   التفاصيل في `docs/COMPETITIVE_ROADMAP.md`.

**البدائل المرفوضة:** إصلاح البطاقات بصرياً فقط (يبقي النص هو المنتج)، نسخ كود LearnHarness
(رخصة AGPL)، إضافة مزود/ميزة جديدة قبل إصلاح الجودة، إجبار كل درس على قالب واحد (يفقد
مرونة الموديل للموضوعات غير المغطاة).

**الحدود:** القوالب تغطي سبعة موضوعات فقط؛ الموضوعات الأخرى تعتمد على الموديل والبرومبت
ولا توجد بعد بوابة تمنع بطاقات النص في كل الحالات. لم تُختبر القوالب مع موديل حقيقي في
هذه الجلسة (اختُبرت بالكود ووثائق السبورة)؛ pinch-to-zoom يحتاج جهاز لمس حقيقياً.

## ADR-060 — جلسة دخول ثابتة: تجديد JWT قبل الانتهاء (2026-12-06)

**السياق:** شكوى المالك أن الجلسة تنتهي بسرعة بعد تسجيل الدخول. Neon Auth يصدر **JWT
لمدة 15 دقيقة**، بينما جلسة الكوكي نفسها تنتهي بعد 7 أيام خمول (Managed Better Auth لا
يسمح بتغيير المدة). التطبيق كان يقرأ `/token` مرة عند التحميل فقط؛ بعد 15 دقيقة يصبح
التوكن منتهياً وترفض الـ API الطلبات بـ401، فيسجّل الخروج.

**القرار:**
1. `src/app/session.ts` يقرأ `exp` من JWT ويحسب التجديد قبل 60 ثانية، بحد أدنى 5 ثوان.
2. `AuthProvider` يجدول تجديداً عند كل توكن، ويجدّد عند `visibilitychange`/`focus` إذا
   كان التوكن قريباً من الانتهاء.
3. `apiFetch` يجدّد مرة واحدة عند 401 ثم يعيد الطلب بالتوكن الجديد؛ لا حلقة تجديد.
4. تحديث التوكن لا يعيد تحميل السبورة المفتوحة: `BoardPage` يعتمد على `authKey`
   (دخول/خروج) لا على قيمة التوكن.
5. لا تغيير في مدة جلسة Neon (7 أيام خمول)؛ هذا حد المنصة الموثق.

**الدليل:** Playwright clock: تسجيل حساب جديد → طلب `/token` واحد → تقديم الساعة 16 دقيقة
→ طلب `/token` ثانٍ → الانتقال إلى `/app/settings` ما زال مسجلاً؛ ثم حُذف حساب الاختبار.
`pnpm test` يضم اختبارات `jwtExpiresAt`/`refreshDelay` و401 retry.

**الحدود:** لو انتهت جلسة الكوكي نفسها (7 أيام خمول) أو أُبطلت من الخادم، لا يمكن التجديد
وسيُطلب تسجيل الدخول. لا يوجد «تذكرني 30 يوماً» لأن Managed Neon Auth لا يسمح بتغيير
مدة الجلسة.

## ADR-061 — Mermaid وLaTeX كصور داخل المتصفح + طابور رسم لحظي (2026-12-06)

**السياق:** طلب المالك دعم Mermaid وLaTeX والعديد من المكتبات والمرئيات، وأن يرسم الوكيل
على السبورة في الوقت الحقيقي. الـ Worker المجاني لا يملك DOM ولا يمكنه تشغيل Mermaid أو
KaTeX، والمعالجة الثقيلة ممنوعة (10ms CPU). السبورة كانت تعرض `ImageElement` كمربع placeholder
فقط، فلا يمكن إضافة أي ناتج مكتبة.

**القرار:**
1. **العرض في المتصفح فقط:** `src/board/diagrams.ts` يحمّل Mermaid وKaTeX ديناميكياً،
   وينتج SVG data URL أو PNG data URL. لا يُرسل الكود إلى أي خدمة خارجية، ولا يُنفّذ
   JavaScript من المستخدم: Mermaid بـ`securityLevel: 'strict'`، وKaTeX بـ`trust: false`.
2. **الصور عناصر سبورة من الدرجة الأولى:** `BoardImage` يحمّل `ImageElement.src` ويعرضه
   داخل Konva؛ يمكن تحديده/سحبه/نسخه مثل أي عنصر. كل إضافة تمر عبر `element.add`.
3. **بروتوكول الوكيل:** `mermaid` و`latex` ops مع Zod، ضمن `requireVisual`، لكن
   `opsToCommands` يتجاهلهما؛ `AgentPanel` يرسمهما بعد انتهاء البث ويضيف الصور.
   هذا يحافظ على قاعدة «كل تغيير BoardCommand واحد» ولا يثق في كود الموديل.
4. **الرسم اللحظي:** `applyLive` يطبّق أوامر الخطوة واحداً واحداً كل 90ms، مع فحص
   `stoppedRef` لإيقاف الطابور عند زر الإيقاف. هذا ليس interpolating للخطوط بعد.
5. **التراخيص:** Mermaid MIT، KaTeX MIT، html-to-image MIT. لا اشتراك ولا مفتاح ولا
   خدمة مدفوعة. الحدود: حجم data URL ≤4MB لكل صورة، وMermaid/KaTeX chunks تُحمّل عند الطلب.
6. **البدائل المرفوضة:** تشغيل Mermaid في Worker (لا DOM)، استخدام خدمة render خارجية
   (خصوصية وحدود غير واضحة)، تحويل النص إلى صورة على الخادم (CPU/حزمة)، إضافة Charts
   جديدة قبل اختبار Mermaid/LaTeX.

**الحدود:** الصور الناتجة لا تُحرَّر كنص؛ إعادة التوليد تتطلب حذف الصورة وإضافة مخطط جديد.
Mermaid ثقيل (~696KB chunk أساسي + chunks فرعية) ولا يُحمّل إلا عند الحاجة. `latex`/`mermaid`
تظهر بعد انتهاء البث وليس أثناءه. `applyLive` لم يُختبر مع موديل حقيقي في هذه الجلسة.

**الدليل:** `pnpm typecheck`/`lint`/`build` ناجحة؛ `pnpm test` 151/151؛ `pnpm e2e` 14 ناجح
و8 متخطى. Mermaid SVG 21,621 حرفاً؛ LaTeX PNG 22,086 حرفاً. اللقطات في `docs/evidence/`.

## ADR-062 — الموبايل immersive، صوت عربي هادئ، وعدم استبدال رسم الموديل (2026-12-06)

**السياق:** المالك رفض واجهة الهاتف وصوت TTS العربي العميق، وقال إن الرسوم والشرح
والمحتوى ضعيفة. تبيّن أن `applyVisualTemplate` كان يستبدل **كل** درس مطابق بقالب ثابت،
وأن صوت المتصفح الافتراضي قد يكون ذكراً عميقاً لأن `getVoices()` يعود فارغاً في أول نداء.

**القرار:**
1. **Immersive board:** مسار `/app/boards/:id` يخفي هيدر التطبيق وشريط التنقل السفلي،
   ويستخدم `100dvh`. التنقل في بقية الصفحات صفان `grid-cols-4`.
2. **Fit board on phones:** أقل من 640px تُلاءم اللوحة كاملة عند الفتح، لا محتوى متفرق
   قد يُقص. زر «ملاءمة» يظل ملاءمة المحتوى.
3. **Voice:** `ar-EG-SalmaNeural` (أنثى مصرية) للـkeyless TTS، و`pickArabicVoice` يفضّل
   الأصوات العربية النسائية المعروفة، وينتظر `voiceschanged`، ويستخدم pitch 1.12 وrate 0.9.
4. **Content:** `templateStepAt` لا يستبدل خطوة فيها line/ellipse/path/tool/mermaid/latex.
   القالب safety net للخطوات النصية/البطاقات فقط. لا قطع للبث عند طول القالب.
5. **Security/billing:** `GET /members` لمديري الأعضاء فقط؛ و`POST /members` يفرض
   `billing.seats`/`plan.maxSeats`. أزرار الكتابة/الحذف/الرفع تُخفى عن الطالب.

**البدائل المرفوضة:** إخفاء المشكلة بتغيير CSS فقط (الصوت والمحتوى يبقيان)، إبقاء القوالب
تستبدل كل درس (يقتل تنوع الموديل)، استخدام صوت ذكر «أهدأ» (المشكلة في النوع والعمق)،
السماح بعضوية بلا حد مقاعد (يضرب التسعير).

**الحدود:** جودة الصوت النهائية تعتمد على EdgeProvider أو صوت الجهاز؛ لم تُسمع على جهاز
حقيقي. القوالب تغطي 7 موضوعات فقط. `billing_snapshot` غير متاح في قاعدة قديمة => يُتجاوز
فحص المقاعد بدل تعطيل الإضافة.

**تحديث (2026-12-05):** بعد اختبار إنتاج، صُغّرت لوحة الوكيل إلى `62dvh` (كانت `82dvh`)
لأنها كانت تغطي السبورة، وأصبح الشرط «رسم غني» لا يشمل خطاً واحداً؛ بطاقة + سهم = بطاقة،
فتُستبدل بقالب حقيقي. الدليل: `docs/STATE.md` قسم 3.2e وPR #66.


## ADR-063 — إلغاء بروتوكول whiteboard-ai-tutor والاعتماد على المحرك القديم (2026-12-06)

**السياق:** المالك قال صراحةً «الغي بروتوكول الai-whiteboard-tutor، خلي محركنا القديم أفضل
وطوّره». كان `components/ProtocolBoard.tsx` + `src/protocol/` محركاً منفصلاً (SVG player)
يدخل من `/legacy?protocol=1`، بينما المنتج الفعلي يستخدم `shared/ai/protocol.ts` +
`opsToCommands` + Konva. وجود محركين زاد الالتباس وحجم الصيانة، ولم يحل مشكلة الموبايل.

**القرار:**
1. حُذف `ProtocolBoard` وزر «استوديو البروتوكول» ومدخل `?protocol=1` من `App.tsx`/`TopBar`.
2. حُذف `src/protocol` من مسار المنتج. بقي للـD1 worker القديم غير المنشور فقط تحت
   `worker/src/protocol`، مع تحديث الاستيرادات و`tsconfig`؛ لا يستخدمه أي route إنتاجي.
3. المحرك المعتمد: `shared/ai/protocol.ts` (Zod، 1600×900) + `opsToCommands` +
   `BoardCommand` + `BoardEditor` (Konva). لا نضيف محرك سبورة ثانياً.
4. تحسين الموبايل داخل المحرك القديم: بعد كل دفعة وكيل، تُملّأ **آخر خطوة** لا الصفحة
   كلها، مع debounce 450ms، فيصبح نص الخطوة قابلاً للقراءة؛ زر «المدرس الذكي» العائم
   يظهر على الهاتف، ولوحة الوكيل تبقى `62dvh`.

**البدائل المرفوضة:** إبقاء المحركين (تعقيد)، حذف `worker/` القديم (قرار منفصل؛ لم يُطلب)،
الاعتماد على fit الصفحة فقط (نص صغير)، تغيير إحداثيات اللوحة (يكسر الحفظ والتصدير).

**الحدود:** لا توجد بعد إعادة تخطيط عمودية كاملة لكل درس؛ التركيز التلقائي يحسّن القراءة
لكن المستخدم قد يحتاج سحباً/تصغيراً. `worker/src/protocol` أرشيف للـD1 غير المنشور.

## ADR-064 — توزيع Android APK عالمي بأربع معماريات (2026-12-06)

**السياق:** المالك طلب نسخة release APK تعمل على أجهزة كثيرة، بما فيها أجهزة Android
بمعالج 32-bit. المشروع يستخدم Tauri 2 وWebView، والبناء الحالي كان debug arm64 فقط.

**القرار:**
1. بناء APK **عالمي واحد** بأربع معماريات: `arm64-v8a`، `armeabi-v7a` (32-bit ARM)،
   `x86` (32-bit)، `x86_64`. هذا يغطي هواتف 32/64-bit وأجهزة x86 والمحاكيات.
2. `minSdk 24` (Android 7+) و`targetSdk 37`، دون Google Play.
3. التوقيع: مفتاح release محلي خارج Git، وAPK المنشور موقّع v2/v3. CI يقبل keystore
   base64 عبر Secrets، ويولّد مفتاحاً مؤقتاً عند غيابها (لا يصلح للتحديثات المستقبلية).
4. النشر عبر GitHub Actions عند tag `android-v*`، مع artifact وRelease وSHA-256.
5. إصلاح `android-actions/setup-android@v3` باستخدام SDK الموجود و`sdkmanager` مباشرة.

**البدائل المرفوضة:** APK debug فقط (ليس release)، arm64 فقط (لا يدعم 32-bit)،
حفظ keystore في Git (خطر أمني)، Google Play (حساب مدفوع/مراجعة، خارج الميزانية).

**الحدود:** لم يُثبّت APK على جهاز فعلي في هذه الجلسة؛ التحقق ثابت (ABIs/Manifest/توقيع).
APK عالمي ~79MiB. يلزم اختبار جهاز 32-bit و64-bit وإضافة أسرار توقيع ثابتة.


## ADR-065 — الهاتف: إيماءات صريحة وقراءة بالعرض (2026-11-27)

**السياق:** اختبار CDP أثبت أن أول pinch بالقلم الافتراضي يرسم 41–51 نقطة بدل التكبير، وأن `المزيد` يخرج من الشاشة عند 360/320px، وأن fit الصفحة يجعل نص 24px يُعرض بـ4–6px.

**القرار:**
1. عند بدء pinch يُلغى الـdraft وتُمسح حالة الممحاة، وتُتجاهل أحداث المؤشر غير الأساسية وأثناء pinch.
2. حد التكبير 0.15–3، وحد التمرير يبقي 25% من اللوحة مرئية.
3. fit الأولي على الهاتف يعتمد عرض المحتوى بحد أدنى 0.45، لا تصغير الصفحة 16:9.
4. شريط الأدوات السفلي grid من 5 أعمدة (بلا scroll أفقي)، وشريط الديسكتوب يلتف في الوضع الأفقي.
5. المحررات تُقاس بالشاشة بحد أدنى 160×96 وخط 14px.
6. fit الأولي يُنفّذ مرة واحدة؛ resize يحافظ على نقطة المركز بدل إعادة fit.

**البدائل المرفوضة:** إبقاء fit الصفحة (نص غير مقروء)، إخفاء أدوات في قوائم أعمق (وصول أسوأ)، الاعتماد على `toBeVisible()` في E2E (لا يكشف الخروج من الشاشة).

**الحدود:** لم يُختبر على جهاز لمس فعلي؛ الاختبار عبر Playwright/CDP. لوحة الوكيل ما زالت overlay ولا تعيد تخطيط السبورة عمودياً.

## ADR-066 — خصوصية المزودين المجانيين + استرداد الرصيد (2026-11-27)

**السياق:** كل مزود مجاني/keyless كان `contextPolicy:'full'`، و`buildLessonMessages` كان يضع مصادر العميل داخل system prompt، وفشل التوليد كان يخصم الرصيد ويستهلك الحصة اليومية.

**القرار:**
1. OVH/BlockRun/Free.ai/Kilo/OpenRouter/Pollinations = `prompt-only`؛ لا boardSummary ولا pdfText ولا doc.
2. مصادر العميل تُعرض في رسالة user فقط بعد سياج «بيانات غير موثوقة»، والعنوان يُنظّف والرابط http(s) فقط.
3. `providerFetch` مهلة 20s قابلة للتصنيف `timeout` وإعادة المحاولة.
4. فشل التوليد: `releaseAiQuota` + `refundOrgCredit`؛ النجاح فقط `finishAiQuota`.
5. عند غياب مصادر العميل، يُجرى بحث Wikipedia تلقائياً (فشله غير قاتل).

**البدائل المرفوضة:** إرسال السياق كاملاً للمزودين المجانيين (تسريب بيانات طلاب)، ترك الرصيد يُخصم عند الفشل (إحراق حصة المدرسة أثناء انقطاع مزود)، الاعتماد على مصادر العميل كتعليمات system (prompt injection).

**الحدود:** TTS ما زال مباشراً من المتصفح إلى مزود غير رسمي؛ لا proxy/rate limit على الخادم. لم تُختبر حالات 429/5xx/timeout ضد مزودين حقيقيين في هذه الجلسة.

## ADR-067 — `data/periodic.ts` مصدر الحقيقة للجدول الدوري (2026-11-27)

**السياق:** `src/science/elements.ts` كان 118 عنصراً بلا إحداثيات، و`ScienceLabPage` يرسمها بالترتيب في 18 عموداً، فيظهر He في العمود 2 وO في 8. البيانات الصحيحة (r/c/كتلة/اسم عربي) موجودة في `data/periodic.ts` وكانت غير مستخدمة.

**القرار:** العرض يستهلك `data/periodic.ts` مع `style={{gridRow, gridColumn}}`؛ `src/science/elements.ts` يبقى للتوافق لكنه ليس مصدر العرض. 3Dmol يُنشأ مرة واحدة ويُعاد استخدامه.

**الحدود:** لا PhET (شروط تجارية غير محسومة). لم يُختبر الجدول/3Dmol بصرياً في E2E مصادق هذه الجلسة (بدون حساب).

## ADR-068 — عزل السبورات والتحقق من البريد والمقاعد (2026-11-27)

**السياق:** أي طالب يستطيع PATCH أي سبورة في المؤسسة، وJWT غير مؤكد البريد يحصل على وصول كامل، وحد المقاعد كان read-then-insert.

**القرار:**
1. الطالب يعدّل سبورته فقط؛ ولا يقرأ سبورة معلم إلا بتوكن `board_shares` صالح (مؤسسة/سبورة/انتهاء/إلغاء). Live يستخدم نفس الفحص.
2. `requireAuth` يرفض `email_verified:false` لكل المسارات عدا `/api/me`.
3. `addMember(maxSeats)` يعدّ المقاعد تحت `pg_advisory_xact_lock` لكل مؤسسة.
4. `baseUrl` للمزود يرفض localhost/private/link-local/`::1` لمنع SSRF.
5. rate limit للـAI يُفتح بمفتاح user id وليس IP فقط.

**الحدود:** RLS isolation صار يُشغّل بـ`DATABASE_URL` ويمر (`ISOLATION PASS`)؛ لكن `pnpm verify` في CI قد يتخطاه إن لم يُضبط السر. Impersonation غير منفذ، والتحقق القانوني من هوية الولي غير منفذ.

## ADR-069 — TTS عبر Worker وروابط مشاركة Live (2026-11-27)

**السياق:** TTS كان ينادي `texttospeechh.com` مباشرة من المتصفح، وكل طالب في المؤسسة كان يستطيع قراءة أي سبورة معلم. المالك طلب المشاركة ووافق على الدمج.

**القرار:**
1. `POST /api/orgs/:orgId/tts` مسار مصادق (`board.read`، 20/دقيقة، نص ≤800) ينادي المزود من الخادم ويعيد `audio/mpeg`. الواجهة تستخدمه عند وجود جلسة؛ الضيف/الفشل يستخدم Web Speech.
2. `board_shares` يحفظ SHA-256 لتوكن عشوائي 32 بايت، مع `org_id`/`board_id`/`expires_at`/`revoked_at`. `assertBoardRead` يرفض أي قراءة طالب لسبورة معلم بلا توكن صالح. `LivePanel` ينشئ رابطاً عند الفتح (7 أيام) ويلغي الروابط السابقة.
3. `user_consents` + `ConsentGate` يحفظان إقرار العمر/الولي ويمنعان المتابعة قبل الإقرار.

**لماذا:** إخفاء مزود TTS غير الرسمي عن المتصفح وتقليل إساءة الاستخدام، ومنع تسريب سبورة معلم لمجرد كونه في نفس المؤسسة، وتحويل موافقة ولي الأمر من checkbox عابر إلى سجل قابل للتدقيق.

**الحدود:** المزود upstream غير رسمي وبلا SLA؛ الرابط للمشاهدة الحية فقط وليس snapshot؛ لا تحقق من بريد الولي؛ `LivePanel` يلغي الرابط السابق عند إنشاء جديد. لا تُدخل هذه الميزات production قبل مراجعة الشروط والخصوصية.

## ADR-070 — تعطيل Gemini في نشر الإنتاج (2026-11-27)

**السياق:** ADR-058 أضاف Gemini بقرار المالك السابق، لكن قواعد المشروع الحالية تمنع إضافته لأن شروط Google API تمنع التطبيقات الموجّهة لمن هم أقل من 18. `wrangler-api.toml` كان لا يزال يضع `gemini` في `AI_APPROVED_PROVIDERS` و`GEMINI_ENABLED=1`.

**القرار:** أُزيل `gemini` من قائمة المزودين المعتمدين في production وstaging، و`GEMINI_ENABLED=0`. كود المحول يبقى للتاريخ فقط ولا يُختار من الراوتر. لا يُضاف مفتاح Gemini إلى Cloudflare.

**الحدود:** إن أُعيد تفعيله لاحقاً فيجب تغيير هذا القرار صراحةً ومراجعة الشروط. لا يوجد اختبار حي لغياب Gemini بعد التعطيل، لكن قائمة السماح والراوتر يمنعان اختياره.

## ADR-071 — الوكيل يرى العنصر المحدد، والإجابة لا تُرسم (2026-11-27)

**السياق:** كان الوكيل يرى ملخصاً لنصوص السبورة فقط، ولا يعرف أي عنصر حدده المدرس؛ ونتيجة لذلك كانت أوامر «عدّل هذا» أو «امسح المحدد» بلا سياق. وكان قالب الكسور يرسم البيتزا كلها صفراء ثم يعرض `3/5` بجانب سؤال «اكتب الكسر بنفسك».

**القرار:**
1. `BoardEditor` يبلّغ `BoardPage` بالعنصر المحدد، و`AgentPanel` يضيف سطراً إلى `boardSummary` يحمل `id` والنوع والإحداثيات والنص، ويظهر شريط «المحدد — سياق للوكيل».
2. تعليمات النظام تسمح للوكيل بـ`erase` لمعرّف العنصر المحدد ثم إعادة رسم البديل، مع منع لمس عناصر ليست `ai-*`.
3. قالب الكسور يستخدم بيتزا مربعة بأربعة أرباع، ربع واحد فقط ملوّن، ويستبدل الإجابة المكتوبة بعلامة «؟»؛ الإجابة تبقى في `say`.

**لماذا:** سياق التحديد هو الفرق بين «ارسم درساً» و«عدّل ما أمامي»؛ وإظهار الإجابة على السبورة يفسد التمرين. هذا لا يغيّر عقد `BoardCommand` ولا يمنح الوكيل صلاحية جديدة خارج `erase`.

**الحدود:** الوكيل لا يملك `element.replace` مباشراً؛ التعديل = حذف + إضافة، وقد يتغيّر `id`. لا يوجد اختبار E2E مصادق للتحديد في هذه الجلسة؛ الاختبارات الحالية تغطي العقد والقالب.

## ADR-072 — أوضاع المدرس الكامل (2026-11-27)

**السياق:** الوكيل كان ينتج «درساً» واحداً فقط؛ طلب المالك مدرساً كاملاً يشرح، يكمل، ويولّد امتحانات وأسئلة وواجبات، ويبني الدرس من PDF أو بحث.

**القرار:**
1. `LessonMode = lesson | continue | exam | questions | homework` في `shared/ai/prompt.ts`، ويُمرّر في `POST /ai/lesson` و`/ai/lesson/stream` بعد `z.enum`.
2. لكل وضع تعليمات نظام مختلفة: `continue` يقرأ `boardSummary` ويكمل؛ `exam/questions/homework` تمنع رسم الإجابة على السبورة وتطلب مخرجات قابلة للتحقق.
3. PDF يبقى في المتصفح؛ يُرسل النص فقط بعد قصّه عند 16,000 حرف ووسم الصفحات. لا يُرفع الملف الخام.

**البدائل المرفوضة:** أوضاع منفصلة بعقود مختلفة (تكرار التحقق)، أو توليد الامتحان في المتصفح (جودة أقل ولا مصادر).

**الحدود:** جودة كل وضع تعتمد على المزود المتاح؛ لم يُختبر كل وضع ضد موديل حي في هذه الجلسة.

## ADR-073 — قاعدة معرفة لكل مؤسسة (RAG) مع pgvector (2026-11-27)

**السياق:** المدرس الذكي يحتاج محتوى المؤسسة (كتب، مذكرات، أوراق عمل) لا مجرد PDF لحظي. المطلوب: كل مؤسسة ترفع مستنداتها، والوكيل يسترجع منها، مع حدود وعزل.

**القرار:**
1. **الاستخراج في المتصفح:** `pdf.js` لـPDF و`mammoth` (MIT) لـDOCX و`File.text()` للنص. لا يُرفع الملف الخام إلى الخادم؛ يُرسل النص فقط.
2. **التخزين:** جدولان `knowledge_documents` و`knowledge_chunks` في Neon Postgres. المتجهات `vector(1024)` مع فهرس HNSW `vector_cosine_ops`، وRLS مفروضة على `app.current_org_id`، وكل استعلام يمر عبر `withOrg`.
3. **التضمين:** `@cf/baai/bge-m3` عبر Workers AI (1024 بعداً، متعدد اللغات، مناسب للعربية). الحصة المجانية 10,000 Neurons/يوم؛ عند نفادها يفشل الرفع/الاسترجاع ولا تتأثر السبورة. موديل BGE-M3 من BAAI برخصة MIT، وحدوده وحدود Cloudflare موثقة في:
   - https://developers.cloudflare.com/workers-ai/models/bge-m3/
   - https://developers.cloudflare.com/workers-ai/platform/pricing/
   - https://huggingface.co/BAAI/bge-m3
   - https://www.cloudflare.com/privacypolicy/
   لا تُدخل production نهائياً قبل مراجعة شروط Cloudflare الحالية وبيانات الطلاب؛ هذه مراجعة بشرية مطلوبة.
4. **التقطيع:** 1200 حرفاً/مقطع، تراكب 150، 120 مقطعاً/مستند. النص الأطول من 144,000 حرف يُرفض (`document_too_large`) بدل اقتطاعه بصمت.
5. **الاسترجاع:** تضمين سؤال الدرس، أفضل 6 مقاطع، حقنها في رسالة user بعد سياج «بيانات غير موثوقة». الفشل غير قاتل؛ ولا يُستدعى التضمين إذا لم توجد مستندات.
6. **الحدود:** 5 رفع/دقيقة لكل مستخدم، 200 مستند/مؤسسة. الحدود الحالية per-isolate لمسار الرفع؛ الحصة اليومية للـAI تبقى على مستوى user/org/platform.
7. **المفاتيح:** Workers AI يُستخدم عبر AI binding داخل الـWorker، ولا مفتاح في المتصفح. لو تعذّر التضمين، الرفع يعيد 503 والسبورة تعمل.

**البدائل المرفوضة:**
- تخزين الملفات الخام في Postgres (حجم ونسخ احتياطي أسوأ).
- إرسال PDF كاملاً إلى مزود LLM (تكلفة وتسريب).
- D1 (قرار المالك: ممنوع).
- خدمة تضمين مدفوعة أو Gemini (شروطها تمنع أقل من 18).

**الحدود:** لا فهرسة للكتب الأكبر من ~144 ألف حرف (Neon Functions/queue مؤجلة)؛ لا إعادة فهرسة تلقائية عند تغيير الموديل؛ لا تقييم جودة استرجاع آلي بعد. E2E المصادق للرفع متخطى بلا حساب.

## ADR-074 — حدود الخطة تُفرض في الخادم، والسعة المقاسة هي المرجع

**السياق:** جدول `plans` يعرض 50–10,000 طلب AI يومياً، لكن Workers AI المجاني يعطي 10,000
Neurons/يوم، والدرس الواحد المقاس يستهلك 396.55 Neurons. الحد الحقيقي ~25 درساً/يوم للحساب كله.
كانت الحدود للعرض فقط، و`consumeOrgCredit` لا يقرأ الخطة.

**القرار:**
1. `getOrgPlan` يقرأ خطة المؤسسة من `org_billing` + `plans` عبر `withOrg`.
2. `reserveAi` يستخدم `min(AI_DAILY_ORG_LIMIT, plan.aiDaily)` و`min(user, org)`؛ لا يتجاوز
   حد الخطة حتى لو رفع المالك متغير البيئة.
3. `storageLimits` يستخدم `min(STORAGE_ORG_LIMIT_BYTES, plan.storageBytes)`.
4. `/api/orgs/:orgId/ai/usage` يعيد الحد الفعلي، لا حد البيئة.
5. القياسات والتوصية في `docs/CAPACITY.md`؛ **لم تُغيَّر صفوف الخطط** لأنها قرار تسعير.

**العواقب:** الخطة المجانية لا تستطيع تجاوز 50 طلباً/يوم حتى لو رفعت البيئة الحد؛ لكنها قد تفشل
قبل ذلك عند نفاد Neurons. عند نفاد الحصة تبقى السبورة والحفظ شغالين. تغيير الصفوف إلى 3–25
درساً يحتاج موافقة المالك.

**الحالة:** مُنفّذ؛ تغيير أرقام التسعير معلّق.

## ADR-075 — تنقل الموبايل: 4 تبويبات + ورقة «المزيد»

**السياق:** تسعة روابط في شريط سفلي واحد على 390px كانت تتطلب تمريراً أفقياً، والشريط الثابت
كان يغطي آخر 56px من الصفحة.

**القرار:** أربع وجهات أساسية (المشاريع، المكتبة، الملفات، المعرفة) + زر «المزيد» يفتح ورقة
سفلية فيها المؤسسة، Atlas، Science، الأسعار، السبورة السريعة، وأدوات المالك. التنقل المكتبي
يظهر عند `lg` فقط. المحتوى يحصل على `pb-24`، والورقة تحترم `safe-area-inset-bottom`.

**البدائل المرفوضة:** شريط أفقي قابل للتمرير (يكسر RTL ويكشف عناصر خارج الشاشة)؛ قائمة همبرغر
علوية (أبعد عن الإبهام).

**الحالة:** مُنفّذ ومُختبر بـ Playwright.

## ADR-076 — Android 1.0.1: arm64/armv7 و16KB page size

**السياق:** APK المنشور 79MB لأنه يضم x86/x86_64، ومكتباته الأصلية مصفوفة على 4KB. أجهزة
Android 15+ ذات 16KB pages قد ترفض الحزمة، والذاكرة 2GB على Galaxy M11 تجعل الحزمة الكبيرة
مرشحة للفشل.

**القرار:**
1. `versionName=1.0.1` و`versionCode=1000001` لمنع تعارض الترقية.
2. بناء arm64 + armv7 فقط افتراضياً؛ x86 يبقى في `android:build:debug` للمحاكي.
3. `src-tauri/.cargo/config.toml` يضيف `-Wl,-z,max-page-size=16384` لكل أهداف Android.
4. `zipalign -P 16 -p -f 4`، مع fallback إلى 4KB لو build-tools قديمة.
5. مفتاح التوقيع يجب أن يكون نفسه بين الإصدارات؛ بدونه Android يرفض التحديث.

**الحدود:** لم يُختبر التثبيت على جهاز حقيقي بعد؛ التحقق من `apksigner` وحجم الحزمة يتم في CI.
**الحالة:** الكود جاهز؛ البناء والتحقق معلّقان.

## ADR-077 — الـkeyless طبقة احتياطية بعد المزودين الأساسيين

**السياق:** كانت أولوية الراوتر تبدأ بـ`ovhcloud` ثم `blockrun` ثم `freeai` ثم `kilo`
قبل Workers AI. طلب درس حقيقي استغرق 139s لأن هذه المزودات جُرّبت أولاً وفشلت/بطؤت،
ثم نجح Workers AI. كما طلب المالك صراحة ألا تُنسى مزودات keyless وأن يُسمح بـ
FreeLLMAPI/OmniRoute كمزود خارجي للتطوير.

**القرار:**
1. الأولوية: Workers AI (10) ← OpenRouter (20) ← Pollinations (30) ← OVHcloud (40)
   ← BlockRun (50) ← Free.ai (60) ← Kilo (70) ← FreeLLMAPI/OmniRoute (75) ←
   Gemini (80، معطّل) ← CodeCraft (90، تطوير).
2. كل keyless يبقى `contextPolicy: 'prompt-only'`؛ لا سبورة/PDF/بيانات طالب.
3. `freellmapi` مزود OpenAI-compatible خارجي، يُفعّل فقط عند وجود
   `FREELLMAPI_BASE_URL` أو `OMNIROUTE_BASE_URL`، ومتاح في التطوير فقط.
4. production محكوم بـ`AI_APPROVED_PROVIDERS = workers-ai,openrouter,pollinations`.
   لا يُضاف OVH/BlockRun/Kilo/Free.ai/FreeLLMAPI قبل مراجعة شروط الاستخدام التجاري
   وأقل من 18 وآلية التدريب.

**العواقب:** زمن الفشل ينخفض لأن المزود الأساسي يُجرّب أولاً؛ الـkeyless تبقى خطة
احتياطية عند 429/5xx/JSON غير صالح. لا تزال سعة keyless غير مضمونة.

**الحالة:** مُنفّذ؛ مراجعة الشروط معلّقة.

## ADR-078 — بوابة التحقق من البريد معطّلة حتى يوجد مسار تحقق فعلي

**السياق:** Neon Auth يُنشئ الحساب ويعيد `emailVerified:false`، لكن المشروع لا يملك
SMTP/مزود بريد. `requireAuth` كان يرفض كل طلب غير `/api/me` بـ403
`email_not_verified`، فكان التسجيل ينشئ حساباً ثم يمنع `/api/consent` وكل التطبيق.
اختبار `account-deletion.spec.ts` فشل فعلياً بسبب ذلك.

**القرار:**
1. `REQUIRE_VERIFIED_EMAIL=0` هو الافتراضي في التطوير وproduction وstaging.
2. عند `1` تُستثنى `/api/me` و`/api/consent` فقط، ويُرفض الباقي.
3. لا نزيل الحماية من الكود؛ نتركها جاهزة ليوم إضافة مزود بريد.

**البدائل المرفوضة:** السماح بكل الطلبات دائماً (يفقد الحماية)، أو حذف التحقق نهائياً
(يلزم إعادة كتابة لاحقاً).

**الحدود:** التحقق من البريد واستعادة كلمة المرور غير منفذين. هذا دين أمني موثق، وليس
ادعاءً بأن التسجيل موثّق. المراجعة القانونية لبيانات القاصرين ما زالت مطلوبة.

**تحديث 2026-12-06:** أُلغي تعطيل البوابة بعد إثبات تسليم SMTP. صار
`REQUIRE_VERIFIED_EMAIL=1` في production وstaging؛ الحسابات القديمة غير الموثقة تُوجَّه
إلى `/verify` ولا تستطيع الوصول إلى بيانات المؤسسة. يبقى الاستثناء لـ`/api/me` و
`/api/consent` فقط.

**الحالة:** مُنفّذ؛ إرسال البريد معلّق.

## ADR-079 — الـkeyless هي الأساس، وBlockRun أول مزود (2026-12-06)

**السياق:** طلب المالك تصحيح ترتيب ADR-077: «الـkeyless أساسي، وBlockRun أساسي،
وكل الحاجات دي أساسية مش ثانوية لأن المفاتيح العادية غير مناسبة لأنها قليلة جداً».
الترتيب السابق كان يضع Workers AI/OpenRouter/Pollinations أولاً، والـkeyless احتياطياً.

**القياس (2026-12-06):**
- BlockRun `nvidia/nemotron-3.5-bolt` على درس عربي كامل: **15.2s محلياً**،
  **19.7s من Worker منشور**، 9 خطوات، JSON صالح.
- BlockRun `nemotron-3-ultra-550b`: >45s/فارغ؛ `nemotron-3.5-lightning` و
  `minimax-m3.1-flash` و`super-120b`: محتوى فارغ بعد 37–44s.
- OVHcloud: 429 عند 2/min؛ Free.ai: >45s في الدرس الكامل؛ Kilo: >45s.
- Workers AI fallback: 10.5–12.3s بعد فشل keyless.

**القرار:**
1. الأولوية: **BlockRun (10) ← OVHcloud (20) ← Free.ai (30) ← Kilo (40) ←
   Workers AI (50) ← OpenRouter (60) ← Pollinations (70) ← FreeLLMAPI/OmniRoute
   (75، تطوير) ← Gemini (80، معطّل) ← CodeCraft (90، تطوير)**.
2. موديل BlockRun الافتراضي `nvidia/nemotron-3.5-bolt`؛ لا نستخدم ultra/lightning
   للدروس لأنها لا تُرجع محتوى صالحاً في المهلة.
3. كل keyless `prompt-only`؛ لا boardSummary/PDF/PII.
4. `AI_APPROVED_PROVIDERS` في production =
   `blockrun,ovhcloud,freeai,kilo,workers-ai,openrouter,pollinations`.
5. مهلة keyless 45s ومحاولة نقل واحدة (`maxTransportAttempts=1`) حتى لا يتكرر
   سيناريو 139s؛ المزودون بالمفاتيح يبقون 20s ومحاولتين.
6. عند فشل كل keyless يعمل Workers AI ثم المفاتيح؛ التسجيل والحفظ لا يتأثران.

**المخاطر المقبولة:** BlockRun/Kilo طبقات مجانية قد تستخدم الـprompt؛ لا PII.
الاستخدام التجاري/أقل من 18 غير محسوم قانونياً. المالك قبل المخاطرة صراحةً لتوفير
الحصة؛ تبقى المراجعة القانونية مطلوبة قبل تسويق واسع. لا SLA، و429 وارد.

**الحالة:** مُنفّذ ومنشور (Worker `e6b92ba3-0ea1-49e4-a638-53115256008c` قبل
تحديثات docs)؛ ADR-077 مُلغى فعلياً.

## ADR-080 — الواجهة الرئيسية تسويق واضح لا بطاقات AI عامة (2026-12-06)

**السياق:** طلب المالك صفحة هبوط «احترافية، منظمة، جميلة، modern» بلا «كلام مبتذل»
أو «تفاصيل عبيطة»، مع تسويق تجاري مميز.

**القرار:** استخدام هوية `brand-assets/BRAND.md` (navy `#080D1E` + cyan `#00E5FF`)
بدل gradient أخضر/بنفسجي. Hero يعرض mockup سبورة فعلية (دورة الماء) لا صورة stock.
النصوص تتبع مبادئ UX writing العربية: الوضوح أولاً، فعل + نتيجة، جملة واحدة لكل فكرة،
لا مبالغة، لا «أبطال» ولا «رحلة ممتعة»، وCTA يصف ما سيحدث («جرّب السبورة»، «أنشئ مساحة عمل»).
الأقسام: منتج (3 قدرات)، كيف يعمل (3 خطوات)، لمن (3 أدوار)، أسعار، أسئلة، CTA.

**البدائل المرفوضة:** قوالب SaaS داكنة متشابهة، شعارات «ثورة تعليمية»، شهادات وهمية،
أرقام مستخدمين غير حقيقية.

**الحدود:** الشعار 1.9 MB؛ لا صور OG؛ لا A/B testing؛ النسخة الإنجليزية غير مترجمة بالكامل.

**الحالة:** مُنفّذ؛ الأدلة في `docs/evidence/landing-2026-12-06/`.

## ADR-081 — سياسات تشغيلية صريحة مع بقاء المراجعة القانونية (2026-12-06)

**السياق:** الصفحات القانونية كانت «مسودات» قصيرة، والمالك يريد منتجاً جاهزاً لا نصوصاً
عبيطة. لكن لا يوجد كيان قانوني/مستشار/بريد خصوصية معتمد في الريبو.

**القرار:** كتابة سياسة خصوصية وشروط وموافقة ولي أمر كاملة تشغيلياً: البيانات، الأغراض،
الأساس القانوني، الأطفال، المزودون، النقل، الاحتفاظ، الحقوق، القانون المصري، المسؤولية.
إزالة كلمة «مسودة» من العنوان، وإبقاء «ملاحظة تشغيلية» واحدة صريحة أن المراجعة القانونية
قبل الإطلاق التجاري مطلوبة. قناة التواصل هي GitHub Issues الحالية، وليست بريداً وهمياً.
لا ندّعي الامتثال لـ GDPR/COPPA أو أي إطار.

**البدائل المرفوضة:** نسخ سياسة جاهزة من شركة أخرى (مخاطر حقوق/عدم تطابق)، أو إعلان
«جاهز قانونياً» بلا مراجعة.

**الحدود:** لا تحقق من هوية ولي الأمر، ولا سجل موافقة موقّع، ولا تعيين DPO. هذه بنود G-09
المفتوحة، وتحتاج مراجعة بشرية.

**الحالة:** مُنفّذ كصيغة تشغيلية؛ المراجعة القانونية معلّقة.

## ADR-082 — التحقق من البريد عبر Neon Auth OTP (2026-12-06)

**السياق:** التسجيل يعيد `emailVerified:false`، لكن الواجهة لم تكن ترسل رمزاً ولا توجد
صفحة تحقق. المستخدم يرى «تحقق من بريدك» بلا بريد.

**القرار:**
1. `sendVerificationEmailOnSignUp=true` في Neon Auth يجعل `signUp` يرسل الرمز تلقائياً؛
   الواجهة تنتقل فقط إلى `/verify?email=…`. زر «إعادة الإرسال» يستدعي
   `POST {NEON_AUTH_BASE_URL}/email-otp/send-verification-otp`
   بالجسم `{email, type:'email-verification'}`.
2. `verifyEmail` يستدعي `POST /email-otp/verify-email` بـ`{email, otp}`.
3. الدخول غير الموثق ينتقل لنفس الصفحة بدلاً من الدخول إلى `/app` ثم 403.
4. `REQUIRE_VERIFIED_EMAIL=1` مفعّل في production وstaging؛ الحظر الخادمي لكل المسارات
   عدا `/api/me` و`/api/consent`. الحسابات القديمة غير الموثقة مقفولة وتُوجَّه إلى
   `/verify`، ولا يمكنها الوصول إلى أي بيانات مؤسسة.
5. لا نستخدم كلمات مرور داخل Worker، ولا نخزّن OTP؛ Neon Auth يديرها.

**الأدلة (2026-12-06):** signup 200 `emailVerified:false`؛ send OTP 200؛ verify برمز خاطئ
400 `INVALID_OTP`؛ Playwright سجّل حساباً ووصل إلى `/verify` وظهر حقل الرمز.
بعد تفعيل البوابة: حساب غير موثق `/api/me` 200 و`POST /api/orgs` 403
`email_not_verified`؛ بعد التحقق `verify-email` 200 ثم `POST /api/orgs` 403
`consent_required` (تجاوز بوابة التحقق). Worker `219aaf54`.
**SMTP مُثبت:** المزود المشترك `auth@mail.myneon.app` سلّم رسالة حقيقية إلى صندوق mail.tm
بعنوان «Verify Your Email Address - Smai». بعد تفعيل `sendVerificationEmailOnSignUp=true`
أرسل التسجيل الرمز تلقائياً، و`verify-email` أعاد `200` و`emailVerified:true`.
تم التحقق مباشرة من صف `neon_auth.project_config` بعد التحديث.

**الحدود:** المزود المشترك `shared` مخصص للتطوير حسب توثيق Neon، وحدود الإرسال غير معلنة.
قبل الإنتاج يلزم SMTP مخصص (مثل Brevo/Resend) مع نطاق موثّق؛ لم يُضبط لعدم وجود بيانات
اعتماد. `requireEmailVerification` بقي `false` حتى لا تُقفل الحسابات القائمة غير الموثقة.

**الحالة:** SMTP المشترك مُفعّل ومُثبت؛ SMTP الإنتاج المخصص معلّق.

## ADR-083 — محتوى APK من الويب عبر `tauri.android.conf.json` (2026-12-06)

**السياق:** كل تحديث واجهة كان يتطلب بناء APK جديد وتثبيته، والمالك يريد أن يحدّث
التطبيق محتواه من الرابط/الباكند لا من الـsource.

**القرار:** إضافة `src-tauri/tauri.android.conf.json` يعيّن
`app.windows[0].url = https://smartboard-eg.pages.dev`. عند بناء Android، يدمج Tauri
هذا الملف (JSON Merge Patch) فتحمّل النافذة الموقع المنشور، وأي نشر Pages يظهر فوراً.
CSP يسمح لـPages/API/Neon. سطح المكتب يبقى على الحزمة المحلية.

**البدائل المرفوضة:** تضمين WebView + خدمة تحديث APK كاملة (تحتاج plugin أصلي، توقيع،
وإذن تثبيت، وغير قابلة للاختبار هنا)؛ أو إبقاء الحزمة المحلية (تحديث كل مرة).

**الحدود:**
- APK 1.0.1 المثبت حالياً لا يحتوي هذا الإعداد؛ يحتاج تثبيت نسخة واحدة جديدة.
- تحديث shell الأصلي (أيقونة/إذن/كود Rust) ما زال يحتاج APK جديداً.
- بلا إنترنت، النافذة تعتمد على الموقع؛ لا fallback محلي مضمون.
- بُني APK 1.0.2 في CI (run 47707365101) ونُشر؛ `assets/tauri.conf.json` داخل الـAPK
  يحمل `https://smartboard-eg.pages.dev/`، و`versionCode=1000002`.
- لم يُثبّت على جهاز Android فعلي في هذه الجلسة.

**الحالة:** مُنفّذ ومنشور؛ التثبيت على جهاز فعلي غير مختبر.

## ADR-084 — وسائط الدرس: صور https وSVG ثابت، لا كود JS من الموديل (2026-12-07)

**السياق:** الوكيل كان يستطيع رسم خطوط/أشكال/Mermaid/LaTeX فقط، والمدرس طلب صوراً ورسوميات وSVG وتجارب. تشغيل كود JavaScript مولّد داخل أصل التطبيق خطر XSS وسلسلة توريد.

**القرار:**
1. أُضيف `image` op لروابط `https` فقط، و`svg` op لـSVG ثابت يُرفض إن احتوى `<script>` أو `foreignObject` أو `on*=` أو `javascript:`؛ كلاهما يمر عبر `BoardCommand` ويُخزَّن كعنصر `image`.
2. الـSVG يُعرض كصورة، أي أنه **ليس تفاعلياً**. التفاعل الحقيقي يحتاج عنصر `simulation` في iframe معزول (P2-SIM-01).
3. لا يُسمح للموديل بإدخال كود JS خام في أصل التطبيق. القوالب هي التي تُنفّذ، والموديل يختار القالب والمعاملات.

**البدائل المرفوضة:** `dangerouslySetInnerHTML` لـSVG المولّد؛ iframe بـ`allow-same-origin`؛ تحميل صور من http.

**الحدود:** روابط الصور قد تنكسر أو تُحجب؛ لا proxy/تحقق من نوع MIME بعد. SVG كبير أو معقّد قد يثقل السبورة. لم يُختبر على جهاز حقيقي بعد.

## ADR-085 — لا Gemini TTS في الإنتاج، ولا نزوّد صوتاً مدفوعاً (2026-12-07)

**السياق:** المالك طلب استخدام Gemini TTS المجاني لأنه يظن أنه يحل جودة الصوت. طلب سابقاً Gemini API في المشروع، ثم قرر عدم إضافته لأن شروطه تمنع التطبيقات الموجّهة لمن هم أقل من 18 (ADR-070).

**القرار:** يبقى Gemini معطّلاً في production/staging ولا يُضاف مفتاحه إلى Cloudflare. TTS يبقى على المتصفح + Edge/Neon proxy حسب الإعداد الحالي، مع تحسين النبرة (rate 0.92، pitch 0.96) واختيار صوت عربي نسائي. لا نستخدم حساباً شخصياً أو cookie أو endpoint مجهولاً.

**البدائل:** Piper محلي (يحتاج تقييم رخصة الصوت وحجمه)، Web Speech API (متاح offline بعد تحميل الصوت)، Workers AI TTS (لا يغطي العربية بثقة). أي بديل يحتاج مراجعة شروط وأذن صريح قبل production.

**الحدود:** جودة الصوت النهائية تعتمد على جهاز الطالب/المعلم؛ لم تُسمع على جهاز حقيقي في هذه الجلسة.

## ADR-086 — مكتبات المحاكاة: p5.js + Matter.js + Mafs أولاً (2026-12-07)

**السياق:** المدرس طلب محاكاة ورسوميات للدروس (دورة الماء وغيرها) بكل الكود، بلا خدمة مدفوعة. PhET كانت مرشحة سابقاً لكنها أعادت ترخيص ملفات المحاكاة إلى CC BY-NC وتطلب ترخيصاً تجارياً.

**القرار:** المسار الأساسي p5.js (LGPL-2.1) + Matter.js (MIT) + Mafs (MIT) + D3 (ISC) + Anime.js (MIT)، مع Three.js (MIT) وRapier (Apache-2.0) كتحميل كسول للمشاهد ثلاثية الأبعاد. لا PhET ولا NetLogo في الإنتاج بلا ترخيص تجاري. التفاصيل في `docs/SIMULATION_LIBRARIES.md`.

**الحدود:** p5 LGPL يتطلب إتاحة تعديلات p5 نفسها (وليس كود الدرس)؛ لا محاكاة تفاعلية منشورة بعد؛ P2-SIM-01 لم يبدأ.

## ADR-087 — الوكيل يبني تجارب تفاعلية في sandbox، لا في أصل التطبيق (2026-12-07)

**السياق:** المدرس طلب أن يكون الوكيل حراً مثل Claude artifacts: يكتب اختباراً/محاكاة تفاعلية بنفسه على السبورة، ويشغّلها ويوقفها.

**القرار:**
1. عنصر `interactive` جديد يحمل `title` و`html` (حد 120k) ويُعرض كعنصر سبورة.
2. النقر المزدوج يفتح نافذة تشغيل؛ الـHTML يعمل داخل `iframe sandbox="allow-scripts"` فقط، بلا `allow-same-origin`، وبـCSP `default-src 'none'; connect-src 'none'`.
3. الوكيل يكتب HTML/CSS/JS مضمّناً؛ `isSafeInteractiveHtml` يرفض `<script src>` و`iframe/object/embed/link/base/form` و`fetch/XHR/WebSocket/EventSource/import()` و`window.parent/top` و`document.cookie/localStorage/sessionStorage/indexedDB`.
4. زر «إيقاف» يزيل الـiframe بالكامل؛ «إعادة» تعيد التحميل من الصفر. لا يُنفّذ أي كود في أصل التطبيق.

**البدائل المرفوضة:** `dangerouslySetInnerHTML`؛ iframe بـ`allow-same-origin`؛ تشغيل HTML المولّد داخل React.

**الحدود:** لا يمنع CSP كل سلوك (مثلاً حلقات لا نهائية تستهلك CPU)؛ المدرس يوقف/يغلق. لا يوجد حد لحجم DOM أو وقت التنفيذ داخل الـiframe بعد. لم يُختبر على جهاز حقيقي. الموديل قد ينتج HTML أكبر من 120k فيُرفض الطلب.


## ADR-088 — Document-like Lesson: Markdown يُرندر في المتصفح (2026-12-07)

**القرار:** `BoardDoc.mode` يضيف `document` و`timeline`، و`BoardDoc.document` يحمل Markdown.
الوكيل يخرج `{"op":"markdown","markdown":"...","mode":"document"}`؛ `opsToCommands` يحوّله
إلى `board.document` (Zod) وReducer واحد. العرض في `MarkdownView` عبر `marked` + GFM +
`marked-katex-extension` + DOMPurify + mermaid، مع typewriter و`prefers-reduced-motion`.
الوضع «خط زمني» نفس المحتوى بترتيب بصري، وليس محرك رسم منفصل.

**الأمان:** DOMPurify يسمح HTML/SVG بعد التنقية؛ لا HTML خام من الموديل يُنفّذ ككود.
mermaid يُرسم إلى data URI. لا شبكة من Markdown.

**الحدود:** `infinite` غير منفذ بعد؛ `board.new` منفذ عبر `newBoard` op؛ التبويبات تنقل بين سبورات المشروع
(route) وليس عدة canvases في DOM واحد. Typewriter يعيد الرسم من البداية عند تغيير النص. mindmap يُحوَّل إلى بطاقات أصلية لأن Mermaid 12.4.1 رفض صيغة `mindmap` العربية.


## ADR-089 — p5.js + Matter.js inside the interactive sandbox (2026-12-07)

**القرار:** نضمّن `p5@1.11.10` (LGPL-2.1) و`matter-js@0.20.0` (MIT) كـraw strings في
chunk كسول `simulationRuntime`، ونحقنهما داخل `srcdoc` قبل سكربتات الوكيل. لا CDN،
ولا شبكة: CSP الحالي `connect-src 'none'` و`img-src data: blob:` يبقى كما هو.
`interactiveDocument(html, runtime?)` يبقي التوافق للاختبارات والوضع بدون محرك.

**البدائل المرفوضة:** تحميل p5/Matter من CDN (يفشل offline ويكسر CSP)؛ منح
`allow-same-origin` (يكسر العزل)؛ تشغيل المحاكاة في الـmain origin (XSS).

**الرخصة:** p5 LGPL-2.1 — نوزّع النسخة minified دون تعديل مع نص الرخصة ورابط المصدر؛
Matter MIT. التفاصيل في `docs/SIMULATION_LIBRARIES.md` و`docs/licenses/`.

**الحدود:** الـchunk 1.14 MB (278 kB gzip) ويُحمّل عند أول محاكاة. القوالب الحالية HTML
ثابتة وليست `SimulationSpec` typed؛ كود الوكيل يبقى JS خام داخل sandbox. لا يُدّعى
أن p5/Matter مراجَعان قانونياً للإنتاج التجاري قبل مراجعة بشرية.

## ADR-090 — Live classroom signals: org-scoped `live_events` + polling (2026-12-07)

**القرار:** إشارات الفصل (رفع يد/سؤال كتابي/سؤال صوتي) تُخزَّن في جدول `live_events`
داخل Postgres، بمعرّف مؤسسة وسبورة، وRLS `app.current_org_id`. الواجهة تستعلم كل 4 ثوانٍ
بدلاً من WebSocket، وتستخدم `assertBoardRead` للتحقق من العضوية أو رابط المشاركة.

**لماذا:** الحجم صغير (إشارات قليلة في الحصة)، Polling أبسط ولا يحتاج إدارة اتصال في
Worker، ويعمل مع حدود Workers الحالية. لا نضع بيانات طالب إضافية: الاسم/البريد من الحساب
فقط، والنص محدود 1000 حرف.

**البدائل المرفوضة:** جدول أحداث في localStorage (لا يعمل بين الأجهزة)؛ WebSocket مخصص
(تعقيد تشغيلي وتكلفة)؛ تمرير الإشارات داخل `BoardDoc` (يكسر عقد BoardCommand).

**الحدود:** زمن تأخير حتى 4 ثوانٍ؛ لا presence/typing؛ لا رد مدرس داخل الواجهة؛
الطالب يحتاج حساباً مسجلاً + رابط مشاركة. الترقية إلى Realtime/SSE لاحقاً لا تغيّر العقد.

## ADR-091 — Onboarding profile stays local until org metadata exists (2026-12-07)

**القرار:** المرشد يحفظ الدور/المادة/الصفوف/الهدف في `localStorage` تحت
`smartboard:onboarding:<orgId>`، وينشئ مشروعاً وسبورة عبر API. لا يضيف أعمدة/جداول
جديدة للملف الشخصي أو الصفوف في هذه المرحلة.

**السبب:** لا يوجد عقد خادمي للمادة/الصف/المادة الدراسية، وإضافته تحتاج قراراً في نموذج
البيانات. المشروع والسبورة موجودان ويحققان الفائدة الأولى بلا migration جديدة.

**الحدود:** تغيير الجهاز/المتصفح يفقد تفضيلات المرشد؛ لا يظهر للسنتر تقرير «من أكمل
المرشد»؛ لا يغيّر دور العضوية. البند J-09 يغلق ذلك عند اعتماد النموذج.

## ADR-092 — PDF Lab adds a rasterized page, not a PDF engine element (2026-12-07)

**القرار:** «أضف الصفحة للسبورة» يحوّل الصفحة الحالية إلى PNG عبر canvas ويضيفها
كعنصر `image` في `BoardDoc`. التنقل بين الصفحات يبقى داخل PDF Lab.

**السبب:** عنصر PDF أصلي يحتاج تحميل pdf.js داخل محرك السبورة، وإدارة صفحات/تحميل
كسول، وتخزين الملف (object storage) أو data URL كبير. الصفحة كصورة تحقق المطلوب
الآن: عرض صفحة PDF والكتابة فوقها بالقلم، بلا رفع الملف للخادم.

**الحدود:** كل صفحة تزيد حجم `BoardDoc` (وقد تصل لحد localStorage)؛ لا بحث/تحديد نص
فوق الصورة؛ لا حفظ تعليقات PDF أصلية. البند J-12 يعالج الطبقة الأصلية لاحقاً.


## ADR-093 — Landing demo has no narration (2026-12-07)

**القرار:** `DemoTheater` في الصفحة الرئيسية يعرض المشاهد الأربعة تلقائياً وبصرياً فقط.
أُزيل `speechSynthesis` وكل حالة كتم/تشغيل صوت، وأُزيلت حقول `voice` من بيانات المشاهد.

**السبب:** طلب المالك صراحةً عدم وجود سرد في الديمو. الصوت يشتت عن اللقطات، ويتفاوت
بين الأجهزة، ويحتاج تفاعل مستخدم بسبب autoplay.

**الحدود:** لا يوجد شرح صوتي للديمو؛ الشرح النصي داخل بطاقات المشاهد فقط. صوت الدرس
داخل المنتج نفسه (TTS/Web Speech) لم يتغير.


## ADR-094 — Slide deck lives inside `BoardDoc` (2026-12-07)

**القرار:** نضيف `slides: BoardSlide[]` و`activeSlide` داخل `BoardDoc` نفسه، مع إبقاء
`elements/document/mode` كحقول الصفحة النشطة. كل أوامر السلايدات تمر عبر `BoardCommand`
وZod والـ reducer الواحد.

**السبب:** يمنحنا undo/redo وحفظاً وإعادة تلقائياً، ويُبقي السبورات القديمة تعمل (صفحة
واحدة افتراضية). لا نحتاج جدولاً أو API جديداً.

**الحدود:** كل السلايدات في مستند واحد؛ سبورة ضخمة جداً قد تقترب من حد التخزين. لا توجد
معاينات مصغرة حية بعد.

## ADR-095 — Deck export is client-side Konva → PNG → jsPDF (2026-12-07)

**القرار:** `exportSlides` يرسم كل صفحة على `Konva.Stage` خارج الشاشة، ثم ينزّل PNGs أو
يجمعها في PDF عبر `jsPDF` داخل المتصفح.

**السبب:** لا خدمة مدفوعة، لا رفع محتوى الطالب للخادم، ويعمل مع السبورات المحلية. كل
المكتبات مفتوحة المصدر ومثبتة مسبقاً.

**الحدود:** PNG متعدد التنزيلات قد يحتاج إذن المتصفح؛ الصور البعيدة قد تفشل في الـ canvas
إذا كانت cross-origin. تصدير infinite board يستخدم صفحة 1600×900 وليس حدود المحتوى.

## ADR-096 — Inline simulations are sandboxed overlays, modal stays as fallback (2026-12-07)

**القرار:** `SimulationLayer` يعرض iframe لكل عنصر `interactive` مرئي فوق الـ canvas،
ويُحرّك العنصر عبر شريط الإطار. زر ⤢ يفتح `InteractiveModal` كبديل. الـ iframe يبقى
`sandbox="allow-scripts"` مع CSP بلا شبكة.

**السبب:** المطلوب أن تعمل المحاكاة على السبورة نفسها، مع الحفاظ على عزل p5/Matter وعدم
منح same-origin. لا نعيد كتابة المحاكاة كعناصر Konva.

**الحدود:** iframe قد يستهلك CPU؛ لا timeout تنفيذ بعد. المحاكاة لا تُلتقط في تصدير PDF
(تظهر بطاقة العنصر فقط) — سلوك مقصود لأن iframe لا يمكن rasterize بأمان.

## ADR-097 — Account switching clears stale auth cookies (2026-12-07)

**القرار:** قبل `signIn`/`signUp`/`verifyEmail` نستدعي `signOut` ونحذف `smartboard:auth-user`
المحلي. صفحة `/verify` تزامن الإيميل من query string عند تغيّرها، ونتيجة OTP الناجحة
تُحدّث المستخدم مباشرة قبل التوجيه.

**السبب:** جلسة حساب قديم غير مُتحقق كانت تُعاد من `getSession`، وصفحة التحقق كانت
تحتفظ بحالة الإيميل القديم عند إعادة استخدام نفس المسار. هذا سبب رجوع المستخدم إلى
صفحة تأكيد الإيميل القديم.

**الحدود:** يتطلب تأكيداً E2E بحساب Neon حقيقي (ما زال skipped بدون بيانات اعتماد).

## ADR-098 — OTP is six explicit slots with link/clipboard extraction (2026-12-07)

**القرار:** صفحة `/verify` تستخدم ست خانات رقمية منفصلة، وتقبل رمزاً من
`?otp=`/`?code=`/`?token=` في رابط التحقق أو من الحافظة. الرمز القادم من الرابط
يُملأ ثم يُزال من URL بـ`replace`، وزر الحافظة لا يرسل تلقائياً. الإرسال التلقائي
يكون فقط عند اكتمال 6 أرقام يدوياً/لصقاً أو عند رمز صالح في رابط مع بريد صالح.

**السبب:** تقليل الاحتكاك على الهاتف وسطح المكتب مع إبقاء المستخدم قادراً على مراجعة
الرمز. `autocomplete="one-time-code"` يغطي اقتراح النظام، وWebOTP لا ينطبق على OTP
البريد، لذلك لم نضف طلب أذونات SMS غير المفيدة.

**الحدود:** قراءة الحافظة التلقائية تعمل فقط إذا كان الإذن ممنوحاً مسبقاً؛ وإلا يظهر
زر صريح. لا يوجد تكامل بريد لاستخراج الرمز من صندوق الوارد.

## ADR-099 — Remote TTS provider retired; Web Speech only (2026-12-07) — **SUPERSEDED by ADR-102**

**القرار:** لا يستدعي الإنتاج `texttospeechh.com` أو أي TTS سحابي. `src/ai/speech.ts`
يستخدم `SpeechSynthesis` في المتصفح، ويفضّل صوتاً عربياً غير ذكوري (rate 0.94،
pitch 1.02). المسار القديم `POST /api/orgs/:orgId/tts` يعيد **410 `tts_disabled`**
ولا ينادي الشبكة.

**السبب:** المالك أفاد بأن الصوت يظهر أحياناً كرتونياً أو مخيفاً أو عميقاً، والمزود
غير رسمي بلا SLA. جودة الصوت أهم من وجود صوت سحابي ثابت. هذا يقلل أيضاً سطح الهجوم
ويزيل اعتماداً على endpoint مجهول.

**الحدود:** جودة Web Speech تتبع أصوات الجهاز وقد تختلف بين الأنظمة. لا بديل عربي
سحابي معتمد حالياً؛ Piper ما زال يحتاج تقييم رخصة الصوت والحجم قبل أي دمج.

## ADR-100 — Agent header and lesson commands use separate ID prefixes (2026-12-07)

**القرار:** `opsToCommands` يقبل `idPrefix` اختيارياً. ترويسة الوكيل تستخدم
`header-<step>-<op>-...` والدرس يستخدم `ai-...`. كلاهما يبقى داخل `idFor` الذي
يتحقق من السبورة والأوامر السابقة.

**السبب:** الترويسة والدرس كانا يبدآن بـ`ai-1-1-text` على نفس الأساس، وعند تطبيق
الترويسة ثم الدرس (خصوصاً في وضع المستند) كان reducer يرفض الأمر الثاني:
`duplicate element id: ai-1-1-text`.

**الحدود:** أي منتج آخر يولّد IDs ثابتة يجب أن يمر ببادئة فريدة أو أساس محدّث.
الإصلاح لا يغيّر صيغة IDs القديمة على السبورات المحفوظة.

## ADR-101 — المحرك الأصلي هو المدخل الأساسي، والحديث أرشيف مؤقت (2026-12-07)

**السياق:** المالك طلب صراحةً حذف محرك السبورة الحالي والوكيل، وإرجاع المحرك القديم
الأصلي ليكون أساس المنتج. المحرك الحديث (`src/app` + `src/board` + `src/ai`) هو الوحيد
الذي يملك الحسابات و`/admin` وNeon حالياً.

**القرار:**
- `/` يقدّم المحرك الأصلي: `index-legacy.tsx` → `App.tsx` + `components/` + `services/`
  (React Flow + localStorage).
- التطبيق الحديث يُعزل على `/modern.html#/` باستخدام `HashRouter`، ويبقى متاحاً للحسابات
  و`/admin` فقط كأرشيف انتقالي.
- لا يُحذف المحرك الحديث أو الوكيل فعلياً في هذه الخطوة، لأن الحذف يكسر وظائف شغالة
  (تسجيل الدخول، المؤسسات، الإدارة). الحذف النهائي يحتاج قراراً صريحاً بعد نقل هذه
  الوظائف إلى المحرك الأصلي.
- كل تطوير سبورة جديد يبدأ من المحرك الأصلي، وليس من `src/board`.

**البدائل المرفوضة:** إبقاء الحديث على `/` (يخالف طلب المالك)؛ حذف الحديث فوراً (يحذف
الحسابات و`/admin` بلا بديل)؛ تشغيل المحرك الأصلي على `/legacy` فقط (لا يجعله أساسياً).

**العواقب/الحدود:** `/` الآن بلا تسجيل دخول سحابي؛ الحفظ `localStorage` فقط. الأرشيف
الحديث يعمل على مسار ثابت بلا rewrites بفضل `HashRouter`. إعادة توجيه اختبارات E2E إلى
`/modern.html#/...` تحافظ على تغطية التطبيق الحديث، مع اختبار smoke جديد للمحرك الأصلي.
**الحالة:** مُنفّذ جزئياً — المدخل الأساسي تغيّر، والحذف الفعلي مؤجل بقرار المالك.


## ADR-102 — No Web Speech API; Gemini TTS only (2026-12-27, owner decision)

**Context:** The owner explicitly banned the Web Speech API in all forms (STT and TTS) and
allowed Gemini TTS. The previous ADR-099 used `SpeechSynthesis` and the legacy STT service
used `SpeechRecognition`.

**Decision:**
- `src/ai/speech.ts` and `services/tts.ts` call the same-origin `POST /api/tts` proxy, which
  holds `GEMINI_API_KEY` in Cloudflare secrets and returns base64 PCM. No browser key.
- `services/stt.ts` and the default `src/ai/recognition.ts` constructor are disabled
  (`supported: false`). A future Whisper (Workers AI) adapter may re-enable STT.
- Gemini remains banned as an LLM provider; only the TTS endpoint uses the key.

**Alternatives rejected:** keeping Web Speech as a fallback (violates the owner rule);
calling Gemini directly from the browser (leaks the key); third-party keyless TTS
(unofficial terms).

**Consequences/limits:** Voice quality depends on Gemini TTS and needs a live key to test;
STT is unavailable until Whisper is implemented. TTS failures are silent and do not stop the
lesson.

## ADR-103 — The original engine's agent is the product agent (2026-12-27)

**Context:** `/` runs the original React Flow engine. Its AI calls were dead (`/api/chat` 410,
`/api/tts` down, no streaming, no context, no search).

**Decision:** Keep the original agent UX and wire it to production endpoints:
`functions/api/chat.ts`, `functions/api/chat/stream.ts`, `functions/api/tts.ts`, and the
existing ModelRouter. The agent receives selection/board/PDF/search context, streams, can be
stopped, continued, and can open a new board or change the theme. All board mutations still
flow through `BoardAction` and `applyBoardCommands`.

**Alternatives rejected:** porting the modern `src/ai/AgentPanel` into `/` (changes the
owner-approved UX); replacing React Flow (stack/UX change); browser-side provider keys.

**Consequences/limits:** The original board is still `localStorage`-only; cloud save/open is
pending. Live provider/TTS calls are untested without secrets. The modern app remains the
account/admin shell at `/modern.html#/`.


## ADR-104 — Original board snapshots live in `BoardDoc.legacy` (2026-12-27)

**Context:** The original React Flow engine stores a different shape (`nodes`, `edges`,
`settings`, slides, chat) than the modern Konva `BoardDoc`. Rewriting the engine would change
the owner-approved UX; a second board table would duplicate auth/org/RLS/project plumbing.

**Decision:**
- Add optional `legacy: Record<string, unknown>` to `BoardDoc`; the modern renderer ignores it.
- Save the exact original snapshot through the existing `/api/orgs/:orgId/boards` endpoints.
- Create one project named `TAB — سبورات المحرك الأصلي` on first save; the user can pick any
  project/org they can write to.
- Auto-save 4 seconds after edits once a board is bound; local `localStorage` stays the
  offline copy.
- Auth remains Neon Auth in the modern shell; the original board links to
  `/modern.html#/login?return=%2F` and returns after sign-in.

**Alternatives rejected:** a new `legacy_boards` table (duplicates RLS/quotas/audit);
lossy React Flow→Konva mapping (loses sticky notes, sketches, slides, chat); browser-side
provider keys (not applicable; auth uses HttpOnly cookies + short-lived JWT).

**Consequences/limits:** modern boards with `legacy` render empty in Konva; the 2 MB API cap
limits large snapshots; a cross-engine adapter and object-storage offload remain future work.


## ADR-105 — Agent copy/move/open controls and board-return login (2026-11-27)

**Context:** The original agent could create elements and clear the board, but could not copy
or move an existing element, open the PDF/Science/Atlas panels, or return the teacher to the
board after Neon Auth sign-in.

**Decision:**
- Extend the single `BoardAction` protocol with `duplicate`, optional `update.x/y`, and
  `openPdf`/`openScience`/`openAtlas`; normalise aliases and allow them in the validator.
- Keep `duplicate` source IDs intact until the handler clones; never assign coordinates to
  panel-control actions.
- Before redirecting to the account shell, set `smartboard:return-to-board=1`; the original
  app consumes it on load and opens the board. This avoids losing the teacher's place after
  the external auth round-trip.

**Consequences/limits:** `duplicate` copies only the node (not attached edges); panel actions
open the existing workspaces rather than importing content. The marker is local-only and is
cleared immediately.

## ADR-106 — Account product at `/`, original agent inside `/studio` (2026-11-27)

**Context:** The owner wants one commercial product with the modern landing, signup/login,
OTP verification, smart onboarding, customisation, organisation accounts and `/admin`, while
keeping the existing original-engine agent and board unchanged. The previous ADR made the
original engine the `/` entry and left accounts at `/modern.html#/`.

**Decision:**
- `index.html` loads `modern.tsx`; `/` is the account product.
- The original engine remains `App.tsx` + React Flow and is hosted at `/studio` (guest) and
  `/app/studio` (authenticated) via a same-origin iframe (`StudioPage.tsx`).
- The iframe shares Neon Auth cookies and `localStorage`; cloud links navigate the top window
  so authentication and return paths are not trapped inside the frame.
- `legacy.html` remains a standalone entry; `modern.html` remains a compatibility entry.

**Alternatives rejected:** rewriting the board in the modern Konva renderer (changes the
owner-approved agent UX and risks data loss); deleting the modern account app (loses
org/admin); duplicating the landing/auth in the original engine (two sources of truth).

**Consequences/limits:** the iframe adds a boundary that must be included in CSP and
accessibility tests; the original board's mobile toolbar is still its own UI. No board or
agent code was rewritten.

## ADR-107 — Warm paper/teal/saffron design system with Lucide icons (2026-11-27)

**Context:** The product mixed navy, cyan and emerald, used Material Symbols in the original
chrome, and had no single design-token source. The owner asked for a new design system and
new icons without changing the agent/board behaviour.

**Decision:**
- New tokens: paper `#F3EFE6`, board `#FBF8F1`, ink `#17202B`, teal `#0F766E`, saffron
  `#E8B45A`, dark chrome `#0B1220`. Source: `brand-assets/design-tokens.*` and
  `src/app/styles.css`.
- Remap the legacy Tailwind `cyan-*` → saffron and `emerald-*` → teal so existing account
  screens inherit the refresh without a high-risk class rewrite.
- Replace Material Symbols with **Lucide** (`lucide-react`, ISC) through
  `components/Icon.tsx`. No icon font is loaded by the new shell.
- The studio keeps the original board's interaction model; only its chrome colours and icons
  change.

**Alternatives rejected:** adding another icon font (extra request, inconsistent metrics);
rewriting every Tailwind class in one PR (large regression surface); keeping Material
Symbols alongside Lucide (two visual languages).

**Consequences/limits:** some original-engine drawing colours remain in `data/themes.ts`
because they are board content, not chrome; the studio iframe still loads the legacy page's
fonts. A future pass can remove the unused Material stylesheet once the legacy entry is
retired.

## ADR-108 — Clean BrowserRouter paths with a legacy hash bridge (2026-11-27)

**Context:** The account shell used `HashRouter` so a static host needed no rewrites. The
owner asked for a normal commercial product URL (`/login`, `/app/projects`, `/admin`) while
old links in the legacy cloud panel, bookmarks and E2E fixtures still use `#/login`.

**Decision:**
- Use `BrowserRouter` for the account shell.
- Before rendering, and on `hashchange`/`popstate`, rewrite any `#/...` fragment to the same
  clean path with `history.replaceState`. Non-route anchors such as `#pricing` are untouched.
- Keep `/modern.html` as a compatibility entry that redirects to `/`; keep `/legacy.html`
  standalone.
- Cloudflare Pages already has an SPA fallback (`public/_redirects`), and Vite preview serves
  the same fallback.

**Alternatives rejected:** hash-only URLs (poor sharing/SEO and a visible `#` on every link);
dropping the bridge (breaks existing cloud-panel links and saved bookmarks).

**Consequences/limits:** any future deployment host must preserve the SPA fallback; the
service worker must keep serving `index.html` for navigation requests offline.

## ADR-109 — Organisation-scoped onboarding profile (2026-11-27)

**Context:** Onboarding was a local-only wizard (`localStorage`), so a second device or a
returning teacher lost the chosen role, subject, grades and goal. The owner asked for the
smart onboarding and customisation to be part of the account product.

**Decision:**
- Add `org_profiles` (one row per org, `org_id` primary key), `org_classes` and `org_subjects`
  with `org_id`, RLS enabled and forced, and cascade delete from `orgs`.
- Persist through `PUT /api/orgs/:orgId/onboarding` after the existing role check
  (`project.write`); `GET` returns the profile and lists. Saves are idempotent upserts.
- Keep the local draft as an offline fallback; never block onboarding if the API is older.
- Log `org.onboarding` with only ids/counts, no student data.

**Alternatives rejected:** a single JSON blob on `orgs` (harder to query/validate); a global
user profile (breaks multi-org membership and RLS isolation).

**Consequences/limits:** migration `0013` is additive; class/subject lists are replaced on
each save (not append-only history). Existing local-only profiles are not migrated.

## ADR-110 — Password recovery through Neon Auth endpoints (2026-11-27)

**Context:** The login screen had no recovery path. Neon Auth exposes
`POST /request-password-reset` and `POST /reset-password`; the client wrapper does not expose
a typed reset method in this version.

**Decision:**
- Call the two documented Neon Auth endpoints from the browser with
  `credentials: 'include'`; never put a service key in the client.
- Always show the same success copy for a reset request, regardless of whether the email
  exists, to prevent account enumeration.
- Require at least 8 characters and a matching confirmation before posting the new password;
  surface invalid/expired tokens with a link to request a new one.
- `redirectTo` is `${origin}/reset-password`; the owner must allow that origin/path in the
  Neon Auth project settings before production email delivery is considered tested.

**Alternatives rejected:** building a custom reset-token table and email sender (duplicates
Neon Auth, adds a paid email dependency); exposing the reset API through the Worker (extra
hop and secret handling for no benefit).

**Consequences/limits:** real inbox delivery and the allowed-redirect configuration are
**untested** here; the E2E mocks the two endpoints. A leaked reset link is single-use and
expires according to Neon Auth policy.

## ADR-111 — “Launch ready” is an evidence gate, not a label (2026-11-27)

**Context:** The owner asked for a commercially launchable product. Code polish can be
completed locally, but live providers, legal review, production/staging separation and a
restore drill cannot be proven in this runtime.

**Decision:** Do not mark the product commercially launched until every item in
`docs/PLAN.md` → `LAUNCH-GATE-01` has attached evidence. Keep working code-level items green
and record the exact owner-only blockers in `STATE.md` and the PR body.

**Consequences:** the PR may be mergeable as a launch-polish release while the product is
still **not** certified for commercial launch. That distinction is intentional and must not
be hidden in marketing copy.

## ADR-112 — Admin impersonation is a read-only preview (2026-11-27)

**Context:** The platform console offers an organisation preview for support. A true session
takeover would expose student data and weaken account security.

**Decision:** `POST /api/admin/orgs/:orgId/preview` returns aggregate counts and billing only,
never a substitute session. It is platform-owner only, rate-limited, audited as
`platform.org_preview`, and gated by the `admin_impersonation` feature flag.

**Alternatives rejected:** minting a user session for the owner (irreversible audit and privacy
risk); a hidden debug bypass (no audit trail).

**Consequences:** support cannot act as the customer; they can inspect and then use the normal
membership/invite path with the customer's consent.

## ADR-113 — Same-origin framing for the studio iframe (2026-11-27)

**Context:** `public/_headers` sent `X-Frame-Options: DENY` on every Pages response. The
account shell embeds the original engine at `/legacy.html?studio=1` in a same-origin iframe,
so Cloudflare Pages would have blocked the product's main studio surface even though local
Vite preview does not apply `_headers`.

**Decision:** send `X-Frame-Options: SAMEORIGIN`; keep `frame-ancestors` out of scope until a
CSP is introduced. Add `tests/unit/static-headers.test.ts` so a future hardening pass cannot
silently reintroduce `DENY`.

**Alternatives rejected:** removing the header (clickjacking exposure); proxying the engine
through a separate origin (extra deploy surface and cookie problems).

## ADR-114 — The email-verification gate follows runtime config, not a client constant (2026-11-27)

**Context:** The client always redirected unverified users to `/verify`, while the Worker
gate was configurable and had been switched off to unblock signup when email delivery was not
configured. That produced two sources of truth and could strand new accounts.

**Decision:** expose `GET /api/config` with `verificationRequired` and `authConfigured`; the
client follows it for sign-in and `/app`. Keep `REQUIRE_VERIFIED_EMAIL=0` in production and
staging until a real Neon Auth verification email and the `/reset-password` allowlist are
proven. The OTP screen and endpoints stay; enabling the gate is a one-variable change.

**Alternatives rejected:** hard-coding `true` (locks every new account when email is not
configured); hard-coding `false` (silently ignores the server gate); a client build flag
(requires a redeploy to change policy).

**Consequences/limits:** unverified accounts can use the app while the gate is off. This is a
deliberate launch trade-off and must be revisited at `LAUNCH-GATE-01`. `GET /api/config` is
public and exposes no secrets.

## ADR-115 — Workspace kind is owner-editable, platform kind is not (2026-11-27)

**Context:** Onboarding needs to create a shared/center workspace, and owners need to correct
the workspace type later. The existing `ORG_KINDS` list also contains `platform`, which must
never be selectable by a customer.

**Decision:** `PATCH /api/orgs/:orgId` accepts only `school`, `center`, `independent` and
`shared`, requires `org.manage`, and is audited. `platform` remains internal. The repository
`updateOrg` is covered by the Neon isolation test.

**Alternatives rejected:** allowing `ORG_KINDS` wholesale (a customer could claim platform
status); a database-only edit (no audit, no UI, error-prone).

**Consequences:** owners can rename and retype their workspace; platform provisioning stays
with the platform owner. Kind changes do not migrate boards or billing automatically.


## ADR-116 — Verification gate is 0 again until launch-gate email proof (2026-11-27)

**Context:** ADR-078/079 recorded a 2026-12-06 switch to `REQUIRE_VERIFIED_EMAIL=1` after an
SMTP test, but the runtime config in `wrangler-api.toml` and `.env.example` drifted back to
`0`, and `account-deletion.spec.ts` was skipped in the regular suite. A new signup could be
sent to `/verify` with no proven delivery path.

**Decision:** the source of truth is `GET /api/config` → `verificationRequired`, and both
production and staging set `REQUIRE_VERIFIED_EMAIL=0` until `LAUNCH-GATE-01` has evidence of
real Neon Auth verification delivery and the `/reset-password` allowlist. The OTP screen,
`sendVerificationOtp`, `verifyEmail`, and the server-side gate stay implemented; enabling the
gate is one variable after the proof.

**Alternatives rejected:** keeping `1` with untested delivery (locks every new account);
removing the verification code (loses the path we will need).

**Consequences:** unverified accounts can reach the app while the gate is off. This is a
documented launch debt, not a claim that email verification is certified. The client must
never hard-code the gate; it reads `/api/config`.

## ADR-117 — Restore the mandated provider order: Workers AI first, keyless last (2026-12-08)

**Context:** ADR-079 made keyless endpoints primary after a slow production lesson. The
project brief now states that its provider list overrides every earlier mention: Workers AI is
primary, then OpenRouter, then Pollinations, with keyless adapters only as an extra fallback
layer. The code still used the ADR-079 order.

**Decision:** `DEFAULT_PRIORITY` is now
`workers-ai 10 → openrouter 20 → pollinations 30 → blockrun 40 → ovhcloud 50 → freeai 60 →
kilo 70 → freellmapi 75 → codecraft 90`. `/app/admin/providers` can still override the order
per deployment. Production approval remains governed by `AI_APPROVED_PROVIDERS`; being in the
priority list does not approve a provider by itself.

**Alternatives rejected:** keeping keyless first (contradicts the current brief); removing
keyless adapters (loses the measured fallback that worked when Workers AI hit its daily
neuron cap).

**Consequences/limits:** when Workers AI returns 429 for the day, the router now spends one
failed call before falling through to OpenRouter/Pollinations/keyless. The 2026-12-08
benchmark shows that Workers AI is exhausted and BlockRun is the only provider that passed
that run, so availability during the rest of the UTC day depends on the fallback chain.
