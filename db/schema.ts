import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  integer,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';
import type { BoardDoc } from '../shared/board/model';

export const ORG_KINDS = ['platform', 'school', 'center', 'independent', 'shared'] as const;
export const ROLES = ['owner', 'admin', 'teacher', 'student'] as const;
export const LIBRARY_KINDS = ['board', 'template'] as const;
export const BILLING_STATUSES = ['active', 'suspended'] as const;

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    kind: text('kind').notNull().default('independent'),
    ownerUserId: text('owner_user_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('organizations_kind_check', sql`${t.kind} in ('platform','school','center','independent','shared')`),
    index('organizations_owner_idx').on(t.ownerUserId),
  ],
);

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    email: text('email').notNull().default(''),
    role: text('role').notNull().default('teacher'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('memberships_org_user_uq').on(t.orgId, t.userId),
    index('memberships_user_idx').on(t.userId),
    check('memberships_role_check', sql`${t.role} in ('owner','admin','teacher','student')`),
  ],
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('projects_org_idx').on(t.orgId)],
);

export const boards = pgTable(
  'boards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    doc: jsonb('doc').$type<BoardDoc>().notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('boards_org_project_idx').on(t.orgId, t.projectId)],
);

/**
 * Denormalised projection of boards for Neon Realtime. Realtime's query
 * compiler refuses relations with row security, so live reads use this table;
 * it carries org_id and every sealed query filters by it.
 */
export const boardLive = pgTable(
  'board_live',
  {
    id: uuid('id').primaryKey().references(() => boards.id, { onDelete: 'cascade' }),
    orgId: uuid('org_id').notNull(),
    title: text('title').notNull(),
    doc: jsonb('doc').$type<BoardDoc>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('board_live_org_idx').on(t.orgId)],
);

/** One immutable-enough consent record per auth user. age_band and guardian
 * details are the minimum needed to gate under-18 accounts; no birth date. */
export const userConsents = pgTable(
  'user_consents',
  {
    userId: text('user_id').primaryKey(),
    ageBand: text('age_band').notNull(),
    guardianConsent: boolean('guardian_consent').notNull().default(false),
    guardianEmail: text('guardian_email'),
    legalVersion: text('legal_version').notNull().default('2026-11-27'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('user_consents_age_check', sql`${t.ageBand} in ('adult','minor')`)],
);

/** Explicit, expiring share links. The plaintext token is returned once and
 * only its SHA-256 hash is stored. Live/read access for students requires one. */
export const boardShares = pgTable(
  'board_shares',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    boardId: uuid('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    createdBy: text('created_by').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('board_shares_board_idx').on(t.boardId, t.expiresAt),
    index('board_shares_org_idx').on(t.orgId),
  ],
);

/** Student-teacher signals during a live lesson. Text is optional for hand
 * raises and bounded for chat/questions; rows are org- and board-scoped. */
export const liveEvents = pgTable(
  'live_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    boardId: uuid('board_id')
      .notNull()
      .references(() => boards.id, { onDelete: 'cascade' }),
    authorId: text('author_id').notNull(),
    authorName: text('author_name').notNull(),
    kind: text('kind').notNull(),
    text: text('text').notNull().default(''),
    status: text('status').notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('live_events_board_idx').on(t.boardId, t.createdAt),
    index('live_events_org_idx').on(t.orgId),
    check('live_events_kind_check', sql`${t.kind} in ('hand','chat','question')`),
    check('live_events_status_check', sql`${t.status} in ('open','resolved')`),
  ],
);

export const libraryItems = pgTable(
  'library_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    boardId: uuid('board_id').references(() => boards.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    kind: text('kind').notNull().default('board'),
    payload: jsonb('payload').$type<BoardDoc>().notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('library_org_idx').on(t.orgId),
    check('library_kind_check', sql`${t.kind} in ('board','template')`),
  ],
);

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    task: text('task').notNull(),
    status: text('status').notNull(),
    latencyMs: integer('latency_ms').notNull().default(0),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('ai_usage_status_check', sql`${t.status} in ('success','error')`),
    index('ai_usage_org_created_idx').on(t.orgId, t.createdAt),
    index('ai_usage_user_created_idx').on(t.userId, t.createdAt),
  ],
);

/** Quota reservations are deliberately outside RLS: a security-definer
 * function must count the platform-wide total, while app_user gets no direct
 * table grants. The detailed per-request ledger stays in ai_usage. */
export const aiQuotaReservations = pgTable(
  'ai_quota_reservations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    task: text('task').notNull(),
    status: text('status').notNull().default('reserved'),
    provider: text('provider'),
    model: text('model'),
    latencyMs: integer('latency_ms').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('ai_quota_reservations_status_check', sql`${t.status} in ('reserved','success','error','released')`),
    index('ai_quota_org_created_idx').on(t.orgId, t.createdAt),
    index('ai_quota_user_created_idx').on(t.userId, t.createdAt),
    index('ai_quota_status_created_idx').on(t.status, t.createdAt),
    index('ai_quota_expires_idx').on(t.expiresAt),
  ],
);

