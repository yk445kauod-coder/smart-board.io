import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  ActivationCode,
  AdminPreview,
  AdminReport,
  AdminUserRow,
  FeatureFlag,
  ManualPayment,
  PlatformAuditRow,
} from '../../../shared/admin/model';
import type { AdminBillingRow, Plan } from '../../../shared/billing/model';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';

type Tab = 'overview' | 'users' | 'codes' | 'flags';

const ROLE_LABEL: Record<string, string> = {
  owner: 'مالك',
  admin: 'مدير',
  teacher: 'مدرس',
  student: 'طالب',
};


function money(cents: number): string {
  return `${new Intl.NumberFormat('en-EG', { maximumFractionDigits: 2 }).format(cents / 100)} ج.م`;
}

function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function AdminConsolePage() {
  const { token } = useAuth();
  const { platformAdmin } = useWorkspace();
  const [tab, setTab] = useState<Tab>('overview');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [codes, setCodes] = useState<ActivationCode[]>([]);
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [report, setReport] = useState<AdminReport | null>(null);
  const [payments, setPayments] = useState<ManualPayment[]>([]);
  const [audit, setAudit] = useState<PlatformAuditRow[]>([]);
  const [billing, setBilling] = useState<AdminBillingRow[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [preview, setPreview] = useState<AdminPreview | null>(null);
  const [previewOrg, setPreviewOrg] = useState('');
  const [codeDraft, setCodeDraft] = useState({ planId: 'school', days: 30, maxUses: 1 });
  const [paymentDraft, setPaymentDraft] = useState({ orgId: '', amount: '', method: 'bank_transfer', reference: '', note: '' });

  const load = useCallback(async () => {
    if (!platformAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [usersResult, codesResult, flagsResult, reportResult, billingResult] = await Promise.all([
        apiFetch<{ users: AdminUserRow[] }>('/api/admin/users', { token }),
        apiFetch<{ codes: ActivationCode[] }>('/api/admin/activation-codes', { token }),
        apiFetch<{ flags: FeatureFlag[] }>('/api/admin/flags', { token }),
        apiFetch<{ report: AdminReport; payments: ManualPayment[]; audit: PlatformAuditRow[] }>('/api/admin/reports', { token }),
        apiFetch<{ orgs: AdminBillingRow[]; plans: Plan[] }>('/api/admin/billing', { token }),
      ]);
      setUsers(usersResult.users);
      setCodes(codesResult.codes);
      setFlags(flagsResult.flags);
      setReport(reportResult.report);
      setPayments(reportResult.payments);
      setAudit(reportResult.audit);
      setBilling(billingResult.orgs);
      setPlans(billingResult.plans);
      setPaymentDraft((current) => ({ ...current, orgId: current.orgId || billingResult.orgs[0]?.orgId || '' }));
      setPreviewOrg((current) => current || billingResult.orgs[0]?.orgId || '');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحميل لوحة المنصة'));
    } finally {
      setLoading(false);
    }
  }, [platformAdmin, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void load();
  }, [load]);

  const flash = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(null), 4000);
  };

  const changeRole = async (row: AdminUserRow, role: string) => {
    setBusy(`role:${row.userId}:${row.orgId}`);
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(row.userId)}/role`, {
        method: 'PATCH',
        token,
        body: { orgId: row.orgId, role },
      });
      flash('تم تحديث الدور');
      await load();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحديث الدور'));
    } finally {
      setBusy(null);
    }
  };

  const createCode = async () => {
    setBusy('code');
    setError(null);
    try {
      const result = await apiFetch<{ code: string }>('/api/admin/activation-codes', {
        method: 'POST',
        token,
        body: { planId: codeDraft.planId, days: codeDraft.days, maxUses: codeDraft.maxUses },
      });
      setIssuedCode(result.code);
      flash('تم إنشاء الكود. انسخه الآن؛ لن يظهر مرة أخرى.');
      await load();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إنشاء الكود'));
    } finally {
      setBusy(null);
    }
  };

  const toggleFlag = async (flag: FeatureFlag) => {
    setBusy(`flag:${flag.key}`);
    setError(null);
    try {
      await apiFetch(`/api/admin/flags/${encodeURIComponent(flag.key)}`, {
        method: 'PATCH',
        token,
        body: { enabled: !flag.enabled },
      });
      flash('تم تحديث المفتاح');
      await load();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحديث المفتاح'));
    } finally {
      setBusy(null);
    }
  };

  const recordPayment = async () => {
    setBusy('payment');
    setError(null);
    try {
      await apiFetch('/api/admin/payments', {
        method: 'POST',
        token,
        body: {
          orgId: paymentDraft.orgId,
          amountCents: Math.round(Number(paymentDraft.amount) * 100),
          currency: 'EGP',
          method: paymentDraft.method,
          reference: paymentDraft.reference,
          note: paymentDraft.note,
        },
      });
      setPaymentDraft((current) => ({ ...current, amount: '', reference: '', note: '' }));
      flash('تم تسجيل الدفعة اليدوية');
      await load();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تسجيل الدفعة'));
    } finally {
      setBusy(null);
    }
  };

  const openPreview = async () => {
    if (!previewOrg) return;
    setBusy('preview');
    setError(null);
    try {
      const result = await apiFetch<{ preview: AdminPreview }>(`/api/admin/orgs/${previewOrg}/preview`, {
        method: 'POST',
        token,
      });
      setPreview(result.preview);
      flash('تم تسجيل المعاينة في سجل المنصة');
    } catch (err) {
      setError(messageFromError(err, 'تعذّرت معاينة المؤسسة'));
    } finally {
      setBusy(null);
    }
  };

  const orgOptions = useMemo(() => {
    const seen = new Set<string>();
    return billing.filter((row) => {
      if (seen.has(row.orgId)) return false;
      seen.add(row.orgId);
      return true;
    });
  }, [billing]);

  if (!platformAdmin) {
    return <ErrorNote>هذه الصفحة لمالك المنصة فقط.</ErrorNote>;
  }
  if (loading) return <Splash label="جارٍ تحميل لوحة المنصة…" />;

  return (
    <div className="flex flex-col gap-5" data-testid="admin-console">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">إدارة المنصة</h1>
          <p className="mt-1 text-sm leading-7 text-slate-500">
            المؤسسات والمستخدمون والأدوار، أكواد التفعيل، الدفع اليدوي، المفاتيح، والتقارير.
            كل إجراء إداري يُسجَّل في <code dir="ltr">platform_audit</code>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link className="rounded-lg border border-slate-200 bg-white px-3 py-2" to="/app/admin/billing">الخطط والأرصدة</Link>
          <Link className="rounded-lg border border-slate-200 bg-white px-3 py-2" to="/app/admin/providers">المزودون</Link>
        </div>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {notice && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</div>}
      {issuedCode && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">كود التفعيل الجديد (يظهر مرة واحدة)</p>
          <code dir="ltr" className="mt-2 block select-all rounded-lg bg-white px-3 py-2 text-lg font-bold tracking-wider">{issuedCode}</code>
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="أقسام إدارة المنصة">
        {([
          ['overview', 'نظرة عامة'],
          ['users', 'المستخدمون والأدوار'],
          ['codes', 'أكواد التفعيل'],
          ['flags', 'المفاتيح'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === key ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && report && (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['المؤسسات', report.orgs],
              ['نشطة', report.activeOrgs],
              ['موقوفة', report.suspendedOrgs],
              ['إيراد شهري متكرر', money(report.mrrCents)],
              ['AI اليوم', report.aiToday],
              ['التخزين', bytes(report.storageBytes)],
              ['اعتمادات قائمة', report.creditsOutstanding],
              ['مدفوعات يدوية', money(report.manualPaymentsCents)],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="font-semibold text-slate-900">توزيع الخطط</h2>
            <div className="mt-2 flex flex-wrap gap-2 text-sm">
              {Object.entries(report.plans).map(([plan, count]) => (
                <span key={plan} className="rounded-full bg-slate-100 px-3 py-1">{plan}: {count}</span>
              ))}
              {Object.keys(report.plans).length === 0 && <span className="text-slate-400">لا توجد خطط بعد.</span>}
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <h2 className="font-semibold text-slate-900">معاينة مؤسسة (قراءة فقط)</h2>
              <p className="mt-1 text-xs leading-6 text-slate-500">
                تُسجَّل كل معاينة في سجل المنصة. لا تمنح جلسة دخول بديلة ولا تسمح بالتعديل.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <select aria-label="مؤسسة المعاينة" className="min-w-40 flex-1 rounded-lg border border-slate-200 px-2 py-2 text-sm" value={previewOrg} onChange={(e) => setPreviewOrg(e.target.value)}>
                  {orgOptions.map((row) => <option key={row.orgId} value={row.orgId}>{row.name}</option>)}
                </select>
                <button type="button" onClick={() => void openPreview()} disabled={busy === 'preview' || !previewOrg} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                  {busy === 'preview' ? 'جارٍ…' : 'معاينة'}
                </button>
              </div>
              {preview && (
                <div className="mt-3 rounded-xl bg-[#f3efe6] p-3 text-sm" data-testid="admin-preview">
                  <p className="font-semibold text-slate-900">{preview.org.name}</p>
                  <p className="mt-1 text-xs text-slate-500">أعضاء {preview.counts.members} · مشاريع {preview.counts.projects} · سبورات {preview.counts.boards}</p>
                  <p className="mt-1 text-xs text-slate-500">الخطة {preview.billing?.planId ?? '—'} · الحالة {preview.billing?.status ?? '—'}</p>
                  {preview.recentAudit.slice(0, 3).map((entry) => (
                    <p key={`${entry.action}-${entry.createdAt}`} className="mt-1 text-[11px] text-slate-400" dir="ltr">{entry.action} · {entry.actor}</p>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <h2 className="font-semibold text-slate-900">تسجيل دفعة يدوية</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <select aria-label="مؤسسة الدفعة" className="rounded-lg border border-slate-200 px-2 py-2 text-sm" value={paymentDraft.orgId} onChange={(e) => setPaymentDraft((d) => ({ ...d, orgId: e.target.value }))}>
                  {orgOptions.map((row) => <option key={row.orgId} value={row.orgId}>{row.name}</option>)}
                </select>
                <input aria-label="مبلغ الدفعة" inputMode="decimal" placeholder="المبلغ بالجنيه" className="rounded-lg border border-slate-200 px-2 py-2 text-sm" value={paymentDraft.amount} onChange={(e) => setPaymentDraft((d) => ({ ...d, amount: e.target.value }))} />
                <input aria-label="طريقة الدفع" placeholder="طريقة الدفع" className="rounded-lg border border-slate-200 px-2 py-2 text-sm" value={paymentDraft.method} onChange={(e) => setPaymentDraft((d) => ({ ...d, method: e.target.value }))} />
                <input aria-label="مرجع الدفعة" placeholder="مرجع" className="rounded-lg border border-slate-200 px-2 py-2 text-sm" value={paymentDraft.reference} onChange={(e) => setPaymentDraft((d) => ({ ...d, reference: e.target.value }))} />
                <input aria-label="ملاحظة الدفعة" placeholder="ملاحظة" className="rounded-lg border border-slate-200 px-2 py-2 text-sm sm:col-span-2" value={paymentDraft.note} onChange={(e) => setPaymentDraft((d) => ({ ...d, note: e.target.value }))} />
              </div>
              <button type="button" onClick={() => void recordPayment()} disabled={busy === 'payment' || !paymentDraft.orgId || !paymentDraft.amount} className="mt-3 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {busy === 'payment' ? 'جارٍ…' : 'تسجيل الدفعة'}
              </button>
              {payments.length > 0 && (
                <div className="mt-3 space-y-1 text-xs text-slate-500">
                  {payments.slice(0, 4).map((payment) => (
                    <p key={payment.id}>{payment.orgName} · {money(payment.amountCents)} · {payment.method}</p>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="font-semibold text-slate-900">سجل إجراءات المنصة</h2>
            <div className="mt-2 space-y-1 text-xs text-slate-500">
              {audit.slice(0, 10).map((entry) => (
                <p key={entry.id} dir="ltr">{entry.createdAt.slice(0, 19)} · {entry.action} · {entry.target}</p>
              ))}
              {audit.length === 0 && <p>لا توجد إجراءات بعد.</p>}
            </div>
          </section>
        </div>
      )}

      {tab === 'users' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-full text-right text-sm">
            <thead className="bg-[#f3efe6] text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">البريد</th>
                <th className="px-3 py-2 font-medium">المؤسسة</th>
                <th className="px-3 py-2 font-medium">الدور</th>
                <th className="px-3 py-2 font-medium">انضم</th>
              </tr>
            </thead>
            <tbody>
              {users.map((row) => (
                <tr key={`${row.userId}:${row.orgId}`} className="border-t border-slate-100">
                  <td className="px-3 py-2" dir="ltr">{row.email}</td>
                  <td className="px-3 py-2">{row.orgName}</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`دور ${row.email} في ${row.orgName}`}
                      className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      value={row.role}
                      disabled={busy === `role:${row.userId}:${row.orgId}`}
                      onChange={(e) => void changeRole(row, e.target.value)}
                    >
                      {Object.entries(ROLE_LABEL).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-400">{row.joinedAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'codes' && (
        <div className="flex flex-col gap-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="font-semibold text-slate-900">إنشاء كود تفعيل</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <select aria-label="خطة الكود" className="rounded-lg border border-slate-200 px-2 py-2 text-sm" value={codeDraft.planId} onChange={(e) => setCodeDraft((d) => ({ ...d, planId: e.target.value }))}>
                {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
              </select>
              <input aria-label="أيام الكود" type="number" min={1} max={3650} className="rounded-lg border border-slate-200 px-2 py-2 text-sm" value={codeDraft.days} onChange={(e) => setCodeDraft((d) => ({ ...d, days: Number(e.target.value) }))} />
              <input aria-label="حد استخدامات الكود" type="number" min={1} max={10000} className="rounded-lg border border-slate-200 px-2 py-2 text-sm" value={codeDraft.maxUses} onChange={(e) => setCodeDraft((d) => ({ ...d, maxUses: Number(e.target.value) }))} />
            </div>
            <button type="button" onClick={() => void createCode()} disabled={busy === 'code'} className="mt-3 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {busy === 'code' ? 'جارٍ…' : 'إنشاء الكود'}
            </button>
          </section>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="min-w-full text-right text-sm">
              <thead className="bg-[#f3efe6] text-xs text-slate-500">
                <tr><th className="px-3 py-2">آخر 4</th><th className="px-3 py-2">الخطة</th><th className="px-3 py-2">الأيام</th><th className="px-3 py-2">الاستخدام</th><th className="px-3 py-2">الحالة</th></tr>
              </thead>
              <tbody>
                {codes.map((code) => (
                  <tr key={code.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-mono" dir="ltr">••••{code.hint}</td>
                    <td className="px-3 py-2">{code.planName}</td>
                    <td className="px-3 py-2">{code.days}</td>
                    <td className="px-3 py-2">{code.uses}/{code.maxUses}</td>
                    <td className="px-3 py-2 text-xs text-slate-500">{code.active ? 'نشط' : 'موقوف'} · {code.redemptions} مؤسسة</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'flags' && (
        <div className="flex flex-col gap-2">
          {flags.map((flag) => (
            <div key={flag.key} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
              <div>
                <p className="font-mono text-sm text-slate-900" dir="ltr">{flag.key}</p>
                <p className="text-xs text-slate-500">{flag.description}</p>
              </div>
              <button type="button" onClick={() => void toggleFlag(flag)} disabled={busy === `flag:${flag.key}`} className={`rounded-full px-3 py-1 text-xs font-semibold ${flag.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                {flag.enabled ? 'مفعّل' : 'موقوف'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
