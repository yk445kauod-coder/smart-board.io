# AGENTS.md — SmartBoard AI

هذا الملف هو مصدر الحقيقة لكل وكيل يعمل على هذا الريبو. اقرأه كاملاً قبل أي عمل،
ثم اقرأ `docs/STATE.md` و`docs/PLAN.md`. اشتغل على بند واحد في المرة.

---

## قرارات المالك — 2026-11-27 (تعلو أي ذكر سابق)

- **الواجهة الأساسية `/` هي تطبيق الحسابات الحديث**: Landing، تسجيل الدخول/إنشاء الحساب،
  التحقق، Onboarding الذكي، التخصيص/الإعدادات، المؤسسات والأدوار، والمكتبة و`/admin`.
  لا تعِد `/` إلى المحرك الأصلي.
- **الوكيل والسبورة يبقيان في المحرك الأصلي** (`App.tsx` + `components/` + `services/` +
  React Flow) دون إعادة كتابة. يُعرضان داخل `/studio` للزائر و`/app/studio` للحساب عبر
  iframe same-origin، ويشتركان في كوكي Neon Auth و`localStorage`.
- **لا تحذف المحرك الأصلي ولا المحرك الحديث**. `legacy.html` يظل مدخلاً مستقلاً للمحرك
  الأصلي، و`modern.html` يظل توافقاً للتطبيق الحديث. تغيير الـ stack يحتاج موافقة صريحة.
- **نظام التصميم الجديد**: تيل `#0F766E` + زعفران `#E8B45A` + ورق دافئ `#F3EFE6`،
  وأيقونات Lucide فقط في الواجهة الحديثة. المرجع `docs/DESIGN_SYSTEM.md` و
  `brand-assets/design-tokens.*`. لا تعِد Material Symbols إلى الواجهة الجديدة.
- **الملاحة بعد التسجيل**: الحساب الجديد يذهب إلى `/app/onboarding`، وبعد الإعداد يفتح
  `/app/studio`. تسجيل الدخول العادي يذهب إلى `/app/projects`. لا تكسر `return` الآمن.
- **السبورة الأصلية** تحفظ في Neon عبر `BoardDoc.legacy` و`CloudBoardModal`، وأي تغيير
  فيها يمر عبر `BoardCommand` (Zod). لا تحذف `legacy` من المخطط.
- **الاختبارات**: `pnpm verify` هو البوابة. E2E يستخدم Chromium النظام عبر
  `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium` في هذه البيئة إذا لم تكن متصفحات
  Playwright مثبتة. لا تُضعف اختباراً لينجح.

---

## قرارات المالك — 2026-12-27 (تعلو أي ذكر سابق)

- **الوكيل في المحرك الأصلي** (`App.tsx` + `services/ai` + `components/AISheet.tsx`) هو وكيل
  المنتج. لا Web Speech API إطلاقاً (لا STT ولا TTS). Gemini TTS مسموح؛ Gemini LLM ممنوع.
- Gemini API لا يُضاف كمزوّد LLM. Workers AI ثم OpenRouter ثم Pollinations هي سلسلة
  production، وCodeCraft للتطوير فقط.
- الحسابات و`/admin` في الواجهة الأساسية `/` (تطبيق `src/app`)؛ المحرك الأصلي يعرض زر
  «الحساب» الذي يفتح `/app/projects`. لا تحذف أي محرك.
- أي تعديل على السبورة يمر عبر `BoardCommand` (Zod)؛ والوكيل لا يستدعي إلا الأدوات المسجلة.
- سبورة المحرك الأصلي تُحفظ في Neon عبر `BoardDoc.legacy` و`CloudBoardModal`، مع حفظ تلقائي
  بعد أول ربط. لا تحذف `legacy` من المخطط؛ فهو العقد بين المحرك الأصلي والباكند.
- العودة من تسجيل الدخول إلى الاستوديو تستخدم `return=/app/studio`؛ لا تعِد المستخدم إلى
  صفحة الهبوط بعد ربط السحابة.
- أدوات الوكيل تشمل `duplicate` و`update.x/y` و`openPdf`/`openScience`/`openAtlas`؛
  لا تعطِ أوامر اللوحات إحداثيات، ولا تفقد `id` المصدر قبل النسخ.
- دليل السحابة الحقيقي: `tests/e2e/legacy-cloud-auth.spec.ts` (يتخطى بدون `E2E_EMAIL`)،
  ونتيجة 2026-11-27: 201 حفظ، ثم إعادة فتح بعد reload.

---

## تحديث 2026-11-27 — مسارات نظيفة و onboarding دائم واستعادة كلمة المرور

- الواجهة الحديثة تستخدم `BrowserRouter` بمسارات نظيفة (`/login`, `/app/projects`, `/admin`,
  `/studio`). `modern.tsx` يحوّل أي `#/...` قديم إلى المسار النظيف عند البدء وعند
  `hashchange`/`popstate`. لا تحذف الجسر قبل التأكد من عدم وجود روابط قديمة.
- `modern.html` يظل مدخلاً توافقياً ويحوّل إلى `/`. `legacy.html` مستقل ولا يُحذف.
- onboarding الذكي يُحفظ في `org_profiles` و`org_classes` و`org_subjects` (RLS مفروض)،
  عبر `GET/PUT /api/orgs/:orgId/onboarding`. لا تخزّن بيانات طلاب في هذه الجداول.
- استعادة كلمة المرور تستخدم `POST {NEON_AUTH}/request-password-reset` و`/reset-password`
  مباشرة من المتصفح؛ الرد عام لمنع كشف الحسابات. يجب إضافة أصل `/reset-password` في إعدادات
  Neon Auth قبل اعتبار البريد الحقيقي مختبراً.
