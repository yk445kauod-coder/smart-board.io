import { fitLabel } from './layout';
import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { K, card, clamp, dot, fmt, label, legend, plot, ro, seg, strokeFn, tr } from './kit';
import { num } from '../util';

// Algebra and geometry: parent functions, linear systems, sine from a circle, tangent slope,
// Riemann sums, Pythagoras with squares, and fraction areas.

const DEG = Math.PI / 180;

/* ---------- parent functions and transformations ---------- */
const FN_NAMES = ['x²', '|x|', '√x', '1/x', 'sin x'];

function parentAt(kind: number, x: number): number {
  if (kind === 1) return Math.abs(x);
  if (kind === 2) return x < 0 ? NaN : Math.sqrt(x);
  if (kind === 3) return x === 0 ? NaN : 1 / x;
  if (kind === 4) return Math.sin(x);
  return x * x;
}

function shiftedFn(kind: number, a: number, b: number, h: number, k: number): (x: number) => number {
  return (x) => a * parentAt(kind, b * (x - h)) + k;
}

function pfParams(p: Params) {
  return {
    kind: Math.round(clamp(num(p, 'func', 0), 0, 4)),
    a: clamp(num(p, 'a', 1), -3, 3),
    b: clamp(num(p, 'b', 1), -3, 3),
    h: clamp(num(p, 'h', 0), -5, 5),
    k: clamp(num(p, 'k', 0), -5, 5),
  };
}

function pfCreate(p: Params): SimModel {
  const q = pfParams(p);
  const g = shiftedFn(q.kind, q.a, q.b, q.h, q.k);
  return {
    step() {},
    readouts() {
      return [
        ro('g0', 'قيمة g عند x = 0', 'g at x = 0', g(0), '', 2),
        ro('g2', 'قيمة g عند x = 2', 'g at x = 2', g(2), '', 2),
        ro('gm2', 'قيمة g عند x = -2', 'g at x = -2', g(-2), '', 2),
      ];
    },
  };
}

function pfDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'الدوال الأساسية والتحويلات', 'Parent functions and transformations'));
  const q = pfParams(prm);
  const pl = plot(ctx, [58, 78, w - 26, h - 70], [-8, 8], [-8, 8], 'x', 'y');
  strokeFn(ctx, pl, (x) => parentAt(q.kind, x), -8, 8, -8, 8, K.faint, 1.5, [5, 4]);
  strokeFn(ctx, pl, shiftedFn(q.kind, q.a, q.b, q.h, q.k), -8, 8, -8, 8, K.blue, 3);
  label(ctx, `g(x) = ${fmt(q.a, 1)} · f(${fmt(q.b, 1)}(x − ${fmt(q.h, 1)})) + ${fmt(q.k, 1)}`, w / 2, 50, { size: 13, weight: 700, align: 'center' });
  legend(ctx, pl.x0 + 12, pl.y0 + 12, K.blue, tr(d, 'الدالة بعد التحويل g', 'Transformed g'));
  legend(ctx, pl.x0 + 12, pl.y0 + 28, K.faint, tr(d, `الأصل f = ${FN_NAMES[q.kind] ?? ''}`, `Parent f = ${FN_NAMES[q.kind] ?? ''}`));
}

export const parentFunctions = {
  animated: false,
  create: pfCreate,
  draw: pfDraw,
} satisfies SimModule;

/* ---------- linear systems ---------- */
interface Lines {
  m1: number;
  b1: number;
  m2: number;
  b2: number;
}

function lineParams(p: Params): Lines {
  return {
    m1: clamp(num(p, 'm1', 1), -3, 3),
    b1: clamp(num(p, 'b1', 1), -5, 5),
    m2: clamp(num(p, 'm2', -1), -3, 3),
    b2: clamp(num(p, 'b2', 5), -5, 5),
  };
}

/** sol: 1 one point, 0 no solution (parallel), 2 infinitely many (same line). */
function solveLines(L: Lines): { sol: number; x: number; y: number } {
  if (Math.abs(L.m1 - L.m2) > 1e-9) {
    const x = (L.b2 - L.b1) / (L.m1 - L.m2);
    return { sol: 1, x, y: L.m1 * x + L.b1 };
  }
  return { sol: Math.abs(L.b1 - L.b2) < 1e-9 ? 2 : 0, x: 0, y: 0 };
}

