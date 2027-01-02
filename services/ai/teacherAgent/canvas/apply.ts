/**
 * Applies one canvas action to a board page batch. It works on the board copy the executor
 * already made, so the whole batch still lands (or not) as one undo step.
 *
 * Placement: the layout is fitted to the slide, then the first free spot on the active page
 * is used (same rule as every other element). When nothing fits, a new slide starts.
 * Notes that cannot fit a frame are folded into a "+N" note and reported as truncated.
 */
import type { AgentBoard, AgentEdge, AgentNode, AgentPage } from '../executor';
import { resolvePlacement, slideMargin, slideSize, type Rect } from '../layout';
import { textDir } from '../rtl';
import { attachEdge, spanRect, anchorPoint } from './connectors';
import { fitLayout, type LNode, type Layout } from './layouts';
import { normalizeCanvasAction } from './schema';
import type { BuildStep } from './types';

/** Node types the board renders for canvas objects. Registered in components/Board.tsx. */
export const CANVAS_NODE_TYPES = {
  frame: 'canvasFrame',
  sticky: 'canvasSticky',
  pill: 'canvasPill',
  heading: 'canvasHeading',
  divider: 'canvasDivider',
  tag: 'canvasTag',
} as const;

export const CANVAS_NODE_TYPE_SET: ReadonlySet<string> = new Set<string>(Object.values(CANVAS_NODE_TYPES));

export interface CanvasApplyOptions {
  isAr: boolean;
  idFactory: () => string;
  /** Rectangles already taken on a page. The executor passes its own occupancy helper. */
  occupiedRects: (nodes: AgentNode[]) => Rect[];
  /** Node cap per page. A layout that would exceed it starts a new slide. */
  maxNodes: number;
}

export interface CanvasApplyResult {
  placed: boolean;
  rect: Rect | null;
  /** New slides this action started (0 or 1). */
  newPages: number;
  /** Ordered build steps for the choreography hook. */
  build: BuildStep[];
  /** Notes dropped so the layout could fit. */
  dropped: number;
  /** Notes folded into a "+N" note inside a frame. */
  truncated: number;
}

const boxFor = (): { w: number; h: number } => {
  const page = slideSize();
  const margin = slideMargin();
  return { w: page.w - 2 * margin, h: page.h - 2 * margin };
};
/** Shrinking steps tried on the current slide. A smaller layout must not drop anything. */
const SHRINK = [1, 0.9, 0.8, 0.7];
const BUILD_KIND: Record<LNode['kind'], BuildStep['kind']> = {
  frame: 'frame', sticky: 'sticky', pill: 'pill', heading: 'heading', divider: 'divider', tag: 'tag',
};

const EMPTY: CanvasApplyResult = { placed: false, rect: null, newPages: 0, build: [], dropped: 0, truncated: 0 };

interface Fit {
  layout: Layout;
  rect: Rect;
  dropped: number;
}

/** Tries the layout on a page. `allowDrop` lets a smaller version of the layout be used. */
function fitOnPage(
  page: AgentPage,
  spec: NonNullable<ReturnType<typeof normalizeCanvasAction>>,
  opts: CanvasApplyOptions,
  allowDrop: boolean,
): Fit | null {
  const occupied = opts.occupiedRects(page.nodes);
  const rtl = opts.isAr;
  const rootLabel = rtl ? 'الفكرة الرئيسية' : 'Main idea';
  const steps = allowDrop ? [1] : SHRINK;
  for (const s of steps) {
    const box = { w: Math.floor(boxFor().w * s), h: Math.floor(boxFor().h * s) };
    const { layout, dropped } = fitLayout(spec, box, { rtl, rootLabel });
    if (layout.nodes.length === 0) return null;
    if (!allowDrop && dropped > 0) continue;
    if (page.nodes.length + layout.nodes.length > opts.maxNodes) return null;
    const rect = resolvePlacement(occupied, { w: layout.w, h: layout.h, region: 'auto' }, rtl);
    if (rect) return { layout, rect, dropped };
  }
  return null;
}

