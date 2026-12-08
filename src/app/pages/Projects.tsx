import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, FolderKanban, FolderOpen, Plus, Search, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { can } from '../../../shared/auth/roles';
import type { Project } from '../types';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';

export function ProjectsPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const { orgId, org, platformAdmin } = useWorkspace();
  const canCreate = org ? can(org.role, 'project.write') : false;
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'updated' | 'created' | 'title'>('updated');

  const visibleProjects = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('ar');
    const filtered = needle
      ? projects.filter((project) =>
          `${project.title} ${project.description}`.toLocaleLowerCase('ar').includes(needle),
        )
      : projects;
    return [...filtered].sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title, 'ar');
      const key = sort === 'created' ? 'createdAt' : 'updatedAt';
      return new Date(b[key]).getTime() - new Date(a[key]).getTime();
    });
  }, [projects, query, sort]);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<{ projects: Project[] }>(`/api/orgs/${orgId}/projects`, { token });
      setProjects(result.projects);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحميل المشاريع'));
    } finally {
      setLoading(false);
    }
  }, [orgId, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void load();
  }, [load]);

  useEffect(() => {
    if (loading || !orgId || projects.length > 0 || !platformAdmin) return;
    navigate('/app/admin', { replace: true });
  }, [loading, orgId, projects.length, navigate, platformAdmin]);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/orgs/${orgId}/projects`, {
        method: 'POST',
        token,
        body: { title: title.trim(), description: description.trim() },
      });
      setTitle('');
      setDescription('');
      setCreating(false);
      await load();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إنشاء المشروع'));
    } finally {
      setBusy(false);
    }
  };

  if (loading && projects.length === 0) return <Splash label="جارٍ تحميل المشاريع…" />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><FolderKanban className="h-6 w-6 text-emerald-700" aria-hidden="true" />المشاريع</h1>
          <p className="text-sm text-slate-500">نظّم دروسك في مشاريع، وداخل كل مشروع سبورات متعددة.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setCreating((value) => !value)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {creating ? 'إلغاء' : <><Plus className="h-4 w-4" aria-hidden="true" />مشروع جديد</>}
          </button>
        )}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      <Link
        to="/app/studio"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-gradient-to-l from-amber-50 via-white to-teal-50 p-4 transition hover:border-amber-300"
      >
        <div>
          <p className="flex items-center gap-2 font-semibold text-slate-900"><Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />استوديو TAB</p>
          <p className="mt-1 text-xs leading-6 text-slate-500">افتح السبورة الأصلية والوكيل الذي يرسم ويشرح خطوة بخطوة.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">افتح الاستوديو <ArrowLeft className="h-4 w-4" aria-hidden="true" /></span>
      </Link>

      {!loading && orgId && canCreate && !localStorage.getItem(`smartboard:onboarding:${orgId}`) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-200 bg-gradient-to-l from-cyan-50 to-white p-4">
          <div>
            <p className="flex items-center gap-2 font-semibold text-slate-900"><Sparkles className="h-4 w-4 text-cyan-600" aria-hidden="true" />مرشدك جاهز في ٣ دقائق</p>
            <p className="mt-1 text-xs leading-6 text-slate-500">اختر دورك، مادتك وصفوفك، وسنجهّز أول مشروع وسبورة باسمك.</p>
          </div>
          <Link to="/app/onboarding" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">ابدأ المرشد</Link>
        </div>
      )}

      {projects.length > 0 && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3">
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs text-slate-500">
            بحث في المشاريع
            <input
              type="search"
              aria-label="بحث في المشاريع"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
              placeholder="ابحث بالعنوان أو الوصف…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-500">
            ترتيب حسب
            <select
              aria-label="ترتيب المشاريع"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
              value={sort}
              onChange={(event) => setSort(event.target.value as 'updated' | 'created' | 'title')}
            >
              <option value="updated">آخر تحديث</option>
              <option value="created">الأحدث إنشاءً</option>
              <option value="title">العنوان</option>
            </select>
          </label>
          <span className="pb-2 text-xs text-slate-500">{visibleProjects.length} من {projects.length}</span>
        </div>
      )}

      {canCreate && creating && (
        <form onSubmit={create} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_1fr_auto]">
          <input
            className="rounded-xl border border-slate-200 px-3 py-2.5"
            placeholder="عنوان المشروع"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={200}
          />
          <input
            className="rounded-xl border border-slate-200 px-3 py-2.5"
            placeholder="وصف مختصر (اختياري)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
          />
          <button type="submit" disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {busy ? 'جارٍ الإنشاء…' : 'إنشاء'}
          </button>
        </form>
      )}

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="flex items-center justify-center gap-2 font-semibold text-slate-700"><FolderOpen className="h-5 w-5 text-emerald-700" aria-hidden="true" />لا مشاريع بعد</p>
          <p className="mt-1 text-sm text-slate-500">
            {canCreate ? 'أنشئ مشروعاً أولاً، ثم أضف سبورة داخل المشروع.' : 'لم يشاركك المعلم بمشروع بعد.'}
          </p>
        </div>
      ) : visibleProjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="flex items-center justify-center gap-2 font-semibold text-slate-700"><Search className="h-5 w-5 text-emerald-700" aria-hidden="true" />لا نتائج مطابقة</p>
          <p className="mt-1 text-sm text-slate-500">جرّب كلمة بحث أخرى أو امسح البحث.</p>
          <button type="button" onClick={() => setQuery('')} className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-sm">
            مسح البحث
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleProjects.map((project) => (
            <Link
              key={project.id}
              to={`/app/projects/${project.id}`}
              className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-emerald-300 hover:shadow-elev-2"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-slate-900 group-hover:text-emerald-700">{project.title}</h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                  {new Date(project.updatedAt).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 min-h-10 text-sm text-slate-500">{project.description || 'بدون وصف'}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">فتح المشروع <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
