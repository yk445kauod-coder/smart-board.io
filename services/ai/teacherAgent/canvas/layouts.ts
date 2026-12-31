/**
 * Layout engine for agent-built boards. Pure functions: content in, positions out.
 * Every layout works in a box (width, height) and returns coordinates inside that box.
 * Nothing overlaps (frames contain their own notes; siblings keep GAP apart), and every
 * text is at least CANVAS_FONT. When content cannot fit, the notes that do not fit are
 * counted and reported (truncated), never drawn on top of other things.
 */
import {
  BRANCH_COLORS, CANVAS_FONT, FRAME_BG, FRAME_PAD, FRAME_TITLE_H, GAP, HEADING_FONT, LINE_COLOR,
  NOTE_COLORS, NOTE_W, ROOT_COLOR, TITLE_FONT, textHeight,
} from './model';
import { CANVAS_LIMITS, countUnits, type CanvasLayout, type CanvasSpec, type CanvasTree } from './schema';
import type { CanvasSource } from './types';

export interface LNode {
  key: string;
  kind: 'frame' | 'sticky' | 'pill' | 'heading' | 'divider' | 'tag';
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  color: string;
  fontSize: number;
  /** 0 root or frame, 1 branch or first-level note, 2 leaf. */
  level: number;
  parent?: string;
  source?: CanvasSource;
}

export interface LEdge {
  from: string;
  to: string;
  label?: string;
  route: 'curve' | 'orth';
  color: string;
}

export interface Layout {
  layout: CanvasLayout;
  nodes: LNode[];
  edges: LEdge[];
  w: number;
  h: number;
  /** True when the whole layout sits inside the box it was given. */
  fits: boolean;
  /** Notes that were folded into a "+N" note because they did not fit a frame. */
  truncated: number;
}

export interface LayoutOptions {
  rtl: boolean;
  rootLabel: string;
}

export interface Size {
  w: number;
  h: number;
}

interface Note {
  key: string;
  text: string;
  color: string;
  source?: CanvasSource;
}

