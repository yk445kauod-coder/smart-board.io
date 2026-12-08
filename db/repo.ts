import { and, asc, count, desc, eq, gt, gte, isNull, sql } from 'drizzle-orm';
import type { Pool } from '@neondatabase/serverless';
import { randomUUID } from 'node:crypto';
import type { BoardDoc } from '../shared/board/model';
import type { OrgKind, Role } from '../shared/auth/roles';
import type { AdminBillingRow, AdminBillingUpdate, BillingSnapshot, Plan } from '../shared/billing/model';
import { splitOnboardingValues, type OnboardingInput, type OrgOnboarding } from '../shared/onboarding/model';
import {
  ActivationCodeSchema,
  ActivationRedeemResultSchema,
  AdminPreviewSchema,
  AdminReportSchema,
  AdminUserRowSchema,
  FeatureFlagSchema,
  ManualPaymentSchema,
  PlatformAuditRowSchema,
  type ActivationCode,
  type ActivationRedeemResult,
  type AdminPreview,
  type AdminReport,
  type AdminUserRow,
  type FeatureFlag,
  type ManualPayment,
  type PlatformAuditRow,
} from '../shared/admin/model';
import {
  aiUsage,
  auditLog,
  boardShares,
  boards,
  libraryItems,
  liveEvents,
  memberships,
  orgBilling,
  orgClasses,
  organizations,
  orgProfiles,
  orgSubjects,
  plans,
  projects,
  storageBudget,
  storageUsage,
  userConsents,
} from './schema';
import { withOrg, withUser, type OrgContext } from './scoped';
import { isTransientDatabaseError } from '../shared/errors';
import { isNetworkError, retry } from '../shared/retry';

export class RepoError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'RepoError';
    this.status = status;
    this.code = code;
  }
}

function pgCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : undefined;
}

export interface OrgSummary {
  id: string;
  name: string;
  kind: OrgKind;
  role: Role;
}

export interface UserIdentity {
  id: string;
  email: string;
  name: string;
}

export async function ensureOrgBilling(pool: Pool, ctx: OrgContext): Promise<void> {
  await withOrg(pool, ctx, async (db) => {
    await db.execute(sql`select public.billing_ensure_org(${ctx.orgId}::uuid)`);
  });
}

export async function getBillingSnapshot(pool: Pool, ctx: OrgContext): Promise<BillingSnapshot> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ snapshot: BillingSnapshot }>(sql`
      select public.billing_snapshot(${ctx.orgId}::uuid) as snapshot
    `);
    return result.rows[0]?.snapshot ?? { plan: null, billing: null, usage: null, ledger: [] };
  });
}

export async function listPlans(pool: Pool, userId: string): Promise<Plan[]> {
  return withUser(pool, userId, async (db) => {
    const rows = await db.select().from(plans).orderBy(asc(plans.sortOrder));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      priceCents: row.priceCents,
      currency: row.currency,
      maxSeats: row.maxSeats,
      aiDaily: row.aiDaily,
      ttsDaily: row.ttsDaily,
      pdfDaily: row.pdfDaily,
      storageBytes: row.storageBytes,
      monthlyCredits: row.monthlyCredits,
      active: row.active,
      sortOrder: row.sortOrder,
    }));
  });
}

export async function getOrgPlan(pool: Pool, ctx: OrgContext): Promise<Plan | null> {
  return withOrg(pool, ctx, async (db) => {
    const [row] = await db
      .select({
        id: plans.id,
        name: plans.name,
        priceCents: plans.priceCents,
        currency: plans.currency,
        maxSeats: plans.maxSeats,
        aiDaily: plans.aiDaily,
        ttsDaily: plans.ttsDaily,
        pdfDaily: plans.pdfDaily,
        storageBytes: plans.storageBytes,
        monthlyCredits: plans.monthlyCredits,
        active: plans.active,
        sortOrder: plans.sortOrder,
      })
      .from(orgBilling)
      .innerJoin(plans, eq(orgBilling.planId, plans.id))
      .where(eq(orgBilling.orgId, ctx.orgId))
      .limit(1);
    return row ?? null;
  });
}

export async function listBillingAdmin(pool: Pool, userId: string): Promise<AdminBillingRow[]> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute<{ rows: AdminBillingRow[] }>(sql`
      select public.billing_admin_list() as rows
    `);
    return result.rows[0]?.rows ?? [];
  });
}

export async function setBillingAdmin(
  pool: Pool,
  actorId: string,
  orgId: string,
  input: AdminBillingUpdate,
): Promise<void> {
  await withOrg(pool, { orgId, userId: actorId, role: 'owner' }, async (db) => {
    await db.execute(sql`
      select public.billing_admin_set(
        ${orgId}::uuid,
        ${input.planId},
        ${input.status},
        ${input.seats},
        ${input.creditBalance},
        ${input.reason ?? 'admin_adjust'},
        ${actorId}
      )
    `);
  });
}

export async function consumeOrgCredit(
  pool: Pool,
  ctx: OrgContext,
  amount: number,
  reason: string,
  ref?: string,
): Promise<{ ok: boolean; charged: boolean; balance: number | null; reason?: string }> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ result: { ok: boolean; charged: boolean; balance: number | null; reason?: string } }>(sql`
      select public.billing_consume_credit(${ctx.orgId}::uuid, ${ctx.userId}, ${amount}, ${reason}, ${ref ?? null}) as result
    `);
    return result.rows[0]?.result ?? { ok: false, charged: false, balance: null, reason: 'unavailable' };
  });
}

export async function refundOrgCredit(
  pool: Pool,
  ctx: OrgContext,
  amount: number,
  reason: string,
  ref?: string,
): Promise<void> {
  await withOrg(pool, ctx, async (db) => {
    await db.execute(sql`
      select public.billing_refund_credit(${ctx.orgId}::uuid, ${ctx.userId}, ${amount}, ${reason}, ${ref ?? null})
    `);
  });
}

function jsonField<T>(rows: Array<Record<string, unknown>>, schema: { parse: (value: unknown) => T }): T {
  return schema.parse(rows[0]?.data ?? []);
}

export async function listAdminUsers(pool: Pool, userId: string): Promise<AdminUserRow[]> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`select public.admin_list_users() as data`);
    return jsonField(result.rows as Array<Record<string, unknown>>, AdminUserRowSchema.array());
  });
}

