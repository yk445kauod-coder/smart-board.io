import { useEffect, useRef, useState } from 'react';
import type { BoardCommand, BoardDoc, BoardElement } from '../../shared/board/model';
import { opsToCommands, type LessonScript, type LessonStep } from '../../shared/ai/protocol';
import { citationCommands } from '../../shared/ai/citations';
import { findFreeSpot } from '../../shared/board/geometry';
import { diagramCommands, type DiagramKind, type RenderedDiagram } from '../board/diagrams';
import { DiagramLab } from './DiagramLab';
import { apiFetch, ApiError } from '../app/api';
import { boardSummary, KIND_LABEL, selectionDetail } from '../../shared/ai/boardSummary';
import { errorMessage } from '../../shared/errors';
import { ErrorNote } from '../app/components/Shell';
import { speak, stopSpeaking } from './speech';
import { streamLesson } from './stream';
import { appendTranscript, createSpeechRecognizer, type SpeechRecognizer } from './recognition';
import { createWhisperRecorder, type WhisperRecorder } from './transcribe';
import { createLessonClock, formatLessonClock, type LessonClock } from './lessonClock';
import { clearLessonProgress, loadLessonProgress, saveLessonProgress, type LessonProgress } from './lessonProgress';
import type { PdfSelection } from '../pdf/PdfLab';

interface AgentPanelProps {
  orgId: string;
  token: string | null;
  getDoc: () => BoardDoc;
  selection?: BoardElement | null;
  pdfContext?: PdfSelection | null;
  onClearPdf?: () => void;
  onPdfRequest?: () => void;
  onApply: (commands: BoardCommand[], focusKey?: number) => void;
  onFocusStep?: (stepIndex: number) => void;
  onUndoAgent?: () => void;
  onClose: () => void;
}

interface AgentLogEntry {
  id: number;
  title: string;
  ops: number;
  applied: boolean;
  at: number;
  stepIndex: number;
}

interface Source {
  title: string;
  url: string;
  extract: string;
}

type TeacherMode = 'lesson' | 'document' | 'exam' | 'questions' | 'homework' | 'diagnose';
type GenerateMode = TeacherMode | 'continue';

const TEACHER_MODES: Array<{ id: TeacherMode; label: string; action: string; placeholder: string }> = [
  { id: 'lesson', label: 'درس كامل', action: 'حضّر الدرس', placeholder: 'مثال: اشرح دورة الماء لطلاب الصف الخامس في 10 دقائق' },
  { id: 'document', label: 'درس مستند', action: 'اكتب الدرس', placeholder: 'مثال: اكتب درساً مستنداً عن دورة الماء بجداول ومعادلات' },
  { id: 'exam', label: 'امتحان', action: 'أنشئ الامتحان', placeholder: 'مثال: امتحان على الكسور للصف الخامس، 20 درجة' },
  { id: 'questions', label: 'أسئلة', action: 'ولّد الأسئلة', placeholder: 'مثال: 12 سؤالاً متدرجاً على دورة الماء' },
  { id: 'homework', label: 'واجب', action: 'حضّر الواجب', placeholder: 'مثال: واجب منزلي على جمع الكسور مع معايير التصحيح' },
  { id: 'diagnose', label: 'تشخيص', action: 'ابدأ التشخيص', placeholder: 'مثال: شخّص فهم الطالب للكسور ثم علّمه الفرق بين البسط والمقام' },
];
const MODE_META = Object.fromEntries(TEACHER_MODES.map((mode) => [mode.id, mode])) as Record<TeacherMode, (typeof TEACHER_MODES)[number]>;

