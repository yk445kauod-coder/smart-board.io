import { useCallback, useEffect, useState } from 'react';
import type { AdminBillingRow, AdminBillingUpdate, Plan } from '../../../shared/billing/model';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';

interface Draft {
  planId: string;
  status: 'active' | 'suspended';
  seats: number;
  creditBalance: number | null;
}

function draftFrom(row: AdminBillingRow): Draft {
  return {
    planId: row.planId ?? 'free',
    status: row.status ?? 'active',
    seats: row.seats ?? 1,
    creditBalance: row.creditBalance,
  };
}

function planPrice(plan: Plan): string {
  if (plan.id === 'enterprise') return 'حسب الطلب';
  if (plan.priceCents === 0) return 'مجاني';
  const amount = new Intl.NumberFormat('en-EG').format(plan.priceCents / 100);
  return plan.currency === 'EGP' ? `${amount} ج.م` : `${amount} ${plan.currency}`;
}

function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function AdminBillingPage() {
  const { token } = useAuth();
  const [rows, setRows] = useState<AdminBillingRow[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<{ orgs: AdminBillingRow[]; plans: Plan[] }>('/api/admin/billing', { token });
      setRows(result.orgs);
      setPlans(result.plans);
      setDrafts(Object.fromEntries(result.orgs.map((row) => [row.orgId, draftFrom(row)])));
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحميل بيانات الفوترة'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void load();
  }, [load]);

  const update = (orgId: string, patch: Partial<Draft>) => {
    setDrafts((current) => ({
      ...current,
      [orgId]: { ...(current[orgId] ?? { planId: 'free', status: 'active', seats: 1, creditBalance: null }), ...patch },
    }));
  };

  const save = async (row: AdminBillingRow) => {
    const draft = drafts[row.orgId];
    if (!draft) return;
    setBusy(row.orgId);
    setError(null);
    try {
      const body: AdminBillingUpdate = {
        planId: draft.planId,
        status: draft.status,
        seats: draft.seats,
        creditBalance: draft.creditBalance,
        reason: 'admin_ui',
      };
      await apiFetch(`/api/admin/billing/${row.orgId}`, { method: 'PATCH', token, body });
      setNotice('تم حفظ خطة المؤسسة');
      setTimeout(() => setNotice(null), 3000);
      await load();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر حفظ خطة المؤسسة'));
    } finally {
      setBusy(null);
    }
  };

  if (loading && rows.length === 0) return <Splash label="جارٍ تحميل الفوترة…" />;

  return (
    <div className="flex flex-col gap-5" data-testid="admin-billing">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">الخطط والأرصدة</h1>
        <p className="mt-1 text-sm leading-7 text-slate-500">
          غيّر خطة المؤسسة أو أوقفها أو اضبط رصيد الاعتمادات. كل تغيير في الرصيد يُسجَّل في ledger غير قابل للتعديل.
          الرصيد الفارغ يعني «غير محدود» للمؤسسات القديمة.
        </p>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {notice && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</div>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => (
          <div key={plan.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">{plan.name}</h2>
              <span className="text-xs text-slate-500" dir="ltr">{plan.id}</span>
            </div>
            <p className="mt-1 text-lg font-bold text-slate-900">
              {planPrice(plan)}
            </p>
            <dl className="mt-2 space-y-1 text-xs text-slate-500">
              <div className="flex justify-between"><dt>مقاعد</dt><dd>{plan.maxSeats}</dd></div>
              <div className="flex justify-between"><dt>AI/يوم</dt><dd>{plan.aiDaily}</dd></div>
              <div className="flex justify-between"><dt>TTS/يوم</dt><dd>{plan.ttsDaily}</dd></div>
              <div className="flex justify-between"><dt>PDF/يوم</dt><dd>{plan.pdfDaily}</dd></div>
              <div className="flex justify-between"><dt>تخزين</dt><dd>{bytes(plan.storageBytes)}</dd></div>
              <div className="flex justify-between"><dt>اعتمادات/شهر</dt><dd>{plan.monthlyCredits}</dd></div>
            </dl>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full text-right text-sm">
          <thead className="bg-[#f3efe6] text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">المؤسسة</th>
              <th className="px-3 py-2 font-medium">الخطة</th>
              <th className="px-3 py-2 font-medium">الحالة</th>
              <th className="px-3 py-2 font-medium">مقاعد</th>
              <th className="px-3 py-2 font-medium">الرصيد</th>
              <th className="px-3 py-2 font-medium">AI اليوم</th>
              <th className="px-3 py-2 font-medium">تخزين</th>
              <th className="px-3 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const draft = drafts[row.orgId] ?? draftFrom(row);
              return (
                <tr key={row.orgId} className="border-t border-slate-100">
                  <td className="px-3 py-2">
                    <div className="font-medium text-slate-900">{row.name}</div>
                    <div className="text-[11px] text-slate-400">{row.kind}</div>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`خطة ${row.name}`}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      value={draft.planId}
                      onChange={(e) => update(row.orgId, { planId: e.target.value })}
                    >
                      {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`حالة ${row.name}`}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      value={draft.status}
                      onChange={(e) => update(row.orgId, { status: e.target.value as Draft['status'] })}
                    >
                      <option value="active">نشط</option>
                      <option value="suspended">موقوف</option>
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      aria-label={`مقاعد ${row.name}`}
                      type="number"
                      min={1}
                      max={1000}
                      className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      value={draft.seats}
                      onChange={(e) => update(row.orgId, { seats: Number(e.target.value) })}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1">
                      <input
                        aria-label={`رصيد ${row.name}`}
                        type="number"
                        min={0}
                        placeholder="غير محدود"
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        value={draft.creditBalance ?? ''}
                        onChange={(e) => update(row.orgId, { creditBalance: e.target.value === '' ? null : Number(e.target.value) })}
                      />
                      {draft.creditBalance !== null && (
                        <button type="button" className="text-[11px] text-slate-400" onClick={() => update(row.orgId, { creditBalance: null })}>
                          غير محدود
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-600">{row.aiToday}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{bytes(row.storageBytes)}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      disabled={busy === row.orgId}
                      onClick={() => void save(row)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {busy === row.orgId ? 'جارٍ…' : 'حفظ'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
