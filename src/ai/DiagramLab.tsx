import { useState } from 'react';
import { renderDiagram, type DiagramKind, type RenderedDiagram } from '../board/diagrams';

interface DiagramLabProps {
  onAdd: (diagram: RenderedDiagram & { kind: DiagramKind }) => void;
  onClose: () => void;
}

const EXAMPLES: Record<DiagramKind, string> = {
  mermaid: 'flowchart TD\n  A[الماء] --> B[بخار]\n  B --> C[سحاب]\n  C --> D[مطر]',
  latex: '\\frac{1}{4} + \\frac{2}{4} = \\frac{3}{4}',
};

export function DiagramLab({ onAdd, onClose }: DiagramLabProps) {
  const [kind, setKind] = useState<DiagramKind>('mermaid');
  const [source, setSource] = useState(EXAMPLES.mermaid);
  const [preview, setPreview] = useState<RenderedDiagram | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchKind = (next: DiagramKind) => {
    setKind(next);
    setSource(EXAMPLES[next]);
    setPreview(null);
    setError(null);
  };

  const previewDiagram = async () => {
    if (!source.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      setPreview(await renderDiagram(kind, source));
    } catch {
      setPreview(null);
      setError(kind === 'mermaid' ? 'صيغة Mermaid غير صالحة.' : 'صيغة LaTeX غير صالحة.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-violet-200 bg-violet-50/70 p-3" aria-label="مختبر المخططات">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-violet-950">مخطط أو معادلة</h3>
          <p className="text-[11px] text-violet-700">Mermaid وLaTeX يُرسمان داخل المتصفح ثم يُضافان كصورة.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="إغلاق المخطط" className="rounded-lg px-2 py-1 text-violet-500 hover:bg-violet-100">×</button>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-violet-100 p-1 text-xs">
        {(['mermaid', 'latex'] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => switchKind(option)}
            className={`rounded-lg px-2 py-1.5 font-medium ${kind === option ? 'bg-white text-violet-900 shadow-sm' : 'text-violet-600'}`}
          >
            {option === 'mermaid' ? 'Mermaid' : 'LaTeX'}
          </button>
        ))}
      </div>

      <textarea
        value={source}
        onChange={(event) => { setSource(event.target.value); setPreview(null); }}
        dir="ltr"
        rows={5}
        spellCheck={false}
        aria-label={kind === 'mermaid' ? 'كود Mermaid' : 'كود LaTeX'}
        className="mt-2 w-full resize-y rounded-xl border border-violet-200 bg-white p-2 font-mono text-[11px] leading-5 text-slate-800 outline-none focus:border-violet-500"
      />

      {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}

      {preview && (
        <div className="mt-2 max-h-48 overflow-auto rounded-xl border border-violet-200 bg-white p-2">
          <img src={preview.src} alt="معاينة المخطط" className="mx-auto max-h-44 max-w-full object-contain" />
        </div>
      )}

      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={previewDiagram}
          disabled={busy || !source.trim()}
          className="flex-1 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'جارٍ الرسم…' : 'معاينة'}
        </button>
        <button
          type="button"
          onClick={() => { if (preview) onAdd({ ...preview, kind }); }}
          disabled={!preview}
          className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
        >
          أضف للسبورة
        </button>
      </div>
    </section>
  );
}
