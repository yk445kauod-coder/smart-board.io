import { z } from 'zod';
import { ROLES } from '../auth/roles';
import { BILLING_STATUSES } from '../billing/model';

export const AdminUserRowSchema = z.object({
  userId: z.string(),
  email: z.string(),
  orgId: z.string().uuid(),
  orgName: z.string(),
  role: z.enum(ROLES),
  joinedAt: z.string(),
});
export type AdminUserRow = z.infer<typeof AdminUserRowSchema>;

export const AdminRoleUpdateSchema = z.object({
  orgId: z.string().uuid(),
  role: z.enum(ROLES),
});
export type AdminRoleUpdate = z.infer<typeof AdminRoleUpdateSchema>;

export const ActivationCodeCreateSchema = z.object({
  planId: z.string().min(1).max(40),
  days: z.number().int().min(1).max(3650).default(30),
  maxUses: z.number().int().min(1).max(10_000).default(1),
  expiresAt: z.string().datetime().nullable().optional(),
});
export type ActivationCodeCreate = z.infer<typeof ActivationCodeCreateSchema>;

export const ActivationCodeSchema = z.object({
  id: z.string().uuid(),
  hint: z.string(),
  planId: z.string(),
  planName: z.string(),
  days: z.number().int(),
  maxUses: z.number().int(),
  uses: z.number().int(),
  expiresAt: z.string().nullable(),
  active: z.boolean(),
  createdAt: z.string(),
  redemptions: z.number().int(),
});
export type ActivationCode = z.infer<typeof ActivationCodeSchema>;

export const ActivationRedeemSchema = z.object({
  code: z.string().trim().min(8).max(80),
});
export type ActivationRedeem = z.infer<typeof ActivationRedeemSchema>;

export const ActivationRedeemResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
  planId: z.string().optional(),
  planName: z.string().optional(),
  days: z.number().int().optional(),
  credits: z.number().int().optional(),
  periodEnd: z.string().nullable().optional(),
});
export type ActivationRedeemResult = z.infer<typeof ActivationRedeemResultSchema>;

export const FeatureFlagSchema = z.object({
  key: z.string(),
  enabled: z.boolean(),
  description: z.string(),
  updatedBy: z.string().nullable(),
  updatedAt: z.string(),
});
export type FeatureFlag = z.infer<typeof FeatureFlagSchema>;

export const FeatureFlagUpdateSchema = z.object({ enabled: z.boolean() });

export const ManualPaymentCreateSchema = z.object({
  orgId: z.string().uuid(),
  amountCents: z.number().int().min(1).max(100_000_000),
  currency: z.string().trim().length(3).default('USD'),
  method: z.string().trim().min(1).max(40),
  reference: z.string().trim().max(120).default(''),
  note: z.string().trim().max(500).default(''),
});
export type ManualPaymentCreate = z.infer<typeof ManualPaymentCreateSchema>;

export const ManualPaymentSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  orgName: z.string(),
  amountCents: z.number().int(),
  currency: z.string(),
  method: z.string(),
  reference: z.string(),
  note: z.string(),
  createdAt: z.string(),
});
export type ManualPayment = z.infer<typeof ManualPaymentSchema>;

export const AdminReportSchema = z.object({
  orgs: z.number().int(),
  activeOrgs: z.number().int(),
  suspendedOrgs: z.number().int(),
  plans: z.record(z.string(), z.number().int()),
  mrrCents: z.number(),
  aiToday: z.number().int(),
  storageBytes: z.number(),
  creditsOutstanding: z.number(),
  manualPaymentsCents: z.number(),
  activationRedemptions: z.number().int(),
  platformActions: z.number().int(),
});
export type AdminReport = z.infer<typeof AdminReportSchema>;

export const AdminPreviewSchema = z.object({
  org: z.object({ id: z.string().uuid(), name: z.string(), kind: z.string(), createdAt: z.string() }),
  billing: z.object({
    planId: z.string(),
    status: z.enum(BILLING_STATUSES),
    seats: z.number().int(),
    creditBalance: z.number().int().nullable(),
    periodEnd: z.string().nullable(),
  }).nullable(),
  counts: z.object({ members: z.number().int(), projects: z.number().int(), boards: z.number().int() }),
  recentAudit: z.array(z.object({
    action: z.string(),
    actor: z.string(),
    target: z.string(),
    createdAt: z.string(),
  })),
});
export type AdminPreview = z.infer<typeof AdminPreviewSchema>;

export const PlatformAuditRowSchema = z.object({
  id: z.string().uuid(),
  actor: z.string(),
  action: z.string(),
  target: z.string(),
  meta: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});
export type PlatformAuditRow = z.infer<typeof PlatformAuditRowSchema>;

export const DEFAULT_FEATURES = {
  atlas: true,
  science_lab: true,
  activation_codes: true,
  admin_impersonation: true,
} as const;
export type FeatureKey = keyof typeof DEFAULT_FEATURES;
export type FeatureMap = Record<string, boolean>;
