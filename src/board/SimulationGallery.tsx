import { SIMULATION_PRESETS, type SimulationPreset } from './simulationPresets';

export function SimulationGallery({ onPick, onClose }: { onPick: (preset: SimulationPreset) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/70 p-2 sm:p-6" dir="rtl" role="dialog" aria-modal="true" aria-label="مختبر المحاكاة">
      <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">مختبر المحاكاة</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">محاكيات جاهزة تعمل داخل sandbox مع p5.js وMatter.js — بلا شبكة وبلا مفاتيح.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600">إغلاق</button>
        </header>
        <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          {SIMULATION_PRESETS.map((preset) => (
            <article key={preset.id} className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-emerald-300 hover:bg-emerald-50/40">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold text-emerald-700">{preset.subject}</span>
                <span className="text-[10px] font-semibold text-slate-400">p5 + Matter</span>
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">{preset.title}</h3>
              <p className="mt-1 flex-1 text-xs leading-5 text-slate-600">{preset.description}</p>
              <button type="button" onClick={() => onPick(preset)} className="mt-3 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                إضافة إلى السبورة
              </button>
            </article>
          ))}
        </div>
        <footer className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500 sm:px-5">
          الوكيل يستطيع أيضاً كتابة محاكاة جديدة بـ p5.js/Matter.js. كل محاكاة تعمل معزولة ولا تصل إلى الشبكة أو التخزين.
        </footer>
      </div>
    </div>
  );
}
