import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { emptyDoc } from '../../../shared/board/model';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { can } from '../../../shared/auth/roles';
import type { BoardSummary, Project } from '../types';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';

export function ProjectPage() {
  const { projectId = '' } = useParams();
  const { orgId, org } = useWorkspace();
  const canWrite = org ? can(org.role, 'project.write') : false;
  const canDelete = org ? can(org.role, 'project.delete') : false;
  const { token } = useAuth();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!orgId || !projectId) return;
    setLoading(true);
    setError(null);
    try {
      const [projectResult, boardsResult] = await Promise.all([
        apiFetch<{ project: Project }>(`/api/orgs/${orgId}/projects/${projectId}`, { token }),
        apiFetch<{ boards: BoardSummary[] }>(`/api/orgs/${orgId}/projects/${projectId}/boards`, { token }),
      ]);
      setProject(projectResult.project);
      setBoards(boardsResult.boards);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحميل المشروع'));
    } finally {
      setLoading(false);
    }
  }, [orgId, projectId, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void load();
  }, [load]);

  const createBoard = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ board: BoardSummary }>(`/api/orgs/${orgId}/boards`, {
        method: 'POST',
        token,
        body: { projectId, title: `سبورة ${boards.length + 1}`, doc: emptyDoc() },
      });
      navigate(`/app/boards/${result.board.id}`);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إنشاء السبورة'));
    } finally {
      setBusy(false);
    }
  };

  const deleteBoard = async (id: string) => {
    if (!window.confirm('حذف هذه السبورة نهائياً؟')) return;
    try {
      await apiFetch(`/api/orgs/${orgId}/boards/${id}`, { method: 'DELETE', token });
      await load();
    } catch (err) {
      setError(messageFromError(err, 'تعذّر حذف السبورة'));
    }
  };

  const deleteProject = async () => {
    if (!window.confirm('حذف المشروع وكل سبوراته نهائياً؟')) return;
    try {
      await apiFetch(`/api/orgs/${orgId}/projects/${projectId}`, { method: 'DELETE', token });
      navigate('/app/projects');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر حذف المشروع'));
    }
  };

  if (loading && !project) return <Splash label="جارٍ تحميل المشروع…" />;

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <nav className="flex min-w-0 items-center gap-2 text-xs text-slate-500 sm:text-sm" aria-label="مسار المشروع">
        <Link to="/app/projects" className="shrink-0 hover:text-emerald-700">المشاريع</Link>
        <span className="shrink-0">/</span>
        <span className="truncate text-slate-700">{project?.title ?? '…'}</span>
      </nav>

      {error && <ErrorNote>{error}</ErrorNote>}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{project?.title ?? 'مشروع'}</h1>
            <p className="mt-1 text-sm leading-6 text-slate-500">{project?.description || 'بدون وصف'}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
            {canDelete && (
              <button type="button" onClick={deleteProject} className="rounded-xl border border-rose-200 px-3 py-2.5 text-sm text-rose-600 hover:bg-rose-50">
                حذف المشروع
              </button>
            )}
            {canWrite && (
              <button type="button" onClick={createBoard} disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
                {busy ? 'جارٍ الإنشاء…' : 'سبورة جديدة'}
              </button>
            )}
          </div>
        </div>
      </section>

      {boards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center sm:p-10">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-2xl" aria-hidden="true">✦</div>
          <p className="font-semibold text-slate-700">لا سبورات في هذا المشروع</p>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-500">{canWrite ? 'أنشئ سبورة فارغة وابدأ الرسم أو اكتب الدرس، ثم احفظه داخل المشروع.' : 'لا توجد سبورات متاحة بعد.'}</p>
          {canWrite && (
            <button type="button" onClick={createBoard} className="mt-4 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white sm:w-auto">
              سبورة جديدة
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board) => (
            <div key={board.id} className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-emerald-300 hover:shadow-elev-2">
              <div className="flex items-start justify-between gap-2">
                <Link to={`/app/boards/${board.id}`} className="font-semibold text-slate-900 group-hover:text-emerald-700">
                  {board.title}
                </Link>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                  {new Date(board.updatedAt).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}
                </span>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <Link to={`/app/boards/${board.id}`} className="text-xs font-semibold text-emerald-700">فتح السبورة ←</Link>
                {canDelete && (
                  <button type="button" onClick={() => void deleteBoard(board.id)} className="text-xs text-rose-500 hover:underline">
                    حذف
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
