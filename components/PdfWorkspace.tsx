import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Icon } from './Icon';
import { getDocument, GlobalWorkerOptions, PDFDocumentProxy } from 'pdfjs-dist';
import { buildKnowledgeContext } from '../services/knowledge';
import { KnowledgeDoc, PDFPageAnnotation, PDFAnnotation, LessonMode } from '../types';
import { joinTextItems, type PdfTextItem } from '../src/pdf/text';
import {
  annotationDrawOps,
  buildPdfAskPrompt,
  checkPdfLimits,
  chunkPdfPages,
  classifyPdfError,
  composePageImage,
  cropToPixels,
  drawOpsToContext,
  PDF_PROBLEM_TEXT,
  rankPdfChunks,
  rectFromPoints,
  stepZoom,
  type PdfAskAction,
  type PdfProblem,
  type NormPoint,
  type NormRect,
} from '../src/pdf/workspace';

const WORKER_SRC = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
GlobalWorkerOptions.workerSrc = WORKER_SRC;

interface PdfWorkspaceProps {
  isOpen: boolean;
  onClose: () => void;
  language: string;
  docs: KnowledgeDoc[];
  onDocAdded: (doc: KnowledgeDoc) => void;
  onAsk: (prompt: string, mode?: string) => void;
  onSendPage: (url: string, title: string, x?: number, y?: number) => void;
}

type Tool = 'pan' | 'pen' | 'highlight' | 'text' | 'note' | 'region' | 'eraser';

const PEN_COLORS = ['#e74c3c', '#2d86f7', '#27ae60', '#e67e22', '#9b59b6', '#facc15', '#1c1b1f'];
const PEN_WIDTHS = [2, 4, 8];
const PDF_ASK_MODE: Record<PdfAskAction, LessonMode> = {
  explain: 'explain',
  summarize: 'summarize',
  diagram: 'visualize',
};

const isRenderCancel = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'RenderingCancelledException';

