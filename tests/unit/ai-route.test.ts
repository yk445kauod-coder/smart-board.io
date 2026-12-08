import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../api/env';

const reserveAiQuota = vi.fn();
const finishAiQuota = vi.fn();
const isAiEnabled = vi.fn();
const setAiEnabled = vi.fn();
const getAiQuotaSnapshot = vi.fn();
const listAiProviderConfigs = vi.fn();
const setAiProviderConfig = vi.fn();
const resetAiProviderConfig = vi.fn();

vi.mock('../../api/auth', () => ({
  requireAuth: async (c: { set: (key: string, value: unknown) => void }, next: () => Promise<void>) => {
    c.set('user', { id: 'user-1', email: 'owner@example.test', name: 'Owner' });
    await next();
  },
}));

vi.mock('../../db/repo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../db/repo')>();
  return {
    ...actual,
    getMembership: async () => 'owner' as const,
    recordAudit: async () => undefined,
    reserveAiQuota: (...args: unknown[]) => reserveAiQuota(...args),
    finishAiQuota: (...args: unknown[]) => finishAiQuota(...args),
    isAiEnabled: (...args: unknown[]) => isAiEnabled(...args),
    setAiEnabled: (...args: unknown[]) => setAiEnabled(...args),
    getAiQuotaSnapshot: (...args: unknown[]) => getAiQuotaSnapshot(...args),
    listAiProviderConfigs: (...args: unknown[]) => listAiProviderConfigs(...args),
    setAiProviderConfig: (...args: unknown[]) => setAiProviderConfig(...args),
    resetAiProviderConfig: (...args: unknown[]) => resetAiProviderConfig(...args),
  };
});

import app from '../../api/index';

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
  AI_MOCK: '1',
} satisfies Env;

const headers = { authorization: 'Bearer test', 'content-type': 'application/json' };
const body = JSON.stringify({ prompt: 'دورة الماء في الطبيعة', language: 'ar' });

