/**
 * Deterministic layouts for the AI Teacher's diagram actions.
 *
 * The model names what it wants (a mind map, steps, a timeline, ...). These
 * functions decide where every box, label and arrow goes inside a footprint of
 * w x h (origin top-left), so the model never hand-places coordinates.
 *
 * RTL: when the lesson is Arabic, reading order starts on the right (timelines,
 * steps, comparison columns, mind-map branches) and label text is marked RTL by
 * the executor. Numbers on number lines and graph axes stay left-to-right, the
 * usual maths convention.
 */

export type DiagramShape = 'rect' | 'ellipse' | 'diamond';

export type Piece =
  | { kind: 'text'; x: number; y: number; w: number; text: string; fontSize: number; color: string }
  | { kind: 'shape'; shape: DiagramShape; x: number; y: number; w: number; h: number; color: string }
  | { kind: 'arrow'; x1: number; y1: number; x2: number; y2: number; color: string };

export interface DiagramLayout {
  pieces: Piece[];
  /** Footprint the layout was computed for. Pieces stay inside 0..w and 0..h. */
  w: number;
  h: number;
}

/** Board viewport the agent works inside (matches the prompt's safe area). */
export const BOARD_W = 1600;
export const BOARD_H = 900;
export const BOARD_MARGIN = 40;

export const INK = '#1f2937';
export const ACCENT = '#0F766E';
export const PALE = '#e0f2f1';
export const PAPER = '#ffffff';
export const STRIPE = '#f1f5f9';
export const LINE = '#334155';

/** Smallest label size in board units. Labels are never drawn smaller: wrap or enlarge the box instead (at zoom 0.65 this is 18 px on screen). */
export const LABEL_MIN = 28;

const LABEL_MAX = 120;

export const clampLabel = (text: string, max = LABEL_MAX): string => {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/** Rough line count for wrapped text. Good enough for spacing; not a renderer. */
export function estimateLines(text: string, width: number, fontSize: number): number {
  const perLine = Math.max(1, Math.floor((width - 16) / (fontSize * 0.55)));
  return Math.max(1, Math.ceil(text.length / perLine));
}

export function estimateTextHeight(text: string, width: number, fontSize: number): number {
  return Math.ceil(estimateLines(text, width, fontSize) * fontSize * 1.35) + 8;
}

const arrow = (x1: number, y1: number, x2: number, y2: number, color = LINE): Piece => ({
  kind: 'arrow', x1, y1, x2, y2, color,
});

const box = (x: number, y: number, w: number, h: number, color: string, shape: DiagramShape = 'rect'): Piece => ({
  kind: 'shape', shape, x, y, w, h, color,
});

/** Text inside a box, vertically centred using the height estimate. */
const labelIn = (x: number, y: number, w: number, h: number, text: string, fontSize: number, color: string): Piece => {
  const tw = Math.max(40, w - 24);
  const th = estimateTextHeight(text, tw, fontSize);
  return { kind: 'text', x: x + 12, y: y + Math.max(0, (h - th) / 2), w: tw, text, fontSize, color };
};

const clampX = (x: number, width: number, total: number): number => Math.min(Math.max(0, x), Math.max(0, total - width));

/**
 * Point on the border of a box centred at (cx, cy) with half sizes hw/hh, on the
 * line toward (tx, ty), pushed out by a small margin. Used for arrows between boxes.
 */
export function edgePoint(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  tx: number,
  ty: number,
  margin = 6,
): { x: number; y: number } {
  const dx = tx - cx;
  const dy = ty - cy;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: cx, y: cy };
  const ux = dx / len;
  const uy = dy / len;
  const dist = Math.min(
    Math.abs(ux) > 1e-9 ? hw / Math.abs(ux) : Infinity,
    Math.abs(uy) > 1e-9 ? hh / Math.abs(uy) : Infinity,
  );
  return { x: cx + ux * (dist + margin), y: cy + uy * (dist + margin) };
}

// ---------------------------------------------------------------- mind map

export interface MindMapInput {
  center: string;
  branches: Array<{ label: string; children?: string[] }>;
}

/**
 * Narrow (phone) mind map: the centre label on top, then one row per branch: the branch label on
 * the left and its children stacked on the right. Labels wrap inside the width and never shrink
 * below LABEL_MIN. Children and branches that do not fit the height are dropped, last first.
 */
