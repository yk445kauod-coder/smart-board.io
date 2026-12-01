import { useState } from 'react';
import type { BoardCommand, BoardDoc } from '../../shared/board/model';
import { opsToCommands, type LessonScript } from '../../shared/ai/protocol';
import { apiFetch } from '../app/api';
import { ErrorNote } from '../app/components/Shell';
import { speak, stopSpeaking } from './speech';

interface AgentPanelProps {
  orgId: string;
  token: string | null;
  getDoc: () => BoardDoc;
  onApply: (commands: BoardCommand[]) => void;
  onClose: () => void;
}

interface LessonResponse {
  script: LessonScript;
  provider: string;
  model: string;
  latencyMs: number;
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

export function AgentPanel({ orgId, token, getDoc, onApply, onClose }: AgentPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(10);
  const [script, setScript] = useState<LessonScript | null>(null);
  const [meta, setMeta] = useState<{ provider: string; model: string; latencyMs: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const search = async () => {
    if (!prompt.trim() || !token) return;
    setSearching(true);
    setSearchError(null);
    try {
      const result = await apiFetch<{ sources: Source[] }>(
        `/api/orgs/${orgId}/ai/search?q=${encodeURIComponent(prompt.trim())}&lang=ar`,
        { token },
      );
      setSources(result.sources);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'تعذّر البحث');
    } finally {
      setSearching(false);
    }
  };

  const generate = async () => {
    if (!prompt.trim() || !token) return;
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<LessonResponse>(`/api/orgs/${orgId}/ai/lesson`, {
        method: 'POST',
        token,
        body: {
          prompt: prompt.trim(),
          durationMinutes: duration,
          language: 'ar',
          mode: 'lesson',
          boardSummary: boardSummary(getDoc()),
          sources: sources.map((source) => ({ title: source.title, url: source.url })),
        },
      });
      setScript(result.script);
      setMeta({ provider: result.provider, model: result.model, latencyMs: result.latencyMs });
      onApply(opsToCommands(result.script, getDoc()));
      const first = result.script.steps[0]?.say;
      if (first) speak(first);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر توليد الدرس');
    } finally {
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

      <textarea
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        rows={3}
        maxLength={2000}
        placeholder="مثال: اشرح دورة الماء لطلاب الصف الخامس في 10 دقائق"
        className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        aria-label="طلب الدرس"
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void search()}
          disabled={searching || !prompt.trim()}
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
          onClick={() => void generate()}
          disabled={busy || !prompt.trim()}
          className="flex-1 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'جارٍ التحضير…' : 'حضّر السبورة'}
        </button>
        {script && (
          <>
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
          إيقاف
        </button>
      </div>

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