interface Placed {
  note: Note;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Block {
  w: number;
  h: number;
  placed: Placed[];
  truncated: number;
}

const MAX_FLAT_TEXT = 160;
/** Extra height a pill needs when it carries a source badge along its bottom edge. */
const BADGE_ROOM = 22;
const colorAt = (i: number): string => NOTE_COLORS[i % NOTE_COLORS.length];

/** Text of a node and all of its children, joined with a middle dot. Used when deep levels are merged. */
export function flatText(t: CanvasTree): string {
  const joined = [t.text, ...t.children.map(flatText)].join(' · ');
  return joined.length > MAX_FLAT_TEXT ? `${joined.slice(0, MAX_FLAT_TEXT - 1).trimEnd()}…` : joined;
}

/** Lays notes in a grid that fits innerW x innerH. Tries the square-ish column count first. */
function packOnce(notes: Note[], innerW: number, innerH: number, rtl: boolean): Block | null {
  if (notes.length === 0) return { w: 0, h: 0, placed: [], truncated: 0 };
  const target = Math.min(4, Math.ceil(Math.sqrt(notes.length)));
  const order: number[] = [];
  for (let c = target; c <= 4; c++) order.push(c);
  for (let c = 1; c < target; c++) order.push(c);
  for (const cols of order) {
    const colW = Math.floor((innerW - GAP * (cols - 1)) / cols);
    if (colW < 200) continue;
    const w = Math.min(colW, NOTE_W);
    const used = new Array<number>(cols).fill(0);
    const placed: Placed[] = [];
    for (const note of notes) {
      const h = textHeight(note.text, w, CANVAS_FONT);
      let c = 0;
      for (let i = 1; i < cols; i++) if (used[i] < used[c]) c = i;
      const col = rtl ? cols - 1 - c : c;
      placed.push({ note, x: col * (w + GAP), y: used[c], w, h });
      used[c] += h + GAP;
    }
    const h = Math.max(...used) - GAP;
    if (h <= innerH) return { w: cols * w + GAP * (cols - 1), h, placed, truncated: 0 };
  }
  return null;
}

/** Like packOnce, but folds the tail into one "+N" note when everything does not fit. */
function packNotes(notes: Note[], innerW: number, innerH: number, rtl: boolean): Block {
  const direct = packOnce(notes, innerW, innerH, rtl);
  if (direct) return direct;
  for (let keep = notes.length - 1; keep >= 0; keep--) {
    const more: Note = { key: `more-${keep}`, text: `+${notes.length - keep}`, color: '#e2e8f0' };
    const block = packOnce([...notes.slice(0, keep), more], innerW, innerH, rtl);
    if (block) return { ...block, truncated: notes.length - keep };
  }
  return { w: 0, h: 0, placed: [], truncated: notes.length };
}

interface FrameBlock {
  w: number;
  h: number;
  kids: Placed[];
  truncated: number;
}

/** A frame of fixed width with its notes inside, positioned relative to the frame's top-left. */
function frameBlock(notes: Note[], w: number, maxH: number, rtl: boolean): FrameBlock {
  const pk = packNotes(notes, w - 2 * FRAME_PAD, maxH - FRAME_TITLE_H - 2 * FRAME_PAD, rtl);
  const h = Math.min(maxH, Math.max(FRAME_TITLE_H + 2 * FRAME_PAD + pk.h, 220));
  const offX = rtl ? w - FRAME_PAD - pk.w : FRAME_PAD;
  const offY = FRAME_TITLE_H + FRAME_PAD;
  return { w, h, kids: pk.placed.map((p) => ({ ...p, x: p.x + offX, y: p.y + offY })), truncated: pk.truncated };
}

interface Group {
  title: string;
  notes: Note[];
}

function emptyLayout(layout: CanvasLayout): Layout {
  return { layout, nodes: [], edges: [], w: 0, h: 0, fits: false, truncated: 0 };
}

/** Grid of framed groups (kanban columns, cluster, matrix). Each frame holds its notes. */
function groupsLayout(layout: CanvasLayout, groups: Group[], cols: number, box: Size, rtl: boolean): Layout {
  const rows = Math.ceil(groups.length / cols);
  const cellW = Math.floor((box.w - GAP * (cols - 1)) / cols);
  const cellMaxH = Math.floor((box.h - GAP * (rows - 1)) / rows);
  if (cellW < 240 || cellMaxH < 220) return emptyLayout(layout);
  const blocks = groups.map((g) => frameBlock(g.notes, cellW, cellMaxH, rtl));
  const rowH: number[] = [];
  blocks.forEach((b, i) => {
    const r = Math.floor(i / cols);
    rowH[r] = Math.max(rowH[r] ?? 0, b.h);
  });
  const rowY: number[] = [];
  let acc = 0;
  rowH.forEach((h, r) => {
    rowY[r] = acc;
    acc += h + GAP;
  });
  const nodes: LNode[] = [];
  let truncated = 0;
  blocks.forEach((b, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const col = rtl ? cols - 1 - c : c;
    const fx = col * (cellW + GAP);
    const fy = rowY[r];
    const key = `frame${i}`;
    nodes.push({
      key, kind: 'frame', x: fx, y: fy, w: cellW, h: b.h, text: groups[i].title,
      color: FRAME_BG[i % FRAME_BG.length], fontSize: TITLE_FONT, level: 0,
    });
    truncated += b.truncated;
    for (const p of b.kids) {
      nodes.push({
        key: p.note.key, kind: 'sticky', x: fx + p.x, y: fy + p.y, w: p.w, h: p.h, text: p.note.text,
        color: p.note.color, fontSize: CANVAS_FONT, level: 1, parent: key, source: p.note.source,
      });
    }
  });
  return {
    layout, nodes, edges: [], truncated, fits: true,
    w: cols * cellW + GAP * (cols - 1),
    h: acc - GAP,
  };
}

function layoutMindMap(spec: CanvasSpec, box: Size, opts: LayoutOptions): Layout {
  const ROOT_W = 260;
  const BRANCH_W = 240;
  const LEAF_W = 220;
  const H_GAP = 56;
  const V_GAP = 18;
  const rootText = spec.title ?? opts.rootLabel;
  const rootH = textHeight(rootText, ROOT_W, TITLE_FONT);

  interface MNode {
    key: string;
    text: string;
    color: string;
    w: number;
    h: number;
    level: number;
    kids: MNode[];
    y: number;
    source?: CanvasSource;
  }

  // A source badge sits along the bottom edge of a pill, so the pill reserves room for it.
  const badgeRoom = (s?: CanvasSource): number => (s ? BADGE_ROOM : 0);
  const leaf = (t: CanvasTree, key: string, color: string): MNode => {
    const text = flatText(t);
    return { key, text, color, w: LEAF_W, h: textHeight(text, LEAF_W, CANVAS_FONT) + badgeRoom(t.source), level: 2, kids: [], y: 0, source: t.source };
  };
  const branches: MNode[] = spec.items.slice(0, CANVAS_LIMITS.branches).map((b, i) => {
    const color = BRANCH_COLORS[i % BRANCH_COLORS.length];
    const kids = b.children.slice(0, CANVAS_LIMITS.children).map((c, j) => leaf(c, `b${i}l${j}`, color));
    return { key: `b${i}`, text: b.text, color, w: BRANCH_W, h: textHeight(b.text, BRANCH_W, CANVAS_FONT) + badgeRoom(b.source), level: 1, kids, y: 0, source: b.source };
  });

  const measure = (n: MNode): number => (n.kids.length ? Math.max(n.h, sumBlocks(n.kids)) : n.h);
  const sumBlocks = (ks: MNode[]): number => ks.reduce((s, k) => s + measure(k), 0) + V_GAP * (ks.length - 1);
  const place = (n: MNode, top: number): void => {
    const block = measure(n);
    if (n.kids.length) {
      let t = top + (block - sumBlocks(n.kids)) / 2;
      for (const k of n.kids) {
        place(k, t);
        t += measure(k) + V_GAP;
      }
    }
    n.y = top + (block - n.h) / 2;
  };

  // Branches alternate sides; the first branch starts on the reading-start side.
  const startRight = opts.rtl;
  const right: MNode[] = [];
  const left: MNode[] = [];
  branches.forEach((n, i) => ((i % 2 === 0) === startRight ? right : left).push(n));
  const sideH = (ns: MNode[]): number => (ns.length ? sumBlocks(ns) : 0);
  const H = Math.max(rootH, sideH(right), sideH(left));
  for (const ns of [right, left]) {
    let t = (H - sideH(ns)) / 2;
    for (const n of ns) {
      place(n, t);
      t += measure(n) + V_GAP;
    }
  }

  const hasLeaves = branches.some((b) => b.kids.length > 0);
  const ext = H_GAP + BRANCH_W + (hasLeaves ? H_GAP + LEAF_W : 0);
  const W = ROOT_W + 2 * ext;
  const cx = W / 2;
  const nodes: LNode[] = [{
    key: 'root', kind: 'pill', x: cx - ROOT_W / 2, y: (H - rootH) / 2, w: ROOT_W, h: rootH, text: rootText,
    color: ROOT_COLOR, fontSize: TITLE_FONT, level: 0,
  }];
  const edges: LEdge[] = [];
  const xBranch = (side: 'R' | 'L'): number => (side === 'R' ? cx + ROOT_W / 2 + H_GAP : cx - ROOT_W / 2 - H_GAP - BRANCH_W);
  const xLeaf = (side: 'R' | 'L'): number => (side === 'R'
    ? cx + ROOT_W / 2 + 2 * H_GAP + BRANCH_W
    : cx - ROOT_W / 2 - 2 * H_GAP - BRANCH_W - LEAF_W);
  for (const [side, ns] of [['R', right], ['L', left]] as const) {
    for (const b of ns) {
      nodes.push({ key: b.key, kind: 'pill', x: xBranch(side), y: b.y, w: b.w, h: b.h, text: b.text, color: b.color, fontSize: CANVAS_FONT, level: 1, source: b.source });
      edges.push({ from: 'root', to: b.key, route: 'curve', color: b.color });
      for (const k of b.kids) {
        nodes.push({ key: k.key, kind: 'pill', x: xLeaf(side), y: k.y, w: k.w, h: k.h, text: k.text, color: k.color, fontSize: CANVAS_FONT, level: 2, source: k.source });
        edges.push({ from: b.key, to: k.key, route: 'curve', color: k.color });
      }
    }
  }
  return { layout: 'mindmap', nodes, edges, w: W, h: H, fits: W <= box.w && H <= box.h, truncated: 0 };
}

interface Step {
  key: string;
  text: string;
  color: string;
  source?: CanvasSource;
}

/** A row-wise sequence: flow (snake with arrows) and timeline (row with a spine). */
function layoutSequence(layout: CanvasLayout, steps: Step[], box: Size, rtl: boolean, w0: number, arrows: boolean): Layout {
  const COL_GAP = 64;
  const ROW_GAP = 72;
  const cols = Math.max(1, Math.min(4, steps.length, Math.floor((box.w + COL_GAP) / (w0 + COL_GAP))));
  const rows: Step[][] = [];
  for (let i = 0; i < steps.length; i += cols) rows.push(steps.slice(i, i + cols));
  const rowH = rows.map((r) => Math.max(...r.map((s) => textHeight(s.text, w0, CANVAS_FONT))));
  const nodes: LNode[] = [];
  let y = 0;
  rows.forEach((r, ri) => {
    r.forEach((s, j) => {
      const col = rtl ? cols - 1 - j : j;
      const h = textHeight(s.text, w0, CANVAS_FONT);
      nodes.push({ key: s.key, kind: 'sticky', x: col * (w0 + COL_GAP), y, w: w0, h, text: s.text, color: s.color, fontSize: CANVAS_FONT, level: 1, source: s.source });
    });
    y += rowH[ri] + ROW_GAP;
  });
  let H = y - ROW_GAP;
  const W = cols * w0 + COL_GAP * (cols - 1);
  const edges: LEdge[] = [];
  if (arrows) {
    for (let i = 0; i + 1 < steps.length; i++) edges.push({ from: steps[i].key, to: steps[i + 1].key, route: 'orth', color: LINE_COLOR });
  } else if (steps.length > 0) {
    nodes.push({ key: 'spine', kind: 'divider', x: 0, y: H + 40, w: W, h: 8, text: '', color: LINE_COLOR, fontSize: CANVAS_FONT, level: 0 });
    H = H + 40 + 8;
  }
  return { layout, nodes, edges, w: W, h: H, fits: W <= box.w && H <= box.h, truncated: 0 };
}

function layoutConcept(spec: CanvasSpec, box: Size): Layout {
  const W0 = 260;
  const COL_GAP = 96;
  const ROW_GAP = 84;
  const items = spec.items.slice(0, CANVAS_LIMITS.concept);
  const cols = Math.max(1, Math.min(3, items.length, Math.floor((box.w + COL_GAP) / (W0 + COL_GAP))));
  const rows = Math.ceil(items.length / cols);
  const nodes: LNode[] = [];
  const rowH: number[] = [];
  items.forEach((t, i) => {
    const r = Math.floor(i / cols);
    const h = textHeight(t.text, W0, CANVAS_FONT);
    rowH[r] = Math.max(rowH[r] ?? 0, h);
  });
  const rowY: number[] = [];
  let acc = 0;
  for (let r = 0; r < rows; r++) {
    rowY[r] = acc;
    acc += rowH[r] + ROW_GAP;
  }
  items.forEach((t, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    nodes.push({
      key: `c${i}`, kind: 'pill', x: c * (W0 + COL_GAP), y: rowY[r], w: W0, h: textHeight(t.text, W0, CANVAS_FONT),
      text: t.text, color: BRANCH_COLORS[i % BRANCH_COLORS.length], fontSize: CANVAS_FONT, level: 1, source: t.source,
    });
  });
  const edges: LEdge[] = spec.links
    .filter((l) => l.from < items.length && l.to < items.length)
    .map((l) => ({ from: `c${l.from}`, to: `c${l.to}`, ...(l.label ? { label: l.label } : {}), route: 'curve' as const, color: LINE_COLOR }));
  const W = cols * W0 + COL_GAP * (cols - 1);
  const H = Math.max(0, acc - ROW_GAP);
  return { layout: 'concept', nodes, edges, w: W, h: H, fits: W <= box.w && H <= box.h, truncated: 0 };
}

/** Free sticky grid, or one frame holding every note (frame layout). */
function layoutNotes(layout: CanvasLayout, notes: Note[], box: Size, rtl: boolean, title?: string): Layout {
  if (layout === 'frame') {
    const pk = packNotes(notes, box.w - 2 * FRAME_PAD, box.h - FRAME_TITLE_H - 2 * FRAME_PAD, rtl);
    const w = Math.min(box.w, Math.max(pk.w + 2 * FRAME_PAD, 420));
    const fb = frameBlock(notes, w, box.h, rtl);
    const nodes: LNode[] = [{
      key: 'frame0', kind: 'frame', x: 0, y: 0, w: fb.w, h: fb.h, text: title ?? '', color: FRAME_BG[0], fontSize: TITLE_FONT, level: 0,
    }];
    for (const p of fb.kids) {
      nodes.push({ key: p.note.key, kind: 'sticky', x: p.x, y: p.y, w: p.w, h: p.h, text: p.note.text, color: p.note.color, fontSize: CANVAS_FONT, level: 1, parent: 'frame0', source: p.note.source });
    }
    return { layout, nodes, edges: [], w: fb.w, h: fb.h, fits: fb.w <= box.w && fb.h <= box.h, truncated: fb.truncated };
  }
  const pk = packNotes(notes, box.w, box.h, rtl);
  const nodes: LNode[] = pk.placed.map((p) => ({
    key: p.note.key, kind: 'sticky' as const, x: p.x, y: p.y, w: p.w, h: p.h, text: p.note.text, color: p.note.color, fontSize: CANVAS_FONT, level: 1, source: p.note.source,
  }));
  return { layout, nodes, edges: [], w: pk.w, h: pk.h, fits: pk.w <= box.w && pk.h <= box.h, truncated: pk.truncated };
}

function stepsOf(items: CanvasTree[], prefix: string): Step[] {
  return items.map((t, i) => ({ key: `${prefix}${i}`, text: flatText(t), color: colorAt(i), source: t.source }));
}

function groupsOf(items: CanvasTree[], max: number): Group[] {
  return items.slice(0, max).map((it, gi) => ({
    title: it.text,
    notes: it.children.map((c, ni) => ({
      key: `g${gi}n${ni}`, text: flatText(c), color: colorAt(gi), source: c.source ?? it.source,
    })),
  }));
}

function flattenNotes(items: CanvasTree[]): Note[] {
  const out: Note[] = [];
  const walk = (t: CanvasTree, color: string, key: string): void => {
    out.push({ key, text: t.text, color, source: t.source });
    t.children.forEach((c, j) => walk(c, color, `${key}-${j}`));
  };
  items.forEach((t, i) => walk(t, colorAt(i), `n${i}`));
  return out;
}

/** Lays out a spec in a box. Positions are relative to the box's top-left corner. */
export function layoutSpec(spec: CanvasSpec, box: Size, opts: LayoutOptions): Layout {
  const rtl = opts.rtl;
  const hasChildren = spec.items.some((i) => i.children.length > 0);
  switch (spec.layout) {
    case 'mindmap':
      return layoutMindMap(spec, box, opts);
    case 'flow':
      return layoutSequence('flow', stepsOf(spec.items.slice(0, CANVAS_LIMITS.items), 's'), box, rtl, 300, true);
    case 'timeline':
      return layoutSequence('timeline', stepsOf(spec.items.slice(0, 5), 's'), box, rtl, 240, false);
    case 'kanban': {
      const groups = groupsOf(spec.items, CANVAS_LIMITS.groups);
      return groups.length ? groupsLayout('kanban', groups, Math.min(5, groups.length), box, rtl) : emptyLayout('kanban');
    }
    case 'matrix': {
      const groups = groupsOf(spec.items, 4);
      return groups.length ? groupsLayout('matrix', groups, 2, box, rtl) : emptyLayout('matrix');
    }
    case 'cluster': {
      if (!hasChildren) return layoutNotes('stickies', flattenNotes(spec.items), box, rtl);
      const groups = groupsOf(spec.items, CANVAS_LIMITS.groups);
      return groupsLayout('cluster', groups, Math.min(3, groups.length), box, rtl);
    }
    case 'frame':
      return layoutNotes('frame', flattenNotes(spec.items), box, rtl, spec.title ?? opts.rootLabel);
    case 'concept':
      return layoutConcept(spec, box);
    case 'stickies':
    default:
      return layoutNotes('stickies', flattenNotes(spec.items), box, rtl);
  }
}

/** Drops the last unit (a leaf of the biggest branch, or the last item) so the spec can fit. */
export function dropLast(spec: CanvasSpec): CanvasSpec {
  if (spec.layout === 'mindmap') {
    let best = -1;
    spec.items.forEach((b, i) => {
      if (b.children.length && (best < 0 || b.children.length >= spec.items[best].children.length)) best = i;
    });
    if (best >= 0) {
      const items = spec.items.map((b, i) => (i === best ? { ...b, children: b.children.slice(0, -1) } : b));
      return { ...spec, items };
    }
  }
  const items = spec.items.slice(0, -1);
  const links = spec.links.filter((l) => l.from < items.length && l.to < items.length);
  return { ...spec, items, links };
}

/**
 * Lays a spec out in a box, dropping the last unit while the result does not fit.
 * `dropped` tells the caller how much of the request was left off the board.
 */
export function fitLayout(spec: CanvasSpec, box: Size, opts: LayoutOptions): { layout: Layout; dropped: number } {
  let current = spec;
  let dropped = 0;
  for (let guard = 0; guard < 80; guard++) {
    const layout = layoutSpec(current, box, opts);
    if (layout.fits || countUnits(current) <= 1) return { layout, dropped };
    current = dropLast(current);
    dropped++;
  }
  return { layout: layoutSpec(current, box, opts), dropped };
}

export { HEADING_FONT };