describe('AI lesson quota integration at the route boundary', () => {
  beforeEach(() => {
    reserveAiQuota.mockReset();
    finishAiQuota.mockReset();
    isAiEnabled.mockReset();
    setAiEnabled.mockReset();
    getAiQuotaSnapshot.mockReset();
    listAiProviderConfigs.mockReset();
    setAiProviderConfig.mockReset();
    resetAiProviderConfig.mockReset();
    listAiProviderConfigs.mockResolvedValue({});
    setAiProviderConfig.mockResolvedValue(undefined);
    resetAiProviderConfig.mockResolvedValue(undefined);
    isAiEnabled.mockResolvedValue(true);
    reserveAiQuota.mockResolvedValue({ ok: true, id: 'reservation-1' });
    finishAiQuota.mockResolvedValue(true);
  });

  it('reserves before the provider call and finishes the reservation on success', async () => {
    const response = await app.request('/api/orgs/org-1/ai/lesson', {
      method: 'POST',
      headers,
      body,
    }, baseEnv);

    expect(response.status).toBe(200);
    expect(reserveAiQuota).toHaveBeenCalledTimes(1);
    expect(finishAiQuota).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'reservation-1',
      expect.objectContaining({ status: 'success', provider: 'mock' }),
    );
  });

  it('returns 429 without calling the provider when the daily quota is full', async () => {
    reserveAiQuota.mockResolvedValue({ ok: false, reason: 'user_limit' });
    const response = await app.request('/api/orgs/org-1/ai/lesson', {
      method: 'POST',
      headers,
      body,
    }, baseEnv);

    expect(response.status).toBe(429);
    expect(finishAiQuota).not.toHaveBeenCalled();
  });

  it('returns 503 when the platform kill switch is off', async () => {
    isAiEnabled.mockResolvedValue(false);
    const response = await app.request('/api/orgs/org-1/ai/lesson', {
      method: 'POST',
      headers,
      body,
    }, baseEnv);

    expect(response.status).toBe(503);
    expect(reserveAiQuota).not.toHaveBeenCalled();
  });

  it('transcribes audio with Workers AI Whisper and records the reservation', async () => {
    const run = vi.fn().mockResolvedValue({ text: 'اشرح دورة الماء' });
    const response = await app.request('/api/orgs/org-1/ai/transcribe', {
      method: 'POST',
      headers,
      body: JSON.stringify({ audio: 'A'.repeat(200), language: 'ar' }),
    }, { ...baseEnv, AI: { run } });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ text: 'اشرح دورة الماء' });
    expect(run).toHaveBeenCalledWith('@cf/openai/whisper-large-v3-turbo', {
      audio: 'A'.repeat(200),
      language: 'ar',
      task: 'transcribe',
    });
    expect(finishAiQuota).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'reservation-1',
      expect.objectContaining({ status: 'success', provider: 'workers-ai', model: '@cf/openai/whisper-large-v3-turbo' }),
    );
  });

  it('returns 503 for transcription when the AI binding is absent', async () => {
    const response = await app.request('/api/orgs/org-1/ai/transcribe', {
      method: 'POST',
      headers,
      body: JSON.stringify({ audio: 'A'.repeat(200), language: 'ar' }),
    }, baseEnv);

    expect(response.status).toBe(503);
    expect(reserveAiQuota).not.toHaveBeenCalled();
  });

  it('exposes usage and provider status without leaking provider keys', async () => {
    getAiQuotaSnapshot.mockResolvedValue({
      enabled: true,
      used: { platform: 3, org: 2, user: 1 },
    });
    const usage = await app.request('/api/orgs/org-1/ai/usage', { headers }, { ...baseEnv, PLATFORM_ADMIN_EMAILS: 'owner@example.test' });
    expect(usage.status).toBe(200);
    expect(await usage.json()).toMatchObject({ enabled: true, canManage: true, used: { user: 1 } });

    const providers = await app.request('/api/orgs/org-1/ai/providers', { headers }, {
      ...baseEnv,
      OPENROUTER_API_KEY: 'super-secret-key',
    });
    expect(providers.status).toBe(200);
    const text = await providers.text();
    expect(text).toContain('openrouter');
    expect(text).not.toContain('super-secret-key');
  });

  it('exposes platform provider controls to platform admins only', async () => {
    const denied = await app.request('/api/admin/providers', { headers }, baseEnv);
    expect(denied.status).toBe(403);

    const allowed = await app.request('/api/admin/providers', { headers }, {
      ...baseEnv,
      PLATFORM_ADMIN_EMAILS: 'owner@example.test',
      BLOCKRUN_ENABLED: '1',
    });
    expect(allowed.status).toBe(200);
    const body = await allowed.json() as { providers: Array<{ id: string; active: boolean }> };
    expect(body.providers.find((item) => item.id === 'blockrun')?.active).toBe(true);

    const patched = await app.request('/api/admin/providers/blockrun', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ enabled: true, model: 'custom-model', baseUrl: 'https://custom.test/v1', priority: 5 }),
    }, { ...baseEnv, PLATFORM_ADMIN_EMAILS: 'owner@example.test', BLOCKRUN_ENABLED: '1' });
    expect(patched.status).toBe(200);
    expect(setAiProviderConfig).toHaveBeenCalledWith(
      expect.anything(),
      'user-1',
      { providerId: 'blockrun', enabled: true, model: 'custom-model', baseUrl: 'https://custom.test/v1', priority: 5 },
    );

    const reset = await app.request('/api/admin/providers/blockrun', {
      method: 'DELETE',
      headers,
    }, { ...baseEnv, PLATFORM_ADMIN_EMAILS: 'owner@example.test' });
    expect(reset.status).toBe(200);
    expect(resetAiProviderConfig).toHaveBeenCalledWith(expect.anything(), 'user-1', 'blockrun');
  });

  it('only lets a platform admin flip the global switch', async () => {
    setAiEnabled.mockResolvedValue(false);
    const denied = await app.request('/api/orgs/org-1/ai/control', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ enabled: false }),
    }, baseEnv);
    expect(denied.status).toBe(403);

    const allowed = await app.request('/api/orgs/org-1/ai/control', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ enabled: false }),
    }, { ...baseEnv, PLATFORM_ADMIN_EMAILS: 'owner@example.test' });
    expect(allowed.status).toBe(200);
    expect(setAiEnabled).toHaveBeenCalledWith(expect.anything(), expect.anything(), false);
  });
});