export async function setAdminMemberRole(
  pool: Pool,
  userId: string,
  orgId: string,
  targetUserId: string,
  role: Role,
): Promise<void> {
  await withUser(pool, userId, async (db) => {
    await db.execute(sql`select public.admin_set_member_role(${orgId}::uuid, ${targetUserId}::text, ${role}::text, ${userId}::text)`);
  });
}

export async function listActivationCodes(pool: Pool, userId: string): Promise<ActivationCode[]> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`select public.admin_list_activation_codes() as data`);
    return jsonField(result.rows as Array<Record<string, unknown>>, ActivationCodeSchema.array());
  });
}

export async function createActivationCode(
  pool: Pool,
  userId: string,
  input: { codeHash: string; hint: string; planId: string; days: number; maxUses: number; expiresAt: string | null },
): Promise<{ id: string; hint: string; planId: string; days: number; maxUses: number }> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`
      select public.admin_create_activation_code(
        ${input.codeHash}::text, ${input.hint}::text, ${input.planId}::text,
        ${input.days}::int, ${input.maxUses}::int, ${input.expiresAt}::timestamptz, ${userId}::text
      ) as data`);
    const row = result.rows[0]?.data as { id: string; hint: string; planId: string; days: number; maxUses: number };
    return row;
  });
}

export async function redeemActivationCode(pool: Pool, ctx: OrgContext, codeHash: string): Promise<ActivationRedeemResult> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute(sql`select public.billing_redeem_code(${codeHash}::text, ${ctx.orgId}::uuid, ${ctx.userId}::text) as data`);
    return ActivationRedeemResultSchema.parse(result.rows[0]?.data ?? { ok: false, reason: 'invalid_code' });
  });
}

export async function listFeatureFlags(pool: Pool, userId: string): Promise<FeatureFlag[]> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`select public.admin_list_feature_flags() as data`);
    return jsonField(result.rows as Array<Record<string, unknown>>, FeatureFlagSchema.array());
  });
}

export async function setFeatureFlag(pool: Pool, userId: string, key: string, enabled: boolean): Promise<void> {
  await withUser(pool, userId, async (db) => {
    await db.execute(sql`select public.admin_set_feature_flag(${key}::text, ${enabled}::boolean, ${userId}::text)`);
  });
}

export async function recordManualPayment(
  pool: Pool,
  userId: string,
  input: { orgId: string; amountCents: number; currency: string; method: string; reference: string; note: string },
): Promise<{ id: string }> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`
      select public.admin_record_payment(
        ${input.orgId}::uuid, ${input.amountCents}::int, ${input.currency}::text, ${input.method}::text,
        ${input.reference}::text, ${input.note}::text, ${userId}::text
      ) as data`);
    return result.rows[0]?.data as { id: string };
  });
}

export async function listManualPayments(pool: Pool, userId: string): Promise<ManualPayment[]> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`select public.admin_list_manual_payments() as data`);
    return jsonField(result.rows as Array<Record<string, unknown>>, ManualPaymentSchema.array());
  });
}

export async function adminReport(pool: Pool, userId: string): Promise<AdminReport> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`select public.admin_report() as data`);
    return jsonField(result.rows as Array<Record<string, unknown>>, AdminReportSchema);
  });
}

export async function adminOrgPreview(pool: Pool, userId: string, orgId: string): Promise<AdminPreview> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`select public.admin_org_preview(${orgId}::uuid, ${userId}::text) as data`);
    return jsonField(result.rows as Array<Record<string, unknown>>, AdminPreviewSchema);
  });
}

export async function listPlatformAudit(pool: Pool, userId: string, limit = 50): Promise<PlatformAuditRow[]> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`select public.admin_list_platform_audit(${limit}::int) as data`);
    return jsonField(result.rows as Array<Record<string, unknown>>, PlatformAuditRowSchema.array());
  });
}

export async function listOrgs(pool: Pool, userId: string): Promise<OrgSummary[]> {
  return withUser(pool, userId, async (db) => {
    const rows = await db
      .select({ id: organizations.id, name: organizations.name, kind: organizations.kind, role: memberships.role })
      .from(memberships)
      .innerJoin(organizations, eq(memberships.orgId, organizations.id))
      .where(eq(memberships.userId, userId))
      .orderBy(asc(organizations.createdAt));
    return rows.map((r) => ({ ...r, kind: r.kind as OrgKind, role: r.role as Role }));
  });
}

export interface UserConsent {
  userId: string;
  ageBand: 'adult' | 'minor';
  guardianConsent: boolean;
  guardianEmail: string | null;
  legalVersion: string;
  updatedAt: string;
}

