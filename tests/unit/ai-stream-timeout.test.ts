import { afterEach, describe, expect, it, vi } from 'vitest';
import { LESSON_IDLE_TIMEOUT_MS, streamLesson } from '../../src/ai/stream';

function options(signal = new AbortController().signal) {
  return { orgId: 'org-1', token: 'token', body: {}, signal, onStep: vi.fn(), onDone: vi.fn() };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('lesson stream timeouts', () => {
  it('gives up with a timeout code when the server goes silent', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const run = streamLesson(options());
    const assertion = expect(run).rejects.toMatchObject({ code: 'request_timeout' });
    await vi.advanceTimersByTimeAsync(LESSON_IDLE_TIMEOUT_MS + 1);
    await assertion;
  });

  it('reports a user stop as an abort, not a timeout', async () => {
    vi.useFakeTimers();
    const caller = new AbortController();
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    const run = streamLesson(options(caller.signal));
    const assertion = expect(run).rejects.toMatchObject({ code: 'request_aborted' });
    caller.abort();
    await assertion;
  });
});
