# SmartBoard AI — API (المرحلة 1)

آخر تحديث: 2026-11-27 · التنفيذ: `api/index.ts` (Hono على Cloudflare Workers + Neon).

> توثيق الـ Worker القديم على D1 موجود في تاريخ `worker/` فقط؛ ليس مسار الإنتاج.

## المصادقة

- المتصفح: Neon Auth session → `GET {NEON_AUTH_BASE_URL}/token` → `Authorization: Bearer <JWT>`.
- الـ Worker يتحقق من JWT عبر JWKS (`NEON_AUTH_JWKS_URL`)، issuer/audience = أصل Neon Auth.
- لا مفاتيح API للعامة في المرحلة 1.

## المسارات

| Method | Path | الصلاحية | الوصف |
|---|---|---|---|
| GET | `/health`, `/api/health` | عام | فحص DB؛ 200 أو 503 |
| GET | `/api/config` | عام | `{verificationRequired, authConfigured}` — لا أسرار |
| GET | `/api/me` | مستخدم | المستخدم + مؤسساته (ينشئ مساحة أول مرة) |
| DELETE | `/api/me` | مستخدم | حذف الحساب والبيانات؛ body `{confirm:"DELETE"}` |
| POST | `/api/orgs` | مستخدم | إنشاء مؤسسة (`name`, `kind`) |
| GET | `/api/orgs/:orgId` | عضو | بيانات المؤسسة |
| PATCH | `/api/orgs/:orgId` | `org.manage` | تعديل `{name?, kind?}`؛ `kind` للعميل: school/center/independent/shared |
| GET | `/api/orgs/:orgId/members` | عضو | قائمة الأعضاء |
| POST | `/api/orgs/:orgId/members` | `members.manage` | إضافة بالبريد/الدور |
| PATCH | `/api/orgs/:orgId/members/:memberId` | `members.manage` | تغيير الدور |
| DELETE | `/api/orgs/:orgId/members/:memberId` | `members.manage` | إزالة عضو |
| GET | `/api/orgs/:orgId/audit` | `audit.read` | آخر 100 حدث |
| GET | `/api/orgs/:orgId/projects` | عضو | المشاريع |
| POST | `/api/orgs/:orgId/projects` | `project.write` | إنشاء مشروع |
| GET | `/api/orgs/:orgId/projects/:id` | عضو | مشروع |
| PATCH | `/api/orgs/:orgId/projects/:id` | `project.write` | تعديل |
| DELETE | `/api/orgs/:orgId/projects/:id` | `project.delete` | حذف |
| GET | `/api/orgs/:orgId/projects/:id/boards` | عضو | سبورات المشروع |
| POST | `/api/orgs/:orgId/boards` | `project.write` | إنشاء سبورة (`projectId`, `title`, `doc`) |
| GET | `/api/orgs/:orgId/boards/:id` | `board.read` | سبورة |
| PATCH | `/api/orgs/:orgId/boards/:id` | `board.write` | `{title?}` أو `{doc?}` (واحد على الأقل) |
| DELETE | `/api/orgs/:orgId/boards/:id` | `board.delete` | حذف |
| GET | `/api/orgs/:orgId/library` | عضو | عناصر المكتبة |
| POST | `/api/orgs/:orgId/library` | `library.write` | حفظ `{title, kind, payload, boardId?}` |
| DELETE | `/api/orgs/:orgId/library/:id` | `library.write` | حذف |
| POST | `/api/orgs/:orgId/boards/:id/live` | `board.read` | sealed query لـ Realtime |
| POST | `/api/orgs/:orgId/uploads` | `storage.write` | رفع ملف (body خام + `content-type`؛ ≤10 MB) |
| GET | `/api/orgs/:orgId/storage` | عضو | استخدام التخزين والسقف |
| GET | `/api/orgs/:orgId/files` | عضو | قائمة الملفات؛ مع `?key=` تنزيل |
| DELETE | `/api/orgs/:orgId/files?key=` | `storage.write` | حذف ملف |
| GET | `/api/orgs/:orgId/files?key=` | عضو | تنزيل موقّع قصير العمر |

`doc` is `BoardDoc`. The original React Flow engine stores its exact snapshot in the optional
`doc.legacy` object; the modern Konva renderer ignores it. The legacy cloud panel uses the same
project/board endpoints and creates the project `TAB — سبورات المحرك الأصلي` on first save.
| POST | `/api/orgs/:orgId/ai/lesson` | `board.write` | توليد درس JSON والتحقق منه؛ يحجز حصة يومية أولاً |
| POST | `/api/orgs/:orgId/ai/lesson/stream` | `board.write` | نفس الدرس عبر SSE مع `step`/`done`/`error` |
| POST | `/api/orgs/:orgId/ai/search` | `board.read` | بحث Wikipedia بمصادر |
| GET | `/api/orgs/:orgId/ai/providers` | عضو | حالة المزودين المتاحين (بلا مفاتيح) |
| GET | `/api/orgs/:orgId/ai/usage` | عضو | استهلاك اليوم والحدود وحالة الإيقاف |
| PATCH | `/api/orgs/:orgId/ai/control` | `org.manage` + platform admin | إيقاف/تشغيل الوكيل عاماً؛ يُسجَّل `ai.control` |
| POST | `/api/orgs/:orgId/activate` | `org.manage` | استبدال كود تفعيل؛ يحدّث الخطة والرصيد وledger |
| GET | `/api/features` | عضو | feature flags الفعّالة (مع الافتراضيات) |
| GET | `/api/admin/users` | platform admin | كل العضويات في كل المؤسسات |
| PATCH | `/api/admin/users/:userId/role` | platform admin | `{orgId, role}`؛ يمنع إسقاط آخر مالك |
| GET/POST | `/api/admin/activation-codes` | platform admin | عرض/إنشاء كود (يُعاد مرة واحدة) |
| GET/PATCH | `/api/admin/flags` و`/api/admin/flags/:key` | platform admin | تشغيل/إيقاف ميزة |
| GET | `/api/admin/reports` | platform admin | تقرير المنصة + المدفوعات + audit |
| POST | `/api/admin/payments` | platform admin | تسجيل دفعة يدوية (لا بطاقات) |
| POST | `/api/admin/orgs/:orgId/preview` | platform admin | معاينة قراءة فقط + `platform_audit` |

