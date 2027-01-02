import { describe, expect, it, vi } from 'vitest';
import { KEYLESS_TEXT_ENDPOINT, KEYLESS_TIMEOUT_MS, askKeylessDirect, promptOnly } from '../../src/ai/keyless';

describe('client keyless fallback', () => {
  it('keeps the browser call within 45 seconds', () => {
    expect(KEYLESS_TIMEOUT_MS).toBeLessThanOrEqual(45_000);
  });

  it('sends only the teacher request and no key', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      choices: [{ message: { content: '{"title":"درس","steps":[]}' } }],
    }), { status: 200 }));
    const reply = await askKeylessDirect('سياق كبير عن اللوحة\nطلب المدرس: اشرح الخلية', { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(reply?.provider).toBe('pollinations');
    expect(reply?.text).toContain('درس');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(KEYLESS_TEXT_ENDPOINT);
    const headers = init.headers as Record<string, string>;
    expect(Object.keys(headers).map((key) => key.toLowerCase())).not.toContain('authorization');
    const body = JSON.parse(String(init.body)) as { messages: Array<{ role: string; content: string }> };
    expect(body.messages.at(-1)?.content).toBe('طلب المدرس: اشرح الخلية');
  });

  it('returns null on an HTTP failure', async () => {
    const fetchImpl = vi.fn(async () => new Response('busy', { status: 503 }));
    expect(await askKeylessDirect('طلب المدرس: x', { fetchImpl: fetchImpl as unknown as typeof fetch })).toBeNull();
  });

  it('gives up on a silent endpoint after the timeout', async () => {
    const fetchImpl = (_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
    const started = Date.now();
    const reply = await askKeylessDirect('طلب المدرس: x', { fetchImpl: fetchImpl as unknown as typeof fetch, timeoutMs: 30 });
    expect(reply).toBeNull();
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('rethrows when the caller itself cancels', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = (_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
      if (init.signal?.aborted) reject(new DOMException('aborted', 'AbortError'));
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
    await expect(askKeylessDirect('طلب المدرس: x', { signal: controller.signal, fetchImpl: fetchImpl as unknown as typeof fetch })).rejects.toThrow();
  });

  it('promptOnly keeps only the teacher request', () => {
    expect(promptOnly('board summary\nطلب المدرس: درس عن الماء')).toBe('طلب المدرس: درس عن الماء');
    expect(promptOnly('plain text')).toBe('plain text');
  });
});