/** Single platform-wide switch for the AI agent. Limits stay in Worker env so
 * a deploy cannot silently raise them; only the emergency stop is mutable. */
export const aiPlatformSettings = pgTable('ai_platform_settings', {
  id: text('id').primaryKey().default('global'),
  enabled: boolean('enabled').notNull().default(true),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Platform-level provider controls. Only the platform owner can change these
 * through /admin; secrets stay in Worker env. No direct grants: the API uses
 * security-definer functions in db/extra.sql. */
export const aiProviderConfig = pgTable(
  'ai_provider_config',
  {
    providerId: text('provider_id').primaryKey(),
    enabled: boolean('enabled').notNull().default(true),
    model: text('model'),
    baseUrl: text('base_url'),
    priority: integer('priority').notNull().default(100),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('ai_provider_priority_check', sql`${t.priority} >= 0 and ${t.priority} <= 999`),
  ],
);

/** Per-organisation object-storage accounting. reserved_bytes covers uploads
 * that are in flight; used_bytes covers committed objects. */
export const storageUsage = pgTable(
  'storage_usage',
  {
    orgId: uuid('org_id')
      .primaryKey()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    usedBytes: bigint('used_bytes', { mode: 'number' }).notNull().default(0),
    reservedBytes: bigint('reserved_bytes', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('storage_usage_used_nonnegative', sql`${t.usedBytes} >= 0`),
    check('storage_usage_reserved_nonnegative', sql`${t.reservedBytes} >= 0`),
  ],
);

/** Platform plan catalog. Prices are in minor currency units; a zero price is
 * a free plan, not a missing value. Limits are per organisation per UTC day. */
export const plans = pgTable(
  'plans',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    priceCents: integer('price_cents').notNull().default(0),
    currency: text('currency').notNull().default('USD'),
    maxSeats: integer('max_seats').notNull().default(1),
    aiDaily: integer('ai_daily').notNull().default(60),
    ttsDaily: integer('tts_daily').notNull().default(0),
    pdfDaily: integer('pdf_daily').notNull().default(0),
    storageBytes: bigint('storage_bytes', { mode: 'number' }).notNull().default(0),
    monthlyCredits: integer('monthly_credits').notNull().default(0),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(100),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('plans_price_check', sql`${t.priceCents} >= 0`),
    check('plans_seats_check', sql`${t.maxSeats} >= 1`),
    check('plans_limits_check', sql`${t.aiDaily} >= 0 and ${t.ttsDaily} >= 0 and ${t.pdfDaily} >= 0`),
    check('plans_storage_check', sql`${t.storageBytes} >= 0`),
    check('plans_credits_check', sql`${t.monthlyCredits} >= 0`),
  ],
);

/** Billing state per organisation. A null credit_balance means the org is not
 * metered by credits (legacy/free); a finite balance is enforced atomically. */
export const orgBilling = pgTable(
  'org_billing',
  {
    orgId: uuid('org_id')
      .primaryKey()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    planId: text('plan_id')
      .notNull()
      .default('free')
      .references(() => plans.id),
    status: text('status').notNull().default('active'),
    creditBalance: integer('credit_balance'),
    seats: integer('seats').notNull().default(1),
    periodStart: timestamp('period_start', { withTimezone: true }).notNull().defaultNow(),
    periodEnd: timestamp('period_end', { withTimezone: true }),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('org_billing_status_check', sql`${t.status} in ('active','suspended')`),
    check('org_billing_seats_check', sql`${t.seats} >= 1`),
    check('org_billing_credit_check', sql`${t.creditBalance} is null or ${t.creditBalance} >= 0`),
    index('org_billing_plan_idx').on(t.planId),
  ],
);

/** Immutable credit movements. balance_after is null for unlimited orgs. */
export const creditLedger = pgTable(
  'credit_ledger',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    delta: integer('delta').notNull(),
    reason: text('reason').notNull(),
    ref: text('ref'),
    balanceAfter: integer('balance_after'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('credit_ledger_org_created_idx').on(t.orgId, t.createdAt),
    check('credit_ledger_reason_check', sql`length(${t.reason}) between 1 and 80`),
  ],
);

/** Single row that caps the whole Neon project, not just one organisation. */
export const storageBudget = pgTable(
  'storage_budget',
  {
    id: boolean('id').primaryKey().default(true),
    usedBytes: bigint('used_bytes', { mode: 'number' }).notNull().default(0),
    reservedBytes: bigint('reserved_bytes', { mode: 'number' }).notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('storage_budget_id_check', sql`${t.id} = true`),
    check('storage_budget_used_nonnegative', sql`${t.usedBytes} >= 0`),
    check('storage_budget_reserved_nonnegative', sql`${t.reservedBytes} >= 0`),
  ],
);

/** One-time organisation activation codes. Only the SHA-256 hash is stored;
 * the plaintext is shown once to the platform owner. */
export const activationCodes = pgTable(
  'activation_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    codeHash: text('code_hash').notNull().unique(),
    hint: text('hint').notNull().default(''),
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id),
    days: integer('days').notNull().default(30),
    maxUses: integer('max_uses').notNull().default(1),
    uses: integer('uses').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    active: boolean('active').notNull().default(true),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('activation_days_check', sql`${t.days} between 1 and 3650`),
    check('activation_uses_check', sql`${t.maxUses} >= 1 and ${t.uses} >= 0 and ${t.uses} <= ${t.maxUses}`),
  ],
);

