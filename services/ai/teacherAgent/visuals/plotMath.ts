/**
 * Pure maths for function plots: a safe expression reader (no eval), sampling, and
 * clipping to the plot window. A curve is split wherever it leaves the window or
 * jumps across a gap (for example tan near 90 degrees), so no false line is drawn.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface Window {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

type Fn = (x: number) => number;
type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

const FUNCS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
};

function lex(src: string): Tok[] | null {
  const body = src
    .replace(/[×·*]/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/\s+/g, '')
    .replace(/^(y|f\(x\)|f)=/i, '');
  const toks: Tok[] = [];
  let i = 0;
  while (i < body.length) {
    const c = body[i];
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(body.slice(i));
      if (!m) return null;
      toks.push({ t: 'num', v: Number(m[0]) });
      i += m[0].length;
    } else if (/[a-zA-Z]/.test(c)) {
      const m = /^[a-zA-Z]+/.exec(body.slice(i));
      if (!m) return null;
      toks.push({ t: 'id', v: m[0].toLowerCase() });
      i += m[0].length;
    } else if ('+-*/^(),|'.includes(c)) {
      toks.push({ t: 'op', v: c });
      i += 1;
    } else {
      return null;
    }
  }
  return toks;
}

/** Read a function of x such as "2x^2 - 3", "sin(x)" or "sqrt(x)". Returns null when it cannot be read. */
export function parseFunction(src: string): Fn | null {
  const toks = lex(String(src ?? ''));
  if (!toks || toks.length === 0 || toks.length > 120) return null;
  let p = 0;
  let ok = true;
  const isOp = (v: string): boolean => {
    const t = toks[p];
    return !!t && t.t === 'op' && t.v === v;
  };
  const startsPrimary = (): boolean => {
    const t = toks[p];
    return !!t && (t.t === 'num' || t.t === 'id' || (t.t === 'op' && (t.v === '(' || t.v === '|')));
  };
  const fail = (): Fn => {
    ok = false;
    return () => NaN;
  };
  function primary(): Fn {
    const t = toks[p];
    if (!t) return fail();
    if (t.t === 'num') {
      p += 1;
      const v = t.v;
      return () => v;
    }
    if (t.t === 'id') {
      p += 1;
      if (t.v === 'x') return (x) => x;
      if (t.v === 'pi') return () => Math.PI;
      if (t.v === 'e') return () => Math.E;
      const f = FUNCS[t.v];
      if (f && isOp('(')) {
        p += 1;
        const arg = expr();
        if (!isOp(')')) return fail();
        p += 1;
        return (x) => f(arg(x));
      }
      return fail();
    }
    if (isOp('(')) {
      p += 1;
      const inner = expr();
      if (!isOp(')')) return fail();
      p += 1;
      return inner;
    }
    if (isOp('|')) {
      p += 1;
      const inner = expr();
      if (!isOp('|')) return fail();
      p += 1;
      return (x) => Math.abs(inner(x));
    }
    return fail();
  }
  function power(): Fn {
    const base = primary();
    if (isOp('^')) {
      p += 1;
      const ex = unary();
      return (x) => Math.pow(base(x), ex(x));
    }
    return base;
  }
  function unary(): Fn {
    if (isOp('-')) {
      p += 1;
      const u = unary();
      return (x) => -u(x);
    }
    if (isOp('+')) {
      p += 1;
      return unary();
    }
    return power();
  }
  function term(): Fn {
    let left = unary();
    for (;;) {
      if (isOp('*')) {
        p += 1;
        const l = left;
        const r = unary();
        left = (x) => l(x) * r(x);
      } else if (isOp('/')) {
        p += 1;
        const l = left;
        const r = unary();
        left = (x) => l(x) / r(x);
      } else if (startsPrimary()) {
        const l = left;
        const r = unary();
        left = (x) => l(x) * r(x);
      } else {
        break;
      }
    }
    return left;
  }
  function expr(): Fn {
    let left = term();
    for (;;) {
      if (isOp('+')) {
        p += 1;
        const l = left;
        const r = term();
        left = (x) => l(x) + r(x);
      } else if (isOp('-')) {
        p += 1;
        const l = left;
        const r = term();
        left = (x) => l(x) - r(x);
      } else {
        break;
      }
    }
    return left;
  }
  const f = expr();
  if (!ok || p !== toks.length) return null;
  return (x: number) => {
    const v = f(x);
    return Number.isFinite(v) ? v : NaN;
  };
}

/** Liang-Barsky: the part of segment p-q inside the window, or null when none of it is. */
export function clipSegment(p: Pt, q: Pt, w: Window): [Pt, Pt] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const edges: Array<[number, number]> = [
    [-dx, p.x - w.x0],
    [dx, w.x1 - p.x],
    [-dy, p.y - w.y0],
    [dy, w.y1 - p.y],
  ];
  for (const [pp, qq] of edges) {
    if (pp === 0) {
      if (qq < 0) return null;
      continue;
    }
    const t = qq / pp;
    if (pp < 0) {
      if (t > t1) return null;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return null;
      if (t < t1) t1 = t;
    }
  }
  return [
    { x: p.x + t0 * dx, y: p.y + t0 * dy },
    { x: p.x + t1 * dx, y: p.y + t1 * dy },
  ];
}

/** Sample f over [x0, x1] and return the visible polylines, clipped to the window. */
export function plotPolylines(f: Fn, w: Window, samples = 360): Pt[][] {
  const pts: Array<Pt | null> = [];
  for (let i = 0; i <= samples; i += 1) {
    const x = w.x0 + ((w.x1 - w.x0) * i) / samples;
    const y = f(x);
    pts.push(Number.isFinite(y) ? { x, y } : null);
  }
  const lines: Pt[][] = [];
  let cur: Pt[] = [];
  const flush = (): void => {
    if (cur.length > 1) lines.push(cur);
    cur = [];
  };
  const span = w.y1 - w.y0;
  for (let i = 1; i < pts.length; i += 1) {
    const p = pts[i - 1];
    const q = pts[i];
    if (!p || !q) { flush(); continue; }
    if (Math.abs(q.y - p.y) > 2 * span) { flush(); continue; }
    const c = clipSegment(p, q, w);
    if (!c) { flush(); continue; }
    const [a, b] = c;
    const last = cur[cur.length - 1];
    if (!last || Math.abs(last.x - a.x) > 1e-9 || Math.abs(last.y - a.y) > 1e-9) {
      flush();
      cur = [a];
    }
    cur.push(b);
  }
  flush();
  return lines;
}

/** A round tick step (1, 2, 2.5, 5 or 10 times a power of ten) for about `ticks` divisions. */
export function niceStep(span: number, ticks = 6): number {
  const raw = span / ticks;
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nf * p;
}

/** Tick values from lo to hi (inclusive, rounded to the step). */
export function ticksBetween(lo: number, hi: number, step: number): number[] {
  const out: number[] = [];
  const start = Math.ceil(lo / step - 1e-9);
  const end = Math.floor(hi / step + 1e-9);
  for (let k = start; k <= end && out.length < 60; k += 1) out.push(Number((k * step).toFixed(10)));
  return out;
}
