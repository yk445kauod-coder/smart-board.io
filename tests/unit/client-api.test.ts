import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, ApiError } from '../../src/app/api';

describe('browser API client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('maps a known server code to Arabic copy', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      error: { code: 'ai_disabled', message: 'ai_disabled', requestId: 'req-1' },
    }), { status: 503, headers: { 'content-type': 'application/json' } })));

    await expect(apiFetch('/x')).rejects.toMatchObject({
      code: 'ai_disabled',
      status: 503,
      requestId: 'req-1',
    });
    await expect(apiFetch('/x')).rejects.toBeInstanceOf(ApiError);
  });

  it('turns a network failure into network_unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(apiFetch('/x')).rejects.toMatchObject({ code: 'network_unavailable', status: 0 });
  });

  it('aborts a hung request with request_timeout', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    })));
    await expect(apiFetch('/x', { timeoutMs: 5 })).rejects.toMatchObject({ code: 'request_timeout' });
  });

  it('rejects a non-JSON gateway response instead of crashing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>bad gateway</html>', { status: 502 })));
    await expect(apiFetch('/x')).rejects.toMatchObject({ code: 'invalid_response', status: 502 });
  });
});
