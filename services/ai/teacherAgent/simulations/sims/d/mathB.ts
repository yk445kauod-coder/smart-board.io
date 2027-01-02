import { fitLegend } from './layout';
import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { K, arrow, card, clamp, dot, fmt, iso, label, legend, normCdf, plot, ro, seg, strokeFn, tr } from './kit';
import { flag, num, rng } from '../util';

// Statistics and geometry: law of large numbers, normal curve, Galton board, vector addition,
// Mandelbrot zoom, 2D transformations, and a 3D rectangular prism.

const DEG = Math.PI / 180;

/* ---------- law of large numbers ---------- */
interface LLN extends SimModel {
  n: number;
  hits: number;
  acc: number;
  rate: number;
  p: number;
  rnd: () => number;
  pts: number[][];
  nextN: number;
}

function llnCreate(prm: Params): SimModel {
  const mode = Math.round(clamp(num(prm, 'mode', 0), 0, 1));
  const m: LLN = {
    n: 0,
    hits: 0,
    acc: 0,
    rate: clamp(num(prm, 'rate', 30), 1, 200),
    p: mode === 1 ? 1 / 6 : 0.5,
    rnd: rng(7),
    pts: [],
    nextN: 1,
    step(dt: number) {
      m.acc += clamp(dt, 0, 0.1) * m.rate;
      while (m.acc >= 1) {
        m.acc -= 1;
        m.n += 1;
        if (m.rnd() < m.p) m.hits += 1;
        if (m.n >= m.nextN) {
          // Log-spaced samples keep the history short even after many trials.
          m.pts.push([Math.log10(m.n), m.hits / m.n]);
          m.nextN = Math.max(m.n + 1, Math.floor(m.n * 1.05));
          if (m.pts.length > 800) m.pts.shift();
        }
      }
    },
    readouts() {
      return [
        ro('n', 'عدد المحاولات', 'Trials', m.n, '', 0),
        ro('frac', 'النسبة المتحققة حتى الآن', 'Observed share so far', m.n ? m.hits / m.n : 0, '', 3),
        ro('p', 'الاحتمال النظري', 'Theoretical probability', m.p, '', 3),
        ro('diff', 'الفرق بين النسبتين', 'Difference', m.n ? Math.abs(m.hits / m.n - m.p) : 0, '', 3),
      ];
    },
  };
  return m;
}

function llnDraw(d: DrawCtx, model: SimModel, prm: Params): void {
  const m = model as LLN;
  const { ctx, w, h } = d;
  card(d, tr(d, 'قانون الأعداد الكبيرة', 'Law of large numbers'));
  const mode = Math.round(clamp(num(prm, 'mode', 0), 0, 1));
  const xMax = Math.max(1, Math.log10(Math.max(10, m.n)));
  const pl = plot(ctx, [58, 78, w - 26, h - 70], [0, xMax], [0, 1], tr(d, 'عدد المحاولات (لوغاريتمي: 10^س)', 'Trials (log scale: 10^x)'), tr(d, 'النسبة', 'Share'));
  seg(ctx, [[pl.x0, pl.Y(m.p)], [pl.x1, pl.Y(m.p)]], K.red, 2, [6, 4]);
  if (m.pts.length > 1) seg(ctx, m.pts.map((s) => [pl.X(s[0] ?? 0), pl.Y(s[1] ?? 0)]), K.blue, 2.5);
  const mid = pl.x0 + (pl.x1 - pl.x0) / 2;
  fitLegend(ctx, pl.x0 + 6, h - 16, K.blue, tr(d, 'النسبة المتحققة', 'Observed share'), false, pl.x0, mid - 4);
  fitLegend(ctx, mid + 6, h - 16, K.red, tr(d, 'الاحتمال النظري', 'Theoretical'), false, mid, pl.x1);
  label(ctx, mode === 1 ? tr(d, 'رمي نرد: هل تظهر الستة؟', 'Rolling a die: does a six come up?') : tr(d, 'رمي عملة: هل تظهر الصورة؟', 'Flipping a coin: does heads come up?'), w / 2, 50, { size: 13, weight: 700, align: 'center' });
}

