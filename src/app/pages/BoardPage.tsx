import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BoardDoc, emptyDoc, type BoardCommand, type BoardElement } from '../../../shared/board/model';
import { applyCommand } from '../../../shared/board/reducer';
import { findFreeSpot } from '../../../shared/board/geometry';
import { DocumentBoard } from '../../board/DocumentBoard';
import { BoardEditor, type AgentBatch, type SaveState } from '../../board/BoardEditor';
import { AgentPanel } from '../../ai/AgentPanel';
import { LiveInteractions } from '../../live/LiveInteractions';
import type { PdfSelection } from '../../pdf/PdfLab';
import { apiFetch, ApiError } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { cacheGet, cacheSet } from '../idb';
import type { BoardRecord, BoardSummary } from '../types';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';
import { saveRetryDelay, shouldRetrySave } from '../savePolicy';
const LiveBoardPage = lazy(() => import('../../live/LiveBoardPage').then((module) => ({ default: module.LiveBoardPage })));
const LivePanel = lazy(() => import('../../live/LivePanel').then((module) => ({ default: module.LivePanel })));

const PdfLab = lazy(() => import('../../pdf/PdfLab').then((module) => ({ default: module.PdfLab })));

const GUEST_DOC_KEY = 'smartboard:guest-doc';
const GUEST_TITLE_KEY = 'smartboard:guest-title';

