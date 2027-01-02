/**
 * SVG path helpers for the motion engine: parse a path into points, measure it,
 * resample it to an even number of points, and morph one shape into another.
 *
 * Supported commands: M L H V C Q Z, absolute and relative. Anything else stops
 * the parse, so a path with an unsupported command draws only what it could read.
 * Both morph sides are resampled to the same count, so the morph keeps every
 * point moving smoothly; points are matched by arc length from each shape's start.
 */

export interface Pt { x: number; y: number }

const TOKEN = /[MmLlHhVvCcQqZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g;
const CURVE_STEPS = 14;
/** Longest path string the engine reads. Longer input is cut, never executed. */
export const MAX_PATH_CHARS = 4000;

/** Parse a path into polylines, one per subpath. Closed subpaths repeat their first point. */
export function parsePathPolys(d: string): Pt[][] {
  const tokens = (d || '').slice(0, MAX_PATH_CHARS).match(TOKEN) ?? [];
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let cmd = '';
  let i = 0;
  const isCmd = (t: string | undefined): boolean => t !== undefined && /^[A-Za-z]$/.test(t);
  const take = (n: number): number[] | null => {
    const v: number[] = [];
    for (let k = 0; k < n; k += 1) {
      const t = tokens[i];
      if (t === undefined || isCmd(t)) return null;
      v.push(parseFloat(t));
      i += 1;
    }
    return v;
  };
  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i] as string;
      i += 1;
    } else if (cmd === '') {
      break;
    }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === 'Z') {
      if (cur.length > 0) {
        cur.push({ x: cur[0]!.x, y: cur[0]!.y });
        out.push(cur);
        cur = [];
      }
      x = sx;
      y = sy;
      cmd = '';
      continue;
    }
    if (C === 'M') {
      const a = take(2);
      if (!a) break;
      x = rel ? x + a[0]! : a[0]!;
      y = rel ? y + a[1]! : a[1]!;
      if (cur.length > 1) out.push(cur);
      cur = [{ x, y }];
      sx = x;
      sy = y;
      cmd = rel ? 'l' : 'L';
      continue;
    }
    if (C === 'L' || C === 'H' || C === 'V') {
      const a = take(C === 'L' ? 2 : 1);
      if (!a) break;
      if (C === 'L') { x = rel ? x + a[0]! : a[0]!; y = rel ? y + a[1]! : a[1]!; }
      else if (C === 'H') { x = rel ? x + a[0]! : a[0]!; }
      else { y = rel ? y + a[0]! : a[0]!; }
      cur.push({ x, y });
      continue;
    }
    if (C === 'C' || C === 'Q') {
      const n = C === 'C' ? 6 : 4;
      const a = take(n);
      if (!a) break;
      const ox = rel ? x : 0;
      const oy = rel ? y : 0;
      const p1 = { x: a[0]! + ox, y: a[1]! + oy };
      const p2 = C === 'C' ? { x: a[2]! + ox, y: a[3]! + oy } : null;
      const end = C === 'C' ? { x: a[4]! + ox, y: a[5]! + oy } : { x: a[2]! + ox, y: a[3]! + oy };
      const start = { x, y };
      for (let k = 1; k <= CURVE_STEPS; k += 1) {
        const t = k / CURVE_STEPS;
        const m = 1 - t;
        let px: number;
        let py: number;
        if (p2) {
          px = m * m * m * start.x + 3 * m * m * t * p1.x + 3 * m * t * t * p2.x + t * t * t * end.x;
          py = m * m * m * start.y + 3 * m * m * t * p1.y + 3 * m * t * t * p2.y + t * t * t * end.y;
        } else {
          px = m * m * start.x + 2 * m * t * p1.x + t * t * end.x;
          py = m * m * start.y + 2 * m * t * p1.y + t * t * end.y;
        }
        cur.push({ x: px, y: py });
      }
      x = end.x;
      y = end.y;
      continue;
    }
    break; // unsupported command: stop here
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/** All subpaths joined into one polyline (used for measuring and morphing). */
export function flattenPath(d: string): Pt[] {
  const polys = parsePathPolys(d);
  const pts: Pt[] = [];
  for (const poly of polys) for (const p of poly) pts.push(p);
  return pts;
}

export function polyLength(pts: Pt[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    total += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  }
  return total;
}

/** n points spaced evenly by arc length along the polyline (n >= 2). */
export function resample(pts: Pt[], n: number): Pt[] {
  const count = Math.max(2, Math.floor(n));
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array.from({ length: count }, () => ({ x: pts[0]!.x, y: pts[0]!.y }));
  const total = polyLength(pts);
  const out: Pt[] = [];
  if (total === 0) {
    for (let i = 0; i < count; i += 1) out.push({ x: pts[0]!.x, y: pts[0]!.y });
    return out;
  }
  let seg = 0;
  let segStart = 0;
  for (let i = 0; i < count; i += 1) {
    const target = (total * i) / (count - 1);
    while (seg < pts.length - 2 && segStart + Math.hypot(pts[seg + 1]!.x - pts[seg]!.x, pts[seg + 1]!.y - pts[seg]!.y) < target) {
      segStart += Math.hypot(pts[seg + 1]!.x - pts[seg]!.x, pts[seg + 1]!.y - pts[seg]!.y);
      seg += 1;
    }
    const a = pts[seg]!;
    const b = pts[seg + 1] ?? a;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const u = len === 0 ? 0 : Math.min(1, Math.max(0, (target - segStart) / len));
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  return out;
}

/** Point at fraction u (0..1, wraps) of the polyline's length. Used for particles on a path. */
export function pointAt(pts: Pt[], cumulative: number[], total: number, u: number): Pt {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (total === 0 || pts.length === 1) return { x: pts[0]!.x, y: pts[0]!.y };
  const wrapped = ((u % 1) + 1) % 1;
  const target = wrapped * total;
  let lo = 0;
  let hi = cumulative.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid]! <= target) lo = mid;
    else hi = mid;
  }
  const a = pts[lo]!;
  const b = pts[hi]!;
  const span = (cumulative[hi] ?? 0) - (cumulative[lo] ?? 0);
  const f = span === 0 ? 0 : (target - (cumulative[lo] ?? 0)) / span;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/** Cumulative arc length at each point, for pointAt. */
export function cumulativeLengths(pts: Pt[]): number[] {
  const out = [0];
  for (let i = 1; i < pts.length; i += 1) {
    out.push(out[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  }
  return out;
}

/** Morph two point lists of the same length. t = 0 gives from, t = 1 gives to. */
export function morphPoints(from: Pt[], to: Pt[], t: number): Pt[] {
  const n = Math.min(from.length, to.length);
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const out: Pt[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = from[i]!;
    const b = to[i]!;
    out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  }
  return out;
}

/** "M x y L x y ..." string with one decimal, for an SVG path. */
export function pointsToPath(pts: Pt[], close = false): string {
  if (pts.length === 0) return '';
  const parts = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  return close ? `${parts.join(' ')} Z` : parts.join(' ');
}
