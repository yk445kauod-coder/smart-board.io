# Keyless LLM providers — research (2026-12-03)


> **تحديث 2026-12-06 (قرار المالك):** الـkeyless هي الأساس لأن حصص المفاتيح
> قليلة جداً. الترتيب: **BlockRun ← OVHcloud ← Free.ai ← Kilo ← Workers AI ←
> OpenRouter ← Pollinations ← FreeLLMAPI/OmniRoute (تطوير فقط) ← Gemini (معطّل)
> ← CodeCraft (تطوير)**. موديل BlockRun الافتراضي صار `nvidia/nemotron-3.5-bolt`
> بعد قياسه: 15.2s محلياً و19.7s عبر Worker منشور، 9-10 خطوات، JSON صالح.
> الموديلات الثقيلة (ultra-550b/lightning) رجعت محتوى فارغاً أو تجاوزت 45s.
> كل keyless يبقى `prompt-only` بلا PII/PDF/سبورة. production
> `AI_APPROVED_PROVIDERS=blockrun,ovhcloud,freeai,kilo,workers-ai,openrouter,pollinations`.
> مراجعة الشروط التجارية/أقل من 18 لـBlockRun/Kilo ما زالت مفتوحة، والمالك قبل
> المخاطرة صراحةً؛ التفاصيل ADR-079.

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
| **OVHcloud AI Endpoints** | لا | **2 req/min لكل IP/موديل** | Mistral 24B: 100/100، 23.1s | لا تدريب، لا بند تجاري صريح، لا بند أقل من 18 | أساسي #2 (production) |
| **BlockRun** | لا | **30 req/min و300/hr لكل IP** | `nemotron-3.5-bolt`: 15.2s محلياً، 19.7s عبر Worker، 9-10 خطوات | البوابة لا تدرّب، لكن **الطبقات المجانية upstream قد تستخدم الـprompt**؛ لا نرسل بيانات حساسة | **الأساسي #1 (production)** |
| **Kilo Gateway** | لا | **200 req/hr لكل IP** | Nemotron Ultra 550B: 95/100، 55.6s؛ lightning تجاوز 45s | الطبقة المجانية قد تسجل/تستخدم الـprompt؛ الاستخدام التجاري غير منشور | أساسي #4 مع prompt-only؛ لا PII |
| **Free.ai** | لا (مفتاح اختياري) | 60 req/min، 30K tokens/day، 1000 req/month | Qwen 30B: 90/100، 75s خام؛ 28.9s عبر المحول | لا تدريب بدون موافقة؛ تجاري مسموح حسب الصفحة | أساسي #3 (production) |
| **Ollama Cloud** | حساب | Starter شهري، 1 concurrent | لم يُقس | يتطلب حساب Ollama | ليس keyless |
| **Puter.js** | لا للمطور | **المستخدم يدفع** من حسابه | لم يُقس | User-Pays، لا مفتاح للمطور | ليس مجانياً للمستخدم/الإنتاج |
| **LLM7** | لا | 30 RPM مجهول | — | — | **ممنوع بقرارك** |
| **Api.Airforce** | نعم | 1 req/min، 1000/day | — | حساب + مفتاح | أسوأ من OVH |
| **Cloudflare Workers AI** | لا داخل Worker | 10,000 Neurons/day، 300 RPM افتراضي | fallback موجود | حساب Cloudflare/binding | fallback أول بعد keyless |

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

1. **BlockRun هو الأساسي #1:** 30/min، `nvidia/nemotron-3.5-bolt`؛ 15.2s محلياً
   و19.7s من Worker منشور. خلف `BLOCKRUN_ENABLED=1`، `prompt-only`، بلا PII.
2. **OVHcloud أساسي #2:** أسرع عند النجاح (23.1s) لكن 2/min فقط؛ 429 وارد.
3. **Free.ai أساسي #3:** `qwen7b`، 60 RPM؛ قد يتجاوز 45s في الدروس الكاملة.
4. **Kilo أساسي #4:** 200/hr؛ بطيء/غير مستقر، لذلك آخر keyless.
5. **Workers AI fallback أول:** 10,000 Neurons/day، ثم OpenRouter/Pollinations.
6. **LLM7 ممنوع**، و**Api.Airforce** أسوأ من OVH، و**Ollama/Puter** ليسا keyless مناسباً.

**الترتيب الفعلي:** `blockrun` ← `ovhcloud` ← `freeai` ← `kilo` ← Workers AI ←
OpenRouter ← Pollinations ← FreeLLMAPI/OmniRoute (تطوير) ← Gemini (معطّل) ←
CodeCraft (تطوير) ← mock.

**سياق keyless (تحديث 2026-12-06):** كل مزودي keyless `contextPolicy: 'prompt-only'`؛
لا يُرسل `boardSummary` ولا `pdfText` ولا أسماء/بريد/هاتف. سبب ذلك أن طبقاتهم المجانية
قد تسجل الـprompt. هذا يعني أن دروس PDF/السبورة الحالية تُفقد سياقها عند نجاح keyless؛
تحسين ذلك يحتاج مزوداً بسياق كامل أو موافقة صريحة على إرسال النص غير الشخصي.

## ما يلزم قبل الإنتاج
- مراجعة قانونية لشروط BlockRun/Kilo، خاصة من هم أقل من 18 والاستخدام التجاري.
  **قرار المالك 2026-12-06:** أُضيفوا إلى production لتوفير الحصة، والمخاطرة مقبولة
  مؤقتاً؛ تبقى المراجعة مطلوبة قبل تسويق واسع.
- منع أي PII/اسم طالب/PDF في prompts الطبقات المجانية؛ الكود يفرض `prompt-only`.
- مراقبة 429/الزمن: BlockRun 30/min، OVH 2/min، Free.ai 30K tokens/day، Kilo 200/hr.
- عند فشل keyless كلها يبقى Workers AI fallback ويعمل التسجيل/الحفظ.