export const lawOfLargeNumbers = {
  animated: true,
  create: llnCreate,
  draw: llnDraw,
} satisfies SimModule;

/* ---------- normal distribution ---------- */
function ndParams(p: Params) {
  const a = clamp(num(p, 'lo', -1), -4, 4);
  const b = clamp(num(p, 'hi', 1), -4, 4);
  return {
    mu: clamp(num(p, 'mu', 0), -5, 5),
    sigma: clamp(num(p, 'sigma', 1), 0.5, 3),
    lo: Math.min(a, b),
    hi: Math.max(a, b),
  };
}

function ndCreate(p: Params): SimModel {
  const q = ndParams(p);
  const prob = normCdf((q.hi - q.mu) / q.sigma) - normCdf((q.lo - q.mu) / q.sigma);
  return {
    step() {},
    readouts() {
      return [
        ro('prob', 'الاحتمال بين الحدين', 'Probability between the bounds', prob * 100, '%', 1),
        ro('zlo', 'قيمة z للحد الأدنى', 'z-score of the lower bound', (q.lo - q.mu) / q.sigma, '', 2),
        ro('zhi', 'قيمة z للحد الأعلى', 'z-score of the upper bound', (q.hi - q.mu) / q.sigma, '', 2),
        ro('mean', 'المتوسط μ', 'Mean μ', q.mu, '', 1),
      ];
    },
  };
}

function ndDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'المنحنى الطبيعي والاحتمال', 'Normal curve and probability'));
  const q = ndParams(prm);
  const f = (x: number) => Math.exp(-0.5 * ((x - q.mu) / q.sigma) ** 2) / (q.sigma * Math.sqrt(2 * Math.PI));
  const pl = plot(ctx, [58, 78, w - 26, h - 70], [-6, 6], [0, 1], tr(d, 'القيمة x', 'Value x'), tr(d, 'الكثافة', 'Density'));
  const N = 120;
  ctx.beginPath();
  ctx.moveTo(pl.X(q.lo), pl.Y(0));
  for (let i = 0; i <= N; i++) {
    const x = q.lo + ((q.hi - q.lo) * i) / N;
    ctx.lineTo(pl.X(x), pl.Y(f(x)));
  }
  ctx.lineTo(pl.X(q.hi), pl.Y(0));
  ctx.closePath();
  ctx.fillStyle = 'rgba(37,99,235,0.35)';
  ctx.fill();
  strokeFn(ctx, pl, f, -6, 6, 0, 1, K.violet, 3);
  seg(ctx, [[pl.X(q.mu), pl.Y(0)], [pl.X(q.mu), pl.Y(1)]], K.faint, 1.2, [3, 3]);
  const prob = normCdf((q.hi - q.mu) / q.sigma) - normCdf((q.lo - q.mu) / q.sigma);
  label(ctx, `${fmt(prob * 100, 1)}%`, (pl.X(q.lo) + pl.X(q.hi)) / 2, pl.Y(f(q.mu)) - 10, { size: 14, weight: 800, color: K.blue, align: 'center' });
  label(ctx, tr(d, `بين ${fmt(q.lo, 1)} و ${fmt(q.hi, 1)}`, `Between ${fmt(q.lo, 1)} and ${fmt(q.hi, 1)}`), w / 2, 50, { size: 13, weight: 700, align: 'center' });
}

export const normalDistribution = {
  animated: false,
  create: ndCreate,
  draw: ndDraw,
} satisfies SimModule;

/* ---------- Galton board ---------- */
const FALL = 0.18;

interface Ball {
  age: number;
  bits: number[];
}

interface GB extends SimModel {
  rows: number;
  rate: number;
  acc: number;
  rnd: () => number;
  balls: Ball[];
  bins: number[];
  total: number;
}

function gbRows(p: Params): number {
  return Math.round(clamp(num(p, 'rows', 8), 4, 12));
}