export async function getConsent(pool: Pool, userId: string): Promise<UserConsent | null> {
  return withUser(pool, userId, async (db) => {
    const [row] = await db.select().from(userConsents).where(eq(userConsents.userId, userId)).limit(1);
    if (!row) return null;
    return {
      userId: row.userId,
      ageBand: row.ageBand as 'adult' | 'minor',
      guardianConsent: row.guardianConsent,
      guardianEmail: row.guardianEmail,
      legalVersion: row.legalVersion,
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

export async function saveConsent(
  pool: Pool,
  userId: string,
  input: { ageBand: 'adult' | 'minor'; guardianConsent: boolean; guardianEmail?: string | null },
): Promise<UserConsent> {
  return withUser(pool, userId, async (db) => {
    const [row] = await db.insert(userConsents).values({
      userId,
      ageBand: input.ageBand,
      guardianConsent: input.guardianConsent,
      guardianEmail: input.guardianEmail ?? null,
    }).onConflictDoUpdate({
      target: userConsents.userId,
      set: {
        ageBand: input.ageBand,
        guardianConsent: input.guardianConsent,
        guardianEmail: input.guardianEmail ?? null,
        updatedAt: new Date(),
      },
    }).returning();
    if (!row) throw new RepoError(500, 'consent_write_failed', 'consent could not be saved');
    return {
      userId: row.userId,
      ageBand: row.ageBand as 'adult' | 'minor',
      guardianConsent: row.guardianConsent,
      guardianEmail: row.guardianEmail,
      legalVersion: row.legalVersion,
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

export async function ensureWorkspace(pool: Pool, user: UserIdentity): Promise<OrgSummary[]> {
  const existing = await listOrgs(pool, user.id);
  if (existing.length > 0) return existing;
  const orgId = randomUUID();
  const display = user.name.trim() || user.email.split('@')[0] || 'مدرّس';
  const name = `مساحة ${display}`;
  await withOrg(pool, { orgId, userId: user.id, role: 'owner' }, async (db) => {
    await db.insert(organizations).values({ id: orgId, name, kind: 'independent', ownerUserId: user.id });
    await db.execute(sql`select public.billing_ensure_org(${orgId}::uuid)`);
    await db.insert(memberships).values({ orgId, userId: user.id, email: user.email, role: 'owner' });
    await db.insert(auditLog).values({
      orgId,
      actorUserId: user.id,
      action: 'org.create',
      target: orgId,
      meta: { name, kind: 'independent' },
    });
  });
  return listOrgs(pool, user.id);
}

export async function createOrg(
  pool: Pool,
  user: UserIdentity,
  input: { name: string; kind: OrgKind },
): Promise<OrgSummary> {
  const orgId = randomUUID();
  await withOrg(pool, { orgId, userId: user.id, role: 'owner' }, async (db) => {
    await db.insert(organizations).values({ id: orgId, name: input.name, kind: input.kind, ownerUserId: user.id });
    await db.execute(sql`select public.billing_ensure_org(${orgId}::uuid)`);
    await db.insert(memberships).values({ orgId, userId: user.id, email: user.email, role: 'owner' });
    await db.insert(auditLog).values({
      orgId,
      actorUserId: user.id,
      action: 'org.create',
      target: orgId,
      meta: { name: input.name, kind: input.kind },
    });
  });
  return { id: orgId, name: input.name, kind: input.kind, role: 'owner' };
}

/** Owners can rename a workspace or change its kind; the API restricts this to `org.manage`. */
export async function updateOrg(
  pool: Pool,
  ctx: OrgContext,
  input: { name?: string; kind?: OrgKind },
): Promise<OrgSummary> {
  return withOrg(pool, ctx, async (db) => {
    const [row] = await db
      .update(organizations)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(organizations.id, ctx.orgId))
      .returning();
    if (!row) throw new RepoError(404, 'not_found', 'organisation not found');
    await db.insert(auditLog).values({
      orgId: ctx.orgId,
      actorUserId: ctx.userId,
      action: 'org.update',
      target: ctx.orgId,
      meta: { name: row.name, kind: row.kind },
    });
    return { id: row.id, name: row.name, kind: row.kind as OrgKind, role: ctx.role };
  });
}

function toOnboardingProfile(row: {
  orgId: string;
  role: string;
  subject: string;
  grades: string;
  goal: string;
  skipped: boolean;
  completedAt: Date | null;
  updatedAt: Date;
}): NonNullable<OrgOnboarding['profile']> {
  return {
    orgId: row.orgId,
    role: row.role as NonNullable<OrgOnboarding['profile']>['role'],
    subject: row.subject,
    grades: row.grades,
    goal: row.goal,
    skipped: row.skipped,
    completedAt: row.completedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getOrgOnboarding(pool: Pool, ctx: OrgContext): Promise<OrgOnboarding> {
  return withOrg(pool, ctx, async (db) => {
    const [profile] = await db.select().from(orgProfiles).where(eq(orgProfiles.orgId, ctx.orgId)).limit(1);
    const classes = await db
      .select({ id: orgClasses.id, name: orgClasses.name })
      .from(orgClasses)
      .where(eq(orgClasses.orgId, ctx.orgId))
      .orderBy(asc(orgClasses.name));
    const subjects = await db
      .select({ id: orgSubjects.id, name: orgSubjects.name })
      .from(orgSubjects)
      .where(eq(orgSubjects.orgId, ctx.orgId))
      .orderBy(asc(orgSubjects.name));
    return { profile: profile ? toOnboardingProfile(profile) : null, classes, subjects };
  });
}

/** Idempotent onboarding upsert. Classes and subjects are additive so a
 * later edit never removes records a school already started using. */
export async function saveOrgOnboarding(pool: Pool, ctx: OrgContext, input: OnboardingInput): Promise<OrgOnboarding> {
  return withOrg(pool, ctx, async (db) => {
    const now = new Date();
    const [profile] = await db
      .insert(orgProfiles)
      .values({
        orgId: ctx.orgId,
        role: input.role,
        subject: input.subject,
        grades: input.grades,
        goal: input.goal,
        skipped: input.skipped,
        completedAt: now,
        updatedBy: ctx.userId,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: orgProfiles.orgId,
        set: {
          role: input.role,
          subject: input.subject,
          grades: input.grades,
          goal: input.goal,
          skipped: input.skipped,
          completedAt: now,
          updatedBy: ctx.userId,
          updatedAt: now,
        },
      })
      .returning();
    if (!profile) throw new RepoError(500, 'onboarding_write_failed', 'onboarding could not be saved');

    for (const name of splitOnboardingValues(input.grades)) {
      await db.insert(orgClasses).values({ orgId: ctx.orgId, name, createdBy: ctx.userId }).onConflictDoNothing();
    }
    for (const name of splitOnboardingValues(input.subject, 6)) {
      await db.insert(orgSubjects).values({ orgId: ctx.orgId, name, createdBy: ctx.userId }).onConflictDoNothing();
    }

    const classes = await db
      .select({ id: orgClasses.id, name: orgClasses.name })
      .from(orgClasses)
      .where(eq(orgClasses.orgId, ctx.orgId))
      .orderBy(asc(orgClasses.name));
    const subjects = await db
      .select({ id: orgSubjects.id, name: orgSubjects.name })
      .from(orgSubjects)
      .where(eq(orgSubjects.orgId, ctx.orgId))
      .orderBy(asc(orgSubjects.name));

    await db.insert(auditLog).values({
      orgId: ctx.orgId,
      actorUserId: ctx.userId,
      action: 'org.onboarding',
      target: ctx.orgId,
      meta: { role: input.role, skipped: input.skipped, subject: input.subject, grades: input.grades },
    });
    return { profile: toOnboardingProfile(profile), classes, subjects };
  });
}

export async function resolveUserId(pool: Pool, ctx: OrgContext, email: string): Promise<string | null> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ id: string | null }>(sql`select public.resolve_user_id(${email}) as id`);
    return result.rows[0]?.id ?? null;
  });
}

export async function getMembership(pool: Pool, userId: string, orgId: string): Promise<Role | null> {
  return withUser(pool, userId, async (db) => {
    const [row] = await db
      .select({ role: memberships.role })
      .from(memberships)
      .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
    return row ? (row.role as Role) : null;
  });
}

export async function listMembers(pool: Pool, ctx: OrgContext) {
  return withOrg(pool, ctx, async (db) =>
    db
      .select({ id: memberships.id, userId: memberships.userId, email: memberships.email, role: memberships.role, createdAt: memberships.createdAt })
      .from(memberships)
      .where(eq(memberships.orgId, ctx.orgId))
      .orderBy(asc(memberships.createdAt)),
  );
}

export async function addMember(
  pool: Pool,
  ctx: OrgContext,
  input: { userId: string; email: string; role: Role },
  maxSeats?: number,
) {
  try {
    return await withOrg(pool, ctx, async (db) => {
      if (maxSeats !== undefined) {
        await db.execute(sql`select pg_advisory_xact_lock(hashtext(${`smartboard:seats:${ctx.orgId}`}))`);
        const [{ value } = { value: 0 }] = await db
          .select({ value: count() })
          .from(memberships)
          .where(eq(memberships.orgId, ctx.orgId));
        if (Number(value) >= maxSeats) throw new RepoError(409, 'seat_limit', 'seat limit reached');
      }
      const [row] = await db
        .insert(memberships)
        .values({ orgId: ctx.orgId, userId: input.userId, email: input.email, role: input.role })
        .returning();
      await db.insert(auditLog).values({
        orgId: ctx.orgId,
        actorUserId: ctx.userId,
        action: 'member.add',
        target: input.userId,
        meta: { role: input.role },
      });
      return row;
    });
  } catch (error) {
    if (pgCode(error) === '23505') throw new RepoError(409, 'already_member', 'already a member');
    throw error;
  }
}

export async function updateMemberRole(pool: Pool, ctx: OrgContext, memberId: string, role: Role) {
  return withOrg(pool, ctx, async (db) => {
    const [target] = await db.select().from(memberships).where(and(eq(memberships.id, memberId), eq(memberships.orgId, ctx.orgId)));
    if (!target) throw new RepoError(404, 'not_found', 'member not found');
    if (target.role === 'owner' && role !== 'owner') {
      const [{ value } = { value: 0 }] = await db
        .select({ value: count() })
        .from(memberships)
        .where(and(eq(memberships.orgId, ctx.orgId), eq(memberships.role, 'owner')));
      if (Number(value) <= 1) throw new RepoError(409, 'last_owner', 'cannot demote the last owner');
    }
    const [row] = await db.update(memberships).set({ role }).where(eq(memberships.id, memberId)).returning();
    await db.insert(auditLog).values({
      orgId: ctx.orgId,
      actorUserId: ctx.userId,
      action: 'member.role',
      target: memberId,
      meta: { from: target.role, to: role },
    });
    return row;
  });
}

export async function removeMember(pool: Pool, ctx: OrgContext, memberId: string) {
  return withOrg(pool, ctx, async (db) => {
    const [target] = await db.select().from(memberships).where(and(eq(memberships.id, memberId), eq(memberships.orgId, ctx.orgId)));
    if (!target) throw new RepoError(404, 'not_found', 'member not found');
    if (target.role === 'owner') {
      const [{ value } = { value: 0 }] = await db
        .select({ value: count() })
        .from(memberships)
        .where(and(eq(memberships.orgId, ctx.orgId), eq(memberships.role, 'owner')));
      if (Number(value) <= 1) throw new RepoError(409, 'last_owner', 'cannot remove the last owner');
    }
    await db.delete(memberships).where(eq(memberships.id, memberId));
    await db.insert(auditLog).values({
      orgId: ctx.orgId,
      actorUserId: ctx.userId,
      action: 'member.remove',
      target: target.userId,
    });
    return { ok: true };
  });
}

export async function listProjects(pool: Pool, ctx: OrgContext) {
  return withOrg(pool, ctx, async (db) =>
    db
      .select()
      .from(projects)
      .where(eq(projects.orgId, ctx.orgId))
      .orderBy(desc(projects.updatedAt)),
  );
}

export async function createProject(pool: Pool, ctx: OrgContext, input: { title: string; description: string }) {
  return withOrg(pool, ctx, async (db) => {
    const [row] = await db
      .insert(projects)
      .values({ orgId: ctx.orgId, title: input.title, description: input.description, createdBy: ctx.userId })
      .returning();
    await db.insert(auditLog).values({
      orgId: ctx.orgId,
      actorUserId: ctx.userId,
      action: 'project.create',
      target: row?.id ?? '',
    });
    return row;
  });
}

export async function getProject(pool: Pool, ctx: OrgContext, id: string) {
  return withOrg(pool, ctx, async (db) => {
    const [row] = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.orgId, ctx.orgId)));
    return row ?? null;
  });
}

export async function updateProject(
  pool: Pool,
  ctx: OrgContext,
  id: string,
  input: { title?: string; description?: string },
) {
  return withOrg(pool, ctx, async (db) => {
    const [row] = await db
      .update(projects)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(projects.id, id), eq(projects.orgId, ctx.orgId)))
      .returning();
    if (!row) throw new RepoError(404, 'not_found', 'project not found');
    return row;
  });
}

