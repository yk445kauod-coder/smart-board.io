import { preferredSize, quizAnswerIndex, renderHeroParts, renderVisual } from './visuals/index';
import type { VisualAction } from './visuals/types';
import { defaultBoardFont } from '../../../shared/board/fonts';
import type { AgentAction } from './schema';
import { applyCanvasAction } from './canvas/apply';
import type { BuildStep } from './canvas/types';
import { resolveFormat } from './richtext/format';
import { normalizeRichSource } from './richtext/normalize';
import { getMeta, prepareSim } from './simulations/registry';
import type { MotionRequest } from './mograph/motion';
import {
  layoutComparison,
  layoutCycle,
  layoutGraph,
  layoutMindMap,
  layoutNumberLine,
  layoutProcess,
  layoutTimeline,
  layoutVenn,
  type DiagramLayout,
  type DiagramShape,
} from './diagrams';
import {
  currentSlideFrame,
  FOLLOW_MAX_ZOOM,
  type CameraStep,
} from './camera';
import {
  SLIDE_H,
  SLIDE_MARGIN,
  SLIDE_W,
  clampRect,
  regionRect,
  resolvePlacement,
  unionRect,
  type Rect,
  type RegionName,
} from './layout';
import { isNarrowBoard, slideMargin, slideSize } from './layout';
import { fitNodesToColumn } from './phoneColumn';
import { cardWidthOptions, layoutCard, type CardPiece } from './cards';
import { iconDataUrl } from './icons';
import { chooseTemplate, regionForCard, type PageTemplate } from './templates';
import { SCENE_H, SCENE_W } from './scenes/svgKit';
import { parseSceneParams } from './scenes/registry';
import { sanitizeSvg } from './scenes/sanitize';
import { normaliseSpin, specForElement } from './r3dfr';
import { resolveModel } from './model3d';
import { parseLibraryPlacement } from './model3d/library/placement';
import { registerDesign, validateDesign } from './model3d/design';
import {
  alignFor,
  isolateLatinRuns,
  lessonDir,
  measureText,
  normalizeArabicPunctuation,
  textDir as directionOf,
} from './rtl';
import { applyExtraAction, type ExtraAction, type ExtraContext } from './extraActions';
import { resolveAt, resolveId, type AtSpec, type PlaceTarget } from './placement';

/**
 * Pure board executor for the AI Teacher. It works on a deep copy of the board,
 * so a batch either applies completely (the caller then commits it in one state
 * update, which is one undo step) or throws and leaves the real board untouched.
 *
 * Placement is decided here, not by the model: every new element goes to a free
 * spot inside the slide (see layout.ts). When a page is full the batch starts the
 * next slide. Camera steps are returned for the App to animate; they are never
 * part of the board state, so they are not in undo history.
 */

export interface AgentNode {
  id: string;
  type?: string;
  position: { x: number; y: number };
  data: Record<string, unknown>;
  [key: string]: unknown;
}

export interface AgentEdge {
  id: string;
  source: string;
  target: string;
  [key: string]: unknown;
}

export interface AgentPage {
  id: string;
  name: string;
  nodes: AgentNode[];
  edges: AgentEdge[];
}

export interface AgentBoard {
  pages: AgentPage[];
  active: number;
}

export interface ApplyOptions {
  idFactory?: () => string;
  isAr?: boolean;
  /**
   * Image results keyed by the action's index in the batch. A string is a
   * loaded image address; null (or a missing key) puts a placeholder on the board.
   */
  images?: Record<number, string | null>;
}

export interface ApplyResult {
  board: AgentBoard;
  applied: number;
  /** Actions that pointed at an element that no longer exists. They are skipped, not fatal. */
  skipped: string[];
  /**
   * Camera steps for the App to animate, in order. Explicit camera actions win;
   * otherwise the camera follows the last thing written.
   */
  camera: CameraStep[];
  /** Motion requests to play over the board. They never change the board or the undo history. */
  motions: MotionRequest[];
  /** Rectangle of the last thing written in this batch, on the active page. */
  lastWritten: Rect | null;
  /** How many new slides this batch started. */
  newPages: number;
  /** Choreography: build order and boxes for canvas objects written in this batch (empty when none). */
  build: BuildStep[];
  /** The batch asked to undo the last step. The App performs the undo on its own history. */
  undoRequested: boolean;
}

export const MAX_NODES_PER_PAGE = 400;
/** Infographic kinds drawn with more width than height (see placeVisual). */
const RICH_INFO_KINDS: string[] = ['annotated', 'compare', 'flashcards', 'hero', 'stats'];
const DEFAULT_NOTE_W = 260;
const DEFAULT_TEXT_W = 420;
const FLOW_BOX_W = 240;
const FLOW_BOX_H = 120;
const FLOW_GAP = 90;
const MAX_NUMBER_LINE_TICKS = 40;
const SHAPE_LABEL_SIZE = 28;
/** Diagram sizes tried in order when the full size does not fit the free room. */
const DIAGRAM_SCALES = [1, 0.9, 0.8, 0.7, 0.6, 0.5];
/** Most camera visits for the blocks of one batch. */
const MAX_FOLLOW_STEPS = 16;

/** Default footprint for each diagram kind when the model gives no size. */
const DIAGRAM_SIZE: Record<string, { w: number; h: number }> = {
  mindMap: { w: 1000, h: 640 },
  process: { w: 1200, h: 480 },
  timeline: { w: 1200, h: 400 },
  comparison: { w: 1000, h: 560 },
  numberLine: { w: 1200, h: 240 },
  graph: { w: 900, h: 640 },
  venn: { w: 1000, h: 640 },
  cycle: { w: 800, h: 640 },
};

const SHAPE_KIND: Record<string, string> = {
  rect: 'rectangle',
  ellipse: 'ellipse',
  triangle: 'triangle',
  diamond: 'diamond',
};

const DIAGRAM_SHAPE_KIND: Record<DiagramShape, string> = {
  rect: 'rectangle',
  ellipse: 'ellipse',
  diamond: 'diamond',
};

/** Direction of a piece of text (any Arabic makes it right-to-left). */
export const textDir = (value: string): 'rtl' | 'ltr' => directionOf(value);

