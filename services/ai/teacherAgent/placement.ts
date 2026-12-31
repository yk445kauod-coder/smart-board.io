/**
 * Relative addressing for the AI Teacher. Instead of raw pixels the model may say
 * "right of the title", "below the diagram", "between A and B" or "grid 2 x 3, cell 4".
 * The board turns that into a rectangle that is inside the slide and does not collide
 * with anything. Pure functions: the caller passes plain targets, so this file has no
 * dependency on the executor.
 */
import { collides, PLACE_GAP, SLIDE_H, SLIDE_MARGIN, SLIDE_REGIONS, SLIDE_W, clampRect, regionRect, type Rect, type RegionName } from './layout';

export interface PlaceTarget {
  id: string;
  label?: string;
  rect: Rect;
}

export const ALIGN_VALUES = ['left', 'center', 'right', 'top', 'middle', 'bottom'] as const;
export type AlignValue = (typeof ALIGN_VALUES)[number];

/** The relative placement the model can ask for. Every field is optional; the first one present wins in this order. */
export interface AtSpec {
  right_of?: string;
  left_of?: string;
  below?: string;
  above?: string;
  inside?: string;
  between?: [string, string];
  near?: string;
  anchor?: string;
  grid?: { cols: number; rows?: number; row: number; col: number; region?: RegionName };
  align?: AlignValue;
}

export interface ResolvedAt {
  rect: Rect | null;
  /** Why this spot was picked, or why it could not be placed. Goes into the per-action result. */
  why: string;
}

export const AT_KEYS = ['right_of', 'left_of', 'below', 'above', 'inside', 'between', 'near', 'anchor', 'grid', 'align'] as const;

/* ---------- id resolution (near-miss ids) ---------- */

