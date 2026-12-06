# Keyless LLM providers — research (2026-12-03)


> **تحديث 2026-12-06:** الـkeyless ليست الأساس؛ أُعيد ترتيب الأولوية إلى
> Workers AI ← OpenRouter ← Pollinations ← OVHcloud ← BlockRun ← Free.ai ← Kilo
> ← FreeLLMAPI/OmniRoute (تطوير فقط) ← CodeCraft. السبب: طلب حقيقي استغرق 139s
> لأن OVH/BlockRun/Free.ai/Kilo جُرّبت قبل Workers AI وفشلت/بطؤت. أُضيف
> `freellmapi` كمزود خارجي OpenAI-compatible للتطوير فقط عبر
> `FREELLMAPI_BASE_URL`/`FREELLMAPI_API_KEY` أو `OMNIROUTE_*`. production ما زال
> محكوماً بـ`AI_APPROVED_PROVIDERS`، ولا يدخل OVH/BlockRun/Kilo/Free.ai/FreeLLMAPI
> قبل مراجعة شروطهم. التفاصيل في ADR-077.

الهدف: البحث عن مزود **بلا مفتاح** أكثر سخاءً/جودة من OVHcloud، مع تسجيل الشروط
والحدود وما يحدث عند نفادها. تمت إضافة BlockRun وKilo وFree.ai إلى الراوتر بعد موافقة المالك (2026-12-03)؛ كلها خلف flags، والثلاثة يبقون غير معتمدين للإنتاج حتى مراجعة الشروط.

## التفعيل من إدارة المنصة

من `/app/admin/providers` يستطيع مالك المنصة تفعيل/إيقاف كل مزود، وتغيير الموديل
وBase URL والترتيب. القيم تُحفظ في `ai_provider_config` وتُطبّق على كل المؤسسات فوراً.
المفاتيح لا تُدخل في الواجهة؛ تبقى في Cloudflare secrets. «إعادة الافتراضي» تحذف
تخصيص المزود. production ما زال محكوماً بـ`AI_APPROVED_PROVIDERS`.

## الملخص

| المزود | مفتاح؟ | الحد المجاني | جودة عربية مقاسة | الشروط/الخصوصية | الحكم |
|---|---|---|---|---|---|
| **OVHcloud AI Endpoints** | لا | **2 req/min لكل IP/موديل** | Mistral 24B: 100/100، 23.1s | لا تدريب، لا بند تجاري صريح، لا بند أقل من 18 | الأساسي الحالي (تطوير) |
| **BlockRun** | لا | **30 req/min و300/hr لكل IP** | Nemotron Ultra 550B: 95/100، 33.4s؛ موضوع ثانٍ صالح 45s | البوابة لا تدرّب، لكن **الطبقات المجانية upstream قد تستخدم الـprompt**؛ لا نرسل بيانات حساسة | أفضل مرشح keyless إضافي، **غير معتمد** |
| **Kilo Gateway** | لا | **200 req/hr لكل IP** | Nemotron Ultra 550B: 95/100، 55.6s | الطبقة المجانية قد تسجل/تستخدم الـprompt؛ الاستخدام التجاري غير منشور | للتطوير فقط، لا لبيانات طلاب |
| **Free.ai** | لا (مفتاح اختياري) | 60 req/min، 30K tokens/day، 1000 req/month | Qwen 30B: 90/100، 75s خام؛ 28.9s عبر المحول | لا تدريب بدون موافقة؛ تجاري مسموح حسب الصفحة | keyless فعلاً؛ fallback 3 |
| **Ollama Cloud** | حساب | Starter شهري، 1 concurrent | لم يُقس | يتطلب حساب Ollama | ليس keyless |
| **Puter.js** | لا للمطور | **المستخدم يدفع** من حسابه | لم يُقس | User-Pays، لا مفتاح للمطور | ليس مجانياً للمستخدم/الإنتاج |
| **LLM7** | لا | 30 RPM مجهول | — | — | **ممنوع بقرارك** |
| **Api.Airforce** | نعم | 1 req/min، 1000/day | — | حساب + مفتاح | أسوأ من OVH |
| **Cloudflare Workers AI** | لا داخل Worker | 10,000 Neurons/day، 300 RPM افتراضي | fallback موجود | حساب Cloudflare/binding | fallback حالي، ليس keyless خارجي |

## الأدلة الحية

