import { describe, expect, it } from 'vitest';
import { AdminBillingUpdateSchema, BillingSnapshotSchema, PlanSchema } from '../../shared/billing/model';
import { can } from '../../shared/auth/roles';

const plan = {
  id: 'school', name: 'مدرسة', priceCents: 4900, currency: 'USD', maxSeats: 30,
  aiDaily: 300, ttsDaily: 50000, pdfDaily: 100, storageBytes: 5_368_709_120,
  monthlyCredits: 5000, active: true, sortOrder: 20,
};

describe('billing contract', () => {
  it('accepts a valid plan and rejects negative limits', () => {
    expect(PlanSchema.parse(plan).id).toBe('school');
    expect(() => PlanSchema.parse({ ...plan, aiDaily: -1 })).toThrow();
    expect(() => PlanSchema.parse({ ...plan, maxSeats: 0 })).toThrow();
  });

  it('validates admin plan changes', () => {
    const valid = { planId: 'school', status: 'active', seats: 10, creditBalance: 500 };
    expect(AdminBillingUpdateSchema.parse(valid)).toMatchObject(valid);
    expect(AdminBillingUpdateSchema.parse({ ...valid, creditBalance: null }).creditBalance).toBeNull();
    expect(() => AdminBillingUpdateSchema.parse({ ...valid, seats: 0 })).toThrow();
    expect(() => AdminBillingUpdateSchema.parse({ ...valid, creditBalance: -1 })).toThrow();
    expect(() => AdminBillingUpdateSchema.parse({ ...valid, status: 'paused' })).toThrow();
  });

  it('parses a snapshot with an empty ledger', () => {
    const snapshot = BillingSnapshotSchema.parse({
      plan,
      billing: { planId: 'school', status: 'active', creditBalance: 500, seats: 10, periodStart: '2026-12-03T00:00:00.000Z', periodEnd: null },
      usage: { aiToday: 3, storageBytes: 0 },
      ledger: [],
    });
    expect(snapshot.ledger).toEqual([]);
  });

  it('limits billing visibility to owners and admins', () => {
    expect(can('owner', 'billing.read')).toBe(true);
    expect(can('admin', 'billing.read')).toBe(true);
    expect(can('teacher', 'billing.read')).toBe(false);
    expect(can('student', 'billing.read')).toBe(false);
  });
});
