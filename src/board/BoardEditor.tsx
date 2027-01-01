import { useCallback, useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { Arrow, Ellipse, Group, Image as KonvaImage, Layer, Line, Rect, Stage, Text as KonvaText, Transformer } from 'react-konva';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  type BoardCommand,
  type BoardDoc,
  type BoardElement,
  type BoardMode,
} from '../../shared/board/model';
import {
  canRedo,
  canUndo,
  commit,
  commitBatch,
  createHistory,
  redo,
  undo,
  type History,
} from '../../shared/board/reducer';
import { elementBounds, findFreeSpot, hitTest, normalizeBox } from '../../shared/board/geometry';
import { Icon, type IconName } from './icons';
import { interactiveDocument, type InteractiveRuntime } from '../../shared/board/interactive';
import { SimulationGallery } from './SimulationGallery';
import { SlideBar } from './SlideBar';
import { SimulationLayer } from './SimulationLayer';
import { exportSlides } from './exportSlides';
import { exportSvgSlides } from './exportSvg';
import { BOARD_FONTS, boardFontStack, resolveBoardFont } from '../../shared/board/fonts';
import { loadBoardFonts, preloadPrimaryBoardFont } from './boardFonts';
import { BoardFontPicker } from './BoardFontPicker';
import type { SimulationPreset } from './simulationPresets';
import { ConnectorBody, PenStroke, ShapeBody } from './engine/render';
import { EngineDock } from './engine/EngineDock';
import { recognizeStroke } from '../../shared/board/engine/recognize';
import { templateElements, type TemplateId } from '../../shared/board/engine/templates';

export type SaveState = 'saved' | 'saving' | 'dirty' | 'offline' | 'error';

const MODE_LABELS: Record<BoardMode, string> = {
  canvas: 'عادية',
  infinite: 'لانهائية',
  slides: 'سلايدات',
  document: 'مستند',
  timeline: 'خط زمني',
  visuals: 'بطاقات',
};

function BoardImage({ element }: { element: Extract<BoardElement, { kind: 'image' }> }) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let active = true;
    const next = new window.Image();
    next.onload = () => { if (active) setImage(next); };
    next.onerror = () => { if (active) setImage(null); };
    next.src = element.src;
    return () => { active = false; next.onload = null; next.onerror = null; };
  }, [element.src]);
  if (!image) {
    return (
      <>
        <Rect width={element.w} height={element.h} stroke="#94a3b8" dash={[8, 4]} fill="#f1f5f9" />
        <KonvaText width={element.w} height={element.h} align="center" verticalAlign="middle" text={element.alt || 'جارٍ تحميل الصورة…'} fill="#64748b" fontSize={16} />
      </>
    );
  }
  return <KonvaImage image={image} width={element.w} height={element.h} alt={element.alt} />;
}


function InteractiveModal({ element, onClose }: { element: Extract<BoardElement, { kind: 'interactive' }>; onClose: () => void }) {
  const [running, setRunning] = useState(true);
  const [runKey, setRunKey] = useState(0);
  const [runtime, setRuntime] = useState<InteractiveRuntime | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void import('./simulationRuntime')
      .then(({ SIMULATION_LIBRARIES }) => { if (active) setRuntime(SIMULATION_LIBRARIES); })
      .catch((error: unknown) => {
        if (active) setRuntimeError(error instanceof Error ? error.message : 'تعذّر تحميل محرك المحاكاة');
      });
    return () => { active = false; };
  }, []);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-2 sm:p-6" dir="rtl" role="dialog" aria-modal="true" aria-label={element.title}>
      <div className="flex h-full max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2 sm:px-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-900">{element.title}</p>
            <p className="text-[11px] text-slate-500">تفاعلي مولّد — p5.js + Matter.js داخل sandbox بلا شبكة</p>
          </div>
          <button type="button" className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white" onClick={() => { setRunning((value) => !value); setRunKey((value) => value + 1); }}>
            {running ? 'إيقاف' : 'تشغيل'}
          </button>
          <button type="button" className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700" onClick={() => setRunKey((value) => value + 1)}>إعادة</button>
          <button type="button" className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700" onClick={onClose}>إغلاق</button>
        </div>
        <div className="relative min-h-0 flex-1 bg-slate-50">
          {runtimeError ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-rose-700">{runtimeError}</div>
          ) : running && !runtime ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-slate-500">جارٍ تحميل محرك المحاكاة…</div>
          ) : running && runtime ? (
            <iframe
              key={runKey}
              title={element.title}
              srcDoc={interactiveDocument(element.html, runtime)}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              className="h-full w-full border-0"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-500">
              <span className="text-4xl">⏸</span>
              <p className="text-sm">التجربة متوقفة. اضغط «تشغيل» لإعادة تشغيلها من البداية.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


type Tool =
  | 'select' | 'pen' | 'highlighter' | 'eraser' | 'text' | 'sticky'
  | 'rect' | 'ellipse' | 'triangle' | 'line' | 'arrow' | 'pan';

interface Point {
  x: number;
  y: number;
}

type Draft =
  | { kind: 'stroke'; points: Point[] }
  | { kind: 'shape'; shape: 'rect' | 'ellipse' | 'triangle'; start: Point; current: Point }
  | { kind: 'line'; start: Point; current: Point; arrow: boolean };

interface EditorState {
  id?: string;
  kind: 'text' | 'sticky';
  x: number;
  y: number;
  w: number;
  h: number;
  value: string;
  fontSize: number;
  fontFamily?: string;
}

const PALETTE = ['#0f172a', '#059669', '#2563eb', '#dc2626', '#f59e0b', '#7c3aed', '#0891b2', '#db2777'];
const STICKY_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fecaca', '#e9d5ff', '#fed7aa'];
const WIDTHS = [2, 4, 8, 14];

const TOOLS: Array<{ tool: Tool; icon: IconName; label: string }> = [
  { tool: 'select', icon: 'select', label: 'تحديد' },
  { tool: 'pen', icon: 'pen', label: 'قلم' },
  { tool: 'highlighter', icon: 'highlighter', label: 'هايلايتر' },
  { tool: 'eraser', icon: 'eraser', label: 'ممحاة' },
  { tool: 'text', icon: 'text', label: 'نص' },
  { tool: 'sticky', icon: 'sticky', label: 'ملاحظة' },
  { tool: 'rect', icon: 'rect', label: 'مستطيل' },
  { tool: 'ellipse', icon: 'ellipse', label: 'دائرة' },
  { tool: 'triangle', icon: 'triangle', label: 'مثلث' },
  { tool: 'line', icon: 'line', label: 'خط' },
  { tool: 'arrow', icon: 'arrow', label: 'سهم' },
  { tool: 'pan', icon: 'pan', label: 'تحريك' },
];

function MenuItem({ label, icon, disabled = false, onPick }: { label: string; icon: IconName; disabled?: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onPick}
      className="flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-start text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-40"
    >
      <Icon name={icon} className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </button>
  );
}

function clampStagePos(pos: { x: number; y: number }, nextScale: number, size: { width: number; height: number }, infinite = false) {
  if (infinite) return pos;
  return {
    x: clamp(pos.x, -BOARD_WIDTH * nextScale + size.width * 0.25, size.width * 0.75),
    y: clamp(pos.y, -BOARD_HEIGHT * nextScale + size.height * 0.25, size.height * 0.75),
  };
}

const MOBILE_PRIMARY_TOOLS = TOOLS.filter((item) => ['select', 'pen', 'highlighter', 'eraser', 'text', 'sticky'].includes(item.tool));
const MOBILE_SHAPE_TOOLS = TOOLS.filter((item) => ['rect', 'ellipse', 'triangle', 'line', 'arrow'].includes(item.tool));
type MobilePanel = 'actions' | 'shapes' | 'style' | null;

const SAVE_LABEL: Record<SaveState, string> = {
  saved: 'محفوظ',
  saving: 'جارٍ الحفظ…',
  dirty: 'تغييرات غير محفوظة',
  offline: 'محفوظ محلياً — ستتم إعادة المحاولة',
  error: 'تعذّر الحفظ',
};

function uid(): string {
  return `e-${crypto.randomUUID()}`;
}

function isArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

type Bounds = { x: number; y: number; w: number; h: number };

function boundsOfCommands(commands: BoardCommand[]): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const command of commands) {
    if (command.type !== 'element.add') continue;
    const box = elementBounds(command.element);
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.w);
    maxY = Math.max(maxY, box.y + box.h);
  }
  return Number.isFinite(minX) ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY } : null;
}