function lsCreate(p: Params): SimModel {
  const s = solveLines(lineParams(p));
  return {
    step() {},
    readouts() {
      return [
        ro('sol', 'عدد الحلول (2 = لا نهائي)', 'Number of solutions (2 = infinite)', s.sol, '', 0),
        ro('x', 'إحداثي x لنقطة التقاطع', 'x of the intersection', s.x, '', 2),
        ro('y', 'إحداثي y لنقطة التقاطع', 'y of the intersection', s.y, '', 2),
      ];
    },
  };
}

function lsDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'نظام معادلتين خطيتين', 'Two linear equations'));
  const L = lineParams(prm);
  const s = solveLines(L);
  const pl = plot(ctx, [58, 56, w - 26, h - 70], [-6, 6], [-6, 6], 'x', 'y');
  strokeFn(ctx, pl, (x) => L.m1 * x + L.b1, -6, 6, -6, 6, K.blue, 3);
  strokeFn(ctx, pl, (x) => L.m2 * x + L.b2, -6, 6, -6, 6, K.green, 3);
  if (s.sol === 1) dot(ctx, pl.X(s.x), pl.Y(s.y), 6, K.ink, '#ffffff');
  const msg =
    s.sol === 1
      ? tr(d, `حل واحد: (${fmt(s.x, 2)}، ${fmt(s.y, 2)})`, `One solution: (${fmt(s.x, 2)}, ${fmt(s.y, 2)})`)
      : s.sol === 0
        ? tr(d, 'لا يوجد حل: الخطان متوازيان', 'No solution: the lines are parallel')
        : tr(d, 'لا نهاية من الحلول: الخطان متطابقان', 'Infinitely many: the lines are the same');
  label(ctx, msg, w / 2, 50, { size: 13, weight: 700, color: K.red, align: 'center' });
  legend(ctx, pl.x0 + 12, pl.y0 + 12, K.blue, tr(d, 'المعادلة الأولى', 'Equation 1'));
  legend(ctx, pl.x0 + 12, pl.y0 + 28, K.green, tr(d, 'المعادلة الثانية', 'Equation 2'));
}

export const linearSystems = {
  animated: false,
  create: lsCreate,
  draw: lsDraw,
} satisfies SimModule;

/* ---------- sine from a circle ---------- */
interface SC extends SimModel {
  t: number;
}

function scParams(p: Params) {
  return {
    A: clamp(num(p, 'A', 1), 0.5, 3),
    T: clamp(num(p, 'period', 6), 1, 12),
    phi: clamp(num(p, 'phase', 0), -180, 180) * DEG,
    D: clamp(num(p, 'D', 0), -2, 2),
  };
}

function scCreate(p: Params): SimModel {
  const q = scParams(p);
  const m: SC = {
    t: 0,
    step(dt: number) {
      m.t += clamp(dt, 0, 0.1);
    },
    readouts() {
      const th = (2 * Math.PI * m.t) / q.T + q.phi;
      return [
        ro('A', 'السعة A', 'Amplitude A', q.A, '', 1),
        ro('T', 'الدورة T', 'Period T', q.T, 's', 1),
        ro('y', 'قيمة الموجة الآن', 'Wave value now', q.D + q.A * Math.sin(th), '', 2),
        ro('ang', 'زاوية النقطة على الدائرة الآن', 'Angle on the circle now', ((((th / DEG) % 360) + 360) % 360), '°', 0),
      ];
    },
  };
  return m;
}