/** Text as it is stored on the board: Arabic punctuation and Latin runs fixed. */
export const cleanText = (value: string): string => {
  const normal = normalizeArabicPunctuation(value);
  return isolateLatinRuns(normal);
};

const defaultId = (): string => `ag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const num = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

const nodeSize = (node: AgentNode): { w: number; h: number } => {
  const w = num(node.data.width, node.type === 'text' ? DEFAULT_TEXT_W : 240);
  const h = num(node.data.height, node.type === 'text' ? 60 : 120);
  return { w, h };
};

/**
 * Rectangle a node really takes up on the board: text is measured with its wrap,
 * notes and cards with their text. Arrows are lines, not boxes, so they are not counted.
 */
export const nodeRect = (node: AgentNode): Rect | null => {
  if (node.type === 'arrow') return null;
  const x = node.position.x;
  const y = node.position.y;
  // Legacy text can keep its words in text, content or label; any of them counts.
  const words = [node.data.text, node.data.content, node.data.label].find((v): v is string => typeof v === 'string') ?? '';
  if (node.type === 'text') {
    const w = num(node.data.width, DEFAULT_TEXT_W);
    const fontSize = num(node.data.fontSize, 28);
    return { x, y, w, h: measureText(words, w, fontSize).height };
  }
  if (node.type === 'note') {
    const w = num(node.data.width, DEFAULT_NOTE_W);
    const h = num(node.data.height, measureText(words, w - 24, 24).height + 24);
    return { x, y, w, h };
  }
  // Older elements of other kinds that carry words but no height: measure the words, so their text is not missed.
  if (words && node.data.height === undefined) {
    const w = num(node.data.width, DEFAULT_TEXT_W);
    return { x, y, w, h: measureText(words, w, num(node.data.fontSize, 24)).height };
  }
  const { w, h } = nodeSize(node);
  return { x, y, w, h };
};

/**
 * Rectangles that are taken on the page. Members of one group (a diagram, a card,
 * a flow) count as one box, so a card's own background does not block its text.
 */
export function occupiedRects(nodes: AgentNode[]): Rect[] {
  const groups = new Map<string, Rect[]>();
  const out: Rect[] = [];
  for (const node of nodes) {
    const rect = nodeRect(node);
    if (!rect) continue;
    const group = typeof node.data.groupId === 'string' ? node.data.groupId : null;
    if (group) {
      const list = groups.get(group) ?? [];
      list.push(rect);
      groups.set(group, list);
    } else {
      out.push(rect);
    }
  }
  for (const list of groups.values()) {
    const box = unionRect(list);
    if (box) out.push(box);
  }
  return out;
}

/**
 * First free footprint for a w x h box on the slide, in reading order.
 * Kept for callers that only need a spot; the executor uses resolvePlacement directly.
 */
export function findFreeFootprint(nodes: AgentNode[], w: number, h: number): Rect {
  return resolvePlacement(occupiedRects(nodes), { w, h }, false) ?? clampRect({ x: SLIDE_MARGIN, y: SLIDE_MARGIN, w, h });
}

const setNodeText = (node: AgentNode, value: string): void => {
  if (node.type === 'note') node.data.content = value;
  else if (node.type === 'shape') node.data.label = value;
  else node.data.text = value;
};

/** Every node that shares a diagram group with the given node (or just itself). */
const groupMembers = (nodes: AgentNode[], node: AgentNode): AgentNode[] => {
  const group = typeof node.data.groupId === 'string' ? node.data.groupId : null;
  if (!group) return [node];
  return nodes.filter((n) => n.data.groupId === group);
};

type Placement = { x?: number; y?: number; region?: RegionName; at?: AtSpec };

/** The text a person reads on an element; used to match a near-miss reference. */
const labelText = (n: AgentNode): string | undefined => {
  const raw = n.data.text ?? n.data.content ?? n.data.label;
  return typeof raw === 'string' ? raw : undefined;
};

export function applyAgentActions(
  input: AgentBoard,
  actions: AgentAction[],
  options: ApplyOptions = {},
): ApplyResult {
  const board = structuredClone(input) as AgentBoard;
  const newId = options.idFactory ?? defaultId;
  const isAr = options.isAr ?? false;
  const skipped: string[] = [];
  const camera: CameraStep[] = [];
  const motions: MotionRequest[] = [];
  let explicitCamera = false;
  let applied = 0;
  let newPages = 0;
  const canvasBuild: BuildStep[] = [];
  let undoRequested = false;
  let lastWritten: Rect | null = null;
  const idsBefore = new Set(board.pages.flatMap((p) => p.nodes.map((n) => n.id)));

  if (board.pages.length === 0) {
    board.pages.push({ id: newId(), name: isAr ? 'الصفحة 1' : 'Page 1', nodes: [], edges: [] });
    board.active = 0;
  }

  // Each page gets its layout template from the cards it holds (chosen from content, not at random). A new page starts at addPage.
  const templateOf = new Map<AgentAction, PageTemplate>();
  let pageGroup: AgentAction[] = [];
  const closePageGroup = (): void => {
    const template = chooseTemplate(pageGroup.flatMap((a) => (a.type === 'card' ? [{ kind: a.kind, items: a.items?.length ?? 0 }] : [])));
    for (const a of pageGroup) templateOf.set(a, template);
    pageGroup = [];
  };
  for (const a of actions) {
    if (a.type === 'addPage') closePageGroup();
    pageGroup.push(a);
  }
  closePageGroup();

  const page = (): AgentPage => board.pages[board.active];
  const findIndex = (id: string): number => {
    const exact = page().nodes.findIndex((n) => n.id === id);
    if (exact >= 0) return exact;
    // Near miss: a normalised id, the element's label, or a close spelling.
    const targets: PlaceTarget[] = page().nodes.map((n) => ({
      id: n.id,
      label: labelText(n),
      rect: nodeRect(n) ?? { x: n.position.x, y: n.position.y, w: 1, h: 1 },
    }));
    const hit = resolveId(id, targets);
    return hit ? page().nodes.findIndex((n) => n.id === hit.id) : -1;
  };

  const startPage = (title?: string): void => {
    const count = board.pages.length + 1;
    board.pages.push({
      id: newId(),
      name: title || (isAr ? `الصفحة ${count}` : `Page ${count}`),
      nodes: [],
      edges: [],
    });
    board.active = board.pages.length - 1;
    newPages += 1;
  };

  const pushNode = (node: AgentNode): AgentNode => {
    page().nodes.push(node);
    return node;
  };

  /**
   * Find the rectangle for a box on the active page. When the page has no room
   * (or is at its element cap) the batch starts the next slide and places it there.
   */
  /** Every block written in this batch, in writing order. The camera follows these when the model gives no camera action. */
  const written: Rect[] = [];
  const remember = (rect: Rect, index: number): { rect: Rect; index: number } => {
    lastWritten = rect;
    written.push(rect);
    return { rect, index };
  };

  /**
   * Find room for a block that can come in several sizes (cards, diagrams). The sizes are
   * tried in order, most comfortable first, on the current slide: the first one that fits
   * wins, so a compact version is used before a new slide is started. Only when no size fits
   * does the batch start the next slide, and then it takes the first size.
   */
  const placeFitting = (sizes: Array<{ w: number; h: number }>, where: Placement): { rect: Rect; index: number } => {
    if (page().nodes.length >= MAX_NODES_PER_PAGE) startPage();
    const occupied = occupiedRects(page().nodes);
    if (where.at) {
      const targets: PlaceTarget[] = page().nodes.flatMap((n) => {
        const r = nodeRect(n);
        return r ? [{ id: n.id, label: labelText(n), rect: r }] : [];
      });
      const hit = resolveAt(where.at, { targets, occupied, size: sizes[0], rtl: isAr });
      if (hit.rect) return remember(hit.rect, 0);
    }
    // A named region is tried at every size before any fallback. Without this, a box wider than its
    // region jumped to the whole slide at its full size (over the neighbours), and the next box then had
    // no room and opened a new slide: the second block was hidden on a page the teacher did not see.
    const named = where.region && where.region !== 'auto' && where.region !== 'full' && where.x === undefined && where.y === undefined
      ? regionRect(where.region, occupied) : null;
    if (named) {
      const inside = (r: Rect): boolean => r.x >= named.x && r.y >= named.y && r.x + r.w <= named.x + named.w && r.y + r.h <= named.y + named.h;
      for (let index = 0; index < sizes.length; index += 1) {
        const rect = resolvePlacement(occupied, { ...sizes[index], region: where.region }, isAr);
        if (rect && inside(rect)) return remember(rect, index);
      }
    }
    for (let index = 0; index < sizes.length; index += 1) {
      const rect = resolvePlacement(occupied, { ...sizes[index], x: where.x, y: where.y, region: where.region }, isAr);
      if (rect) return remember(rect, index);
    }
    // The preferred region is full: try the whole free slide before a new slide starts.
    for (let index = 0; index < sizes.length; index += 1) {
      const rect = resolvePlacement(occupied, { ...sizes[index], x: undefined, y: undefined, region: 'auto' }, isAr);
      if (rect) return remember(rect, index);
    }
    startPage();
    const first = sizes[0];
    const rect = resolvePlacement([], { ...first, x: where.x, y: where.y, region: where.region }, isAr)
      ?? clampRect({ x: SLIDE_MARGIN, y: SLIDE_MARGIN, w: first.w, h: first.h });
    return remember(rect, 0);
  };

  /** Find the rectangle for one box on the active page (a new slide when it does not fit). */
  const placeBox = (w: number, h: number, where: Placement): Rect => placeFitting([{ w, h }], where).rect;

  const extraCtx = (): ExtraContext => ({
    page: page(),
    isAr,
    findIndex,
    rectOf: (node) => nodeRect(node),
    placeBox: (w, h, where) => placeBox(w, h, where),
    newId,
    skip: (reason) => {
      skipped.push(reason);
    },
  });

  const pushArrow = (x1: number, y1: number, x2: number, y2: number, color: string, groupId?: string): void => {
    const node = pushNode({
      id: newId(),
      type: 'arrow',
      position: { x: x1, y: y1 },
      data: { points: [{ x: 0, y: 0 }, { x: x2 - x1, y: y2 - y1 }], color, strokeWidth: 3, type: 'arrow' },
    });
    if (groupId) node.data.groupId = groupId;
  };

  /** Turn a laid-out diagram into board elements that move together. */
  const placeLayout = (layout: DiagramLayout, origin: { x: number; y: number }, kind: string): void => {
    const groupId = newId();
    for (const piece of layout.pieces) {
      if (piece.kind === 'arrow') {
        pushArrow(origin.x + piece.x1, origin.y + piece.y1, origin.x + piece.x2, origin.y + piece.y2, piece.color, groupId);
      } else if (piece.kind === 'shape') {
        const node = pushNode({
          id: newId(),
          type: 'shape',
          position: { x: origin.x + piece.x, y: origin.y + piece.y },
          data: {
            shapeType: DIAGRAM_SHAPE_KIND[piece.shape],
            color: piece.color,
            width: piece.w,
            height: piece.h,
            label: '',
            type: 'shape',
            radius: DIAGRAM_SHAPE_KIND[piece.shape] === 'rectangle' ? 20 : undefined,
            shadow: DIAGRAM_SHAPE_KIND[piece.shape] === 'rectangle',
          },
        });
        node.data.groupId = groupId;
        node.data.diagram = kind;
      } else {
        const text = cleanText(piece.text);
        const node = pushNode({
          id: newId(),
          type: 'text',
          position: { x: origin.x + piece.x, y: origin.y + piece.y },
          data: {
            text,
            color: piece.color,
            fontSize: piece.fontSize,
            // On the phone column a text box never runs past the page's right margin.
            width: isNarrowBoard() ? Math.min(piece.w, slideSize().w - slideMargin() - (origin.x + piece.x)) : piece.w,
            dir: directionOf(text),
            align: alignFor(directionOf(text)),
            type: 'text',
          },
        });
        node.data.groupId = groupId;
        node.data.diagram = kind;
      }
    }
  };

  /** Shared path for every diagram action: fit, lay out, place as one group. */
  const placeDiagram = (
    kind: string,
    request: { x?: number; y?: number; w?: number; h?: number; region?: RegionName },
    layoutFn: (w: number, h: number) => DiagramLayout,
  ): void => {
    const def = DIAGRAM_SIZE[kind] ?? { w: 1000, h: 600 };
    const narrow = isNarrowBoard();
    const page = slideSize();
    const margin = slideMargin();
    // On the narrow page a diagram takes the whole column width; only its height steps down.
    const w = narrow ? page.w - 2 * margin : Math.min(request.w ?? def.w, page.w - 2 * margin);
    const h = Math.min(request.h ?? def.h, page.h - 2 * margin);
    // A diagram that does not fit the free room is scaled down (its layout is redrawn at the smaller size).
    const sizes = DIAGRAM_SCALES.map((s) => ({ w: narrow ? w : Math.round(w * s), h: Math.round(h * s) }));
    const { rect: box } = placeFitting(sizes, request);
    placeLayout(layoutFn(box.w, box.h), { x: box.x, y: box.y }, kind);
  };

  /** Visual teaching element: one SVG picture, shrunk in steps until it fits the free room. */
  const placeVisual = (visual: VisualAction, request: { x?: number; y?: number; w?: number; h?: number; region?: RegionName }): void => {
    const def = preferredSize(visual);
    const narrow = isNarrowBoard();
    const page = slideSize();
    const margin = slideMargin();
    const w = narrow ? page.w - 2 * margin : Math.min(request.w ?? def.w, page.w - 2 * margin);
    const h = Math.min(request.h ?? def.h, page.h - 2 * margin);
    const sizes = DIAGRAM_SCALES.map((s) => ({ w: narrow ? w : Math.round(w * s), h: Math.round(h * s) }));
    // Rich infographics need width more than height: in a named region they keep the full height and take the
    // region's width before a uniform shrink, which made the flashcards' cards too narrow to read.
    const named = request.region && request.region !== 'auto' && request.region !== 'full' && request.region !== 'below';
    if (visual.type === 'infographic' && RICH_INFO_KINDS.includes(visual.kind) && named) {
      const regionW = regionRect(request.region as RegionName).w;
      if (regionW < w) sizes.unshift({ w: regionW, h });
    }
    const { rect: box } = placeFitting(sizes, request);
    const node = pushNode({
      id: newId(),
      type: 'image',
      position: { x: box.x, y: box.y },
      data: { type: 'image', url: renderVisual(visual, box), title: visual.type, width: box.w, height: box.h },
    });
    node.data.groupId = newId();
  };

  /** Hero picture with a rounded frame and caption. If the picture fails, a vector scene is shown instead. */
  const framedImage = (description: string, caption: string | undefined, box: Rect, url: string | null | undefined): void => {
    const parts = renderHeroParts(description, caption, { w: box.w, h: box.h });
    const groupId = newId();
    const backdrop = pushNode({ id: newId(), type: 'image', position: { x: box.x, y: box.y }, data: { type: 'image', url: parts.backdrop, title: caption ?? description, width: box.w, height: box.h } });
    backdrop.data.groupId = groupId;
    if (typeof url === 'string' && url.length > 0) {
      const r = parts.pictureRect;
      const pic = pushNode({ id: newId(), type: 'image', position: { x: box.x + r.x, y: box.y + r.y }, data: { type: 'image', url, title: description, width: r.w, height: r.h } });
      pic.data.groupId = groupId;
      const overlay = pushNode({ id: newId(), type: 'image', position: { x: box.x, y: box.y }, data: { type: 'image', url: parts.overlay, title: '', width: box.w, height: box.h } });
      overlay.data.groupId = groupId;
    } else {
      const fb = pushNode({ id: newId(), type: 'image', position: { x: box.x, y: box.y }, data: { type: 'image', url: parts.fallback, title: description, width: box.w, height: box.h } });
      fb.data.groupId = groupId;
    }
  };


  /** Like placeFitting, but a scene never opens a new slide: null when no size fits the slide it is on. */
  const placeOnPage = (sizes: Array<{ w: number; h: number }>, where: Placement): Rect | null => {
    const occupied = occupiedRects(page().nodes);
    // Sizes that fit the named region go first, so a half-slide scene steps down inside its half
    // instead of taking the full-size spot that would cover the other half.
    const area = regionRect(where.region ?? 'auto', occupied);
    const fits = (s: { w: number; h: number }): boolean => s.w <= area.w && s.h <= area.h;
    const ordered = [...sizes].sort((a, b) => Number(fits(b)) - Number(fits(a)));
    for (const size of ordered) {
      const rect = resolvePlacement(occupied, { ...size, x: where.x, y: where.y, region: where.region }, isAr);
      if (rect) return remember(rect, 0).rect;
    }
    return null;
  };

  /** A scene or drawn figure: a hero box with an optional caption under it, scaled down until it fits the room left on this slide. */
  const placeScene = (request: Placement & { w?: number; h?: number }, caption: string, data: Record<string, unknown>): boolean => {
    const captionH = caption ? 48 : 0;
    // A scene is drawn in its own 800 x 500 units, so its labels scale with the box. Never shrink the box below
    // the full size (labels would fall under 18 px); enlarge it when the request asks for more room instead.
    // On the narrow phone page a scene takes the whole column width, so it stays within a phone screen.
    const narrow = isNarrowBoard();
    const column = slideSize().w - 2 * slideMargin();
    const want = Math.max(request.w ?? SCENE_W, (request.h ?? SCENE_H) * (SCENE_W / SCENE_H));
    const scale = narrow ? column / SCENE_W : Math.max(1, want / SCENE_W);
    const w = Math.round(SCENE_W * scale);
    const h = Math.round(SCENE_H * scale);
    // Two scenes side by side need a 10% step down (labels scale with the box, 0.9 keeps them near 25 units).
    const sizes = [1, 0.9].map((s) => ({ w: Math.round(w * s), h: Math.round(h * s) + captionH }));
    const box = placeOnPage(sizes, request);
    if (!box) return false;
    const id = newId();
    pushNode({
      id,
      type: 'scene',
      position: { x: box.x, y: box.y },
      data: { ...data, type: 'scene', uid: id, caption, width: box.w, height: box.h },
    });
    return true;
  };

  /** Placeholder box with a caption, used when the picture could not be loaded. */
  const imageFallback = (description: string, box: Rect, groupId: string): void => {
    const tile = pushNode({
      id: newId(),
      type: 'shape',
      position: { x: box.x, y: box.y },
      data: { shapeType: 'rectangle', color: '#F1F5F9', width: box.w, height: box.h, label: '', type: 'shape', radius: 24, shadow: true },
    });
    const label = isAr ? `الصورة غير متاحة الآن: ${description}` : `Image unavailable for now: ${description}`;
    const caption = pushNode({
      id: newId(),
      type: 'text',
      position: { x: box.x + 24, y: box.y + box.h / 2 - 24 },
      data: { text: label, color: '#334155', fontSize: 26, width: box.w - 48, align: 'center', dir: directionOf(label), type: 'text' },
    });
    tile.data.groupId = groupId;
    caption.data.groupId = groupId;
  };

  /** Camera target for an element id: the union of its whole group. */
  const frameForId = (id: string): Rect | null => {
    const i = findIndex(id);
    if (i < 0) return null;
    const members = groupMembers(page().nodes, page().nodes[i]);
    return unionRect(members.map((n) => nodeRect(n)).filter((r): r is Rect => r !== null));
  };

  actions.forEach((action, index) => {
    // An invalid range (number line or graph) is rejected outright, so it is not counted as applied.
    // A missing element id is skipped but still counted, as before.
    let noEffect = false;
    switch (action.type) {
      case 'text': {
        const fontSize = action.fontSize ?? 28;
        const text = cleanText(normalizeRichSource(action.text));
        const dir = directionOf(text);
        const h = measureText(text, DEFAULT_TEXT_W, fontSize).height;
        const rect = placeBox(DEFAULT_TEXT_W, h, action);
        pushNode({
          id: action.id ?? newId(),
          type: 'text',
          position: { x: rect.x, y: rect.y },
          data: {
            text,
            color: action.color ?? '#1f2937',
            fontSize,
            fontFamily: action.fontFamily ?? defaultBoardFont('body', text),
            width: DEFAULT_TEXT_W,
            dir,
            format: resolveFormat(text, action.format),
            align: alignFor(dir),
            type: 'text',
          },
        });
        break;
      }
      case 'note': {
        const w = action.w ?? DEFAULT_NOTE_W;
        const text = cleanText(normalizeRichSource(action.text));
        const h = measureText(text, w - 24, 24).height + 24;
        const rect = placeBox(w, h, action);
        pushNode({
          id: action.id ?? newId(),
          type: 'note',
          position: { x: rect.x, y: rect.y },
          data: {
            content: text,
            color: action.color ?? '#fef08a',
            fontFamily: action.fontFamily ?? defaultBoardFont('note', text),
            width: w,
            dir: directionOf(text),
            format: resolveFormat(text, action.format),
            type: 'note',
          },
        });
        break;
      }
      case 'shape': {
        const rect = placeBox(action.w, action.h, action);
        const groupId = newId();
        const shape = pushNode({
          id: action.id ?? newId(),
          type: 'shape',
          position: { x: rect.x, y: rect.y },
          data: {
            shapeType: SHAPE_KIND[action.shape],
            color: action.color ?? '#0F766E',
            width: action.w,
            height: action.h,
            label: action.label ? cleanText(action.label) : '',
            type: 'shape',
          },
        });
        shape.data.groupId = groupId;
        if (action.label) {
          const label = cleanText(action.label);
          const labelNode = pushNode({
            id: newId(),
            type: 'text',
            position: { x: rect.x + 12, y: rect.y + action.h / 2 - SHAPE_LABEL_SIZE },
            data: { text: label, color: '#ffffff', fontSize: SHAPE_LABEL_SIZE, width: action.w - 24, dir: directionOf(label), align: 'center', type: 'text' },
          });
          labelNode.data.groupId = groupId;
        }
        break;
      }
      case 'arrow': {
        pushArrow(action.x1, action.y1, action.x2, action.y2, action.color ?? '#334155');
        remember(clampRect({
          x: Math.min(action.x1, action.x2),
          y: Math.min(action.y1, action.y2),
          w: Math.max(1, Math.abs(action.x2 - action.x1)),
          h: Math.max(1, Math.abs(action.y2 - action.y1)),
        }), 0);
        break;
      }
      case 'card': {
        const widths = action.w ? [action.w] : cardWidthOptions(action.kind);
        const options = widths.map((width) => layoutCard({
          kind: action.kind,
          title: action.title ? cleanText(action.title) : undefined,
          body: action.body ? cleanText(action.body) : undefined,
          items: (action.items ?? []).map((item) => cleanText(item)),
          accent: action.accent,
        }, isAr, width));
        // Measured heights: the first (widest) width that fits the free room wins, else a compact one.
        const template = templateOf.get(action) ?? 'stacked';
        const { rect, index: pick } = placeFitting(options.map((o) => ({ w: o.w, h: o.h })), { ...action, region: action.region ?? regionForCard(template, action.kind) });
        const layout = options[pick];
        const groupId = newId();
        layout.pieces.forEach((piece: CardPiece, i: number) => {
          const common = { x: rect.x + piece.x, y: rect.y + piece.y };
          const node = piece.kind === 'rect'
            ? pushNode({
              id: i === 0 && action.id ? action.id : newId(),
              type: 'shape',
              position: common,
              data: { shapeType: 'rectangle', color: piece.color, width: piece.w, height: piece.h, label: '', type: 'shape', radius: piece.radius, shadow: piece.shadow },
            })
            : piece.kind === 'icon'
              ? pushNode({
                id: newId(),
                type: 'image',
                position: common,
                data: { type: 'image', url: iconDataUrl(piece.icon, piece.color), title: piece.icon, width: piece.w, height: piece.h, bare: true },
              })
              : pushNode({
              id: newId(),
              type: 'text',
              position: common,
              data: {
                text: piece.text,
                color: piece.color,
                fontSize: piece.fontSize,
                width: piece.w,
                bold: piece.bold,
                dir: piece.dir,
                format: resolveFormat(piece.text, action.format),
                align: piece.align,
                type: 'text',
              },
            });
          node.data.groupId = groupId;
          node.data.card = action.kind;
        });
        break;
      }
      case 'flow': {
        const count = action.nodes.length;
        const horizontal = action.direction === 'row';
        const boxW = horizontal ? count * FLOW_BOX_W + (count - 1) * FLOW_GAP : FLOW_BOX_W;
        const boxH = horizontal ? FLOW_BOX_H : count * FLOW_BOX_H + (count - 1) * FLOW_GAP;
        const origin = placeBox(boxW, boxH, action);
        const groupId = newId();
        const boxes = new Map<string, { x: number; y: number; w: number; h: number; id: string }>();
        action.nodes.forEach((item, i) => {
          const x = horizontal ? origin.x + i * (FLOW_BOX_W + FLOW_GAP) : origin.x;
          const y = horizontal ? origin.y : origin.y + i * (FLOW_BOX_H + FLOW_GAP);
          const realId = newId();
          const label = cleanText(item.label);
          boxes.set(item.id, { x, y, w: FLOW_BOX_W, h: FLOW_BOX_H, id: realId });
          const node = pushNode({
            id: realId,
            type: 'note',
            position: { x, y },
            data: {
              content: label,
              color: '#e0f2f1',
              width: FLOW_BOX_W,
              dir: directionOf(label),
              type: 'note',
            },
          });
          node.data.groupId = groupId;
        });
        for (const link of action.edges) {
          const from = boxes.get(link.from);
          const to = boxes.get(link.to);
          if (!from || !to) {
            skipped.push(`flow:${link.from}->${link.to}`);
            continue;
          }
          if (horizontal) {
            pushArrow(from.x + from.w, from.y + from.h / 2, to.x, to.y + to.h / 2, '#334155', groupId);
          } else {
            pushArrow(from.x + from.w / 2, from.y + from.h, to.x + to.w / 2, to.y, '#334155', groupId);
          }
        }
        break;
      }
      case 'update': {
        const i = findIndex(action.id);
        if (i < 0) {
          skipped.push(action.id);
          break;
        }
        const node = page().nodes[i];
        if (action.text !== undefined) {
          const text = cleanText(normalizeRichSource(action.text));
          setNodeText(node, text);
          node.data.dir = directionOf(text);
          node.data.format = resolveFormat(text, action.format);
          if (node.type === 'text') node.data.align = alignFor(directionOf(text));
        }
        if (action.color !== undefined) node.data.color = action.color;
        if (action.x !== undefined) node.position = { ...node.position, x: action.x };
        if (action.y !== undefined) node.position = { ...node.position, y: action.y };
        break;
      }
      case 'move': {
        const i = findIndex(action.id);
        if (i < 0) {
          skipped.push(action.id);
          break;
        }
        // A diagram, card or image group moves as one piece.
        for (const node of groupMembers(page().nodes, page().nodes[i])) {
          node.position = { x: node.position.x + action.dx, y: node.position.y + action.dy };
        }
        break;
      }
      case 'delete': {
        const i = findIndex(action.id);
        if (i < 0) {
          skipped.push(action.id);
          break;
        }
        const doomed = new Set(groupMembers(page().nodes, page().nodes[i]).map((n) => n.id));
        page().nodes = page().nodes.filter((n) => !doomed.has(n.id));
        page().edges = page().edges.filter((e) => !doomed.has(e.source) && !doomed.has(e.target));
        break;
      }
      case 'arrange': {
        const found: AgentNode[] = [];
        for (const id of action.ids) {
          const i = findIndex(id);
          if (i < 0) skipped.push(id);
          else found.push(page().nodes[i]);
        }
        if (found.length < 2) break;
        found.sort((a, b) => (action.direction === 'row'
          ? a.position.x - b.position.x || a.position.y - b.position.y
          : a.position.y - b.position.y || a.position.x - b.position.x));
        const startX = action.x ?? Math.min(...found.map((n) => n.position.x));
        const startY = action.y ?? Math.min(...found.map((n) => n.position.y));
        let cursor = action.direction === 'row' ? startX : startY;
        for (const node of found) {
          const { w, h } = nodeSize(node);
          node.position = action.direction === 'row'
            ? { x: cursor, y: startY }
            : { x: startX, y: cursor };
          cursor += (action.direction === 'row' ? w : h) + action.gap;
        }
        break;
      }
      case 'align': {
        const found: AgentNode[] = [];
        for (const id of action.ids) {
          const i = findIndex(id);
          if (i < 0) skipped.push(id);
          else found.push(page().nodes[i]);
        }
        if (found.length < 2) break;
        const rects = found.map((n) => ({ node: n, ...(nodeRect(n) ?? nodeSize(n) as Rect) }));
        const minX = Math.min(...rects.map((r) => r.x));
        const maxX = Math.max(...rects.map((r) => r.x + r.w));
        const minY = Math.min(...rects.map((r) => r.y));
        const maxY = Math.max(...rects.map((r) => r.y + r.h));
        for (const r of rects) {
          const n = r.node;
          if (action.axis === 'left') n.position = { ...n.position, x: minX };
          else if (action.axis === 'right') n.position = { ...n.position, x: maxX - r.w };
          else if (action.axis === 'center') n.position = { ...n.position, x: (minX + maxX) / 2 - r.w / 2 };
          else if (action.axis === 'top') n.position = { ...n.position, y: minY };
          else if (action.axis === 'bottom') n.position = { ...n.position, y: maxY - r.h };
          else n.position = { ...n.position, y: (minY + maxY) / 2 - r.h / 2 };
        }
        break;
      }
      case 'addPage': {
        const empty = board.pages.length === 1 && page().nodes.length === 0 && page().edges.length === 0;
        // The untouched first slide becomes the new page instead of leaving an empty slide behind.
        if (empty) {
          if (action.title) page().name = action.title;
        } else {
          startPage(action.title);
        }
        break;
      }
      case 'mindMap': {
        placeDiagram('mindMap', action, (w, h) => layoutMindMap(action, w, h, isAr, isNarrowBoard()));
        break;
      }
      case 'process': {
        placeDiagram('process', action, (w, h) => layoutProcess(action.steps, w, h, isAr));
        break;
      }
      case 'timeline': {
        placeDiagram('timeline', action, (w, h) => layoutTimeline(action.events, w, h, isAr));
        break;
      }
      case 'comparison': {
        placeDiagram('comparison', action, (w, h) => layoutComparison(action.headers, action.rows, w, h, isAr));
        break;
      }
      case 'numberLine': {
        if (action.max <= action.min || (action.max - action.min) / action.step > MAX_NUMBER_LINE_TICKS) {
          skipped.push('numberLine:range'); noEffect = true;
          break;
        }
        placeDiagram('numberLine', action, (w, h) => layoutNumberLine(action.min, action.max, action.step, w, h));
        break;
      }
      case 'graph': {
        if (action.xRange[1] <= action.xRange[0] || action.yRange[1] <= action.yRange[0]) {
          skipped.push('graph:range'); noEffect = true;
          break;
        }
        const graph = {
          ...action,
          xRange: [action.xRange[0], action.xRange[1]] as [number, number],
          yRange: [action.yRange[0], action.yRange[1]] as [number, number],
        };
        placeDiagram('graph', action, (w, h) => layoutGraph(graph, w, h));
        break;
      }
      case 'venn': {
        placeDiagram('venn', action, (w, h) => layoutVenn(action.first, action.second, action.both, w, h, isAr));
        break;
      }
      case 'cycle': {
        placeDiagram('cycle', action, (w, h) => layoutCycle(action.steps, w, h));
        break;
      }
      case 'image': {
        const box = placeBox(action.w ?? 480, action.h ?? 320, action);
        const url = options.images?.[index];
        const groupId = newId();
        if (action.caption || action.frame) {
          framedImage(action.description, action.caption, box, url);
        } else if (typeof url === 'string' && url.length > 0) {
          const node = pushNode({
            id: newId(),
            type: 'image',
            position: { x: box.x, y: box.y },
            data: { type: 'image', url, title: action.description, width: box.w, height: box.h },
          });
          node.data.groupId = groupId;
        } else {
          imageFallback(action.description, box, groupId);
        }
        break;
      }
      case 'formula':
      case 'solve':
      case 'plot':
      case 'chart':
      case 'fraction':
      case 'geometry':
      case 'infographic':
      case 'quiz': {
        const visual: VisualAction = action.type === 'quiz'
          ? { type: 'quiz', question: action.question, choices: action.choices, answer: quizAnswerIndex(action.answer, action.choices) }
          : ((action.type === 'solve' ? { ...action, notes: action.notes ?? [] } : action) as VisualAction);
        placeVisual(visual, action);
        break;
      }
      case 'scene': {
        const parsed = parseSceneParams(action.scene, { lang: isAr ? 'ar' : 'en', ...(action.params ?? {}) });
        if (!parsed.ok) {
          skipped.push(action.scene);
          noEffect = true;
          break;
        }
        if (!placeScene(action, action.caption ?? '', { sceneId: action.scene, params: parsed.params })) {
          skipped.push(action.scene);
          noEffect = true;
        }
        break;
      }
      case 'svg': {
        const clean = sanitizeSvg(action.svg, newId(), action.preset ?? 'none');
        if (!clean.ok) {
          skipped.push('svg');
          noEffect = true;
          break;
        }
        if (!placeScene(action, action.caption ?? '', { svg: clean.markup })) {
          skipped.push('svg');
          noEffect = true;
        }
        break;
      }
      case 'simulation': {
        const prepared = prepareSim(action.sim, action.params ?? {});
        if (!prepared) {
          skipped.push(action.sim);
          break;
        }
        const meta = getMeta(prepared.id);
        const box = placeBox(action.w ?? 560, action.h ?? 420, action);
        pushNode({
          id: newId(),
          type: 'simulation',
          position: { x: box.x, y: box.y },
          data: {
            type: 'simulation',
            simId: prepared.id,
            simParams: prepared.params,
            simAutoplay: action.autoplay ?? false,
            simIsAr: isAr,
            title: meta ? (isAr ? meta.title.ar : meta.title.en) : prepared.id,
            width: box.w,
            height: box.h,
          },
        });
        break;
      }
      case 'motion': {
        motions.push({
          target: action.target,
          targets: action.targets,
          region: action.region,
          preset: action.preset,
          text: action.text,
          value: action.value,
          duration: action.duration,
          delay: action.delay,
          stagger: action.stagger,
          sequence: action.sequence,
        });
        noEffect = true;
        break;
      }
      case 'model3d': {
        if (action.library !== undefined) {
          // A ready-made library model. The board node loads its turntable atlas (library/atlas.ts) with the edits.
          const lib = parseLibraryPlacement({ library: action.library, x: action.x, y: action.y, w: action.w ?? 360, h: action.h ?? 300, title: action.title, edits: action.edits });
          if (lib.ok === false) throw new Error(lib.error);
          const libBox = placeBox(lib.value.w, lib.value.h, action);
          const libGroup = newId();
          const libNode = pushNode({
            id: newId(),
            type: 'model3d',
            position: { x: libBox.x, y: libBox.y },
            data: {
              type: 'model3d',
              width: libBox.w,
              height: libBox.h,
              title: lib.value.model.name.ar,
              modelId: `lib:${lib.value.library}`,
              libraryEdits: lib.value.edits,
              modelLabels: false,
            },
          });
          libNode.data.groupId = libGroup;
          break;
        }
        // Custom primitives are checked by the model3d validator; drawing custom shapes is not wired yet, so the model comes from the id or the description.
        // A designed model (model.* tools) is checked again here and registered under its own id.
        const designed = action.design !== undefined ? validateDesign(action.design) : null;
        const def = designed?.ok ? registerDesign(designed.design) : resolveModel(action.model, action.description ?? action.model);
        const box = placeBox(action.w ?? 560, action.h ?? 420, action);
        const groupId = newId();
        if (!def) {
          imageFallback(action.description ?? action.model ?? (isAr ? 'رسم توضيحي' : 'Illustration'), box, groupId);
          break;
        }
        const node = pushNode({
          id: newId(),
          type: 'model3d',
          position: { x: box.x, y: box.y },
          data: {
            type: 'model3d',
            width: box.w,
            height: box.h,
            title: def.ar,
            modelId: def.id,
            modelClip: action.animation,
            modelLabels: action.labels ?? true,
            modelHighlight: action.highlight,
          },
        });
        node.data.groupId = groupId;
        break;
      }
      case 'r3dfr': {
        // The 3D look is an overlay node on top of the target; the target element is left as it was (undo removes the overlay).
        const source = page().nodes.find((n) => n.id === action.target);
        if (!source) {
          skipped.push(action.target);
          break;
        }
        const data = source.data as Record<string, unknown>;
        const width = typeof data.width === 'number' ? data.width : 280;
        const height = typeof data.height === 'number' ? data.height : 200;
        const spec = specForElement({
          type: typeof data.type === 'string' ? data.type : undefined,
          width,
          height,
          points: data.points,
          circle: data.shapeType === 'circle' || data.shapeType === 'ellipse',
          color: data.color,
          material: action.material,
          depth: action.depth,
        });
        pushNode({
          id: newId(),
          type: 'r3dfr',
          position: { x: source.position.x, y: source.position.y },
          data: {
            type: 'r3dfr',
            width,
            height,
            title: typeof data.title === 'string' ? data.title : undefined,
            sourceId: source.id,
            r3dfr: { ...spec, spin: normaliseSpin(action.spin) },
          },
        });
        break;
      }
      case 'camera.focus': {
        explicitCamera = true;
        if (action.id) {
          const rect = frameForId(action.id);
          if (rect) camera.push({ kind: 'frame', rect, maxZoom: FOLLOW_MAX_ZOOM });
          else {
            // The id is not on the board (the model made it up or it was never written): frame the last thing written instead.
            skipped.push(action.id);
            if (lastWritten) camera.push({ kind: 'frame', rect: lastWritten, maxZoom: FOLLOW_MAX_ZOOM });
          }
        } else if (action.region) {
          camera.push({ kind: 'frame', rect: regionRect(action.region, occupiedRects(page().nodes)), maxZoom: FOLLOW_MAX_ZOOM });
        } else if (lastWritten) {
          camera.push({ kind: 'frame', rect: lastWritten, maxZoom: FOLLOW_MAX_ZOOM });
        }
        noEffect = true;
        break;
      }
      case 'canvas': {
        const r = applyCanvasAction(board, action, {
          isAr,
          idFactory: newId,
          occupiedRects,
          maxNodes: MAX_NODES_PER_PAGE,
        });
        if (!r.placed) {
          skipped.push('canvas: no room on the slide');
          noEffect = true;
          break;
        }
        newPages += r.newPages;
        canvasBuild.push(...r.build);
        if (r.rect) {
          written.push(r.rect);
          lastWritten = r.rect;
        }
        break;
      }
      case 'camera.zoom': {
        explicitCamera = true;
        camera.push({ kind: 'zoom', zoom: action.zoom });
        noEffect = true;
        break;
      }
      case 'camera.pan': {
        explicitCamera = true;
        camera.push({ kind: 'pan', dx: action.dx, dy: action.dy });
        noEffect = true;
        break;
      }
      case 'camera.fit': {
        explicitCamera = true;
        const rect = action.region ? regionRect(action.region, occupiedRects(page().nodes)) : currentSlideFrame();
        camera.push({ kind: 'frame', rect });
        noEffect = true;
        break;
      }
      case 'undoLast': {
        undoRequested = true;
        noEffect = true;
        break;
      }
      case 'resize':
      case 'restyle':
      case 'replaceText':
      case 'duplicate':
      case 'swap':
      case 'group':
      case 'layer':
      case 'annotate':
      case 'clearRegion': {
        // A skipped extra action is not counted as applied; its reason is kept in skipped.
        noEffect = !applyExtraAction(action as unknown as ExtraAction, extraCtx());
        break;
      }
    }
    if (!noEffect) applied += 1;
  });

  // On a phone the page is one column: the blocks this batch wrote are fitted into it, and the camera follows their fitted places.
  if (isNarrowBoard()) {
    const fresh = new Set(board.pages.flatMap((p) => p.nodes).filter((n) => !idsBefore.has(n.id)));
    for (const p of board.pages) fitNodesToColumn(p.nodes, (n) => nodeRect(n), fresh);
    const fitted = [...fresh].map((n) => nodeRect(n)).filter((r): r is Rect => r !== null);
    if (fitted.length > 0) written.splice(0, written.length, ...fitted);
  }

  // Without an explicit camera action the view visits each block written in this batch, in order
  // (the most recent few, so a long batch does not make a long tour). Each visit is one animated step.
  // The tour ends on the whole of what was written, so the member sees the complete page, not only its last block.
  const visits: CameraStep[] = written.slice(-MAX_FOLLOW_STEPS).map((rect) => ({ kind: 'frame' as const, rect, maxZoom: FOLLOW_MAX_ZOOM }));
  if (written.length > 1) {
    const x0 = Math.min(...written.map((r) => r.x));
    const y0 = Math.min(...written.map((r) => r.y));
    const x1 = Math.max(...written.map((r) => r.x + r.w));
    const y1 = Math.max(...written.map((r) => r.y + r.h));
    visits.push({ kind: 'frame', rect: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, maxZoom: FOLLOW_MAX_ZOOM });
  }
  const followCamera: CameraStep[] = explicitCamera ? [] : visits;
  return {
    board,
    applied,
    skipped,
    camera: explicitCamera ? camera : followCamera,
    motions,
    lastWritten,
    newPages,
    build: canvasBuild,
    undoRequested,
  };
}

/** Language used for a lesson card label, exported for the lesson flow. */
export const lessonTextDir = (value: string, isAr: boolean): 'rtl' | 'ltr' => lessonDir(value, isAr);

export { SLIDE_H, SLIDE_W, SLIDE_MARGIN };