export async function deleteProject(pool: Pool, ctx: OrgContext, id: string) {
  return withOrg(pool, ctx, async (db) => {
    const deleted = await db
      .delete(projects)
      .where(and(eq(projects.id, id), eq(projects.orgId, ctx.orgId)))
      .returning({ id: projects.id });
    if (deleted.length === 0) throw new RepoError(404, 'not_found', 'project not found');
    await db.insert(auditLog).values({ orgId: ctx.orgId, actorUserId: ctx.userId, action: 'project.delete', target: id });
    return { ok: true };
  });
}

export async function listBoards(pool: Pool, ctx: OrgContext, projectId: string) {
  return withOrg(pool, ctx, async (db) =>
    db
      .select({ id: boards.id, title: boards.title, projectId: boards.projectId, updatedAt: boards.updatedAt, createdAt: boards.createdAt })
      .from(boards)
      .where(and(eq(boards.orgId, ctx.orgId), eq(boards.projectId, projectId)))
      .orderBy(asc(boards.createdAt)),
  );
}

export async function createBoard(
  pool: Pool,
  ctx: OrgContext,
  input: { projectId: string; title: string; doc: BoardDoc },
) {
  return withOrg(pool, ctx, async (db) => {
    const [project] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, input.projectId), eq(projects.orgId, ctx.orgId)));
    if (!project) throw new RepoError(404, 'project_not_found', 'project not found');
    const [row] = await db
      .insert(boards)
      .values({
        orgId: ctx.orgId,
        projectId: input.projectId,
        title: input.title,
        doc: input.doc,
        createdBy: ctx.userId,
      })
      .returning();
    await db.insert(auditLog).values({
      orgId: ctx.orgId,
      actorUserId: ctx.userId,
      action: 'board.create',
      target: row?.id ?? '',
    });
    return row;
  });
}