export function AgentPanel({ orgId, token, getDoc, selection, pdfContext, onClearPdf, onPdfRequest, onApply, onFocusStep, onUndoAgent, onClose }: AgentPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<TeacherMode>('lesson');
  const [grade, setGrade] = useState('');
  const [duration, setDuration] = useState(10);
  const [headerTitle, setHeaderTitle] = useState('');
  const [headerDate, setHeaderDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [showHeader, setShowHeader] = useState(true);
  const [audience, setAudience] = useState<'class' | 'student'>('class');
  const [clock, setClock] = useState<LessonClock | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);
  const [script, setScript] = useState<LessonScript | null>(null);
  const [meta, setMeta] = useState<{ provider: string; model: string; latencyMs: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [agentControl, setAgentControl] = useState(true);
  const [resume, setResume] = useState<LessonProgress | null>(() => loadLessonProgress());
  const [useKnowledge, setUseKnowledge] = useState(true);
  const [agentLog, setAgentLog] = useState<AgentLogEntry[]>([]);
  const [diagramOpen, setDiagramOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const panelRef = useRef<HTMLElement>(null);

  // Closes like a temporary sheet: Escape anywhere, and a tap outside the panel on narrow screens (below xl).
  // On wide screens the panel is docked, so board clicks never close it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose();
    };
    const onPointer = (event: PointerEvent) => {
      if (!window.matchMedia('(max-width: 1279px)').matches) return;
      if (panelRef.current?.contains(event.target as Node)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [onClose]);
  const [logNotice, setLogNotice] = useState<string | null>(null);
  const logSeq = useRef(0);
  const liveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const stoppedRef = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);
  const recognizerRef = useRef<SpeechRecognizer | null>(null);
  const recorderRef = useRef<WhisperRecorder | null>(null);
  const timerStartedAtRef = useRef<number | null>(null);
  const timerElapsedRef = useRef(0);
  const effectivePrompt = prompt.trim() || (pdfContext
    ? mode === 'exam'
      ? `ابنِ امتحاناً كاملاً من محتوى ملف ${pdfContext.title}`
      : mode === 'questions'
        ? `ولّد أسئلة من محتوى ملف ${pdfContext.title}`
        : mode === 'homework'
          ? `حضّر واجباً من محتوى ملف ${pdfContext.title}`
          : mode === 'diagnose'
            ? `شخّص فهم الطالب في محتوى ملف ${pdfContext.title}`
            : `اشرح محتوى ملف ${pdfContext.title}`
    : '');

  useEffect(() => {
    recognizerRef.current = createSpeechRecognizer({
      onFinal: (text) => setPrompt((current) => appendTranscript(current, text)),
      onInterim: setInterim,
      onError: setSpeechError,
      onEnd: () => {
        setListening(false);
        setInterim('');
      },
    });
    recorderRef.current = createWhisperRecorder(orgId, token, 'ar');
    return () => {
      controllerRef.current?.abort();
      recognizerRef.current?.stop();
      recorderRef.current?.cancel();
    };
  }, [orgId, token]);

  const startTimer = () => {
    timerElapsedRef.current = 0;
    timerStartedAtRef.current = Date.now();
    setClock(createLessonClock(duration));
    setTimerRunning(true);
    setTimerFinished(false);
  };

  const pauseTimer = () => {
    if (timerStartedAtRef.current) {
      timerElapsedRef.current += (Date.now() - timerStartedAtRef.current) / 1000;
      timerStartedAtRef.current = null;
    }
    setTimerRunning(false);
  };

  const resumeTimer = () => {
    timerStartedAtRef.current = Date.now();
    setTimerRunning(true);
    setTimerFinished(false);
  };

  const resetTimer = () => {
    timerStartedAtRef.current = null;
    timerElapsedRef.current = 0;
    setTimerRunning(false);
    setTimerFinished(false);
    setClock(null);
  };

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      const started = timerStartedAtRef.current;
      if (!started) return;
      const next = createLessonClock(duration, timerElapsedRef.current + (Date.now() - started) / 1000);
      setClock(next);
      if (next.remainingSeconds === 0) {
        timerStartedAtRef.current = null;
        setTimerRunning(false);
        setTimerFinished(true);
        stopSpeaking();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [duration, timerRunning]);

  const toggleListening = async () => {
    if (listening) {
      recognizerRef.current?.stop();
      setListening(false);
      setInterim('');
      try {
        const text = await recorderRef.current?.stop() ?? '';
        if (text) setPrompt((current) => appendTranscript(current, text));
      } catch (error) {
        setSpeechError(error instanceof ApiError
          ? errorMessage(error.code, error.detail, 'تعذّر تحويل الصوت إلى نص')
          : 'تعذّر تحويل الصوت إلى نص.');
      }
      return;
    }
    setSpeechError(null);
    setInterim('');
    const started = recognizerRef.current?.start('ar-SA') ?? false;
    if (started) {
      setListening(true);
      return;
    }
    const recorder = recorderRef.current;
    if (recorder?.supported) {
      try {
        const ok = await recorder.start();
        setListening(ok);
        if (!ok) setSpeechError('تعذّر تشغيل الميكروفون.');
      } catch {
        setSpeechError('الميكروفون غير مسموح. اسمح به من إعدادات المتصفح ثم حاول مرة أخرى.');
      }
      return;
    }
    setSpeechError('التعرف على الكلام غير مدعوم في هذا المتصفح. استخدم Chrome أو اكتب الطلب.');
  };

  const search = async () => {
    if (!effectivePrompt || !token) return;
    setSearching(true);
    setSearchError(null);
    try {
      const result = await apiFetch<{ sources: Source[] }>(
        `/api/orgs/${orgId}/ai/search?q=${encodeURIComponent(effectivePrompt)}&lang=ar`,
        { token },
      );
      setSources(result.sources);
      setSearchNotice(result.sources.length === 0 ? 'لم أجد مصادر كافية في ويكيبيديا. ارفع كتاب PDF أو أضف ملاحظاتك، وسأبني الدرس منها.' : null);
    } catch (err) {
      setSearchError(err instanceof ApiError ? errorMessage(err.code, err.detail, 'تعذّر البحث') : 'تعذّر البحث');
    } finally {
      setSearching(false);
    }
  };

  const stop = () => {
    stoppedRef.current = true;
    controllerRef.current?.abort();
    controllerRef.current = null;
    setBusy(false);
    setStopped(true);
    stopSpeaking();
    setResume(loadLessonProgress());
  };

  const applyLive = (commands: BoardCommand[], focusKey?: number) => {
    liveQueueRef.current = liveQueueRef.current.then(async () => {
      for (const command of commands) {
        if (stoppedRef.current) return;
        onApply([command], focusKey);
        await new Promise((resolve) => window.setTimeout(resolve, 90));
      }
    });
  };

  const emptyBase = () => ({ ...getDoc(), elements: [] });

  const headerCommands = (base: BoardDoc): BoardCommand[] => {
    if (!showHeader) return [];
    const ops: LessonStep['ops'] = [];
    if (headerTitle.trim()) ops.push({ op: 'title', title: headerTitle.trim().slice(0, 200) });
    const meta: string[] = [];
    if (headerDate) {
      const date = new Date(`${headerDate}T12:00:00`);
      meta.push(Number.isNaN(date.getTime()) ? headerDate : date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }));
    }
    meta.push(`${duration} دقيقة`);
    if (meta.length > 0) ops.push({ op: 'write', text: meta.join(' · '), x: 1110, y: 40, fontSize: 18, color: '#64748b' });
    return ops.length > 0
      ? opsToCommands({ steps: [{ title: 'ترويسة السبورة', say: '', ops }] }, base, { idPrefix: 'header' })
      : [];
  };

  const redraw = async () => {
    if (!script) return;
    const base = emptyBase();
    const commands = opsToCommands(script, base);
    const extras = await diagramCommands(script, base).catch(() => []);
    onApply([{ type: 'board.clear' }, ...commands, ...extras]);
  };

  const addDiagram = (diagram: RenderedDiagram & { kind: DiagramKind }) => {
    const w = Math.min(900, Math.max(160, diagram.w));
    const h = Math.min(600, Math.max(80, Math.round((diagram.h / diagram.w) * w)));
    const spot = findFreeSpot(getDoc(), w, h, { x: 900, y: 240 });
    onApply([{
      type: 'element.add',
      element: {
        id: `diagram-${Date.now()}`,
        kind: 'image',
        ...spot,
        w,
        h,
        src: diagram.src,
        alt: diagram.kind === 'mermaid' ? 'Mermaid diagram' : 'LaTeX formula',
      },
    }]);
    setDiagramOpen(false);
  };

  const generate = async (requested: GenerateMode = mode, overridePrompt?: string) => {
    const requestPrompt = overridePrompt ?? effectivePrompt;
    if (!requestPrompt || !token || busy) return;
    const snapshot = getDoc();
    let replaceAll = false;
    if (requested === 'lesson' && getDoc().elements.length > 0) {
      replaceAll = window.confirm('السبورة فيها عناصر. اضغط «موافق» لمسح كل عناصر السبورة وبناء الدرس الجديد، أو «إلغاء» لإضافة الدرس فوقها.');
      if (replaceAll) onApply([{ type: 'board.clear' }]);
    }
    const base = replaceAll ? emptyBase() : getDoc();
    const header = headerCommands(base);
    if (header.length > 0) onApply(header);
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(true);
    let effectiveSources = sources;
    if (!pdfContext && sources.length === 0) {
      try {
        const found = await apiFetch<{ sources: Source[] }>(
          `/api/orgs/${orgId}/ai/search?q=${encodeURIComponent(requestPrompt)}&lang=ar`,
          { token },
        );
        effectiveSources = found.sources;
        setSources(found.sources);
        setSearchNotice(found.sources.length === 0 ? 'لم أجد مصادر كافية في ويكيبيديا. ارفع كتاب PDF أو أضف ملاحظاتك، وسأبني الدرس منها.' : null);
      } catch {
        // Search is best-effort; the lesson still generates from the prompt.
      }
    }
    setStopped(false);
    stoppedRef.current = false;
    setError(null);
    setMeta(null);
    setLogNotice(null);
    if (requested !== 'continue') {
      setScript(null);
      setAgentLog([]);
      clearLessonProgress();
      setResume(null);
    }
    try {
      await streamLesson({
        orgId,
        token,
        signal: controller.signal,
        body: {
          prompt: requestPrompt,
          durationMinutes: duration,
          audience,
          language: 'ar',
          mode: requested,
          grade: grade.trim() || undefined,
          useKnowledge,
          boardSummary: boardSummary(base, selection),
          doc: base,
          pdfText: pdfContext?.text,
          pdfPages: pdfContext?.pages,
          sources: effectiveSources.map((source) => ({ title: source.title, url: source.url })),
        },
        onStep: (step, commands, stepIndex) => {
          setScript((previous) => ({
            title: previous?.title,
            steps: [...(previous?.steps ?? []), step],
          }));
          logSeq.current += 1;
          setAgentLog((previous) => [...previous, {
            id: logSeq.current,
            title: step.title,
            ops: step.ops.length,
            applied: agentControl,
            at: Date.now(),
            stepIndex,
          }]);
          if (agentControl) applyLive(commands, stepIndex);
          saveLessonProgress({
            title: getDoc().title || requestPrompt.slice(0, 80),
            stepIndex,
            total: 0,
            mode: requested,
            updatedAt: Date.now(),
          });
          speak(step.say, { interrupt: false });
        },
        onDone: (done) => {
          setScript(done.script);
          setMeta({ provider: done.provider, model: done.model, latencyMs: done.latencyMs });
          if (done.script.steps.length > 0) {
            const completed = done.script.steps.length - 1;
            saveLessonProgress({
              title: getDoc().title || requestPrompt.slice(0, 80),
              stepIndex: completed,
              total: done.script.steps.length,
              mode: requested,
              updatedAt: Date.now(),
            });
            setResume(null);
          }
          if (agentControl) {
            void liveQueueRef.current
              .then(async () => {
                const extras = await diagramCommands(done.script, getDoc()).catch(() => []);
                if (extras.length > 0) onApply(extras);
                if (requested !== 'continue') {
                  const citations = citationCommands(effectiveSources, getDoc());
                  if (citations.length > 0) onApply(citations);
                }
              })
              .catch(() => undefined);
          }
        },
      });
    } catch (err) {
      if (controller.signal.aborted) {
        setStopped(true);
      } else {
        if (agentControl) {
          await liveQueueRef.current.catch(() => undefined);
          onApply([{ type: 'board.restore', doc: snapshot }]);
        }
        setError(err instanceof ApiError
          ? errorMessage(err.code, err.detail, 'تعذّر توليد الدرس')
          : 'تعذّر توليد الدرس');
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
      setBusy(false);
      setResume(loadLessonProgress());
    }
  };

  return (
    <aside ref={panelRef} data-agent-panel data-collapsed={collapsed ? 'true' : 'false'} className={`fixed inset-x-0 bottom-[var(--board-bottom-bar,5.5rem)] z-40 flex w-full flex-col gap-3 overflow-y-auto rounded-t-3xl border-t border-slate-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-elev-3 xl:bottom-[var(--board-bottom-bar,5.5rem)] xl:left-auto xl:right-3 xl:top-20 xl:w-[min(22rem,calc(100%-1.5rem))] xl:rounded-2xl xl:border xl:pb-4 ${collapsed ? 'max-h-[5.5rem] overflow-hidden' : 'max-h-[min(60dvh,calc(100dvh-8rem))] xl:max-h-none'}`} aria-label="المدرس الذكي">
      <div className="mx-auto -mt-1 mb-1 h-1 w-10 shrink-0 rounded-full bg-slate-300 sm:hidden" />
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">المدرس الذكي</h2>
          <p className="text-xs text-slate-500">درس، امتحان، أسئلة، أو واجب — من فكرة أو PDF.</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setDiagramOpen((open) => !open)} className="rounded-lg border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700 hover:bg-violet-100">مخطط</button>
          <button type="button" onClick={() => setCollapsed((value) => !value)} aria-expanded={!collapsed} className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100">{collapsed ? 'فتح' : 'طيّ'}</button>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100">×</button>
        </div>
      </div>

      {resume && !busy && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <p className="font-semibold">درس غير مكتمل: {resume.title}</p>
          <p className="mt-0.5 text-amber-700">
            توقفت عند الخطوة {resume.stepIndex + 1}{resume.total > 0 ? ` من ${resume.total}` : ''}.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                const title = resume.title;
                setResume(null);
                setMode('lesson');
                void generate('continue', `أكمل درس ${title} من حيث توقفت`);
              }}
              className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-700"
            >
              أكمل
            </button>
            <button
              type="button"
              onClick={() => {
                clearLessonProgress();
                setResume(null);
              }}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
            >
              تجاهل
            </button>
          </div>
        </div>
      )}

      {diagramOpen && <DiagramLab onAdd={addDiagram} onClose={() => setDiagramOpen(false)} />}

      <div role="group" aria-label="نوع المخرجات" className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
        {TEACHER_MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={busy}
            aria-pressed={mode === item.id}
            onClick={() => {
              setMode(item.id);
              setScript(null);
              setAgentLog([]);
              setStopped(false);
            }}
            className={`rounded-lg px-1 py-1.5 text-[11px] font-semibold transition ${mode === item.id ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'} disabled:opacity-50`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      {selection && (
        <div className="flex items-start gap-2 rounded-xl border border-violet-200 bg-violet-50 px-2.5 py-2 text-[11px] text-violet-900">
          <span className="min-w-0 flex-1">
            المحدد: <strong>{KIND_LABEL[selection.kind]}</strong> — {selectionDetail(selection)}
          </span>
          <span className="shrink-0 text-violet-500">سياق للوكيل</span>
        </div>
      )}

      {pdfContext && (
        <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-2 text-[11px] text-sky-900">
          <span className="min-w-0 flex-1">
            PDF: <strong>{pdfContext.title}</strong> · {pdfContext.pages} صفحة · {pdfContext.text.length} حرف
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setMode('lesson');
                setPrompt(`ابنِ درساً كاملاً من محتوى ملف ${pdfContext.title}`);
              }}
              className="rounded-md bg-sky-600 px-1.5 py-1 text-[10px] font-semibold text-white"
            >
              درس من PDF
            </button>
            {onClearPdf && (
              <button type="button" onClick={onClearPdf} aria-label="إزالة PDF" className="rounded px-1 text-sky-600 hover:bg-sky-100">×</button>
            )}
          </span>
        </div>
      )}

      <textarea
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        rows={3}
        maxLength={2000}
        placeholder={pdfContext ? 'اكتب طلباً، أو اتركه فارغاً لاستخدام محتوى PDF' : MODE_META[mode].placeholder}
        className="min-h-20 resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm"
        aria-label="طلب الدرس"
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void toggleListening()}
          disabled={busy}
          aria-pressed={listening}
          className={`rounded-xl border px-3 py-1.5 text-xs disabled:opacity-50 ${listening ? 'border-red-200 bg-red-50 text-red-700' : 'border-slate-200 text-slate-600'}`}
        >
          {listening ? 'إيقاف الاستماع' : '🎙 استمع'}
        </button>
        {interim && <span className="truncate text-[11px] text-slate-500">{interim}</span>}
        {listening && <span className="text-[11px] text-red-600">جارٍ الاستماع…</span>}
      </div>
      {speechError && <p className="text-[11px] text-amber-700">{speechError}</p>}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void search()}
          disabled={searching || !effectivePrompt}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-600 disabled:opacity-50"
        >
          {searching ? 'جارٍ البحث…' : 'ابحث في ويكيبيديا'}
        </button>
        {sources.length > 0 && <span className="text-[11px] text-emerald-700">{sources.length} مصادر</span>}
        {onPdfRequest && <button type="button" onClick={onPdfRequest} className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800">عندي PDF</button>}
      </div>
      {searchError && <ErrorNote>{searchError}</ErrorNote>}
      {searchNotice && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-5 text-amber-900">
          {searchNotice}
          {onPdfRequest && <button type="button" onClick={onPdfRequest} className="mt-1 block rounded-lg bg-amber-600 px-2 py-1 text-[10px] font-semibold text-white">ارفع كتاب PDF</button>}
        </div>
      )}
      {sources.length > 0 && (
        <ul className="max-h-32 space-y-1 overflow-auto text-[11px]">
          {sources.map((source) => (
            <li key={source.url} className="rounded-lg bg-emerald-50 px-2 py-1">
              <a href={source.url} target="_blank" rel="noreferrer" className="font-semibold text-emerald-800 underline">
                {source.title}
              </a>
              <span className="block line-clamp-2 text-slate-500">{source.extract}</span>
            </li>
          ))}
        </ul>
      )}

      <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2" open={showHeader}>
        <summary className="cursor-pointer text-xs font-semibold text-slate-700">ترويسة السبورة: عنوان وتاريخ ومدة</summary>
        <div className="mt-3 grid gap-2">
          <label className="flex flex-col gap-1 text-[11px] text-slate-500">
            عنوان الدرس على السبورة
            <input value={headerTitle} onChange={(event) => setHeaderTitle(event.target.value)} maxLength={200} placeholder="مثال: دورة الماء في الطبيعة" className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-[11px] text-slate-500">
              التاريخ
              <input type="date" value={headerDate} onChange={(event) => setHeaderDate(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800" />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-slate-500">
              المدة
              <span className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800">{duration} دقيقة</span>
            </label>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-slate-600">
            <input type="checkbox" checked={showHeader} onChange={(event) => setShowHeader(event.target.checked)} />
            أضف الترويسة تلقائياً عند توليد الدرس
          </label>
        </div>
      </details>

      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
        <span>المدة بالدقائق</span>
        <input
          type="number"
          min={1}
          max={90}
          value={duration}
          onChange={(event) => {
            const value = Number(event.target.value);
            setDuration(Number.isFinite(value) ? Math.min(90, Math.max(1, Math.round(value))) : 1);
            resetTimer();
          }}
          className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-sm text-slate-800"
          aria-label="مدة الدرس"
        />
      </div>

      <label className="flex items-center justify-between gap-2 text-xs text-slate-500">
        الصف
        <input
          value={grade}
          onChange={(event) => setGrade(event.target.value)}
          maxLength={60}
          placeholder="مثال: الخامس"
          className="w-28 rounded-lg border border-slate-200 px-2 py-1 text-sm text-slate-800"
          aria-label="الصف الدراسي"
        />
      </label>

      <label className="flex items-center justify-between gap-2 text-xs text-slate-500">
        الجمهور
        <select
          value={audience}
          onChange={(event) => setAudience(event.target.value as 'class' | 'student')}
          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-800"
          aria-label="جمهور الدرس"
        >
          <option value="class">فصل</option>
          <option value="student">طالب واحد</option>
        </select>
      </label>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5" aria-label="مؤقت الدرس">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            {MODE_META[mode].label} {audience === 'student' ? 'لطالب واحد' : 'لفصل'}
          </span>
          <span className="font-mono text-lg font-bold tabular-nums text-slate-900" role="timer" aria-live="polite" dir="ltr">
            {formatLessonClock(clock?.remainingSeconds ?? duration * 60)}
          </span>
        </div>
        {clock && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
            <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${clock.progress}%` }} />
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {!clock && (
            <button type="button" onClick={startTimer} className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">
              ابدأ المؤقت
            </button>
          )}
          {clock && timerRunning && (
            <button type="button" onClick={pauseTimer} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700">
              إيقاف مؤقت
            </button>
          )}
          {clock && !timerRunning && !timerFinished && (
            <button type="button" onClick={resumeTimer} className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-800">
              استئناف
            </button>
          )}
          {timerFinished && (
            <button type="button" onClick={startTimer} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">
              ابدأ من جديد
            </button>
          )}
          {clock && (
            <button type="button" onClick={resetTimer} className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100">
              تصفير
            </button>
          )}
        </div>
        {timerFinished && <p className="mt-1.5 text-[11px] font-semibold text-amber-700">انتهى وقت الدرس.</p>}
      </div>

      <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-2.5 py-2 text-xs">
        <span className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={agentControl}
            onChange={(event) => setAgentControl(event.target.checked)}
            aria-label="السماح للوكيل بتعديل السبورة"
            className="h-4 w-4 accent-emerald-600"
          />
          <span className="font-semibold text-slate-700">تحكم الوكيل</span>
        </span>
        <span className={agentControl ? 'text-emerald-700' : 'text-amber-700'}>
          {agentControl ? 'يعدّل السبورة' : 'معاينة فقط'}
        </span>
      </label>

      <label className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-2 text-xs text-sky-900">
        <input
          type="checkbox"
          checked={useKnowledge}
          onChange={(event) => setUseKnowledge(event.target.checked)}
          aria-label="استخدام قاعدة معرفة المؤسسة"
          className="h-4 w-4 accent-sky-600"
        />
        <span className="font-semibold">استخدم قاعدة معرفة المؤسسة</span>
        <span className="text-sky-600">RAG</span>
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => (busy ? stop() : void generate('lesson'))}
          disabled={!effectivePrompt}
          className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'إيقاف' : MODE_META[mode].action}
        </button>
        {script && !busy && (
          <>
            <button
              type="button"
              onClick={() => void generate('continue')}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
            >
              أكمل
            </button>
            <button
              type="button"
              onClick={() => { void redraw(); }}
              disabled={!agentControl}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:opacity-40"
            >
              أعد الرسم
            </button>
            <button
              type="button"
              onClick={() => speak(script.steps.map((step) => step.say).join('\n'))}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              صوت
            </button>
          </>
        )}
        <button type="button" onClick={stopSpeaking} className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-500">
          كتم
        </button>
      </div>
      {busy && <p className="text-[11px] text-emerald-700">جارٍ إعداد {MODE_META[mode].label}… {script?.steps.length ?? 0} خطوة حتى الآن. يمكنك الإيقاف ثم «أكمل».</p>}
      {stopped && !busy && <p className="text-[11px] text-amber-700">تم الإيقاف. «أكمل» يبني على حالة السبورة الحالية.</p>}

      {meta && <p className="text-[11px] text-slate-400">تم التوليد في {(meta.latencyMs / 1000).toFixed(1)} ثانية</p>}

      {script && (
        <ol className="max-h-48 space-y-1 overflow-auto text-xs text-slate-600">
          {script.steps.map((step, index) => (
            <li key={`${step.title}-${index}`} className="rounded-lg bg-slate-50 px-2 py-1.5">
              <span className="font-semibold text-slate-800">{index + 1}. {step.title}</span>
              <span className="block text-[11px] text-slate-500">{step.ops.length} عملية</span>
            </li>
          ))}
        </ol>
      )}

      {agentLog.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5" aria-label="سجل الوكيل">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">سجل الوكيل</span>
            <span className="text-[10px] text-slate-400">{agentLog.length} خطوة</span>
          </div>
          <ol className="mt-2 max-h-36 space-y-1 overflow-auto text-[11px]">
            {agentLog.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  disabled={!onFocusStep}
                  onClick={() => onFocusStep?.(entry.stepIndex)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-white px-2 py-1 text-right disabled:opacity-70"
                  aria-label={`عرض الخطوة ${entry.stepIndex + 1}: ${entry.title}`}
                >
                  <span className="min-w-0 truncate text-slate-700">{entry.title}</span>
                  <span className="shrink-0 text-slate-400">{entry.ops} op · {entry.applied ? 'طُبقت' : 'معاينة'}</span>
                </button>
              </li>
            ))}
          </ol>
          {onUndoAgent && agentLog.some((entry) => entry.applied) && (
            <button
              type="button"
              onClick={() => { setLogNotice('طلب التراجع عن آخر خطوة — استخدم زر التراجع إذا عدّلت بعد الوكيل.'); onUndoAgent(); }}
              className="mt-2 w-full rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] font-semibold text-amber-800"
            >
              تراجع عن آخر خطوة للوكيل
            </button>
          )}
          {logNotice && <p className="mt-1.5 text-[10px] text-amber-700">{logNotice}</p>}
        </div>
      )}
    </aside>
  );
}
