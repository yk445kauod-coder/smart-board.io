import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Library } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { can } from '../../../shared/auth/roles';
import type { LibraryItem, Project } from '../types';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';
import { VISUAL_TEMPLATES, type VisualTemplate } from '../../../shared/ai/visuals';
import { templateBoardDoc } from '../../board/templateGallery';

export function LibraryPage() {
  const { token } = useAuth();
  const { orgId, org } = useWorkspace();
  const canWrite = org ? can(org.role, 'library.write') : false;
  const canCreateBoard = org ? can(org.role, 'project.write') : false;
  const navigate = useNavigate();
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [target, setTarget] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [templateBusy, setTemplateBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      const [libraryResult, projectsResult] = await Promise.all([
        apiFetch<{ items: LibraryItem[] }>(`/api/orgs/${orgId}/library`, { token }),
        apiFetch<{ projects: Project[] }>(`/api/orgs/${orgId}/projects`, { token }),
      ]);
      setItems(libraryResult.items);
      setProjects(projectsResult.projects);
      setTarget((current) => current || projectsResult.projects[0]?.id || '');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحميل المكتبة'));
    } finally {
      setLoading(false);
    }
  }, [orgId, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void load();
  }, [load]);

  const openItem = async (item: LibraryItem) => {
    if (item.boardId) {
      navigate(`/app/boards/${item.boardId}`);
      return;
    }
    if (!target) {
      setError('أنشئ مشروعاً أولاً لنسخ العنصر إليه');
      return;
    }
    setBusyId(item.id);
    setError(null);
    try {
      const result = await apiFetch<{ board: { id: string } }>(`/api/orgs/${orgId}/boards`, {
        method: 'POST',
        token,
        body: { projectId: target, title: item.title, doc: item.payload },
      });
      navigate(`/app/boards/${result.board.id}`);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر فتح العنصر'));
    } finally {
      setBusyId(null);
    }
  };

  const applyTemplate = async (template: VisualTemplate) => {
    if (!target) {
      setError('أنشئ مشروعاً أولاً لاستخدام القالب');
      return;
    }
    setTemplateBusy(template.id);
    setError(null);
    try {
      const result = await apiFetch<{ board: { id: string } }>(`/api/orgs/${orgId}/boards`, {
        method: 'POST',
        token,
        body: { projectId: target, title: template.title, doc: templateBoardDoc(template) },
      });
      navigate(`/app/boards/${result.board.id}`);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إنشاء السبورة من القالب'));
    } finally {
      setTemplateBusy(null);
    }
  };

  const remove = async (item: LibraryItem) => {
    if (!window.confirm('حذف هذا العنصر من المكتبة؟')) return;
    try {
      await apiFetch(`/api/orgs/${orgId}/library/${item.id}`, { method: 'DELETE', token });
      setItems((current) => current.filter((i) => i.id !== item.id));
    } catch (err) {
      setError(messageFromError(err, 'تعذّر الحذف'));
    }
  };

  if (loading && items.length === 0) return <Splash label="جارٍ تحميل المكتبة…" />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><Library className="h-6 w-6 text-emerald-700" aria-hidden="true" />المكتبة</h1>
          <p className="text-sm text-slate-500">احفظ سبورتك كقالب وأعد استخدامها في أي مشروع.</p>
        </div>
        {canWrite && projects.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            نسخ إلى مشروع:
            <select className="rounded-lg border border-slate-200 px-2 py-2" value={target} onChange={(e) => setTarget(e.target.value)}>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>{project.title}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      <section className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-bold text-slate-900"><BookOpen className="h-5 w-5 text-emerald-700" aria-hidden="true" />قوالب دروس جاهزة</h2>
            <p className="text-sm text-slate-600">سبورة كاملة بالرسوم والخطوات، جاهزة للتعديل قبل الحصة.</p>
          </div>
          {!target && <span className="text-xs text-amber-700">أنشئ مشروعاً أولاً لاستخدام القوالب.</span>}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {VISUAL_TEMPLATES.map((template) => (
            <article key={template.id} className="flex flex-col rounded-xl border border-emerald-100 bg-white p-4">
              <h3 className="font-semibold text-slate-900">{template.title}</h3>
              <p className="mt-1 text-xs text-slate-500">{template.steps.length} خطوات · رسوم وألوان</p>
              <button
                type="button"
                onClick={() => void applyTemplate(template)}
                disabled={!canCreateBoard || !target || templateBusy !== null}
                className="mt-3 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {templateBusy === template.id ? 'جارٍ الإنشاء…' : 'استخدم القالب'}
              </button>
            </article>
          ))}
        </div>
      </section>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="flex items-center justify-center gap-2 font-semibold text-slate-700"><BookOpen className="h-5 w-5 text-emerald-700" aria-hidden="true" />المكتبة فارغة</p>
          <p className="mt-1 text-sm text-slate-500">من داخل أي سبورة اضغط أيقونة المكتبة لحفظ نسخة هنا.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <article key={item.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-slate-900">{item.title}</h2>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700">
                  {item.kind === 'template' ? 'قالب' : 'سبورة'}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-500">
                {item.payload.elements.length} عنصر · {new Date(item.createdAt).toLocaleDateString('ar-EG')}
              </p>
              <div className="mt-4 flex items-center justify-between">
                {(item.boardId || canWrite) && (
                  <button
                    type="button"
                    onClick={() => void openItem(item)}
                    disabled={busyId === item.id}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {busyId === item.id ? '…' : item.boardId ? 'فتح السبورة' : 'نسخ إلى مشروع'}
                  </button>
                )}
                {canWrite && (
                  <button type="button" onClick={() => void remove(item)} className="text-xs text-rose-500 hover:underline">
                    حذف
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
