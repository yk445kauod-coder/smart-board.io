import { z } from 'zod';

export const BILLING_STATUSES = ['active', 'suspended'] as const;
export type BillingStatus = (typeof BILLING_STATUSES)[number];

export const PlanSchema = z.object({
  id: z.string(),
  name: z.string(),
  priceCents: z.number().int().nonnegative(),
  currency: z.string(),
  maxSeats: z.number().int().positive(),
  aiDaily: z.number().int().nonnegative(),
  ttsDaily: z.number().int().nonnegative(),
  pdfDaily: z.number().int().nonnegative(),
  storageBytes: z.number().int().nonnegative(),
  monthlyCredits: z.number().int().nonnegative(),
  active: z.boolean(),
  sortOrder: z.number().int(),
});
export type Plan = z.infer<typeof PlanSchema>;

export const LedgerEntrySchema = z.object({
  id: z.string(),
  delta: z.number().int(),
  reason: z.string(),
  ref: z.string().nullable(),
  balanceAfter: z.number().int().nullable(),
  createdBy: z.string().nullable(),
  createdAt: z.string(),
});
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;

export const BillingSnapshotSchema = z.object({
  plan: PlanSchema.nullable(),
  billing: z.object({
    planId: z.string(),
    status: z.enum(BILLING_STATUSES),
    creditBalance: z.number().int().nullable(),
    seats: z.number().int(),
    periodStart: z.string(),
    periodEnd: z.string().nullable(),
  }).nullable(),
  usage: z.object({
    aiToday: z.number().int().nonnegative(),
    storageBytes: z.number().int().nonnegative(),
  }).nullable(),
  ledger: z.array(LedgerEntrySchema),
});
export type BillingSnapshot = z.infer<typeof BillingSnapshotSchema>;

export const AdminBillingRowSchema = z.object({
  orgId: z.string().uuid(),
  name: z.string(),
  kind: z.string(),
  planId: z.string().nullable(),
  status: z.enum(BILLING_STATUSES).nullable(),
  creditBalance: z.number().int().nullable(),
  seats: z.number().int().nullable(),
  aiToday: z.number().int().nonnegative(),
  storageBytes: z.number().int().nonnegative(),
  createdAt: z.string(),
});
export type AdminBillingRow = z.infer<typeof AdminBillingRowSchema>;

export const AdminBillingUpdateSchema = z.object({
  planId: z.string().min(1).max(40),
  status: z.enum(BILLING_STATUSES),
  seats: z.number().int().min(1).max(1000),
  creditBalance: z.number().int().min(0).max(10_000_000).nullable(),
  reason: z.string().trim().min(1).max(80).optional(),
});
export type AdminBillingUpdate = z.infer<typeof AdminBillingUpdateSchema>;
