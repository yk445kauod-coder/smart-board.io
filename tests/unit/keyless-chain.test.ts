import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../api/env';
import { buildProviders } from '../../api/ai/providers';
import { completeLegacyChat } from '../../api/ai/legacy';
import { textToBoardCommands } from '../../services/ai/omnirouter/providers';

const LESSON = JSON.stringify([
  { action: 'addWordArt', text: 'الخلية الحيوانية' },
  { action: 'addNote', content: 'الخلية وحدة البناء', x: 80, y: 160 },
]);

const body = {
  req: { mode: 'full-lesson', prompt: 'اشرح الخلية الحيوانية بدرس كامل', language: 'ar' } as never,
  system: 'system',
  user: 'طلب المدرس: اشرح الخلية الحيوانية بدرس كامل',
};

function prodEnv(extra: Record<string, unknown> = {}): Env {
  return { ENVIRONMENT: 'production', ...extra } as Env;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('keyless provider chain', () => {
  it('production with no keys still has the keyless Pollinations layer', () => {
    expect(buildProviders(prodEnv()).map((item) => item.id)).toEqual(['pollinations']);
  });

  it('keeps the order Workers AI, OpenRouter, then Pollinations', () => {
    const env = prodEnv({
      AI: { run: vi.fn() } as never,
      OPENROUTER_API_KEY: 'test-openrouter',
      AI_APPROVED_PROVIDERS: 'workers-ai,openrouter',
    });
    expect(buildProviders(env).map((item) => item.id)).toEqual(['workers-ai', 'openrouter', 'pollinations']);
  });

  it('can be switched off explicitly', () => {
    expect(buildProviders(prodEnv({ POLLINATIONS_ENABLED: '0' }))).toEqual([]);
  });

  it('falls back from a failing Workers AI to keyless Pollinations, never to an offline lesson', async () => {
    const env = prodEnv({
      AI: { run: vi.fn(async () => { throw new Error('quota'); }) } as never,
      AI_APPROVED_PROVIDERS: 'workers-ai,pollinations',
    });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      choices: [{ message: { content: LESSON } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await completeLegacyChat(env, body);
    expect(result.provider).toBe('pollinations');
    expect(result.fallback).toBe(false);
    expect(textToBoardCommands(result.text).length).toBeGreaterThan(0);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://text.pollinations.ai/openai/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBeUndefined();
  });

  it('reports no_ai_available when nothing answers instead of a deterministic lesson', async () => {
    await expect(completeLegacyChat(prodEnv({ POLLINATIONS_ENABLED: '0' }), body)).rejects.toThrow('no_ai_available');
  });

  it('gives a silent keyless provider 45 seconds, no more', async () => {
    vi.useFakeTimers();
    const seen = { aborted: false };
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_, reject) => {
      init.signal?.addEventListener('abort', () => {
        seen.aborted = true;
        reject(new DOMException('aborted', 'AbortError'));
      });
    })));
    const run = completeLegacyChat(prodEnv(), body).catch((error: Error) => error);
    await vi.advanceTimersByTimeAsync(44_000);
    expect(seen.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(seen.aborted).toBe(true);
    expect((await run).message).toBe('no_ai_available');
  });
});
