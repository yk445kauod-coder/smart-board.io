# RELEASE REPORT — SmartBoard AI

تاريخ التقرير: 2026-12-03 · الفرع: `phase-2-launch-gate` · الأساس: `main` @ `9c387a0`
النطاق: إغلاق بوابة الإطلاق للمرحلتين 1 و2 (P2-GATE-01)، مع إثبات staging وbackup/restore.
الحالة: **مدموج في `main` @ `97c700c` عبر PR #54**؛ Worker الإنتاج `ab7640b1-a86c-4971-97be-8c8b802d3249`، staging `c28c06cc-571b-4d3e-99d4-129705f101ee`.

> **الحكم النهائي: غير جاهز للإنتاج بالكامل.** البنود التقنية ناجحة، لكن بندين
> غير مكتملين: المراجعة القانونية/موافقة ولي الأمر (G-09) واختبار جهاز/قلم فعلي (G-08).
> حسب قاعدة المشروع، أي بند غير ناجح يعني «غير جاهز للإنتاج».

## 0. تحديث جلسة 2026-11-27 — تجهيز الإطلاق على مستوى الكود

**ما أُنجز في هذه الجلسة:**
- مسارات نظيفة `BrowserRouter` مع جسر `#/...` للروابط القديمة، ودعم `popstate`/`hashchange`.
- onboarding ذكي محفوظ في `org_profiles`/`org_classes`/`org_subjects` مع RLS واختبار عزل،
  وربط الكتابة بصلاحية `project.write`.
- استعادة كلمة المرور `/forgot-password` و`/reset-password` عبر Neon Auth، مع رد عام
  يمنع كشف الحسابات واختبارات E2E للطلبات والتحقق.
- شريط تنقل موبايل يضم Studio، وإصلاح تجاوز أفقي في الهبوط، وبطاقة OG 1200×630.

**الأدلة الحالية:**
- `pnpm verify` → exit 0: secret scan، lint (تحذيران قديمان)، typecheck، 227 اختبار وحدة،
  `ISOLATION PASS`، build، و**39 E2E ناجح / 11 متخطى** (50 اختباراً).
- `pnpm test:isolation` → `ISOLATION PASS`، ومنه عزل onboarding ورفض الكتابة عبر org أخرى.
- فحص endpoints Neon Auth مباشرة: `request-password-reset` → 200، ورمز غير صالح →
  400 `INVALID_TOKEN`. **تسليم البريد الحقيقي وإعداد أصل `/reset-password` غير مختبرين.**
- GitHub Actions `verify` → success على `f0c2434`: https://github.com/yk445kauod-coder/smart-board.io/actions/runs/48068729534

**حالة بوابة الإطلاق بعد التحديث:**

| البند | الحالة | ملاحظة |
|---|---|---|
| G-01 `pnpm verify` | ✅ | نُفّذ محلياً؛ CI يحتاج تشغيلاً على PR الجديد |
| G-02 staging/production منفصلان | ✅ تاريخي | دليل 2026-12-03 في هذا الملف؛ لم يُعد فحصه في هذه الجلسة |
| G-03 backup/restore | ✅ تاريخي | دليل 2026-12-03؛ لم يُعَد تنفيذ drill في هذه الجلسة |
| G-04 صلاحيات كل endpoint | ✅ | مصفوفة 401 + `permit`؛ أُضيف `PUT onboarding → project.write` |
| G-05 validation/rate limit/headers | ✅ | Zod + حدود + HSTS/nosniff/DENY/no-referrer |
| G-06 أسرار خارج Git | ✅ | `check:secrets` ناجح؛ لا ملفات env متتبعة |
| G-07 logging/health | ✅ | `/api/health` إنتاجي 200 و`{"ok":true,"db":true}` |
| G-08 موبايل/تابلت/شبكة ضعيفة | [~] | E2E 320/390/768/1440 + offline + لمس؛ **جهاز وقلم فعليان غير مختبرين** |
| G-09 خصوصية/شروط/حذف/ولي أمر | [~] | الصفحات والموافقة والحذف موجودة؛ **المراجعة القانونية البشرية غير منجزة** |
| AI/TTS/بحث حي | [~] | يحتاج مفاتيح المزودين في بيئة الاختبار؛ mock/offline فقط هو المختبر |

**الحكم:** الكود أصبح متماسكاً وقابلاً للمراجعة، لكن **الإطلاق التجاري لا يزال غير معتمد**
حتى تُغلق G-08 (جهاز/قلم)، G-09 (مراجعة قانونية)، وتُختبر مزودات AI/TTS الحية. لا تحوّل
هذا التقرير إلى «جاهز» دون أدلة جديدة.

## 1. جدول البوابة

