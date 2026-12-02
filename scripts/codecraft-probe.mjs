#!/usr/bin/env node
/**
 * Live probe for CodeCraft (development only). It never prints the API key.
 * Usage: CODECRAFT_API_KEY=... pnpm ai:probe:codecraft [model ...]
 */
const key = process.env.CODECRAFT_API_KEY;
if (!key) {
  console.error('CODECRAFT_API_KEY is required');
  process.exit(2);
}

const base = 'https://codecraftapi.com/v1';
const models = process.argv.slice(2);
if (models.length === 0) models.push(process.env.CODECRAFT_MODEL ?? 'gpt-5.5');

async function listModels() {
  const response = await globalThis.fetch(`${base}/models`, { headers: { authorization: `Bearer ${key}` } });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`models HTTP ${response.status}`);
  const ids = Array.isArray(payload?.data) ? payload.data.map((item) => item.id) : [];
  console.log(JSON.stringify({ endpoint: 'models', status: response.status, count: ids.length, ids }));
}

const prompt = [
  'أعد JSON فقط بالشكل: {"title":"عنوان","steps":[{"title":"خطوة","say":"شرح","ops":[{"op":"write","text":"نص","x":80,"y":120}]}]}.',
  'الموضوع: دورة الماء. خطوة واحدة فقط بالعربية.',
].join(' ');

async function testModel(model) {
  const started = Date.now();
  try {
    const response = await globalThis.fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 2048,
        response_format: { type: 'json_object' },
      }),
    });
    const payload = await response.json().catch(() => null);
    const content = payload?.choices?.[0]?.message?.content;
    let valid = false;
    try {
      const parsed = JSON.parse(content);
      valid = Array.isArray(parsed.steps) && parsed.steps.length > 0;
    } catch {
      valid = false;
    }
    const errorCode = payload?.error?.code ?? null;
    const billing = response.status === 402 || errorCode === 'insufficient_quota' || errorCode === 'insufficient_funds';
    console.log(JSON.stringify({
      endpoint: 'chat',
      model,
      status: response.status,
      ms: Date.now() - started,
      jsonValid: valid,
      contentChars: typeof content === 'string' ? content.length : 0,
      errorCode,
      error: payload?.error?.message ?? null,
      hint: billing
        ? 'CodeCraft account has no active free allowance/balance. Activate the Free plan (0.5M tokens/month) or top up in Dashboard → Billing, then rerun. The adapter/code is not the problem.'
        : null,
    }));
    return valid;
  } catch (error) {
    console.log(JSON.stringify({ endpoint: 'chat', model, status: 'fetch_error', ms: Date.now() - started, error: String(error).slice(0, 160) }));
    return false;
  }
}

await listModels();
let passed = 0;
for (const model of models) {
  if (await testModel(model)) passed += 1;
}
if (passed === 0) process.exitCode = 1;