function gbCreate(p: Params): SimModel {
  const rows = gbRows(p);
  const m: GB = {
    rows,
    rate: clamp(num(p, 'rate', 12), 2, 40),
    acc: 0,
    rnd: rng(11),
    balls: [],
    bins: new Array<number>(rows + 1).fill(0),
    total: 0,
    step(dt: number) {
      const dts = clamp(dt, 0, 0.1);
      m.acc += dts * m.rate;
      while (m.acc >= 1) {
        m.acc -= 1;
        const bits: number[] = [];
        for (let r = 0; r < rows; r++) bits.push(m.rnd() < 0.5 ? 1 : 0);
        m.balls.push({ age: 0, bits });
      }
      const keep: Ball[] = [];
      for (const b of m.balls) {
        b.age += dts;
        if (b.age >= rows * FALL) {
          const k = b.bits.reduce((acc, v) => acc + v, 0);
          m.bins[k] = (m.bins[k] ?? 0) + 1;
          m.total += 1;
        } else {
          keep.push(b);
        }
      }
      m.balls = keep;
    },
    readouts() {
      const mid = Math.floor(rows / 2);
      return [
        ro('landed', 'عدد الكرات التي وصلت للقاع', 'Balls landed at the bottom', m.total, '', 0),
        ro('mid', 'نسبة الخانة الوسطى', 'Share in the middle bin', m.total ? ((m.bins[mid] ?? 0) / m.total) * 100 : 0, '%', 1),
        ro('rows', 'عدد صفوف المسامير', 'Rows of pegs', rows, '', 0),
      ];
    },
  };
  return m;
}

function gbDraw(d: DrawCtx, model: SimModel): void {
  const m = model as GB;
  const { ctx, w, h } = d;
  card(d, tr(d, 'لوحة جالتون: الكرات والتوزيع', 'Galton board: balls and the distribution'));
  const R = m.rows;
  const pegTop = 70;
  const pegBottom = h * 0.62;
  const rowH = (pegBottom - pegTop) / R;
  const spacing = Math.min((w * 0.8) / (R + 1), 40);
  const cx0 = w / 2;
  for (let r = 0; r < R; r++) {
    for (let j = 0; j <= r; j++) dot(ctx, cx0 + (j - r / 2) * spacing, pegTop + r * rowH, 3, K.ink);
  }
  const maxCount = Math.max(1, ...m.bins);
  const binBase = h - 40;
  const maxBarH = binBase - (pegBottom + 16);
  for (let b = 0; b <= R; b++) {
    const c = m.bins[b] ?? 0;
    const bh = (maxBarH * c) / maxCount;
    const bx = cx0 + (b - R / 2) * spacing;
    if (bh > 0.5) {
      ctx.fillStyle = 'rgba(220,38,38,0.6)';
      ctx.fillRect(bx - spacing * 0.4, binBase - bh, spacing * 0.8, bh);
    }
  }
  seg(ctx, [[cx0 - (R / 2 + 0.5) * spacing, binBase], [cx0 + (R / 2 + 0.5) * spacing, binBase]], K.faint, 1.5);
  for (const b of m.balls) {
    const r = Math.min(b.age / FALL, R);
    const full = Math.floor(r);
    const f = r - full;
    let xs = 0;
    for (let i = 0; i < full; i++) xs += (b.bits[i] ?? 0) ? 0.5 : -0.5;
    if (full < R) xs += ((b.bits[full] ?? 0) ? 0.5 : -0.5) * f;
    dot(ctx, cx0 + xs * spacing, pegTop + r * rowH, 4.5, K.red);
  }
  label(ctx, tr(d, 'كل كرة تميل يميناً أو يساراً عند كل مسمار', 'Each ball goes left or right at every peg'), w / 2, h - 16, { size: 11, color: K.sub, align: 'center' });
}

export const galtonBoard = {
  animated: true,
  create: gbCreate,
  draw: gbDraw,
} satisfies SimModule;

/* ---------- vector addition ---------- */
function vecParams(p: Params) {
  return {
    ax: clamp(num(p, 'ax', 3), -5, 5),
    ay: clamp(num(p, 'ay', 1), -5, 5),
    bx: clamp(num(p, 'bx', -1), -5, 5),
    by: clamp(num(p, 'by', 3), -5, 5),
  };
}

