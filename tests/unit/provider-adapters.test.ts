import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../api/env';
import { buildProviders } from '../../api/ai/providers';

const baseEnv = {
  DATABASE_URL: 'postgres://user:pass@127.0.0.1:5432/smartboard',
  NEON_AUTH_BASE_URL: 'https://auth.example.test',
  NEON_AUTH_JWKS_URL: 'https://auth.example.test/.well-known/jwks.json',
  AWS_ACCESS_KEY_ID: '',
  AWS_SECRET_ACCESS_KEY: '',
  AWS_ENDPOINT_URL_S3: '',
  AWS_REGION: '',
  NEON_REALTIME_URL: '',
  NEON_REALTIME_SECRET: '',
  ENVIRONMENT: 'development',
} satisfies Env;

function stubCompletion() {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({
    choices: [{ message: { content: '{"title":"درس","steps":[]}' } }],
  }), { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('OpenAI-compatible provider adapters', () => {
  it('uses the current Pollinations OpenAI path and model', async () => {
    const fetchMock = stubCompletion();
    const provider = buildProviders({ ...baseEnv, POLLINATIONS_API_KEY: 'pollinations-test' })
      .find((item) => item.id === 'pollinations');
    expect(provider).toBeDefined();

    await provider!.complete({ task: 'draw', messages: [{ role: 'user', content: 'اختبار' }] });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://text.pollinations.ai/openai/chat/completions');
    const body = JSON.parse(String(init?.body)) as { model: string };
    expect(body.model).toBe('openai-fast');
    expect((init?.headers as Record<string, string>).authorization).toBe('Bearer pollinations-test');
  });

  it('uses a CodeCraft model that exists in its catalogue and allows an override', async () => {
    const fetchMock = stubCompletion();
    const provider = buildProviders({
      ...baseEnv,
      CODECRAFT_API_KEY: 'codecraft-test',
      CODECRAFT_MODEL: 'deepseek-v4-flash-0731',
    }).find((item) => item.id === 'codecraft');
    expect(provider).toBeDefined();

    await provider!.complete({ task: 'draw', messages: [{ role: 'user', content: 'اختبار' }] });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://codecraftapi.com/v1/messages');
    expect((init?.headers as Record<string, string>)['x-api-key']).toBe('codecraft-test');
    expect((init?.headers as Record<string, string>)['anthropic-version']).toBe('2023-06-01');
    const body = JSON.parse(String(init?.body)) as { model: string };
    expect(body.model).toBe('deepseek-v4-flash-0731');
  });

  it('keeps CodeCraft out of production even when approved', () => {
    const providers = buildProviders({
      ...baseEnv,
      ENVIRONMENT: 'production',
      CODECRAFT_API_KEY: 'codecraft-test',
      AI_APPROVED_PROVIDERS: 'codecraft',
    });
    expect(providers.some((item) => item.id === 'codecraft')).toBe(false);
  });

  it('calls Gemini generateContent with the key and parses candidates', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: '{"title":"درس","steps":[]}' }] } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const provider = buildProviders({ ...baseEnv, GEMINI_API_KEY: 'gemini-test' })
      .find((item) => item.id === 'gemini');
    expect(provider).toBeDefined();

    const result = await provider!.complete({
      task: 'draw',
      messages: [
        { role: 'system', content: 'أخرج JSON فقط' },
        { role: 'user', content: 'اشرح الكسور' },
      ],
    });

    expect(result.provider).toBe('gemini');
    expect(result.text).toContain('"title"');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('gemini-test');
    const body = JSON.parse(String(init?.body)) as {
      contents: Array<{ role: string; parts: Array<{ text: string }> }>;
      systemInstruction: { parts: Array<{ text: string }> };
    };
    expect(body.systemInstruction.parts[0]!.text).toContain('JSON');
    expect(body.contents[0]!.role).toBe('user');
  });

  it('streams Gemini SSE parts', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        const event = (text: string) => encoder.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\n\n`);
        controller.enqueue(event('{"title":'));
        controller.enqueue(event('"دورة","steps":[]}'));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stream, {
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
    })));
    const provider = buildProviders({ ...baseEnv, GEMINI_API_KEY: 'gemini-test' })
      .find((item) => item.id === 'gemini');
    expect(provider?.stream).toBeDefined();
    const chunks: string[] = [];
    const result = await provider!.stream!(
      { task: 'draw', messages: [{ role: 'user', content: 'اختبار' }] },
      (chunk) => chunks.push(chunk),
    );
    expect(chunks.join('')).toContain('دورة');
    expect(result.text).toContain('دورة');
  });
});