| البند | الحالة | الدليل |
|---|---|---|
| G-01 أمر `pnpm verify` واحد + CI يمنع النشر | ✅ | `pnpm check:secrets` + lint + typecheck + 133 اختبار + `ISOLATION PASS` + build + E2E؛ CI `verify` نجح على PR #54: https://github.com/yk445kauod-coder/smart-board.io/actions/runs/47185136628 |
| G-02 staging وproduction بداتابيز منفصلة | ✅ | production = `neondb`؛ staging = `smartboard_staging` على نفس مشروع Neon؛ Worker `smartboard-ai-api-staging` وPages `smartboard-ai-staging` منشوران |
| G-03 backup واسترجاع مجرّب + rollback | ✅ | نسخة 576 صفاً من 13 جدولاً، استُرجعت إلى قاعدة `smartboard_restore_test` منفصلة بعد migrations؛ 0 اختلاف في العدّ؛ ثم حُذفت قاعدة الاختبار |
| G-04 اختبارات صلاحيات لكل endpoint | ✅ | مصفوفة 401/403 في `tests/unit/api-permissions.test.ts` + `permit` على المسارات الحساسة |
| G-05 validation + rate limiting + security headers | ✅ | Zod + حد جسم + rate limit + HSTS/nosniff/DENY/no-referrer/permissions-policy |
| G-06 الأسرار في Cloudflare secrets فقط | ✅ | `check:secrets` 352 ملفاً بلا مفاتيح؛ `.env`/`.env.local`/`.dev.vars` متجاهلة؛ حُذف `GEMINI_API_KEY` من Worker وPages، وحُذفت مفاتيح Pages غير المستخدمة |
| G-07 error logging + health check | ✅ | `/health` → `{"ok":true,"db":true}`؛ `onError` مع `requestId` |
| G-08 موبايل/تابلت/شاشة كبيرة + نت ضعيف + لا ضياع بيانات | [~] | E2E 320/390/768/1440 + لمس + offline/reload + service worker؛ **جهاز وقلم فعليان غير مختبرين** |
| G-09 خصوصية/شروط + حذف الحساب + موافقة ولي الأمر | [~] | الصفحات وحذف الحساب منفذان ومختبران؛ الإقرار محفوظ في `user_consents` وبوابة `ConsentGate`؛ **المراجعة القانونية والتحقق من هوية ولي الأمر غير منفذين** |
| G-10 `docs/RELEASE_REPORT.md` | ✅ | هذا الملف |

## 2. ناتج الأوامر

### `pnpm verify` (محلي، 2026-12-03)

```
check:secrets → secret check passed: 352 tracked files, no keys or tracked env files
lint          → exit 0
typecheck     → exit 0
test          → Test Files 19 passed (19) · Tests 124 passed (124)
test:isolation→ ISOLATION PASS
build         → ✓ built in 5.10s
e2e           → 14 passed (auth + guest + live + offline + responsive + touch + legal + deletion + storage)
exit code     → 0
```

### staging (منشور فعلاً)

```
GET https://smartboard-ai-api-staging.yk445kauod.workers.dev/health
→ 200 {"ok":true,"db":true,"time":"2026-12-03T19:19:05.143Z"}

GET https://smartboard-ai-staging.pages.dev/
→ 200 (index.html عربي RTL)

GET https://smartboard-ai-staging.pages.dev/api/chat
→ 410 {"error":{"code":"legacy_endpoint_removed"}}

تسجيل حساب جديد من أصل staging ثم:
GET /api/me (Bearer)
→ 200 · مساحة "Staging E2E" · kind=independent
```

### production (منشور فعلاً)

```
GET https://smartboard-eg.pages.dev/api/health
→ 200 {"ok":true,"db":true}

GET https://smartboard-eg.pages.dev/api/me
→ 401 {"error":{"code":"unauthorized","message":"missing bearer token"}}

GET https://smartboard-eg.pages.dev/api/chat
→ 410 legacy_endpoint_removed
GET https://smartboard-eg.pages.dev/api/tts
→ 410 legacy_endpoint_removed
```

### Backup / restore

```
backup: 13 جدولاً · 576 صفاً
  organizations 3 · projects 81 · boards 82 · board_live 82 · library_items 43
  memberships 3 · ai_quota_reservations 9 · ai_usage 10 · storage_usage 3
  ai_platform_settings 1 · storage_budget 1 · audit_log 258 · ai_provider_config 0
restore target: smartboard_restore_test (قاعدة منفصلة، migrations مطبقة)
restored: نفس الأعداد أعلاه
mismatches: none
ثم: DROP DATABASE smartboard_restore_test WITH (FORCE) → success
```

نسخة JSON مؤقتة في `/tmp/smartboard-backup-<ts>.json` (خارج الريبو، لا تُدفع).
هذه نسخة منطقية يدوية وليست backup مجدولاً؛ Neon PITR يبقى طبقة إضافية حسب الخطة.

## 3. Rollback