كل مسارات `/api/orgs/:orgId/*` تمر بـ `requireAuth` + `withOrgContext` (عضوية + دور).
كل مسارات `/api/admin/*` تمر بـ `requireAuth` + `requirePlatformAdmin`.

## أمثلة

```bash
# صحة
curl http://localhost:8787/health

# إنشاء مشروع
curl -X POST "$API/api/orgs/$ORG/projects" \
  -H "Authorization: Bearer $JWT" -H 'content-type: application/json' \
  -d '{"title":"رياضيات","description":""}'

# حفظ سبورة (doc من BoardDoc)
curl -X PATCH "$API/api/orgs/$ORG/boards/$BOARD" \
  -H "Authorization: Bearer $JWT" -H 'content-type: application/json' \
  -d '{"doc":{"version":1,"width":1600,"height":900,"elements":[]}}'
```

## الحدود والأخطاء

- JSON body ≤ 2 MB؛ الرفع ≤ `MAX_UPLOAD_BYTES` (10 MB، انظر `api/storage.ts`).
- التنزيل `Cache-Control: private, max-age=31536000, immutable` + `ETag`؛ `If-None-Match` يعيد 304. لا تُستخدم روابط S3 عامة.
- Rate limit داخلي: 240 طلب/دقيقة/IP لـ `/api/*`، وأضيق للإنشاء/الرفع (best-effort لكل isolate).
- شكل الخطأ: `{ "error": { "code", "message", "requestId" } }`؛ `requestId` يُعاد أيضاً في `x-request-id`.
- 401 بلا توكن/توكن غير صالح؛ 403 صلاحية؛ 404 خارج المؤسسة (لا نكشف الوجود)؛ 429 حد؛ 400 Zod.

### مصفوفة الأخطاء

| `code` | HTTP | إعادة المحاولة من العميل | المعنى |
|---|---:|---|---|
| `validation_error` | 400/422 | لا | جسم/حقول غير صالحة |
| `unauthorized` | 401 | لا | جلسة منتهية أو توكن غير صالح |
| `forbidden` | 403 | لا | دور لا يملك الصلاحية |
| `not_found` | 404 | لا | خارج المؤسسة أو غير موجود |
| `conflict` | 409 | لا | حالة متعارضة |
| `payload_too_large` | 413 | لا | حد الحجم |
| `unsupported_media_type` | 415 | لا | نوع ملف غير مدعوم |
| `rate_limited` | 429 | نعم مع `Retry-After` | حد الطلبات |
| `ai_daily_limit_reached` | 429 | لا حتى الغد (UTC) | حصة AI |
| `ai_disabled` | 503 | لا | إيقاف عام |
| `ai_quota_unavailable` | 503 | نعم لاحقاً | تعذّر التحقق من الحصة |
| `ai_unavailable` | 503 | نعم لاحقاً | كل مزودي AI فشلوا |
| `search_unavailable` | 502 | نعم لاحقاً | Wikipedia/البحث فشل |
| `database_unavailable` | 503 | نعم لاحقاً | Neon غير متاح/quota |
| `storage_unavailable` | 503 | نعم لاحقاً | S3/التخزين غير متاح |
| `storage_quota` | 413 | لا | سقف التخزين |
| `storage_accounting_failed` | 500 | لا | فشل تحديث الحساب بعد الرفع |
| `internal_error` | 500 | لا | خطأ غير متوقع |
| `service_unavailable` | 502/503 | نعم لاحقاً | بوابة/خدمة وسيطة |
| `gateway_timeout` | 504 | نعم لاحقاً | مهلة بوابة |

- AI: `429 ai_daily_limit_reached` عند نفاد حصة المستخدم/المؤسسة/المنصة، و`503 ai_disabled` عند الإيقاف العام. كلاهما لا يمس السبورة أو الحفظ. الحجز 900 ثانية، واليوم UTC.
- S3: المحاولات 3 للطلبات القابلة للتكرار (GET/HEAD/LIST/PUT/DELETE) على 408/425/429/5xx أو خطأ شبكة، بتأخير 120/240ms.
- Wikipedia: محاولتان لكل مرشح، مهلة 8 ثوانٍ، ثم 502 `search_unavailable`.
- Neon: إعادة محاولة **الحصول على اتصال** فقط (مرتان)؛ لا تُعاد كتابة transaction بعد بدئها لتجنب التكرار.

## CORS

`APP_ORIGIN` قائمة مفصولة بفواصل. غير المدرج لا يحصل على `Access-Control-Allow-Origin`.
في الإنتاج اضبطه على نطاق Pages.

## الصلاحيات

المصفوفة في `shared/auth/roles.ts`: `owner` كل شيء، `admin` كل شيء عدا `org.manage`،
`teacher` كتابة مشاريع/سبورات/مكتبة/تخزين، `student` قراءة/كتابة سبورة فقط.
