import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, GraduationCap, UserRound, UsersRound, type LucideIcon } from 'lucide-react';
import { emptyDoc } from '../../../shared/board/model';
import { can, type OrgKind } from '../../../shared/auth/roles';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';
import type { BoardSummary, Project } from '../types';
import type { OrgOnboarding, OnboardingRole } from '../../../shared/onboarding/model';

type RoleChoice = OnboardingRole | 'shared';

const ROLE_CARDS: Array<{ id: RoleChoice; title: string; body: string; icon: LucideIcon }> = [
  { id: 'teacher', title: 'مدرّس مستقل', body: 'مساحة شخصية، موادك، صفوفك، وسبورة لكل درس.', icon: UserRound },
  { id: 'center', title: 'سنتر أو مدرسة', body: 'مساحة مشتركة لكل المدرسين والمواد والصفوف.', icon: Building2 },
  { id: 'shared', title: 'حساب مشترك', body: 'مساحة بين مدرسين قليلين، بدعوات وأدوار منفصلة. تحتاج خطة بمقعدين أو أكثر.', icon: UsersRound },
  { id: 'student', title: 'طالب', body: 'مرشد يذاكر معك، وسبورة تشرح خطوة بخطوة.', icon: GraduationCap },
];

/** The profile role stays pedagogical; the workspace kind captures "shared". */
const PROFILE_ROLE: Record<RoleChoice, OnboardingRole> = {
  teacher: 'teacher',
  center: 'center',
  shared: 'teacher',
  student: 'student',
};

const WORKSPACE_KIND: Partial<Record<RoleChoice, OrgKind>> = {
  center: 'center',
  shared: 'shared',
};

const GUIDES: Record<RoleChoice, Array<{ title: string; body: string }>> = {
  teacher: [
    { title: '١. جهّز مساحتك', body: 'اختر المادة والصفوف، ثم أنشئ مشروعاً أولاً. كل مشروع يحتوي سبورات متعددة.' },
    { title: '٢. ارفع موادك', body: 'من الملفات أو PDF Lab. الوكيل يقرأ النص ويبني منه الدرس والتمارين.' },
    { title: '٣. علّم بالوكيل', body: 'اكتب الموضوع والمدة، أو اطلب بحثاً. عدّل ما رسمه بالقلم ثم شارك رابط Live.' },
  ],
  center: [
    { title: '١. سمِّ مساحتك', body: 'المساحة تجمع المدرسين والمواد والصفوف. أنشئ مشروعاً لكل مادة أو فصل.' },
    { title: '٢. أضف المدرسين', body: 'من «المؤسسة» أضف بريد المدرس ودوره. كل مدرس يرى سبوراته وسبورات مساحته فقط.' },
    { title: '٣. اضبط الصفوف والمواد', body: 'سجّل الصفوف والمواد في وصف المشاريع، ثم وزّع المدرسين على مشاريعهم.' },
  ],
  shared: [
    { title: '١. اتفقوا على المساحة', body: 'مساحة واحدة لمدرسين قليلين، مع ملكية واضحة ودعوات بدل مشاركة كلمة المرور.' },
    { title: '٢. وزّعوا الأدوار', body: 'مالك المساحة يضيف بقية المدرسين من «المؤسسة»، وكل مدرس يرى مشاريعه وسبوراته.' },
    { title: '٣. ابدأوا من قالب', body: 'أنشئ مشروعاً مشتركاً، ثم انسخوا منه سبورة لكل درس حتى لا تختلط المواد.' },
  ],
  student: [
    { title: '١. افتح الدرس', body: 'افتح رابط الدرس الذي شاركه مدرسك. العرض للقراءة فقط، وكل ما يكتبه المدرس يظهر لك.' },
    { title: '٢. اسأل الوكيل', body: 'في سبورتك الخاصة اكتب «ذاكر لي درس …» أو ارفع كتاب PDF إذا لم يجد الوكيل معلومات كافية.' },
    { title: '٣. شارك في الحصة', body: 'ارفع يدك، أرسل سؤالاً كتابياً أو صوتياً للمدرس الحقيقي. الوكيل لا يرد مكان المدرس.' },
  ],
};

function storageKey(orgId: string) {
  return `smartboard:onboarding:${orgId}`;
}