function layoutMindMapStacked(input: MindMapInput, w: number, h: number): DiagramLayout {
  const pieces: Piece[] = [];
  const pad = 8;
  const gap = 10;
  const innerW = w - 2 * pad;
  const centre = clampLabel(input.center, 60);
  const cH = estimateTextHeight(centre, innerW - 24, LABEL_MIN) + 24;
  pieces.push(box(pad, pad, innerW, cH, ACCENT, 'ellipse'));
  pieces.push(labelIn(pad, pad, innerW, cH, centre, LABEL_MIN, '#ffffff'));
  const bw = Math.floor(innerW * 0.42);
  const childX = pad + bw + 14;
  const cw = w - pad - childX;
  const stack = (list: Array<{ th: number }>): number => list.reduce((sum, c) => sum + c.th, 0) + gap * Math.max(0, list.length - 1);
  let y = pad + cH + 18;
  for (const branch of input.branches.slice(0, 8)) {
    const label = clampLabel(branch.label, 60);
    const bh = estimateTextHeight(label, bw - 24, LABEL_MIN) + 16;
    let kids = (branch.children ?? []).slice(0, 3).map((child) => {
      const text = clampLabel(child, 60);
      return { text, th: estimateTextHeight(text, cw, LABEL_MIN) };
    });
    const rowHeight = (): number => Math.max(bh, stack(kids));
    while (kids.length > 0 && y + rowHeight() > h - pad) kids = kids.slice(0, -1);
    if (y + rowHeight() > h - pad) break;
    const rh = rowHeight();
    const by = y + (rh - bh) / 2;
    pieces.push(box(pad, by, bw, bh, PALE));
    pieces.push(labelIn(pad, by, bw, bh, label, LABEL_MIN, INK));
    let top = y + (rh - stack(kids)) / 2;
    for (const kid of kids) {
      pieces.push({ kind: 'text', x: childX, y: top, w: cw, text: kid.text, fontSize: LABEL_MIN, color: INK });
      top += kid.th + gap;
    }
    y += rh + gap;
  }
  return { pieces, w, h };
}

export function layoutMindMap(input: MindMapInput, w: number, h: number, rtl: boolean, narrow = false): DiagramLayout {
  if (narrow) return layoutMindMapStacked(input, w, h);
  const pieces: Piece[] = [];
  const cx = w / 2;
  const cy = h / 2;
  const cW = Math.min(320, w * 0.22);
  const cH = Math.min(120, h * 0.22);
  pieces.push(box(cx - cW / 2, cy - cH / 2, cW, cH, ACCENT, 'ellipse'));
  pieces.push(labelIn(cx - cW / 2, cy - cH / 2, cW, cH, clampLabel(input.center, 60), LABEL_MIN, '#ffffff'));

  const branches = input.branches.slice(0, 8);
  const primary = rtl ? 1 : -1;
  const dirOf = (i: number): number => (i % 2 === 0 ? primary : -primary);
  const perSide = [1, -1].map((d) => branches.filter((_, i) => dirOf(i) === d).length);
  const rowsMax = Math.max(1, perSide[0], perSide[1]);
  const band = h / rowsMax;
  const bw = Math.min(250, w * 0.19);
  const bh = Math.min(68, band * 0.6);
  // Child column: wide enough that a label at LABEL_MIN wraps to few lines on small boards (a narrow column stacks too tall).
  const cw = Math.min(200, w * 0.24);
  // Keep the child column inside the footprint on small boards (no negative x).
  const offset = Math.min(w * 0.27, w / 2 - bw / 2 - 14 - cw);
  const maxChildren = band >= 150 ? 3 : band >= 90 ? 2 : 1;
  const seen = [0, 0];

  branches.forEach((branch, i) => {
    const dir = dirOf(i);
    const sideIndex = dir === 1 ? 0 : 1;
    const j = seen[sideIndex];
    seen[sideIndex] += 1;
    const count = perSide[sideIndex];
    const yc = ((rowsMax - count) / 2 + j + 0.5) * band;
    const xc = cx + dir * offset;
    const bx = xc - bw / 2;
    const by = yc - bh / 2;

    pieces.push(arrow(cx + (dir * cW) / 2, cy, xc - (dir * bw) / 2, yc));
    pieces.push(box(bx, by, bw, bh, PALE));
    pieces.push(labelIn(bx, by, bw, bh, clampLabel(branch.label, 60), LABEL_MIN, INK));

    const measureChildren = (k: number) => (branch.children ?? []).slice(0, k).map((child) => {
      const text = clampLabel(child, 60);
      return { text, th: estimateTextHeight(text, cw, LABEL_MIN) };
    });
    // Stack child labels by their own measured heights (a wrapped label takes more room),
    // with a gap, centred on the branch so they never overlap each other.
    const gap = 8;
    const stackHeight = (list: Array<{ th: number }>): number => list.reduce((sum, c) => sum + c.th, 0) + gap * Math.max(0, list.length - 1);
    let children = measureChildren(maxChildren);
    // Drop the last child labels rather than let the stack run off the board or into the next branch.
    while (children.length > 0 && stackHeight(children) > band - 16) children = measureChildren(children.length - 1);
    const total = stackHeight(children);
    let top = yc - total / 2;
    children.forEach((child) => {
      const cxk = dir === 1 ? xc + bw / 2 + 14 : xc - bw / 2 - 14 - cw;
      pieces.push({ kind: 'text', x: cxk, y: top, w: cw, text: child.text, fontSize: LABEL_MIN, color: INK });
      top += child.th + gap;
    });
  });

  return { pieces, w, h };
}

