#!/usr/bin/env node
/**
 * Arabic lesson benchmark for the keyless OVHcloud endpoint.
 * Usage: pnpm ai:bench:ovh [model ...]
 * It never uses an API key. Anonymous calls are limited to 2/min per IP/model,
 * so the default delay is 65s and 429 responses are retried once.
 */
import { buildLessonMessages } from '../shared/ai/prompt';
import { parseLessonScript, opsToCommands } from '../shared/ai/protocol';
import { emptyDoc } from '../shared/board/model';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.OVH_AI_BASE_URL ?? 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1';
const models = process.argv.slice(2);
if (models.length === 0) {
  models.push(
    'Qwen3.5-397B-A17B',
    'Qwen3.6-27B',
    'Meta-Llama-3_3-70B-Instruct',
    'Mistral-Small-3.2-24B-Instruct-2506',
  );
}
const delayMs = Number(process.env.BENCH_DELAY_MS ?? 65_000);
const retries = Number(process.env.BENCH_RETRIES ?? 1);
const prompt = process.env.BENCH_PROMPT ?? 'اشرح دورة الماء لطالب في الصف الخامس في ثلاث دقائق. ارسم مخططاً مبسطاً بثلاث خطوات على الأقل، واستخدم كتابة وأشكالاً وأسهماً.';
const saveDir = process.env.BENCH_SAVE_DIR;
const keywords = ['ماء', 'تبخر', 'تكاثف', 'هطول', 'سحاب', 'شمس', 'بخار', 'مطر'];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Result {
  model: string;
  status: number | 'fetch_error';
  ms: number;
  jsonValid: boolean;
  steps: number;
  ops: number;
  commands: number;
  visualTypes: number;
  keywordHits: number;
  arabicRatio: number;
  score: number;
  error?: string;
  sample?: string;
}

function arabicRatio(text: string): number {
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (!letters) return 0;
  const arabic = letters.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  return Math.round((arabic / letters.length) * 100) / 100;
}

async function callModel(model: string): Promise<Result> {
  const started = Date.now();
  const messages = buildLessonMessages({
    prompt,
    durationMinutes: 3,
    audience: 'student',
    grade: 'الصف الخامس',
  });

  let response: Response | null = null;
  let payload: Record<string, unknown> | null = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      response = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.2,
          max_tokens: 4096,
          response_format: { type: 'json_object' },
        }),
      });
      payload = await response.json().catch(() => null) as Record<string, unknown> | null;
    } catch (error) {
      if (attempt === retries) {
        return { model, status: 'fetch_error', ms: Date.now() - started, jsonValid: false, steps: 0, ops: 0, commands: 0, visualTypes: 0, keywordHits: 0, arabicRatio: 0, score: 0, error: String(error).slice(0, 160) };
      }
      await sleep(delayMs);
      continue;
    }
    if (response.status !== 429 || attempt === retries) break;
    await sleep(delayMs);
  }

  const ms = Date.now() - started;
  const status = response?.status ?? 'fetch_error';
  const content = ((payload?.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message?.content) ?? '';
  if (saveDir) {
    await mkdir(saveDir, { recursive: true });
    const digest = createHash('sha256').update(`${model}\n${prompt}`).digest('hex').slice(0, 12);
    await writeFile(`${saveDir}/${model.replace(/[^a-zA-Z0-9._-]+/g, '_')}-${digest}.json`, JSON.stringify({ model, prompt, status, content, payload }, null, 2));
  }
  if (!response?.ok || !content) {
    return {
      model,
      status,
      ms,
      jsonValid: false,
      steps: 0,
      ops: 0,
      commands: 0,
      visualTypes: 0,
      keywordHits: 0,
      arabicRatio: 0,
      score: 0,
      error: String((payload as { message?: string; error?: { message?: string } } | null)?.message ?? (payload as { error?: { message?: string } } | null)?.error?.message ?? 'empty content').slice(0, 200),
      sample: content.slice(0, 200),
    };
  }

  try {
    const script = parseLessonScript(content);
    const commands = opsToCommands(script, emptyDoc());
    const text = script.steps.map((step) => `${step.title} ${step.say} ${step.ops.map((op) => 'text' in op ? op.text : '').join(' ')}`).join(' ');
    const ops = script.steps.reduce((total, step) => total + step.ops.length, 0);
    const visualTypes = new Set(script.steps.flatMap((step) => step.ops.map((op) => op.op)).filter((op) => op !== 'write' && op !== 'title' && op !== 'clear' && op !== 'erase')).size;
    const keywordHits = keywords.filter((word) => text.includes(word)).length;
    const ratio = arabicRatio(text);
    let score = 0;
    score += 25; // valid JSON + schema
    if (script.steps.length >= 3) score += 15;
    if (ops >= 8) score += 15;
    if (visualTypes >= 2) score += 10;
    if (keywordHits >= 3) score += 15;
    if (ratio >= 0.5) score += 10;
    if (ms <= 30_000) score += 10;
    else if (ms <= 60_000) score += 5;
    return { model, status, ms, jsonValid: true, steps: script.steps.length, ops, commands: commands.length, visualTypes, keywordHits, arabicRatio: ratio, score, sample: content.slice(0, 200) };
  } catch (error) {
    return { model, status, ms, jsonValid: false, steps: 0, ops: 0, commands: 0, visualTypes: 0, keywordHits: 0, arabicRatio: 0, score: 0, error: String(error).slice(0, 240), sample: content.slice(0, 200) };
  }
}

async function main() {
  const results: Result[] = [];
  for (const [index, model] of models.entries()) {
    if (index > 0) await sleep(delayMs);
    const result = await callModel(model);
    results.push(result);
    console.log(JSON.stringify(result));
  }
  const ranked = [...results].sort((a, b) => b.score - a.score || a.ms - b.ms);
  console.log(JSON.stringify({ ranked: ranked.map((item) => ({ model: item.model, score: item.score, jsonValid: item.jsonValid, steps: item.steps, ops: item.ops, visualTypes: item.visualTypes, keywordHits: item.keywordHits, arabicRatio: item.arabicRatio, ms: item.ms, status: item.status })) }));
  if (ranked[0]?.score === 0) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exit(1); });
