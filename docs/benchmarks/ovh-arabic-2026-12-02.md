# OVHcloud keyless — Arabic lesson benchmark (2026-12-02)

## الهدف
اختيار موديل OVHcloud keyless كمزود أساسي، وقياس جودة JSON والرسم والسرعة على درس عربي
حقيقي قبل تغيير ترتيب المزودين. لا مفاتيح ولا بيانات طلاب.

## المنهج
- endpoint: `https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions` بلا `Authorization`.
- نفس `buildLessonMessages` المستخدم في التطبيق (نظام + سياق + طلب).
- الموضوع: **دورة الماء**، الصف الخامس، 3 دقائق، طالب واحد، 3 خطوات على الأقل.
- `response_format=json_object`، `temperature=0.2`، `max_tokens=4096`.
- التحقق عبر `parseLessonScript` ثم `opsToCommands(..., emptyDoc())` — نفس مسار الإنتاج.
- النقاط (100): JSON/schema 25، ≥3 خطوات 15، ≥8 عمليات 15، ≥2 أنواع رسم 10،
  ≥3 كلمات مفتاحية 15، نسبة عربية ≥0.5 10، زمن ≤30s 10 (≤60s 5).
- **ليس تقييماً بصرياً بشرياً**؛ يقيس صلاحية البنية والرسم، لا جمال السبورة.

## النتائج — دورة الماء

| الموديل | HTTP | الزمن | JSON | خطوات | عمليات | أنواع رسم | كلمات | عربية | النقاط |
|---|---:|---:|---|---:|---:|---:|---:|---:|---:|
| `Mistral-Small-3.2-24B-Instruct-2506` | 200 | 23.1s | ✅ | 3 | 12 | 4 | 5/8 | 1.0 | **100** |
| `Meta-Llama-3_3-70B-Instruct` | 200 | 25.8s | ✅ | 4 | 12 | 4 | 4/8 | 1.0 | **100** |
| `Qwen3.5-397B-A17B` | 200 | 35.3s | ❌ | — | — | — | — | — | 0 |
| `Qwen3.6-27B` | 200 | 37.0s | ❌ (content فارغ) | — | — | — | — | — | 0 |

- Qwen 397B: JSON غير صالح، وظهر تسرب لغوي روسي في `say` (`куда`)؛ لم يُقبل.
- Qwen3.6-27B: 200 لكن `content` فارغ (استهلك reasoning)؛ لم يُقبل.
- Mistral وLlama: JSON صالح، 12 عملية، 4 أنواع رسم، عربية سليمة، وكل العمليات تحولت
  إلى BoardCommand عبر المسار الحقيقي.

## محاولة موضوع ثانٍ — التمثيل الضوئي
كل المحاولات أعادت **429** بعد إعادة محاولة واحدة (65s):
`Mistral` و`Llama` = 429. هذا يؤكد أن حد 2/min لكل IP عملياً أشد من المتوقع، وأن
التوافر غير مضمون. الملف الخام: `ovh-arabic-photosynthesis-2026-12-02.jsonl`.

## القرار
- **المزود الأساسي عند التفعيل:** OVHcloud keyless.
- **الموديل الأساسي:** `Mistral-Small-3.2-24B-Instruct-2506` — تعادل في النقاط مع Llama
  لكنه أسرع (23.1s مقابل 25.8s) وحصل على كلمات مفتاحية أكثر.
- **البديل داخل OVH:** `Meta-Llama-3_3-70B-Instruct` عبر `OVH_AI_MODEL` عند الحاجة.
- **الـfallback بعد OVH:** Workers AI ← OpenRouter ← Pollinations ← CodeCraft (تطوير فقط) ← mock.
- **مقفول في production** حتى `AI_APPROVED_PROVIDERS=ovhcloud` ومراجعة الشروط والسن؛
  النتائج لا تغيّر حكم الشروط.

## الخام
- `docs/benchmarks/ovh-arabic-2026-12-02.jsonl`
- `docs/benchmarks/ovh-arabic-photosynthesis-2026-12-02.jsonl`
- إعادة التشغيل: `pnpm ai:bench:ovh [model ...]` (تأخير 65s افتراضياً).