// ---------------------------------------------------------------- process / flowchart

export function layoutProcess(steps: string[], w: number, h: number, rtl: boolean): DiagramLayout {
  const pieces: Piece[] = [];
  const n = steps.length;
  const gap = 56;
  const vgap = 64;
  let cols = Math.min(n, 4);
  while (cols > 1 && (w - (cols - 1) * gap) / cols < 170) cols -= 1;
  const rows = Math.ceil(n / cols);
  const bw = Math.min(260, (w - (cols - 1) * gap) / cols);
  const bh = Math.min(110, (h - (rows - 1) * vgap) / rows);
  const totalH = rows * bh + (rows - 1) * vgap;
  const top0 = (h - totalH) / 2;
  const left0 = (w - (cols * bw + (cols - 1) * gap)) / 2;

  const boxes = steps.map((step, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const slot = rtl ? cols - 1 - c : c;
    return { row: r, x: left0 + slot * (bw + gap), y: top0 + r * (bh + vgap), text: clampLabel(step) };
  });

  boxes.forEach((b) => {
    pieces.push(box(b.x, b.y, bw, bh, PALE));
    pieces.push(labelIn(b.x, b.y, bw, bh, b.text, LABEL_MIN, INK));
  });

  for (let i = 0; i < n - 1; i += 1) {
    const a = boxes[i];
    const b = boxes[i + 1];
    if (a.row === b.row) {
      const ay = a.y + bh / 2;
      const by = b.y + bh / 2;
      if (!rtl) pieces.push(arrow(a.x + bw, ay, b.x, by));
      else pieces.push(arrow(a.x, ay, b.x + bw, by));
    } else {
      pieces.push(arrow(a.x + bw / 2, a.y + bh, b.x + bw / 2, b.y));
    }
  }
  return { pieces, w, h };
}

// ---------------------------------------------------------------- timeline

export function layoutTimeline(events: string[], w: number, h: number, rtl: boolean): DiagramLayout {
  const pieces: Piece[] = [];
  const n = events.length;
  const y = h / 2;
  const x0 = 90;
  const x1 = w - 90;
  pieces.push(rtl ? arrow(x1, y, x0, y) : arrow(x0, y, x1, y));
  const spacing = (x1 - x0) / Math.max(1, n - 1);
  const lw = Math.min(220, spacing * 1.8);
  events.forEach((event, i) => {
    const t = i / Math.max(1, n - 1);
    const px = rtl ? x1 - t * (x1 - x0) : x0 + t * (x1 - x0);
    pieces.push(box(px - 13, y - 13, 26, 26, ACCENT, 'ellipse'));
    const text = clampLabel(event, 120);
    const th = estimateTextHeight(text, lw, 22);
    const above = i % 2 === 0;
    const ty = above ? y - 34 - th : y + 34;
    pieces.push({ kind: 'text', x: clampX(px - lw / 2, lw, w), y: ty, w: lw, text, fontSize: LABEL_MIN, color: INK });
  });
  return { pieces, w, h };
}

// ---------------------------------------------------------------- comparison table