export const activationRedemptions = pgTable(
  'activation_redemptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    codeId: uuid('code_id')
      .notNull()
      .references(() => activationCodes.id, { onDelete: 'cascade' }),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('activation_redemptions_code_org_uq').on(t.codeId, t.orgId)],
);

/** Platform-wide switches that do not need a deploy. Missing rows fall back to
 * the code default, so a fresh database never hides a feature by accident. */
export const featureFlags = pgTable('feature_flags', {
  key: text('key').primaryKey(),
  enabled: boolean('enabled').notNull().default(true),
  description: text('description').notNull().default(''),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Manual payments are recorded by the platform owner (bank transfer, cash,
 * etc.). No card data is ever stored. */
export const manualPayments = pgTable(
  'manual_payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('USD'),
    method: text('method').notNull(),
    reference: text('reference').notNull().default(''),
    note: text('note').notNull().default(''),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('manual_payments_amount_check', sql`${t.amountCents} > 0`),
    index('manual_payments_org_idx').on(t.orgId, t.createdAt),
  ],
);

/** Platform-owner actions that are not tied to one organisation (flags,
 * activation codes, impersonation previews, manual payments). */
export const platformAudit = pgTable(
  'platform_audit',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorUserId: text('actor_user_id').notNull(),
    action: text('action').notNull(),
    target: text('target').notNull().default(''),
    meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('platform_audit_created_idx').on(t.createdAt)],
);

/** Organisation-owned source documents for retrieval-augmented lessons.
 * Text is extracted in the browser (PDF/DOCX/TXT); the server only chunks and
 * embeds it, so no raw file needs to be stored in Postgres. */
export const knowledgeDocuments = pgTable(
  'knowledge_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    kind: text('kind').notNull(),
    sourceName: text('source_name').notNull().default(''),
    pages: integer('pages'),
    text: text('text').notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('knowledge_documents_kind_check', sql`${t.kind} in ('pdf','docx','txt','text')`),
    index('knowledge_documents_org_idx').on(t.orgId, t.createdAt),
  ],
);

export const knowledgeChunks = pgTable(
  'knowledge_chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => knowledgeDocuments.id, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    text: text('text').notNull(),
    embedding: vector('embedding', { dimensions: 1024 }).notNull(),
    model: text('model').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('knowledge_chunks_doc_index_uq').on(t.documentId, t.chunkIndex),
    index('knowledge_chunks_org_idx').on(t.orgId),
  ],
);

/** The onboarding answers are org-scoped so a shared workspace keeps one
 * teaching profile even when several teachers sign in. */
export const orgProfiles = pgTable(
  'org_profiles',
  {
    orgId: uuid('org_id')
      .primaryKey()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('teacher'),
    subject: text('subject').notNull().default(''),
    grades: text('grades').notNull().default(''),
    goal: text('goal').notNull().default(''),
    skipped: boolean('skipped').notNull().default(false),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedBy: text('updated_by').notNull().default(''),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('org_profiles_role_check', sql`${t.role} in ('teacher','center','student')`)],
);

export const orgClasses = pgTable(
  'org_classes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    createdBy: text('created_by').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('org_classes_org_name_uq').on(t.orgId, t.name)],
);

export const orgSubjects = pgTable(
  'org_subjects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    createdBy: text('created_by').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('org_subjects_org_name_uq').on(t.orgId, t.name)],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orgId: uuid('org_id').notNull(),
    actorUserId: text('actor_user_id').notNull(),
    action: text('action').notNull(),
    target: text('target').notNull().default(''),
    meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('audit_org_idx').on(t.orgId)],
);

export type Organization = typeof organizations.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Board = typeof boards.$inferSelect;
export type LibraryItem = typeof libraryItems.$inferSelect;
export type AuditEntry = typeof auditLog.$inferSelect;
export type OrgProfile = typeof orgProfiles.$inferSelect;
export type OrgClass = typeof orgClasses.$inferSelect;
export type OrgSubject = typeof orgSubjects.$inferSelect;
export type AiUsage = typeof aiUsage.$inferSelect;
export type StorageUsage = typeof storageUsage.$inferSelect;
export type StorageBudget = typeof storageBudget.$inferSelect;
export type OrgKind = (typeof ORG_KINDS)[number];
export type Role = (typeof ROLES)[number];
export type LibraryKind = (typeof LIBRARY_KINDS)[number];