- لا تعلن «جاهز للإطلاق التجاري» اعتماداً على هذه الملفات وحدها. البوابة في
  `docs/PLAN.md` → `LAUNCH-GATE-01` تحتاج أدلة المالك: مفاتيح المزودين، فصل staging/production،
  استرجاع مجرّب، ومراجعة قانونية بشرية.

---

## تحديث 2026-11-27 — تلميع تجاري: الملاحة، المؤسسة، بوابة التحقق

- شريط الديسكتوب: ستة روابط أساسية + قائمة «المزيد». لا تعِد صف الأربعة عشر رابطاً؛
  عند 1024px استخدم شريط الموبايل السفلي. أي رابط جديد يدخل «المزيد» أو يُحذف.
- تغيير نوع مساحة العمل من الإعدادات يمر عبر `PATCH /api/orgs/:orgId` بصلاحية
  `org.manage`. الأنواع المسموحة للعميل: `school, center, independent, shared` فقط؛
  `platform` داخلي ولا يُقبل من الـ API.
- «حساب مشترك» يُحفظ كـ profile role=`teacher` + org kind=`shared`. لا تضف قيمة
  `shared` إلى `OnboardingRole` دون migration وعقد مشترك.
- بوابة التحقق من البريد تُقرأ من `GET /api/config` (`verificationRequired`). لا تثبّتها
  في العميل. `REQUIRE_VERIFIED_EMAIL=0` في production/staging حتى يُثبت بريد Neon Auth
  وallowlist لـ `/reset-password`؛ عندها فقط فعّلها.