async function hashBoardShare(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function createBoardShare(
  pool: Pool,
  ctx: OrgContext,
  boardId: string,
  days = 7,
): Promise<{ token: string; expiresAt: string }> {
  const token = `${randomUUID().replace(/-/g, '')}${randomUUID().replace(/-/g, '')}`;
  const tokenHash = await hashBoardShare(token);
  const expiresAt = new Date(Date.now() + Math.max(1, Math.min(days, 30)) * 24 * 60 * 60 * 1000);
  await withOrg(pool, ctx, async (db) => {
    await db.update(boardShares)
      .set({ revokedAt: new Date() })
      .where(and(eq(boardShares.orgId, ctx.orgId), eq(boardShares.boardId, boardId), isNull(boardShares.revokedAt)));
    await db.insert(boardShares).values({
      orgId: ctx.orgId,
      boardId,
      tokenHash,
      createdBy: ctx.userId,
      expiresAt,
    });
  });
  return { token, expiresAt: expiresAt.toISOString() };
}

export async function hasBoardShare(
  pool: Pool,
  ctx: OrgContext,
  boardId: string,
  token: string,
): Promise<boolean> {
  if (!token) return false;
  const tokenHash = await hashBoardShare(token);
  return withOrg(pool, ctx, async (db) => {
    const rows = await db.select({ id: boardShares.id }).from(boardShares).where(and(
      eq(boardShares.orgId, ctx.orgId),
      eq(boardShares.boardId, boardId),
      eq(boardShares.tokenHash, tokenHash),
      isNull(boardShares.revokedAt),
      gt(boardShares.expiresAt, new Date()),
    )).limit(1);
    return rows.length > 0;
  });
}

export async function revokeBoardShares(pool: Pool, ctx: OrgContext, boardId: string): Promise<void> {
  await withOrg(pool, ctx, async (db) => {
    await db.update(boardShares)
      .set({ revokedAt: new Date() })
      .where(and(eq(boardShares.orgId, ctx.orgId), eq(boardShares.boardId, boardId), isNull(boardShares.revokedAt)));
  });
}

export interface LiveEvent {
  id: string;
  authorName: string;
  kind: 'hand' | 'chat' | 'question';
  text: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export async function createLiveEvent(
  pool: Pool,
  ctx: OrgContext,
  boardId: string,
  input: { authorName: string; kind: 'hand' | 'chat' | 'question'; text: string },
): Promise<LiveEvent> {
  return withOrg(pool, ctx, async (db) => {
    const [row] = await db.insert(liveEvents).values({
      orgId: ctx.orgId,
      boardId,
      authorId: ctx.userId,
      authorName: input.authorName,
      kind: input.kind,
      text: input.text,
    }).returning();
    if (!row) throw new RepoError(500, 'live_event_failed', 'could not create live event');
    return { id: row.id, authorName: row.authorName, kind: row.kind as LiveEvent['kind'], text: row.text, status: row.status as LiveEvent['status'], createdAt: row.createdAt.toISOString() };
  });
}

export async function listLiveEvents(pool: Pool, ctx: OrgContext, boardId: string, authorId?: string): Promise<LiveEvent[]> {
  return withOrg(pool, ctx, async (db) => {
    const rows = await db.select().from(liveEvents)
      .where(and(eq(liveEvents.orgId, ctx.orgId), eq(liveEvents.boardId, boardId), authorId ? eq(liveEvents.authorId, authorId) : undefined))
      .orderBy(desc(liveEvents.createdAt))
      .limit(100);
    return rows.reverse().map((row) => ({
      id: row.id,
      authorName: row.authorName,
      kind: row.kind as LiveEvent['kind'],
      text: row.text,
      status: row.status as LiveEvent['status'],
      createdAt: row.createdAt.toISOString(),
    }));
  });
}

export async function resolveLiveEvent(
  pool: Pool,
  ctx: OrgContext,
  boardId: string,
  eventId: string,
  status: 'open' | 'resolved',
): Promise<boolean> {
  return withOrg(pool, ctx, async (db) => {
    const rows = await db.update(liveEvents).set({ status }).where(and(
      eq(liveEvents.orgId, ctx.orgId),
      eq(liveEvents.boardId, boardId),
      eq(liveEvents.id, eventId),
    )).returning({ id: liveEvents.id });
    return rows.length > 0;
  });
}

export async function getBoard(pool: Pool, ctx: OrgContext, id: string) {
  return withOrg(pool, ctx, async (db) => {
    const [row] = await db.select().from(boards).where(and(eq(boards.id, id), eq(boards.orgId, ctx.orgId)));
    return row ?? null;
  });
}

export async function updateBoard(
  pool: Pool,
  ctx: OrgContext,
  id: string,
  input: { title?: string; doc?: BoardDoc },
) {
  return withOrg(pool, ctx, async (db) => {
    const [row] = await db
      .update(boards)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(boards.id, id), eq(boards.orgId, ctx.orgId)))
      .returning({ id: boards.id, title: boards.title, updatedAt: boards.updatedAt });
    if (!row) throw new RepoError(404, 'not_found', 'board not found');
    return row;
  });
}

export async function deleteBoard(pool: Pool, ctx: OrgContext, id: string) {
  return withOrg(pool, ctx, async (db) => {
    const deleted = await db
      .delete(boards)
      .where(and(eq(boards.id, id), eq(boards.orgId, ctx.orgId)))
      .returning({ id: boards.id });
    if (deleted.length === 0) throw new RepoError(404, 'not_found', 'board not found');
    await db.insert(auditLog).values({ orgId: ctx.orgId, actorUserId: ctx.userId, action: 'board.delete', target: id });
    return { ok: true };
  });
}

export async function listLibrary(pool: Pool, ctx: OrgContext) {
  return withOrg(pool, ctx, async (db) =>
    db
      .select()
      .from(libraryItems)
      .where(eq(libraryItems.orgId, ctx.orgId))
      .orderBy(desc(libraryItems.createdAt)),
  );
}

