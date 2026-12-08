import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../../api/env';
import { can, type Action } from '../../shared/auth/roles';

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
    getMembership: async () => 'student' as const,
    getBoard: async (_pool: unknown, _ctx: unknown, boardId: string) => ({ id: boardId, createdBy: boardId === 'board-2' ? 'teacher-1' : 'user-test' }),
    hasBoardShare: async (_pool: unknown, _ctx: unknown, _boardId: string, token: string) => token === 'good-share',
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

const CASES: Array<{ method: string; path: string; action: Action }> = [
  { method: 'PATCH', path: '/api/orgs/:orgId', action: 'org.manage' },
  { method: 'POST', path: '/api/orgs/:orgId/ai/lesson', action: 'board.write' },
  { method: 'PATCH', path: '/api/orgs/:orgId/ai/control', action: 'org.manage' },
  { method: 'POST', path: '/api/orgs/:orgId/ai/lesson/stream', action: 'board.write' },
  { method: 'POST', path: '/api/orgs/:orgId/ai/transcribe', action: 'board.write' },
  { method: 'GET', path: '/api/orgs/:orgId/members', action: 'members.manage' },
  { method: 'POST', path: '/api/orgs/:orgId/members', action: 'members.manage' },
  { method: 'PATCH', path: '/api/orgs/:orgId/members/:memberId', action: 'members.manage' },
  { method: 'DELETE', path: '/api/orgs/:orgId/members/:memberId', action: 'members.manage' },
  { method: 'GET', path: '/api/orgs/:orgId/audit', action: 'audit.read' },
  { method: 'POST', path: '/api/orgs/:orgId/projects', action: 'project.write' },
  { method: 'PATCH', path: '/api/orgs/:orgId/projects/:projectId', action: 'project.write' },
  { method: 'DELETE', path: '/api/orgs/:orgId/projects/:projectId', action: 'project.delete' },
  { method: 'POST', path: '/api/orgs/:orgId/boards', action: 'project.write' },
  { method: 'PATCH', path: '/api/orgs/:orgId/boards/:boardId', action: 'board.write' },
  { method: 'DELETE', path: '/api/orgs/:orgId/boards/:boardId', action: 'board.delete' },
  { method: 'POST', path: '/api/orgs/:orgId/boards/:boardId/live', action: 'board.read' },
  { method: 'POST', path: '/api/orgs/:orgId/library', action: 'library.write' },
  { method: 'DELETE', path: '/api/orgs/:orgId/library/:itemId', action: 'library.write' },
  { method: 'POST', path: '/api/orgs/:orgId/uploads', action: 'storage.write' },
];

function concrete(path: string): string {
  return path.replace(':orgId', 'org-1').replace(':projectId', 'project-1').replace(':boardId', 'board-1').replace(':memberId', 'member-1').replace(':itemId', 'item-1');
}

describe('RBAC guard on org routes', () => {
  it('returns 403 for every privileged route a student cannot use', async () => {
    const denied = CASES.filter((item) => !can('student', item.action));
    expect(denied.length).toBeGreaterThan(0);
    for (const route of denied) {
      const response = await app.request(concrete(route.path), {
        method: route.method,
        headers: { authorization: 'Bearer test' },
      }, env);
      expect(response.status, `${route.method} ${route.path} (${route.action})`).toBe(403);
    }
  });

  it('lets a student through to board.write routes instead of forbidding them', async () => {
    const allowed = CASES.filter((item) => can('student', item.action));
    expect(allowed.map((item) => item.action)).toEqual(['board.write', 'board.write', 'board.write', 'board.write', 'board.read']);
    for (const route of allowed) {
      const response = await app.request(concrete(route.path), {
        method: route.method,
        headers: { authorization: 'Bearer test' },
      }, env);
      expect(response.status, `${route.method} ${route.path}`).not.toBe(403);
    }
  });
});

  it('requires a valid share token for a student reading a teacher board', async () => {
    const denied = await app.request('/api/orgs/org-1/boards/board-2', {
      headers: { authorization: 'Bearer test' },
    }, env);
    expect(denied.status).toBe(403);

    const bad = await app.request('/api/orgs/org-1/boards/board-2?share=wrong', {
      headers: { authorization: 'Bearer test' },
    }, env);
    expect(bad.status).toBe(403);

    const allowed = await app.request('/api/orgs/org-1/boards/board-2?share=good-share', {
      headers: { authorization: 'Bearer test' },
    }, env);
    expect(allowed.status).toBe(200);
  });

  it('exposes runtime config without authentication', async () => {
    const response = await app.request('/api/config', {}, env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ verificationRequired: false, authConfigured: true });
  });

  it('retires remote TTS and points clients to browser speech', async () => {
    const response = await app.request('/api/orgs/org-1/tts', {
      method: 'POST',
      headers: { authorization: 'Bearer test', 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'مرحباً', lang: 'ar' }),
    }, env);
    expect(response.status).toBe(410);
    await expect(response.json()).resolves.toMatchObject({ error: { code: 'tts_disabled' } });
  });
