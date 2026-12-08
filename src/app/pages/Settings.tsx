import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bot, Building2, CreditCard, KeyRound, Save, ScrollText, ShieldCheck, Sparkles, Trash2, UserPlus, UsersRound } from 'lucide-react';
import { can, ORG_KINDS, ROLES, type OrgKind, type Role } from '../../../shared/auth/roles';
import { ApiError, apiFetch } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import type { AiUsageSnapshot, AuditEntry, Member, OrgSummary } from '../types';
import type { BillingSnapshot } from '../../../shared/billing/model';
import type { OrgOnboarding } from '../../../shared/onboarding/model';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';

const KIND_LABEL: Record<string, string> = {
  platform: 'مالك المنصة',
  school: 'مدرسة',
  center: 'سنتر',
  independent: 'مدرس مستقل',
  shared: 'حساب مشترك',
};

const ROLE_LABEL: Record<Role, string> = {
  owner: 'مالك',
  admin: 'أدمن',
  teacher: 'مدرس',
  student: 'طالب',
};

const CREATE_KINDS = ORG_KINDS.filter((kind) => kind !== 'platform');

export function SettingsPage() {
  const { token, deleteAccount } = useAuth();
  const navigate = useNavigate();
  const { org, orgs, orgId, setOrgId, refresh, platformAdmin, features } = useWorkspace();
  const [members, setMembers] = useState<Member[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [aiUsage, setAiUsage] = useState<AiUsageSnapshot | null>(null);
  const [billing, setBilling] = useState<BillingSnapshot | null>(null);
  const [onboarding, setOnboarding] = useState<OrgOnboarding | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState<Role>('teacher');
  const [orgName, setOrgName] = useState('');
  const [orgKind, setOrgKind] = useState<OrgKind>('independent');
  const [orgNameDraft, setOrgNameDraft] = useState('');
  const [orgKindDraft, setOrgKindDraft] = useState<OrgKind>('independent');
  const [busy, setBusy] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [activationCode, setActivationCode] = useState('');
  const [activationBusy, setActivationBusy] = useState(false);
  const [activationNotice, setActivationNotice] = useState<string | null>(null);

  const canManage = org ? can(org.role, 'members.manage') : false;
  const canManageOrg = org ? can(org.role, 'org.manage') : false;
  const canActivate = Boolean(org && can(org.role, 'org.manage') && features.activation_codes);
  const canAudit = org ? can(org.role, 'audit.read') : false;

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      const [memberResult, auditResult] = await Promise.all([
        canManage
          ? apiFetch<{ members: Member[] }>(`/api/orgs/${orgId}/members`, { token })
          : Promise.resolve({ members: [] as Member[] }),
        canAudit
          ? apiFetch<{ entries: AuditEntry[] }>(`/api/orgs/${orgId}/audit`, { token })
          : Promise.resolve({ entries: [] as AuditEntry[] }),
      ]);
      setMembers(memberResult.members);
      setAudit(auditResult.entries);
      // Older API deployments do not expose the quota panel; keep settings usable.
      try {
        setAiUsage(await apiFetch<AiUsageSnapshot>(`/api/orgs/${orgId}/ai/usage`, { token }));
      } catch {
        setAiUsage(null);
      }
      try {
        setBilling(await apiFetch<BillingSnapshot>(`/api/orgs/${orgId}/billing`, { token }));
      } catch {
        setBilling(null);
      }
      try {
        setOnboarding(await apiFetch<OrgOnboarding>(`/api/orgs/${orgId}/onboarding`, { token }));
      } catch {
        setOnboarding(null);
      }
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحميل إعدادات المؤسسة'));
    } finally {
      setLoading(false);
    }
  }, [orgId, token, canAudit, canManage]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void load();
  }, [load]);

  const flash = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(null), 3000);
  };

  useEffect(() => {
    if (!org) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync editable draft with the selected workspace
    setOrgNameDraft(org.name);
    setOrgKindDraft(org.kind as OrgKind);
  }, [org]);

  const saveOrg = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!orgId || !orgNameDraft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/orgs/${orgId}`, {
        method: 'PATCH',
        token,
        body: { name: orgNameDraft.trim(), kind: orgKindDraft },
      });
      await refresh();
      flash('تم حفظ بيانات المساحة');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر حفظ بيانات المساحة'));
    } finally {
      setBusy(false);
    }
  };

  const addMember = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/orgs/${orgId}/members`, {
        method: 'POST',
        token,
        body: { email: email.trim().toLowerCase(), role: newRole },
      });
      setEmail('');
      flash('تمت إضافة العضو');
      await load();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404
        ? 'لا يوجد حساب بهذا البريد بعد. اطلب من العضو إنشاء حساب أولاً، ثم أضفه.'
        : messageFromError(err, 'تعذّر إضافة العضو'));
    } finally {
      setBusy(false);
    }
  };

  const changeRole = async (member: Member, role: Role) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/orgs/${orgId}/members/${member.id}`, {
        method: 'PATCH',
        token,
        body: { role },
      });
      flash('تم تحديث الدور');
      await load();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحديث الدور'));
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (member: Member) => {
    if (!window.confirm(`إزالة ${member.email} من المؤسسة؟`)) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/orgs/${orgId}/members/${member.id}`, { method: 'DELETE', token });
      flash('تمت إزالة العضو');
      await load();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إزالة العضو'));
    } finally {
      setBusy(false);
    }
  };

  const createOrg = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!orgName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ org: OrgSummary }>('/api/orgs', {
        method: 'POST',
        token,
        body: { name: orgName.trim(), kind: orgKind },
      });
      setOrgName('');
      await refresh();
      setOrgId(result.org.id);
      flash('تم إنشاء مساحة العمل');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إنشاء مساحة العمل'));
    } finally {
      setBusy(false);
    }
  };

  const toggleAi = async () => {
    if (!aiUsage) return;
    setAiBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ enabled: boolean }>(`/api/orgs/${orgId}/ai/control`, {
        method: 'PATCH',
        token,
        body: { enabled: !aiUsage.enabled },
      });
      setAiUsage({ ...aiUsage, enabled: result.enabled });
      flash(result.enabled ? 'تم تشغيل الوكيل الذكي' : 'تم إيقاف الوكيل الذكي مؤقتاً');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تغيير حالة الوكيل'));
    } finally {
      setAiBusy(false);
    }
  };

  const removeAccount = async () => {
    setDeleteBusy(true);
    setError(null);
    try {
      await deleteAccount();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(messageFromError(err, 'تعذّر حذف الحساب'));
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading && !org) return <Splash label="جارٍ تحميل إعدادات المؤسسة…" />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><Building2 className="h-6 w-6 text-emerald-700" aria-hidden="true" />المؤسسة</h1>
        <p className="text-sm text-slate-500">الأعضاء والأدوار ومساحات العمل والتدقيق.</p>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {notice && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</div>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Building2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />{org?.name ?? 'مساحة العمل'}</h2>
            <p className="text-xs text-slate-500">
              {KIND_LABEL[org?.kind ?? ''] ?? org?.kind} · دورك: {org ? ROLE_LABEL[org.role] : '—'}
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">{members.length} عضو</span>
        </div>
        {canManageOrg && (
          <form onSubmit={saveOrg} className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_auto_auto]">
            <input
              aria-label="اسم مساحة العمل"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              value={orgNameDraft}
              onChange={(event) => setOrgNameDraft(event.target.value)}
              maxLength={120}
            />
            <select
              aria-label="نوع مساحة العمل"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={orgKindDraft}
              onChange={(event) => setOrgKindDraft(event.target.value as OrgKind)}
            >
              {CREATE_KINDS.map((kind) => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
            </select>
            <button type="submit" disabled={busy || !orgNameDraft.trim()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              <Save className="h-4 w-4" aria-hidden="true" />
              حفظ
            </button>
          </form>
        )}
      </section>

      {onboarding?.profile && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Sparkles className="h-4 w-4 text-emerald-700" aria-hidden="true" />ملف التدريس</h2>
              <p className="mt-1 text-sm text-slate-500">
                {org?.kind === 'shared' ? 'حساب مشترك' : onboarding.profile.role === 'center' ? 'سنتر أو مدرسة' : onboarding.profile.role === 'student' ? 'طالب' : 'مدرّس'}
                {onboarding.profile.subject ? ` · ${onboarding.profile.subject}` : ''}
                {onboarding.profile.grades ? ` · ${onboarding.profile.grades}` : ''}
              </p>
              {onboarding.profile.goal && <p className="mt-1 max-w-2xl text-xs leading-6 text-slate-500">{onboarding.profile.goal}</p>}
            </div>
            <Link to="/app/onboarding" className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#f3efe6]">
              تعديل المرشد
            </Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {onboarding.subjects.map((item) => (
              <span key={item.id} className="rounded-full bg-teal-50 px-3 py-1 text-xs text-teal-800">{item.name}</span>
            ))}
            {onboarding.classes.map((item) => (
              <span key={item.id} className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">{item.name}</span>
            ))}
          </div>
        </section>
      )}

      {billing?.plan && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="billing-plan">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-slate-900"><CreditCard className="h-4 w-4 text-emerald-700" aria-hidden="true" />الخطة والرصيد</h2>
              <p className="mt-1 text-sm text-slate-600">
                {billing.plan.name} · {billing.billing?.status === 'suspended' ? 'موقوف' : 'نشط'} · {billing.billing?.seats ?? 1} مقعد
              </p>
              <p className="mt-1 text-xs text-slate-500">
                رصيد الاعتمادات:{' '}
                {billing.billing?.creditBalance !== null
                  ? `${billing.billing?.creditBalance ?? 0} اعتماد`
                  : billing.plan.monthlyCredits > 0
                    ? `غير مُفعّل — ${billing.plan.monthlyCredits} اعتماد شهرياً بعد الترقية`
                    : 'لا يوجد رصيد شهري في الخطة المجانية'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                حدّ AI اليومي: {billing.usage?.aiToday ?? 0}
                {' / '}
                {aiUsage?.limits.org ?? billing.plan.aiDaily}
                {' '}
                <span className="text-slate-500">(الخطة تسمح بـ {billing.plan.aiDaily} طلباً)</span>
              </p>
              <Link to="/pricing" className="mt-2 inline-flex text-xs font-semibold text-emerald-700 hover:underline">
                الأسعار والترقية
              </Link>
            </div>
            {platformAdmin && (
              <Link to="/app/admin/billing" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
                إدارة الخطط
              </Link>
            )}
          </div>
        </section>
      )}

      {canActivate && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="activation-code">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900"><KeyRound className="h-4 w-4 text-emerald-700" aria-hidden="true" />كود التفعيل</h2>
          <p className="mt-1 text-xs leading-6 text-slate-500">
            أدخل الكود الذي سلّمه مالك المنصة لتفعيل الخطة وتمديد الفترة وإضافة الاعتمادات.
          </p>
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!activationCode.trim() || !orgId) return;
              setActivationBusy(true);
              setActivationNotice(null);
              void apiFetch<{ ok: boolean; planName?: string; days?: number; credits?: number }>(`/api/orgs/${orgId}/activate`, {
                method: 'POST',
                token,
                body: { code: activationCode },
              }).then(async (result) => {
                setActivationCode('');
                setActivationNotice(`تم تفعيل ${result.planName ?? 'الخطة'} لمدة ${result.days ?? 0} يوماً وإضافة ${result.credits ?? 0} اعتماد.`);
                setBilling(await apiFetch<BillingSnapshot>(`/api/orgs/${orgId}/billing`, { token }));
              }).catch((err: unknown) => {
                setActivationNotice(messageFromError(err, 'تعذّر تفعيل الكود'));
              }).finally(() => setActivationBusy(false));
            }}
          >
            <input
              aria-label="كود التفعيل"
              dir="ltr"
              className="min-w-56 flex-1 rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
              placeholder="SB-XXXX-XXXX-XXXX"
              value={activationCode}
              onChange={(event) => setActivationCode(event.target.value)}
            />
            <button type="submit" disabled={activationBusy || !activationCode.trim()} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {activationBusy ? 'جارٍ…' : 'تفعيل'}
            </button>
          </form>
          {activationNotice && <p className="mt-2 text-xs text-slate-600">{activationNotice}</p>}
        </section>
      )}

      {platformAdmin && (
        <section className="rounded-2xl border border-sky-200 bg-sky-50/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-slate-900"><ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />إدارة المنصة</h2>
              <p className="mt-1 text-sm text-slate-600">المزودون والموديلات والترتيب على مستوى كل المؤسسات.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/app/admin" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
                فتح إدارة المنصة
              </Link>
              <Link to="/app/admin/providers" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800">
                المزودون
              </Link>
              <Link to="/app/admin/billing" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800">
                الخطط والأرصدة
              </Link>
            </div>
          </div>
        </section>
      )}

      {aiUsage && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="ai-quota">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Bot className="h-4 w-4 text-emerald-700" aria-hidden="true" />الوكيل الذكي</h2>
              <p className="mt-1 text-sm text-slate-500">
                حدود يومية (UTC) للمستخدم والمؤسسة والمنصة. عند الوصول للحد تتوقف مكالمات الذكاء الاصطناعي فقط،
                وتبقى السبورة والحفظ شغالين.
              </p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${aiUsage.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {aiUsage.enabled ? 'مفعّل' : 'موقوف مؤقتاً'}
            </span>
          </div>

          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            {([
              ['المستخدم', aiUsage.used.user, aiUsage.limits.user],
              ['المؤسسة', aiUsage.used.org, aiUsage.limits.org],
              ['المنصة', aiUsage.used.platform, aiUsage.limits.platform],
            ] as const).map(([label, used, limit]) => (
              <div key={label} className="rounded-xl border border-slate-100 bg-[#f3efe6] px-3 py-2">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-800" dir="ltr">{used} / {limit}</dd>
              </div>
            ))}
          </dl>

          {aiUsage.canManage ? (
            <button
              type="button"
              onClick={() => void toggleAi()}
              disabled={aiBusy}
              className={`mt-4 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                aiUsage.enabled ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {aiBusy ? 'جارٍ التحديث…' : aiUsage.enabled ? 'إيقاف الوكيل مؤقتاً' : 'تشغيل الوكيل'}
            </button>
          ) : (
            <p className="mt-4 text-xs text-slate-500">الإيقاف العام متاح لمالك المنصة فقط.</p>
          )}
        </section>
      )}

      {canManage && <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><UsersRound className="h-4 w-4 text-emerald-700" aria-hidden="true" />الأعضاء</h2>
        <p className="mt-1 text-sm text-slate-500">
          {canManage ? 'أضف مدرساً أو طالباً بالبريد، وحدّد دوره.' : 'إدارة الأعضاء متاحة للمالك والأدمن فقط.'}
        </p>

        {canManage && (
          <form onSubmit={addMember} className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <input
              type="email"
              required
              aria-label="بريد العضو"
              placeholder="teacher@example.com"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <select
              aria-label="دور العضو الجديد"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={newRole}
              onChange={(event) => setNewRole(event.target.value as Role)}
            >
              {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
            </select>
            <button type="submit" disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
              <UserPlus className="h-4 w-4" aria-hidden="true" />إضافة
            </button>
          </form>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-right text-xs text-slate-500">
                <th className="px-2 py-2 font-medium">البريد</th>
                <th className="px-2 py-2 font-medium">الدور</th>
                <th className="px-2 py-2 font-medium">أضيف</th>
                {canManage && <th className="px-2 py-2" />}
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id} className="border-b border-slate-100 last:border-0">
                  <td className="px-2 py-3 text-slate-700">{member.email}</td>
                  <td className="px-2 py-3">
                    {canManage ? (
                      <select
                        aria-label={`دور ${member.email}`}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                        value={member.role}
                        disabled={busy}
                        onChange={(event) => void changeRole(member, event.target.value as Role)}
                      >
                        {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                      </select>
                    ) : (
                      <span className="text-xs text-slate-600">{ROLE_LABEL[member.role]}</span>
                    )}
                  </td>
                  <td className="px-2 py-3 text-xs text-slate-500">
                    {new Date(member.createdAt).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}
                  </td>
                  {canManage && (
                    <td className="px-2 py-3 text-left">
                      <button type="button" onClick={() => void removeMember(member)} className="text-xs text-rose-500 hover:underline">
                        إزالة
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Building2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />مساحات العمل</h2>
        <p className="mt-1 text-sm text-slate-500">بدّل بين مؤسساتك أو أنشئ مساحة جديدة.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {orgs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setOrgId(item.id)}
              className={`rounded-xl border px-3 py-2 text-sm ${
                item.id === orgId ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600 hover:bg-[#f3efe6]'
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>
        <form onSubmit={createOrg} className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <input
            required
            aria-label="اسم مساحة العمل"
            placeholder="اسم المدرسة أو السنتر"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            value={orgName}
            onChange={(event) => setOrgName(event.target.value)}
          />
          <select
            aria-label="نوع مساحة العمل"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            value={orgKind}
            onChange={(event) => setOrgKind(event.target.value as OrgKind)}
          >
            {CREATE_KINDS.map((kind) => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
          </select>
          <button type="submit" disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            إنشاء
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5" data-testid="danger-zone">
        <h2 className="flex items-center gap-2 font-semibold text-rose-800"><Trash2 className="h-4 w-4" aria-hidden="true" />حذف الحساب</h2>
        <p className="mt-1 text-sm leading-7 text-rose-700">
          يحذف هذا الإجراء بيانات حسابك ومساحات العمل التي أنت عضوها الوحيد وكل سبوراتها.
          في المساحات المشتركة يبقى محتوى المؤسسة، ويُنقل الملك إلى عضو آخر عند الحاجة،
          وتُستبدل مراجع اسمك بـ«مستخدم محذوف». لا يمكن التراجع.
        </p>
        {!showDelete ? (
          <button
            type="button"
            onClick={() => setShowDelete(true)}
            className="mt-3 rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
          >
            حذف حسابي
          </button>
        ) : (
          <div className="mt-3 flex flex-col gap-2 sm:max-w-md">
            <label className="text-sm font-medium text-rose-800" htmlFor="delete-confirm">
              اكتب «حذف» للتأكيد
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="delete-confirm"
                aria-label="تأكيد حذف الحساب"
                className="min-w-0 flex-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm"
                value={deleteText}
                onChange={(event) => setDeleteText(event.target.value)}
                disabled={deleteBusy}
              />
              <button
                type="button"
                disabled={deleteText.trim() !== 'حذف' || deleteBusy}
                onClick={() => void removeAccount()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {deleteBusy ? 'جارٍ الحذف…' : 'تأكيد الحذف'}
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => { setShowDelete(false); setDeleteText(''); }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}
      </section>

      {canAudit && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900"><ScrollText className="h-4 w-4 text-emerald-700" aria-hidden="true" />سجل التدقيق</h2>
          <p className="mt-1 text-sm text-slate-500">آخر العمليات الحساسة في المؤسسة.</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-right text-xs text-slate-500">
                  <th className="px-2 py-2 font-medium">الحدث</th>
                  <th className="px-2 py-2 font-medium">الهدف</th>
                  <th className="px-2 py-2 font-medium">التاريخ</th>
                </tr>
              </thead>
              <tbody>
                {audit.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-2 py-6 text-center text-xs text-slate-500">لا توجد عمليات بعد.</td>
                  </tr>
                )}
                {audit.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-2 py-2 font-mono text-xs text-slate-700">{entry.action}</td>
                    <td className="px-2 py-2 text-xs text-slate-500">{entry.target || '—'}</td>
                    <td className="px-2 py-2 text-xs text-slate-500">
                      {new Date(entry.createdAt).toLocaleString('ar-EG')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