export async function createLibraryItem(
  pool: Pool,
  ctx: OrgContext,
  input: { title: string; kind: 'board' | 'template'; payload: BoardDoc; boardId?: string | null },
) {
  return withOrg(pool, ctx, async (db) => {
    const [row] = await db
      .insert(libraryItems)
      .values({
        orgId: ctx.orgId,
        title: input.title,
        kind: input.kind,
        payload: input.payload,
        boardId: input.boardId ?? null,
        createdBy: ctx.userId,
      })
      .returning();
    await db.insert(auditLog).values({
      orgId: ctx.orgId,
      actorUserId: ctx.userId,
      action: 'library.create',
      target: row?.id ?? '',
    });
    return row;
  });
}

export async function deleteLibraryItem(pool: Pool, ctx: OrgContext, id: string) {
  return withOrg(pool, ctx, async (db) => {
    const deleted = await db
      .delete(libraryItems)
      .where(and(eq(libraryItems.id, id), eq(libraryItems.orgId, ctx.orgId)))
      .returning({ id: libraryItems.id });
    if (deleted.length === 0) throw new RepoError(404, 'not_found', 'item not found');
    return { ok: true };
  });
}

const DELETED_ACTOR = 'deleted-user';

export interface AccountDeletionResult {
  orgsDeleted: number;
  orgsLeft: number;
  ownershipTransferred: number;
  deletedOrgIds: string[];
}

/**
 * Erases a user's personal data without deleting shared organisational work.
 * Sole-member workspaces are removed with their boards and files; shared
 * workspaces keep their content, promote a new owner when needed, and
 * anonymise the departing user's creator/audit references.
 */
export async function deleteAccountData(pool: Pool, userId: string): Promise<AccountDeletionResult> {
  await withUser(pool, userId, (db) => db.delete(userConsents).where(eq(userConsents.userId, userId)));
  const orgs = await listOrgs(pool, userId);
  let orgsDeleted = 0;
  let orgsLeft = 0;
  let ownershipTransferred = 0;
  const deletedOrgIds: string[] = [];

  for (const org of orgs) {
    await withOrg(pool, { orgId: org.id, userId, role: org.role }, async (db) => {
      const members = await db
        .select({ userId: memberships.userId, role: memberships.role, createdAt: memberships.createdAt })
        .from(memberships)
        .where(eq(memberships.orgId, org.id))
        .orderBy(asc(memberships.createdAt));

      if (org.role === 'owner' && members.length <= 1) {
        await db
          .update(auditLog)
          .set({ actorUserId: DELETED_ACTOR })
          .where(and(eq(auditLog.orgId, org.id), eq(auditLog.actorUserId, userId)));
        await db.delete(organizations).where(eq(organizations.id, org.id));
        orgsDeleted += 1;
        deletedOrgIds.push(org.id);
        return;
      }

      await db
        .update(projects)
        .set({ createdBy: DELETED_ACTOR })
        .where(and(eq(projects.orgId, org.id), eq(projects.createdBy, userId)));
      await db
        .update(boards)
        .set({ createdBy: DELETED_ACTOR })
        .where(and(eq(boards.orgId, org.id), eq(boards.createdBy, userId)));
      await db
        .update(libraryItems)
        .set({ createdBy: DELETED_ACTOR })
        .where(and(eq(libraryItems.orgId, org.id), eq(libraryItems.createdBy, userId)));
      await db
        .update(aiUsage)
        .set({ userId: DELETED_ACTOR })
        .where(and(eq(aiUsage.orgId, org.id), eq(aiUsage.userId, userId)));
      await db
        .update(auditLog)
        .set({ actorUserId: DELETED_ACTOR })
        .where(and(eq(auditLog.orgId, org.id), eq(auditLog.actorUserId, userId)));

      if (org.role === 'owner') {
        const successor = members.find((member) => member.userId !== userId);
        if (!successor) throw new RepoError(409, 'last_owner', 'cannot transfer the last owner');
        await db
          .update(organizations)
          .set({ ownerUserId: successor.userId, updatedAt: new Date() })
          .where(eq(organizations.id, org.id));
        await db
          .update(memberships)
          .set({ role: 'owner' })
          .where(and(eq(memberships.orgId, org.id), eq(memberships.userId, successor.userId)));
        ownershipTransferred += 1;
      }

      await db
        .delete(memberships)
        .where(and(eq(memberships.orgId, org.id), eq(memberships.userId, userId)));
      orgsLeft += 1;
    });
  }

  return { orgsDeleted, orgsLeft, ownershipTransferred, deletedOrgIds };
}

export const DEFAULT_STORAGE_ORG_LIMIT = 4_500_000_000;
export const DEFAULT_STORAGE_PLATFORM_LIMIT = 4_500_000_000;

export interface StorageLimits {
  orgBytes?: number;
  platformBytes?: number;
}

export interface StorageSnapshot {
  usedBytes: number;
  reservedBytes: number;
  orgLimitBytes: number;
  platformUsedBytes: number;
  platformReservedBytes: number;
  platformLimitBytes: number;
}

function checkedBytes(bytes: number): number {
  if (!Number.isSafeInteger(bytes) || bytes <= 0) {
    throw new RepoError(400, 'invalid_storage_size', 'storage size must be a positive integer');
  }
  return bytes;
}

async function lockBudget(db: Parameters<Parameters<typeof withOrg>[2]>[0]) {
  await db.execute(sql`insert into storage_budget (id) values (true) on conflict (id) do nothing`);
  const result = await db.execute<{ used_bytes: string | number; reserved_bytes: string | number }>(
    sql`select used_bytes, reserved_bytes from storage_budget where id = true for update`,
  );
  return result.rows[0] ?? { used_bytes: 0, reserved_bytes: 0 };
}

/** Reserve bytes before an upload. The budget row and org row are locked in a
 * fixed order so concurrent uploads cannot both pass the same free-tier edge. */