function parseDoc(value: unknown): BoardDoc | null {
  const parsed = BoardDoc.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function readGuestDoc(): BoardDoc {
  try {
    const raw = localStorage.getItem(GUEST_DOC_KEY);
    if (!raw) return emptyDoc();
    return parseDoc(JSON.parse(raw)) ?? emptyDoc();
  } catch {
    return emptyDoc();
  }
}

export function GuestBoardPage() {
  return <BoardScreen guest />;
}

export function BoardPage() {
  const { orgId } = useWorkspace();
  const { boardId = '' } = useParams();
  const [search] = useSearchParams();
  const { token } = useAuth();
  if (search.get('live') === '1') {
    return (
      <Suspense fallback={<Splash label="جارٍ فتح العرض المباشر…" />}>
        <LiveBoardPage orgId={orgId} boardId={boardId} token={token} share={search.get('share') ?? ''} />
      </Suspense>
    );
  }
  return <BoardScreen orgId={orgId} boardId={boardId} />;
}

function BoardScreen({ guest = false, orgId = '', boardId = '' }: { guest?: boolean; orgId?: string; boardId?: string }) {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [doc, setDoc] = useState<BoardDoc | null>(null);
  const [title, setTitle] = useState(guest ? 'سبورة سريعة' : '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [editing, setEditing] = useState(false);
  const [retrySeq, setRetrySeq] = useState(0);
  const [agentOpen, setAgentOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [pdfContext, setPdfContext] = useState<PdfSelection | null>(null);
  const [agentBatches, setAgentBatches] = useState<AgentBatch[]>([]);
  const [agentUndoSeq, setAgentUndoSeq] = useState(0);
  const [focusStep, setFocusStep] = useState<number | null>(null);
  const [selectedElement, setSelectedElement] = useState<BoardElement | null>(null);
  const [projectId, setProjectId] = useState('');
  const [siblings, setSiblings] = useState<BoardSummary[]>([]);
  const docRef = useRef<BoardDoc | null>(null);
  const titleRef = useRef(title);
  useEffect(() => {
    titleRef.current = title;
  }, [title]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editSeq = useRef(0);
  const cacheChain = useRef<Promise<void>>(Promise.resolve());
  const cacheKey = guest ? 'guest:main' : `board:${orgId}:${boardId}`;
  const cacheTitleKey = `${cacheKey}:title`;
  const authKey = token ? 'auth' : 'anon';

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      if (guest) {
        const initial = readGuestDoc();
        const cached = await cacheGet<BoardDoc>(cacheKey);
        const fromCache = cached ? parseDoc(cached) : null;
        const next = initial.elements.length > 0 ? initial : (fromCache ?? initial);
        if (cancelled) return;
        setDoc(next);
        docRef.current = next;
        setTitle(localStorage.getItem(GUEST_TITLE_KEY) ?? 'سبورة سريعة');
        setLoading(false);
        return;
      }
      try {
        const result = await apiFetch<{ board: BoardRecord }>(`/api/orgs/${orgId}/boards/${boardId}`, { token });
        if (cancelled) return;
        setDoc(result.board.doc);
        docRef.current = result.board.doc;
        setTitle(result.board.title);
        setProjectId(result.board.projectId);
        await cacheSet(cacheKey, result.board.doc);
        await cacheSet(cacheTitleKey, result.board.title);
      } catch (err) {
        const cached = await cacheGet<BoardDoc>(cacheKey);
        const fallback = cached ? parseDoc(cached) : null;
        if (cancelled) return;
        if (fallback) {
          setDoc(fallback);
          docRef.current = fallback;
          const cachedTitle = await cacheGet<string>(cacheTitleKey);
          setTitle(cachedTitle ?? 'نسخة محفوظة محلياً');
          setSaveState('offline');
        } else {
          setError(messageFromError(err, 'تعذّر تحميل السبورة'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // Token rotation must not reload an open board; authKey only changes on login/logout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guest, orgId, boardId, authKey, cacheKey, cacheTitleKey]);

  useEffect(() => {
    if (guest || !orgId || !projectId || !token) return;
    let cancelled = false;
    apiFetch<{ boards: BoardSummary[] }>(`/api/orgs/${orgId}/projects/${projectId}/boards`, { token })
      .then((result) => { if (!cancelled) setSiblings(result.boards); })
      .catch(() => { if (!cancelled) setSiblings([]); });
    return () => { cancelled = true; };
  }, [guest, orgId, projectId, token]);

  const createSiblingBoard = useCallback(async (nextTitle?: string) => {
    if (guest || !orgId || !projectId || !token) return;
    try {
      const result = await apiFetch<{ board: BoardSummary }>(`/api/orgs/${orgId}/boards`, {
        method: 'POST',
        token,
        body: { projectId, title: nextTitle ?? `سبورة ${siblings.length + 1}`, doc: emptyDoc() },
      });
      navigate(`/app/boards/${result.board.id}`);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إنشاء سبورة جديدة'));
    }
  }, [guest, orgId, projectId, token, siblings.length, navigate]);

  const cacheWrite = useCallback((key: string, value: unknown) => {
    cacheChain.current = cacheChain.current.then(() => cacheSet(key, value)).catch(() => undefined);
    return cacheChain.current;
  }, []);

  const persist = useCallback(async (nextDoc: BoardDoc, nextTitle: string) => {
    const seq = editSeq.current;
    setSaveState('saving');
    await cacheWrite(cacheKey, nextDoc);
    await cacheWrite(cacheTitleKey, nextTitle);
    if (guest) {
      try {
        localStorage.setItem(GUEST_DOC_KEY, JSON.stringify(nextDoc));
        localStorage.setItem(GUEST_TITLE_KEY, nextTitle);
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
      return;
    }
    if (!token) {
      setSaveState('offline');
      return;
    }
    try {
      await apiFetch(`/api/orgs/${orgId}/boards/${boardId}`, {
        method: 'PATCH',
        token,
        body: { doc: nextDoc, title: nextTitle },
      });
      setSaveState(seq === editSeq.current ? 'saved' : 'dirty');
      if (seq === editSeq.current) setRetrySeq(0);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      if (!shouldRetrySave(status)) {
        setSaveState('error');
        setError(messageFromError(err, 'تعذّر حفظ السبورة على الخادم. النسخة المحلية محفوظة.'));
      } else {
        setSaveState('offline');
      }
    }
  }, [guest, cacheKey, cacheTitleKey, cacheWrite, token, orgId, boardId]);

  const onEditingChange = useCallback((next: boolean) => {
    setEditing(next);
    if (next) setSaveState('dirty');
  }, []);

  const onDocChange = useCallback((nextDoc: BoardDoc) => {
    docRef.current = nextDoc;
    setDoc(nextDoc);
    editSeq.current += 1;
    setSaveState('dirty');
    setRetrySeq(0);
    void cacheWrite(cacheKey, nextDoc);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void persist(nextDoc, titleRef.current);
    }, 1000);
  }, [cacheKey, cacheWrite, persist]);

  const applyDocCommand = useCallback((command: BoardCommand) => {
    const current = docRef.current;
    if (!current) return;
    try {
      onDocChange(applyCommand(current, command));
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تنفيذ الأمر'));
    }
  }, [onDocChange]);

  const onAgentApply = useCallback((commands: BoardCommand[], focusKey?: number) => {
    const newBoard = commands.find((command) => command.type === 'board.new');
    if (newBoard && !guest) {
      void createSiblingBoard(newBoard.title);
      return;
    }
    const current = docRef.current;
    if (current && (current.mode === 'document' || current.mode === 'timeline' || current.mode === 'visuals')) {
      try {
        const next = commands.reduce((doc, command) => applyCommand(doc, command), current);
        onDocChange(next);
      } catch (err) {
        setError(messageFromError(err, 'تعذّر تطبيق رد الوكيل'));
      }
      return;
    }
    setAgentBatches((previous) => [...previous, { seq: (previous.at(-1)?.seq ?? 0) + 1, commands, focusKey }]);
  }, [onDocChange, guest, createSiblingBoard]);

  const onTitleChange = (nextTitle: string) => {
    setTitle(nextTitle);
    titleRef.current = nextTitle;
    editSeq.current += 1;
    void cacheWrite(cacheTitleKey, nextTitle);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (docRef.current) void persist(docRef.current, nextTitle);
    }, 1000);
  };

  useEffect(() => {
    if (saveState !== 'offline' || !docRef.current) return;
    const delay = saveRetryDelay(retrySeq);
    const id = setTimeout(() => {
      setRetrySeq((value) => value + 1);
      if (docRef.current) void persist(docRef.current, titleRef.current);
    }, delay);
    return () => clearTimeout(id);
  }, [saveState, retrySeq, persist]);

  useEffect(() => {
    const online = () => {
      if (navigator.onLine && docRef.current) void persist(docRef.current, titleRef.current);
    };
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [persist]);

  useEffect(() => {
    if (!editing && saveState !== 'dirty' && saveState !== 'saving' && saveState !== 'offline') return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState, editing]);

  useEffect(() => () => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    if (docRef.current) void persist(docRef.current, titleRef.current);
  }, [persist]);

  const saveToLibrary = async (nextDoc: BoardDoc) => {
    if (guest || !token) return;
    const name = window.prompt('اسم العنصر في المكتبة', title || 'درس');
    if (!name) return;
    try {
      await apiFetch(`/api/orgs/${orgId}/library`, {
        method: 'POST',
        token,
        body: { title: name, kind: 'board', payload: nextDoc, boardId },
      });
      setNotice('تم الحفظ في المكتبة');
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر الحفظ في المكتبة'));
    }
  };

  if (loading) return <Splash label="جارٍ تحميل السبورة…" />;
  if (error || !doc) {
    return (
      <div className="mx-auto max-w-lg p-6">
        <ErrorNote>{error ?? 'السبورة غير متاحة'}</ErrorNote>
        <button type="button" className="mt-4 rounded-lg border border-slate-200 px-4 py-2 text-sm" onClick={() => navigate(guest ? '/' : '/app/projects')}>
          رجوع
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      {notice && (
        <div className="absolute left-1/2 top-16 z-40 -translate-x-1/2 rounded-full bg-emerald-600 px-4 py-2 text-sm text-white shadow-elev-3">
          {notice}
        </div>
      )}
      {!guest && siblings.length > 0 && (
        <nav className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2 py-1.5" aria-label="سبورات المشروع">
          {siblings.map((sibling) => (
            <Link
              key={sibling.id}
              to={`/app/boards/${sibling.id}`}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${sibling.id === boardId ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500 hover:bg-[#f3efe6]'}`}
            >
              {sibling.title}
            </Link>
          ))}
          <button type="button" onClick={() => void createSiblingBoard()} className="shrink-0 rounded-lg border border-dashed border-slate-300 px-2 py-1 text-xs font-bold text-slate-500" aria-label="سبورة جديدة">＋</button>
        </nav>
      )}
      {doc.mode === 'document' || doc.mode === 'timeline' || doc.mode === 'visuals' ? (
        <DocumentBoard
          key={`${guest ? 'guest' : orgId}:${boardId}:document`}
          doc={doc}
          saveState={saveState}
          agentOpen={agentOpen}
          readOnly={guest}
          onBack={() => navigate(guest ? '/' : '/app/projects')}
          onTitleChange={onTitleChange}
          onCommand={applyDocCommand}
          onAgentOpen={guest ? undefined : () => { setFocusStep(null); setAgentOpen(true); }}
        />
      ) : (
        <BoardEditor
          key={`${guest ? 'guest' : orgId}:${boardId}`}
          initialDoc={doc}
          title={title}
          saveState={saveState}
          onTitleChange={onTitleChange}
          onDocChange={onDocChange}
          onEditingChange={onEditingChange}
          onSelectionChange={setSelectedElement}
          onBack={() => navigate(guest ? '/' : '/app/projects')}
          onSaveToLibrary={guest ? undefined : saveToLibrary}
          onAgentOpen={guest ? undefined : () => { setFocusStep(null); setAgentOpen(true); }}
          onPdfOpen={guest ? undefined : () => setPdfOpen(true)}
          onLiveOpen={guest ? undefined : () => setLiveOpen(true)}
          onToolOpen={guest ? undefined : (tool, params) => navigate(`/app/${tool === 'atlas' ? 'atlas' : 'science'}${params ? `?${params}` : ''}`)}
          agentBatches={agentBatches}
          undoAgentSeq={agentUndoSeq}
          agentOpen={agentOpen}
          focusStep={focusStep}
        />
      )}
      {!guest && !liveOpen && <LiveInteractions orgId={orgId} boardId={boardId} token={token} mode="teacher" />}
      {!guest && agentOpen && (
        <AgentPanel
          orgId={orgId}
          token={token}
          getDoc={() => docRef.current ?? doc}
          selection={selectedElement}
          pdfContext={pdfContext}
          onClearPdf={() => setPdfContext(null)}
          onPdfRequest={() => setPdfOpen(true)}
          onApply={onAgentApply}
          onFocusStep={(stepIndex) => setFocusStep(stepIndex)}
          onUndoAgent={() => setAgentUndoSeq((value) => value + 1)}
          onClose={() => { setAgentOpen(false); setFocusStep(null); }}
        />
      )}
      {liveOpen && !guest && (
        <Suspense fallback={null}>
          <LivePanel orgId={orgId} boardId={boardId} token={token} onClose={() => setLiveOpen(false)} />
        </Suspense>
      )}
      {pdfOpen && !guest && (
        <Suspense fallback={<div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 text-sm text-white">جارٍ تحميل PDF Lab…</div>}>
          <PdfLab
            onClose={() => setPdfOpen(false)}
            onAddPage={(page) => {
              const current = docRef.current;
              if (!current) return;
              const spot = findFreeSpot(current, 760, 520, { x: 70, y: 120 });
              applyDocCommand({ type: 'element.add', element: { id: `pdf-${Date.now()}`, kind: 'image', ...spot, w: 760, h: 520, src: page.src, alt: page.title } });
            }}
            onSend={(selection) => {
              setPdfContext(selection);
              setPdfOpen(false);
              setAgentOpen(true);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
