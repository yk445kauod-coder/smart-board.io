/**
 * Board state digest for the AI Teacher: a compact, deterministic text the model reads
 * before it acts. It gives the viewport, the slide frame, every element in reading order
 * (right to left on Arabic pages), the free rectangles, the named anchors and the problems
 * on the page (overlaps, elements outside the slide or off the screen). The same board
 * always gives the same text, and the text stays inside a token budget: beyond a few
 * elements the rest are summed up by cluster.
 */
import { nodeRect, occupiedRects, type AgentBoard, type AgentNode } from './executor';
import { collides, PLACE_GAP, SLIDE_H, SLIDE_MARGIN, SLIDE_REGIONS, SLIDE_W, type Rect, type RegionName } from './layout';
import type { ScreenSize, Viewport } from './camera';

export interface AgentView {
  viewport: Viewport;
  screen: ScreenSize;
}

/** The part of the slide the screen shows, in board units. */
export function visibleBoardRect(view: AgentView): Rect {
  const z = view.viewport.zoom || 1;
  return {
    x: -view.viewport.x / z,
    y: -view.viewport.y / z,
    w: view.screen.w / z,
    h: view.screen.h / z,
  };
}

export const DIGEST_TOKEN_BUDGET = 700;
/** Conservative estimate for mixed Arabic and Latin text (about 2.5 characters per token). */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 2.5);

export type IssueKind = 'overlap' | 'off-screen' | 'outside-slide';
export interface BoardIssue {
  kind: IssueKind;
  ids: string[];
}

/** Rows closer than this (board units) count as one line when reading. */
const READ_ROW = 48;
const FREE_CANDIDATES: RegionName[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center', 'left', 'right'];
const MIN_FREE_BELOW = 120;

const fmtRect = (r: Rect): string => `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)}x${Math.round(r.h)}`;

const labelOf = (node: AgentNode, max: number): string => {
  const raw = node.data.text ?? node.data.content ?? node.data.label ?? node.data.title ?? '';
  return String(raw).replace(/\s+/g, ' ').trim().slice(0, max);
};

/** Bounding box of an element. Arrows count by their points, so the model sees them too. */
export function rectOfNode(node: AgentNode): Rect | null {
  if (node.type !== 'arrow') return nodeRect(node);
  const points = Array.isArray(node.data.points) ? (node.data.points as Array<{ x: number; y: number }>) : [];
  if (points.length === 0) return { x: node.position.x, y: node.position.y, w: 1, h: 1 };
  const xs = points.map((p) => node.position.x + p.x);
  const ys = points.map((p) => node.position.y + p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(1, Math.max(...xs) - x), h: Math.max(1, Math.max(...ys) - y) };
}

interface Entry {
  node: AgentNode;
  rect: Rect;
  index: number;
}

const entriesOf = (nodes: AgentNode[]): Entry[] => {
  const out: Entry[] = [];
  nodes.forEach((node, index) => {
    const rect = rectOfNode(node);
    if (rect) out.push({ node, rect, index });
  });
  return out;
};

/** Reading order: top to bottom by line, then left to right (right to left on Arabic pages). Stable. */
export function readingOrder<T extends { rect: Rect; index: number }>(list: T[], rtl: boolean): T[] {
  return [...list].sort((a, b) => {
    const rowA = Math.floor(a.rect.y / READ_ROW);
    const rowB = Math.floor(b.rect.y / READ_ROW);
    if (rowA !== rowB) return rowA - rowB;
    const dx = a.rect.x - b.rect.x;
    if (dx !== 0) return rtl ? -dx : dx;
    return a.index - b.index;
  });
}

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;

/**
 * Problems on the page: boxes that overlap (members of one group are allowed to), elements
 * that stick out of the slide, and (when the view is known) elements the screen does not show.
 */
export function boardIssues(nodes: AgentNode[], view?: AgentView): BoardIssue[] {
  const items = entriesOf(nodes);
  const issues: BoardIssue[] = [];
  const pairs: BoardIssue[] = [];
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const a = items[i];
      const b = items[j];
      const ga = typeof a.node.data.groupId === 'string' ? a.node.data.groupId : null;
      if (ga && ga === b.node.data.groupId) continue;
      if (a.node.type === 'arrow' || b.node.type === 'arrow') continue;
      if (overlaps(a.rect, b.rect)) pairs.push({ kind: 'overlap', ids: [a.node.id, b.node.id] });
    }
  }
  issues.push(...pairs.slice(0, 6));
  for (const item of items) {
    const r = item.rect;
    if (r.x < 0 || r.y < 0 || r.x + r.w > SLIDE_W || r.y + r.h > SLIDE_H) issues.push({ kind: 'outside-slide', ids: [item.node.id] });
  }
  if (view) {
    const visible = visibleBoardRect(view);
    for (const item of items) {
      if (!overlaps(item.rect, visible)) issues.push({ kind: 'off-screen', ids: [item.node.id] });
    }
  }
  return issues;
}