export async function reserveStorage(
  pool: Pool,
  ctx: OrgContext,
  bytes: number,
  limits: StorageLimits = {},
): Promise<StorageSnapshot> {
  const size = checkedBytes(bytes);
  const orgLimit = limits.orgBytes ?? DEFAULT_STORAGE_ORG_LIMIT;
  const platformLimit = limits.platformBytes ?? DEFAULT_STORAGE_PLATFORM_LIMIT;
  if (!Number.isSafeInteger(orgLimit) || orgLimit <= 0) throw new Error('invalid org storage limit');
  if (!Number.isSafeInteger(platformLimit) || platformLimit <= 0) throw new Error('invalid platform storage limit');

  return withOrg(pool, ctx, async (db) => {
    await db.execute(sql`insert into storage_usage (org_id) values (${ctx.orgId}) on conflict (org_id) do nothing`);
    const budget = await lockBudget(db);
    const orgResult = await db.execute<{ used_bytes: string | number; reserved_bytes: string | number }>(
      sql`select used_bytes, reserved_bytes from storage_usage where org_id = ${ctx.orgId} for update`,
    );
    const org = orgResult.rows[0] ?? { used_bytes: 0, reserved_bytes: 0 };
    const usedBytes = Number(org.used_bytes);
    const reservedBytes = Number(org.reserved_bytes);
    const platformUsedBytes = Number(budget.used_bytes);
    const platformReservedBytes = Number(budget.reserved_bytes);

    if (usedBytes + reservedBytes + size > orgLimit) {
      throw new RepoError(413, 'storage_quota', 'organisation storage quota exceeded');
    }
    if (platformUsedBytes + platformReservedBytes + size > platformLimit) {
      throw new RepoError(413, 'storage_quota', 'platform storage quota exceeded');
    }

    await db.execute(sql`update storage_budget set reserved_bytes = reserved_bytes + ${size}, updated_at = now() where id = true`);
    await db.execute(sql`update storage_usage set reserved_bytes = reserved_bytes + ${size}, updated_at = now() where org_id = ${ctx.orgId}`);
    return {
      usedBytes,
      reservedBytes: reservedBytes + size,
      orgLimitBytes: orgLimit,
      platformUsedBytes,
      platformReservedBytes: platformReservedBytes + size,
      platformLimitBytes: platformLimit,
    };
  });
}

/** Move a successful reservation into committed usage. */
export async function commitStorage(pool: Pool, ctx: OrgContext, bytes: number): Promise<void> {
  const size = checkedBytes(bytes);
  await withOrg(pool, ctx, async (db) => {
    const org = await db.execute(sql`update storage_usage set used_bytes = used_bytes + ${size}, reserved_bytes = reserved_bytes - ${size}, updated_at = now() where org_id = ${ctx.orgId} and reserved_bytes >= ${size} returning org_id`);
    if (org.rows.length === 0) throw new RepoError(500, 'storage_accounting', 'storage reservation is missing');
    const budget = await db.execute(sql`update storage_budget set used_bytes = used_bytes + ${size}, reserved_bytes = reserved_bytes - ${size}, updated_at = now() where id = true and reserved_bytes >= ${size} returning id`);
    if (budget.rows.length === 0) throw new RepoError(500, 'storage_accounting', 'platform reservation is missing');
  });
}

/** Release a reservation when S3 rejects the upload. */
export async function releaseStorage(pool: Pool, ctx: OrgContext, bytes: number): Promise<void> {
  const size = checkedBytes(bytes);
  await withOrg(pool, ctx, async (db) => {
    await db.execute(sql`update storage_usage set reserved_bytes = greatest(reserved_bytes - ${size}, 0), updated_at = now() where org_id = ${ctx.orgId}`);
    await db.execute(sql`update storage_budget set reserved_bytes = greatest(reserved_bytes - ${size}, 0), updated_at = now() where id = true`);
  });
}

/** Decrement committed usage after an object is deleted. */
export async function releaseCommittedStorage(pool: Pool, ctx: OrgContext, bytes: number): Promise<void> {
  const size = checkedBytes(bytes);
  await withOrg(pool, ctx, async (db) => {
    await db.execute(sql`update storage_usage set used_bytes = greatest(used_bytes - ${size}, 0), updated_at = now() where org_id = ${ctx.orgId}`);
    await db.execute(sql`update storage_budget set used_bytes = greatest(used_bytes - ${size}, 0), updated_at = now() where id = true`);
  });
}

/** Account erasure removes storage_usage rows by cascade; adjust the global row. */
export async function releasePlatformStorage(pool: Pool, userId: string, bytes: number): Promise<void> {
  if (!Number.isSafeInteger(bytes) || bytes <= 0) return;
  await withUser(pool, userId, async (db) => {
    await db.execute(sql`update storage_budget set used_bytes = greatest(used_bytes - ${bytes}, 0), updated_at = now() where id = true`);
  });
}

export async function getStorageSnapshot(pool: Pool, ctx: OrgContext): Promise<StorageSnapshot | null> {
  return withOrg(pool, ctx, async (db) => {
    const org = await db.select({ usedBytes: storageUsage.usedBytes, reservedBytes: storageUsage.reservedBytes }).from(storageUsage).where(eq(storageUsage.orgId, ctx.orgId));
    const budget = await db.select({ usedBytes: storageBudget.usedBytes, reservedBytes: storageBudget.reservedBytes }).from(storageBudget);
    const row = org[0];
    const global = budget[0];
    if (!row || !global) return null;
    return {
      usedBytes: Number(row.usedBytes),
      reservedBytes: Number(row.reservedBytes),
      orgLimitBytes: DEFAULT_STORAGE_ORG_LIMIT,
      platformUsedBytes: Number(global.usedBytes),
      platformReservedBytes: Number(global.reservedBytes),
      platformLimitBytes: DEFAULT_STORAGE_PLATFORM_LIMIT,
    };
  });
}

export async function recordAudit(
  pool: Pool,
  ctx: OrgContext,
  action: string,
  target: string,
  meta: Record<string, unknown> = {},
): Promise<void> {
  await withOrg(pool, ctx, async (db) => {
    await db.insert(auditLog).values({ orgId: ctx.orgId, actorUserId: ctx.userId, action, target, meta });
  });
}

export async function deleteAuthUser(pool: Pool, userId: string): Promise<boolean> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute(sql`select public.delete_auth_user(${userId}) as deleted`);
    const row = result.rows[0] as { deleted?: boolean } | undefined;
    return row?.deleted === true;
  });
}

export async function listAudit(pool: Pool, ctx: OrgContext, limit = 100) {
  return withOrg(pool, ctx, async (db) =>
    db
      .select()
      .from(auditLog)
      .where(eq(auditLog.orgId, ctx.orgId))
      .orderBy(desc(auditLog.createdAt))
      .limit(Math.min(limit, 200)),
  );
}

export interface AiUsageInput {
  provider: string;
  model: string;
  task: string;
  status: 'success' | 'error';
  latencyMs: number;
  inputTokens?: number | null;
  outputTokens?: number | null;
}