export function OnboardingPage() {
  const { token } = useAuth();
  const { org, orgs, orgId, loading, refresh } = useWorkspace();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [role, setRole] = useState<RoleChoice>('teacher');
  const [subject, setSubject] = useState('');
  const [grades, setGrades] = useState('');
  const [goal, setGoal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ project: Project; board: BoardSummary } | null>(null);
  const [saved, setSaved] = useState(false);
  const canCreate = org ? can(org.role, 'project.write') : false;
  const canManageOrg = org ? can(org.role, 'org.manage') : false;
  const guide = GUIDES[role];
  const roleTitle = useMemo(() => ROLE_CARDS.find((item) => item.id === role)?.title ?? '', [role]);

  useEffect(() => {
    if (!orgId || !token) return;
    let cancelled = false;
    void apiFetch<OrgOnboarding>(`/api/orgs/${orgId}/onboarding`, { token })
      .then((data) => {
        if (cancelled || !data.profile) return;
        setRole(data.profile.role === 'teacher' && org?.kind === 'shared' ? 'shared' : data.profile.role);
        setSubject(data.profile.subject);
        setGrades(data.profile.grades);
        setGoal(data.profile.goal);
        setSaved(true);
      })
      .catch(() => { /* an older API deployment must not block onboarding */ });
    return () => { cancelled = true; };
  }, [orgId, token, org?.kind]);

  const finish = async (skip = false) => {
    if (orgId) localStorage.setItem(storageKey(orgId), JSON.stringify({ role, subject, grades, goal, skipped: skip, at: Date.now() }));
    if (!orgId || !token || !canCreate) return;
    try {
      await apiFetch(`/api/orgs/${orgId}/onboarding`, {
        method: 'PUT',
        token,
        body: { role: PROFILE_ROLE[role], subject, grades, goal, skipped: skip },
      });
    } catch {
      // The local draft already exists; an older API must not strand the user here.
    }
    const kind = WORKSPACE_KIND[role];
    if (canManageOrg && kind && org?.kind !== kind) {
      try {
        await apiFetch(`/api/orgs/${orgId}`, { method: 'PATCH', token, body: { kind } });
        await refresh();
      } catch { /* keep the existing workspace kind */ }
    }
    setSaved(true);
  };

  const createWorkspace = async () => {
    if (!orgId || !token || !canCreate || role === 'student') {
      await finish();
      setStep(3);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const existing = await apiFetch<{ projects: Project[] }>(`/api/orgs/${orgId}/projects`, { token });
      const title = subject.trim() ? `${subject.trim()} — ${grades.trim() || 'مساحتي'}` : (role === 'center' ? 'مساحة المؤسسة' : role === 'shared' ? 'مساحة مشتركة' : 'دروسي');
      const project = existing.projects.find((item) => item.title === title)
        ?? (await apiFetch<{ project: Project }>(`/api/orgs/${orgId}/projects`, {
          method: 'POST', token, body: { title, description: goal.trim() || `${roleTitle} · ${grades.trim() || 'كل الصفوف'}` },
        })).project;
      const boards = await apiFetch<{ boards: BoardSummary[] }>(`/api/orgs/${orgId}/projects/${project.id}/boards`, { token });
      const board = boards.boards[0]
        ?? (await apiFetch<{ board: BoardSummary }>(`/api/orgs/${orgId}/boards`, {
          method: 'POST', token, body: { projectId: project.id, title: 'سبورة الترحيب', doc: emptyDoc('سبورة الترحيب') },
        })).board;
      setCreated({ project, board });
      await finish();
      setStep(3);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تجهيز مساحة العمل'));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !org) return <Splash label="جارٍ تجهيز المرشد…" />;
  if (!org) {
    return <div className="mx-auto max-w-xl p-6"><ErrorNote>لا توجد مساحة عمل بعد. أعد تسجيل الدخول أو أنشئ مساحة من الإعدادات.</ErrorNote></div>;
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 pb-10">
      <header className="overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-l from-emerald-600 via-teal-700 to-slate-900 p-6 text-white shadow-elev-3 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-emerald-200">مرشد TAB</p>
            <h1 className="mt-2 text-2xl font-black sm:text-3xl">أهلاً بك في {org.name}</h1>
            <p className="mt-2 max-w-xl text-sm leading-7 text-emerald-50/90">ثلاث دقائق ترتّب مساحتك: الدور، المادة والصفوف، ثم أول سبورة. يمكنك تخطي أي خطوة.</p>
          </div>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-emerald-100">الخطوة {step} من 3</span>
        </div>
        <div className="mt-5 flex gap-2" aria-hidden="true">
          {[1, 2, 3].map((value) => <span key={value} className={`h-1.5 flex-1 rounded-full ${value <= step ? 'bg-emerald-300' : 'bg-white/20'}`} />)}
        </div>
      </header>

      {error && <ErrorNote>{error}</ErrorNote>}

      {step === 1 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">اختر دورك</h2>
          <p className="mt-1 text-sm text-slate-500">نضبط التجربة حسب دورك. يمكنك تغييرها لاحقاً.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {ROLE_CARDS.map((card) => (
              <button key={card.id} type="button" onClick={() => setRole(card.id)} className={`rounded-2xl border p-4 text-right transition ${role === card.id ? 'border-emerald-500 bg-emerald-50 shadow-sm' : 'border-slate-200 hover:border-emerald-200 hover:bg-[#f3efe6]'}`} aria-pressed={role === card.id}>
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-emerald-700 ring-1 ring-emerald-100">
                  <card.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="mt-3 block font-bold text-slate-900">{card.title}</span>
                <span className="mt-1 block text-xs leading-6 text-slate-500">{card.body}</span>
              </button>
            ))}
          </div>
          {orgs.length > 1 && <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">لديك أكثر من مساحة عمل. المرشد يخص المساحة المختارة الآن: {org.name}.</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => { void finish(true).then(() => navigate('/app/projects')).catch((err: unknown) => setError(messageFromError(err, 'تعذّر حفظ إعدادات المرشد'))); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-600">تخطي المرشد</button>
            <button type="button" onClick={() => setStep(2)} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white">التالي</button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">{role === 'student' ? 'ما الذي تريد مذاكرته؟' : role === 'shared' ? 'اتفقوا على مادتكم وصفوفكم' : 'جهّز مادتك وصفوفك'}</h2>
          <p className="mt-1 text-sm text-slate-500">{role === 'student' ? 'نستخدمها لاقتراح درس البداية فقط. لا نطلب بيانات شخصية إضافية.' : 'تُحفظ في مساحة العمل وتظهر للمدرس أو إدارة السنتر.'}</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              {role === 'student' ? 'المادة' : 'المادة الأساسية'}
              <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder={role === 'student' ? 'مثال: علوم' : 'مثال: رياضيات'} className="rounded-xl border border-slate-200 px-3 py-2.5" maxLength={80} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              {role === 'student' ? 'الصف' : 'الصفوف'}
              <input value={grades} onChange={(event) => setGrades(event.target.value)} placeholder="مثال: الخامس الابتدائي" className="rounded-xl border border-slate-200 px-3 py-2.5" maxLength={120} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700 sm:col-span-2">
              {role === 'student' ? 'الدرس أو السؤال' : 'هدف المساحة'}
              <textarea value={goal} onChange={(event) => setGoal(event.target.value)} placeholder={role === 'student' ? 'مثال: عايز أفهم دورة الماء' : 'مثال: دروس العلوم للصف الخامس، مع PDF وتمارين'} className="min-h-24 rounded-xl border border-slate-200 px-3 py-2.5" maxLength={600} />
            </label>
          </div>
          {role !== 'student' && !canCreate && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">دورك الحالي لا يسمح بإنشاء مشروع. يمكنك إكمال المرشد ثم الطلب من مالك المساحة إضافتك كمدرس.</p>}
          <div className="mt-5 flex flex-wrap justify-between gap-2">
            <button type="button" onClick={() => setStep(1)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-600">رجوع</button>
            <button type="button" onClick={() => void createWorkspace()} disabled={busy} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'جارٍ التجهيز…' : role === 'student' ? 'التالي' : 'أنشئ مساحتي'}</button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">دليلك السريع</h2>
              <p className="mt-1 text-sm text-slate-500">{roleTitle} · {subject || 'بدون مادة'} · {grades || 'كل الصفوف'}</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{saved ? 'محفوظ في مساحة العمل' : 'جاهز'}</span>
          </div>
          <ol className="mt-5 grid gap-3 md:grid-cols-3">
            {guide.map((item) => (
              <li key={item.title} className="rounded-2xl border border-slate-100 bg-[#f3efe6] p-4">
                <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-xs leading-6 text-slate-500">{item.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap gap-2">
            {created ? (
              <button type="button" onClick={() => navigate('/app/studio')} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white">افتح الاستوديو</button>
            ) : role === 'student' ? (
              <button type="button" onClick={() => navigate('/app/studio')} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white">افتح الاستوديو وذاكر</button>
            ) : (
              <button type="button" onClick={() => navigate('/app/studio')} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white">افتح الاستوديو</button>
            )}
            <Link to="/app/files" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700">ارفع موادك</Link>
            {role === 'center' && <Link to="/app/settings" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700">أضف المدرسين</Link>}
            {role === 'student' && (
              <>
                <Link to="/app/projects" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700">افتح درساً مشتركاً</Link>
                <Link to="/app/study" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-700">سبورتي</Link>
              </>
            )}
          </div>
          <p className="mt-4 text-[11px] leading-5 text-slate-400">هذا المرشد إرشادي فقط. الوكيل لا يستبدل المدرس، ولا يشارك بيانات الطالب خارج مساحة المؤسسة.</p>
        </section>
      )}
    </div>
  );
}
