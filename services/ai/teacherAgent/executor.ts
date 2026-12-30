import type { AgentAction } from './schema';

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

const SHAPE_KIND: Record<string, string> = {
  rect: 'rectangle',
  ellipse: 'ellipse',
  triangle: 'triangle',
  diamond: 'diamond',
};

export const textDir = (value: string): 'rtl' | 'ltr' => (/[؀-ۿ]/.test(value) ? 'rtl' : 'ltr');

const defaultId = (): string => `ag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const nodeSize = (node: AgentNode): { w: number; h: number } => {
  const w = typeof node.data.width === 'number' ? node.data.width : node.type === 'text' ? DEFAULT_TEXT_W : 240;
  const h = typeof node.data.height === 'number' ? node.data.height : node.type === 'text' ? 60 : 120;
  return { w, h };
};

const setNodeText = (node: AgentNode, value: string): void => {
  if (node.type === 'note') node.data.content = value;
  else if (node.type === 'shape') node.data.label = value;
  else node.data.text = value;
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

  const pushNode = (node: AgentNode): void => {
    if (page().nodes.length >= MAX_NODES_PER_PAGE) throw new Error('page_full');
    page().nodes.push(node);
  };

  const pushArrow = (x1: number, y1: number, x2: number, y2: number, color: string): void => {
    pushNode({
      id: newId(),
      type: 'arrow',
      position: { x: x1, y: y1 },
      data: { points: [{ x: 0, y: 0 }, { x: x2 - x1, y: y2 - y1 }], color, strokeWidth: 3, type: 'arrow' },
    });
  };

  for (const action of actions) {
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
        const index = findIndex(action.id);
        if (index < 0) {
          skipped.push(action.id);
          break;
        }
        const node = page().nodes[index];
        if (action.text !== undefined) setNodeText(node, action.text);
        if (action.color !== undefined) node.data.color = action.color;
        if (action.x !== undefined) node.position = { ...node.position, x: action.x };
        if (action.y !== undefined) node.position = { ...node.position, y: action.y };
        if (action.text !== undefined) node.data.dir = textDir(action.text);
        break;
      }
      case 'move': {
        const index = findIndex(action.id);
        if (index < 0) {
          skipped.push(action.id);
          break;
        }
        const node = page().nodes[index];
        node.position = { x: node.position.x + action.dx, y: node.position.y + action.dy };
        break;
      }
      case 'delete': {
        const index = findIndex(action.id);
        if (index < 0) {
          skipped.push(action.id);
          break;
        }
        page().nodes.splice(index, 1);
        page().edges = page().edges.filter((e) => e.source !== action.id && e.target !== action.id);
        break;
      }
      case 'arrange': {
        const found: AgentNode[] = [];
        for (const id of action.ids) {
          const index = findIndex(id);
          if (index < 0) skipped.push(id);
          else found.push(page().nodes[index]);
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
    }
    applied += 1;
  }

  return { board, applied, skipped };
}
