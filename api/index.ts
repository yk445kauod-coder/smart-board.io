import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import type { MiddlewareHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import type { Pool } from '@neondatabase/serverless';
import { BoardDoc, emptyDoc } from '../shared/board/model';
import { ORG_KINDS, ROLES, can, type Action } from '../shared/auth/roles';
import { createPool } from '../db/client';
import type { OrgContext } from '../db/scoped';
import {
  addMember,
  createBoard,
  createBoardShare,
  createLiveEvent,
  listLiveEvents,
  resolveLiveEvent,
  hasBoardShare,
  revokeBoardShares,
  createLibraryItem,
  createOrg,
  createProject,
  deleteAccountData,
  deleteAuthUser,
  deleteBoard,
  deleteLibraryItem,
  deleteProject,
  ensureWorkspace,
  getBoard,
  getConsent,
  getMembership,
  getProject,
  healthCheck,
  listAudit,
  listBoards,
  listLibrary,
  listMembers,
  listAiProviderConfigs,
  listOrgs,
  listProjects,
  resetAiProviderConfig,
  setAiProviderConfig,
  reserveAiQuota,
  finishAiQuota,
  releaseAiQuota,
  getAiQuotaSnapshot,
  isAiEnabled,
  getBillingSnapshot,
  listBillingAdmin,
  listPlans,
  setBillingAdmin,
  consumeOrgCredit,
  refundOrgCredit,
  listAdminUsers,
  setAdminMemberRole,
  listActivationCodes,
  createActivationCode,
  redeemActivationCode,
  listFeatureFlags,
  setFeatureFlag,
  recordManualPayment,
  listManualPayments,
  adminReport,
  adminOrgPreview,
  listPlatformAudit,
  setAiEnabled,
  recordAudit,
  getOrgPlan,
  getStorageSnapshot,
  commitStorage,
  releaseCommittedStorage,
  releasePlatformStorage,
  releaseStorage,
  reserveStorage,
  DEFAULT_STORAGE_ORG_LIMIT,
  DEFAULT_STORAGE_PLATFORM_LIMIT,
  removeMember,
  resolveUserId,
  saveConsent,
  updateBoard,
  updateMemberRole,
  updateProject,
  RepoError,
} from '../db/repo';
import type { AppEnv } from './env';
import { requireAuth } from './auth';
import { ALLOWED_UPLOADS, MAX_UPLOAD_BYTES, S3Storage, STORAGE_CACHE_CONTROL, assertSafeKey } from './storage';
import { createRealtime, rawSql } from '@neon/realtime/server';
import { buildLessonMessages } from '../shared/ai/prompt';
import { opsToCommands, parseLessonScript, type LessonStep } from '../shared/ai/protocol';
import { applyVisualTemplate, matchVisualTemplate, templateStepAt } from '../shared/ai/visuals';
import { LessonStepScanner } from '../shared/ai/scanner';
import { RouterError } from '../shared/ai/router';
import { createRouter, providerCatalog, providerStatus } from './ai/providers';
import { searchWikipedia } from './ai/search';
import { embedTexts } from './ai/embeddings';
import { parseAiLimits } from '../shared/ai/quota';
import { chunkText } from '../shared/knowledge/chunk';
import { RAG_EMBEDDING_MODEL, RAG_MAX_CHUNKS_PER_DOC, RAG_TOP_K, KNOWLEDGE_KINDS } from '../shared/knowledge/model';
import { createKnowledgeDocument, deleteKnowledgeDocument, listKnowledgeDocuments, searchKnowledge } from '../db/knowledge';
import { AdminBillingUpdateSchema } from '../shared/billing/model';
import {
  ActivationCodeCreateSchema,
  ActivationRedeemSchema,
  AdminRoleUpdateSchema,
  DEFAULT_FEATURES,
  FeatureFlagUpdateSchema,
  ManualPaymentCreateSchema,
} from '../shared/admin/model';
import { hashActivationCode, randomActivationCode } from '../shared/admin/code';
import type { ProviderOverrides } from '../shared/ai/provider-settings';
import { isPlatformAdmin } from '../shared/auth/platform';
import { streamSSE } from 'hono/streaming';
import { codeForStatus, isDatabaseUnavailable, isKnownErrorCode } from '../shared/errors';

const app = new Hono<AppEnv>();

const MAX_JSON_BYTES = 2 * 1024 * 1024;

app.use('*', async (c, next) => {
  const requestId = randomUUID();
  c.set('requestId', requestId);
  c.header('x-request-id', requestId);
  c.header('x-content-type-options', 'nosniff');
  c.header('x-frame-options', 'DENY');
  c.header('referrer-policy', 'no-referrer');
  c.header('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  c.header('strict-transport-security', 'max-age=31536000; includeSubDomains');
  await next();
});

app.use('*', async (c, next) => {
  const db = createPool(c.env.DATABASE_URL);
  c.set('pool', db);
  try {
    await next();
  } finally {
    try {
      c.executionCtx.waitUntil(db.end());
    } catch {
      void db.end();
    }
  }
});

app.use('*', cors({
  origin: (origin, c) => {
    const env = c.env as AppEnv['Bindings'];
    const allowed: string[] = (env.APP_ORIGIN ?? 'http://localhost:3000,http://127.0.0.1:3000,tauri://localhost,http://tauri.localhost')
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean);
    return allowed.includes(origin) ? origin : undefined;
  },
  credentials: true,
  allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['x-request-id'],
  maxAge: 86400,
}));

const pool = (c: Context<AppEnv>) => c.get('pool');

app.use('/api/*', async (c, next) => {
  limit(c, 'api', 240, 60_000);
  await next();
});

const rateBuckets = new Map<string, { count: number; reset: number }>();

/** Best-effort per-isolate limiter. Cloudflare WAF/rate rules are the real edge. */
function limit(c: { req: { header: (n: string) => string | undefined } }, bucket: string, max: number, windowMs: number, identity?: string): void {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const key = `${bucket}:${identity ?? ip}`;
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.reset < now) {
    rateBuckets.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  entry.count += 1;
  if (entry.count > max) throw new HTTPException(429, { message: 'too many requests' });
}

async function jsonBody<T>(c: { req: { header: (n: string) => string | undefined; json: () => Promise<unknown> } }, schema: z.ZodType<T>): Promise<T> {
  const declared = Number(c.req.header('content-length') ?? 0);
  if (declared > MAX_JSON_BYTES) throw new HTTPException(413, { message: 'payload too large' });
  const raw = await c.req.json().catch(() => null);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new HTTPException(400, {
      message: parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
    });
  }
  return parsed.data;
}

const withOrgContext: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId') ?? '';
  const role = await getMembership(pool(c), user.id, orgId);
  if (!role) throw new HTTPException(403, { message: 'not a member of this organisation' });
  c.set('org', { orgId, userId: user.id, role });
  await next();
};

function permit(action: Action): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const org = c.get('org');
    if (!can(org.role, action)) throw new HTTPException(403, { message: `requires ${action}` });
    await next();
  };
}