function scDraw(d: DrawCtx, model: SimModel, prm: Params): void {
  const m = model as SC;
  const { ctx, w, h } = d;
  card(d, tr(d, 'من الدائرة إلى الموجة الجيبية', 'From a circle to a sine wave'));
  const q = scParams(prm);
  const th = (2 * Math.PI * m.t) / q.T + q.phi;
  const R = Math.min(w * 0.14, h * 0.28);
  const rad = (R * q.A) / 3;
  const ccx = w * 0.2;
  const ccy = h * 0.5;
  ctx.beginPath();
  ctx.arc(ccx, ccy, rad, 0, Math.PI * 2);
  ctx.strokeStyle = K.faint;
  ctx.lineWidth = 2;
  ctx.stroke();
  const px = ccx + rad * Math.cos(th);
  const py = ccy - rad * Math.sin(th);
  seg(ctx, [[ccx, ccy], [px, py]], K.ink, 1.5, [4, 3]);
  dot(ctx, px, py, 6, K.red, '#ffffff');
  const pl = plot(ctx, [w * 0.42, 56, w - 26, h - 70], [0, 2 * q.T], [-(q.A + Math.abs(q.D)) - 0.5, q.A + Math.abs(q.D) + 0.5], tr(d, 'الزمن (ثانية)', 'Time (s)'), tr(d, 'الارتفاع', 'Height'));
  const lo = -(q.A + Math.abs(q.D)) - 0.5;
  const hi = q.A + Math.abs(q.D) + 0.5;
  strokeFn(ctx, pl, (x) => q.D + q.A * Math.sin((2 * Math.PI * x) / q.T + q.phi), 0, 2 * q.T, lo, hi, K.violet, 2.8);
  const xm = m.t % (2 * q.T);
  const ym = q.D + q.A * Math.sin(th);
  dot(ctx, pl.X(xm), pl.Y(ym), 5, K.red, '#ffffff');
  label(ctx, tr(d, 'نقطة تدور على الدائرة ترسم الموجة', 'A point going round the circle draws the wave'), w / 2, h - 18, { size: 11, color: K.sub, align: 'center' });
}

export const sineFromCircle = {
  animated: true,
  create: scCreate,
  draw: scDraw,
} satisfies SimModule;

/* ---------- tangent and secant slope ---------- */
function tsF(kind: number, x: number): number {
  if (kind === 1) return x * x * x - 3 * x;
  if (kind === 2) return Math.sin(x);
  return x * x;
}

function tsD(kind: number, x: number): number {
  if (kind === 1) return 3 * x * x - 3;
  if (kind === 2) return Math.cos(x);
  return 2 * x;
}

const TS_NAMES = ['x²', 'x³ − 3x', 'sin x'];

function tsParams(p: Params) {
  return {
    kind: Math.round(clamp(num(p, 'fn', 0), 0, 2)),
    x0: clamp(num(p, 'x0', 1), -2, 2),
    hh: clamp(num(p, 'h', 1), 0.05, 2),
  };
}

function tsCreate(p: Params): SimModel {
  const q = tsParams(p);
  return {
    step() {},
    readouts() {
      const f0 = tsF(q.kind, q.x0);
      const sec = (tsF(q.kind, q.x0 + q.hh) - f0) / q.hh;
      const tan = tsD(q.kind, q.x0);
      return [
        ro('fx0', 'قيمة الدالة عند x0', 'f(x0)', f0, '', 2),
        ro('sec', 'ميل القاطع', 'Secant slope', sec, '', 2),
        ro('tan', 'ميل المماس', 'Tangent slope', tan, '', 2),
        ro('gap', 'الفرق بين الميلين', 'Gap between the slopes', Math.abs(sec - tan), '', 2),
      ];
    },
  };
}

function tsDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'ميل القاطع يقترب من ميل المماس', 'Secant slope approaching the tangent slope'));
  const q = tsParams(prm);
  const f0 = tsF(q.kind, q.x0);
  const f1 = tsF(q.kind, q.x0 + q.hh);
  const sec = (f1 - f0) / q.hh;
  const tan = tsD(q.kind, q.x0);
  const pl = plot(ctx, [58, 56, w - 26, h - 70], [-3, 3], [-5, 5], 'x', 'y');
  strokeFn(ctx, pl, (x) => tsF(q.kind, x), -3, 3, -5, 5, K.blue, 3);
  strokeFn(ctx, pl, (x) => f0 + sec * (x - q.x0), -3, 3, -5, 5, K.amber, 2.2);
  strokeFn(ctx, pl, (x) => f0 + tan * (x - q.x0), -3, 3, -5, 5, K.green, 2.5, [6, 4]);
  dot(ctx, pl.X(q.x0), pl.Y(f0), 5, K.ink, '#ffffff');
  if (Math.abs(f1) <= 5) dot(ctx, pl.X(q.x0 + q.hh), pl.Y(f1), 5, K.amber, '#ffffff');
  label(ctx, `f(x) = ${TS_NAMES[q.kind] ?? ''}`, w / 2, 50, { size: 13, weight: 700, align: 'center' });
  legend(ctx, pl.x0 + 12, pl.y0 + 12, K.amber, tr(d, 'القاطع', 'Secant'));
  legend(ctx, pl.x0 + 12, pl.y0 + 28, K.green, tr(d, 'المماس', 'Tangent'));
}

export const tangentSlope = {
  animated: false,
  create: tsCreate,
  draw: tsDraw,
} satisfies SimModule;

/* ---------- Riemann sums ---------- */
const RS_RANGE: [number, number][] = [
  [0, 3],
  [0, 6],
  [0, 3],
];
const RS_NAMES = ['0.5x² + 0.5', '2 + sin x', 'x(3 − x)'];
const RS_EXACT = [6, 13 - Math.cos(6), 4.5];

function rsF(kind: number, x: number): number {
  if (kind === 1) return 2 + Math.sin(x);
  if (kind === 2) return x * (3 - x);
  return 0.5 * x * x + 0.5;
}

function rsParams(p: Params) {
  return {
    kind: Math.round(clamp(num(p, 'fn', 0), 0, 2)),
    n: Math.round(clamp(num(p, 'n', 6), 1, 100)),
    method: Math.round(clamp(num(p, 'method', 1), 0, 2)),
  };
}

/** Where the rectangle takes its height: 0 left end, 1 middle, 2 right end. */
function sampleAt(x0: number, dx: number, method: number): number {
  return method === 0 ? x0 : method === 2 ? x0 + dx : x0 + dx / 2;
}

function rsCreate(p: Params): SimModel {
  const q = rsParams(p);
  return {
    step() {},
    readouts() {
      const [a, b] = RS_RANGE[q.kind] ?? [0, 3];
      const dx = (b - a) / q.n;
      let S = 0;
      for (let i = 0; i < q.n; i++) S += rsF(q.kind, sampleAt(a + i * dx, dx, q.method)) * dx;
      const exact = RS_EXACT[q.kind] ?? 0;
      return [
        ro('approx', 'المجموع التقريبي للمساحة', 'Approximate area', S, '', 3),
        ro('exact', 'المساحة الحقيقية', 'Exact area', exact, '', 3),
        ro('err', 'نسبة الخطأ', 'Error', exact !== 0 ? (Math.abs(S - exact) / Math.abs(exact)) * 100 : 0, '%', 1),
        ro('n', 'عدد المستطيلات', 'Number of rectangles', q.n, '', 0),
      ];
    },
  };
}

function rsDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'مجموع ريمان والمساحة تحت المنحنى', 'Riemann sums and the area under a curve'));
  const q = rsParams(prm);
  const [a, b] = RS_RANGE[q.kind] ?? [0, 3];
  const dx = (b - a) / q.n;
  let ymax = 1;
  for (let i = 0; i <= 200; i++) ymax = Math.max(ymax, rsF(q.kind, a + ((b - a) * i) / 200));
  ymax *= 1.15;
  const pl = plot(ctx, [58, 78, w - 26, h - 70], [a - 0.3, b + 0.3], [0, ymax], tr(d, 'x', 'x'), tr(d, 'y', 'y'));
  for (let i = 0; i < q.n; i++) {
    const x0 = a + i * dx;
    const fv = rsF(q.kind, sampleAt(x0, dx, q.method));
    const X1 = pl.X(x0);
    const X2 = pl.X(x0 + dx);
    const Yt = pl.Y(fv);
    const Yb = pl.Y(0);
    ctx.fillStyle = 'rgba(37,99,235,0.35)';
    ctx.fillRect(X1, Math.min(Yt, Yb), X2 - X1, Math.abs(Yb - Yt));
    ctx.strokeStyle = K.blue;
    ctx.lineWidth = 1;
    ctx.strokeRect(X1, Math.min(Yt, Yb), X2 - X1, Math.abs(Yb - Yt));
  }
  strokeFn(ctx, pl, (x) => rsF(q.kind, x), a, b, 0, ymax, K.red, 2.5);
  label(ctx, tr(d, `f(x) = ${RS_NAMES[q.kind] ?? ''} على [${a}, ${b}]`, `f(x) = ${RS_NAMES[q.kind] ?? ''} on [${a}, ${b}]`), w / 2, 50, { size: 13, weight: 700, align: 'center' });
  fitLabel(ctx, tr(d, `عدد المستطيلات: ${q.n}`, `Rectangles: ${q.n}`), pl.x0, w - 8, h - 16, { size: 12, color: K.sub, align: 'left' });
}

