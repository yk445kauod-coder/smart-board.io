import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, setTokenRefresher } from '../../src/app/api';
import { jwtExpiresAt, refreshDelay, tokenExpiresSoon } from '../../src/app/session';

function jwtWithExp(exp: number): string {
  const payload = btoa(JSON.stringify({ exp }));
  return `header.${payload}.signature`;
}

afterEach(() => {
  setTokenRefresher(null);
  vi.unstubAllGlobals();
});

describe('session token expiry', () => {
  it('reads the exp claim from a JWT', () => {
    expect(jwtExpiresAt(jwtWithExp(1_800_000_000))).toBe(1_800_000_000_000);
  });

  it('returns null for malformed tokens', () => {
    expect(jwtExpiresAt('not-a-jwt')).toBeNull();
    expect(jwtExpiresAt('a.%%%.c')).toBeNull();
  });

  it('refreshes before expiry and never with a negative delay', () => {
    const now = 1_800_000_000_000;
    expect(refreshDelay(now + 120_000, now)).toBe(60_000);
    expect(refreshDelay(now + 10_000, now)).toBe(5_000);
    expect(tokenExpiresSoon(jwtWithExp((now + 30_000) / 1000), now)).toBe(true);
    expect(tokenExpiresSoon(jwtWithExp((now + 300_000) / 1000), now)).toBe(false);
  });
});

describe('apiFetch session recovery', () => {
  it('refreshes once on 401 and retries with the new token', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (calls.length === 1) {
        return new Response(JSON.stringify({ error: { code: 'unauthorized' } }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    setTokenRefresher(async () => 'new-token');

    await expect(apiFetch('/api/me', { token: 'old-token' })).resolves.toEqual({ ok: true });

    expect(calls).toHaveLength(2);
    expect((calls[0]?.init?.headers as Record<string, string>).authorization).toBe('Bearer old-token');
    expect((calls[1]?.init?.headers as Record<string, string>).authorization).toBe('Bearer new-token');
  });
});