const OrgCreate = z.object({ name: z.string().trim().min(1).max(120), kind: z.enum(ORG_KINDS) });
const MemberAdd = z.object({ email: z.string().trim().toLowerCase().email().max(254), role: z.enum(ROLES) });
const MemberRole = z.object({ role: z.enum(ROLES) });
const ProjectCreate = z.object({ title: z.string().trim().min(1).max(200), description: z.string().max(2000).default('') });
const ProjectUpdate = z.object({ title: z.string().trim().min(1).max(200).optional(), description: z.string().max(2000).optional() });
const BoardCreate = z.object({ projectId: z.string().uuid(), title: z.string().trim().min(1).max(200), doc: BoardDoc });
const BoardUpdate = z.object({ title: z.string().trim().min(1).max(200).optional(), doc: BoardDoc.optional() }).refine(
  (v) => v.title !== undefined || v.doc !== undefined,
  { message: 'title or doc is required' },
);
const LibraryCreate = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(['board', 'template']).default('board'),
  payload: BoardDoc,
  boardId: z.string().uuid().nullish(),
});
const AiLessonRequest = z.object({
  prompt: z.string().trim().min(3).max(2000),
  language: z.enum(['ar', 'en']).default('ar'),
  durationMinutes: z.number().int().min(1).max(90).default(10),
  grade: z.string().trim().max(60).optional(),
  boardSummary: z.string().max(4000).optional(),
  doc: BoardDoc.optional(),
  pdfText: z.string().max(20000).optional(),
  pdfPages: z.number().int().min(1).max(500).optional(),
  mode: z.enum(['lesson', 'continue', 'exam', 'questions', 'homework', 'document']).default('lesson'),
  audience: z.enum(['student', 'class']).default('class'),
  useKnowledge: z.boolean().default(true),
  sources: z.array(z.object({
    title: z.string().trim().min(1).max(200),
    url: z.string().url().max(500).refine((value) => /^https?:\/\//i.test(value), 'http(s) source URL required'),
  })).max(5).default([]),
});
const AiControl = z.object({ enabled: z.boolean() });
const KnowledgeCreate = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(KNOWLEDGE_KINDS),
  sourceName: z.string().trim().max(200).default(''),
  pages: z.number().int().min(1).max(2000).nullish(),
  text: z.string().trim().min(20).max(200_000),
});

app.get('/health', async (c) => {
  try {
    const ok = await healthCheck(pool(c));
    return c.json({ ok, db: ok, time: new Date().toISOString() }, ok ? 200 : 503);
  } catch {
    return c.json({ ok: false, db: false, time: new Date().toISOString() }, 503);
  }
});

app.get('/api/health', async (c) => {
  try {
    const ok = await healthCheck(pool(c));
    return c.json({ ok, db: ok, time: new Date().toISOString() }, ok ? 200 : 503);
  } catch {
    return c.json({ ok: false, db: false, time: new Date().toISOString() }, 503);
  }
});

const ConsentInput = z.object({
  ageBand: z.enum(['adult', 'minor']),
  guardianConsent: z.boolean().default(false),
  guardianEmail: z.string().trim().toLowerCase().email().max(254).optional(),
}).superRefine((value, ctx) => {
  if (value.ageBand === 'minor' && !value.guardianConsent) {
    ctx.addIssue({ code: 'custom', path: ['guardianConsent'], message: 'guardian_consent_required' });
  }
  if (value.ageBand === 'minor' && !value.guardianEmail) {
    ctx.addIssue({ code: 'custom', path: ['guardianEmail'], message: 'guardian_email_required' });
  }
});

app.get('/api/consent', requireAuth, async (c) => c.json({ consent: await getConsent(pool(c), c.get('user').id) }));

app.post('/api/consent', requireAuth, async (c) => {
  limit(c, 'consent', 10, 60_000, c.get('user').id);
  const body = await jsonBody(c, ConsentInput);
  const consent = await saveConsent(pool(c), c.get('user').id, body);
  return c.json({ consent }, 201);
});

app.get('/api/me', requireAuth, async (c) => {
  const user = c.get('user');
  const existing = await listOrgs(pool(c), user.id);
  const consent = await getConsent(pool(c), user.id).catch(() => null);
  if (!consent) {
    return c.json({
      user: { id: user.id, email: user.email, name: user.name },
      platformAdmin: isPlatformAdmin(user, c.env),
      features: await featureMap(pool(c), user.id).catch(() => ({ ...DEFAULT_FEATURES })),
      orgs: existing,
      consentRequired: true,
    });
  }
  const orgs = existing.length > 0 ? existing : await ensureWorkspace(pool(c), user);
  return c.json({
    user: { id: user.id, email: user.email, name: user.name },
    platformAdmin: isPlatformAdmin(user, c.env),
    features: await featureMap(pool(c), user.id).catch(() => ({ ...DEFAULT_FEATURES })),
    orgs,
    consentRequired: false,
  });
});

const DeleteAccount = z.object({ confirm: z.literal('DELETE') });

function isSafeProviderUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (url.username || url.password) return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (host === 'localhost' || host.endsWith('.local') || host === '::1') return false;
    if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) return false;
    const match = host.match(/^172\.(\d+)\./);
    if (match && Number(match[1]) >= 16 && Number(match[1]) <= 31) return false;
    return true;
  } catch {
    return false;
  }
}

const ProviderPatchBody = z.object({
  enabled: z.boolean().optional(),
  model: z.string().trim().max(160).nullable().optional(),
  baseUrl: z.string().trim().max(300).nullable().optional().refine((value) => !value || isSafeProviderUrl(value), 'invalid_base_url'),
  priority: z.number().int().min(0).max(999).optional(),
});

function requirePlatformAdmin(c: Context<AppEnv>) {
  if (!isPlatformAdmin(c.get('user'), c.env)) {
    throw new HTTPException(403, { message: 'platform_admin_required' });
  }
}

/** Provider overrides are optional: an older database must not take AI down. */
async function loadProviderOverrides(c: Context<AppEnv>): Promise<ProviderOverrides> {
  try {
    return await listAiProviderConfigs(pool(c), c.get('user').id);
  } catch (error) {
    console.error('ai_provider_config_unavailable', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    return {};
  }
}

app.get('/api/admin/billing', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-billing', 60, 60_000);
  const [orgs, plans] = await Promise.all([
    listBillingAdmin(pool(c), c.get('user').id),
    listPlans(pool(c), c.get('user').id),
  ]);
  return c.json({ orgs, plans });
});

app.patch('/api/admin/billing/:orgId', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-billing-write', 30, 60_000);
  const orgId = z.string().uuid().parse(c.req.param('orgId'));
  const input = AdminBillingUpdateSchema.parse(await c.req.json());
  await setBillingAdmin(pool(c), c.get('user').id, orgId, input);
  return c.json({ ok: true });
});

async function featureMap(pool: Pool, userId: string): Promise<Record<string, boolean>> {
  const flags = await listFeatureFlags(pool, userId);
  return { ...DEFAULT_FEATURES, ...Object.fromEntries(flags.map((flag) => [flag.key, flag.enabled])) };
}

app.get('/api/features', requireAuth, async (c) => {
  return c.json({ features: await featureMap(pool(c), c.get('user').id) });
});