export const riemannSums = {
  animated: false,
  create: rsCreate,
  draw: rsDraw,
} satisfies SimModule;

/* ---------- Pythagoras with squares ---------- */
function pyParams(p: Params) {
  return { a: clamp(num(p, 'a', 3), 1, 10), b: clamp(num(p, 'b', 4), 1, 10) };
}

function pyCreate(p: Params): SimModel {
  const { a, b } = pyParams(p);
  const c = Math.hypot(a, b);
  return {
    step() {},
    readouts() {
      return [
        ro('c', 'طول الوتر c', 'Hypotenuse c', c, '', 2),
        ro('a2', 'مساحة المربع على الضلع a', 'Square on leg a', a * a, '', 0),
        ro('b2', 'مساحة المربع على الضلع b', 'Square on leg b', b * b, '', 0),
        ro('c2', 'مساحة المربع على الوتر c', 'Square on hypotenuse c', c * c, '', 0),
      ];
    },
  };
}

function pyDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'نظرية فيثاغورس بالمربعات', 'Pythagoras with squares'));
  const { a, b } = pyParams(prm);
  const c = Math.hypot(a, b);
  const tri = [[0, 0], [a, 0], [0, b]];
  const sqA = [[0, 0], [a, 0], [a, -a], [0, -a]];
  const sqB = [[0, 0], [0, b], [-b, b], [-b, 0]];
  const sqC = [[a, 0], [0, b], [b, a + b], [a + b, a]];
  const all = [...tri, ...sqA, ...sqB, ...sqC];
  const xs = all.map((p) => p[0] ?? 0);
  const ys = all.map((p) => p[1] ?? 0);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const s = Math.min((w * 0.86) / (maxX - minX), (h * 0.6) / (maxY - minY));
  const mapX = (X: number) => w / 2 + (X - (minX + maxX) / 2) * s;
  const mapY = (Y: number) => h * 0.5 + 12 - (Y - (minY + maxY) / 2) * s;
  const P = (pt: number[]): [number, number] => [mapX(pt[0] ?? 0), mapY(pt[1] ?? 0)];
  const poly = (pts: number[][], fill: string) => {
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const [X, Y] = P(pt);
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  };
  const centre = (pts: number[][]): [number, number] => {
    const cx = pts.reduce((acc, pt) => acc + (pt[0] ?? 0), 0) / pts.length;
    const cy = pts.reduce((acc, pt) => acc + (pt[1] ?? 0), 0) / pts.length;
    return [mapX(cx), mapY(cy)];
  };
  poly(sqA, 'rgba(239,68,68,0.45)');
  poly(sqB, 'rgba(22,163,74,0.45)');
  poly(sqC, 'rgba(37,99,235,0.40)');
  poly(tri, '#fef9c3');
  const [ax, ay] = centre(sqA);
  const [bx, by] = centre(sqB);
  const [cxp, cyp] = centre(sqC);
  label(ctx, `a² = ${fmt(a * a, 0)}`, ax, ay, { size: 14, weight: 800, align: 'center' });
  label(ctx, `b² = ${fmt(b * b, 0)}`, bx, by, { size: 14, weight: 800, align: 'center' });
  label(ctx, `c² = ${fmt(c * c, 0)}`, cxp, cyp, { size: 14, weight: 800, align: 'center' });
  label(ctx, tr(d, `a² + b² = c²  (c = ${fmt(c, 2)})`, `a² + b² = c²  (c = ${fmt(c, 2)})`), w / 2, h - 22, { size: 13, weight: 700, align: 'center' });
}

