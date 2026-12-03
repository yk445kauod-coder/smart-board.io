#!/usr/bin/env node
/**
 * Live probe for the OVHcloud AI Endpoints anonymous tier. No key is used.
 * Usage: pnpm ai:probe:ovh [model ...]
 * Anonymous limits: 2 req/min per IP and model; shared Cloudflare IPs can be exhausted.
 */
const base = process.env.OVH_AI_BASE_URL ?? 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1';
const models = process.argv.slice(2);
if (models.length === 0) models.push(process.env.OVH_AI_MODEL ?? 'Mistral-Small-3.2-24B-Instruct-2506');

const prompt = [
  'أعد JSON فقط بالشكل: {"title":"عنوان","steps":[{"title":"خطوة","say":"شرح","ops":[{"op":"write","text":"نص","x":80,"y":120}]}]}.',
  'الموضوع: دورة الماء. خطوة واحدة فقط بالعربية.',
].join(' ');

async function testModel(model) {
  const started = Date.now();
  try {
    const response = await globalThis.fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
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
    let jsonValid = false;
    try {
      const parsed = JSON.parse(content);
      jsonValid = Array.isArray(parsed.steps) && parsed.steps.length > 0;
    } catch {
      jsonValid = false;
    }
    console.log(JSON.stringify({
      model,
      status: response.status,
      ms: Date.now() - started,
      jsonValid,
      contentChars: typeof content === 'string' ? content.length : 0,
      content: typeof content === 'string' ? content.slice(0, 300) : null,
      error: payload?.message ?? payload?.error?.message ?? null,
    }));
    return jsonValid;
  } catch (error) {
    console.log(JSON.stringify({ model, status: 'fetch_error', ms: Date.now() - started, error: String(error).slice(0, 160) }));
    return false;
  }
}

let passed = 0;
for (const model of models) {
  if (await testModel(model)) passed += 1;
}
if (passed === 0) process.exitCode = 1;