/** Normalise a name for comparison: case, spaces, punctuation, Arabic diacritics and common letter variants. */
export function normalizeName(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[ً-ٰٟـ]/g, '') // harakat and tatweel
    .replace(/[أإآ]/g, 'ا') // alef variants
    .replace(/ى/g, 'ي') // alef maksura to ya
    .replace(/ة/g, 'ه') // ta marbuta to ha
    .toLowerCase()
    .replace(/[\s_\-.:/\\'"`]+/g, '');
}

/** Optimal string alignment distance: insert, delete, replace and swap of two neighbours each cost 1. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const width = b.length + 1;
  const d = new Array<number>((a.length + 1) * width).fill(0);
  const at = (i: number, j: number): number => d[i * width + j] ?? 0;
  const set = (i: number, j: number, v: number): void => {
    d[i * width + j] = v;
  };
  for (let i = 0; i <= a.length; i += 1) set(i, 0, i);
  for (let j = 0; j <= b.length; j += 1) set(0, j, j);
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, at(i - 2, j - 2) + 1);
      set(i, j, best);
    }
  }
  return at(a.length, b.length);
}

export interface IdMatch {
  id: string;
  how: 'exact' | 'normalized' | 'label' | 'close';
}

/**
 * Find the element a reference means. Order: exact id, then the same id after normalising
 * (case, spaces, Arabic letter forms), then an exact label, then the closest id or label
 * within a small edit distance. Returns null when nothing is close enough.
 */
export function resolveId(ref: string, targets: PlaceTarget[]): IdMatch | null {
  const raw = String(ref ?? '').trim();
  if (!raw) return null;
  const exact = targets.find((t) => t.id === raw);
  if (exact) return { id: exact.id, how: 'exact' };
  const want = normalizeName(raw);
  if (!want) return null;
  const byId = targets.find((t) => normalizeName(t.id) === want);
  if (byId) return { id: byId.id, how: 'normalized' };
  const byLabel = targets.find((t) => t.label && normalizeName(t.label) === want);
  if (byLabel) return { id: byLabel.id, how: 'label' };
  let best: { id: string; dist: number } | null = null;
  for (const t of targets) {
    const candidates = [normalizeName(t.id), t.label ? normalizeName(t.label) : ''].filter(Boolean);
    for (const c of candidates) {
      const limit = Math.max(1, Math.floor(Math.max(want.length, c.length) / 4));
      const dist = editDistance(want, c);
      if (dist <= limit && (!best || dist < best.dist)) best = { id: t.id, dist };
    }
  }
  return best ? { id: best.id, how: 'close' } : null;
}

/* ---------- geometry helpers ---------- */

const rectRight = (r: Rect): number => r.x + r.w;
const rectBottom = (r: Rect): number => r.y + r.h;
const centreOf = (r: Rect): { x: number; y: number } => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Free spot closest to a wanted top-left corner, searched inside `bounds`. Deterministic. */
export function nearestFree(occupied: Rect[], w: number, h: number, want: { x: number; y: number }, bounds: Rect): Rect | null {
  const step = 20;
  const minX = bounds.x;
  const minY = bounds.y;
  const maxX = bounds.x + bounds.w - w;
  const maxY = bounds.y + bounds.h - h;
  if (maxX < minX || maxY < minY) return null;
  let best: Rect | null = null;
  let bestD = Infinity;
  const consider = (x: number, y: number): void => {
    const rect = { x, y, w, h };
    if (occupied.some((o) => collides(rect, o))) return;
    const d = Math.hypot(x - want.x, y - want.y);
    if (d < bestD || (d === bestD && best && (y < best.y || (y === best.y && x < best.x)))) {
      best = rect;
      bestD = d;
    }
  };
  for (let y = minY; y <= maxY + 0.5; y += step) {
    for (let x = minX; x <= maxX + 0.5; x += step) consider(x, y);
  }
  // Exact edges next to each occupied box, so a snug fit is found.
  for (const o of occupied) {
    for (const [x, y] of [[rectRight(o) + PLACE_GAP, o.y], [o.x, rectBottom(o) + PLACE_GAP], [o.x - w - PLACE_GAP, o.y], [o.x, o.y - h - PLACE_GAP]] as Array<[number, number]>) {
      if (x >= minX && x <= maxX && y >= minY && y <= maxY) consider(x, y);
    }
  }
  return best;
}

/** The slide, minus the margins, used when a relative spot is not given a region. */
const FULL = SLIDE_REGIONS.full;

/**
 * Place a w x h box relative to a target rectangle: right of it (left of it in Arabic pages
 * when `rtl`), below it, above it, or centred inside it.
 */
function relativeTo(kind: 'right_of' | 'left_of' | 'below' | 'above' | 'inside', target: Rect, w: number, h: number, rtl: boolean): { x: number; y: number } {
  if (kind === 'inside') {
    const c = centreOf(target);
    return { x: c.x - w / 2, y: c.y - h / 2 };
  }
  if (kind === 'below') return { x: target.x, y: rectBottom(target) + PLACE_GAP };
  if (kind === 'above') return { x: target.x, y: target.y - h - PLACE_GAP };
  if (kind === 'right_of') {
    return rtl ? { x: target.x - w - PLACE_GAP, y: target.y } : { x: rectRight(target) + PLACE_GAP, y: target.y };
  }
  return rtl ? { x: rectRight(target) + PLACE_GAP, y: target.y } : { x: target.x - w - PLACE_GAP, y: target.y };
}

/** Anchor names the model may use: slide edges and centre, and named regions. */
export function anchorPoint(name: string): { x: number; y: number } | null {
  const key = normalizeName(String(name).trim().toLowerCase().replace(/^(slide|region)\./, ''));
  if (key === 'top') return { x: SLIDE_W / 2, y: SLIDE_MARGIN };
  if (key === 'bottom') return { x: SLIDE_W / 2, y: SLIDE_H - SLIDE_MARGIN };
  if (key === 'left') return { x: SLIDE_MARGIN, y: SLIDE_H / 2 };
  if (key === 'right') return { x: SLIDE_W - SLIDE_MARGIN, y: SLIDE_H / 2 };
  if (key === 'center' || key === 'centre') return { x: SLIDE_W / 2, y: SLIDE_H / 2 };
  const region = (Object.keys(SLIDE_REGIONS) as Array<keyof typeof SLIDE_REGIONS>).find((r) => normalizeName(r) === key);
  if (region) return centreOf(SLIDE_REGIONS[region]);
  return null;
}

/* ---------- the main entry ---------- */

export interface ResolveAtOptions {
  targets: PlaceTarget[];
  occupied: Rect[];
  size: { w: number; h: number };
  rtl: boolean;
  /** Region to search when the spec does not give a spot; defaults to the whole slide. */
  fallbackRegion?: RegionName;
}

/**
 * Turn a relative spec into a rectangle. Unknown references are matched with resolveId;
 * when nothing matches, the spec is ignored and the box goes to the fallback region.
 * A spot that collides is moved to the nearest free spot, never placed on top of an element.
 */
export function resolveAt(spec: AtSpec | undefined, options: ResolveAtOptions): ResolvedAt {
  const { targets, occupied, size, rtl } = options;
  const w = Math.min(Math.max(1, size.w), SLIDE_W - 2 * SLIDE_MARGIN);
  const h = Math.min(Math.max(1, size.h), SLIDE_H - 2 * SLIDE_MARGIN);
  const bounds = regionRect(options.fallbackRegion ?? 'full', occupied);
  const fallback = (why: string): ResolvedAt => {
    const free = nearestFree(occupied, w, h, { x: bounds.x, y: bounds.y }, bounds) ?? nearestFree(occupied, w, h, { x: FULL.x, y: FULL.y }, FULL);
    return { rect: free, why: free ? why : `${why}; no free space` };
  };
  if (!spec) return fallback('no place given');

  const relKinds = ['right_of', 'left_of', 'below', 'above', 'inside', 'near'] as const;
  for (const kind of relKinds) {
    const ref = spec[kind];
    if (typeof ref !== 'string') continue;
    const hit = resolveId(ref, targets);
    if (!hit) return fallback(`${kind} "${ref}" not found`);
    const target = targets.find((t) => t.id === hit.id)?.rect;
    if (!target) return fallback(`${kind} "${ref}" not found`);
    const near = kind === 'near';
    const want = near ? { x: target.x + target.w + PLACE_GAP, y: target.y } : relativeTo(kind, target, w, h, rtl);
    const placed = clampRect({ ...want, w, h });
    if (!occupied.some((o) => collides(placed, o))) return { rect: placed, why: `${kind} ${hit.id}` };
    const free = nearestFree(occupied, w, h, want, FULL);
    return { rect: free, why: free ? `${kind} ${hit.id}, moved to free space` : `${kind} ${hit.id}; no free space` };
  }

  if (Array.isArray(spec.between) && spec.between.length === 2) {
    const a = resolveId(spec.between[0], targets);
    const b = resolveId(spec.between[1], targets);
    const ra = a ? targets.find((t) => t.id === a.id)?.rect : undefined;
    const rb = b ? targets.find((t) => t.id === b.id)?.rect : undefined;
    if (!ra || !rb) return fallback('between: one side not found');
    const gapX = Math.max(ra.x, rb.x) - Math.min(rectRight(ra), rectRight(rb));
    let want: { x: number; y: number };
    if (gapX >= w + 2 * PLACE_GAP) {
      const leftEdge = Math.min(rectRight(ra), rectRight(rb));
      const rightEdge = Math.max(ra.x, rb.x);
      want = { x: leftEdge + (rightEdge - leftEdge - w) / 2, y: Math.min(ra.y, rb.y) };
    } else {
      const top = Math.min(rectBottom(ra), rectBottom(rb));
      const bottom = Math.max(ra.y, rb.y);
      want = { x: Math.min(ra.x, rb.x), y: top + Math.max(0, (bottom - top - h) / 2) };
    }
    const placed = clampRect({ ...want, w, h });
    if (!occupied.some((o) => collides(placed, o))) return { rect: placed, why: 'between two elements' };
    const free = nearestFree(occupied, w, h, want, FULL);
    return { rect: free, why: free ? 'between, moved to free space' : 'between; no free space' };
  }

  if (typeof spec.anchor === 'string') {
    const point = anchorPoint(spec.anchor);
    if (!point) return fallback(`anchor "${spec.anchor}" not known`);
    const want = { x: point.x - w / 2, y: point.y - h / 2 };
    const placed = clampRect({ ...want, w, h });
    if (!occupied.some((o) => collides(placed, o))) return { rect: placed, why: `anchor ${spec.anchor}` };
    const free = nearestFree(occupied, w, h, want, FULL);
    return { rect: free, why: free ? `anchor ${spec.anchor}, moved to free space` : `anchor ${spec.anchor}; no free space` };
  }

  if (spec.grid) {
    const cols = Math.max(1, Math.min(6, Math.floor(spec.grid.cols)));
    const rows = Math.max(1, Math.min(6, Math.floor(spec.grid.rows ?? 2)));
    const region = regionRect(spec.grid.region ?? 'full', occupied);
    const cellW = region.w / cols;
    const cellH = region.h / rows;
    const col = Math.min(cols - 1, Math.max(0, Math.floor(spec.grid.col)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(spec.grid.row)));
    const colIndex = rtl ? cols - 1 - col : col;
    const want = { x: region.x + colIndex * cellW + (cellW - w) / 2, y: region.y + row * cellH + (cellH - h) / 2 };
    const placed = clampRect({ ...want, w, h });
    if (!occupied.some((o) => collides(placed, o))) return { rect: placed, why: `grid cell ${row + 1},${col + 1}` };
    const free = nearestFree(occupied, w, h, want, region);
    return { rect: free, why: free ? `grid cell ${row + 1},${col + 1}, moved to free space` : 'grid cell full' };
  }

  return fallback('no place given');
}

/** Align a box's edge or centre with a target element's, keeping its own size. Returns the moved top-left corner. */
export function alignedTo(target: Rect, mine: Rect, axis: AlignValue): { x: number; y: number } {
  const c = centreOf(target);
  switch (axis) {
    case 'left': return { x: target.x, y: mine.y };
    case 'right': return { x: rectRight(target) - mine.w, y: mine.y };
    case 'center': return { x: c.x - mine.w / 2, y: mine.y };
    case 'top': return { x: mine.x, y: target.y };
    case 'bottom': return { x: mine.x, y: rectBottom(target) - mine.h };
    default: return { x: mine.x, y: c.y - mine.h / 2 };
  }
}