export function layoutComparison(headers: string[], rows: string[][], w: number, h: number, rtl: boolean): DiagramLayout {
  const pieces: Piece[] = [];
  const cols = headers.length;
  const nRows = rows.length + 1;
  const colW = Math.min(300, w / cols);
  const rowH = Math.min(96, h / nRows);
  const left = (w - colW * cols) / 2;
  const top = (h - rowH * nRows) / 2;
  const cellX = (c: number): number => left + (rtl ? cols - 1 - c : c) * colW;
  const cellY = (r: number): number => top + r * rowH;

  headers.forEach((text, c) => {
    pieces.push(box(cellX(c), cellY(0), colW, rowH, ACCENT));
    pieces.push(labelIn(cellX(c), cellY(0), colW, rowH, clampLabel(text, 60), LABEL_MIN, '#ffffff'));
  });
  rows.forEach((row, r) => {
    row.forEach((text, c) => {
      const fill = r % 2 === 0 ? PAPER : STRIPE;
      pieces.push(box(cellX(c), cellY(r + 1), colW, rowH, fill));
      pieces.push(labelIn(cellX(c), cellY(r + 1), colW, rowH, clampLabel(text, 60), LABEL_MIN, INK));
    });
  });
  return { pieces, w, h };
}

// ---------------------------------------------------------------- number line

const fmt = (v: number): string => String(Number(v.toFixed(2)));

export function layoutNumberLine(min: number, max: number, step: number, w: number, h: number): DiagramLayout {
  const pieces: Piece[] = [];
  const y = h / 2;
  const x0 = 90;
  const x1 = w - 90;
  pieces.push(arrow(x0, y, x1, y));
  const spacing = ((x1 - x0) * step) / (max - min);
  const lw = Math.max(30, Math.min(120, spacing * 0.9));
  const count = Math.floor((max - min) / step + 1e-9) + 1;
  for (let k = 0; k < count; k += 1) {
    const v = min + k * step;
    const px = x0 + ((v - min) / (max - min)) * (x1 - x0);
    pieces.push(box(px - 6, y - 6, 12, 12, LINE, 'ellipse'));
    const text = fmt(v);
    pieces.push({ kind: 'text', x: clampX(px - lw / 2, lw, w), y: y + 20, w: lw, text, fontSize: LABEL_MIN, color: INK });
  }
  return { pieces, w, h };
}

// ---------------------------------------------------------------- graph with axes

export interface GraphInput {
  xRange: [number, number];
  yRange: [number, number];
  xLabel?: string;
  yLabel?: string;
  points?: Array<{ x: number; y: number; label?: string }>;
}

export function layoutGraph(input: GraphInput, w: number, h: number): DiagramLayout {
  const pieces: Piece[] = [];
  const ox = 110;
  const oy = h - 100;
  const xEnd = w - 50;
  const yEnd = 50;
  const px1 = xEnd - 40;
  const py1 = yEnd + 40;
  pieces.push(arrow(ox, oy, xEnd, oy));
  pieces.push(arrow(ox, oy, ox, yEnd));

  const [xr0, xr1] = input.xRange;
  const [yr0, yr1] = input.yRange;
  if (input.xLabel) {
    const text = clampLabel(input.xLabel, 40);
    pieces.push({ kind: 'text', x: clampX(px1 - 180, 180, w), y: oy + 34, w: 180, text, fontSize: LABEL_MIN, color: INK });
  }
  if (input.yLabel) {
    const text = clampLabel(input.yLabel, 40);
    pieces.push({ kind: 'text', x: ox + 14, y: yEnd, w: 180, text, fontSize: LABEL_MIN, color: INK });
  }
  pieces.push({ kind: 'text', x: ox - 30, y: oy + 10, w: 60, text: fmt(xr0), fontSize: LABEL_MIN, color: INK });
  pieces.push({ kind: 'text', x: px1 - 60, y: oy + 10, w: 60, text: fmt(xr1), fontSize: LABEL_MIN, color: INK });
  pieces.push({ kind: 'text', x: ox - 64, y: oy - 26, w: 54, text: fmt(yr0), fontSize: LABEL_MIN, color: INK });
  pieces.push({ kind: 'text', x: ox - 64, y: py1 - 6, w: 54, text: fmt(yr1), fontSize: LABEL_MIN, color: INK });

  for (const p of input.points ?? []) {
    if (p.x < xr0 || p.x > xr1 || p.y < yr0 || p.y > yr1) continue;
    const X = ox + ((p.x - xr0) / (xr1 - xr0)) * (px1 - ox);
    const Y = oy - ((p.y - yr0) / (yr1 - yr0)) * (oy - py1);
    pieces.push(box(X - 7, Y - 7, 14, 14, ACCENT, 'ellipse'));
    if (p.label) {
      const text = clampLabel(p.label, 40);
      const lw = 170;
      pieces.push({ kind: 'text', x: clampX(X + 10, lw, w), y: Math.max(0, Y - 34), w: lw, text, fontSize: LABEL_MIN, color: INK });
    }
  }
  return { pieces, w, h };
}

