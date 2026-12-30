import type { AgentAction } from './schema';
import {
  BOARD_H,
  BOARD_MARGIN,
  BOARD_W,
  estimateTextHeight,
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

/**
 * Pure board executor for the AI Teacher. It works on a deep copy of the board,
 * so a batch either applies completely (the caller then commits it in one state
 * update, which is one undo step) or throws and leaves the real board untouched.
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
}

export const MAX_NODES_PER_PAGE = 400;
const DEFAULT_NOTE_W = 260;
const DEFAULT_TEXT_W = 420;
const FLOW_BOX_W = 240;
const FLOW_BOX_H = 110;
const FLOW_GAP = 90;
const MAX_NUMBER_LINE_TICKS = 40;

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

export const textDir = (value: string): 'rtl' | 'ltr' => (/[؀-ۿ]/.test(value) ? 'rtl' : 'ltr');

const defaultId = (): string => `ag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const nodeSize = (node: AgentNode): { w: number; h: number } => {
  const w = typeof node.data.width === 'number' ? node.data.width : node.type === 'text' ? DEFAULT_TEXT_W : 240;
  const h = typeof node.data.height === 'number' ? node.data.height : node.type === 'text' ? 60 : 120;
  return { w, h };
};

/** Rectangle a node occupies on the board, used only for free-space search. */
const occupiedRect = (node: AgentNode): { x: number; y: number; w: number; h: number } => {
  if (node.type === 'arrow') {
    const points = Array.isArray(node.data.points) ? (node.data.points as Array<{ x: number; y: number }>) : [];
    const last = points[points.length - 1] ?? { x: 0, y: 0 };
    return {
      x: node.position.x + Math.min(0, last.x),
      y: node.position.y + Math.min(0, last.y),
      w: Math.abs(last.x),
      h: Math.abs(last.y),
    };
  }
  const { w, h } = nodeSize(node);
  if (node.type === 'text' && typeof node.data.text === 'string') {
    const fontSize = typeof node.data.fontSize === 'number' ? node.data.fontSize : 28;
    return { x: node.position.x, y: node.position.y, w, h: estimateTextHeight(node.data.text, w, fontSize) };
  }
  return { x: node.position.x, y: node.position.y, w, h };
};

const overlapArea = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): number => {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ox > 0 && oy > 0 ? ox * oy : 0;
};

/**
 * Find a place for a w x h footprint inside the board that overlaps the fewest
 * existing elements. Tries full size first, then smaller, and prefers the
 * centre on ties. Smaller sizes are used only when full size cannot fit cleanly.
 */
