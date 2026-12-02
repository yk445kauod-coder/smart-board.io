import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../../api/env';

const listProjects = vi.fn();
const isAiEnabled = vi.fn();
const searchWikipedia = vi.fn();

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
    isAiEnabled: (...args: unknown[]) => isAiEnabled(...args),
    listProjects: (...args: unknown[]) => listProjects(...args),
  };
});

vi.mock('../../api/ai/search', () => ({
  searchWikipedia: (...args: unknown[]) => searchWikipedia(...args),
}));

import app from '../../api/index';
import { RepoError } from '../../db/repo';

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
  ENVIRONMENT: 'development',
  AI_MOCK: '1',
} satisfies Env;

const headers = { authorization: 'Bearer test', 'content-type': 'application/json' };

describe('API error matrix', () => {
  it('returns 503 database_unavailable for a transient Neon failure', async () => {
    listProjects.mockRejectedValueOnce(Object.assign(new Error('Connection terminated due to connection timeout'), { code: '53000' }));
    const response = await app.request('/api/orgs/org-1/projects', { headers }, env);
    expect(response.status).toBe(503);
    expect((await response.json() as { error: { code: string } }).error.code).toBe('database_unavailable');
  });

  it('keeps a repository error code and status', async () => {
    listProjects.mockRejectedValueOnce(new RepoError(404, 'project_not_found', 'project not found'));
    const response = await app.request('/api/orgs/org-1/projects', { headers }, env);
    expect(response.status).toBe(404);
    expect((await response.json() as { error: { code: string } }).error.code).toBe('project_not_found');
  });

  it('returns 502 search_unavailable when Wikipedia is down', async () => {
    isAiEnabled.mockResolvedValueOnce(true);
    searchWikipedia.mockRejectedValueOnce(new Error('Wikipedia HTTP 503'));
    const response = await app.request('/api/orgs/org-1/ai/search?q=water', { headers }, env);
    expect(response.status).toBe(502);
    expect((await response.json() as { error: { code: string } }).error.code).toBe('search_unavailable');
  });

  it('returns a coded 404 for unknown routes', async () => {
    const response = await app.request('/api/not-a-route', { headers }, env);
    expect(response.status).toBe(404);
    expect((await response.json() as { error: { code: string } }).error.code).toBe('not_found');
  });
});
