import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { joinTextItems, truncatePdfContext, type PdfTextItem } from './text';

const WORKER_SRC = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

export interface PdfSelection {
  title: string;
  text: string;
  pages: number;
}

interface PdfLabProps {
  onClose: () => void;
  onSend: (selection: PdfSelection) => void;
  onAddPage?: (page: { src: string; title: string; page: number }) => void;
}

async function extractPageText(pdf: PDFDocumentProxy, pageNumber: number): Promise<string> {
  const page = await pdf.getPage(pageNumber);
  const content = await page.getTextContent();
  return joinTextItems(content.items as PdfTextItem[]);
}

export function PdfLab({ onClose, onSend, onAddPage }: PdfLabProps) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [name, setName] = useState('');
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [pageText, setPageText] = useState('');
  const [allText, setAllText] = useState('');
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ocrLang, setOcrLang] = useState('ara+eng');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      void pdf?.destroy();
    };
  }, [pdf]);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    const render = async () => {
      const pageObject = await pdf.getPage(page);
      if (cancelled) return;
      const base = pageObject.getViewport({ scale: 1 });
      const viewport = pageObject.getViewport({ scale: Math.min(2, 1000 / base.width) * zoom });
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) return;
      const renderTask = pageObject.render({ canvasContext: context, viewport });
      task = renderTask;
      await renderTask.promise;
      if (!cancelled) setPageText(await extractPageText(pdf, page));
    };
    void render().catch((reason: unknown) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : 'تعذّر عرض الصفحة');
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, page, zoom]);

  const openFile = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      setError('حجم الملف أكبر من 25 ميجابايت. قسّمه أو استخدم ملفاً أصغر.');
      return;
    }
    setBusy(true);
    setProgress(0);
    setError(null);
    setPdf(null);
    setAllText('');
    setPage(1);
    try {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = WORKER_SRC;
      const data = await file.arrayBuffer();
      const document = await pdfjs.getDocument({ data }).promise;
      setName(file.name);
      setPageCount(document.numPages);
      setPdf(document);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذّر فتح ملف PDF');
    } finally {
      setBusy(false);
    }
  };

  const extractAll = async (): Promise<string> => {
    if (!pdf) return '';
    const parts: string[] = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      parts.push(`[صفحة ${index}]\n${await extractPageText(pdf, index)}`);
      setProgress(Math.round((index / pdf.numPages) * 100));
    }
    const text = parts.join('\n\n');
    setAllText(text);
    return text;
  };

  const send = (text: string, pages: number) => {
    const clean = truncatePdfContext(text);
    if (!clean) {
      setError('لا يوجد نص قابل للإرسال في هذا الملف. قد يكون PDF صوراً ممسوحة.');
      return;
    }
    onSend({ title: name || 'ملف PDF', text: clean, pages });
  };

  const runOcr = async () => {
    if (!pdf || ocrBusy) return;
    setOcrBusy(true);
    setOcrProgress(0);
    setError(null);
    let worker: Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>> | null = null;
    try {
      const pageObject = await pdf.getPage(page);
      const base = pageObject.getViewport({ scale: 1 });
      const scale = Math.max(2, 1600 / Math.max(base.width, 1));
      const viewport = pageObject.getViewport({ scale });
      const source = document.createElement('canvas');
      source.width = Math.ceil(viewport.width);
      source.height = Math.ceil(viewport.height);
      const context = source.getContext('2d');
      if (!context) throw new Error('canvas unavailable');
      await pageObject.render({ canvasContext: context, viewport }).promise;
      const { createWorker } = await import('tesseract.js');
      worker = await createWorker(ocrLang, 1, {
        logger: (message) => {
          if (message.status === 'recognizing text') setOcrProgress(Math.round(message.progress * 100));
        },
      });
      const result = await worker.recognize(source);
      const text = result.data.text.trim();
      if (!text) {
        setError('لم يتعرف OCR على نص في هذه الصفحة. جرّب تكبير الصفحة أو لغة أخرى.');
      } else {
        setPageText(text);
      }
    } catch (reason) {
      setError(reason instanceof Error ? `تعذّر OCR: ${reason.message}` : 'تعذّر تشغيل OCR');
    } finally {
      await worker?.terminate();
      setOcrBusy(false);
    }
  };

  const addPage = () => {
    const canvas = canvasRef.current;
    if (!canvas || !onAddPage) return;
    try {
      onAddPage({ src: canvas.toDataURL('image/png'), title: `${name || 'PDF'} · صفحة ${page}`, page });
    } catch {
      setError('تعذّر تحويل الصفحة إلى صورة.');
    }
  };
  const sendPage = () => send(pageText, page);
  const sendSelected = () => {
    const area = textRef.current;
    const selected = area ? area.value.slice(area.selectionStart, area.selectionEnd) : '';
    send(selected || pageText, page);
  };
  const sendAll = async () => {
    setBusy(true);
    try {
      send(allText || (await extractAll()), pageCount);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذّر استخراج النص');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex bg-slate-900/50 p-2 sm:p-6" role="dialog" aria-modal="true" aria-label="PDF Lab">
      <section className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-slate-900">PDF Lab</h2>
            <p className="truncate text-xs text-slate-500">{name || 'استورد ملفاً لعرضه واستخراج نصه وإرساله للوكيل'}</p>
          </div>
          <label className="cursor-pointer rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white">
            اختر PDF
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void openFile(file);
                event.target.value = '';
              }}
            />
          </label>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100">×</button>
        </header>

        {error && <p className="mx-4 mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{error}</p>}
        {busy && <p className="mx-4 mt-3 text-xs text-emerald-700">جارٍ المعالجة… {progress > 0 ? `${progress}%` : ''}</p>}

        <div className="grid min-h-0 flex-1 gap-3 overflow-auto p-3 md:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-h-0 flex-col rounded-xl bg-slate-100 p-3">
            {pdf ? (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  <button type="button" className="rounded-lg border bg-white px-2 py-1" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1}>السابق</button>
                  <span className="text-slate-600">{page} / {pageCount}</span>
                  <button type="button" className="rounded-lg border bg-white px-2 py-1" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={page >= pageCount}>التالي</button>
                  <button type="button" className="rounded-lg border bg-white px-2 py-1" onClick={() => setZoom((value) => Math.max(0.6, value - 0.2))}>−</button>
                  <button type="button" className="rounded-lg border bg-white px-2 py-1" onClick={() => setZoom((value) => Math.min(2.4, value + 0.2))}>+</button>
                </div>
                <div className="min-h-0 flex-1 overflow-auto">
                  <canvas ref={canvasRef} className="mx-auto h-auto max-w-full rounded-lg bg-white shadow" />
                </div>
              </>
            ) : (
              <div className="grid flex-1 place-items-center text-center text-sm text-slate-500">
                <div>
                  <p>اختر ملف PDF من زر «اختر PDF».</p>
                  <p className="mt-1 text-xs">المعالجة داخل المتصفح؛ لا يُرفع الملف إلى الخادم.</p>
                </div>
              </div>
            )}
          </div>

          <aside className="flex min-h-0 flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>نص الصفحة</span>
              <span>{pageText.length} حرف</span>
            </div>
            <textarea
              ref={textRef}
              dir="auto"
              readOnly
              value={pageText}
              placeholder="سيظهر النص المستخرج هنا…"
              aria-label="نص صفحة PDF"
              className="min-h-48 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-700"
            />
            <div className="flex gap-2">
              <select
                value={ocrLang}
                onChange={(event) => setOcrLang(event.target.value)}
                aria-label="لغة OCR"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="ara+eng">العربية + الإنجليزية</option>
                <option value="ara">العربية</option>
                <option value="eng">English</option>
              </select>
              <button type="button" onClick={() => void runOcr()} disabled={!pdf || busy || ocrBusy} className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-xs text-sky-800 disabled:opacity-50">
                {ocrBusy ? `OCR… ${ocrProgress}%` : 'OCR الصفحة'}
              </button>
            </div>
            <div className="grid gap-2">
              <button type="button" onClick={sendSelected} disabled={!pdf || busy} className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                أرسل المحدد للوكيل
              </button>
              {onAddPage && <button type="button" onClick={addPage} disabled={!pdf} className="rounded-xl bg-sky-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                أضف الصفحة للسبورة واكتب فوقها
              </button>}
              <button type="button" onClick={sendPage} disabled={!pdf || busy} className="rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:opacity-50">
                أرسل نص الصفحة
              </button>
              <button type="button" onClick={() => void sendAll()} disabled={!pdf || busy} className="rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:opacity-50">
                أرسل كل النص
              </button>
            </div>
            <p className="text-[11px] text-slate-400">حد السياق المرسل 16,000 حرف. OCR يعمل داخل المتصفح ويحمّل بيانات اللغة مرة واحدة من CDN.</p>
          </aside>
        </div>
      </section>
    </div>
  );
}
