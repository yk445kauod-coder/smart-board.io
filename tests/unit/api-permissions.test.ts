import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import app from '../../api/index';
import type { Env } from '../../api/env';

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

/** Every API route that is not explicitly public must reject a missing session. */
const PROTECTED: Array<{ method: string; path: string }> = [
  { method: 'GET', path: '/api/me' },
  { method: 'GET', path: '/api/consent' },
  { method: 'POST', path: '/api/consent' },
  { method: 'GET', path: '/api/features' },
  { method: 'GET', path: '/api/admin/users' },
  { method: 'PATCH', path: '/api/admin/users/:userId/role' },
  { method: 'GET', path: '/api/admin/activation-codes' },
  { method: 'POST', path: '/api/admin/activation-codes' },
  { method: 'GET', path: '/api/admin/flags' },
  { method: 'PATCH', path: '/api/admin/flags/:key' },
  { method: 'GET', path: '/api/admin/reports' },
  { method: 'POST', path: '/api/admin/payments' },
  { method: 'POST', path: '/api/admin/orgs/:orgId/preview' },
  { method: 'GET', path: '/api/admin/providers' },
  { method: 'GET', path: '/api/admin/billing' },
  { method: 'PATCH', path: '/api/admin/billing/:orgId' },
  { method: 'PATCH', path: '/api/admin/providers/:id' },
  { method: 'DELETE', path: '/api/admin/providers/:id' },
  { method: 'DELETE', path: '/api/me' },
  { method: 'POST', path: '/api/orgs' },
  { method: 'POST', path: '/api/orgs/:orgId/activate' },
  { method: 'GET', path: '/api/orgs/:orgId' },
  { method: 'PATCH', path: '/api/orgs/:orgId' },
  { method: 'GET', path: '/api/orgs/:orgId/onboarding' },
  { method: 'PUT', path: '/api/orgs/:orgId/onboarding' },
  { method: 'GET', path: '/api/orgs/:orgId/ai/providers' },
  { method: 'GET', path: '/api/orgs/:orgId/billing' },
  { method: 'GET', path: '/api/orgs/:orgId/ai/usage' },
  { method: 'PATCH', path: '/api/orgs/:orgId/ai/control' },
  { method: 'GET', path: '/api/orgs/:orgId/ai/search' },
  { method: 'POST', path: '/api/orgs/:orgId/ai/lesson' },
  { method: 'POST', path: '/api/orgs/:orgId/ai/lesson/stream' },
  { method: 'POST', path: '/api/orgs/:orgId/ai/transcribe' },
  { method: 'GET', path: '/api/orgs/:orgId/members' },
  { method: 'POST', path: '/api/orgs/:orgId/members' },
  { method: 'PATCH', path: '/api/orgs/:orgId/members/:memberId' },
  { method: 'DELETE', path: '/api/orgs/:orgId/members/:memberId' },
  { method: 'GET', path: '/api/orgs/:orgId/audit' },
  { method: 'GET', path: '/api/orgs/:orgId/projects' },
  { method: 'POST', path: '/api/orgs/:orgId/projects' },
  { method: 'GET', path: '/api/orgs/:orgId/projects/:projectId' },
  { method: 'PATCH', path: '/api/orgs/:orgId/projects/:projectId' },
  { method: 'DELETE', path: '/api/orgs/:orgId/projects/:projectId' },
  { method: 'GET', path: '/api/orgs/:orgId/projects/:projectId/boards' },
  { method: 'POST', path: '/api/orgs/:orgId/boards' },
  { method: 'GET', path: '/api/orgs/:orgId/boards/:boardId' },
  { method: 'PATCH', path: '/api/orgs/:orgId/boards/:boardId' },
  { method: 'DELETE', path: '/api/orgs/:orgId/boards/:boardId' },
  { method: 'POST', path: '/api/orgs/:orgId/boards/:boardId/live' },
  { method: 'GET', path: '/api/orgs/:orgId/boards/:boardId/live/events' },
  { method: 'POST', path: '/api/orgs/:orgId/boards/:boardId/live/events' },
  { method: 'PATCH', path: '/api/orgs/:orgId/boards/:boardId/live/events/:eventId' },
  { method: 'POST', path: '/api/orgs/:orgId/boards/:boardId/share' },
  { method: 'DELETE', path: '/api/orgs/:orgId/boards/:boardId/share' },
  { method: 'POST', path: '/api/orgs/:orgId/tts' },
  { method: 'GET', path: '/api/orgs/:orgId/knowledge' },
  { method: 'POST', path: '/api/orgs/:orgId/knowledge' },
  { method: 'DELETE', path: '/api/orgs/:orgId/knowledge/:documentId' },
  { method: 'GET', path: '/api/orgs/:orgId/library' },
  { method: 'POST', path: '/api/orgs/:orgId/library' },
  { method: 'DELETE', path: '/api/orgs/:orgId/library/:itemId' },
  { method: 'POST', path: '/api/orgs/:orgId/uploads' },
  { method: 'GET', path: '/api/orgs/:orgId/storage' },
  { method: 'GET', path: '/api/orgs/:orgId/files' },
  { method: 'DELETE', path: '/api/orgs/:orgId/files' },
];