export async function recordAiUsage(pool: Pool, ctx: OrgContext, input: AiUsageInput): Promise<void> {
  await withOrg(pool, ctx, async (db) => {
    await db.insert(aiUsage).values({
      orgId: ctx.orgId,
      userId: ctx.userId,
      provider: input.provider.slice(0, 120),
      model: input.model.slice(0, 160),
      task: input.task.slice(0, 40),
      status: input.status,
      latencyMs: Math.max(0, Math.round(input.latencyMs)),
      inputTokens: input.inputTokens ?? null,
      outputTokens: input.outputTokens ?? null,
    });
  });
}

export async function countAiUsageToday(
  pool: Pool,
  ctx: OrgContext,
  scope: 'org' | 'user',
): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return withOrg(pool, ctx, async (db) => {
    const where = scope === 'org'
      ? and(eq(aiUsage.orgId, ctx.orgId), gte(aiUsage.createdAt, since))
      : and(eq(aiUsage.orgId, ctx.orgId), eq(aiUsage.userId, ctx.userId), gte(aiUsage.createdAt, since));
    const [row] = await db.select({ total: count() }).from(aiUsage).where(where);
    return Number(row?.total ?? 0);
  });
}

export interface AiQuotaUsed {
  platform: number;
  org: number;
  user: number;
}

export interface AiQuotaReservation {
  ok: boolean;
  reason?: 'disabled' | 'platform_limit' | 'org_limit' | 'user_limit' | 'unavailable';
  id?: string;
  expiresAt?: string;
  used?: AiQuotaUsed;
}

export interface AiQuotaSnapshot {
  enabled: boolean;
  used: AiQuotaUsed;
}

export interface AiQuotaLimits {
  org: number;
  user: number;
  platform: number;
}

/** Reserve one daily AI slot atomically. The DB function checks the platform
 * switch, platform/org/user totals, and inserts under one advisory lock. */
export async function reserveAiQuota(
  pool: Pool,
  ctx: OrgContext,
  input: AiQuotaLimits & { task: string; ttlSeconds?: number },
): Promise<AiQuotaReservation> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ result: AiQuotaReservation }>(sql`
      select public.reserve_ai_usage(
        ${ctx.orgId}::uuid,
        ${ctx.userId},
        ${input.task},
        ${input.org},
        ${input.user},
        ${input.platform},
        ${input.ttlSeconds ?? 900}
      ) as result
    `);
    return result.rows[0]?.result ?? { ok: false, reason: 'unavailable' };
  });
}

/** Finish a reservation. Both success and provider errors consume the slot;
 * a request that never reached a provider must call releaseAiQuota instead. */
export async function finishAiQuota(
  pool: Pool,
  ctx: OrgContext,
  id: string,
  outcome: {
    status: 'success' | 'error';
    provider: string;
    model: string;
    latencyMs: number;
    inputTokens?: number;
    outputTokens?: number;
  },
): Promise<boolean> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ finished: boolean }>(sql`
      select public.finish_ai_usage(
        ${id}::uuid,
        ${outcome.status},
        ${outcome.provider},
        ${outcome.model},
        ${Math.max(0, Math.round(outcome.latencyMs))},
        ${outcome.inputTokens ?? null}::integer,
        ${outcome.outputTokens ?? null}::integer
      ) as finished
    `);
    return result.rows[0]?.finished === true;
  });
}

export async function releaseAiQuota(pool: Pool, ctx: OrgContext, id: string): Promise<boolean> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ released: boolean }>(sql`
      select public.release_ai_usage(${id}::uuid) as released
    `);
    return result.rows[0]?.released === true;
  });
}

export async function getAiQuotaSnapshot(pool: Pool, ctx: OrgContext): Promise<AiQuotaSnapshot> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ snapshot: AiQuotaSnapshot }>(sql`
      select public.ai_quota_snapshot(${ctx.orgId}::uuid, ${ctx.userId}) as snapshot
    `);
    return result.rows[0]?.snapshot ?? { enabled: false, used: { platform: 0, org: 0, user: 0 } };
  });
}

export async function isAiEnabled(pool: Pool, ctx: OrgContext): Promise<boolean> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ enabled: boolean }>(sql`select public.ai_is_enabled() as enabled`);
    return result.rows[0]?.enabled !== false;
  });
}

export async function setAiEnabled(pool: Pool, ctx: OrgContext, enabled: boolean): Promise<boolean> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ enabled: boolean }>(sql`
      select public.set_ai_enabled(${enabled}, ${ctx.userId}) as enabled
    `);
    return result.rows[0]?.enabled === true;
  });
}

export async function healthCheck(pool: Pool): Promise<boolean> {
  const result = await retry(() => pool.query('select 1 as ok'), {
    attempts: 2,
    baseDelayMs: 120,
    shouldRetry: (error) => isTransientDatabaseError(error) || isNetworkError(error),
  });
  return result.rows[0]?.ok === 1;
}

export interface AiProviderConfigInput {
  providerId: string;
  enabled: boolean;
  model: string | null;
  baseUrl: string | null;
  priority: number;
}

/** Platform-level provider overrides. Always called through withUser so the
 * security-definer function can bind updated_by to the authenticated user. */
export async function listAiProviderConfigs(
  pool: Pool,
  userId: string,
): Promise<Record<string, { enabled: boolean; model: string | null; baseUrl: string | null; priority: number }>> {
  return withUser(pool, userId, async (db) => {
    const result = await db.execute<{
      provider_id: string;
      enabled: boolean;
      model: string | null;
      base_url: string | null;
      priority: number;
    }>(sql`select provider_id, enabled, model, base_url, priority from public.list_ai_provider_configs()`);
    return Object.fromEntries(result.rows.map((row) => [
      row.provider_id,
      {
        enabled: row.enabled,
        model: row.model,
        baseUrl: row.base_url,
        priority: row.priority,
      },
    ]));
  });
}

export async function setAiProviderConfig(
  pool: Pool,
  userId: string,
  input: AiProviderConfigInput,
): Promise<void> {
  await withUser(pool, userId, async (db) => {
    await db.execute(sql`
      select public.set_ai_provider_config(
        ${input.providerId},
        ${input.enabled},
        ${input.model},
        ${input.baseUrl},
        ${input.priority},
        ${userId}
      )
    `);
  });
}

export async function resetAiProviderConfig(pool: Pool, userId: string, providerId: string): Promise<void> {
  await withUser(pool, userId, async (db) => {
    await db.execute(sql`select public.delete_ai_provider_config(${providerId}, ${userId})`);
  });
}