export const pythagoras = {
  animated: false,
  create: pyCreate,
  draw: pyDraw,
} satisfies SimModule;

/* ---------- fraction areas ---------- */
function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function fracParams(p: Params) {
  const n1 = Math.round(clamp(num(p, 'n1', 3), 1, 12));
  const n2 = Math.round(clamp(num(p, 'n2', 4), 1, 12));
  return {
    n1,
    k1: Math.round(clamp(num(p, 'k1', 2), 0, n1)),
    n2,
    k2: Math.round(clamp(num(p, 'k2', 1), 0, n2)),
  };
}

function faCreate(p: Params): SimModel {
  const q = fracParams(p);
  return {
    step() {},
    readouts() {
      const f1 = q.k1 / q.n1;
      const f2 = q.k2 / q.n2;
      return [
        ro('f1', 'الكسر الأول كعدد عشري', 'Fraction 1 as a decimal', f1, '', 3),
        ro('f2', 'الكسر الثاني كعدد عشري', 'Fraction 2 as a decimal', f2, '', 3),
        ro('s1', 'بسط الكسر الأول بعد التبسيط', 'Numerator of fraction 1 simplified', q.k1 / gcd(q.k1, q.n1), '', 0),
        ro('s1d', 'مقام الكسر الأول بعد التبسيط', 'Denominator of fraction 1 simplified', q.n1 / gcd(q.k1, q.n1), '', 0),
        ro('eq', 'الكسران متساويان (1 = نعم)', 'Equal fractions (1 = yes)', Math.abs(f1 - f2) < 1e-9 ? 1 : 0, '', 0),
      ];
    },
  };
}

function faDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'الكسور كأجزاء من مساحة', 'Fractions as parts of an area'));
  const q = fracParams(prm);
  const bar = (y: number, n: number, k: number, text: string) => {
    const x0 = w * 0.08;
    const total = w * 0.84;
    const cell = total / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i < k ? 'rgba(37,99,235,0.75)' : '#ffffff';
      ctx.fillRect(x0 + i * cell, y, cell, 46);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x0 + i * cell, y, cell, 46);
    }
    label(ctx, text, x0, y - 12, { size: 14, weight: 700, align: 'left' });
  };
  const g1 = gcd(q.k1, q.n1);
  const g2 = gcd(q.k2, q.n2);
  bar(h * 0.24, q.n1, q.k1, `${q.k1}/${q.n1}`);
  bar(h * 0.575, q.n2, q.k2, `${q.k2}/${q.n2}`);
  label(ctx, tr(d, `الكسر الأول بعد التبسيط: ${q.k1 / g1}/${q.n1 / g1}`, `Fraction 1 simplified: ${q.k1 / g1}/${q.n1 / g1}`), w * 0.08, h * 0.24 + 62, { size: 12, color: K.sub, align: 'left' });
  label(ctx, tr(d, `الكسر الثاني بعد التبسيط: ${q.k2 / g2}/${q.n2 / g2}`, `Fraction 2 simplified: ${q.k2 / g2}/${q.n2 / g2}`), w * 0.08, h * 0.575 + 62, { size: 12, color: K.sub, align: 'left' });
  const f1 = q.k1 / q.n1;
  const f2 = q.k2 / q.n2;
  const sym = f1 > f2 + 1e-9 ? '>' : f1 < f2 - 1e-9 ? '<' : '=';
  label(ctx, `${q.k1}/${q.n1}  ${sym}  ${q.k2}/${q.n2}`, w / 2, h - 28, { size: 16, weight: 800, align: 'center' });
  void dot;
  void clamp;
}

export const fractionArea = {
  animated: false,
  create: faCreate,
  draw: faDraw,
} satisfies SimModule;