export function findFreeFootprint(
  nodes: AgentNode[],
  w: number,
  h: number,
): { x: number; y: number; w: number; h: number } {
  const occupied = nodes.map(occupiedRect);
  const centreX = (BOARD_W - w) / 2;
  const centreY = (BOARD_H - h) / 2;
  let best: { x: number; y: number; w: number; h: number; cost: number; distance: number } | null = null;
  for (const scale of [1, 0.85, 0.7]) {
    const sw = Math.round(w * scale);
    const sh = Math.round(h * scale);
    const maxX = BOARD_W - BOARD_MARGIN - sw;
    const maxY = BOARD_H - BOARD_MARGIN - sh;
    for (let y = BOARD_MARGIN; y <= maxY; y += 40) {
      for (let x = BOARD_MARGIN; x <= maxX; x += 40) {
        const rect = { x, y, w: sw, h: sh };
        const cost = occupied.reduce((sum, r) => sum + overlapArea(rect, r), 0);
        const distance = Math.abs(x - centreX) + Math.abs(y - centreY);
        if (!best || cost < best.cost || (cost === best.cost && distance < best.distance)) {
          best = { ...rect, cost, distance };
        }
      }
    }
    // Full size is preferred; a smaller size is only used when it fits with no overlap.
    if (best && best.cost === 0) break;
  }
  if (!best) {
    return { x: BOARD_MARGIN, y: BOARD_MARGIN, w: Math.min(w, BOARD_W - 2 * BOARD_MARGIN), h: Math.min(h, BOARD_H - 2 * BOARD_MARGIN) };
  }
  return { x: best.x, y: best.y, w: best.w, h: best.h };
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

export function applyAgentActions(
  input: AgentBoard,
  actions: AgentAction[],
  options: ApplyOptions = {},
): ApplyResult {
  const board = structuredClone(input) as AgentBoard;
  const newId = options.idFactory ?? defaultId;
  const isAr = options.isAr ?? false;
  const skipped: string[] = [];
  let applied = 0;

  if (board.pages.length === 0) {
    board.pages.push({ id: newId(), name: isAr ? 'الصفحة 1' : 'Page 1', nodes: [], edges: [] });
    board.active = 0;
  }

  const page = (): AgentPage => board.pages[board.active];

  const findIndex = (id: string): number => page().nodes.findIndex((n) => n.id === id);

  const defaultSlot = (): { x: number; y: number } => {
    const n = page().nodes.length;
    return { x: 160 + (n % 4) * 340, y: 140 + Math.floor(n / 4) * 170 };
  };

  const pushNode = (node: AgentNode): AgentNode => {
    if (page().nodes.length >= MAX_NODES_PER_PAGE) throw new Error('page_full');
    page().nodes.push(node);
    return node;
  };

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
          },
        });
        node.data.groupId = groupId;
        node.data.diagram = kind;
      } else {
        const node = pushNode({
          id: newId(),
          type: 'text',
          position: { x: origin.x + piece.x, y: origin.y + piece.y },
          data: {
            text: piece.text,
            color: piece.color,
            fontSize: piece.fontSize,
            width: piece.w,
            dir: textDir(piece.text),
            type: 'text',
          },
        });
        node.data.groupId = groupId;
        node.data.diagram = kind;
      }
    }
  };

  const footprintFor = (
    kind: string,
    request: { x?: number; y?: number; w?: number; h?: number },
  ): { x: number; y: number; w: number; h: number } => {
    const def = DIAGRAM_SIZE[kind] ?? { w: 1000, h: 600 };
    const w = Math.min(request.w ?? def.w, BOARD_W - 2 * BOARD_MARGIN);
    const h = Math.min(request.h ?? def.h, BOARD_H - 2 * BOARD_MARGIN);
    if (request.x !== undefined && request.y !== undefined) {
      const x = Math.min(Math.max(request.x, BOARD_MARGIN), BOARD_W - BOARD_MARGIN - w);
      const y = Math.min(Math.max(request.y, BOARD_MARGIN), BOARD_H - BOARD_MARGIN - h);
      return { x, y, w, h };
    }
    return findFreeFootprint(page().nodes, w, h);
  };

  /** Shared path for every diagram action: fit, lay out, place as one group. */
  const placeDiagram = (
    kind: string,
    request: { x?: number; y?: number; w?: number; h?: number },
    layoutFn: (w: number, h: number) => DiagramLayout,
  ): void => {
    const box = footprintFor(kind, request);
    placeLayout(layoutFn(box.w, box.h), { x: box.x, y: box.y }, kind);
  };

  /** Placeholder box with a caption, used when the picture could not be loaded. */
  const imageFallback = (description: string, x: number, y: number, w: number, h: number, groupId: string): void => {
    const box = pushNode({
      id: newId(),
      type: 'shape',
      position: { x, y },
      data: { shapeType: 'rectangle', color: '#e2e8f0', width: w, height: h, label: '', type: 'shape' },
    });
    const label = isAr ? `الصورة غير متاحة الآن: ${description}` : `Image unavailable for now: ${description}`;
    const caption = pushNode({
      id: newId(),
      type: 'text',
      position: { x: x + 12, y: y + h / 2 - 20 },
      data: { text: label, color: '#334155', fontSize: 22, width: w - 24, dir: textDir(label), type: 'text' },
    });
    box.data.groupId = groupId;
    caption.data.groupId = groupId;
  };

  actions.forEach((action, index) => {
    // An invalid range (number line or graph) is rejected outright, so it is not counted as applied.
    // A missing element id is skipped but still counted, as before.
    let noEffect = false;
    switch (action.type) {
      case 'text': {
        const slot = { x: action.x, y: action.y };
        pushNode({
          id: action.id ?? newId(),
          type: 'text',
          position: slot,
          data: {
            text: action.text,
            color: action.color ?? '#1f2937',
            fontSize: action.fontSize ?? 28,
            width: DEFAULT_TEXT_W,
            dir: textDir(action.text),
            type: 'text',
          },
        });
        break;
      }
      case 'note': {
        pushNode({
          id: action.id ?? newId(),
          type: 'note',
          position: { x: action.x, y: action.y },
          data: {
            content: action.text,
            color: action.color ?? '#fef08a',
            width: action.w ?? DEFAULT_NOTE_W,
            dir: textDir(action.text),
            type: 'note',
          },
        });
        break;
      }
      case 'shape': {
        const shapeId = action.id ?? newId();
        pushNode({
          id: shapeId,
          type: 'shape',
          position: { x: action.x, y: action.y },
          data: {
            shapeType: SHAPE_KIND[action.shape],
            color: action.color ?? '#0F766E',
            width: action.w,
            height: action.h,
            label: action.label ?? '',
            type: 'shape',
          },
        });
        if (action.label) {
          pushNode({
            id: newId(),
            type: 'text',
            position: { x: action.x + 12, y: action.y + action.h / 2 - 18 },
            data: { text: action.label, color: '#ffffff', fontSize: 24, width: action.w - 24, dir: textDir(action.label), type: 'text' },
          });
        }
        break;
      }
      case 'arrow': {
        pushArrow(action.x1, action.y1, action.x2, action.y2, action.color ?? '#334155');
        break;
      }
      case 'flow': {
        const origin = action.x !== undefined && action.y !== undefined ? { x: action.x, y: action.y } : defaultSlot();
        const boxes = new Map<string, { x: number; y: number; w: number; h: number; id: string }>();
        action.nodes.forEach((item, i) => {
          const x = action.direction === 'row' ? origin.x + i * (FLOW_BOX_W + FLOW_GAP) : origin.x;
          const y = action.direction === 'row' ? origin.y : origin.y + i * (FLOW_BOX_H + FLOW_GAP);
          const realId = newId();
          boxes.set(item.id, { x, y, w: FLOW_BOX_W, h: FLOW_BOX_H, id: realId });
          pushNode({
            id: realId,
            type: 'note',
            position: { x, y },
            data: {
              content: item.label,
              color: '#e0f2f1',
              width: FLOW_BOX_W,
              dir: textDir(item.label),
              type: 'note',
            },
          });
        });
        for (const link of action.edges) {
          const from = boxes.get(link.from);
          const to = boxes.get(link.to);
          if (!from || !to) {
            skipped.push(`flow:${link.from}->${link.to}`);
            continue;
          }
          if (action.direction === 'row') {
            pushArrow(from.x + from.w, from.y + from.h / 2, to.x, to.y + to.h / 2, '#334155');
          } else {
            pushArrow(from.x + from.w / 2, from.y + from.h, to.x + to.w / 2, to.y, '#334155');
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
        if (action.text !== undefined) setNodeText(node, action.text);
        if (action.color !== undefined) node.data.color = action.color;
        if (action.x !== undefined) node.position = { ...node.position, x: action.x };
        if (action.y !== undefined) node.position = { ...node.position, y: action.y };
        if (action.text !== undefined) node.data.dir = textDir(action.text);
        break;
      }
      case 'move': {
        const i = findIndex(action.id);
        if (i < 0) {
          skipped.push(action.id);
          break;
        }
        // A diagram or image group moves as one piece.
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
        const rects = found.map((n) => ({ node: n, ...occupiedRect(n) }));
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
        const count = board.pages.length + 1;
        board.pages.push({
          id: newId(),
          name: action.title || (isAr ? `الصفحة ${count}` : `Page ${count}`),
          nodes: [],
          edges: [],
        });
        board.active = board.pages.length - 1;
        break;
      }
      case 'mindMap': {
        placeDiagram('mindMap', action, (w, h) => layoutMindMap(action, w, h, isAr));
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
        const w = action.w ?? 480;
        const h = action.h ?? 320;
        const box = action.x !== undefined && action.y !== undefined
          ? footprintFor('image', { x: action.x, y: action.y, w, h })
          : findFreeFootprint(page().nodes, w, h);
        const url = options.images?.[index];
        const groupId = newId();
        if (typeof url === 'string' && url.length > 0) {
          const node = pushNode({
            id: newId(),
            type: 'image',
            position: { x: box.x, y: box.y },
            data: { type: 'image', url, title: action.description, width: box.w, height: box.h },
          });
          node.data.groupId = groupId;
        } else {
          imageFallback(action.description, box.x, box.y, box.w, box.h, groupId);
        }
        break;
      }
    }
    if (!noEffect) applied += 1;
  });

  return { board, applied, skipped };
}
