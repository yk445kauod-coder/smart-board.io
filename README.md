<div align="center">

<img src="brand-assets/readme/logo-256.png" width="112" alt="SmartBoard AI" />

# SmartBoard AI

**سبورة صفية تفهم الدرس، ترسمه، وتشرحه بصوتها.**

مبنية للعربي أولاً، ومصممة لتُستخدم بيد واحدة على سبورة رقمية أو تابلت.
ليست عرض شرائح جديداً؛ هي مساحة عمل للمدرس والطالب، مع وكيل ذكاء اصطناعي يكتب على السبورة فعلياً.

[![Status](https://img.shields.io/badge/status-phase%201%20%C2%B7%20unified%20shell-0F766E?style=flat-square)](#الحالة-والخطة)
[![Stack](https://img.shields.io/badge/stack-React%2019%20%2B%20Hono%20%2B%20Neon-080D1E?style=flat-square)](#التقنيات)
[![Verify](https://img.shields.io/badge/one%20command-pnpm%20verify-059669?style=flat-square)](#التحقق)

[النسخة التجريبية](https://smartboard-eg.pages.dev) ·
[الخطة](docs/PLAN.md) ·
[الحالة](docs/STATE.md) ·
[القرارات](docs/DECISIONS.md) ·
[API](docs/API.md)

</div>

![SmartBoard AI — تصور بصري للرؤية](brand-assets/readme/hero.jpg)

<sub align="center">تصور بصري للرؤية، وليس لقطة من الإصدار الحالي. الميزات المنفذة مدرجة أدناه.</sub>

---

## مدخل المنتج الموحّد (2026-11-27)

- `/` هو تطبيق الحسابات: اللاندينج، تسجيل الدخول/إنشاء الحساب، التحقق، Onboarding الذكي،
  المؤسسات والأدوار، المكتبة، الإعدادات، و`/admin`.
- `/studio` (للزائر) و`/app/studio` (للحساب) يعرضان **المحرك الأصلي والوكيل كما هما** داخل
  إطار same-origin، مع مشاركة جلسة Neon Auth و`localStorage`.
- `legacy.html` يظل مدخلاً مستقلاً للمحرك الأصلي. لا يُحذف أي محرك.
- التصميم الجديد: ورق دافئ `#F3EFE6`، تيل `#0F766E`، زعفران `#E8B45A`، وأيقونات Lucide.
  المرجع `docs/DESIGN_SYSTEM.md`.

## لماذا SmartBoard؟

السبورة هي المكان الذي يحدث فيه الدرس، لكن معظم أدوات الـ AI تخرج منه: تفتح نافذة دردشة،
تكتب نصاً، ثم تطلب من المدرس أن ينقله إلى السبورة. SmartBoard تعكس الاتجاه:

> **الوكيل يرسم على السبورة، والمدرس يبقى صاحب القرار.**

كل تغيير — من المستخدم أو الوكيل أو أي أداة — يمر عبر `BoardCommand` واحد ومخطط Zod واحد.
من هذا المسار الواحد يأتي التراجع، والإعادة، والحفظ التلقائي، والتشغيل، والتدقيق.

## ما الموجود فعلاً الآن

| | |
| :--- | :--- |
| 🖊️ **سبورة كاملة** | قلم، هايلايتر، ممحاة، نص، ملاحظات لاصقة، مستطيل/دائرة/مثلث، خط/سهم، تحديد وتحريك وتحجيم، ألوان، أحجام، تكبير/تصغير، PNG، تراجع/إعادة. |
| 🤖 **وكيل يرسم** | بروتوكول `{title, say, ops}`، بث SSE خطوة بخطوة، إيقاف، إكمال من حالة السبورة، تحقق من كل عملية، وإصلاح/رفض الردود غير الصالحة. |
| 🎙️ **صوت وفهم** | شرح صوتي عبر TTS خلف `/api/tts` (يحتاج مفتاحاً)، وبحث Wikipedia مع عرض المصادر وتمريرها للوكيل؛ STT معطّل حتى يُنفّذ Whisper. |
| 📚 **PDF Lab + OCR** | عرض PDF وتحديد واستخراج نص، و OCR عربي/إنجليزي داخل المتصفح عبر Tesseract؛ لا رفع للملف. |
| ⏱️ **Lesson mode** | مدة 1–90 دقيقة، مؤقت بدء/إيقاف/استئناف/تصفير، شريط تقدم، واختيار جمهور `فصل` أو `طالب واحد`. |
| 🎛️ **Agent control** | مفتاح «تحكم الوكيل» (تعديل/معاينة)، سجل لكل خطوة مع عدد العمليات والوقت، وتراجع لآخر خطوة كمعاملة واحدة. |
| 🔴 **Live mode** | رابط مشاهدة للطلاب في نفس المؤسسة، عرض **للقراءة فقط** عبر Neon Realtime، وتحديث بعد حفظ المدرس. |
| 🏢 **حسابات ومؤسسات** | تسجيل ودخول عبر Neon Auth، أدوار وصلاحيات، عزل كل استعلام بـ`org_id`، وRLS على الجداول الأساسية. |
| 🗂️ **مشاريع ومكتبة** | مشاريع، سبورات متعددة، حفظ في المكتبة، تخزين محلي مؤقت (IndexedDB)، وعمل بدون شبكة قدر الإمكان. |
| 🔐 **خصوصية وحذف** | صفحات خصوصية/شروط/موافقة ولي أمر (مسودات)، وحذف حساب وبيانات ذاتي يجهّل المراجع في المساحات المشتركة. |
| 🖥️ **ديسكتوب Linux** | Tauri 2: `.deb`/`.rpm`/`.AppImage` بنفس واجهة الويب، بدون Node runtime. |
| 📎 **ملفات المؤسسة** | رفع/قائمة/تنزيل/حذف PNG/JPG/WebP/PDF حتى 10 MB في Neon Object Storage، مع كاش خاص immutable وETag/304، وسقف 4.5 GB/مؤسسة والمنصة. |

> **حالة الإطلاق:** الواجهة والحسابات والاستوديو والتصميم موحّدة. يبقى قبل الإطلاق التجاري: مفاتيح مزودي AI/TTS الحقيقية، فصل staging/production واختبار backup/restore، ومراجعة قانونية بشرية لصفحات الخصوصية والموافقة. ما لم يُختبر مذكور صراحةً في `docs/STATE.md` ولا يُدّعى أنه جاهز.

## كيف يعمل

```mermaid
flowchart TD
  B["المتصفح<br/>React 19 + Konva"] -->|JWT| A["Cloudflare Worker<br/>Hono + Zod"]
  A -->|Drizzle| P[("Neon Postgres")]
  A -->|SSE| B
  A --> R["موجّه النماذج"]
  R --> OVH["OVHcloud keyless<br/>Mistral 24B (primary)"]
  R --> BR["BlockRun keyless<br/>Nemotron 550B (fallback 1)"]
  R --> K["Kilo keyless<br/>Nemotron 550B (fallback 2)"]
  R --> FAI["Free.ai<br/>qwen7b (fallback 3)"]
  R --> W["Workers AI<br/>fallback 4"]
  R --> O["OpenRouter<br/>:free fallback 5"]
  R --> L["Pollinations<br/>fallback 6"]
  R -.-> M["Mock / تطوير"]
  B -->|Sealed query| RT["Neon Realtime"] --> P
  B -->|PDF.js + Tesseract| F["Web Workers<br/>داخل المتصفح"]
```

- **لا مفاتيح في المتصفح.** المتصفح يتحدث إلى الـ API فقط، والمفاتيح في Cloudflare secrets.
- **لا D1.** القرار المعتمد هو Neon Postgres + Drizzle، والـ Worker القديم على D1 مؤرشف للقراءة.
- **لا Gemini.** شروط API الخاصة به لا تناسب تطبيقاً يُرجّح استخدامه من هم أقل من 18.
- **PDF/OCR لا يغادران الجهاز** في هذه المرحلة؛ هذا قرار خصوصية قبل أن يكون قرار أداء.

## التقنيات

| الطبقة | الاختيار |
| :--- | :--- |
| الواجهة | React 19، Vite 6، TypeScript 5.8، Tailwind 4، React Router 7 |
| السبورة | Konva + react-konva، `perfect-freehand` |
| الـ API | Cloudflare Workers، Hono، Zod |
| البيانات | Neon Postgres، Drizzle ORM، Neon Auth |
| المزامنة | Neon Realtime (sealed queries) |
| الملفات | Neon Object Storage خلف واجهة تخزين، وIndexedDB محلياً |
| PDF | `pdfjs-dist` 4 + Tesseract.js 7 (Web Workers) |
| الاختبار | Vitest، Playwright، فحص عزل متعدد المؤسسات |
| النشر | Cloudflare Pages + Workers، مع Neon للبيانات |

## تشغيل محلي

**المتطلبات:** Node.js 22.20+ و pnpm 10.20+.

```bash
corepack enable
pnpm install

# يسحب متغيرات Neon إلى .env.local (أو استخدم متغيراتك)
npx neon@latest deploy

# Terminal 1 — API
pnpm api:dev

# Terminal 2 — الواجهة
pnpm dev
```

افتح `http://localhost:3000`. لا تحتاج مفاتيح AI لتجربة السبورة؛ الوكيل يعمل بـ mock
عند غياب المفاتيح.

### المتغيرات

- `.env.local`: `DATABASE_URL`، `NEON_AUTH_BASE_URL`، `NEON_REALTIME_URL`، `NEON_REALTIME_SECRET`، `VITE_NEON_AUTH_BASE_URL`، `VITE_NEON_REALTIME_URL`.
- `.env.production`: روابط عامة وقت البناء (`VITE_NEON_AUTH_BASE_URL`, `VITE_NEON_REALTIME_URL`) — ليست أسراراً.
- `pnpm auth:origins`: يضبط النطاقات الموثوقة في Neon Auth من `AUTH_TRUSTED_ORIGINS` أو القيم الافتراضية.
- `.dev.vars`: أسرار الـ Worker مثل `CLOUDFLARE_ACCOUNT_ID`، `CLOUDFLARE_API_TOKEN`، `OPENROUTER_API_KEY`، `GEMINI_API_KEY`، `POLLINATIONS_API_KEY`، `CODECRAFT_API_KEY` (تطوير فقط)، `FREEAI_API_KEY`، ومفاتيح تشغيل `BLOCKRUN_ENABLED`/`KILO_ENABLED`، وحدود `AI_DAILY_*` و`PLATFORM_ADMIN_EMAILS`.
- **ممنوع** وضع أي مفتاح في `VITE_*` أو في أي ملف متعقّب. القيم لا تُطبع في السجلات.

## النشر

```bash
pnpm api:deploy   # Worker: api/ (Hono + Neon)
pnpm build && pnpm pages:deploy
```

`functions/api/[[path]].ts` يوجّه `/api/*` إلى `smartboard-ai-api` مع إبقاء المسار؛
انشر الـWorker قبل Pages. `PLATFORM_ADMIN_EMAILS` مضبوط في `wrangler-api.toml`،
و`ENVIRONMENT=production` مع `AI_APPROVED_PROVIDERS=workers-ai,openrouter,pollinations`.

## التحقق

أمر واحد يشغّل كل شيء:

```bash
pnpm verify
```

وهو نفس الأمر الذي يعمل في CI ويمنع النشر عند الفشل: فحص أسرار، lint، typecheck،
123 اختبار وحدة، عزل مؤسسات، build، و14 اختبار E2E (4 تُتخطى بدون بيانات الدخول).

```text
lint      → 0
typecheck → 0
tests     → 108 passed
isolation → PASS
build     → 768 modules · Live chunk lazy 31.76KB gzip
e2e       → 10 passed / 4 skipped (بدون E2E_EMAIL؛ auth + live + storage + deletion)
```

اختبارات E2E تحتاج `E2E_EMAIL` و`E2E_PASSWORD`، وإلا تُتخطى. يشغّل Playwright نسخة production
(`build + preview`) حتى يختبر Service Worker والـ offline shell فعلياً.

## بنية الريبو

```text
src/app/        الصفحات، التوجيه، المصادقة، مساحة العمل
src/board/      محرر Konva، الأدوات، التاريخ، والواجهة
src/ai/         الوكيل، البث، الصوت، التعرف، مؤقت الدرس
src/live/       مشاهدة Live للقراءة فقط عبر Realtime
src/pdf/        PDF Lab واستخراج النص وOCR
shared/         عقد السبورة، بروتوكول AI، Zod، الهندسة
api/            Hono + Drizzle + Neon Auth + Routes
db/             schema، migrations، RLS، بيانات إضافية
tests/          وحدة، E2E، عزل مؤسسات، fixtures
docs/           الخطة، الحالة، القرارات، التشغيل، الأمان
brand-assets/   الشعار، الهوية، الصور، design tokens
```

## الحالة والخطة

| المرحلة | الحالة |
| :--- | :--- |
| **1 — الأساس** | ✅ السبورة، الأدوات، الحسابات، المؤسسات، الأدوار، المشاريع، المكتبة، CI |
| **2 — المدرس الذكي** | 🟡 بث، إيقاف/إكمال، PDF/OCR، Lesson، Live، Agent control، بحث بمصادر — **بوابة الإطلاق متبقية** |
| **3 — المنصة والمعامل** | ⏳ الخطط والأرصدة، `/admin`، Atlas، Science Lab |

التفاصيل الكاملة في [`docs/PLAN.md`](docs/PLAN.md)، وما تم التحقق منه في [`docs/STATE.md`](docs/STATE.md).
أي بند غير مختبر مكتوب أنه غير مختبر؛ لا ندّعي أن المرحلة 2 جاهزة للإنتاج قبل بوابة الإطلاق.

## قرارات وحدود مهمة

- **ميزانية صفر:** Workers Free (100k طلب/يوم، 10ms CPU)، Neon Free للمنصة.
- **Neon Functions** متاحة للمهام الطويلة (1M استدعاء، 2GB RAM، 15 دقيقة)، لكنها لا تحل ثقل حزمة الواجهة؛
  تقييمها في [`docs/OFFLOAD.md`](docs/OFFLOAD.md).
- **القراءة فقط في Live** على مستوى الواجهة؛ الاشتراك نفسه يمر بصلاحية `board.read` وsealed query.
- **حدود أقل من 18** تحتاج مراجعة قانونية وموافقة ولي أمر قبل الإطلاق.
- **مزودو AI** تحتاج شروطهم مراجعة وbenchmark عربي قبل الإنتاج؛ لا مزود غير واضح الشروط.

## الأمان

- كل طلب محمي يتحقق من جلسة Neon Auth في Hono.
- كل استعلام يمر بطبقة واحدة تفرض `org_id`، مع RLS على الجداول الأساسية.
- `board_live` استثناء موثق: بلا RLS، لكن لا يُقرأ إلا عبر sealed query موقّع ومفلتر.
- لا أسرار في المتصفح، ولا في Git، ولا في اللوجات.
- التفاصيل: [`docs/RLS.md`](docs/RLS.md) و[`docs/DECISIONS.md`](docs/DECISIONS.md).

## التوثيق

| الملف | لماذا تقرأه |
| :--- | :--- |
| [`docs/PLAN.md`](docs/PLAN.md) | كل ميزة ومعيار قبولها، على 3 مراحل |
| [`docs/STATE.md`](docs/STATE.md) | أين وصلنا، وما اختُبر فعلاً، وما تعطّل |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | قرارات معمارية وأسبابها، بما فيها المرفوض |
| [`docs/API.md`](docs/API.md) | المسارات، الصلاحيات، SSE، الأخطاء |
| [`docs/OPERATIONS.md`](docs/OPERATIONS.md) | البيئة، migrations، النشر، الحوادث |
| [`docs/OFFLOAD.md`](docs/OFFLOAD.md) | Workers أم Neon Functions؟ |
| [`docs/MIGRATION_D1_TO_NEON.md`](docs/MIGRATION_D1_TO_NEON.md) | تعارض D1/Neon وكيف حُل |

## English at a glance

SmartBoard AI is an Arabic-first classroom whiteboard with an AI teacher that draws a validated
`BoardCommand` script on a 1600×900 canvas, explains aloud, and stays interruptible. It runs on
Cloudflare Workers + Neon Postgres, keeps PDF/OCR in the browser, and ships a read-only Live view
through Neon Realtime. Phase 2 is still in progress: the release gate is not done.

```bash
pnpm install
pnpm api:dev   # terminal 1
pnpm dev       # terminal 2
pnpm verify    # secret scan + lint + typecheck + 108 tests + isolation + build + E2E
```

---

<div align="center">
<sub>صُنعت لتخفيف الحمل عن المدرس، لا لإضافة أداة أخرى إلى حقيبته.</sub>
</div>

---

Built by [Egytronic](https://egytronic.pages.dev/) — Youssef Khamis Ibrahim