export function applyCanvasAction(board: AgentBoard, raw: unknown, opts: CanvasApplyOptions): CanvasApplyResult {
  const spec = normalizeCanvasAction(raw);
  if (!spec) return EMPTY;

  let newPages = 0;
  let fit: Fit | null = null;
  const active = board.pages[board.active];
  if (active) {
    fit = fitOnPage(active, spec, opts, active.nodes.length === 0);
  }
  if (!fit) {
    // The current slide is full (or cannot hold it whole): start the next slide.
    const n = board.pages.length + 1;
    const page: AgentPage = {
      id: opts.idFactory(),
      name: opts.isAr ? `الصفحة ${n}` : `Page ${n}`,
      nodes: [],
      edges: [],
    };
    board.pages.push(page);
    board.active = board.pages.length - 1;
    newPages = 1;
    fit = fitOnPage(page, spec, opts, true);
  }
  if (!fit) return EMPTY;

  const page = board.pages[board.active];
  const { layout, rect: box, dropped } = fit;
  const group = opts.idFactory();
  const byKey = new Map(layout.nodes.map((n) => [n.key, n]));
  const idOf = new Map(layout.nodes.map((n) => [n.key, opts.idFactory()]));
  // Frames first, so a child node always follows its parent in the list.
  const sorted = [...layout.nodes].sort((a, b) => Number(b.kind === 'frame') - Number(a.kind === 'frame'));
  const build: BuildStep[] = [];
  let order = 0;
  const absolute = (n: LNode): Rect => ({ x: box.x + n.x, y: box.y + n.y, w: n.w, h: n.h });

  for (const n of sorted) {
    const parent = n.parent ? byKey.get(n.parent) : undefined;
    const type = CANVAS_NODE_TYPES[n.kind];
    const abs = absolute(n);
    const node: AgentNode = {
      id: idOf.get(n.key) as string,
      type,
      position: parent ? { x: n.x - parent.x, y: n.y - parent.y } : { x: abs.x, y: abs.y },
      ...(parent ? { parentNode: idOf.get(parent.key) } : {}),
      data: {
        type,
        kind: n.kind,
        level: n.level,
        text: n.text,
        color: n.color,
        width: n.w,
        height: n.h,
        fontSize: n.fontSize,
        dir: textDir(n.text),
        isAr: opts.isAr,
        ...(n.source ? { source: n.source } : {}),
        ...(parent ? {} : { groupId: group }),
      },
    };
    page.nodes.push(node);
    build.push({ id: node.id, kind: BUILD_KIND[n.kind], rect: abs, color: n.color, durationMs: n.kind === 'frame' ? 520 : 260, order: order++ });
  }

  for (const e of layout.edges) {
    const a = byKey.get(e.from);
    const b = byKey.get(e.to);
    if (!a || !b) continue;
    const from = absolute(a);
    const to = absolute(b);
    const att = attachEdge(from, to);
    const arrow = e.route === 'orth' || Boolean(e.label);
    const edge: AgentEdge = {
      id: opts.idFactory(),
      source: idOf.get(e.from) as string,
      target: idOf.get(e.to) as string,
      sourceHandle: att.sourceHandle,
      targetHandle: att.targetHandle,
      type: e.route === 'orth' ? 'smoothstep' : 'default',
      ...(e.label ? { label: e.label } : {}),
      style: { stroke: e.color, strokeWidth: 3 },
      ...(arrow ? { markerEnd: { type: 'arrowclosed', color: e.color } } : {}),
      data: { color: e.color, ...(e.label ? { label: e.label } : {}) },
    };
    page.edges.push(edge);
    build.push({
      id: edge.id,
      kind: 'connector',
      rect: spanRect(anchorPoint(from, att.sourceSide), anchorPoint(to, att.targetSide)),
      color: e.color,
      durationMs: 200,
      order: order++,
    });
  }

  return { placed: true, rect: box, newPages, build, dropped, truncated: layout.truncated };
}