// ---------------------------------------------------------------- Venn diagram

export function layoutVenn(
  first: { label: string; items: string[] },
  second: { label: string; items: string[] },
  both: string[],
  w: number,
  h: number,
  rtl: boolean,
): DiagramLayout {
  const pieces: Piece[] = [];
  const cx = w / 2;
  const cy = h * 0.55;
  const D = Math.min(h * 0.62, w * 0.36);
  const c1 = cx - 0.3 * D;
  const c2 = cx + 0.3 * D;
  // In Arabic the first set sits on the right.
  const aX = rtl ? c2 : c1;
  const bX = rtl ? c1 : c2;
  const aOnly = aX + (rtl ? 0.2 : -0.2) * D;
  const bOnly = bX + (rtl ? -0.2 : 0.2) * D;
  const tw = 0.5 * D;
  const bothW = 0.36 * D;

  pieces.push(box(aX - D / 2, cy - D / 2, D, D, PALE, 'ellipse'));
  pieces.push(box(bX - D / 2, cy - D / 2, D, D, '#fdf3dc', 'ellipse'));
  const headY = Math.max(0, cy - D / 2 - 44);
  pieces.push({ kind: 'text', x: clampX(aX - D / 2, tw, w), y: headY, w: tw, text: clampLabel(first.label, 60), fontSize: LABEL_MIN, color: INK });
  pieces.push({ kind: 'text', x: clampX(bX + D / 2 - tw, tw, w), y: headY, w: tw, text: clampLabel(second.label, 60), fontSize: LABEL_MIN, color: INK });

  const stack = (items: string[], centreX: number, width: number): void => {
    const shown = items.slice(0, 4).map((t) => clampLabel(t, 60));
    shown.forEach((text, k) => {
      const th = estimateTextHeight(text, width, 20);
      const y = cy + (k - (shown.length - 1) / 2) * 44 - th / 2;
      pieces.push({ kind: 'text', x: clampX(centreX - width / 2, width, w), y, w: width, text, fontSize: LABEL_MIN, color: INK });
    });
  };
  stack(first.items, aOnly, tw);
  stack(second.items, bOnly, tw);
  stack(both, cx, bothW);
  return { pieces, w, h };
}

// ---------------------------------------------------------------- cycle

export function layoutCycle(steps: string[], w: number, h: number): DiagramLayout {
  const pieces: Piece[] = [];
  const n = steps.length;
  const nw = Math.min(200, w * 0.2);
  const nh = Math.min(76, h * 0.16);
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2 - nw / 2 - 50;
  const ry = h / 2 - nh / 2 - 20;
  const centres = steps.map((_, i) => {
    const theta = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: cx + rx * Math.cos(theta), y: cy + ry * Math.sin(theta) };
  });
  centres.forEach((c, i) => {
    const text = clampLabel(steps[i], 80);
    pieces.push(box(c.x - nw / 2, c.y - nh / 2, nw, nh, PALE));
    pieces.push(labelIn(c.x - nw / 2, c.y - nh / 2, nw, nh, text, LABEL_MIN, INK));
  });
  for (let i = 0; i < n; i += 1) {
    const a = centres[i];
    const b = centres[(i + 1) % n];
    const start = edgePoint(a.x, a.y, nw / 2, nh / 2, b.x, b.y);
    const end = edgePoint(b.x, b.y, nw / 2, nh / 2, a.x, a.y);
    pieces.push(arrow(start.x, start.y, end.x, end.y));
  }
  return { pieces, w, h };
}

/** Bounding box of a layout's pieces, using the same estimates as the layouts. */
export function piecesBounds(pieces: Piece[]): { x: number; y: number; w: number; h: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pieces) {
    const rect = p.kind === 'arrow'
      ? { x: Math.min(p.x1, p.x2), y: Math.min(p.y1, p.y2), w: Math.abs(p.x2 - p.x1), h: Math.abs(p.y2 - p.y1) }
      : p.kind === 'shape'
        ? { x: p.x, y: p.y, w: p.w, h: p.h }
        : { x: p.x, y: p.y, w: p.w, h: estimateTextHeight(p.text, p.w, p.fontSize) };
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.w);
    maxY = Math.max(maxY, rect.y + rect.h);
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
