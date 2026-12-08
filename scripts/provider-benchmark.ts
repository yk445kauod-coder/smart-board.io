#!/usr/bin/env node
/**
 * Arabic lesson benchmark across every configured provider.
 * Usage: pnpm ai:bench:providers [provider-id ...]
 * Keys are read from the environment only; nothing is written to disk except optional results.
 */
import { buildLessonMessages } from '../shared/ai/prompt';
import { opsToCommands, parseLessonScript } from '../shared/ai/protocol';
import { emptyDoc } from '../shared/board/model';
import { buildProviders } from '../api/ai/providers';
import type { Env } from '../api/env';
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const env = {
  ENVIRONMENT: 'development',
  AI_MOCK: '0',
  AI_APPROVED_PROVIDERS: '',
  OVH_AI_ENABLED: process.env.OVH_AI_ENABLED ?? '1',
  BLOCKRUN_ENABLED: process.env.BLOCKRUN_ENABLED ?? '1',
  FREEAI_ENABLED: process.env.FREEAI_ENABLED ?? '1',
  KILO_ENABLED: process.env.KILO_ENABLED ?? '1',
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  POLLINATIONS_API_KEY: process.env.POLLINATIONS_API_KEY,
  CODECRAFT_API_KEY: process.env.CODECRAFT_API_KEY,
  CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
  CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
  AI_MODEL: process.env.AI_MODEL,
} as unknown as Env;

const requested = process.argv.slice(2);
const prompt = process.env.BENCH_PROMPT
  ?? 'اشرح دورة الماء لطالب في الصف الخامس في ثلاث دقائق. ارسم مخططاً مبسطاً بثلاث خطوات على الأقل، واستخدم كتابة وأشكالاً وأسهماً.';
const delayMs = Number(process.env.BENCH_DELAY_MS ?? 4_000);
const savePath = process.env.BENCH_SAVE;
const keywords = ['ماء', 'تبخر', 'تكاثف', 'هطول', 'سحاب', 'شمس', 'بخار', 'مطر'];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Result {
  provider: string;
  model: string;
  status: 'ok' | 'error';
  ms: number;
  jsonValid: boolean;
  steps: number;
  ops: number;
  commands: number;
  visualTypes: number;
  keywordHits: number;
  arabicRatio: number;
  score: number;
  inputTokens?: number;
  outputTokens?: number;
  error?: string;
}

function arabicRatio(text: string): number {
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (!letters) return 0;
  const arabic = letters.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  return Math.round((arabic / letters.length) * 100) / 100;
}

async function main() {
  const providers = buildProviders(env).filter((provider) => provider.id !== 'mock');
  const selected = requested.length === 0
    ? providers
    : providers.filter((provider) => requested.includes(provider.id));
  if (selected.length === 0) {
    console.error(`No configured providers matched. Available: ${providers.map((provider) => provider.id).join(', ')}`);
    process.exitCode = 1;
    return;
  }

  const messages = buildLessonMessages({
    prompt,
    durationMinutes: 3,
    audience: 'student',
    grade: 'الصف الخامس',
  });
  const results: Result[] = [];
  for (const [index, provider] of selected.entries()) {
    if (index > 0) await sleep(delayMs);
    const started = Date.now();
    try {
      const result = await provider.complete({ task: 'draw', messages, temperature: 0.2, maxTokens: 4096 });
      const script = parseLessonScript(result.text);
      const commands = opsToCommands(script, emptyDoc());
      const text = script.steps
        .map((step) => `${step.title} ${step.say} ${step.ops.map((op) => 'text' in op ? op.text : '').join(' ')}`)
        .join(' ');
      const ops = script.steps.reduce((total, step) => total + step.ops.length, 0);
      const visualTypes = new Set(script.steps.flatMap((step) => step.ops.map((op) => op.op)).filter((op) => op !== 'write' && op !== 'title' && op !== 'clear' && op !== 'erase')).size;
      const keywordHits = keywords.filter((word) => text.includes(word)).length;
      const ratio = arabicRatio(text);
      let score = 25;
      if (script.steps.length >= 3) score += 15;
      if (ops >= 8) score += 15;
      if (visualTypes >= 2) score += 10;
      if (keywordHits >= 3) score += 15;
      if (ratio >= 0.5) score += 10;
      const ms = Date.now() - started;
      if (ms <= 30_000) score += 10;
      else if (ms <= 60_000) score += 5;
      results.push({
        provider: provider.id,
        model: result.model,
        status: 'ok',
        ms,
        jsonValid: true,
        steps: script.steps.length,
        ops,
        commands: commands.length,
        visualTypes,
        keywordHits,
        arabicRatio: ratio,
        score,
        inputTokens: result.usage?.inputTokens,
        outputTokens: result.usage?.outputTokens,
      });
    } catch (error) {
      results.push({
        provider: provider.id,
        model: provider.label,
        status: 'error',
        ms: Date.now() - started,
        jsonValid: false,
        steps: 0,
        ops: 0,
        commands: 0,
        visualTypes: 0,
        keywordHits: 0,
        arabicRatio: 0,
        score: 0,
        error: (error instanceof Error ? error.message : String(error)).slice(0, 240),
      });
    }
    console.log(JSON.stringify(results[results.length - 1]));
  }

  const ranked = [...results].sort((a, b) => b.score - a.score || a.ms - b.ms);
  console.log(JSON.stringify({ ranked: ranked.map(({ error: _error, ...item }) => item) }));
  if (savePath) {
    await mkdir(dirname(savePath), { recursive: true });
    for (const result of results) await appendFile(savePath, `${JSON.stringify(result)}\n`);
  }
  if (ranked[0]?.score === 0) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exit(1); });