app.get('/api/admin/users', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-users', 60, 60_000);
  return c.json({ users: await listAdminUsers(pool(c), c.get('user').id) });
});

app.patch('/api/admin/users/:userId/role', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-users-write', 30, 60_000);
  const targetUserId = z.string().trim().min(1).max(120).parse(c.req.param('userId'));
  const input = await jsonBody(c, AdminRoleUpdateSchema);
  await setAdminMemberRole(pool(c), c.get('user').id, input.orgId, targetUserId, input.role);
  return c.json({ ok: true });
});

app.get('/api/admin/activation-codes', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-codes', 60, 60_000);
  return c.json({ codes: await listActivationCodes(pool(c), c.get('user').id) });
});

app.post('/api/admin/activation-codes', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-codes-write', 30, 60_000);
  const input = await jsonBody(c, ActivationCodeCreateSchema);
  const code = randomActivationCode();
  const created = await createActivationCode(pool(c), c.get('user').id, {
    codeHash: await hashActivationCode(code),
    hint: code.slice(-4),
    planId: input.planId,
    days: input.days,
    maxUses: input.maxUses,
    expiresAt: input.expiresAt ?? null,
  });
  return c.json({ code, ...created }, 201);
});

app.get('/api/admin/flags', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-flags', 60, 60_000);
  return c.json({ flags: await listFeatureFlags(pool(c), c.get('user').id) });
});

app.patch('/api/admin/flags/:key', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-flags-write', 30, 60_000);
  const key = z.string().trim().min(2).max(60).parse(c.req.param('key'));
  const input = await jsonBody(c, FeatureFlagUpdateSchema);
  await setFeatureFlag(pool(c), c.get('user').id, key, input.enabled);
  return c.json({ ok: true });
});

app.get('/api/admin/reports', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-reports', 30, 60_000);
  const [report, payments, audit] = await Promise.all([
    adminReport(pool(c), c.get('user').id),
    listManualPayments(pool(c), c.get('user').id),
    listPlatformAudit(pool(c), c.get('user').id, 50),
  ]);
  return c.json({ report, payments, audit });
});

app.post('/api/admin/payments', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-payments-write', 30, 60_000);
  const input = await jsonBody(c, ManualPaymentCreateSchema);
  const payment = await recordManualPayment(pool(c), c.get('user').id, input);
  return c.json({ ok: true, payment }, 201);
});

app.post('/api/admin/orgs/:orgId/preview', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-preview', 30, 60_000);
  const orgId = z.string().uuid().parse(c.req.param('orgId'));
  return c.json({ preview: await adminOrgPreview(pool(c), c.get('user').id, orgId) });
});

app.get('/api/admin/providers', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-providers', 60, 60_000);
  const user = c.get('user');
  const overrides = await listAiProviderConfigs(pool(c), user.id);
  return c.json({ providers: providerCatalog(c.env, overrides) });
});

app.patch('/api/admin/providers/:id', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-providers-write', 30, 60_000);
  const user = c.get('user');
  const id = c.req.param('id');
  const overrides = await listAiProviderConfigs(pool(c), user.id);
  const current = providerCatalog(c.env, overrides).find((item) => item.id === id);
  if (!current) throw new HTTPException(404, { message: 'unknown_provider' });
  const body = await jsonBody(c, ProviderPatchBody);
  const model = body.model !== undefined ? body.model : current.model;
  const baseUrl = body.baseUrl !== undefined ? body.baseUrl : current.baseUrl;
  await setAiProviderConfig(pool(c), user.id, {
    providerId: id,
    enabled: body.enabled ?? current.enabled,
    model: model || null,
    baseUrl: baseUrl || null,
    priority: body.priority ?? current.priority,
  });
  const next = providerCatalog(c.env, await listAiProviderConfigs(pool(c), user.id)).find((item) => item.id === id);
  return c.json({ provider: next });
});

app.delete('/api/admin/providers/:id', requireAuth, async (c) => {
  requirePlatformAdmin(c);
  limit(c, 'admin-providers-write', 30, 60_000);
  const user = c.get('user');
  const id = c.req.param('id');
  const current = providerCatalog(c.env, await listAiProviderConfigs(pool(c), user.id)).find((item) => item.id === id);
  if (!current) throw new HTTPException(404, { message: 'unknown_provider' });
  await resetAiProviderConfig(pool(c), user.id, id);
  const next = providerCatalog(c.env, await listAiProviderConfigs(pool(c), user.id)).find((item) => item.id === id);
  return c.json({ provider: next });
});

app.delete('/api/me', requireAuth, async (c) => {
  limit(c, 'account-delete', 3, 60_000);
  await jsonBody(c, DeleteAccount);
  const user = c.get('user');
  const result = await deleteAccountData(pool(c), user.id);
  const storage = storageFor(c);
  let filesDeleted = 0;
  let deletedBytes = 0;
  let storageWarning: string | null = null;
  for (const orgId of result.deletedOrgIds) {
    try {
      const files = await storage.list(`${orgId}/`);
      for (const file of files.slice(0, 40)) {
        await storage.delete(file.key);
        filesDeleted += 1;
        deletedBytes += file.size;
      }
      if (files.length > 40) storageWarning = 'some storage objects exceeded the deletion limit';
    } catch (error) {
      storageWarning = error instanceof Error ? error.message : 'storage cleanup failed';
    }
  }
  await releasePlatformStorage(pool(c), user.id, deletedBytes).catch((error) => {
    storageWarning = error instanceof Error ? error.message : 'platform storage release failed';
  });
  if (!(await deleteAuthUser(pool(c), user.id))) {
    throw new HTTPException(500, { message: 'account data removed but auth user was not found' });
  }
  const { deletedOrgIds: _deletedOrgIds, ...summary } = result;
  return c.json({ ok: true, ...summary, filesDeleted, storageWarning });
});

app.post('/api/orgs', requireAuth, async (c) => {
  limit(c, 'org-create', 10, 60_000);
  const user = c.get('user');
  if (!(await getConsent(pool(c), user.id).catch(() => null))) {
    throw new HTTPException(403, { message: 'consent_required' });
  }
  const body = await jsonBody(c, OrgCreate);
  const org = await createOrg(pool(c), c.get('user'), body);
  return c.json({ org }, 201);
});

app.use('/api/orgs/:orgId/*', requireAuth, withOrgContext);

app.post('/api/orgs/:orgId/activate', permit('org.manage'), async (c) => {
  limit(c, 'activate-code', 10, 60_000);
  const input = await jsonBody(c, ActivationRedeemSchema);
  const result = await redeemActivationCode(pool(c), c.get('org'), await hashActivationCode(input.code));
  if (!result.ok) return c.json({ ok: false, reason: result.reason ?? 'invalid_code' }, 400);
  return c.json(result);
});


app.get('/api/orgs/:orgId', async (c) => {
  const org = c.get('org');
  const all = await listOrgs(pool(c), org.userId);
  const found = all.find((o) => o.id === org.orgId);
  if (!found) throw new HTTPException(404, { message: 'organisation not found' });
  return c.json({ org: found });
});