/** Routes that change data or expose privileged reads must name their action. */
const PRIVILEGED: Array<{ method: string; path: string; action: string }> = [
  { method: 'GET', path: '/api/orgs/:orgId/billing', action: 'billing.read' },
  { method: 'PUT', path: '/api/orgs/:orgId/onboarding', action: 'project.write' },
  { method: 'PATCH', path: '/api/orgs/:orgId', action: 'org.manage' },
  { method: 'GET', path: '/api/orgs/:orgId/members', action: 'members.manage' },
  { method: 'POST', path: '/api/orgs/:orgId/activate', action: 'org.manage' },
  { method: 'POST', path: '/api/orgs/:orgId/ai/lesson', action: 'board.write' },
  { method: 'PATCH', path: '/api/orgs/:orgId/ai/control', action: 'org.manage' },
  { method: 'POST', path: '/api/orgs/:orgId/ai/lesson/stream', action: 'board.write' },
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
  { method: 'PATCH', path: '/api/orgs/:orgId/boards/:boardId/live/events/:eventId', action: 'board.write' },
  { method: 'POST', path: '/api/orgs/:orgId/boards/:boardId/share', action: 'board.write' },
  { method: 'DELETE', path: '/api/orgs/:orgId/boards/:boardId/share', action: 'board.write' },
  { method: 'POST', path: '/api/orgs/:orgId/tts', action: 'board.read' },
  { method: 'GET', path: '/api/orgs/:orgId/knowledge', action: 'library.write' },
  { method: 'POST', path: '/api/orgs/:orgId/knowledge', action: 'library.write' },
  { method: 'DELETE', path: '/api/orgs/:orgId/knowledge/:documentId', action: 'library.write' },
  { method: 'POST', path: '/api/orgs/:orgId/library', action: 'library.write' },
  { method: 'DELETE', path: '/api/orgs/:orgId/library/:itemId', action: 'library.write' },
  { method: 'POST', path: '/api/orgs/:orgId/uploads', action: 'storage.write' },
  { method: 'DELETE', path: '/api/orgs/:orgId/files', action: 'storage.write' },
];

function concrete(path: string): string {
  return path.replace(':orgId', 'org-1').replace(':projectId', 'project-1').replace(':boardId', 'board-1').replace(':memberId', 'member-1').replace(':itemId', 'item-1').replace(':documentId', 'document-1').replace(':eventId', 'event-1');
}

function declaredApiRoutes(): Array<{ method: string; path: string }> {
  const source = readFileSync('api/index.ts', 'utf8');
  const routes: Array<{ method: string; path: string }> = [];
  for (const match of source.matchAll(/app\.(get|post|patch|put|delete)\(\s*'([^']+)'/g)) {
    const method = match[1]!.toUpperCase();
    const path = match[2]!;
    if (!path.startsWith('/api') || path === '/api/health' || path === '/api/config') continue;
    routes.push({ method, path });
  }
  return routes;
}

describe('API permission gate', () => {
  it('rejects every protected route without a bearer token', async () => {
    for (const route of PROTECTED) {
      const response = await app.request(concrete(route.path), { method: route.method }, env);
      expect(response.status, `${route.method} ${route.path}`).toBe(401);
      expect(response.headers.get('content-type')).toContain('application/json');
    }
  });

  it('has a no-auth test for every declared API route', () => {
    const declared = declaredApiRoutes().sort((a, b) => `${a.method} ${a.path}`.localeCompare(`${b.method} ${b.path}`));
    const covered = PROTECTED.map((route) => ({ method: route.method, path: route.path })).sort((a, b) => `${a.method} ${a.path}`.localeCompare(`${b.method} ${b.path}`));
    expect(declared).toEqual(covered);
  });

  it('names an RBAC action on every privileged route', () => {
    const source = readFileSync('api/index.ts', 'utf8');
    for (const route of PRIVILEGED) {
      const pattern = new RegExp(`app\\.${route.method.toLowerCase()}\\(\\s*'${route.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'\\s*,\\s*permit\\('${route.action}'\\)`);
      expect(pattern.test(source), `${route.method} ${route.path} -> ${route.action}`).toBe(true);
    }
  });

  it('keeps public health and runtime config out of the protected matrix', () => {
    expect(PROTECTED.some((route) => route.path === '/api/health')).toBe(false);
    expect(PROTECTED.some((route) => route.path === '/api/config')).toBe(false);
  });

  it('serves runtime config without a session', async () => {
    const response = await app.request('/api/config', {}, env);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ verificationRequired: false, authConfigured: true });
  });
});