function unionBounds(a: Bounds | null, b: Bounds | null): Bounds | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

export interface AgentBatch {
  seq: number;
  commands: BoardCommand[];
  focusKey?: number;
}

export interface BoardEditorProps {
  initialDoc: BoardDoc;
  title: string;
  saveState: SaveState;
  onTitleChange?: (title: string) => void;
  onDocChange: (doc: BoardDoc) => void;
  onEditingChange?: (editing: boolean) => void;
  onSelectionChange?: (element: BoardElement | null) => void;
  onBack?: () => void;
  onSaveToLibrary?: (doc: BoardDoc) => void;
  onAgentOpen?: () => void;
  onPdfOpen?: () => void;
  onLiveOpen?: () => void;
  onToolOpen?: (tool: 'atlas' | 'science', params?: string) => void;
  readOnly?: boolean;
  undoAgentSeq?: number;
  agentBatches?: AgentBatch[];
  agentOpen?: boolean;
  focusStep?: number | null;
}

const VIEW_KEY_PREFIX = 'smartboard_view:';

type SavedView = { scale: number; x: number; y: number };

/** The zoom and pan the board had last time, so a reload keeps the same view. */
function readSavedView(key: string): SavedView | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const view = JSON.parse(raw) as Partial<SavedView>;
    const valid = typeof view.scale === 'number' && typeof view.x === 'number' && typeof view.y === 'number'
      && Number.isFinite(view.scale) && Number.isFinite(view.x) && Number.isFinite(view.y)
      && view.scale > 0.05 && view.scale < 5;
    return valid ? { scale: view.scale as number, x: view.x as number, y: view.y as number } : null;
  } catch {
    return null;
  }
}