function vecCreate(p: Params): SimModel {
  const q = vecParams(p);
  const sx = q.ax + q.bx;
  const sy = q.ay + q.by;
  return {
    step() {},
    readouts() {
      return [
        ro('sx', 'مركبة x للمجموع', 'x-part of the sum', sx, '', 1),
        ro('sy', 'مركبة y للمجموع', 'y-part of the sum', sy, '', 1),
        ro('mag', 'طول المجموع', 'Length of the sum', Math.hypot(sx, sy), '', 2),
        ro('ang', 'زاوية المجموع عن المحور x', 'Angle of the sum from the x-axis', (Math.atan2(sy, sx) / DEG + 360) % 360, '°', 0),
      ];
    },
  };
}

function vecDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'جمع المتجهات', 'Adding vectors'));
  const q = vecParams(prm);
  const pl = plot(ctx, [58, 56, w - 26, h - 70], [-6, 6], [-6, 6], 'x', 'y');
  const X = pl.X;
  const Y = pl.Y;
  arrow(ctx, X(0), Y(0), X(q.ax), Y(q.ay), K.blue, 3);
  arrow(ctx, X(0), Y(0), X(q.bx), Y(q.by), K.green, 3);
  seg(ctx, [[X(q.ax), Y(q.ay)], [X(q.ax + q.bx), Y(q.ay + q.by)]], K.green, 2, [5, 4]);
  seg(ctx, [[X(q.bx), Y(q.by)], [X(q.ax + q.bx), Y(q.ay + q.by)]], K.blue, 2, [5, 4]);
  arrow(ctx, X(0), Y(0), X(q.ax + q.bx), Y(q.ay + q.by), K.red, 3.5);
  label(ctx, 'A', X(q.ax) + 8, Y(q.ay) - 8, { size: 14, weight: 800, color: K.blue });
  label(ctx, 'B', X(q.bx) + 8, Y(q.by) - 8, { size: 14, weight: 800, color: K.green });
  label(ctx, 'A + B', X(q.ax + q.bx) + 8, Y(q.ay + q.by) - 8, { size: 14, weight: 800, color: K.red });
  legend(ctx, pl.x0 + 12, pl.y0 + 12, K.red, tr(d, 'المجموع A + B', 'Sum A + B'));
}

export const vectorAddition = {
  animated: false,
  create: vecCreate,
  draw: vecDraw,
} satisfies SimModule;

/* ---------- Mandelbrot zoom ---------- */
interface MCache {
  key: string;
  img: ImageData;
}

const MANDEL_CACHE = new WeakMap<SimModel, MCache>();

function mandelParams(p: Params) {
  const zoom = clamp(num(p, 'zoom', 0), 0, 8);
  return {
    zoom,
    cx: clamp(num(p, 'cx', -0.75), -2, 1),
    cy: clamp(num(p, 'cy', 0.1), -1.2, 1.2),
    span: 3.2 / Math.pow(2, zoom),
    maxIt: Math.round(80 + 12 * zoom),
  };
}

function mandelCreate(p: Params): SimModel {
  const q = mandelParams(p);
  return {
    step() {},
    readouts() {
      return [
        ro('span', 'عرض المنطقة المعروضة', 'Width of the view', q.span, '', 4),
        ro('mag', 'قوة التكبير', 'Magnification', Math.pow(2, q.zoom), '×', 0),
        ro('it', 'أقصى عدد تكرارات', 'Maximum iterations', q.maxIt, '', 0),
      ];
    },
  };
}

