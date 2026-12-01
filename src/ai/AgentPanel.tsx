import { useEffect, useRef, useState } from 'react';
import type { BoardCommand, BoardDoc } from '../../shared/board/model';
import { opsToCommands, type LessonScript } from '../../shared/ai/protocol';
import { apiFetch } from '../app/api';
import { ErrorNote } from '../app/components/Shell';
import { speak, stopSpeaking } from './speech';
import { streamLesson } from './stream';
import { appendTranscript, createSpeechRecognizer, type SpeechRecognizer } from './recognition';
import type { PdfSelection } from '../pdf/PdfLab';

interface AgentPanelProps {
  orgId: string;
  token: string | null;
  getDoc: () => BoardDoc;
  pdfContext?: PdfSelection | null;
  onClearPdf?: () => void;
  onApply: (commands: BoardCommand[]) => void;
  onClose: () => void;
}

interface Source {
  title: string;
  url: string;
  extract: string;
}

function boardSummary(doc: BoardDoc): string {
  const texts = doc.elements
    .filter((element) => element.kind === 'text' || element.kind === 'sticky')
    .slice(-12)
    .map((element) => `- ${element.text.slice(0, 120)}`);
  return [`العنوان: ${doc.title}`, `عدد العناصر: ${doc.elements.length}`, ...texts].join('\n');
}

export function AgentPanel({ orgId, token, getDoc, pdfContext, onClearPdf, onApply, onClose }: AgentPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(10);
  const [script, setScript] = useState<LessonScript | null>(null);
  const [meta, setMeta] = useState<{ provider: string; model: string; latencyMs: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const recognizerRef = useRef<SpeechRecognizer | null>(null);
  const effectivePrompt = prompt.trim() || (pdfContext ? `اشرح محتوى ملف ${pdfContext.title}` : '');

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
    return () => {
      controllerRef.current?.abort();
      recognizerRef.current?.stop();
    };
  }, []);

  const toggleListening = () => {
    if (listening) {
      recognizerRef.current?.stop();
      setListening(false);
      return;
    }
    setSpeechError(null);
    setInterim('');
    const started = recognizerRef.current?.start('ar-SA') ?? false;
    setListening(started);
    if (!started) setSpeechError('التعرف على الكلام غير مدعوم في هذا المتصفح. استخدم Chrome أو اكتب الطلب.');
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
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'تعذّر البحث');
    } finally {
      setSearching(false);
    }
  };

  const stop = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setBusy(false);
    setStopped(true);
    stopSpeaking();
  };

  const generate = async (mode: 'lesson' | 'continue' = 'lesson') => {
    if (!effectivePrompt || !token || busy) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(true);
    setStopped(false);
    setError(null);
    setMeta(null);
    if (mode === 'lesson') setScript(null);
    try {
      await streamLesson({
        orgId,
        token,
        signal: controller.signal,
        body: {
          prompt: effectivePrompt,
          durationMinutes: duration,
          language: 'ar',
          mode,
          boardSummary: boardSummary(getDoc()),
          doc: getDoc(),
          pdfText: pdfContext?.text,
          pdfPages: pdfContext?.pages,
          sources: sources.map((source) => ({ title: source.title, url: source.url })),
        },
        onStep: (step, commands) => {
          setScript((previous) => ({
            title: previous?.title,
            steps: [...(previous?.steps ?? []), step],
          }));
          onApply(commands);
          speak(step.say, { interrupt: false });
        },
        onDone: (done) => {
          setScript(done.script);
          setMeta({ provider: done.provider, model: done.model, latencyMs: done.latencyMs });
        },
      });
    } catch (err) {
      if (controller.signal.aborted) {
        setStopped(true);
      } else {
        setError(err instanceof Error ? err.message : 'تعذّر توليد الدرس');
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
      setBusy(false);
    }
  };

  return (
    <aside className="absolute bottom-24 left-3 z-30 flex w-[min(22rem,calc(100%-1.5rem))] flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-elev-3" aria-label="المدرس الذكي">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">المدرس الذكي</h2>
          <p className="text-xs text-slate-500">ارسم درساً كاملاً على السبورة واشرحه بصوتك.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100">×</button>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      {pdfContext && (
        <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-2 text-[11px] text-sky-900">
          <span className="min-w-0 flex-1">
            PDF: <strong>{pdfContext.title}</strong> · {pdfContext.pages} صفحة · {pdfContext.text.length} حرف
          </span>
          {onClearPdf && (
            <button type="button" onClick={onClearPdf} aria-label="إزالة PDF" className="rounded px-1 text-sky-600 hover:bg-sky-100">×</button>
          )}
        </div>
      )}

      <textarea
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        rows={3}
        maxLength={2000}
        placeholder={pdfContext ? 'اكتب طلباً، أو اتركه فارغاً لشرح محتوى PDF' : 'مثال: اشرح دورة الماء لطلاب الصف الخامس في 10 دقائق'}
        className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        aria-label="طلب الدرس"
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleListening}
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
      </div>
      {searchError && <ErrorNote>{searchError}</ErrorNote>}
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

      <label className="flex items-center justify-between gap-2 text-xs text-slate-500">
        المدة بالدقائق
        <input
          type="number"
          min={1}
          max={90}
          value={duration}
          onChange={(event) => setDuration(Number(event.target.value))}
          className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-sm text-slate-800"
          aria-label="مدة الدرس"
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => (busy ? stop() : void generate('lesson'))}
          disabled={!effectivePrompt}
          className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'إيقاف الرسم' : 'حضّر السبورة'}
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
              onClick={() => onApply(opsToCommands(script, getDoc()))}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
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
      {busy && <p className="text-[11px] text-emerald-700">جارٍ رسم الخطوات… يمكنك الإيقاف في أي وقت ثم «أكمل».</p>}
      {stopped && !busy && <p className="text-[11px] text-amber-700">تم الإيقاف. «أكمل» يبني على حالة السبورة الحالية.</p>}

      {meta && <p className="text-[11px] text-slate-400">{meta.provider} · {meta.model} · {meta.latencyMs}ms</p>}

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
    </aside>
  );
}
