import type { BoardCommand, BoardDoc } from '../../shared/board/model';

interface SlideBarProps {
  doc: BoardDoc;
  onCommand: (command: BoardCommand) => void;
  readOnly?: boolean;
  onExportPdf?: () => void;
  onExportImages?: () => void;
  onExportSvg?: () => void;
  exporting?: boolean;
}

export function SlideBar({ doc, onCommand, readOnly = false, onExportPdf, onExportImages, onExportSvg, exporting = false }: SlideBarProps) {
  const slides = doc.slides.length > 0 ? doc.slides : [{
    id: 'slide-1', title: '', background: doc.background, elements: doc.elements, document: doc.document, mode: 'canvas' as const,
  }];
  const index = Math.min(Math.max(doc.activeSlide, 0), slides.length - 1);
  const canDelete = slides.length > 1;

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-3 py-2" dir="rtl" aria-label="شريط السلايدات">
      <div className="flex items-center gap-1">
        <button type="button" className="slide-btn" onClick={() => onCommand({ type: 'board.slide.select', index: Math.max(0, index - 1) })} disabled={readOnly || index === 0} aria-label="السابق">‹</button>
        <span className="min-w-14 text-center text-xs font-bold text-slate-700" data-testid="slide-counter">{index + 1} / {slides.length}</span>
        <button type="button" className="slide-btn" onClick={() => onCommand({ type: 'board.slide.select', index: Math.min(slides.length - 1, index + 1) })} disabled={readOnly || index === slides.length - 1} aria-label="التالي">›</button>
      </div>

      <div className="flex max-w-[45vw] items-center gap-1 overflow-x-auto py-0.5" aria-label="صفحات السلايدات">
        {slides.map((slide, slideIndex) => (
          <button
            key={slide.id}
            type="button"
            onClick={() => onCommand({ type: 'board.slide.select', index: slideIndex })}
            disabled={readOnly}
            className={`h-7 min-w-7 rounded-lg border px-2 text-[11px] font-bold ${slideIndex === index ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
            aria-label={`صفحة ${slideIndex + 1}`}
            aria-pressed={slideIndex === index}
          >
            {slideIndex + 1}
          </button>
        ))}
      </div>

      {!readOnly && (
        <div className="flex items-center gap-1">
          <button type="button" className="slide-btn-wide" onClick={() => onCommand({ type: 'board.slide.add' })} aria-label="صفحة جديدة">＋ صفحة</button>
          <button type="button" className="slide-btn-wide" onClick={() => onCommand({ type: 'board.slide.duplicate' })} aria-label="نسخ الصفحة">نسخ</button>
          <button type="button" className="slide-btn-wide text-rose-600" onClick={() => onCommand({ type: 'board.slide.delete' })} disabled={!canDelete} aria-label="حذف الصفحة">حذف</button>
        </div>
      )}

      <div className="mr-auto flex items-center gap-1">
        <button type="button" className="slide-btn-wide" onClick={onExportImages} disabled={!onExportImages || exporting} aria-label="تصدير صور">صور</button>
        <button type="button" className="slide-btn-wide" onClick={onExportSvg} disabled={!onExportSvg || exporting} aria-label="تصدير SVG">SVG</button>
        <button type="button" className="slide-btn-wide bg-slate-900 text-white hover:bg-slate-800" onClick={onExportPdf} disabled={!onExportPdf || exporting} aria-label="تصدير PDF">{exporting ? 'جارٍ…' : 'PDF'}</button>
      </div>
    </div>
  );
}