function mandelDraw(d: DrawCtx, model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'تكبير مجموعة ماندلبروت', 'Zooming into the Mandelbrot set'));
  const q = mandelParams(prm);
  const ow = Math.min(340, Math.floor(w * 0.8));
  const oh = Math.min(240, Math.floor(h * 0.6));
  const ox = Math.floor((w - ow) / 2);
  const oy = 60;
  const key = `${ow}x${oh}|${q.zoom}|${q.cx}|${q.cy}`;
  let cache = MANDEL_CACHE.get(model);
  if (!cache || cache.key !== key) {
    const img = ctx.createImageData(ow, oh);
    const data = img.data;
    const vspan = (q.span * oh) / ow;
    for (let py = 0; py < oh; py++) {
      for (let px = 0; px < ow; px++) {
        const cr = q.cx - q.span / 2 + (px / ow) * q.span;
        const ci = q.cy - vspan / 2 + (py / oh) * vspan;
        let zr = 0;
        let zi = 0;
        let it = 0;
        while (zr * zr + zi * zi <= 4 && it < q.maxIt) {
          const t = zr * zr - zi * zi + cr;
          zi = 2 * zr * zi + ci;
          zr = t;
          it += 1;
        }
        const idx = (py * ow + px) * 4;
        if (it >= q.maxIt) {
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
        } else {
          const u = it / q.maxIt;
          data[idx] = Math.round(255 * 9 * (1 - u) * u * u * u);
          data[idx + 1] = Math.round(255 * 15 * (1 - u) * (1 - u) * u * u);
          data[idx + 2] = Math.round(255 * 8.5 * (1 - u) * (1 - u) * (1 - u) * u);
        }
        data[idx + 3] = 255;
      }
    }
    cache = { key, img };
    MANDEL_CACHE.set(model, cache);
  }
  ctx.putImageData(cache.img, ox, oy);
  ctx.strokeStyle = K.ink;
  ctx.lineWidth = 1;
  ctx.strokeRect(ox - 0.5, oy - 0.5, ow + 1, oh + 1);
  label(ctx, `c = ${fmt(q.cx, 4)} ${q.cy < 0 ? '−' : '+'} ${fmt(Math.abs(q.cy), 4)}i`, w / 2, oy + oh + 22, { size: 12, color: K.sub, align: 'center' });
}

export const mandelbrotZoom = {
  animated: false,
  create: mandelCreate,
  draw: mandelDraw,
} satisfies SimModule;

/* ---------- 2D transformations ---------- */
const SHAPE: number[][] = [
  [1, 1],
  [3, 1],
  [2, 3],
];

function trParams(p: Params) {
  return {
    tx: clamp(num(p, 'tx', 2), -5, 5),
    ty: clamp(num(p, 'ty', 1), -5, 5),
    rot: clamp(num(p, 'rot', 90), -180, 180),
    scale: clamp(num(p, 'scale', 1.5), 0.25, 3),
    reflect: Math.round(clamp(num(p, 'reflect', 0), 0, 2)),
  };
}

/** Scale, then reflect, then rotate about the origin, then translate. */
function trPoint(q: ReturnType<typeof trParams>, pt: number[]): [number, number] {
  let x = (pt[0] ?? 0) * q.scale;
  let y = (pt[1] ?? 0) * q.scale;
  if (q.reflect === 1) y = -y;
  if (q.reflect === 2) x = -x;
  const th = q.rot * DEG;
  const rx = x * Math.cos(th) - y * Math.sin(th);
  const ry = x * Math.sin(th) + y * Math.cos(th);
  return [rx + q.tx, ry + q.ty];
}

function trCreate(p: Params): SimModel {
  const q = trParams(p);
  return {
    step() {},
    readouts() {
      const c0 = trPoint(q, SHAPE[0] ?? [0, 0]);
      return [
        ro('x1', 'x للرأس الأول بعد التحويل', 'x of the first corner after', c0[0], '', 2),
        ro('y1', 'y للرأس الأول بعد التحويل', 'y of the first corner after', c0[1], '', 2),
        ro('k', 'معامل تغيّر المساحة', 'Area change factor', q.scale * q.scale, '', 2),
        ro('area', 'مساحة الشكل الجديد', 'Area of the new shape', 2 * q.scale * q.scale, '', 2),
      ];
    },
  };
}

function trDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'التحويلات الهندسية', 'Geometric transformations'));
  const q = trParams(prm);
  const pl = plot(ctx, [58, 56, w - 26, h - 70], [-10, 10], [-10, 10], 'x', 'y');
  const path = (pts: number[][]) => {
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const X = pl.X(pt[0] ?? 0);
      const Y = pl.Y(pt[1] ?? 0);
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    });
    ctx.closePath();
  };
  path(SHAPE);
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = K.faint;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  const moved = SHAPE.map((pt) => trPoint(q, pt));
  path(moved);
  ctx.fillStyle = 'rgba(22,163,74,0.3)';
  ctx.fill();
  ctx.strokeStyle = K.green;
  ctx.lineWidth = 3;
  ctx.stroke();
  label(ctx, tr(d, 'الترتيب: تكبير ثم انعكاس ثم دوران ثم انسحاب', 'Order: dilation, reflection, rotation, translation'), w / 2, 50, { size: 12, weight: 700, align: 'center' });
  legend(ctx, pl.x0 + 12, pl.y0 + 12, K.faint, tr(d, 'الشكل الأصلي', 'Original shape'));
  legend(ctx, pl.x0 + 12, pl.y0 + 28, K.green, tr(d, 'الشكل بعد التحويل', 'Transformed shape'));
}

export const transforms2D = {
  animated: false,
  create: trCreate,
  draw: trDraw,
} satisfies SimModule;

/* ---------- 3D rectangular prism (isometric drawing) ---------- */
function isoParams(p: Params) {
  return {
    L: clamp(num(p, 'l', 3), 1, 6),
    W: clamp(num(p, 'w', 2), 1, 6),
    H: clamp(num(p, 'h', 2), 1, 6),
    spin: flag(p, 'spin', false),
  };
}

function isoCreate(p: Params): SimModel {
  const q = isoParams(p);
  return {
    step() {},
    readouts() {
      return [
        ro('vol', 'الحجم', 'Volume', q.L * q.W * q.H, 'cm³', 1),
        ro('surf', 'مساحة السطح', 'Surface area', 2 * (q.L * q.W + q.L * q.H + q.W * q.H), 'cm²', 1),
        ro('diag', 'طول القطر الداخلي', 'Space diagonal', Math.sqrt(q.L * q.L + q.W * q.W + q.H * q.H), 'cm', 2),
      ];
    },
  };
}

function isoDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'مجسم ثلاثي الأبعاد (3D): متوازي مستطيلات', 'Three-dimensional (3D) solid: rectangular prism'));
  const q = isoParams(prm);
  const { L, W, H } = q;
  const s = Math.min((w * 0.5) / (L + W + 1), (h * 0.5) / (L + W + H + 1));
  const cx = w * 0.5 - ((L - W) * s * Math.cos(Math.PI / 6)) / 2;
  const cy = h * 0.5 + (H * s) / 2;
  const P = (x: number, y: number, z: number) => iso([x, y, z], cx, cy, s);
  const face = (pts: number[][], fill: string) => {
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const [X, Y] = P(pt[0] ?? 0, pt[1] ?? 0, pt[2] ?? 0);
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  };
  face([[0, H, 0], [L, H, 0], [L, H, W], [0, H, W]], '#bfdbfe');
  face([[L, 0, 0], [L, H, 0], [L, H, W], [L, 0, W]], '#60a5fa');
  face([[0, 0, W], [L, 0, W], [L, H, W], [0, H, W]], '#3b82f6');
  const [lx, ly] = P(L / 2, 0, W);
  label(ctx, `l = ${fmt(L, 1)}`, lx, ly + 20, { size: 12, weight: 700, align: 'center' });
  const [wx, wy] = P(L, 0, W / 2);
  label(ctx, `w = ${fmt(W, 1)}`, wx + 26, wy + 4, { size: 12, weight: 700, align: 'left' });
  const [hx, hy] = P(L, H / 2, 0);
  label(ctx, `h = ${fmt(H, 1)}`, hx + 26, hy, { size: 12, weight: 700, align: 'left' });
  seg(ctx, [P(L, 0, 0), P(L, H, 0)], K.ink, 1, [3, 3]);
  label(ctx, tr(d, `الحجم = ${fmt(L * W * H, 1)} cm³`, `Volume = ${fmt(L * W * H, 1)} cm³`), w / 2, h - 18, { size: 13, weight: 700, align: 'center' });
}

export const isoSolids = {
  animated: false,
  create: isoCreate,
  draw: isoDraw,
} satisfies SimModule;
