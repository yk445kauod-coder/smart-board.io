import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../../api/env';

vi.mock('../../api/auth', () => ({
  requireAuth: async (c: { set: (key: string, value: unknown) => void }, next: () => Promise<void>) => {
    c.set('user', { id: 'user-test', email: 'user@example.test', name: 'Test' });
    await next();
  },
}));

vi.mock('../../db/repo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../db/repo')>();
  return {
    ...actual,
    listOrgs: async () => [],
    getConsent: async () => null,
    saveConsent: async (_pool: unknown, userId: string, input: { ageBand: string; guardianConsent: boolean; guardianEmail?: string }) => ({
      userId,
      ageBand: input.ageBand,
      guardianConsent: input.guardianConsent,
      guardianEmail: input.guardianEmail ?? null,
      legalVersion: '2026-11-27',
      updatedAt: new Date().toISOString(),
    }),
  };
});

import app from '../../api/index';

const env = {
  DATABASE_URL: 'postgres://user:pass@127.0.0.1:5432/smartboard',
  NEON_AUTH_BASE_URL: 'https://auth.example.test',
  NEON_AUTH_JWKS_URL: 'https://auth.example.test/.well-known/jwks.json',
  AWS_ACCESS_KEY_ID: '',
  AWS_SECRET_ACCESS_KEY: '',
  AWS_ENDPOINT_URL_S3: '',
  AWS_REGION: '',
  NEON_REALTIME_URL: '',
  NEON_REALTIME_SECRET: '',
} satisfies Env;

describe('under-18 consent gate', () => {
  it('blocks a new user from creating a workspace before consent', async () => {
    const me = await app.request('/api/me', { headers: { authorization: 'Bearer test' } }, env);
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ consentRequired: true, orgs: [] });

    const org = await app.request('/api/orgs', {
      method: 'POST',
      headers: { authorization: 'Bearer test', 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'فصل', kind: 'independent' }),
    }, env);
    expect(org.status).toBe(403);
  });

  it('rejects a minor without guardian consent and accepts a complete record', async () => {
    const invalid = await app.request('/api/consent', {
      method: 'POST',
      headers: { authorization: 'Bearer test', 'content-type': 'application/json' },
      body: JSON.stringify({ ageBand: 'minor', guardianConsent: false }),
    }, env);
    expect(invalid.status).toBe(400);

    const valid = await app.request('/api/consent', {
      method: 'POST',
      headers: { authorization: 'Bearer test', 'content-type': 'application/json' },
      body: JSON.stringify({ ageBand: 'minor', guardianConsent: true, guardianEmail: 'guardian@example.test' }),
    }, env);
    expect(valid.status).toBe(201);
    expect(await valid.json()).toMatchObject({ consent: { ageBand: 'minor', guardianConsent: true } });
  });
});