### BlockRun — keyless فعلاً
```text
GET https://blockrun.ai/api/v1/models
→ 200 · 8 موديلات billing_mode=free

POST https://blockrun.ai/api/v1/chat/completions
بلا Authorization، model=nvidia/nemotron-3.5-lightning
→ 200 · 0.90s

درس دورة الماء، نفس buildLessonMessages/parseLessonScript/opsToCommands:
nvidia/nemotron-3-ultra-550b
→ 200 · 33.4s · JSON صالح · 4 خطوات/16 عملية/4 أنواع رسم/6 كلمات/عربية 1.0 · 95/100
موضوع التمثيل الضوئي:
→ 200 · 45.0s · JSON صالح · 5 خطوات/18 عملية/4 أنواع رسم
```
- الحدود: 30/min و300/hr لكل IP، و`429 FREE_TIER_RATE_LIMITED` عند التجاوز.
- النماذج المجانية: Nemotron 3 Ultra/Super/Nano/Lightning/Bolt، MiniMax M3.1 Flash،
  Poolside Laguna XS، Muse Glimmer.
- **تحذير صريح من المزود:** النماذج المجانية تعمل على طبقات مجانية لدى طرف ثالث قد
  تسمح باستخدام الـprompt؛ لا ترسل بيانات شخصية/طلاب.
- لا بند سن/commercial صريح في الصفحات التي قرأناها → **غير معتمد للإنتاج**.

### Kilo Gateway — keyless لكن بيانات
```text
GET https://api.kilo.ai/api/gateway/models → 200 · 465 موديلاً
POST .../chat/completions بلا Authorization، model=nvidia/nemotron-3-ultra-550b-a55b:free
→ 200 · 55.6s · JSON صالح · 6 خطوات/10 عمليات/3 أنواع رسم/6 كلمات · 95/100
```
- الحد: 200 req/hr لكل IP.
- الوثائق تحذر: Auto Free قد يوجه الطلب لمزودين يسجلون/يستخدمون الـprompt؛
  الاستخدام التجاري غير منشور. لا يصلح لبيانات الطلاب.

### Free.ai — keyless فعلاً (مفتاح اختياري)
```text
GET https://api.free.ai/v1/models → 200 · qwen7b = Qwen 3.6 35B، self_hosted
POST /v1/chat/completions بلا Authorization → 200 · 0.34s
درس دورة الماء عبر المحول بلا مفتاح:
→ 200 · 28.9s · JSON صالح · 4 خطوات/16 عملية
```
- 60 RPM، 30K tokens/day، 1000 طلب/شهر، بلا بطاقة.
- لا تدريب بدون موافقة، ويسمح بالاستخدام التجاري حسب صفحته.
- المفتاح `FREEAI_API_KEY` اختياري؛ وجوده يزيد الحصة ولا يغيّر المسار.

## التوصية والتنفيذ

1. **OVHcloud يبقى الأساسي** في التطوير: أسرع، 100/100، ولا تدريب.
2. **BlockRun** أُضيف كأول fallback keyless: 30/min، Nemotron Ultra 550B. خلف
   `BLOCKRUN_ENABLED=1`، مع سياق السبورة/PDF الكامل، وبلا PII.
3. **Kilo** أُضيف كثاني fallback keyless: 200/hr، Nemotron Ultra 550B. خلف
   `KILO_ENABLED=1`، مع سياق السبورة/PDF الكامل، وبلا PII.
4. **Free.ai** أُضيف keyless، موديل `qwen7b`، 60 RPM؛ المفتاح اختياري. اختُبر حياً
   عبر المحول: 28.9s، JSON صالح، 4/16.
5. **LLM7 ممنوع**، و**Api.Airforce** أسوأ من OVH، و**Ollama/Puter** ليسا keyless مناسباً.

**الترتيب عند التفعيل:** `ovhcloud` ← `blockrun` ← `freeai` ← `kilo` ← Workers AI ←
OpenRouter ← Pollinations ← CodeCraft (تطوير) ← mock.

**سياق كامل (قرار المالك 2026-12-03):** الثلاثة الجدد `contextPolicy: 'full'` —
يُرسل `boardSummary` و`pdfText` والصف/الجمهور كاملة لأنها مهمة للرسم والشرح، وبفرض
ألا تحتوي بيانات شخصية. لا تضع اسم طالب أو بريداً أو هاتفاً في prompt أو ملف PDF.

## ما يلزم قبل الإنتاج
- مراجعة قانونية لشروط BlockRun/Kilo، خاصة من هم أقل من 18 والاستخدام التجاري.
- منع أي PII/اسم طالب/PDF في prompts الطبقات المجانية.
- عدم إضافة أي مزود إلى `AI_APPROVED_PROVIDERS` قبل ذلك.