- ألوان النص الثانوي: `slate-500` (#75685A) على الورق، و`slate-400` على الخلفيات الداكنة.
  لا تستخدم `text-slate-400` على ورقة بيضاء.
- أي تغيير في السبورة/الوكيل يظل خارج هذه الجولة: المحرك الأصلي لم يُلمس.

---

## 0. قواعد التعامل مع هذا الريبو

- اقرأ `AGENTS.md` و`docs/STATE.md` و`docs/PLAN.md` أول كل جلسة، واشتغل على بند واحد في المرة.
- خطة قصيرة قبل الكود، و commits صغيرة.
- لا تقل إن شيئاً يعمل بدون تشغيله وإرفاق الناتج. ما لم تستطع اختباره اكتبه "غير مختبر".
- لا تحذف أو تُضعف اختباراً لينجح، ولا placeholders أو بيانات وهمية في الإنتاج.
- لو نفس الخطأ استمر 3 محاولات، سجّله وتوقف واسأل.
- اسأل قبل: تغيير الـ stack، migration مدمرة، حذف ملفات موجودة.
- لا push على main ولا commit لأسرار.
- نهاية كل مرحلة: حدّث STATE و PLAN و DECISIONS، وافتح PR فيه ما تغير وطريقة التجربة وناتج الأوامر وصور والحدود المعروفة والأسئلة المعلقة، ثم توقف.

### بنية الريبو الحالية (للملاحظة السريعة)

- `index.html` + `modern.tsx` + `src/app/` — **الواجهة الأساسية `/`**: Landing، الحسابات، Onboarding، المؤسسات، `/admin` (React Router + Neon Auth).
- `legacy.html` + `index-legacy.tsx` + `App.tsx`/`components/`/`services/` — **المحرك الأصلي والوكيل**، ويُعرض داخل `/studio` و`/app/studio` عبر iframe. React Flow + localStorage + حفظ Neon.
- `modern.html` — توافق/أرشيف للتطبيق الحديث، لا يُحذف.
- `worker/` — Worker قديم على **D1** (auth/billing/admin/orgs/push). **لا يُحذف**، وغير منشور كمسار إنتاج بعد قرار Neon. التفاصيل في `docs/MIGRATION_D1_TO_NEON.md`.
- `api/` — Worker API الإنتاجي (Hono + Neon Postgres + Neon Auth + Realtime + S3 storage).
- `shared/` — عقود Zod المشتركة بين الواجهة والـ API والاختبارات.
- `src/board/simulationRuntime.ts` — p5.js + Matter.js خام، يُحمّل كسولاً ويُحقن داخل sandbox فقط.
  لا تحمّلهما من CDN ولا تمنح الـiframe `allow-same-origin`.
- `db/` — مخطط Drizzle وmigrations وRLS وطبقة `withOrg`/`withUser`.
- `tests/unit/` — Vitest؛ `tests/integration/isolation.ts` — عزل RLS حقيقي؛ `tests/e2e/` — Playwright.
- `docs/` — PLAN / STATE / DECISIONS / MIGRATION_D1_TO_NEON / RLS / API / ADMIN.

### قرار المحرك (2026-12-07)

- المحرك الحديث (`src/app`) هو **واجهة المنتج الأساسية** على `/` للحسابات واللاندينج والـ onboarding و`/admin`.
- المحرك الأصلي (`App.tsx` + React Flow + `services/ai`) هو **السبورة والوكيل**، ويُعرض في `/studio` و`/app/studio`.
- أي تطوير جديد للسبورة يبدأ من المحرك الأصلي. لا تحذف أي محرك؛ الحذف يحتاج قراراً صريحاً.

### أوامر

```bash
pnpm install
pnpm verify        # lint + typecheck + test + build + e2e (نفس ما في CI)
pnpm dev           # واجهة Vite
pnpm api:dev       # wrangler dev للـ API
pnpm db:generate   # drizzle-kit generate
pnpm db:migrate    # drizzle-kit migrate (DATABASE_URL_UNPOOLED)
pnpm test          # vitest
pnpm test:isolation # عزل RLS (يتخطى نفسه بدون DATABASE_URL)
pnpm ai:probe:codecraft [model] # فحص حي لـCodeCraft؛ يحتاج CODECRAFT_API_KEY
pnpm e2e           # playwright
E2E_EMAIL=... E2E_PASSWORD=... pnpm e2e   # يشغّل اختبار المصادقة أيضاً
```

### D1 ← → Neon (تعارض واعٍ)

- الـ stack المعتمد **Neon Postgres**؛ لا يُستخدم D1 في أي كود جديد.
- `worker/` القديم (D1 + كلمات مرور محلية + billing + push) باقٍ للقراءة فقط حتى تقرر حذفه.
- لا كتابة مزدوجة ولا مزامنة بيانات بين D1 وNeon. خطة الترحيل والجدول المقابل في
  `docs/MIGRATION_D1_TO_NEON.md`.

### Neon Auth — فخ JWT

- `createAuthClient(url)` يعيد عميل Better Auth، و`client.getJWTToken()` يعيد **session token**
  وليس JWT. الـ Worker يتحقق من JWT عبر JWKS، لذلك نقرأ `GET {NEON_AUTH_BASE_URL}/token`
  بـ `credentials: 'include'` في `src/app/auth.tsx`.
- لا تضع أسرار S3/Realtime في المتصفح؛ الرفع والاشتراك يمران عبر الـ API.

### أسرار

- الأسرار في OpenHands Secrets و/أو Cloudflare secrets فقط. لا تُكتب في أي ملف أو log أو commit.
- `.env`, `.env.local`, `.dev.vars` في `.gitignore`. استخدم `.env.example` و`.dev.vars.example` بالأسماء فقط.

---

## قواعد المشروع

### المنتج
SaaS تعليمي: وكيل ذكاء اصطناعي (مساعد مدرس ومدرس خصوصي للطالب) يرسم على سبورة رقمية ويشرح بالصوت. العربي (RTL) أولاً ثم الإنجليزي. استخدام سهل بيد واحدة بقلم السبورة الرقمية.

المميزات الإلزامية:
- الوكيل: يحضّر السبورة بالرسوم والمحتوى والتنسيق والترتيب المناسب للدرس، يعدّل، يكمل، يفتح سبورة جديدة، يشرح درساً كاملاً بمدة محددة لطالب أو فصل بدون مدرس، ويفهم المنهج والكتب وملفات PDF.
- شرح صوتي، وبحث لحظي للتأكد من المعلومات مع ذكر المصادر.
- أدوات السبورة: قلم، كتابة، ممحاة، أشكال، ألوان، تنقل، سبورات متعددة، تعديل ونسخ ما كتبه الوكيل.
- Sticky notes، و PDF Lab، و Science Lab، و Atlas، وكلها يتحكم فيها الوكيل بالكامل.
- الأوضاع: Live و Whiteboard و Lesson و PDF و Library و Projects و Lessons و Agent control.
- الحسابات: مالك المنصة، مدرسة/سنتر، مدرس مستقل، حساب مشترك بين مدرسين، طالب.
- /admin لمالك المنصة: المؤسسات، المستخدمون والأدوار، الخطط والحدود، الاستهلاك (AI/TTS/PDF/تخزين/مقاعد)، الدفع اليدوي وأكواد التفعيل، تعليق وتفعيل، تغيير الخطة، تحويل وتصفير الرصيد، Impersonation مع Audit Log، Feature flags، تقارير الاستخدام والإيرادات.

### الكود الحالي والمرجع
- لا تعِد كتابة أو تحذف كوداً شغالاً بدون موافقة. لو الـ stack الحالي يخالف المطلوب، اعرض التعارض وخطة النقل وانتظر.
- **قرار المالك (2026-12-06):** أُلغي بروتوكول `whiteboard-ai-tutor` من المنتج. لا تُضِف `ProtocolBoard` أو `src/protocol` أو استوديو البروتوكول. المحرك المعتمد هو محركنا القديم: `shared/ai/protocol.ts` + `opsToCommands` + `BoardEditor` (Konva). `worker/src/protocol` بقايا الـD1 القديم غير المنشور فقط، ولا تُستخدم في أي مسار إنتاجي.

### الـ Stack
React + Vite + TypeScript strict و Tailwind و React Router. Cloudflare Pages للواجهة، و Workers مع Hono للـ API وراوتر النماذج. Neon للداتابيز (Postgres مع Drizzle) والمصادقة والتخزين والـ functions والـ realtime. Zod و Konva و pdf.js و MapLibre GL و KaTeX و Vitest و Playwright و pnpm. لا تستخدم D1: هذا القرار معتمد مني.

### قاعدة المجاني
ممنوع أي خدمة مدفوعة أو تطلب بطاقة. لو ميزة تحتاج شيئاً مدفوعاً، ابحث بالترتيب عن: (1) تنفيذها داخل المتصفح، (2) مكتبة مفتوحة المصدر، (3) حصة مجانية من Cloudflare، (4) خدمة خارجية مجانية شروطها تسمح باستخدامنا. وثّق الرخصة والحدود وماذا يحدث عند انتهائها في DECISIONS.md. لو لا يوجد حل، قل ذلك صراحة ولا تزيّف الميزة.

نقاط البداية (تحقق من شروطها الحالية قبل الاعتماد):
| الاحتياج | الحل المجاني |
|---|---|
| الذكاء الاصطناعي | Workers AI (10,000 Neurons يومياً، وبعدها تفشل الطلبات) |
| تحويل الكلام لنص | Whisper على Workers AI (مخطط)؛ Web Speech API ممنوع نهائياً |
| نطق العربي | Gemini TTS عبر `/api/tts` (مسموح من المالك)؛ Web Speech API ممنوع |
| PDF و OCR | pdf.js و Tesseract.js داخل المتصفح |
| البحث | Wikipedia API أولاً، وأي بحث ويب أوسع يحتاج موافقتي |
| الخرائط | MapLibre مع OpenFreeMap (بدون ضمان تشغيل، فاجعل المصدر قابلاً للتبديل) |
| العلوم | محاكاة PhET (راجع رخصتها وشروط الاستخدام التجاري) و 3Dmol.js، وبيانات جدول دوري مفتوحة |
| الملفات | Neon object storage خلف واجهة تخزين قابلة للتبديل، مع IndexedDB للعمل بدون نت |

ممنوع: استخدام Gemini API كمزوّد LLM (شروطها تمنع التطبيقات التي يستخدمها من هم أقل من 18). Gemini TTS مسموح فقط للصوت. ولا تستخدم ai-gateway.vivorax.online (متوقف).

حدود Workers المجاني: 10ms CPU للطلب و100 ألف طلب يومياً و50 subrequest. لذلك المعالجة الثقيلة في المتصفح، ورد الـ AI يمر streaming، ولا hashing لكلمات مرور داخل الـ Worker. راجع حدود Neon المجانية لكل خدمة ووثقها.

### إعداد Neon (ضمن المرحلة 1)
Set up this app on Neon.
1. `npm i -g neon@latest`. If that fails, use `npx neon@latest` in place of `neon`.
   Authenticate with NEON_API_KEY from the environment. If a neon command opens a browser sign-in, tell me to finish it there. If that times out or fails, ask me to run `neon login`, then retry.
2. In the project root:
   `neon init -y --org-id org-floral-frog-00010642 --project-id lingering-fog-56895681 --branch production --services postgres,auth,object-storage,functions,realtime`
3. `neon deploy`. It provisions the services in neon.ts and pulls their env vars into `.env.local` (or `.env` if it exists).
4. Wire each service into the app's code using those env vars. Consult the installed Neon agent skills for best practices, e.g., what database driver to use given the app architecture and hosting runtime.
5. Prove it works: `npm run build` must pass, then start the app, each wired service must be tested to prove it works end to end.
6. Report what changed, the command output that proves step 5, and anything that failed.

أدوار الخدمات:
- postgres: بيانات التطبيق. auth: إيميل وباسورد بدون Google. object-storage: ملفات PDF والصور. realtime: مزامنة Live mode. functions: المهام الطويلة التي لا تناسب Workers فقط.
- الـ Worker يتحقق من جلسة Neon Auth في Hono لكل طلب محمي.
- تأكد أن .env و .env.local و .dev.vars في .gitignore قبل أي commit.
- لو خدمة غير متاحة في الخطة المجانية أو طلبت بطاقة، لا تفعّلها وأبلغني.
- راجع إيميلات التحقق واستعادة الباسورد وشروط من هم أقل من 18.

### راوتر النماذج المجانية (إلزامي)
- ادرس https://github.com/cheaper-inference/OmniRoute و https://github.com/tashfeenahmed/freellmapi (رخصة MIT): قائمة المزودين، والـ failover، وتتبع الحصص. هما خوادم Node وليسا مصممين للـ Workers حسب المعروف، فابنِ راوتر خفيفاً بـ TypeScript داخل الـ Worker بنفس الفكرة.
- مزود واحد = adapter واحد متوافق مع OpenAI. الإضافة والإيقاف بالإعدادات من /admin بدون تعديل كود.
- اختيار حسب المهمة (رسم، شرح، رؤية، صوت)، و fallback عند 429 أو 5xx أو رد لا يطابق BoardCommand، مع circuit breaker وتتبع حصة كل مزود في Postgres.
- رتّب الموديلات باختبار فعلي على دروس عربية (صحة JSON، دقة الرسم، السرعة)، لا بالاسم. وثّق النتائج.
- لكل مزود سجّل في DECISIONS.md: رابط الشروط، هل يسمح بالاستخدام التجاري، وبمستخدمين أقل من 18، وهل يتدرب على البيانات. لا يدخل production مزود شروطه لا تسمح أو غير واضحة.
- ممنوع: تعدد الحسابات للتحايل على الحصص، ومزودون عبر cookies المواقع أو اشتراكات شخصية، وأي endpoint مجهول.
- المزودون keyless: ابحث عنهم وأضفهم بـ adapters. المسموح في production فقط خدمة معروفة تعلن رسمياً عن استخدام بدون مفتاح وشروطها تسمح باستخدامنا، والباقي للتطوير ببيانات تجريبية.
- حدود keyless غالباً لكل IP، وطلبات Workers تخرج من عناوين مشتركة: اختبر من Worker منشور فعلاً، ولو الشروط تسمح بالنداء من المتصفح فاستخدمه للمحتوى غير الشخصي فقط.
- **قرار المالك 2026-12-06:** الـkeyless هي الطبقة الأساسية، وBlockRun أول مزود، ثم OVHcloud ثم Free.ai ثم Kilo؛ المزودون بالمفاتيح (Workers AI/OpenRouter/Pollinations) fallback لأن حصصهم أقل. كل ردود keyless تمر بنفس التحقق، وتبقى `prompt-only` بلا PII/PDF/سبورة.
- نقاط بداية keyless (فحص 2026-11-27، أعد التحقق):
  - OVHcloud AI Endpoints المجهول: طلبان في الدقيقة لكل IP ولكل موديل. أساسي #2 في production منذ 2026-12-06 (ADR-079).
  - LLM7: لا تستخدمه.
  - Pollinations: المسار القديم بدون مفتاح وحدوده غير منشورة، والحالي يطلب مفتاحاً: تطوير فقط.
  - https://github.com/0xzr/freellmpool (MIT، Python): مرجع لقائمة المزودين وأداة تجربة محلية، وليس للـ Workers.
- اسمح بإضافة OmniRoute أو FreeLLMAPI كمزود خارجي (base URL و key) للتطوير فقط.
- المفاتيح أنا من يضيفها في Cloudflare secrets. اكتب لي قائمة بالمفاتيح المطلوبة وروابط استخراجها، واستمر بالـ mock حتى أضيفها.
- أسماء المفاتيح في قسم "المفاتيح". اقرأها من البيئة فقط، ولا تطبعها أو تكتبها في أي ملف أو commit أو log.

### المزودون المعتمدون (تغلب على أي ذكر آخر)
1. **BlockRun (keyless، الأساسي):** `nvidia/nemotron-3.5-bolt`، 30/min + 300/hr لكل IP.
2. **OVHcloud AI Endpoints (keyless):** Mistral 24B، 2/min لكل IP.
3. **Free.ai (keyless):** `qwen7b`، 60 RPM / 30K tokens/day.
4. **Kilo Gateway (keyless):** `nemotron-3.5-lightning:free`، 200/hr.
5. **Workers AI:** fallback أول عند فشل keyless؛ 10,000 Neurons/day.
6. **OpenRouter** (موديلات :free): مفتاح OPENROUTER_API_KEY.
7. **Pollinations:** مفتاح POLLINATIONS_API_KEY. تأكد من الحصة المجانية الفعلية للمفتاح.
8. **Gemini:** محذوف كمزوّد LLM بقرار المالك 2026-12-27. لا يُستخدم إلا لـ Gemini TTS عبر `/api/tts`.
9. **CodeCraft** (https://codecraftapi.com/v1): للتطوير ببيانات وهمية فقط، ومقفول في production.
- `AI_APPROVED_PROVIDERS` في production = `blockrun,ovhcloud,freeai,kilo,workers-ai,openrouter,pollinations`.
- كل keyless `prompt-only`؛ لا تُرسل أسماء طلاب/بريد/هاتف/PDF. مراجعة شروط BlockRun/Kilo التجارية وأقل من 18 ما زالت مفتوحة لكن المالك قبل المخاطرة لتوفير الحصة.
- Workers AI و OpenRouter و Pollinations لا تدخل production قبل مراجعة شروطها وتوثيقها. Gemini API كمزوّد LLM ممنوع نهائياً.
- **TTS:** Web Speech API ممنوع نهائياً بقرار المالك 2026-12-27. الصوت يمر عبر
  Gemini TTS في `functions/api/tts.ts` (`/api/tts`)، والمفتاح في Cloudflare secrets فقط.
  لا تُعِد أي مزوّد صوت آخر بلا مراجعة شروط وأذن.
  BelMasry من وزارة الاتصالات مجاني لكنه يتطلب حساب Keycloak وليس keyless؛ لم يُدمج.

### المفاتيح (أنا أضيف القيم)
| الاسم | الاستخدام | مكانه |
|---|---|---|
| CLOUDFLARE_ACCOUNT_ID | النشر | OpenHands Secrets |
| CLOUDFLARE_API_TOKEN | النشر (أقل صلاحيات: Pages و Workers AI) | OpenHands Secrets |
| OPENROUTER_API_KEY | مزود احتياطي | Secrets + Cloudflare secrets |
| POLLINATIONS_API_KEY | مزود احتياطي | Secrets + Cloudflare secrets |
| GEMINI_API_KEY | Gemini TTS فقط (ليس LLM) | Secrets + Cloudflare secrets |
| CODECRAFT_API_KEY | CodeCraft: https://codecraftapi.com/v1 (متوافق مع OpenAI). الخطة المجانية: 500 ألف token شهرياً و100 طلب في الدقيقة. للتطوير فقط | OpenHands Secrets و .dev.vars فقط |
| NEON_API_KEY | أوامر Neon بدون متصفح | OpenHands Secrets فقط |

- Workers AI يعمل من داخل الـ Worker عبر AI binding بدون مفتاح إضافي.
- متغيرات خدمات Neon يسحبها `neon deploy` تلقائياً.
- أنشئ .env.example و .dev.vars.example بالأسماء فقط، وتأكد أن .env و .dev.vars في .gitignore.
- لو مفتاح غير موجود: عطّل مزوده واستخدم mock، واذكر الناقص في التقرير ولا تتوقف.

### قواعد المعمارية
- أي تغيير في السبورة يمر عبر BoardCommand واحد (Zod): المستخدم والوكيل وكل الأدوات. منه undo/redo والحفظ والإعادة.
- كل أداة تسجل tools بأنواع محددة، والوكيل لا يستدعي غيرها.
- مزودو LLM و TTS و STT والبحث خلف interfaces، مع mock للاختبارات. لا مفاتيح في المتصفح.
- لا تثق في رد الموديل: تحقق من كل op، أصلح أو ارفض (محاولتان). أي op ناقصة خطأ وليست سبورة فارغة ناجحة.
- الحسابات الهندسية ومنع تداخل النصوص في الكود لا في الموديل.
- كل استعلام يمر بطبقة واحدة تفرض org_id، ومعها RLS في Postgres حيث أمكن، مع اختبارات عزل. خصم الرصيد atomic مع ledger.
- حدود يومية للـ AI لكل مستخدم ومؤسسة وللمنصة، مع زر إيقاف. عند انتهائها تبقى السبورة والحفظ شغالين.
- بيانات الطلبة: أقل قدر ممكن، ولا تظهر في اللوجات.

### المراحل (PR لكل مرحلة، فرع phase-N)
1. **السبورة والحسابات:** الأساس و CI، السبورة وكل أدواتها و sticky notes، الحسابات والمؤسسات والأدوار وعزل البيانات، المشاريع والمكتبة.
2. **المدرس الذكي (أول إصدار):** راوتر النماذج، الوكيل (رسم ومقاطعة وتعديل وإكمال)، الصوت، البحث بمصادر، PDF Lab، Lesson و Live و Agent control. تنتهي ببوابة الإطلاق.
3. **المنصة والمعامل:** الخطط والأرصدة و /admin الكامل، Atlas، Science Lab. تنتهي بإعادة بوابة الإطلاق.

داخل المرحلة لا تتوقف: بعد كل بند تحقق، commit، push للفرع، علّم في PLAN.md، وكمّل. لو بند متعطل أو يحتاج قراري سجّله في STATE.md، اجعله خلف feature flag مقفول، وكمّل الباقي.
في Science Lab ادمج فقط المشاريع ذات الرخص الواضحة التي تسمح باستخدامنا.

### بوابة الإطلاق (كل بند بدليل)
- أمر واحد `pnpm verify` يشغل lint و typecheck و tests و build و E2E، ونفسه يعمل في CI ويمنع النشر عند الفشل.
- staging و production بداتابيز منفصلة، و backup واسترجاع مجرّبين فعلاً، وطريقة rollback.
- اختبارات صلاحيات لكل endpoint، و validation و rate limiting و security headers، والأسرار في Cloudflare secrets فقط.
- error logging و health check.
- تجربة على موبايل وتابلت وشاشة كبيرة، ومع نت ضعيف ومقطوع، ولا ضياع بيانات عند التحديث.
- مسودة خصوصية وشروط، وحذف الحساب والبيانات، وموافقة ولي الأمر (تحتاج مراجعة قانونية بشرية).
- docs/RELEASE_REPORT.md: كل بند ناجح أو فاشل أو غير مختبر. أي بند غير ناجح يعني "غير جاهز للإنتاج".

### قواعد الشغل
- اقرأ AGENTS.md و STATE.md و PLAN.md أول كل جلسة، واشتغل على بند واحد في المرة.
- خطة قصيرة قبل الكود، و commits صغيرة.
- لا تقل إن شيئاً يعمل بدون تشغيله وإرفاق الناتج. ما لم تستطع اختباره اكتبه "غير مختبر".
- لا تحذف أو تُضعف اختباراً لينجح، ولا placeholders أو بيانات وهمية في الإنتاج.
- لو نفس الخطأ استمر 3 محاولات، سجّله وتوقف واسأل.
- اسأل قبل: تغيير الـ stack، migration مدمرة، حذف ملفات موجودة.
- لا push على main ولا commit لأسرار.
- نهاية كل مرحلة: حدّث STATE و PLAN و DECISIONS، وافتح PR فيه ما تغير وطريقة التجربة وناتج الأوامر وصور والحدود المعروفة والأسئلة المعلقة، ثم توقف.

## Phase 2 AI — حالة التنفيذ (2026-12-01)

- الراوتر: `shared/ai/router.ts` (fallback + تحقق Zod بمحاولتين + circuit breaker).
  المحولات: `api/ai/providers.ts` (Workers AI REST / OpenRouter / Pollinations / CodeCraft للتطوير / mock).
- البروتوكول: `shared/ai/protocol.ts` — `{title, say, ops}` على 1600×900 ثم `BoardCommand` واحد.
- الواجهة: زر «المدرس الذكي» في `BoardEditor` → `src/ai/AgentPanel.tsx`؛ الصوت عبر `src/ai/speech.ts`.
- الاستهلاك: جدول `ai_usage` + RLS + حدود يومية (300/مؤسسة، 60/مستخدم افتراضياً).
  `input_tokens`/`output_tokens` تُكتب من `usage` الذي يعيده المزود (OpenAI/Anthropic/Workers AI)،
  وتبقى NULL إذا لم يرسله المزود. `finish_ai_usage` الآن 7 وسائط مع defaults.
- محلياً بلا مفاتيح: ضع `AI_MOCK=1` في `.dev.vars`. لا تضع مفاتيح في الريبو.
- في production: `FEATURE_AI_AGENT=1` مطلوب، و`AI_APPROVED_PROVIDERS` بقائمة المزودين
  المراجَعين فقط؛ القائمة الفارغة تعني تعطيل الوكيل. لا `[ai]` binding في `wrangler-api.toml`
  لأن `wrangler dev` يطلب توكن Cloudflare لفتح remote proxy؛ Workers AI عبر REST.
- ما لم يكتمل: streaming/مقاطعة/إكمال، STT، بحث بمصادر، PDF Lab/OCR، Live، benchmark عربي.

## Phase 2 — streaming (2026-12-01)

- البث: `POST /api/orgs/:orgId/ai/lesson/stream` (SSE) + `shared/ai/scanner.ts`.
- العميل: `src/ai/stream.ts`، والإيقاف عبر `AbortController`؛ «أكمل» يرسل `mode=continue` مع `doc`.
- لا fallback بعد بث جزء؛ المزودون الحقيقيون غير مختبرين، والـ mock يبث أجزاء للاختبار.

## Phase 2 — STT (2026-12-01)

- `src/ai/recognition.ts` لا يستخدم Web Speech API افتراضياً؛ STT معطّل حتى يُضاف Whisper (Workers AI).
- زر «استمع» في `AgentPanel` يضيف النص النهائي للطلب؛ غير مختبر بميكروفون حقيقي.
- Whisper على Workers AI لم يُنفّذ بعد.

## Phase 2 — PDF Lab (2026-12-01)

- `src/pdf/PdfLab.tsx` يحمّل `pdfjs-dist` ديناميكياً ويعرض/يستخرج نصاً في المتصفح.
- `pdfText` يمر إلى `AgentPanel` ثم `POST /ai/lesson[/stream]` بحد 12k/20k، ويُوسم كبيانات غير موثوقة.
- OCR (P2-PDF-02) غير منفذ؛ PDF الممسوح يعرض رسالة «لا يوجد نص».

## Phase 2 — OCR (2026-12-01)

- `tesseract.js` 7 يُحمَّل ديناميكياً داخل PDF Lab؛ OCR للصفحة الحالية مع اختيار `ara+eng`/`ara`/`eng`.
- بيانات اللغة من CDN (`@tesseract.js-data`) وليست مضمونة؛ العربية غير مقاسة.
- `tests/fixtures/scanned.pdf` صورة بلا طبقة نص، وE2E يتحقق من OCR ومن وصول النص للوكيل.

## Phase 2 — Lesson timer + offload (2026-12-01)

- `src/ai/lessonClock.ts` حساب نقي للمدة/المتبقي/التقدم؛ المؤقت في `AgentPanel` محلي.
- `audience` (`class`/`student`) يمر في `AiLessonRequest` ويظهر في `buildLessonMessages`.
- **لا تنقل PDF/OCR إلى الخادم** بدون موافقة/خصوصية؛ راجع `docs/OFFLOAD.md`.
- Neon Functions مجانية لكنها للمهام الطويلة، وليست حلاً لثقل حزمة الواجهة.

## Phase 2 — Live mode (2026-12-01)

- `src/live/useLiveBoard.ts` يشترك في sealed query؛ تحقق من `doc` بـ`BoardDoc.safeParse` قبل العرض.
- `BoardEditor readOnly` يمنع التحرير/الأدوات ويستقبل تحديثات `initialDoc` دون فقدان العرض.
- Live chunk lazy في `BoardPage`؛ لا تستورد `@neon/realtime/client` في الحزمة الأساسية.
- الرابط يتطلب حساباً وعضوية في نفس المؤسسة؛ لا تبنِ مشاركة مجهولة بدون قرار أمني.

## Phase 2 — Agent control (2026-12-01)

- كل خطوة وكيل تُطبق بـ`commitBatch` (معاملة تاريخ واحدة)؛ لا تعُد إلى حلقة `commit` لكل أمر.
- «تحكم الوكيل» افتراضي مفعل؛ عند إيقافه تُعرض الخطوات وتُسمع بلا تعديل السبورة.
- سجل الوكيل في الذاكرة؛ زر التراجع يتحقق من عمق `past` قبل `undo` حتى لا يمحو رسم المستخدم.

## Phase 2 — Gate hardening (2026-12-01)

- `pnpm verify` يبدأ بـ`check:secrets`؛ لا تتجاوز فشله.
- عند إضافة مسار API، أضفه إلى `tests/unit/api-permissions.test.ts` ومصفوفة RBAC إن كان محموماً.
- E2E `responsive.spec.ts` يغطي 390/768/1440؛ لا تدّعِ دعم قلم/لمس حقيقي بلا اختبار جهاز.

## Phase 2 — Offline shell (2026-12-01)

- `pnpm e2e` يبني ثم يشغّل `vite preview` (4173)؛ لا تفترض dev server. E2E يحتاج API على 8787.
- Service Worker يسجّل في production فقط ويستخدم `ignoreVary: true` عند مطابقة أصول Vite.
- عند تغيير shell/assets ارفع `CACHE` في `public/sw.js`، وإلا بقي عميل قديم على نسخة قديمة.
- لا تخزّن التوكن في localStorage؛ المخزّن هو معرف/بريد المستخدم وملخص المؤسسات فقط.

## Phase 2 — Legal + account erasure (2026-12-01)

- الصفحات `/privacy`, `/terms`, `/guardian-consent` مسودات؛ لا تقدمها كنهائية.
- `DELETE /api/me` يحتاج `{confirm:"DELETE"}` ويحذف البيانات ثم مستخدم Neon Auth عبر
  `public.delete_auth_user(uuid)` (security definer) لأن `/delete-user` العام يعيد 404.
- أي تغيير في مخطط `neon_auth` يتطلب مراجعة الدالة؛ لا تمنح `app_user` صلاحية مباشرة على schema المصادقة.

## Phase 2 — Storage (2026-12-01)

- `api/storage.ts` هو الحد الوحيد: `put/get/list/delete`، `S3Storage` و`MemoryStorage`.
- كل ملف تحت `${orgId}/`؛ ارفض أي مفتاح لا يبدأ بالبادئة أو يفشل `assertSafeKey`.
- الكاش: `private, max-age=31536000, immutable` + ETag/304. لا تضف CDN cache عاماً
  للملفات الخاصة؛ استخدم Cache API بعد المصادقة إن لزم.
- الرفع ≤10 MB وأنواع `ALLOWED_UPLOADS` فقط؛ لا مفاتيح S3 في المتصفح.

## Phase 2 — Storage quotas (2026-12-01)
- `storage_usage` (per org) + `storage_budget` (single project row) are the hard free-tier guard.
- Every upload must call `reserveStorage` before S3, then `commitStorage`; on S3 failure
  `releaseStorage`; on delete `releaseCommittedStorage`. Do not write to S3 outside this path.
- Defaults are 4.5 GB per org/platform; override only with `STORAGE_*_LIMIT_BYTES` and document.
- `pnpm storage:backfill` reconciles S3 → accounting; pause uploads first.

## Desktop (Tauri 2)
- `src-tauri/` wraps the existing web build; do not fork the board UI.
- `pnpm desktop:dev` / `pnpm desktop:build`; Linux needs `libwebkit2gtk-4.1-dev`.
- `.deb`/`.rpm` are the school distribution path; AppImage is for testing.
- No Windows/macOS school release without signing/notarization; no webOS/ROS claims without
  a defined target. See `docs/PLATFORMS.md`.

## Android (Tauri 2)
- `pnpm android:init` then `pnpm android:build`; needs JDK 21, Android SDK, NDK 27.
- `pnpm android:release` builds the universal arm64/armv7/x86/x86_64 release APK, zipaligns and signs it
  with the keystore in `~/.config/smartboard-android/` (outside git). Output is `dist-android/`.
- Debug/release APK is one app; roles gate student/teacher/centre/admin.
- Release APK must be signed with a production keystore kept outside git; test keys are not distribution.
- Direct APK/MDM distribution only; no Google Play (ADR-036). Back up the keystore and password;
  bump `version` in `src-tauri/tauri.conf.json` before shipping an update.
- APK Studio is not a build tool and must not be used to repackage the app.


## Phase 2 — AI quota + provider probes (2026-12-02)

- **الحصة الذرية:** `ai_quota_reservations` (خارج RLS، بلا grants لـ`app_user`) +
  `ai_platform_settings`، ودوال `SECURITY DEFINER`: `ai_is_enabled`, `set_ai_enabled`,
  `ai_quota_snapshot`, `reserve_ai_usage`, `finish_ai_usage`, `release_ai_usage`.
  `reserve` يأخذ `pg_advisory_xact_lock` ويتحقق من `app.current_org_id`/`user`.
- **الحدود:** 3000 منصة / 300 مؤسسة / 60 مستخدم يومياً (UTC)، عبر
  `AI_DAILY_PLATFORM_LIMIT`, `AI_DAILY_ORG_LIMIT`, `AI_DAILY_USER_LIMIT`.
  عند النفاد: `429 ai_daily_limit_reached`؛ السبورة والحفظ يعملان.
- **الإيقاف العام:** `PATCH /api/orgs/:orgId/ai/control` (يتطلب `org.manage` + بريد/معرّف
  داخل `PLATFORM_ADMIN_EMAILS`/`PLATFORM_ADMIN_USER_IDS`)؛ الواجهة في `/app/settings`.
  `GET /ai/usage` يعرض الاستهلاك والحدود. تغيير الزر يُسجَّل `ai.control` في `audit_log`.
- **التحقق:** `pnpm verify` → 108 اختباراً، `ISOLATION PASS`، build 768 modules،
  e2e 10 passed/4 skipped. اختبارات الحصة: 5 حدود + 5 API + 3 محولات؛
  اختبارات الأخطاء: 9 كتالوج/retry + 4 مسار API + 3 router + 1 Wikipedia + 1 CodeCraft 402 + 2 سياسة حفظ + 4 عميل API + 3 بث SSE.
- **المزودون:** Pollinations صُحح إلى `https://text.pollinations.ai/openai` + `openai-fast`
  (المسار القديم 404). CodeCraft dev-only، `CODECRAFT_MODEL` افتراضي `gpt-5.5`؛
  `GET /v1/models` 200 (33 موديلاً) لكن الإكمال **402 `insufficient_quota`**
  (Billing verification failed) لكل موديل/طريقة إرسال. المحول يصنّفه non-retryable
  ويتجاوزه؛ يبقى dev-only. الحل الوحيد: تفعيل خطة CodeCraft المجانية (0.5M/شهر)
  أو إضافة رصيد من لوحة التحكم، ثم إعادة `pnpm ai:probe:codecraft`. لا توجد حيلة كود.
  OpenRouter `openrouter/free` 200. الشروط لم تُراجع بعد، و`AI_APPROVED_PROVIDERS`
  يبقى فارغاً في production.
- **مصفوفة الأخطاء:** كل خطأ API يحمل `code` ثابتاً من `shared/errors.ts`؛ الواجهة تعرض
  النسخة العربية من الكتالوج. لا تُعِد `transaction` بعد بدئها؛ S3/PUT فقط يعيد المحاولة
  على نفس المفتاح. `ProviderError.retryable=false` لـ401/402/403/404.
- **التالي:** `P2-GATE-01` (بوابة الإطلاق) بعد دمج P2-ERR-01. لا تبدأ بنداً جديداً
  قبل تحديث STATE/PLAN/PR.

---

## 12. رحلة المنتج (2026-12-07)

- `/` — Landing مع `DemoTheater` (4 مشاهد حقيقية، تشغيل تلقائي بلا سرد صوتي).
- `/app/onboarding` — المرشد: دور + مادة/صفوف + مشروع/سبورة + دليل. يخزّن محلياً.
- `/app/study` — سبورة طالب محلية مع AgentPanel وPDF Lab؛ ليست مزامنة سحابية.
- `/app/boards/:id?live=1&share=...` — عرض مباشر read-only + `LiveInteractions`.
- `live_events` — إشارات الفصل (hand/chat/question) عبر
  `GET/POST /api/orgs/:orgId/boards/:boardId/live/events` و`PATCH .../:eventId`.
- `/admin` — alias إلى `/app/admin`؛ `platformAdmin` بلا مشاريع يُحوَّل إلى `/app/admin`.
- **لا تضع منطق Live في localStorage**: الأحداث تمر عبر API/Postgres وRLS.
- **PDF Lab** يضيف الصفحة كصورة `image`؛ لا ترفع PDF للخادم في هذا المسار.
- **المرشد** لا يغيّر دور العضوية؛ دور الطالب الحقيقي يأتي من دعوة المدرس.
- قبل أي تغيير: `corepack pnpm typecheck && corepack pnpm lint && corepack pnpm test && corepack pnpm build`.
  `pnpm` غير موجود مباشرة في هذه البيئة؛ استخدم `corepack pnpm`.