async function requireAiEnabled(c: Context<AppEnv>): Promise<void> {
  if (c.env.ENVIRONMENT === 'production' && c.env.FEATURE_AI_AGENT !== '1') {
    throw new HTTPException(404, { message: 'ai_disabled' });
  }
  try {
    if (!(await isAiEnabled(pool(c), c.get('org')))) {
      throw new HTTPException(503, { message: 'ai_disabled' });
    }
  } catch (error) {
    if (error instanceof HTTPException) throw error;
    throw new HTTPException(503, { message: 'ai_quota_unavailable' });
  }
}

async function effectiveAiLimits(c: Context<AppEnv>, org: OrgContext) {
  const envLimits = parseAiLimits(c.env);
  let plan: Awaited<ReturnType<typeof getOrgPlan>> = null;
  try {
    plan = await getOrgPlan(pool(c), org);
  } catch {
    // Keep the env guard if the plan lookup fails; never fail open.
  }
  if (!plan) return envLimits;
  const orgLimit = Math.max(0, Math.min(envLimits.org, plan.aiDaily));
  return {
    ...envLimits,
    org: orgLimit,
    user: Math.min(envLimits.user, orgLimit),
  };
}

async function reserveAi(c: Context<AppEnv>, task: string): Promise<{ id: string; charged: boolean }> {
  const org = c.get('org');
  const limits = await effectiveAiLimits(c, org);
  if (limits.org <= 0) throw new HTTPException(429, { message: 'ai_daily_limit_reached' });
  let charge: Awaited<ReturnType<typeof consumeOrgCredit>> = { ok: true, charged: false, balance: null };
  try {
    charge = await consumeOrgCredit(pool(c), org, 1, `ai_${task}`, c.get('requestId'));
  } catch (error) {
    console.error('billing_charge_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
  }
  if (!charge.ok) {
    if (charge.reason === 'insufficient_credits') throw new HTTPException(429, { message: 'ai_credits_exhausted' });
    throw new HTTPException(503, { message: 'ai_quota_unavailable' });
  }
  let reservation: Awaited<ReturnType<typeof reserveAiQuota>>;
  try {
    reservation = await reserveAiQuota(pool(c), org, {
      ...limits,
      task,
      ttlSeconds: 900,
    });
  } catch {
    if (charge.charged) await refundOrgCredit(pool(c), org, 1, 'ai_refund', c.get('requestId')).catch(() => undefined);
    throw new HTTPException(503, { message: 'ai_quota_unavailable' });
  }
  if (!reservation.ok) {
    if (charge.charged) await refundOrgCredit(pool(c), org, 1, 'ai_refund', c.get('requestId')).catch(() => undefined);
    if (reservation.reason === 'disabled') throw new HTTPException(503, { message: 'ai_disabled' });
    if (reservation.reason === 'unavailable') throw new HTTPException(503, { message: 'ai_quota_unavailable' });
    throw new HTTPException(429, { message: 'ai_daily_limit_reached' });
  }
  if (!reservation.id) {
    if (charge.charged) await refundOrgCredit(pool(c), org, 1, 'ai_refund', c.get('requestId')).catch(() => undefined);
    throw new HTTPException(503, { message: 'ai_quota_unavailable' });
  }
  return { id: reservation.id, charged: charge.charged };
}

app.get('/api/orgs/:orgId/billing', permit('billing.read'), async (c) => {
  return c.json(await getBillingSnapshot(pool(c), c.get('org')));
});

app.get('/api/orgs/:orgId/ai/providers', async (c) => {
  await requireAiEnabled(c);
  return c.json({ providers: providerStatus(c.env, await loadProviderOverrides(c)) });
});

app.get('/api/orgs/:orgId/ai/search', async (c) => {
  await requireAiEnabled(c);
  limit(c, 'ai-search', 20, 60_000, c.get('org').userId);
  const q = (c.req.query('q') ?? '').trim();
  if (q.length < 2) throw new HTTPException(400, { message: 'query too short' });
  const lang = c.req.query('lang') === 'en' ? 'en' : 'ar';
  try {
    return c.json({ sources: await searchWikipedia(q, lang) });
  } catch (error) {
    console.error('wikipedia_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    throw new HTTPException(502, { message: 'search_unavailable' });
  }
});

const TtsRequest = z.object({
  text: z.string().trim().min(1).max(800),
  lang: z.enum(['ar', 'en']).default('ar'),
});

const TTS_UPSTREAM = 'https://www.texttospeechh.com/api/generate';
const TTS_STATUS = 'https://www.texttospeechh.com/api/status';

function ttsVoiceFor(lang: 'ar' | 'en'): string {
  return lang === 'en' ? 'en-US-JennyNeural' : 'ar-EG-SalmaNeural';
}

function decodeAudioDataUri(value: unknown): { bytes: Uint8Array; mime: string } | null {
  if (typeof value !== 'string') return null;
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(value);
  if (!match) return null;
  try {
    const binary = match[2] ? atob(match[3] ?? '') : decodeURIComponent(match[3] ?? '');
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return { bytes, mime: match[1] || 'audio/mpeg' };
  } catch {
    return null;
  }
}

async function ttsUpstream(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

app.post('/api/orgs/:orgId/tts', permit('board.read'), async (c) => {
  limit(c, 'tts', 20, 60_000, c.get('org').userId);
  const body = await jsonBody(c, TtsRequest);
  const started = await ttsUpstream(TTS_UPSTREAM, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      text: body.text,
      voice: ttsVoiceFor(body.lang),
      rate: '-5%',
      pitch: '+5Hz',
      style: 'neutral',
    }),
  });
  if (!started.ok) throw new HTTPException(502, { message: 'tts_upstream_error' });
  const payload = await started.json().catch(() => ({})) as Record<string, unknown>;
  const direct = decodeAudioDataUri(payload.audioDataUri ?? payload.audio);
  if (direct) {
    return c.body(direct.bytes, 200, {
      'content-type': direct.mime,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
  }
  const jobId = typeof payload.jobId === 'string' ? payload.jobId : '';
  if (!jobId) throw new HTTPException(502, { message: 'tts_upstream_empty' });

  for (let attempt = 0; attempt < 24; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 700));
    const status = await ttsUpstream(`${TTS_STATUS}?jobId=${encodeURIComponent(jobId)}&download=true`, {});
    if (!status.ok) continue;
    const type = status.headers.get('content-type') ?? '';
    if (type.startsWith('audio/')) {
      return c.body(await status.arrayBuffer(), 200, {
        'content-type': type,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
    }
    if (type.includes('application/json')) {
      const result = await status.json().catch(() => ({})) as Record<string, unknown>;
      const ready = decodeAudioDataUri(result.audioDataUri ?? result.audio);
      if (ready) {
        return c.body(ready.bytes, 200, {
          'content-type': ready.mime,
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        });
      }
      if (result.state === 'FAILED') throw new HTTPException(502, { message: 'tts_job_failed' });
    }
  }
  throw new HTTPException(504, { message: 'tts_timeout' });
});

async function retrieveKnowledge(c: Context<AppEnv>, query: string): Promise<Awaited<ReturnType<typeof searchKnowledge>>> {
  if (!c.env.AI && !(c.env.CLOUDFLARE_ACCOUNT_ID && c.env.CLOUDFLARE_API_TOKEN)) return [];
  try {
    if ((await listKnowledgeDocuments(pool(c), c.get('org'))).length === 0) return [];
    const [vector] = await embedTexts(c.env, [query]);
    if (!vector) return [];
    return await searchKnowledge(pool(c), c.get('org'), vector, RAG_TOP_K);
  } catch (error) {
    console.error('rag_retrieval_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    return [];
  }
}

async function resolveLessonSources(
  body: { prompt: string; language: 'ar' | 'en'; sources: Array<{ title: string; url: string }> },
): Promise<Array<{ title: string; url: string }>> {
  if (body.sources.length > 0) return body.sources;
  try {
    return await searchWikipedia(body.prompt, body.language);
  } catch {
    return [];
  }
}

app.post('/api/orgs/:orgId/ai/lesson', permit('board.write'), async (c) => {
  await requireAiEnabled(c);
  limit(c, 'ai-lesson', 20, 60_000, c.get('org').userId);
  const org = c.get('org');
  const body = await jsonBody(c, AiLessonRequest);
  const sources = await resolveLessonSources(body);
  const rag = body.useKnowledge ? await retrieveKnowledge(c, body.prompt) : [];
  const messages = buildLessonMessages({
    prompt: body.prompt,
    language: body.language,
    durationMinutes: body.durationMinutes,
    grade: body.grade,
    boardSummary: body.boardSummary,
    sources,
    rag,
    pdfText: body.pdfText,
    pdfPages: body.pdfPages,
    mode: body.mode,
    audience: body.audience,
  });
  const template = body.mode === 'lesson' ? matchVisualTemplate(body.prompt) : null;
  const reservation = await reserveAi(c, 'draw');
  try {
    const requireVisual = body.mode === 'lesson' || body.mode === 'continue';
    const result = await createRouter(c.env, await loadProviderOverrides(c)).complete({
      task: 'draw',
      messages,
      validate: (text) => {
        parseLessonScript(text, { requireVisual });
      },
    });
    const parsed = parseLessonScript(result.text, { requireVisual });
    const script = template ? applyVisualTemplate(parsed, body.prompt) : parsed;
    await finishAiQuota(pool(c), org, reservation.id, {
      provider: result.provider,
      model: result.model,
      status: 'success',
      latencyMs: result.latencyMs,
    }).catch((error) => console.error('ai_quota_finish_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown'));
    return c.json({
      script,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      knowledge: rag.map(({ title, score }) => ({ title, score: Math.round(score * 1000) / 1000 })),
    });
  } catch (error) {
    await releaseAiQuota(pool(c), org, reservation.id).catch(() => undefined);
    if (reservation.charged) await refundOrgCredit(pool(c), org, 1, 'ai_refund', c.get('requestId')).catch(() => undefined);
    if (error instanceof RouterError) {
      console.error('ai_router_failed', c.get('requestId'), error.attempts.join(' | '));
      throw new HTTPException(503, { message: 'ai_unavailable' });
    }
    throw error;
  }
});

app.post('/api/orgs/:orgId/ai/lesson/stream', permit('board.write'), async (c) => {
  await requireAiEnabled(c);
  limit(c, 'ai-lesson', 20, 60_000, c.get('org').userId);
  const org = c.get('org');
  const body = await jsonBody(c, AiLessonRequest);
  const baseDoc = body.doc ?? emptyDoc();
  const sources = await resolveLessonSources(body);
  const rag = body.useKnowledge ? await retrieveKnowledge(c, body.prompt) : [];
  const messages = buildLessonMessages({
    prompt: body.prompt,
    language: body.language,
    durationMinutes: body.durationMinutes,
    grade: body.grade,
    boardSummary: body.boardSummary,
    sources,
    rag,
    pdfText: body.pdfText,
    pdfPages: body.pdfPages,
    mode: body.mode,
    audience: body.audience,
  });
  const template = body.mode === 'lesson' ? matchVisualTemplate(body.prompt) : null;
  const router = createRouter(c.env, await loadProviderOverrides(c));
  const reservation = await reserveAi(c, 'draw');
  const started = Date.now();

  return streamSSE(c, async (stream) => {
    const scanner = new LessonStepScanner();
    const steps: LessonStep[] = [];
    let sentCommands = 0;
    let aborted = false;
    let writeChain: Promise<void> = Promise.resolve();
    let finalUsage: { provider: string; model: string; status: 'success' | 'error'; latencyMs: number } = {
      provider: 'router',
      model: 'none',
      status: 'error',
      latencyMs: 0,
    };
    stream.onAbort(() => {
      aborted = true;
    });

    const writeStep = (step: LessonStep) => {
      if (aborted) return;
      writeChain = writeChain.then(async () => {
        if (aborted) return;
        const visual = template ? templateStepAt(body.prompt, steps.length, step) : step;
        steps.push(visual);
        const all = opsToCommands({ steps: [...steps] }, baseDoc);
        const commands = all.slice(sentCommands);
        sentCommands = all.length;
        await stream.writeSSE({
          event: 'step',
          data: JSON.stringify({ index: steps.length - 1, step: visual, commands }),
        });
      }).catch((error) => {
        console.error('ai_stream_write_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
      });
    };

    try {
      const result = await router.stream({
        task: 'draw',
        messages,
        signal: c.req.raw.signal,
        validate: (text) => parseLessonScript(text, { requireVisual: body.mode === 'lesson' || body.mode === 'continue' }),
        onDelta: (text) => {
          for (const step of scanner.push(text)) writeStep(step);
        },
      });
      await writeChain;
      const parsed = parseLessonScript(result.text, { requireVisual: body.mode === 'lesson' || body.mode === 'continue' });
      const script = template ? applyVisualTemplate(parsed, body.prompt) : parsed;
      for (let index = steps.length; index < script.steps.length; index += 1) {
        const step = script.steps[index];
        if (step) writeStep(step);
        await writeChain;
      }
      await writeChain;
      if (!aborted) {
        await stream.writeSSE({
          event: 'done',
          data: JSON.stringify({
            script,
            provider: result.provider,
            model: result.model,
            latencyMs: result.latencyMs,
            knowledge: rag.map(({ title, score }) => ({ title, score: Math.round(score * 1000) / 1000 })),
          }),
        });
      }
      finalUsage = {
        provider: result.provider,
        model: result.model,
        status: aborted ? 'error' : 'success',
        latencyMs: result.latencyMs,
      };
    } catch (error) {
      await writeChain;
      finalUsage = { provider: 'router', model: 'none', status: 'error', latencyMs: Date.now() - started };
      if (!aborted) {
        await stream.writeSSE({
          event: 'error',
          data: JSON.stringify({ code: 'ai_unavailable', message: 'ai_unavailable' }),
        }).catch(() => undefined);
      }
      if (error instanceof RouterError) {
        console.error('ai_stream_failed', c.get('requestId'), error.attempts.join(' | '));
      } else {
        console.error('ai_stream_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
      }
    } finally {
      // The request pool is closed as soon as the stream response is returned.
      const quotaPool = createPool(c.env.DATABASE_URL);
      if (finalUsage.status === 'success') {
        await finishAiQuota(quotaPool, org, reservation.id, finalUsage).catch((error) =>
          console.error('ai_quota_finish_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown'),
        );
      } else {
        await releaseAiQuota(quotaPool, org, reservation.id).catch(() => undefined);
        if (reservation.charged) {
          await refundOrgCredit(quotaPool, org, 1, 'ai_refund', c.get('requestId')).catch(() => undefined);
        }
      }
      await quotaPool.end().catch(() => undefined);
    }
  });
});

app.get('/api/orgs/:orgId/ai/usage', async (c) => {
  const org = c.get('org');
  const [snapshot, limits] = await Promise.all([
    getAiQuotaSnapshot(pool(c), org),
    effectiveAiLimits(c, org),
  ]);
  return c.json({
    enabled: snapshot.enabled,
    used: snapshot.used,
    limits,
    canManage: can(org.role, 'org.manage') && isPlatformAdmin(c.get('user'), c.env),
  });
});

app.patch('/api/orgs/:orgId/ai/control', permit('org.manage'), async (c) => {
  if (!isPlatformAdmin(c.get('user'), c.env)) {
    throw new HTTPException(403, { message: 'platform_admin_required' });
  }
  const body = await jsonBody(c, AiControl);
  const enabled = await setAiEnabled(pool(c), c.get('org'), body.enabled);
  await recordAudit(pool(c), c.get('org'), 'ai.control', enabled ? 'enabled' : 'disabled');
  return c.json({ enabled });
});

app.get('/api/orgs/:orgId/members', permit('members.manage'), async (c) => c.json({ members: await listMembers(pool(c), c.get('org')) }));

app.post('/api/orgs/:orgId/members', permit('members.manage'), async (c) => {
  const body = await jsonBody(c, MemberAdd);
  const ctx = c.get('org');
  const userId = await resolveUserId(pool(c), ctx, body.email);
  if (!userId) throw new HTTPException(404, { message: 'no account with this email; ask them to sign up first' });
  const billing = await getBillingSnapshot(pool(c), ctx).catch(() => null);
  const seats = billing?.billing?.seats ?? billing?.plan?.maxSeats ?? 1;
  if (billing) {
    const current = await listMembers(pool(c), ctx);
    if (current.length >= seats) throw new HTTPException(409, { message: 'seat_limit' });
  }
  const member = await addMember(pool(c), ctx, { userId, email: body.email, role: body.role }, seats);
  return c.json({ member }, 201);
});

app.patch('/api/orgs/:orgId/members/:memberId', permit('members.manage'), async (c) => {
  const body = await jsonBody(c, MemberRole);
  const member = await updateMemberRole(pool(c), c.get('org'), c.req.param('memberId'), body.role);
  return c.json({ member });
});

app.delete('/api/orgs/:orgId/members/:memberId', permit('members.manage'), async (c) =>
  c.json(await removeMember(pool(c), c.get('org'), c.req.param('memberId'))),
);

app.get('/api/orgs/:orgId/audit', permit('audit.read'), async (c) =>
  c.json({ entries: await listAudit(pool(c), c.get('org')) }),
);

app.get('/api/orgs/:orgId/projects', async (c) => c.json({ projects: await listProjects(pool(c), c.get('org')) }));

app.post('/api/orgs/:orgId/projects', permit('project.write'), async (c) => {
  const body = await jsonBody(c, ProjectCreate);
  return c.json({ project: await createProject(pool(c), c.get('org'), body) }, 201);
});

app.get('/api/orgs/:orgId/projects/:projectId', async (c) => {
  const project = await getProject(pool(c), c.get('org'), c.req.param('projectId'));
  if (!project) throw new HTTPException(404, { message: 'project not found' });
  return c.json({ project });
});

app.patch('/api/orgs/:orgId/projects/:projectId', permit('project.write'), async (c) => {
  const body = await jsonBody(c, ProjectUpdate);
  return c.json({ project: await updateProject(pool(c), c.get('org'), c.req.param('projectId'), body) });
});

app.delete('/api/orgs/:orgId/projects/:projectId', permit('project.delete'), async (c) =>
  c.json(await deleteProject(pool(c), c.get('org'), c.req.param('projectId'))),
);

app.get('/api/orgs/:orgId/projects/:projectId/boards', async (c) =>
  c.json({ boards: await listBoards(pool(c), c.get('org'), c.req.param('projectId')) }),
);

app.post('/api/orgs/:orgId/boards', permit('project.write'), async (c) => {
  const body = await jsonBody(c, BoardCreate);
  return c.json({ board: await createBoard(pool(c), c.get('org'), body) }, 201);
});

async function assertBoardRead(c: Context<AppEnv>, board: { id: string; createdBy: string }): Promise<void> {
  const org = c.get('org');
  if (org.role !== 'student' || board.createdBy === org.userId) return;
  const share = (c.req.query('share') ?? c.req.header('x-board-share') ?? '').trim();
  if (share && await hasBoardShare(pool(c), org, board.id, share)) return;
  throw new HTTPException(403, { message: 'board_forbidden' });
}

const BoardShareCreate = z.object({ days: z.number().int().min(1).max(30).default(7) });

app.post('/api/orgs/:orgId/boards/:boardId/share', permit('board.write'), async (c) => {
  limit(c, 'board-share', 20, 60_000, c.get('org').userId);
  const org = c.get('org');
  const board = await getBoard(pool(c), org, c.req.param('boardId'));
  if (!board) throw new HTTPException(404, { message: 'board not found' });
  if (org.role === 'student' && board.createdBy !== org.userId) {
    throw new HTTPException(403, { message: 'board_not_owned' });
  }
  const body = await jsonBody(c, BoardShareCreate);
  const share = await createBoardShare(pool(c), org, board.id, body.days);
  await recordAudit(pool(c), org, 'board.share', board.id, { expiresAt: share.expiresAt });
  return c.json({ share }, 201);
});

app.delete('/api/orgs/:orgId/boards/:boardId/share', permit('board.write'), async (c) => {
  const org = c.get('org');
  const board = await getBoard(pool(c), org, c.req.param('boardId'));
  if (!board) throw new HTTPException(404, { message: 'board not found' });
  if (org.role === 'student' && board.createdBy !== org.userId) {
    throw new HTTPException(403, { message: 'board_not_owned' });
  }
  await revokeBoardShares(pool(c), org, board.id);
  await recordAudit(pool(c), org, 'board.share_revoke', board.id, {});
  return c.json({ ok: true });
});

app.get('/api/orgs/:orgId/boards/:boardId', async (c) => {
  const board = await getBoard(pool(c), c.get('org'), c.req.param('boardId'));
  if (!board) throw new HTTPException(404, { message: 'board not found' });
  await assertBoardRead(c, board);
  return c.json({ board });
});

app.patch('/api/orgs/:orgId/boards/:boardId', permit('board.write'), async (c) => {
  const org = c.get('org');
  const board = await getBoard(pool(c), org, c.req.param('boardId'));
  if (!board) throw new HTTPException(404, { message: 'board not found' });
  if (org.role === 'student' && board.createdBy !== org.userId) {
    throw new HTTPException(403, { message: 'board_not_owned' });
  }
  const body = await jsonBody(c, BoardUpdate);
  return c.json({ board: await updateBoard(pool(c), org, c.req.param('boardId'), body) });
});

app.delete('/api/orgs/:orgId/boards/:boardId', permit('board.delete'), async (c) =>
  c.json(await deleteBoard(pool(c), c.get('org'), c.req.param('boardId'))),
);

app.get('/api/orgs/:orgId/knowledge', permit('library.write'), async (c) => {
  return c.json({ documents: await listKnowledgeDocuments(pool(c), c.get('org')) });
});

app.post('/api/orgs/:orgId/knowledge', permit('library.write'), async (c) => {
  limit(c, 'knowledge-upload', 5, 60_000, c.get('org').userId);
  const body = await jsonBody(c, KnowledgeCreate);
  if (body.text.length > RAG_MAX_CHUNKS_PER_DOC * 1200) {
    throw new HTTPException(413, { message: 'document_too_large' });
  }
  const chunks = chunkText(body.text);
  if (chunks.length === 0) throw new HTTPException(400, { message: 'no_extractable_text' });
  if (chunks.length > RAG_MAX_CHUNKS_PER_DOC) throw new HTTPException(413, { message: 'document_too_large' });
  const existing = await listKnowledgeDocuments(pool(c), c.get('org'));
  if (existing.length >= 200) throw new HTTPException(429, { message: 'knowledge_document_limit' });
  let vectors: number[][];
  try {
    vectors = await embedTexts(c.env, chunks);
  } catch (error) {
    console.error('rag_embedding_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    throw new HTTPException(503, { message: 'embeddings_unavailable' });
  }
  const document = await createKnowledgeDocument(pool(c), c.get('org'), {
    title: body.title,
    kind: body.kind,
    sourceName: body.sourceName,
    pages: body.pages ?? null,
    text: body.text,
    chunks,
    vectors,
    model: RAG_EMBEDDING_MODEL,
  });
  return c.json({ document }, 201);
});

app.delete('/api/orgs/:orgId/knowledge/:documentId', permit('library.write'), async (c) => {
  const documentId = c.req.param('documentId');
  if (!z.string().uuid().safeParse(documentId).success) throw new HTTPException(400, { message: 'invalid_document_id' });
  const removed = await deleteKnowledgeDocument(pool(c), c.get('org'), documentId);
  if (!removed) throw new HTTPException(404, { message: 'document_not_found' });
  return c.json({ ok: true });
});

app.get('/api/orgs/:orgId/library', async (c) => c.json({ items: await listLibrary(pool(c), c.get('org')) }));

app.post('/api/orgs/:orgId/library', permit('library.write'), async (c) => {
  const body = await jsonBody(c, LibraryCreate);
  return c.json({ item: await createLibraryItem(pool(c), c.get('org'), body) }, 201);
});

app.delete('/api/orgs/:orgId/library/:itemId', permit('library.write'), async (c) =>
  c.json(await deleteLibraryItem(pool(c), c.get('org'), c.req.param('itemId'))),
);

const LiveEventInput = z.object({
  kind: z.enum(['hand', 'chat', 'question']),
  text: z.string().trim().max(1000).default(''),
}).refine((value) => value.kind === 'hand' || value.text.length > 0, { message: 'text_required' });

app.get('/api/orgs/:orgId/boards/:boardId/live/events', async (c) => {
  const org = c.get('org');
  const board = await getBoard(pool(c), org, c.req.param('boardId'));
  if (!board) throw new HTTPException(404, { message: 'board not found' });
  await assertBoardRead(c, board);
  const user = c.get('user');
  return c.json({ events: await listLiveEvents(pool(c), org, board.id, org.role === 'student' ? user.id : undefined) });
});

app.post('/api/orgs/:orgId/boards/:boardId/live/events', async (c) => {
  limit(c, 'live-event', 30, 60_000, c.get('org').userId);
  const org = c.get('org');
  const board = await getBoard(pool(c), org, c.req.param('boardId'));
  if (!board) throw new HTTPException(404, { message: 'board not found' });
  await assertBoardRead(c, board);
  const body = await jsonBody(c, LiveEventInput);
  const user = c.get('user');
  const event = await createLiveEvent(pool(c), org, board.id, {
    authorName: user.name || 'طالب',
    kind: body.kind,
    text: body.kind === 'hand' ? '' : body.text,
  });
  return c.json({ event }, 201);
});

app.patch('/api/orgs/:orgId/boards/:boardId/live/events/:eventId', permit('board.write'), async (c) => {
  const org = c.get('org');
  if (org.role === 'student') throw new HTTPException(403, { message: 'teacher_only' });
  const board = await getBoard(pool(c), org, c.req.param('boardId'));
  if (!board) throw new HTTPException(404, { message: 'board not found' });
  await assertBoardRead(c, board);
  const body = await jsonBody(c, z.object({ status: z.enum(['open', 'resolved']) }));
  const ok = await resolveLiveEvent(pool(c), org, board.id, c.req.param('eventId'), body.status);
  if (!ok) throw new HTTPException(404, { message: 'event_not_found' });
  return c.json({ ok: true });
});

app.post('/api/orgs/:orgId/boards/:boardId/live', permit('board.read'), async (c) => {
  const org = c.get('org');
  const boardId = c.req.param('boardId');
  const board = await getBoard(pool(c), org, boardId);
  if (!board) throw new HTTPException(404, { message: 'board not found' });
  await assertBoardRead(c, board);
  const dbName = c.env.NEON_REALTIME_DB ?? new URL(c.env.DATABASE_URL).pathname.replace(/^\//, '') ?? 'neondb';
  const realtime = createRealtime({ secret: c.env.NEON_REALTIME_SECRET, db: dbName || 'neondb' });
  const sealed = await realtime.seal({
    query: rawSql('select id, title, doc, updated_at from public.board_live where id = $1 and org_id = $2', [
      boardId,
      org.orgId,
    ]),
  });
  return c.json({ sealed });
});

async function storageLimits(c: Context<AppEnv>): Promise<{ orgBytes: number; platformBytes: number }> {
  const positive = (value: string | undefined, fallback: number) => {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
  };
  const envOrg = positive(c.env.STORAGE_ORG_LIMIT_BYTES, DEFAULT_STORAGE_ORG_LIMIT);
  let plan: Awaited<ReturnType<typeof getOrgPlan>> = null;
  try {
    plan = await getOrgPlan(pool(c), c.get('org'));
  } catch {
    // Keep the env guard if the plan lookup fails.
  }
  return {
    orgBytes: plan ? Math.min(envOrg, plan.storageBytes) : envOrg,
    platformBytes: positive(c.env.STORAGE_PLATFORM_LIMIT_BYTES, DEFAULT_STORAGE_PLATFORM_LIMIT),
  };
}

function storageFor(c: Context<AppEnv>): S3Storage {
  return new S3Storage({
    accessKeyId: c.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: c.env.AWS_SECRET_ACCESS_KEY,
    endpoint: c.env.AWS_ENDPOINT_URL_S3,
    region: c.env.AWS_REGION,
  });
}

function storageKey(c: Context<AppEnv>, required = true): string {
  const org = c.get('org');
  const key = c.req.query('key') ?? '';
  if (!key) {
    if (required) throw new HTTPException(400, { message: 'key is required' });
    return '';
  }
  try {
    assertSafeKey(key);
  } catch {
    throw new HTTPException(400, { message: 'invalid storage key' });
  }
  if (!key.startsWith(`${org.orgId}/`)) throw new HTTPException(403, { message: 'key outside organisation' });
  return key;
}

function fileHeaders(object: { contentType: string; size: number; cacheControl: string; etag: string | null; lastModified: string }, key: string): Record<string, string> {
  const name = (key.split('/').pop() ?? 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  return {
    'content-type': object.contentType,
    'content-length': String(object.size),
    'cache-control': object.cacheControl || STORAGE_CACHE_CONTROL,
    ...(object.etag ? { etag: object.etag } : {}),
    ...(object.lastModified ? { 'last-modified': object.lastModified } : {}),
    'content-disposition': `inline; filename="${name}"`,
    vary: 'Authorization',
  };
}

app.get('/api/orgs/:orgId/storage', async (c) => {
  const snapshot = await getStorageSnapshot(pool(c), c.get('org'));
  const limits = await storageLimits(c);
  c.header('cache-control', 'no-store');
  return c.json({
    usedBytes: snapshot?.usedBytes ?? 0,
    reservedBytes: snapshot?.reservedBytes ?? 0,
    orgLimitBytes: limits.orgBytes,
    platformUsedBytes: snapshot?.platformUsedBytes ?? 0,
    platformLimitBytes: limits.platformBytes,
  });
});

app.post('/api/orgs/:orgId/uploads', permit('storage.write'), async (c) => {
  limit(c, 'upload', 30, 60_000);
  const org = c.get('org');
  const contentType = (c.req.header('content-type') ?? '').split(';')[0]?.trim() ?? '';
  const ext = ALLOWED_UPLOADS[contentType];
  if (!ext) throw new HTTPException(415, { message: 'unsupported content type' });
  const body = await c.req.arrayBuffer();
  if (body.byteLength === 0) throw new HTTPException(400, { message: 'empty upload' });
  if (body.byteLength > MAX_UPLOAD_BYTES) throw new HTTPException(413, { message: 'upload too large' });
  const key = `${org.orgId}/${randomUUID()}.${ext}`;
  const storage = storageFor(c);
  await reserveStorage(pool(c), org, body.byteLength, await storageLimits(c));
  try {
    await storage.put(key, body, contentType);
  } catch (error) {
    const removed = await storage.delete(key).then(() => true).catch(() => false);
    if (removed) {
      await releaseStorage(pool(c), org, body.byteLength).catch((releaseError) => {
        console.error('storage_release_failed', c.get('requestId'), releaseError instanceof Error ? releaseError.message : 'unknown');
      });
    }
    console.error('storage_put_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    throw new HTTPException(503, { message: 'storage_unavailable' });
  }
  try {
    await commitStorage(pool(c), org, body.byteLength);
  } catch (error) {
    // Keep the reservation if the object cannot be removed: over-counting is
    // safe, under-counting would let the project cross the free-tier cap.
    const removed = await storage.delete(key).then(() => true).catch(() => false);
    if (removed) await releaseStorage(pool(c), org, body.byteLength).catch(() => undefined);
    console.error('storage_commit_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    throw new HTTPException(500, { message: 'storage_accounting_failed' });
  }
  c.header('cache-control', 'no-store');
  return c.json({ key, url: `/api/orgs/${org.orgId}/files?key=${encodeURIComponent(key)}`, cacheControl: STORAGE_CACHE_CONTROL }, 201);
});

app.get('/api/orgs/:orgId/files', async (c) => {
  const org = c.get('org');
  const key = storageKey(c, false);
  if (!key) {
    limit(c, 'files-list', 120, 60_000);
    try {
      const files = await storageFor(c).list(`${org.orgId}/`);
      c.header('cache-control', 'no-store');
      return c.json({ files });
    } catch (error) {
      console.error('storage_list_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
      throw new HTTPException(503, { message: 'storage_unavailable' });
    }
  }

  limit(c, 'files-get', 120, 60_000);
  let result;
  try {
    result = await storageFor(c).get(key, c.req.header('if-none-match'));
  } catch (error) {
    console.error('storage_get_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    throw new HTTPException(503, { message: 'storage_unavailable' });
  }
  if (result.notModified) {
    return new Response(null, {
      status: 304,
      headers: {
        'cache-control': STORAGE_CACHE_CONTROL,
        etag: c.req.header('if-none-match') ?? '',
        vary: 'Authorization',
      },
    });
  }
  if (!result.object) throw new HTTPException(404, { message: 'file not found' });
  return new Response(result.object.body, { headers: fileHeaders(result.object, key) });
});

app.delete('/api/orgs/:orgId/files', permit('storage.write'), async (c) => {
  limit(c, 'files-delete', 60, 60_000);
  const org = c.get('org');
  const key = storageKey(c);
  const storage = storageFor(c);
  let info;
  try {
    info = await storage.head(key);
  } catch (error) {
    console.error('storage_head_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    throw new HTTPException(503, { message: 'storage_unavailable' });
  }
  if (!info) throw new HTTPException(404, { message: 'file not found' });
  try {
    await storage.delete(key);
  } catch (error) {
    console.error('storage_delete_failed', c.get('requestId'), error instanceof Error ? error.message : 'unknown');
    throw new HTTPException(503, { message: 'storage_unavailable' });
  }
  await releaseCommittedStorage(pool(c), org, info.size);
  await recordAudit(pool(c), org, 'storage.delete', key);
  return c.json({ ok: true });
});

app.notFound((c) => c.json({ error: { code: 'not_found', message: 'route not found', requestId: c.get('requestId') } }, 404));

app.onError((error, c) => {
  const requestId = c.get('requestId') ?? '';
  if (error instanceof HTTPException) {
    const code = isKnownErrorCode(error.message) ? error.message : codeForStatus(error.status);
    return c.json({ error: { code, message: error.message, requestId } }, error.status as ContentfulStatusCode);
  }
  if (error instanceof RepoError) {
    return c.json({ error: { code: error.code, message: error.message, requestId } }, error.status as ContentfulStatusCode);
  }
  if (error instanceof z.ZodError) {
    return c.json({ error: { code: 'validation_error', message: 'invalid input', requestId } }, 400);
  }
  if (isDatabaseUnavailable(error)) {
    console.error('database_unavailable', requestId, error instanceof Error ? error.message : 'unknown');
    return c.json({ error: { code: 'database_unavailable', message: 'database unavailable', requestId } }, 503);
  }
  console.error('api_error', requestId, error instanceof Error ? error.message : 'unknown');
  return c.json({ error: { code: 'internal_error', message: 'internal error', requestId } }, 500);
});

export default app;
export type { OrgContext };
