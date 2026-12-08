import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from './Icon';
import { messageFromError } from '../shared/errors';
import type { BoardSummary, OrgSummary, Project } from '../src/app/types';
import type { ProjectData } from '../types';
import {
  LEGACY_PROJECT_TITLE,
  cloudAuthConfigured,
  ensureLegacyProject,
  listBoards,
  listProjects,
  loadCloudSession,
  loadLegacyBoard,
  saveLegacyBoard,
  type CloudBinding,
  type CloudSession,
} from '../services/cloudBoards';

interface CloudBoardModalProps {
  open: boolean;
  onClose: () => void;
  language: string;
  getSnapshot: () => ProjectData;
  onLoad: (snapshot: ProjectData) => void;
  onNew: () => void;
  onBind?: (binding: CloudBinding) => void;
}

const ORG_KEY = 'smartboard:legacy-cloud:org';
const PROJECT_KEY = 'smartboard:legacy-cloud:project';
const BOARD_KEY = 'smartboard:legacy-cloud:board';

export const CloudBoardModal: React.FC<CloudBoardModalProps> = ({
  open,
  onClose,
  language,
  getSnapshot,
  onLoad,
  onNew,
  onBind,
}) => {
  const isAr = language.toLowerCase().startsWith('ar');
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const [session, setSession] = useState<CloudSession | null>(null);
  const [orgId, setOrgId] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState('');
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [boardId, setBoardId] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const goToAccount = (path: string) => {
    try {
      localStorage.setItem('smartboard:return-to-board', '1');
    } catch {
      // Navigation still works without storage.
    }
    try {
      (window.top ?? window).location.assign(path);
    } catch {
      window.location.assign(path);
    }
  };

  const title = useMemo(() => {
    const snapshot = getSnapshot();
    return (snapshot.settings.topic || snapshot.settings.subject || snapshot.settings.name || 'سبورة TAB').slice(0, 200);
  }, [getSnapshot]);

  const loadOrg = useCallback(async (token: string, nextOrgId: string) => {
    setLoading(true);
    setError(null);
    try {
      const nextProjects = await listProjects(token, nextOrgId);
      setProjects(nextProjects);
      const storedProject = localStorage.getItem(PROJECT_KEY);
      const project = nextProjects.find((item) => item.id === storedProject)
        ?? nextProjects.find((item) => item.title === LEGACY_PROJECT_TITLE)
        ?? nextProjects[0]
        ?? null;
      setProjectId(project?.id ?? '');
      if (project) {
        localStorage.setItem(PROJECT_KEY, project.id);
        const nextBoards = await listBoards(token, nextOrgId, project.id);
        setBoards(nextBoards);
        const storedBoard = localStorage.getItem(BOARD_KEY);
        setBoardId(nextBoards.find((item) => item.id === storedBoard)?.id ?? '');
      } else {
        setBoards([]);
        setBoardId('');
      }
    } catch (err) {
      setError(messageFromError(err, t('تعذّر تحميل سبورات السحابة', 'Could not load cloud boards')));
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const next = await loadCloudSession();
      setSession(next);
      if (!next.token) {
        setOrgId('');
        setProjects([]);
        setBoards([]);
        return;
      }
      const storedOrg = localStorage.getItem(ORG_KEY);
      const org = next.orgs.find((item) => item.id === storedOrg) ?? next.orgs[0] ?? null;
      setOrgId(org?.id ?? '');
      if (org) {
        localStorage.setItem(ORG_KEY, org.id);
        await loadOrg(next.token, org.id);
      }
    } catch (err) {
      setError(messageFromError(err, t('تعذّر الاتصال بالسحابة', 'Could not reach the cloud')));
    } finally {
      setLoading(false);
    }
  }, [loadOrg, isAr]);

  useEffect(() => {
    if (!open) return;
    void refresh();
  }, [open, refresh]);

  const chooseOrg = async (nextOrgId: string) => {
    setOrgId(nextOrgId);
    localStorage.setItem(ORG_KEY, nextOrgId);
    if (session?.token) await loadOrg(session.token, nextOrgId);
  };

  const save = async () => {
    if (!session?.token || !orgId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      let targetProject = projects.find((item) => item.id === projectId) ?? null;
      if (!targetProject) {
        targetProject = await ensureLegacyProject(session.token, orgId, projects);
        setProjects((prev) => (prev.some((item) => item.id === targetProject!.id) ? prev : [...prev, targetProject!]));
        setProjectId(targetProject.id);
        localStorage.setItem(PROJECT_KEY, targetProject.id);
      }
      const snapshot = getSnapshot();
      const saved = await saveLegacyBoard(session.token, orgId, targetProject.id, snapshot, title, boardId || undefined);
      setBoardId(saved.id);
      localStorage.setItem(BOARD_KEY, saved.id);
      onBind?.({ orgId, projectId: targetProject.id, boardId: saved.id });
      setNotice(t('تم حفظ السبورة في Neon.', 'Board saved to Neon.'));
      const nextBoards = await listBoards(session.token, orgId, targetProject.id);
      setBoards(nextBoards);
    } catch (err) {
      setError(messageFromError(err, t('تعذّر حفظ السبورة', 'Could not save the board')));
    } finally {
      setBusy(false);
    }
  };

  const openBoard = async (id: string) => {
    if (!session?.token || !orgId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const loaded = await loadLegacyBoard(session.token, orgId, id);
      if (!loaded) {
        setError(t('هذه السبورة ليست سبورة محرك TAB الأصلي.', 'This board has no original-engine snapshot.'));
        return;
      }
      onLoad(loaded.snapshot);
      setBoardId(loaded.board.id);
      localStorage.setItem(BOARD_KEY, loaded.board.id);
      onBind?.({ orgId, projectId, boardId: loaded.board.id });
      setNotice(t('تم فتح السبورة من Neon.', 'Board opened from Neon.'));
      onClose();
    } catch (err) {
      setError(messageFromError(err, t('تعذّر فتح السبورة', 'Could not open the board')));
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={t('سبورات السحابة', 'Cloud boards')}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/10 bg-[#0b1226] p-5 text-white shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#e8b45a]">Neon</p>
            <h2 className="mt-1 text-xl font-bold">{t('سبورات السحابة', 'Cloud boards')}</h2>
            <p className="mt-1 text-xs leading-6 text-white/55">
              {t('احفظ سبورة المحرك الأصلي وافتحها من أي جهاز عبر حسابك.', 'Save the original-engine board and open it on any device with your account.')}
            </p>
          </div>
          <button onClick={onClose} className="rounded-xl border border-white/10 bg-white/5 p-2 text-white/70 hover:bg-white/10" aria-label={t('إغلاق', 'Close')}>
            <Icon name="close" className="text-lg" />
          </button>
        </div>

        {!cloudAuthConfigured && (
          <div className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100">
            {t('إعداد Neon Auth غير موجود في هذه النسخة. أضف VITE_NEON_AUTH_BASE_URL.', 'Neon Auth is not configured in this build. Set VITE_NEON_AUTH_BASE_URL.')}
          </div>
        )}

        {error && <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">{error}</div>}
        {notice && <div className="mt-4 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm text-emerald-100">{notice}</div>}

        {loading ? (
          <div className="mt-8 flex items-center justify-center gap-3 text-sm text-white/60">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#e8b45a] border-t-transparent" />
            {t('جارٍ تحميل السحابة…', 'Loading cloud…')}
          </div>
        ) : !session?.token ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-sm text-white/75">{t('سجّل الدخول بحسابك لربط السبورة بـ Neon.', 'Sign in to link this board to Neon.')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => goToAccount('/#/login?return=%2Fapp%2Fstudio')}
                className="rounded-xl bg-[#e8b45a] px-4 py-2 text-sm font-bold text-[#06101f] hover:brightness-110"
              >
                {t('تسجيل الدخول', 'Sign in')}
              </button>
              <button
                onClick={() => goToAccount('/#/signup?return=%2Fapp%2Fstudio')}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-white/80 hover:bg-white/10"
              >
                {t('إنشاء حساب', 'Create account')}
              </button>
            </div>
          </div>
        ) : session.consentRequired || session.orgs.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/75">
            {t('أكمل مساحة العمل والموافقات من صفحة الحساب أولاً.', 'Finish workspace setup and consent in the account shell first.')}
            <button
              onClick={() => goToAccount('/#/app/projects')}
              className="mt-3 rounded-xl bg-[#e8b45a] px-4 py-2 text-sm font-bold text-[#06101f]"
            >
              {t('فتح الحساب', 'Open account')}
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs text-white/50">
                {t('المؤسسة', 'Organisation')}
                <select
                  value={orgId}
                  onChange={(event) => void chooseOrg(event.target.value)}
                  className="rounded-xl border border-white/10 bg-[#111a31] px-3 py-2 text-sm text-white"
                >
                  {session.orgs.map((org: OrgSummary) => (
                    <option key={org.id} value={org.id}>{org.name}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-white/50">
                {t('المشروع', 'Project')}
                <select
                  value={projectId}
                  onChange={(event) => {
                    const next = event.target.value;
                    setProjectId(next);
                    localStorage.setItem(PROJECT_KEY, next);
                    if (session.token && orgId) {
                      void listBoards(session.token, orgId, next).then((nextBoards) => {
                        setBoards(nextBoards);
                        setBoardId('');
                      }).catch((err) => setError(messageFromError(err, t('تعذّر تحميل السبورات', 'Could not load boards'))));
                    }
                  }}
                  className="rounded-xl border border-white/10 bg-[#111a31] px-3 py-2 text-sm text-white"
                >
                  {projects.length === 0 && <option value="">{t('لا مشاريع — سيُنشأ عند الحفظ', 'No projects — created on save')}</option>}
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>{project.title}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => void save()}
                disabled={busy}
                className="rounded-xl bg-[#e8b45a] px-4 py-2.5 text-sm font-bold text-[#06101f] disabled:opacity-50"
              >
                {busy ? t('جارٍ الحفظ…', 'Saving…') : boardId ? t('تحديث السبورة', 'Update board') : t('حفظ في السحابة', 'Save to cloud')}
              </button>
              <button
                onClick={() => { onNew(); setBoardId(''); localStorage.removeItem(BOARD_KEY); setNotice(t('سبورة جديدة. اضغط حفظ لإنشائها في السحابة.', 'New board. Press save to create it in the cloud.')); }}
                className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white/80 hover:bg-white/10"
              >
                {t('سبورة جديدة', 'New board')}
              </button>
              <button
                onClick={() => void refresh()}
                className="rounded-xl border border-white/15 px-3 py-2.5 text-sm text-white/60 hover:bg-white/10"
              >
                {t('تحديث', 'Refresh')}
              </button>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white/80">{t('سبورات المشروع', 'Project boards')}</h3>
                <span className="text-[11px] text-white/40">{boards.length}</span>
              </div>
              {boards.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-white/15 p-4 text-center text-xs text-white/45">
                  {t('لا سبورات بعد. اضغط «حفظ في السحابة» لإنشاء أول سبورة.', 'No boards yet. Press “Save to cloud” to create the first one.')}
                </p>
              ) : (
                <div className="space-y-2">
                  {boards.map((board) => (
                    <button
                      key={board.id}
                      onClick={() => void openBoard(board.id)}
                      disabled={busy}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3 py-3 text-right transition ${board.id === boardId ? 'border-[#e8b45a]/60 bg-[#e8b45a]/10' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-white/90">{board.title}</span>
                        <span className="mt-0.5 block text-[11px] text-white/40">{new Date(board.updatedAt).toLocaleString(isAr ? 'ar-EG' : 'en-GB')}</span>
                      </span>
                      <Icon name={board.id === boardId ? 'cloud_done' : 'cloud_download'} className="text-lg text-[#e8b45a]" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-white/40">
              <span>{session.user?.email}</span>
              <button onClick={() => goToAccount('/#/app/projects')} className="font-semibold text-[#e8b45a] hover:underline">
                {t('إدارة الحساب', 'Manage account')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