/** Free rectangles: the named regions that no element touches, plus the strip under everything. */
export function freeSpots(occupied: Rect[]): string[] {
  const out: string[] = [];
  for (const name of FREE_CANDIDATES) {
    const r = SLIDE_REGIONS[name as Exclude<RegionName, 'below'>];
    if (!occupied.some((o) => collides(r, o, 0))) out.push(`${name} ${fmtRect(r)}`);
  }
  const lowest = occupied.reduce((max, o) => Math.max(max, o.y + o.h), 0);
  const top = Math.min(SLIDE_H - SLIDE_MARGIN, lowest + PLACE_GAP);
  const height = SLIDE_H - SLIDE_MARGIN - top;
  if (height >= MIN_FREE_BELOW) out.push(`below ${fmtRect({ x: SLIDE_MARGIN, y: top, w: SLIDE_W - 2 * SLIDE_MARGIN, h: height })}`);
  return out;
}

const cellOf = (r: Rect): string => {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const col = cx < SLIDE_W / 3 ? 'left' : cx < (2 * SLIDE_W) / 3 ? 'middle' : 'right';
  const row = cy < SLIDE_H / 3 ? 'top' : cy < (2 * SLIDE_H) / 3 ? 'middle' : 'bottom';
  return `${row}-${col}`;
};

export interface DigestOptions {
  isAr?: boolean;
  view?: AgentView;
  budget?: number;
}

export interface WorldDigest {
  text: string;
  tokens: number;
  /** Elements listed one by one (the rest are in clusters). */
  shown: number;
  total: number;
  issues: BoardIssue[];
}

/** The digest of the active page. Coordinates are explained once in the system prompt, not here. */
export function buildWorldDigest(board: AgentBoard, options: DigestOptions = {}): WorldDigest {
  const budget = options.budget ?? DIGEST_TOKEN_BUDGET;
  const rtl = options.isAr ?? false;
  const page = board.pages[board.active];
  const nodes = page?.nodes ?? [];
  const ordered = readingOrder(entriesOf(nodes), rtl);
  const issues = boardIssues(nodes, options.view);
  const occupied = occupiedRects(nodes);

  const render = (maxItems: number, labelMax: number): { text: string; shown: number } => {
    const lines: string[] = [];
    lines.push(`Page ${board.active + 1} of ${board.pages.length} "${page?.name ?? ''}": ${nodes.length} elements. Slide frame 0,0,${SLIDE_W}x${SLIDE_H}.`);
    if (options.view) {
      const v = options.view;
      const r = visibleBoardRect(v);
      lines.push(`View: centre ${Math.round(r.x + r.w / 2)},${Math.round(r.y + r.h / 2)}, zoom ${v.viewport.zoom.toFixed(2)}, visible ${fmtRect(r)}.`);
    } else {
      lines.push('View: unknown.');
    }
    if (ordered.length === 0) {
      lines.push('Elements: none (empty page).');
    } else {
      lines.push('Elements (reading order):');
      for (const entry of ordered.slice(0, maxItems)) {
        const grp = typeof entry.node.data.groupId === 'string' ? ' [grp]' : '';
        const label = labelOf(entry.node, labelMax);
        const kind = entry.node.type ?? 'unknown';
        lines.push(`${entry.node.id} ${kind} ${fmtRect(entry.rect)}${grp}${label ? ` "${label}"` : ''}`);
      }
      const rest = ordered.slice(maxItems);
      if (rest.length > 0) {
        const clusters = new Map<string, string[]>();
        for (const entry of rest) {
          const cell = cellOf(entry.rect);
          clusters.set(cell, [...(clusters.get(cell) ?? []), entry.node.id]);
        }
        const parts = [...clusters.keys()].sort().map((cell) => {
          const ids = clusters.get(cell) ?? [];
          return `${cell} ${ids.length} (${ids.slice(0, 3).join(',')}${ids.length > 3 ? ',...' : ''})`;
        });
        lines.push(`+${rest.length} more by area: ${parts.join('; ')}.`);
      }
    }
    const free = freeSpots(occupied);
    lines.push(`Free space: ${free.length ? free.join('; ') : 'none large enough'}.`);
    lines.push('Anchors: slide.top slide.center slide.bottom slide.left slide.right region.<name> after:<id> near:<id>.');
    if (issues.length === 0) {
      lines.push('Problems: none.');
    } else {
      const list = issues.slice(0, 8).map((issue) => `${issue.kind} ${issue.ids.join(' ')}`);
      lines.push(`Problems: ${list.join('; ')}.`);
    }
    return { text: lines.join('\n'), shown: Math.min(maxItems, ordered.length) };
  };

  const ladder: Array<[number, number]> = [[16, 24], [12, 20], [8, 16], [5, 12], [3, 8]];
  let chosen = render(ladder[0][0], ladder[0][1]);
  for (const [maxItems, labelMax] of ladder) {
    const candidate = render(maxItems, labelMax);
    chosen = candidate;
    if (estimateTokens(candidate.text) <= budget) break;
  }
  // A last resort for very long text: cut the words, never the structure.
  const text = estimateTokens(chosen.text) <= budget ? chosen.text : chosen.text.slice(0, Math.floor(budget * 2.5));
  return { text, tokens: estimateTokens(text), shown: chosen.shown, total: ordered.length, issues };
}