export function BoardEditor({
  initialDoc,
  title,
  saveState,
  onTitleChange,
  onDocChange,
  onEditingChange,
  onSelectionChange,
  onBack,
  onSaveToLibrary,
  onAgentOpen,
  onPdfOpen,
  onLiveOpen,
  onToolOpen,
  readOnly = false,
  undoAgentSeq = 0,
  agentBatches = [],
  agentOpen = false,
  focusStep = null,
}: BoardEditorProps) {
  const [history, setHistory] = useState<History>(() => createHistory(initialDoc));
  const doc = history.present;
  const clampPos = (pos: { x: number; y: number }, nextScale: number, nextSize: { width: number; height: number }) =>
    clampStagePos(pos, nextScale, nextSize, doc.mode === 'infinite');
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#0f172a');
  const [stickyColor, setStickyColor] = useState(STICKY_COLORS[0] ?? '#fef08a');
  const [width, setWidth] = useState(4);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [sketchStyle, setSketchStyle] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const editorInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [scale, setScale] = useState(1);
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 });
  const viewKey = VIEW_KEY_PREFIX + ((doc as { id?: string }).id ?? 'current');
  const [savedView] = useState(() => readSavedView(viewKey));
  const pendingView = useRef<SavedView | null>(savedView);
  useEffect(() => {
    try { localStorage.setItem(viewKey, JSON.stringify({ scale, x: stagePos.x, y: stagePos.y })); }
    catch { /* storage full or blocked: the view is just not remembered */ }
  }, [viewKey, scale, stagePos]);
  const [presenting, setPresenting] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const sizeRef = useRef(size);
  useEffect(() => { sizeRef.current = size; }, [size]);
  const [fitRequest, setFitRequest] = useState(0);
  const agentFocusRef = useRef<Bounds | null>(null);
  const pendingFocusRef = useRef<Bounds | null>(null);
  const stepFocusRef = useRef<{ key: number; box: Bounds } | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>(null);
  const [interactive, setInteractive] = useState<Extract<BoardElement, { kind: 'interactive' }> | null>(null);
  const [simulationOpen, setSimulationOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!moreOpen) return;
    moreMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      } else if (event.key === 'Tab') {
        setMoreOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [moreOpen]);
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const pinchRef = useRef<{ distance: number; scale: number; boardPoint: { x: number; y: number } } | null>(null);

  const stageRef = useRef<Konva.Stage>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const nodeRefs = useRef(new Map<string, Konva.Node>());
  const draftRef = useRef<Draft | null>(null);
  const eraseRef = useRef<Set<string>>(new Set());
  const firstRender = useRef(true);
  const editorRef = useRef<EditorState | null>(null);
  const appliedBatch = useRef(0);
  const lastLiveDoc = useRef(initialDoc);
  const lastAgentPastLength = useRef<number | null>(null);
  const lastUndoAgent = useRef(0);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const container = stage.container();
    const distance = (touches: TouchList) => {
      const a = touches.item(0);
      const b = touches.item(1);
      return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
    };
    const start = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const rect = container.getBoundingClientRect();
      const a = event.touches.item(0);
      const b = event.touches.item(1);
      if (!a || !b) return;
      const center = {
        x: (a.clientX + b.clientX) / 2 - rect.left,
        y: (a.clientY + b.clientY) / 2 - rect.top,
      };
      const currentScale = stage.scaleX();
      // A second finger must cancel the in-progress stroke before it becomes ink.
      draftRef.current = null;
      eraseRef.current.clear();
      setDraft(null);
      pinchRef.current = {
        distance: distance(event.touches),
        scale: currentScale,
        boardPoint: { x: (center.x - stage.x()) / currentScale, y: (center.y - stage.y()) / currentScale },
      };
    };
    const move = (event: TouchEvent) => {
      const pinch = pinchRef.current;
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const rect = container.getBoundingClientRect();
      const a = event.touches.item(0);
      const b = event.touches.item(1);
      if (!a || !b) return;
      const center = {
        x: (a.clientX + b.clientX) / 2 - rect.left,
        y: (a.clientY + b.clientY) / 2 - rect.top,
      };
      const nextScale = clamp(pinch.scale * (distance(event.touches) / Math.max(pinch.distance, 1)), 0.15, 3);
      setScale(nextScale);
      setStagePos(clampPos({ x: center.x - pinch.boardPoint.x * nextScale, y: center.y - pinch.boardPoint.y * nextScale }, nextScale, sizeRef.current));
    };
    const end = (event: TouchEvent) => {
      if (event.touches.length < 2) pinchRef.current = null;
    };
    container.addEventListener('touchstart', start, { passive: false });
    container.addEventListener('touchmove', move, { passive: false });
    container.addEventListener('touchend', end);
    container.addEventListener('touchcancel', end);
    return () => {
      container.removeEventListener('touchstart', start);
      container.removeEventListener('touchmove', move);
      container.removeEventListener('touchend', end);
      container.removeEventListener('touchcancel', end);
    };
  }, [doc.mode]);

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(() => {
    onSelectionChange?.(doc.elements.find((element) => element.id === selectedId) ?? null);
  }, [doc.elements, onSelectionChange, selectedId]);

  // Focus after the opening pointerup, otherwise the browser's default focus
  // handling blurs the textarea immediately and commits an empty element.
  const editorOpen = editor !== null;
  useEffect(() => {
    if (!editorOpen) return;
    const id = setTimeout(() => editorInputRef.current?.focus(), 30);
    return () => clearTimeout(id);
  }, [editorOpen]);

  useEffect(() => {
    onEditingChange?.(Boolean(editor && editor.value.trim()));
  }, [editor, onEditingChange]);

  const run = useCallback((command: unknown) => {
    setHistory((current) => {
      try {
        return commit(current, command);
      } catch (error) {
        console.warn('board command rejected', error);
        return current;
      }
    });
  }, []);

  const insertTemplate = (id: TemplateId) => {
    const origin = { x: Math.max(40, -stagePos.x / scale + 80), y: Math.max(40, -stagePos.y / scale + 140) };
    const elements = templateElements(id, origin, `tpl-${Date.now().toString(36)}`);
    setHistory((current) => {
      try {
        return commitBatch(current, elements.map((element) => ({ type: 'element.add', element })));
      } catch (error) {
        console.warn('template rejected', error);
        return current;
      }
    });
  };

  const insertSimulation = useCallback((preset: SimulationPreset) => {
    const w = 780;
    const h = 460;
    const spot = findFreeSpot(doc, w, h, { x: 700, y: 180 });
    const element: BoardElement = {
      id: `interactive-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'interactive',
      ...spot,
      w,
      h,
      title: preset.title,
      html: preset.html,
    };
    run({ type: 'element.add', element });
    setSimulationOpen(false);
  }, [doc, run]);


  useEffect(() => {
    if (!readOnly || initialDoc === lastLiveDoc.current) return;
    lastLiveDoc.current = initialDoc;
    setHistory(createHistory(initialDoc));
    setSelectedId(null);
    setEditor(null);
  }, [initialDoc, readOnly]);

  useEffect(() => {
    if (readOnly) return;
    const pending = agentBatches.filter((batch) => batch.seq > appliedBatch.current);
    if (pending.length === 0) return;
    appliedBatch.current = pending[pending.length - 1]!.seq;
    setHistory((current) => {
      try {
        let next = current;
        for (const batch of pending) next = commitBatch(next, batch.commands);
        if (next === current) return current;
        lastAgentPastLength.current = next.past.length;
        return next;
      } catch (error) {
        console.warn('agent batch rejected', error);
        return current;
      }
    });
    if (size.width < 640) {
      const groups = new Map<number, Bounds>();
      for (const batch of pending) {
        const box = boundsOfCommands(batch.commands);
        if (!box) continue;
        const key = batch.focusKey ?? -1;
        groups.set(key, unionBounds(groups.get(key) ?? null, box)!);
      }
      const latestKey = pending.at(-1)?.focusKey ?? -1;
      const focus = groups.get(latestKey) ?? null;
      if (focus) {
        const current = stepFocusRef.current;
        stepFocusRef.current = current && current.key === latestKey
          ? { key: latestKey, box: unionBounds(current.box, focus)! }
          : { key: latestKey, box: focus };
        pendingFocusRef.current = stepFocusRef.current.box;
      }
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = window.setTimeout(() => {
        agentFocusRef.current = pendingFocusRef.current;
        pendingFocusRef.current = null;
        setFitRequest((value) => value + 1);
      }, 450);
    } else {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
      pendingFocusRef.current = null;
      agentFocusRef.current = null;
      setFitRequest((value) => value + 1);
    }
  }, [agentBatches, readOnly, size.width]);

  useEffect(() => () => {
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
  }, []);

  useEffect(() => {
    if (!undoAgentSeq || undoAgentSeq === lastUndoAgent.current) return;
    lastUndoAgent.current = undoAgentSeq;
    setHistory((current) => {
      const expected = lastAgentPastLength.current;
      if (expected === null || current.past.length !== expected) return current;
      lastAgentPastLength.current = null;
      return undo(current);
    });
  }, [undoAgentSeq]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    onDocChange(doc);
  }, [doc, onDocChange]);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const node = selectedId ? nodeRefs.current.get(selectedId) : null;
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [selectedId, doc]);

  const selected = selectedId ? doc.elements.find((e) => e.id === selectedId) ?? null : null;

  const toBoard = useCallback((stage: Konva.Stage): Point | null => {
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    return { x: (pointer.x - stage.x()) / stage.scaleX(), y: (pointer.y - stage.y()) / stage.scaleY() };
  }, []);

  const [fontsTick, setFontsTick] = useState(0);
  useEffect(() => { preloadPrimaryBoardFont(); }, []);
  // Only the families this board uses are fetched; when that set changes, text is re-laid out once they arrive.
  const usedFontKey = [...new Set(doc.elements.map((e) => (e as { fontFamily?: string }).fontFamily ?? ''))].join(',');
  useEffect(() => {
    let alive = true;
    void loadBoardFonts(usedFontKey.split(',')).then(() => { if (alive) setFontsTick((tick) => tick + 1); });
    return () => { alive = false; };
  }, [usedFontKey]);
  // The font picker draws every chip in its own face, so all faces load while a text editor is open.
  const fontPickerOpen = editor !== null;
  useEffect(() => {
    if (!fontPickerOpen) return;
    let alive = true;
    void loadBoardFonts(BOARD_FONTS.map((font) => font.id)).then(() => { if (alive) setFontsTick((tick) => tick + 1); });
    return () => { alive = false; };
  }, [fontPickerOpen]);

  const commitEditor = useCallback(() => {
    const current = editorRef.current;
    if (!current) return;
    setEditor(null);
    const text = current.value.trim();
    if (current.id) {
      const existing = doc.elements.find((e) => e.id === current.id);
      if (existing && (existing.kind === 'sticky' || existing.kind === 'text')) {
        run({ type: 'element.replace', element: { ...existing, text: current.value, fontFamily: current.fontFamily ?? existing.fontFamily } });
      }
      return;
    }
    if (!text) return;
    if (current.kind === 'text') {
      run({
        type: 'element.add',
        element: {
          id: uid(),
          kind: 'text',
          x: current.x,
          y: current.y,
          w: current.w,
          h: current.h,
          text: current.value,
          color,
          fontSize: current.fontSize,
          fontFamily: current.fontFamily,
          align: 'start',
          bold: false,
        },
      });
    } else {
      const spot = findFreeSpot(doc, 220, 160, { x: current.x - 110, y: current.y - 80 });
      run({
        type: 'element.add',
        element: {
          id: uid(),
          kind: 'sticky',
          x: spot.x,
          y: spot.y,
          w: 220,
          h: 160,
          text: current.value,
          color: stickyColor,
          textColor: '#0f172a',
          fontSize: 22,
          fontFamily: current.fontFamily ?? 'playpen-sans-arabic',
        },
      });
    }
  }, [color, doc, run, stickyColor]);

  const openTool = (element: Extract<BoardElement, { kind: 'tool' }>) => {
    const params = new URLSearchParams();
    if (element.region) params.set('region', element.region);
    if (element.pins) params.set('pins', element.pins);
    if (element.element) params.set('element', String(element.element));
    onToolOpen?.(element.tool, params.toString());
  };

  const openEditorFor = useCallback((element: BoardElement) => {
    if (element.kind === 'sticky') {
      setEditor({ id: element.id, kind: 'sticky', x: element.x, y: element.y, w: element.w, h: element.h, value: element.text, fontSize: element.fontSize, fontFamily: element.fontFamily });
    } else if (element.kind === 'text') {
      setEditor({ id: element.id, kind: 'text', x: element.x, y: element.y, w: Math.max(element.w, 220), h: Math.max(element.h, 60), value: element.text, fontSize: element.fontSize, fontFamily: element.fontFamily });
    }
  }, []);

  const handlePointerDown = (event: KonvaEventObject<PointerEvent>) => {
    if (readOnly) return;
    if (pinchRef.current || (event.evt.pointerType === 'touch' && event.evt.isPrimary === false)) return;
    const stage = event.target.getStage();
    if (!stage) return;
    if (editorRef.current) commitEditor();
    const point = toBoard(stage);
    if (!point) return;

    if (tool === 'select') {
      if (event.target === stage) setSelectedId(null);
      return;
    }
    if (tool === 'pan') return;
    if (tool === 'text') {
      setEditor({ kind: 'text', x: point.x, y: point.y, w: 320, h: 70, value: '', fontSize: 26, fontFamily: 'cairo' });
      return;
    }
    if (tool === 'sticky') {
      setEditor({ kind: 'sticky', x: point.x, y: point.y, w: 220, h: 160, value: '', fontSize: 22, fontFamily: 'playpen-sans-arabic' });
      return;
    }
    if (tool === 'eraser') {
      eraseRef.current = new Set();
      const hit = hitTest(doc, point);
      if (hit) eraseRef.current.add(hit.id);
      return;
    }
    if (tool === 'pen' || tool === 'highlighter') {
      const next: Draft = { kind: 'stroke', points: [point] };
      draftRef.current = next;
      setDraft(next);
      return;
    }
    if (tool === 'line' || tool === 'arrow') {
      const next: Draft = { kind: 'line', start: point, current: point, arrow: tool === 'arrow' };
      draftRef.current = next;
      setDraft(next);
      return;
    }
    const next: Draft = { kind: 'shape', shape: tool, start: point, current: point };
    draftRef.current = next;
    setDraft(next);
  };

  const handlePointerMove = (event: KonvaEventObject<PointerEvent>) => {
    if (readOnly) return;
    if (pinchRef.current || (event.evt.pointerType === 'touch' && event.evt.isPrimary === false)) return;
    const stage = event.target.getStage();
    if (!stage) return;
    const point = toBoard(stage);
    if (!point) return;
    if (tool === 'eraser') {
      const hit = hitTest(doc, point);
      if (hit) eraseRef.current.add(hit.id);
      return;
    }
    const current = draftRef.current;
    if (!current) return;
    if (current.kind === 'stroke') {
      const last = current.points[current.points.length - 1];
      if (last && Math.hypot(point.x - last.x, point.y - last.y) < 1.5) return;
      const next: Draft = { ...current, points: [...current.points, point] };
      draftRef.current = next;
      setDraft(next);
    } else {
      const next = { ...current, current: point } as Draft;
      draftRef.current = next;
      setDraft(next);
    }
  };

  const handlePointerUp = () => {
    if (readOnly || pinchRef.current) return;
    if (tool === 'eraser') {
      const ids = Array.from(eraseRef.current);
      eraseRef.current = new Set();
      if (ids.length > 0) run({ type: 'element.delete', ids });
      return;
    }
    const current = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (!current) return;
    if (current.kind === 'stroke') {
      if (current.points.length < 2) return;
      const shapeHit = tool === 'pen' ? recognizeStroke(current.points) : null;
      if (shapeHit) {
        if (shapeHit.kind === 'line') {
          run({ type: 'element.add', element: { id: uid(), kind: 'line', x1: shapeHit.a.x, y1: shapeHit.a.y, x2: shapeHit.b.x, y2: shapeHit.b.y, color, strokeWidth: Math.max(width, 2), arrow: false } });
        } else {
          run({ type: 'element.add', element: { id: uid(), kind: 'shape', shape: shapeHit.kind, ...shapeHit.box, color, fill: 'transparent', strokeWidth: Math.max(width, 2), style: sketchStyle ? 'sketch' : 'clean' } });
        }
        return;
      }
      run({
        type: 'element.add',
        element: {
          id: uid(),
          kind: 'stroke',
          tool: tool === 'highlighter' ? 'highlighter' : 'pen',
          points: current.points,
          color,
          width: tool === 'highlighter' ? Math.max(width * 4, 16) : width,
        },
      });
      return;
    }
    if (current.kind === 'line') {
      if (Math.hypot(current.current.x - current.start.x, current.current.y - current.start.y) < 4) return;
      run({
        type: 'element.add',
        element: {
          id: uid(),
          kind: 'line',
          x1: current.start.x,
          y1: current.start.y,
          x2: current.current.x,
          y2: current.current.y,
          color,
          strokeWidth: Math.max(width, 2),
          arrow: current.arrow,
        },
      });
      return;
    }
    const box = normalizeBox(current.start.x, current.start.y, current.current.x, current.current.y);
    if (box.w < 6 || box.h < 6) return;
    run({
      type: 'element.add',
      element: {
        id: uid(),
        kind: 'shape',
        shape: current.shape,
        ...box,
        color,
        fill: 'transparent',
        strokeWidth: Math.max(width, 2),
        style: sketchStyle ? 'sketch' : 'clean',
      },
    });
  };

  const onWheel = (event: KonvaEventObject<WheelEvent>) => {
    event.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const oldScale = scale;
    const nextScale = clamp(event.evt.deltaY > 0 ? oldScale / 1.1 : oldScale * 1.1, 0.2, 3);
    const boardPoint = { x: (pointer.x - stagePos.x) / oldScale, y: (pointer.y - stagePos.y) / oldScale };
    setScale(nextScale);
    setStagePos(clampPos({ x: pointer.x - boardPoint.x * nextScale, y: pointer.y - boardPoint.y * nextScale }, nextScale, size));
  };

  const zoomBy = (factor: number) => {
    const nextScale = clamp(scale * factor, 0.2, 3);
    const center = { x: size.width / 2, y: size.height / 2 };
    const boardPoint = { x: (center.x - stagePos.x) / scale, y: (center.y - stagePos.y) / scale };
    setScale(nextScale);
    setStagePos(clampPos({ x: center.x - boardPoint.x * nextScale, y: center.y - boardPoint.y * nextScale }, nextScale, size));
  };

  const fitBounds = (box: Bounds, bottomInset = 0) => {
    const pad = 28;
    const availableHeight = Math.max(120, size.height - bottomInset);
    const nextScale = clamp(Math.min((size.width - pad * 2) / Math.max(box.w, 1), (availableHeight - pad * 2) / Math.max(box.h, 1)), 0.2, 0.6);
    setScale(nextScale);
    setStagePos(clampPos({
      x: (size.width - box.w * nextScale) / 2 - box.x * nextScale,
      y: (availableHeight - box.h * nextScale) / 2 - box.y * nextScale,
    }, nextScale, size));
  };

  const fitBoard = () => {
    const nextScale = clamp(Math.min((size.width - 32) / BOARD_WIDTH, (size.height - 32) / BOARD_HEIGHT), 0.15, 2);
    setScale(nextScale);
    setStagePos({ x: (size.width - BOARD_WIDTH * nextScale) / 2, y: (size.height - BOARD_HEIGHT * nextScale) / 2 });
  };

  const startPresenting = () => {
    setPresenting(true);
    requestAnimationFrame(fitToContent);
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  const stopPresenting = () => {
    setPresenting(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  };

  useEffect(() => {
    if (!presenting) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        stopPresenting();
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const total = Math.max(doc.slides.length, 1);
      if (total < 2) return;
      const direction = event.key === 'ArrowLeft' ? 1 : -1;
      const next = Math.min(Math.max(doc.activeSlide + direction, 0), total - 1);
      if (next !== doc.activeSlide) run({ type: 'board.slide.select', index: next });
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, [presenting, doc.activeSlide, doc.slides.length, run]);

  const fitToContent = () => {
    if (doc.elements.length === 0) {
      fitBoard();
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const element of doc.elements) {
      const box = elementBounds(element);
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.w);
      maxY = Math.max(maxY, box.y + box.h);
    }
    const pad = 60;
    const nextScale = clamp(Math.min((size.width - pad * 2) / Math.max(maxX - minX, 1), (size.height - pad * 2) / Math.max(maxY - minY, 1)), 0.2, 2);
    setScale(nextScale);
    setStagePos({ x: (size.width - (maxX - minX) * nextScale) / 2 - minX * nextScale, y: (size.height - (maxY - minY) * nextScale) / 2 - minY * nextScale });
  };

  // Phones read a lesson by width, not by shrinking a 16:9 page to 4px text.
  const fitInitial = () => {
    const view = pendingView.current;
    if (view) {
      pendingView.current = null;
      setScale(view.scale);
      setStagePos(clampPos({ x: view.x, y: view.y }, view.scale, size));
      return;
    }
    if (size.width >= 640) {
      fitToContent();
      return;
    }
    if (doc.elements.length === 0) {
      fitBoard();
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const element of doc.elements) {
      const box = elementBounds(element);
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.w);
      maxY = Math.max(maxY, box.y + box.h);
    }
    const nextScale = clamp((size.width - 24) / Math.max(maxX - minX, 1), 0.45, 1.2);
    setScale(nextScale);
    setStagePos(clampPos({ x: (size.width - (maxX - minX) * nextScale) / 2 - minX * nextScale, y: 20 - minY * nextScale }, nextScale, size));
  };

  const prevSizeRef = useRef({ width: 0, height: 0 });
  const fittedRef = useRef(false);
  useEffect(() => {
    if (size.width <= 0 || size.height <= 0) return;
    const previous = prevSizeRef.current;
    prevSizeRef.current = size;
    if (!fittedRef.current) {
      fittedRef.current = true;
      const frame = requestAnimationFrame(() => fitInitial());
      return () => cancelAnimationFrame(frame);
    }
    if (previous.width > 0 && (previous.width !== size.width || previous.height !== size.height)) {
      // Keep the board point at the viewport centre instead of re-fitting on rotation/keyboard.
      setStagePos((pos) => ({ x: pos.x + (size.width - previous.width) / 2, y: pos.y + (size.height - previous.height) / 2 }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height]);

  const lastFocusStep = useRef<number | null>(null);
  useEffect(() => {
    if (focusStep === null) {
      lastFocusStep.current = null;
      return;
    }
    if (focusStep === lastFocusStep.current) return;
    const prefix = `ai-${focusStep + 1}-`;
    const elements = doc.elements.filter((element) => element.id.startsWith(prefix));
    if (elements.length === 0) return;
    lastFocusStep.current = focusStep;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const element of elements) {
      const box = elementBounds(element);
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.w);
      maxY = Math.max(maxY, box.y + box.h);
    }
    const bottomInset = agentOpen && size.width < 640 ? Math.min(size.height * 0.62, 480) : 0;
    const frame = requestAnimationFrame(() => fitBounds({ x: minX, y: minY, w: maxX - minX, h: maxY - minY }, bottomInset));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusStep, doc.elements, size.width, size.height, agentOpen]);

  useEffect(() => {
    if (!agentOpen && fitRequest === 0) return;
    if (size.width <= 0 || size.height <= 0) return;
    const focus = agentFocusRef.current;
    const frame = requestAnimationFrame(() => {
      if (size.width < 640 && focus) fitBounds(focus);
      else fitToContent();
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height, fitRequest, agentOpen]);

  const deleteSelected = () => {
    if (selectedId) run({ type: 'element.delete', ids: [selectedId] });
    setSelectedId(null);
  };

  const duplicateSelected = () => {
    if (!selectedId) return;
    const newId = uid();
    run({ type: 'element.duplicate', id: selectedId, newId, dx: 24, dy: 24 });
    setSelectedId(newId);
  };

  useEffect(() => {
    if (readOnly) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        setHistory((h) => (event.shiftKey ? redo(h) : undo(h)));
        return;
      }
      if (mod && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        setHistory((h) => redo(h));
        return;
      }
      if (mod && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedId) {
          event.preventDefault();
          deleteSelected();
        }
        return;
      }
      if (event.key === 'Escape') {
        setSelectedId(null);
        setEditor(null);
        setMobilePanel(null);
        return;
      }
      if (doc.mode === 'slides' && !mod && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        const direction = event.key === 'ArrowLeft' ? 1 : -1;
        const next = Math.min(Math.max(doc.activeSlide + direction, 0), Math.max(doc.slides.length - 1, 0));
        if (next !== doc.activeSlide) {
          event.preventDefault();
          run({ type: 'board.slide.select', index: next });
        }
        return;
      }
      const shortcuts: Record<string, Tool> = {
        v: 'select', p: 'pen', h: 'highlighter', e: 'eraser', t: 'text', s: 'sticky',
        r: 'rect', o: 'ellipse', g: 'triangle', l: 'line', a: 'arrow',
      };
      const next = shortcuts[event.key.toLowerCase()];
      if (next && !mod) setTool(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const exportDeck = useCallback(async (format: 'png' | 'pdf' | 'svg') => {
    setExporting(true);
    setExportNotice(null);
    try {
      const onProgress = (done: number, total: number) => setExportNotice(`جارٍ تجهيز ${done} / ${total}…`);
      if (format === 'svg') exportSvgSlides(doc, { onProgress });
      else await exportSlides(doc, format, { onProgress });
      setExportNotice(format === 'pdf' ? 'تم تنزيل ملف PDF' : format === 'svg' ? 'تم تنزيل ملفات SVG' : 'تم تنزيل الصور');
    } catch (error) {
      setExportNotice(error instanceof Error ? error.message : 'تعذّر التصدير');
    } finally {
      setExporting(false);
    }
  }, [doc]);

  const download = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const url = stage.toDataURL({ pixelRatio: 2 });
    const link = document.createElement('a');
    link.download = `${title || 'board'}.png`;
    link.href = url;
    link.click();
  }, [title]);

  const renderElement = (element: BoardElement) => {
    const common = {
      id: element.id,
      draggable: !readOnly && tool === 'select' && !editor,
      onClick: () => { if (!readOnly && tool === 'select') setSelectedId(element.id); },
      onTap: () => { if (!readOnly && tool === 'select') setSelectedId(element.id); },
      onDblClick: () => {
        if (element.kind === 'interactive') { setInteractive(element); return; }
        if (readOnly) return;
        if (element.kind === 'tool') openTool(element);
        else openEditorFor(element);
      },
      onDblTap: () => {
        if (element.kind === 'interactive') { setInteractive(element); return; }
        if (readOnly) return;
        if (element.kind === 'tool') openTool(element);
        else openEditorFor(element);
      },
    };

    if (element.kind === 'stroke') {
      return (
        <PenStroke
          key={element.id}
          {...common}
          points={element.points}
          color={element.color}
          width={element.width}
          highlighter={element.tool === 'highlighter'}
          onDragEnd={(e) => {
            const node = e.currentTarget;
            const dx = node.x();
            const dy = node.y();
            node.position({ x: 0, y: 0 });
            run({ type: 'element.move', ids: [element.id], dx, dy });
          }}
        />
      );
    }

    if (element.kind === 'line') {
      return (
        <ConnectorBody
          key={element.id}
          {...common}
          element={element}
          doc={doc}
          onDragEnd={(e) => {
            const node = e.currentTarget;
            const dx = node.x();
            const dy = node.y();
            node.position({ x: 0, y: 0 });
            run({ type: 'element.move', ids: [element.id], dx, dy });
          }}
        />
      );
    }

    if (element.kind === 'image') {
      return (
        <Group key={element.id} {...common} x={element.x} y={element.y} ref={(node) => { if (node) nodeRefs.current.set(element.id, node); }}>
          <BoardImage element={element} />
        </Group>
      );
    }

    return (
      <Group
        key={element.id}
        {...common}
        x={element.x}
        y={element.y}
        ref={(node) => {
          if (node) nodeRefs.current.set(element.id, node);
        }}
        onDragEnd={(e) => {
          const node = e.currentTarget;
          const dx = node.x() - element.x;
          const dy = node.y() - element.y;
          node.position({ x: element.x, y: element.y });
          run({ type: 'element.move', ids: [element.id], dx, dy });
        }}
        onTransformEnd={(e) => {
          const node = e.currentTarget;
          const scaleX = node.scaleX();
          const scaleY = node.scaleY();
          node.scaleX(1);
          node.scaleY(1);
          const next = {
            ...element,
            x: node.x(),
            y: node.y(),
            w: Math.max(element.kind === 'sticky' ? 80 : element.kind === 'tool' ? 220 : 20, element.w * scaleX),
            h: Math.max(element.kind === 'sticky' ? 60 : element.kind === 'tool' ? 120 : 20, element.h * scaleY),
          } as BoardElement;
          run({ type: 'element.replace', element: next });
        }}
      >
        {element.kind === 'shape' && <ShapeBody element={element} />}
        {element.kind === 'sticky' && (
          <>
            <Rect width={element.w} height={element.h} fill={element.color} cornerRadius={8} shadowColor="#0f172a" shadowOpacity={0.18} shadowBlur={10} shadowOffsetY={4} />
            <KonvaText
              x={14}
              y={14}
              width={element.w - 28}
              height={element.h - 28}
              text={element.text}
              fontSize={element.fontSize}
              fontFamily={boardFontStack(element.fontFamily)} key={`${element.id}-f${fontsTick}`}
              fill={element.textColor}
              wrap="word"
              ellipsize
              align={isArabic(element.text) ? 'right' : 'left'}
              direction={isArabic(element.text) ? 'rtl' : 'ltr'}
              verticalAlign="top"
            />
          </>
        )}
        {element.kind === 'tool' && (
          <>
            <Rect width={element.w} height={element.h} fill="#ecfeff" stroke="#0891b2" strokeWidth={2} cornerRadius={14} shadowColor="#0f172a" shadowOpacity={0.12} shadowBlur={12} shadowOffsetY={4} />
            <KonvaText x={18} y={18} width={element.w - 36} height={element.h - 36} text={`${element.title}\n\n${element.tool === 'atlas' ? '🗺️ Atlas — خريطة تفاعلية' : '🧪 Science Lab — جدول دوري وعارض جزيئات'}\n\nانقر مرتين للفتح`} fontSize={22} lineHeight={1.4} fontFamily="IBM Plex Sans Arabic, Cairo, sans-serif" fill="#0e7490" wrap="word" align="right" direction="rtl" verticalAlign="middle" />
          </>
        )}
        {element.kind === 'interactive' && (
          <>
            <Rect width={element.w} height={element.h} fill="#ecfdf5" stroke="#059669" strokeWidth={2} cornerRadius={14} shadowColor="#0f172a" shadowOpacity={0.12} shadowBlur={12} shadowOffsetY={4} />
            <KonvaText x={18} y={18} width={element.w - 36} height={element.h - 36} text={`${element.title}\n\n▶ تجربة تفاعلية\n\nانقر مرتين للتشغيل`} fontSize={24} lineHeight={1.45} fontFamily="IBM Plex Sans Arabic, Cairo, sans-serif" fill="#047857" wrap="word" align="right" direction="rtl" verticalAlign="middle" />
          </>
        )}
        {element.kind === 'text' && (
          <KonvaText
            width={element.w}
            height={element.h}
            text={element.text}
            fontSize={element.fontSize}
            fontFamily={boardFontStack(element.fontFamily)} key={`${element.id}-f${fontsTick}`}
            fontStyle={element.bold ? 'bold' : 'normal'}
            fill={element.color}
            align={element.align === 'middle' ? 'center' : element.align === 'end' ? (isArabic(element.text) ? 'left' : 'right') : (isArabic(element.text) ? 'right' : 'left')}
            direction={isArabic(element.text) ? 'rtl' : 'ltr'}
            wrap="word"
            lineHeight={1.35}
          />
        )}
      </Group>
    );
  };

  const editorScreen = editor
    ? { left: stagePos.x + editor.x * scale, top: stagePos.y + editor.y * scale, width: editor.w * scale, height: editor.h * scale }
    : null;

  const chooseTool = (next: Tool) => {
    setTool(next);
    if (next !== 'select') setSelectedId(null);
    setMobilePanel(null);
  };

  const mobileAction = (label: string, icon: IconName, onClick: () => void, disabled = false) => (
    <button
      key={label}
      type="button"
      className="mobile-action"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
    >
      <Icon name={icon} className="h-5 w-5" />
      <span>{label}</span>
    </button>
  );

  return (
    <div className="board-shell bg-slate-100" data-element-count={doc.elements.length} data-scale={scale.toFixed(2)} data-mode={doc.mode} data-slide-count={doc.slides.length} data-presenting={presenting ? 'true' : undefined}>
      <div className="flex items-center gap-1 border-b border-slate-200 bg-white px-2 py-1.5 sm:hidden">
        {onBack && (
          <button type="button" onClick={onBack} className="tool-btn shrink-0 !text-slate-700 hover:!bg-slate-100" aria-label="رجوع">
            <Icon name="back" className="h-5 w-5" />
          </button>
        )}
        <input
          className="min-w-0 flex-1 rounded-lg border border-transparent px-1 py-1 text-sm font-semibold text-slate-900 outline-none hover:border-slate-200 focus:border-emerald-400"
          value={title}
          onChange={(e) => { if (!readOnly) onTitleChange?.(e.target.value); }}
          readOnly={readOnly}
          aria-label="عنوان السبورة"
          maxLength={200}
        />
        {readOnly ? (
          <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] text-emerald-700">مباشر</span>
        ) : (
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${saveState === 'error' ? 'bg-rose-500' : saveState === 'offline' ? 'bg-amber-400' : saveState === 'dirty' ? 'bg-slate-400' : 'bg-emerald-500'}`}
            title={SAVE_LABEL[saveState]}
            aria-label={`حالة الحفظ: ${SAVE_LABEL[saveState]}`}
          />
        )}
        {!readOnly && (
          <>
            <select
              aria-label="وضع السبورة"
              className="h-8 max-w-[5.5rem] rounded-lg border border-slate-200 bg-white px-1 text-[10px] font-semibold text-slate-700"
              value={doc.mode}
              onChange={(event) => run({ type: 'board.mode', mode: event.target.value as BoardMode })}
            >
              {(Object.keys(MODE_LABELS) as BoardMode[]).map((mode) => <option key={mode} value={mode}>{MODE_LABELS[mode]}</option>)}
            </select>
            <button type="button" className="tool-btn shrink-0 !text-slate-700 hover:!bg-slate-100" onClick={() => setMobilePanel('actions')} aria-label="خيارات السبورة">
              <Icon name="more" className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      <div className="hidden flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 sm:flex">
        {onBack && (
          <button type="button" onClick={onBack} className="tool-btn !text-slate-700 hover:!bg-slate-100" aria-label="رجوع">
            <Icon name="back" className="h-5 w-5" />
          </button>
        )}
        <input
          className="min-w-0 flex-1 rounded-lg border border-transparent px-2 py-1 text-base font-semibold text-slate-900 outline-none hover:border-slate-200 focus:border-emerald-400"
          value={title}
          onChange={(e) => { if (!readOnly) onTitleChange?.(e.target.value); }}
          readOnly={readOnly}
          aria-label="عنوان السبورة"
          maxLength={200}
        />
        {readOnly ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700">عرض مباشر</span>
        ) : (
          <span className={`rounded-full px-2.5 py-1 text-xs ${saveState === 'error' ? 'bg-rose-100 text-rose-700' : saveState === 'offline' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>
            {SAVE_LABEL[saveState]}
          </span>
        )}
        {!readOnly && (
          <select
            aria-label="وضع السبورة"
            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700"
            value={doc.mode}
            onChange={(event) => run({ type: 'board.mode', mode: event.target.value as BoardMode })}
          >
            {(Object.keys(MODE_LABELS) as BoardMode[]).map((mode) => <option key={mode} value={mode}>{MODE_LABELS[mode]}</option>)}
          </select>
        )}
        <div className="flex items-center gap-1">
          {readOnly && <button type="button" className="tool-btn !text-slate-700 hover:!bg-slate-100" onClick={download} aria-label="تنزيل صورة" title="تنزيل PNG">
            <Icon name="download" className="h-5 w-5" />
          </button>}
          {readOnly && <button type="button" className="tool-btn !text-slate-700 hover:!bg-slate-100" onClick={() => void exportDeck('svg')} disabled={exporting} aria-label="تنزيل SVG" title="تنزيل SVG">
            <Icon name="svg" className="h-5 w-5" />
          </button>}
          {!readOnly && (
            <div className="relative">
              <button
                type="button"
                className="tool-btn !text-slate-700 hover:!bg-slate-100"
                ref={moreButtonRef}
                onClick={() => setMoreOpen((open) => !open)}
                aria-label="إجراءات أخرى"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                title="إجراءات أخرى"
              >
                <Icon name="more" className="h-5 w-5" />
              </button>
              {moreOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMoreOpen(false)} aria-hidden="true" />
                  <div
                    ref={moreMenuRef}
                    role="menu"
                    aria-label="إجراءات السبورة"
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
                      event.preventDefault();
                      const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'));
                      const index = items.indexOf(document.activeElement as HTMLButtonElement);
                      const step = event.key === 'ArrowDown' ? 1 : -1;
                      items[(index + step + items.length) % Math.max(items.length, 1)]?.focus();
                    }}
                    className="absolute end-0 top-full z-40 mt-1 flex min-w-56 flex-col gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-elev-3">
                    <MenuItem label="نسخ" icon="copy" disabled={!selectedId} onPick={() => { duplicateSelected(); setMoreOpen(false); }} />
                    <MenuItem label="حذف" icon="trash" disabled={!selectedId} onPick={() => { deleteSelected(); setMoreOpen(false); }} />
                    {onSaveToLibrary && (
                      <MenuItem label="حفظ في المكتبة" icon="library" onPick={() => { setMoreOpen(false); onSaveToLibrary(doc); }} />
                    )}
                    <MenuItem label="تنزيل صورة" icon="download" onPick={() => { setMoreOpen(false); download(); }} />
                    <MenuItem label="تنزيل SVG" icon="svg" disabled={exporting} onPick={() => { setMoreOpen(false); void exportDeck('svg'); }} />
                    <MenuItem label="مختبر المحاكاة" icon="atom" onPick={() => { setMoreOpen(false); setSimulationOpen(true); }} />
                    {onLiveOpen && (
                      <MenuItem label="Live" icon="live" onPick={() => { setMoreOpen(false); onLiveOpen(); }} />
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className={`board-canvas-wrap board-stage ${agentOpen ? 'sm:pl-[23rem]' : ''}`} ref={wrapRef}>
        <Stage
          ref={stageRef}
          width={size.width}
          height={size.height}
          scaleX={scale}
          scaleY={scale}
          x={stagePos.x}
          y={stagePos.y}
          draggable={readOnly || tool === 'pan'}
          onDragEnd={(e) => setStagePos(clampPos({ x: e.target.x(), y: e.target.y() }, scale, size))}
          onPointerDown={readOnly ? undefined : handlePointerDown}
          onPointerMove={readOnly ? undefined : handlePointerMove}
          onPointerUp={readOnly ? undefined : handlePointerUp}
          onMouseLeave={readOnly ? undefined : handlePointerUp}
          onWheel={onWheel}
          style={{ cursor: readOnly || tool === 'pan' ? 'grab' : tool === 'select' ? 'default' : 'crosshair' }}
        >
          <Layer listening={false}>
            {doc.mode !== 'infinite' && (
              <Rect width={BOARD_WIDTH} height={BOARD_HEIGHT} fill={doc.background} shadowColor="#0f172a" shadowOpacity={0.12} shadowBlur={24} />
            )}
          </Layer>
          <Layer listening={!readOnly}>
            {doc.elements.map(renderElement)}
            {!readOnly && <Transformer ref={transformerRef} rotateEnabled={false} borderStroke="#059669" anchorStroke="#059669" anchorFill="#ffffff" anchorSize={9} />}
          </Layer>
          <Layer listening={false}>
            {!readOnly && selected && (() => {
              const box = elementBounds(selected);
              return <Rect x={box.x} y={box.y} width={box.w} height={box.h} stroke="#059669" strokeWidth={2 / scale} dash={[8 / scale, 6 / scale]} />;
            })()}
            {draft?.kind === 'stroke' && (
              <PenStroke points={draft.points} color={color} width={tool === 'highlighter' ? Math.max(width * 4, 16) : width} highlighter={tool === 'highlighter'} />
            )}
            {draft?.kind === 'line' && (
              <Arrow points={[draft.start.x, draft.start.y, draft.current.x, draft.current.y]} stroke={color} fill={color} strokeWidth={Math.max(width, 2)} pointerLength={draft.arrow ? 14 : 0} pointerWidth={draft.arrow ? 12 : 0} />
            )}
            {draft?.kind === 'shape' && (() => {
              const box = normalizeBox(draft.start.x, draft.start.y, draft.current.x, draft.current.y);
              if (draft.shape === 'rect') return <Rect x={box.x} y={box.y} width={box.w} height={box.h} stroke={color} strokeWidth={Math.max(width, 2)} />;
              if (draft.shape === 'ellipse') return <Ellipse x={box.x + box.w / 2} y={box.y + box.h / 2} radiusX={box.w / 2} radiusY={box.h / 2} stroke={color} strokeWidth={Math.max(width, 2)} />;
              return <Line points={[box.x + box.w / 2, box.y, box.x + box.w, box.y + box.h, box.x, box.y + box.h]} closed stroke={color} strokeWidth={Math.max(width, 2)} />;
            })()}
          </Layer>
        </Stage>
        {!readOnly && (
          <EngineDock
            elements={doc.elements}
            view={{ x: -stagePos.x / scale, y: -stagePos.y / scale, w: size.width / scale, h: size.height / scale }}
            sketch={sketchStyle}
            onToggleSketch={() => setSketchStyle((v) => !v)}
            onPanTo={(x, y) => setStagePos(clampPos({ x: size.width / 2 - x * scale, y: size.height / 2 - y * scale }, scale, size))}
            onTemplate={insertTemplate}
          />
        )}

        <SimulationLayer
          elements={doc.elements.filter((element): element is Extract<BoardElement, { kind: 'interactive' }> => element.kind === 'interactive')}
          stagePos={stagePos}
          scale={scale}
          viewport={size}
          readOnly={readOnly}
          onCommand={run}
          onOpen={setInteractive}
        />

        {!readOnly && onAgentOpen && !agentOpen && (
          <button
            type="button"
            onClick={onAgentOpen}
            aria-label="المدرس الذكي"
            className="absolute bottom-3 right-3 z-20 flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-elev-3 active:scale-95 sm:hidden"
          >
            <Icon name="sparkles" className="h-5 w-5" />
            <span>المدرس الذكي</span>
          </button>
        )}

        {doc.elements.length === 0 && !editor && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="rounded-2xl bg-white/90 px-5 py-4 text-center shadow-elev-2">
              <p className="text-sm font-semibold text-slate-700">{readOnly ? 'بانتظار محتوى السبورة' : 'ابدأ بالرسم أو أضف ملاحظة'}</p>
              <p className="mt-1 text-xs text-slate-500">{readOnly ? 'سيظهر هنا ما يكتبه المدرس مباشرة.' : 'قلم، نص، أشكال، وملاحظات لاصقة — كلها تُحفظ تلقائياً'}</p>
            </div>
          </div>
        )}

        {!readOnly && editor && editorScreen && (
          <BoardFontPicker
            value={editor.fontFamily}
            onPick={(id) => setEditor((current) => (current ? { ...current, fontFamily: resolveBoardFont(id) } : current))}
            style={{ position: 'absolute', left: editorScreen.left, top: Math.max(0, editorScreen.top - 48) }}
          />
        )}
        {!readOnly && editor && editorScreen && (
          <textarea
            ref={editorInputRef}
            dir="auto"
            className={editor.kind === 'sticky' ? 'sticky-editor' : 'text-editor'}
            style={{
              left: editorScreen.left,
              top: editorScreen.top,
              width: Math.min(Math.max(editorScreen.width, 160), 360),
              height: Math.max(editorScreen.height, 96),
              background: editor.kind === 'sticky' ? stickyColor : 'rgba(255,255,255,.97)',
              fontSize: Math.max(14, Math.min(editor.fontSize * scale, 20)),
              fontFamily: boardFontStack(editor.fontFamily),
            }}
            value={editor.value}
            onChange={(e) => setEditor((current) => (current ? { ...current, value: e.target.value } : current))}
            onBlur={commitEditor}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commitEditor();
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setEditor(null);
              }
            }}
            placeholder={editor.kind === 'sticky' ? 'اكتب ملاحظة…' : 'اكتب نصاً…'}
          />
        )}
      </div>

      {presenting && (
        <div className="present-controls" dir="rtl" aria-label="أدوات العرض">
          <button
            type="button"
            onClick={() => run({ type: 'board.slide.select', index: Math.max(0, doc.activeSlide - 1) })}
            disabled={doc.slides.length < 2 || doc.activeSlide === 0}
            className="rounded-full bg-white/90 px-4 py-2 text-lg font-bold text-slate-800 shadow-elev-3 disabled:opacity-40"
            aria-label="الشريحة السابقة"
          >
            ›
          </button>
          <span className="rounded-full bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-white" data-testid="present-counter">
            {Math.min(doc.activeSlide + 1, Math.max(doc.slides.length, 1))} / {Math.max(doc.slides.length, 1)}
          </span>
          <button
            type="button"
            onClick={() => run({ type: 'board.slide.select', index: Math.min(Math.max(doc.slides.length, 1) - 1, doc.activeSlide + 1) })}
            disabled={doc.slides.length < 2 || doc.activeSlide >= doc.slides.length - 1}
            className="rounded-full bg-white/90 px-4 py-2 text-lg font-bold text-slate-800 shadow-elev-3 disabled:opacity-40"
            aria-label="الشريحة التالية"
          >
            ‹
          </button>
          <button type="button" onClick={stopPresenting} className="rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-elev-3" aria-label="خروج من العرض">
            خروج
          </button>
        </div>
      )}
      {(doc.mode === 'slides' || doc.slides.length > 1) && (
        <SlideBar
          doc={doc}
          onCommand={run}
          readOnly={readOnly}
          exporting={exporting}
          onExportPdf={() => void exportDeck('pdf')}
          onExportImages={() => void exportDeck('png')}
          onExportSvg={() => void exportDeck('svg')}
        />
      )}
      {exportNotice && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-40 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs text-white shadow-elev-3" role="status">
          {exportNotice}
        </div>
      )}

      {!readOnly && <div className="hidden border-t border-slate-800 bg-[#080d1e] px-2 py-2 sm:block">
        <div className="board-toolbar flex flex-wrap items-center gap-1 pb-1">
          {TOOLS.map((item) => (
            <button
              key={item.tool}
              type="button"
              className="tool-btn"
              aria-pressed={tool === item.tool}
              aria-label={item.label}
              title={item.label}
              onClick={() => {
                setTool(item.tool);
                if (item.tool !== 'select') setSelectedId(null);
              }}
            >
              <Icon name={item.icon} className="h-5 w-5" />
            </button>
          ))}
          <span className="mx-1 h-8 w-px bg-white/15" />
          {PALETTE.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`لون ${swatch}`}
              onClick={() => setColor(swatch)}
              className={`h-8 w-8 rounded-full border-2 transition ${color === swatch ? 'scale-110 border-white' : 'border-transparent'}`}
              style={{ background: swatch }}
            />
          ))}
          <span className="mx-1 h-8 w-px bg-white/15" />
          {WIDTHS.map((option) => (
            <button
              key={option}
              type="button"
              aria-label={`سمك ${option}`}
              onClick={() => setWidth(option)}
              className={`grid h-8 w-8 place-items-center rounded-lg ${width === option ? 'bg-white/20' : 'hover:bg-white/10'}`}
            >
              <span className="rounded-full bg-white" style={{ width: option + 2, height: option + 2 }} />
            </button>
          ))}
          {tool === 'sticky' && (
            <>
              <span className="mx-1 h-8 w-px bg-white/15" />
              {STICKY_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`لون ملاحظة ${swatch}`}
                  onClick={() => setStickyColor(swatch)}
                  className={`h-8 w-8 rounded-md border-2 ${stickyColor === swatch ? 'border-white' : 'border-transparent'}`}
                  style={{ background: swatch }}
                />
              ))}
            </>
          )}
          <span className="mx-1 h-8 w-px bg-white/15" />
          <button type="button" className="tool-btn" onClick={() => zoomBy(1 / 1.2)} aria-label="تصغير">
            <Icon name="zoom-out" className="h-5 w-5" />
          </button>
          <span aria-label="نسبة التكبير" role="status" className="min-w-12 text-center text-xs text-slate-300">{Math.round(scale * 100)}%</span>
          <button type="button" className="tool-btn" onClick={() => zoomBy(1.2)} aria-label="تكبير">
            <Icon name="zoom-in" className="h-5 w-5" />
          </button>
          <button type="button" className="tool-btn" onClick={fitToContent} aria-label="ملاءمة">
            <Icon name="fit" className="h-5 w-5" />
          </button>
          <span className="mx-1 h-8 w-px bg-white/15" />
          <button type="button" className="tool-btn disabled:opacity-30" onClick={() => setHistory((h) => undo(h))} disabled={!canUndo(history)} aria-label="تراجع" title="تراجع">
            <Icon name="undo" className="h-5 w-5" />
          </button>
          <button type="button" className="tool-btn disabled:opacity-30" onClick={() => setHistory((h) => redo(h))} disabled={!canRedo(history)} aria-label="إعادة" title="إعادة">
            <Icon name="redo" className="h-5 w-5" />
          </button>
          <span className="mx-1 h-8 w-px bg-white/15" />
          {onPdfOpen && (
            <button type="button" className="tool-btn" onClick={onPdfOpen} aria-label="PDF Lab" title="PDF Lab">
              <Icon name="pdf" className="h-5 w-5" />
            </button>
          )}
          {onAgentOpen && (
            <button type="button" className="tool-btn !text-emerald-300" onClick={onAgentOpen} aria-label="المدرس الذكي" title="المدرس الذكي">
              <Icon name="sparkles" className="h-5 w-5" />
            </button>
          )}
          <button type="button" className="tool-btn !text-sky-300" onClick={startPresenting} aria-label="وضع العرض" title="وضع العرض">
            <Icon name="live" className="h-5 w-5" />
          </button>
        </div>
      </div>}

      {!readOnly && (
        <div className="mobile-toolbar border-t border-slate-800 bg-[#080d1e] pb-[max(0.4rem,env(safe-area-inset-bottom))] sm:hidden">
          <div className="grid grid-cols-5 gap-1 px-1 py-1.5">
            {MOBILE_PRIMARY_TOOLS.map((item) => (
              <button
                key={item.tool}
                type="button"
                className="tool-btn shrink-0"
                aria-pressed={tool === item.tool}
                aria-label={item.label}
                onClick={() => chooseTool(item.tool)}
              >
                <Icon name={item.icon} className="h-5 w-5" />
              </button>
            ))}
            <button
              type="button"
              className="tool-btn shrink-0"
              aria-label="اللون"
              onClick={() => setMobilePanel('style')}
            >
              <span className="h-5 w-5 rounded-full border-2 border-white" style={{ background: tool === 'sticky' ? stickyColor : color }} />
            </button>
            {onAgentOpen && (
              <button
                type="button"
                className="tool-btn shrink-0 !text-emerald-700"
                aria-label="المدرس الذكي"
                onClick={onAgentOpen}
              >
                <Icon name="sparkles" className="h-5 w-5" />
              </button>
            )}
            <span role="status" aria-label="نسبة التكبير (هاتف)" className="grid place-items-center text-[10px] text-slate-300">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              className="tool-btn shrink-0"
              aria-label="المزيد"
              onClick={() => setMobilePanel('actions')}
            >
              <Icon name="more" className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {mobilePanel && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-900/45 sm:hidden"
          onClick={() => setMobilePanel(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={mobilePanel === 'actions' ? 'المزيد من الأدوات' : mobilePanel === 'shapes' ? 'الأشكال' : 'اللون والسمك'}
            className="max-h-[78dvh] w-full overflow-y-auto rounded-t-3xl bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300" />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {mobilePanel === 'actions' ? 'المزيد من الأدوات' : mobilePanel === 'shapes' ? 'الأشكال' : 'اللون والسمك'}
              </h2>
              <button
                type="button"
                className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100"
                aria-label="إغلاق"
                onClick={() => setMobilePanel(null)}
              >
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>

            {mobilePanel === 'style' && (
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-xs font-medium text-slate-500">لون القلم</p>
                  <div className="grid grid-cols-8 gap-2">
                    {PALETTE.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        aria-label={`لون ${swatch}`}
                        aria-pressed={color === swatch}
                        onClick={() => setColor(swatch)}
                        className={`h-9 w-9 rounded-full border-2 ${color === swatch ? 'border-slate-900 ring-2 ring-slate-200' : 'border-white'}`}
                        style={{ background: swatch }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-xs font-medium text-slate-500">سُمك القلم</p>
                  <div className="flex gap-2">
                    {WIDTHS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-label={`سمك ${option}`}
                        aria-pressed={width === option}
                        onClick={() => setWidth(option)}
                        className={`grid h-11 w-11 place-items-center rounded-xl border ${width === option ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white'}`}
                      >
                        <span className="rounded-full bg-slate-900" style={{ width: option + 2, height: option + 2 }} />
                      </button>
                    ))}
                  </div>
                </div>
                {tool === 'sticky' && (
                  <div>
                    <p className="mb-2 text-xs font-medium text-slate-500">لون الملاحظة</p>
                    <div className="grid grid-cols-6 gap-2">
                      {STICKY_COLORS.map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          aria-label={`لون ملاحظة ${swatch}`}
                          aria-pressed={stickyColor === swatch}
                          onClick={() => setStickyColor(swatch)}
                          className={`h-10 w-full rounded-lg border-2 ${stickyColor === swatch ? 'border-slate-900' : 'border-white'}`}
                          style={{ background: swatch }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {mobilePanel === 'shapes' && (
              <div className="grid grid-cols-3 gap-2">
                {MOBILE_SHAPE_TOOLS.map((item) => mobileAction(item.label, item.icon, () => chooseTool(item.tool)))}
                {mobileAction('تحريك', 'pan', () => chooseTool('pan'))}
              </div>
            )}

            {mobilePanel === 'actions' && (
              <div className="grid grid-cols-4 gap-2">
                {mobileAction('تراجع', 'undo', () => setHistory((current) => undo(current)), !canUndo(history))}
                {mobileAction('إعادة', 'redo', () => setHistory((current) => redo(current)), !canRedo(history))}
                {mobileAction('نسخ', 'copy', duplicateSelected, !selectedId)}
                {mobileAction('حذف', 'trash', deleteSelected, !selectedId)}
                {mobileAction('أشكال', 'shapes', () => setMobilePanel('shapes'))}
                {mobileAction('محاكاة', 'atom', () => setSimulationOpen(true))}
                {onSaveToLibrary && mobileAction('المكتبة', 'library', () => onSaveToLibrary(doc))}
                <button type="button" className="mobile-action" onClick={download} aria-label="تنزيل صورة">
                  <Icon name="download" className="h-5 w-5" />
                  <span>تنزيل صورة</span>
                </button>
                {onPdfOpen && mobileAction('PDF Lab', 'pdf', onPdfOpen)}
                {onAgentOpen && mobileAction('المدرس الذكي', 'sparkles', onAgentOpen)}
                {onLiveOpen && mobileAction('Live', 'live', onLiveOpen)}
                {mobileAction('تصغير', 'zoom-out', () => zoomBy(1 / 1.2))}
                {mobileAction('تكبير', 'zoom-in', () => zoomBy(1.2))}
                {mobileAction('ملاءمة', 'fit', fitToContent)}
                {!readOnly && mobileAction('عرض', 'live', startPresenting)}
              </div>
            )}
          </div>
        </div>
      )}
      {simulationOpen && <SimulationGallery onPick={insertSimulation} onClose={() => setSimulationOpen(false)} />}
      {interactive && <InteractiveModal element={interactive} onClose={() => setInteractive(null)} />}
    </div>
  );
}