- **Worker API:** `wrangler deployments list --config wrangler-api.toml` ثم
  `wrangler rollback <version-id> --config wrangler-api.toml`.
  آخر نسخة إنتاج سليمة قبل تغييرات اليوم: `f714ea40-9188-423a-b8f5-a226ce24d88b`
  (ونسخة الأسرار اللاحقة `10d88931-4b9b-4502-b82f-958b7caaa239`).
- **Pages:** من لوحة Cloudflare → Pages → `smartboard-eg` → Deployments → Rollback،
  أو إعادة نشر commit سابق عبر `wrangler pages deploy`.
- **Database:** migrations additive فقط؛ rollback كود لا يحتاج rollback مخطط.
  استرجاع بيانات: أعد تشغيل سكربت backup/restore على قاعدة جديدة ثم بدّل `DATABASE_URL`.
- **Staging:** نفس الأوامر مع `--env staging` و`--project-name smartboard-ai-staging`.

## 4. ما تغيّر في هذه الدفعة

- إنشاء قاعدة `smartboard_staging` + migrations، ونشر `smartboard-ai-api-staging`
  و`smartboard-ai-staging`، وإضافة أصل staging إلى `trusted_origins`.
- إثبات backup/restore على قاعدة منفصلة.
- تعطيل `/api/chat` و`/api/tts` القديمين (410) وإزالة مسار Gemini من Pages.
- حذف `GEMINI_API_KEY` من Worker وPages، وحذف مفاتيح Pages غير المستخدمة.
- `AI_MOCK=1` يقدّم mock أولاً خارج production (E2E حتمي) مع إبقاء المزودين الحقيقيين في السلسلة.
- إصلاح E2E: زر «أعد الرسم» visible، ومحدد عنوان السبورة `.first()`.

## 5. حدود وأسئلة معلقة

1. **المراجعة القانونية** لشروط Workers AI/OpenRouter/Pollinations، وسياسة أقل من 18،
   وموافقة ولي الأمر: الإقرار يُحفظ ويمنع إنشاء مساحة العمل قبل حفظه، لكن المراجعة القانونية والتحقق من هوية الولي لم يُنجزا. هذا يمنع الإطلاق التجاري.
2. **جهاز/قلم فعلي** (Android/Windows/Tablet) لم يُختبر؛ اختبارات اللمس محاكاة.
3. **staging مشترك في Neon Auth وObject Storage** مع production: قواعد البيانات منفصلة،
   لكن مستخدمو Auth والمخزن مشتركون. العزل الكامل يحتاج مشروع Neon ثانياً أو Branch
   (يتطلب `NEON_API_KEY` غير الموجود في البيئة).
4. **CodeCraft** ما زال 402 (Billing verification) وغير صالح للإنتاج.
5. **backup** يدوي وليس مجدولاً؛ لا يوجد تنبيه عند فشله.
6. **CI** نجح على PR #54 (verify 3m23s + Cloudflare Pages + Vercel).

## 6. إغلاق المرحلة 1 (2026-11-27)

| البند | الحالة | الدليل |
|---|---|---|
| لوحة `/app/admin` (أدوار، أكواد، دفع، مفاتيح، تقارير، معاينة) | ✅ API/DB · 🟡 UI E2E | `db/admin.sql` + 10 مسارات + `AdminConsole.tsx`؛ `ISOLATION PASS` |
| أكواد تفعيل مُهشّرة واستبدال ذري | ✅ | `billing_redeem_code`؛ فحص عزل: خطة `school` + 5,000 اعتماد + منع الاستبدال المكرر |
| Feature flags + audit | ✅ API/DB | `feature_flags` و`platform_audit`؛ `/api/features`؛ حجب Atlas/Science عند الإيقاف |
| Atlas (MapLibre/OpenFreeMap) | 🟡 | `tools.spec.ts` ناجح؛ بلاطات OpenFreeMap نفسها غير مختبرة عند الانقطاع |
| Science Lab (118 عنصراً + 3Dmol) | 🟡 | `tools.spec.ts` يفتح الصفحة/البطاقة؛ رسم 3Dmol غير مختبر بصرياً |
| عنصر `tool` على السبورة + op للوكيل | ✅ | 3 اختبارات وحدة + build |

**الأوامر:** `pnpm verify` → exit 0 (secrets + lint + typecheck + 133 اختبار + `ISOLATION PASS` + build + 10 E2E ضيف؛ 8 محمية تُخطّى). إضافةً: `tools.spec.ts` (2) و`admin.spec.ts` (1) ناجحة بحساب مؤقت ثم حُذف.

**CI:** `verify` ناجح على PR #58: https://github.com/yk445kauod-coder/smart-board.io/actions/runs/47215585780.

**غير مختبر:** نشر Cloudflare لغياب `CLOUDFLARE_API_TOKEN` في بيئة الجلسة؛ بلاطات OpenFreeMap عند انقطاع الشبكة؛ رسم 3Dmol بصرياً.