const PdfWorkspace: React.FC<PdfWorkspaceProps> = ({
  isOpen,
  onClose,
  language,
  docs,
  onDocAdded,
  onAsk,
  onSendPage,
}) => {
  const isAr = language.toLowerCase().startsWith('ar');
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const lang = isAr ? 'ar' : 'en';

  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const loadToken = useRef(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfName, setPdfName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState<PdfProblem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pageTexts, setPageTexts] = useState<string[]>([]);
  const [selectedText, setSelectedText] = useState('');
  const [zoom, setZoom] = useState(1);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [annotations, setAnnotations] = useState<PDFAnnotation[]>([]);
  const [tool, setTool] = useState<Tool>('pan');
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [penWidth, setPenWidth] = useState(PEN_WIDTHS[1]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [drawing, setDrawing] = useState<PDFPageAnnotation | null>(null);
  const [noteDraft, setNoteDraft] = useState<{ x: number; y: number; kind: 'note' | 'text' } | null>(null);
  const [regionStart, setRegionStart] = useState<NormPoint | null>(null);
  const [regionRect, setRegionRect] = useState<NormRect | null>(null);
  const [showKnowledge, setShowKnowledge] = useState(true);

  const pageText = pageTexts[currentPage - 1] ?? '';

  const currentAnnotations = (page: number): PDFPageAnnotation[] =>
    annotations.find(a => a.page === page)?.items || [];

  const redrawOverlay = (pageNum: number) => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    const items = [...currentAnnotations(pageNum)];
    if (drawing && (drawing.kind === 'pen' || drawing.kind === 'highlight') && drawing.points?.length) {
      items.push({
        ...drawing,
        color: drawing.color || penColor,
        strokeWidth: drawing.strokeWidth || penWidth,
      });
    }
    drawOpsToContext(ctx, annotationDrawOps(items, overlay.width, overlay.height));

    if (regionRect) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 2;
      ctx.strokeRect(
        regionRect.x * overlay.width,
        regionRect.y * overlay.height,
        regionRect.w * overlay.width,
        regionRect.h * overlay.height
      );
      ctx.restore();
    }
    if (drawing && drawing.kind === 'eraser' && drawing.points?.length) {
      const w = overlay.width || 1;
      const last = drawing.points[drawing.points.length - 1];
      ctx.beginPath();
      ctx.arc(last.x * w, (last.y || 0) * overlay.height, 0.035 * w, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }
  };

  // Free the previous document when the modal unmounts.
  useEffect(() => {
    return () => {
      void docRef.current?.destroy();
      docRef.current = null;
    };
  }, []);

  // Render the current page (and re-render on zoom). Canvas exists once `pdf` is committed.
  useEffect(() => {
    if (!pdf) return;
    const renderPage = async () => {
      const page = await pdf.getPage(currentPage);
      const baseScale = Math.min(1.5, 1600 / page.view[2]);
      const viewport = page.getViewport({ scale: baseScale * zoom });
      const canvas = canvasRef.current;
      const overlay = overlayRef.current;
      if (!canvas) return;
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      if (overlay) {
        overlay.width = canvas.width;
        overlay.height = canvas.height;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      await page.render({ canvasContext: ctx, viewport }).promise;
      redrawOverlay(currentPage);
    };
    renderPage().catch((err: unknown) => {
      if (!isRenderCancel(err)) setProblem(classifyPdfError(err));
    });
    // redrawOverlay reads the latest state of this render; the overlay effect below keeps it in sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, currentPage, zoom]);

  const loadPdf = async (file: File) => {
    const token = ++loadToken.current;
    setProblem(null);
    setNotice(null);
    const sizeProblem = checkPdfLimits(file.size);
    if (sizeProblem) {
      setProblem(sizeProblem);
      return;
    }
    void docRef.current?.destroy();
    docRef.current = null;
    setPdf(null);
    setPageTexts([]);
    setAnnotations([]);
    setRegionRect(null);
    setSelectedText('');
    setCurrentPage(1);
    setPdfName(file.name);
    setIsLoading(true);
    let opened: PDFDocumentProxy | null = null;
    try {
      const data = await file.arrayBuffer();
      opened = await getDocument({ data }).promise;
      if (token !== loadToken.current) {
        void opened.destroy();
        return;
      }
      const pageProblem = checkPdfLimits(file.size, opened.numPages);
      if (pageProblem) {
        void opened.destroy();
        setProblem(pageProblem);
        return;
      }
      docRef.current = opened;
      setPdf(opened);
      setIsLoading(false);
      setIsParsing(true);
      setProgress(0);
      const texts: string[] = [];
      for (let i = 1; i <= opened.numPages; i += 1) {
        const page = await opened.getPage(i);
        const content = await page.getTextContent();
        texts.push(joinTextItems(content.items as PdfTextItem[]));
        if (token !== loadToken.current) return;
        setProgress(Math.round((i / opened.numPages) * 100));
      }
      setPageTexts(texts);
      onDocAdded({
        id: 'pdf-' + Date.now(),
        name: file.name,
        kind: 'pdf',
        text: texts.join('\n\n'),
        pages: opened.numPages,
        addedAt: Date.now(),
      });
    } catch (err) {
      if (token === loadToken.current) {
        setProblem(classifyPdfError(err));
        setPdf(null);
        docRef.current = null;
      }
      void opened?.destroy();
    } finally {
      if (token === loadToken.current) {
        setIsLoading(false);
        setIsParsing(false);
      }
    }
  };

  const goPage = (delta: number) => {
    if (!pdf) return;
    const next = Math.min(Math.max(1, currentPage + delta), pdf.numPages);
    if (next === currentPage) return;
    setCurrentPage(next);
    setDrawing(null);
    setNoteDraft(null);
    setRegionStart(null);
    setRegionRect(null);
    setSelectedText('');
    setNotice(null);
  };

  const changeZoom = (direction: 1 | -1) => {
    setZoom(z => stepZoom(z, direction));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void loadPdf(file);
    e.target.value = '';
  };

  // ---- annotation event handling on overlay canvas ----
  const getPos = (e: React.PointerEvent): { x: number; y: number } | null => {
    const overlay = overlayRef.current;
    if (!overlay) return null;
    const rect = overlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const eraseAtPoint = (pos: { x: number; y: number }) => {
    const radius = 0.035;
    setAnnotations(prev =>
      prev.map(a => {
        if (a.page !== currentPage) return a;
        const items = a.items.filter(it => {
          if ((it.kind === 'pen' || it.kind === 'highlight') && it.points?.length) {
            return !it.points.some(pt => Math.hypot(pt.x - pos.x, pt.y - pos.y) <= radius);
          }
          if ((it.kind === 'note' || it.kind === 'text') && it.x != null && it.y != null) {
            return Math.hypot(it.x - pos.x, it.y - pos.y) > radius;
          }
          return true;
        });
        return { ...a, items };
      }).filter(a => a.items.length > 0)
    );
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!pdf) return;
    const pos = getPos(e);
    if (!pos) return;
    setNotice(null);
    if (tool === 'note' || tool === 'text') {
      setNoteDraft({ x: pos.x, y: pos.y, kind: tool });
      setNoteText('');
    } else if (tool === 'region') {
      setRegionStart(pos);
      setRegionRect(null);
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    } else if (tool === 'eraser') {
      eraseAtPoint(pos);
      setDrawing({ id: 'e-' + Date.now(), kind: 'eraser', points: [pos] });
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    } else if (tool === 'pen' || tool === 'highlight') {
      const drawItem: PDFPageAnnotation = {
        id: 'a-' + Date.now(),
        kind: tool,
        points: [pos],
        color: penColor,
        strokeWidth: penWidth,
      };
      setDrawing(drawItem);
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pdf) return;
    if (tool === 'region') {
      if (!regionStart) return;
      const pos = getPos(e);
      if (pos) setRegionRect(rectFromPoints(regionStart, pos));
      return;
    }
    if (!drawing) return;
    const pos = getPos(e);
    if (!pos) return;
    if (drawing.kind === 'eraser') {
      eraseAtPoint(pos);
    }
    setDrawing(d => (d ? { ...d, points: [...(d.points || []), pos] } : d));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (tool === 'region') {
      setRegionStart(null);
      return;
    }
    if (!drawing) return;
    try {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch (_) { /* ignore */ }

    if ((drawing.kind === 'pen' || drawing.kind === 'highlight') && drawing.points && drawing.points.length > 0) {
      const item = drawing;
      setAnnotations(prev => {
        const exists = prev.find(a => a.page === currentPage);
        const clean: PDFPageAnnotation = {
          ...item,
          color: item.color || PEN_COLORS[0],
          strokeWidth: item.strokeWidth || PEN_WIDTHS[1],
        };
        if (exists) {
          return prev.map(a =>
            a.page === currentPage ? { ...a, items: [...a.items, clean] } : a
          );
        }
        return [...prev, { id: 'ann-' + Date.now(), page: currentPage, items: [clean] }];
      });
    }
    setDrawing(null);
  };

  const addLabel = () => {
    if (!noteDraft || !noteText.trim()) {
      setNoteDraft(null);
      return;
    }
    setAnnotations(prev => {
      const exists = prev.find(a => a.page === currentPage);
      const item: PDFPageAnnotation = {
        id: (noteDraft.kind === 'note' ? 'n-' : 'x-') + Date.now(),
        kind: noteDraft.kind,
        x: noteDraft.x,
        y: noteDraft.y,
        text: noteText.trim(),
      };
      if (exists) {
        return prev.map(a =>
          a.page === currentPage ? { ...a, items: [...a.items, item] } : a
        );
      }
      return [...prev, { id: 'ann-' + Date.now(), page: currentPage, items: [item] }];
    });
    setNoteDraft(null);
    setNoteText('');
  };

  // Keep overlay in sync with drafts, region and annotations.
  useEffect(() => {
    redrawOverlay(currentPage);
    // redrawOverlay is recreated each render; it only reads the state listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annotations, drawing, currentPage, regionRect]);

  const undoLast = () => {
    setAnnotations(prev =>
      prev
        .map(a => (a.page === currentPage ? { ...a, items: a.items.slice(0, -1) } : a))
        .filter(a => a.items.length > 0)
    );
  };

  /** Sends the whole page, or the selected region, with annotations baked in. */
  const sendToBoard = (region: NormRect | null) => {
    const canvas = canvasRef.current;
    if (!canvas || !pdf) return;
    const crop = region ? cropToPixels(region, canvas.width, canvas.height) : null;
    if (region && !crop) {
      setNotice(t('المنطقة صغيرة جداً. ارسم مساحة أكبر.', 'The region is too small. Draw a larger area.'));
      return;
    }
    try {
      const ops = annotationDrawOps(currentAnnotations(currentPage), canvas.width, canvas.height);
      const url = composePageImage(canvas, ops, crop);
      const suffix = region ? ` (${t('جزء', 'part')})` : '';
      onSendPage(url, pdfName + ' — p.' + currentPage + suffix);
    } catch {
      setNotice(t('تعذّر تجهيز الصورة للسبورة.', 'Could not prepare the image for the board.'));
    }
  };

  const chunks = useMemo(
    () => chunkPdfPages(pdfName, pageTexts.map((text, i) => ({ page: i + 1, text }))),
    [pageTexts, pdfName]
  );

  /** Sends the current page (or selected text) plus related passages to the existing agent flow. */
  const askTeacher = (action: PdfAskAction) => {
    if (!pdf) return;
    const selected = selectedText.trim();
    const query = (selected || pageText).slice(0, 1500);
    const related = rankPdfChunks(query, chunks, 4);
    const prompt = buildPdfAskPrompt({
      action,
      arabic: isAr,
      docName: pdfName,
      page: currentPage,
      pageText,
      selectedText: selected || undefined,
      related,
    });
    onAsk(prompt, PDF_ASK_MODE[action]);
  };

  const clearAnnotations = () => {
    setAnnotations(prev => [...prev.map(a => (a.page === currentPage ? { ...a, items: [] } : a)).filter(a => a.items.length > 0)]);
  };

  if (!isOpen) return null;

  const toolBtn = (tl: Tool, icon: string, label: string) => (
    <button
      type="button"
      onClick={() => setTool(tl)}
      title={label}
      aria-label={label}
      aria-pressed={tool === tl}
      className={`mat-btn p-2 rounded-xl flex items-center justify-center transition-all ${
        tool === tl ? 'bg-primary text-white shadow-elev-1' : 'text-on-surface/70 hover:bg-surface-variant/70'
      }`}
    >
      <Icon name={icon} className="text-xl leading-none" />
    </button>
  );

  const hasRegion = regionRect !== null && regionRect.w > 0 && regionRect.h > 0;
  const hasAnnotations = currentAnnotations(currentPage).length > 0;

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className={`fixed inset-0 z-[200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 ${isFullscreen ? 'p-0' : ''}`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('مساحة عمل PDF', 'PDF Workspace')}
        className={`bg-white flex flex-col overflow-hidden shadow-elev-12 ${
          isFullscreen ? 'w-full h-full rounded-none' : 'w-full max-w-6xl h-[88vh] rounded-3xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-black/5 flex items-center justify-between gap-3">
          <h3 className="font-semibold text-on-surface flex items-center gap-2 text-[15px] min-w-0">
            <Icon name="picture_as_pdf" className={`text-red-500 shrink-0 ${isAr ? 'ms-0' : ''}`} />
            <span className="truncate">{pdfName ? pdfName : t('مساحة عمل PDF', 'PDF Workspace')}</span>
          </h3>
          <div className="flex items-center gap-1.5 shrink-0">
            <label className="mat-btn px-3 py-1.5 rounded-lg bg-primary text-white text-sm cursor-pointer hover:shadow-elev-1 transition-all inline-flex items-center gap-1.5">
              <Icon name="add" className="text-lg" />
              {t('فتح PDF', 'Open PDF')}
              <input type="file" accept="application/pdf" className="hidden" onChange={handleFileChange} />
            </label>
            <button
              type="button"
              onClick={() => setIsFullscreen(f => !f)}
              className="mat-btn p-1.5 rounded-lg text-on-surface/70 hover:bg-surface-variant/70"
              title={isFullscreen ? t('تصغير', 'Exit fullscreen') : t('ملء الشاشة', 'Fullscreen')}
              aria-label={isFullscreen ? t('تصغير', 'Exit fullscreen') : t('ملء الشاشة', 'Fullscreen')}
            >
              <Icon name={isFullscreen ? 'fullscreen_exit' : 'fullscreen'} className="text-[20px]" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="mat-btn px-3 py-1.5 rounded-lg bg-surface-variant/60 text-on-surface/80 text-sm hover:bg-tonal inline-flex items-center gap-1.5"
              title={t('العودة للسبورة', 'Back to board')}
            >
              <Icon name={isAr ? 'chevron_left' : 'chevron_right'} className="text-lg" />
              {t('العودة للسبورة', 'Back to board')}
            </button>
          </div>
        </div>

        <div className="flex-1 flex overflow-hidden">
          {/* Pages */}
          <div className="flex-1 bg-board flex items-center justify-center overflow-auto p-4 relative">
            {isLoading && (
              <div role="status" className="text-center text-on-surface/70">
                <Icon name="hourglass_top" className="text-5xl text-primary block mb-3" />
                {t('جارٍ فتح الملف...', 'Opening the file...')}
              </div>
            )}
            {!isLoading && problem && (
              <div role="alert" className="max-w-md text-center bg-white rounded-2xl shadow-elev-2 p-5">
                <Icon name="error" className="text-4xl text-red-500 block mb-2" />
                <p className="text-sm text-on-surface/80 mb-3">{PDF_PROBLEM_TEXT[problem][lang]}</p>
                <label className="mat-btn px-3 py-1.5 rounded-lg bg-primary text-white text-sm cursor-pointer inline-flex items-center gap-1.5">
                  {t('اختر ملفاً آخر', 'Choose another file')}
                  <input type="file" accept="application/pdf" className="hidden" onChange={handleFileChange} />
                </label>
              </div>
            )}
            {!isLoading && !problem && !pdf && (
              <div className="text-center text-on-surface/40">
                <Icon name="picture_as_pdf" className="text-6xl text-red-300 block mb-3" />
                {t('افتح ملف PDF لبدء العمل', 'Open a PDF file to start working')}
              </div>
            )}
            {pdf && !isLoading && (
              <div className="flex flex-col items-center gap-3">
                {isParsing && (
                  <div className="text-xs text-on-surface/60 bg-white rounded-full px-4 py-1 shadow-elev-1">
                    {t('جارٍ استخراج النص...', 'Extracting text...')} {progress}%
                  </div>
                )}

                {/* Toolbar: tools + colors */}
                <div className="bg-white rounded-full shadow-elev-2 px-3 py-1.5 flex items-center gap-1.5 flex-wrap justify-center">
                  {toolBtn('pan', 'pan_tool_alt', t('تحريك', 'Pan'))}
                  {toolBtn('pen', 'draw', t('قلم', 'Pen'))}
                  {toolBtn('highlight', 'ink_highlighter', t('تظليل', 'Highlighter'))}
                  {toolBtn('text', 'title', t('نص', 'Text'))}
                  {toolBtn('note', 'sticky_note_2', t('ملاحظة', 'Sticky note'))}
                  {toolBtn('eraser', 'ink_eraser', t('ممحاة', 'Eraser'))}
                  {toolBtn('region', 'crop', t('تحديد منطقة', 'Select region'))}
                  {(tool === 'pen' || tool === 'highlight') && (
                    <>
                      <div className="w-px h-5 bg-black/10 mx-0.5" />
                      {PEN_COLORS.map(c => (
                        <button
                          type="button"
                          key={c}
                          onClick={() => setPenColor(c)}
                          aria-label={t('لون', 'Color')}
                          className={`w-5 h-5 rounded-full border-2 transition-all ${penColor === c ? 'scale-110 border-primary' : 'border-transparent'}`}
                          style={{ background: c }}
                        />
                      ))}
                      {PEN_WIDTHS.map(w => (
                        <button
                          type="button"
                          key={w}
                          onClick={() => setPenWidth(w)}
                          aria-label={t('سمك', 'Width')}
                          className={`mat-btn p-1 rounded-lg flex items-center justify-center ${penWidth === w ? 'bg-tonal' : 'hover:bg-surface-variant/70'}`}
                        >
                          <span className="bg-on-surface rounded-full" style={{ width: w + 1, height: w + 1 }} />
                        </button>
                      ))}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={undoLast}
                    disabled={!hasAnnotations}
                    title={t('تراجع', 'Undo')}
                    aria-label={t('تراجع', 'Undo')}
                    className="mat-btn p-1.5 rounded-lg text-on-surface/70 hover:bg-surface-variant/70 disabled:opacity-40"
                  >
                    <Icon name="undo" className="text-xl" />
                  </button>
                  <button
                    type="button"
                    onClick={clearAnnotations}
                    disabled={!hasAnnotations}
                    title={t('مسح التعليقات', 'Clear annotations')}
                    aria-label={t('مسح التعليقات', 'Clear annotations')}
                    className="mat-btn p-1.5 rounded-lg text-on-surface/70 hover:bg-surface-variant/70 disabled:opacity-40"
                  >
                    <Icon name="delete_sweep" className="text-xl" />
                  </button>
                </div>

                {/* Page + overlay */}
                <div className="relative shadow-elev-3 rounded-lg bg-white">
                  <canvas ref={canvasRef} className={zoom > 1 ? 'block' : 'block max-w-full max-h-[55vh]'} />
                  <canvas
                    ref={overlayRef}
                    className={`absolute inset-0 top-0 left-0 w-full h-full ${tool === 'pan' ? 'pointer-events-none' : 'cursor-crosshair'}`}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                  />
                  {noteDraft && (
                    <div
                      className="absolute p-2 bg-yellow-100 rounded-lg shadow-elev-2 flex flex-col gap-1 z-10"
                      style={{ left: `${noteDraft.x * 100}%`, top: `${noteDraft.y * 100}%` }}
                    >
                      <textarea
                        autoFocus
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLabel(); } }}
                        className="text-sm px-2 py-1 rounded border border-black/10 resize-none w-44"
                        rows={2}
                        placeholder={noteDraft.kind === 'note' ? t('اكتب ملاحظة...', 'Write a note...') : t('اكتب نصاً...', 'Write text...')}
                      />
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setNoteDraft(null)}
                          className="text-xs px-2 py-1 rounded text-on-surface/60 hover:bg-black/5"
                        >
                          {t('إلغاء', 'Cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={addLabel}
                          className="text-xs px-2 py-1 rounded bg-primary text-white font-medium"
                        >
                          {t('إضافة', 'Add')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Page navigation and zoom */}
                <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => goPage(-1)}
                    disabled={currentPage <= 1}
                    className="mat-btn p-2 rounded-lg bg-white text-on-surface/80 shadow-elev-1 hover:shadow-elev-2 disabled:opacity-40 flex items-center justify-center"
                    title={t('السابق', 'Previous')}
                    aria-label={t('السابق', 'Previous')}
                  >
                    <Icon name={isAr ? 'chevron_right' : 'chevron_left'} className="text-lg" />
                  </button>
                  <span className="font-medium text-on-surface/80">
                    {currentPage} / {pdf.numPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => goPage(1)}
                    disabled={currentPage >= pdf.numPages}
                    className="mat-btn p-2 rounded-lg bg-white text-on-surface/80 shadow-elev-1 hover:shadow-elev-2 disabled:opacity-40 flex items-center justify-center"
                    title={t('التالي', 'Next')}
                    aria-label={t('التالي', 'Next')}
                  >
                    <Icon name={isAr ? 'chevron_left' : 'chevron_right'} className="text-lg" />
                  </button>
                  <span className="mx-1 w-px h-5 bg-black/10" />
                  <button
                    type="button"
                    onClick={() => changeZoom(-1)}
                    disabled={zoom <= 0.5}
                    className="mat-btn p-2 rounded-lg bg-white text-on-surface/80 shadow-elev-1 disabled:opacity-40"
                    title={t('تصغير', 'Zoom out')}
                    aria-label={t('تصغير', 'Zoom out')}
                  >
                    <Icon name="zoom_out" className="text-lg" />
                  </button>
                  <span className="min-w-[3rem] text-center text-on-surface/70">{Math.round(zoom * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => changeZoom(1)}
                    disabled={zoom >= 2.5}
                    className="mat-btn p-2 rounded-lg bg-white text-on-surface/80 shadow-elev-1 disabled:opacity-40"
                    title={t('تكبير', 'Zoom in')}
                    aria-label={t('تكبير', 'Zoom in')}
                  >
                    <Icon name="zoom_in" className="text-lg" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFullscreen(f => !f)}
                    className="mat-btn p-2 rounded-lg bg-white text-on-surface/80 shadow-elev-1"
                    title={isFullscreen ? t('تصغير', 'Exit fullscreen') : t('ملء الشاشة', 'Fullscreen')}
                    aria-label={isFullscreen ? t('تصغير', 'Exit fullscreen') : t('ملء الشاشة', 'Fullscreen')}
                  >
                    <Icon name={isFullscreen ? 'fullscreen_exit' : 'fullscreen'} className="text-lg" />
                  </button>
                </div>

                {/* Send to board */}
                <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
                  <button
                    type="button"
                    onClick={() => sendToBoard(null)}
                    className="mat-btn px-4 py-2 rounded-full bg-secondary text-white text-sm font-medium hover:shadow-elev-2 inline-flex items-center gap-2 transition-all"
                  >
                    <Icon name="send_to_board" className="text-lg" />
                    {t('إضافة الصفحة إلى السبورة', 'Add page to board')}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendToBoard(regionRect)}
                    disabled={!hasRegion}
                    className="mat-btn px-4 py-2 rounded-full bg-tonal text-on-surface text-sm font-medium hover:shadow-elev-2 disabled:opacity-40 inline-flex items-center gap-2 transition-all"
                  >
                    <Icon name="crop" className="text-lg" />
                    {t('إضافة المنطقة المحددة', 'Add selected region')}
                  </button>
                </div>

                {notice && (
                  <div role="status" className="text-xs text-on-surface/70 bg-white rounded-full px-4 py-1 shadow-elev-1">
                    {notice}
                  </div>
                )}

                {/* Ask the AI Teacher about this page */}
                <div className="w-full max-w-2xl bg-white rounded-2xl shadow-elev-1 p-3 space-y-2">
                  <p className="text-sm font-medium text-on-surface">
                    {t('اسأل المعلم الذكي عن هذه الصفحة', 'Ask the AI Teacher about this page')}
                  </p>
                  <details>
                    <summary className="text-xs text-on-surface/60 cursor-pointer">
                      {t('نص الصفحة (حدّد جزءاً منه لسؤال أدق)', 'Page text (select part of it for a focused question)')}
                    </summary>
                    <textarea
                      readOnly
                      value={pageText}
                      onSelect={(e) => {
                        const el = e.currentTarget;
                        setSelectedText(el.value.slice(el.selectionStart, el.selectionEnd));
                      }}
                      className="mt-2 w-full h-28 text-xs p-2 rounded-lg border border-black/10 bg-white"
                      aria-label={t('نص الصفحة', 'Page text')}
                    />
                  </details>
                  {selectedText.trim() && (
                    <p className="text-xs text-on-surface/60">
                      {t('سيُرسل النص المحدد فقط.', 'Only the selected text will be sent.')}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {(['explain', 'summarize', 'diagram'] as PdfAskAction[]).map((action) => {
                      const label = action === 'explain'
                        ? t('اشرح', 'Explain')
                        : action === 'summarize'
                          ? t('لخّص', 'Summarize')
                          : t('ارسم مخططاً أو درساً', 'Diagram or lesson');
                      return (
                        <button
                          type="button"
                          key={action}
                          onClick={() => askTeacher(action)}
                          disabled={!pageText.trim() && !selectedText.trim()}
                          className="px-3 py-2 rounded-lg bg-surface-variant/50 text-on-surface/80 text-sm hover:bg-tonal disabled:opacity-40 inline-flex items-center gap-2 transition-all"
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  {!pageText.trim() && (
                    <p className="text-xs text-on-surface/50">
                      {t('هذه الصفحة بلا نص قابل للقراءة (قد تكون صورة ممسوحة).', 'This page has no readable text (it may be a scanned image).')}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Knowledge panel */}
          <div className={`${showKnowledge ? 'w-72' : 'w-10'} border-s border-black/5 flex flex-col bg-white transition-all`}>
            <button
              type="button"
              onClick={() => setShowKnowledge(v => !v)}
              className="px-3 py-2.5 border-b border-black/5 flex items-center gap-2 text-on-surface/80 hover:bg-surface-variant/40 text-sm font-medium"
              title={t('مصادر المعرفة', 'Knowledge sources')}
            >
              <Icon name={showKnowledge ? 'chevron_right' : 'menu_book'} className="text-primary" />
              {showKnowledge && t('مصادر المعرفة', 'Knowledge sources')}
            </button>
            {showKnowledge && (
              <>
                <div className="flex-1 overflow-y-auto p-3 space-y-2 text-sm scroll-thin">
                  {docs.length === 0 && (
                    <p className="text-on-surface/40 text-xs">{t('لم تُضف مصادر بعد. افتح ملف PDF وسيُضاف تلقائيًا.', 'No sources yet. Open a PDF and it will be added automatically.')}</p>
                  )}
                  {docs.map((doc) => (
                    <div key={doc.id} className="p-2 rounded-xl bg-surface-variant/40 border border-black/5">
                      <p className="font-medium text-on-surface truncate flex items-center gap-1.5">
                        <Icon name="picture_as_pdf" className="text-red-400 text-base" />
                        {doc.name}
                      </p>
                      <p className="text-xs text-on-surface/40 mt-1">{doc.pages ?? 0} {t('صفحة', 'pages')} · {doc.text.length} {t('حرف', 'chars')}</p>
                    </div>
                  ))}
                </div>
                <div className="p-2.5 border-t border-black/5 space-y-2">
                  <button
                    type="button"
                    onClick={() => onAsk(buildKnowledgeContext('', docs) + '\n' + t('لخّص المستند', 'Summarize the document'), 'summarize')}
                    disabled={docs.length === 0}
                    className="w-full px-3 py-2 rounded-lg bg-surface-variant/50 text-on-surface/80 text-sm hover:bg-tonal disabled:opacity-40 inline-flex items-center gap-2 transition-all"
                  >
                    <Icon name="summarize" className="text-lg" />{t('لخّص المستند', 'Summarize')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAsk(buildKnowledgeContext('', docs) + '\n' + t('اشرح هذا المستند للطلاب', 'Explain this document to students'), 'explain')}
                    disabled={docs.length === 0}
                    className="w-full px-3 py-2 rounded-lg bg-surface-variant/50 text-on-surface/80 text-sm hover:bg-tonal disabled:opacity-40 inline-flex items-center gap-2 transition-all"
                  >
                    <Icon name="school" className="text-lg" />{t('اشرح للطلاب', 'Explain to students')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PdfWorkspace;
