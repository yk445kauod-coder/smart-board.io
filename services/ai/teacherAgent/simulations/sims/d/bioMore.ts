import { fitLegend, yTitle } from './layout';
import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { K, box, card, clamp, dot, fmt, label, legend, meter, plot, ro, seg, smooth, strokeFn, tr } from './kit';
import { num } from '../util';

// Biology simulations: cell cycle, osmosis, photosynthesis, enzymes, circulation, nerve impulse, food pyramid, epidemic.

/* ---------- cell cycle ---------- */
const PHASES = [
  { ar: 'الطور البيني (G1)', en: 'Interphase (G1)' },
  { ar: 'نسخ الحمض النووي (S)', en: 'DNA copying (S)' },
  { ar: 'الطور البيني (G2)', en: 'Interphase (G2)' },
  { ar: 'الطور التمهيدي', en: 'Prophase' },
  { ar: 'الطور الاستوائي', en: 'Metaphase' },
  { ar: 'الطور الانفصالي', en: 'Anaphase' },
  { ar: 'الطور النهائي', en: 'Telophase' },
  { ar: 'انقسام السيتوبلازم', en: 'Cytokinesis' },
];
const EDGES = [0, 0.35, 0.6, 0.7, 0.76, 0.8, 0.86, 0.93];

function phaseOf(f: number): number {
  let idx = 0;
  for (let i = 0; i < EDGES.length; i++) if (f >= (EDGES[i] ?? 0)) idx = i;
  return idx;
}

interface CC extends SimModel {
  t: number;
  cycle: number;
  pairs: number;
}

function ccCreate(p: Params): SimModel {
  const m: CC = {
    t: 0,
    cycle: clamp(num(p, 'cycle', 30), 10, 60),
    pairs: Math.round(clamp(num(p, 'pairs', 2), 1, 4)),
    step(dt: number) {
      m.t += clamp(dt, 0, 0.1);
    },
    readouts() {
      const i = phaseOf((m.t % m.cycle) / m.cycle);
      const dna = i === 1 ? 3 : i >= 2 && i <= 6 ? 4 : 2;
      return [
        ro('stage', 'رقم المرحلة', 'Stage number', i + 1, '', 0),
        ro('chrom', 'عدد الكروموسومات (2n)', 'Chromosomes (2n)', 2 * m.pairs, '', 0),
        ro('dna', 'كمية الحمض النووي (C)', 'DNA content (C)', dna, '', 0),
        ro('time', 'الوقت في الدورة', 'Time in cycle', m.t % m.cycle, 's', 1),
      ];
    },
  };
  return m;
}

function chromX(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  seg(ctx, [[x - s, y - s], [x + s, y + s]], '#7c3aed', 3);
  seg(ctx, [[x - s, y + s], [x + s, y - s]], '#7c3aed', 3);
}

function ccDraw(d: DrawCtx, model: SimModel, prm: Params): void {
  const m = model as CC;
  const { ctx, w, h } = d;
  card(d, tr(d, 'دورة الخلية والانقسام الخيطي', 'Cell cycle and mitosis'));
  const f = (m.t % m.cycle) / m.cycle;
  const i = phaseOf(f);
  const cx = w * 0.4;
  const cy = h * 0.5;
  const R = Math.min(w * 0.26, h * 0.3);
  const sep = smooth(clamp((f - 0.8) / 0.13, 0, 1));
  const split = i === 7;
  if (!split) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, R * (1 + 0.1 * sep), R * (1 - 0.1 * sep), 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fef9c3';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#a16207';
    ctx.stroke();
    if (i <= 3) {
      ctx.save();
      ctx.globalAlpha = i === 3 ? 1 - smooth((f - 0.7) / 0.06) : 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = '#ddd6fe';
      ctx.fill();
      ctx.restore();
    }
  } else {
    const p = clamp((f - 0.93) / 0.07, 0, 1);
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + sg * R * (0.5 + 0.1 * p), cy, R * 0.62, R * 0.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#fef9c3';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#a16207';
      ctx.stroke();
    }
  }
  if (i >= 3 && i <= 6) {
    const n = Math.max(2, Math.round(clamp(num(prm, 'pairs', 2), 1, 4)) * 2);
    const sp = Math.min(26, (R * 1.5) / Math.max(1, n - 1));
    const pMeta = i === 5 ? clamp((f - 0.8) / 0.06, 0, 1) : i >= 6 ? 1 : 0;
    for (let j = 0; j < n; j++) {
      let x = cx + (j - (n - 1) / 2) * sp;
      let y = cy;
      if (i === 3) {
        const a = j * 2.4 + 0.7;
        const rr = R * (0.15 + 0.3 * (((j * 37) % 10) / 10));
        x = cx + Math.cos(a) * rr;
        y = cy + Math.sin(a) * rr;
      } else if (i >= 5) {
        const dir = j % 2 === 0 ? -1 : 1;
        y = cy + dir * (R * 0.12 + R * 0.5 * pMeta);
      }
      chromX(ctx, x, y, 7);
    }
  }
  if (split) {
    label(ctx, tr(d, 'نواتان جديدتان', 'Two new nuclei'), w / 2, h * 0.9, { size: 12, color: K.sub, align: 'center' });
  }
  label(ctx, tr(d, PHASES[i]?.ar ?? '', PHASES[i]?.en ?? ''), w / 2, h - 52, { size: 14, weight: 700, align: 'center' });
  meter(ctx, w * 0.2, h - 36, w * 0.6, 12, f, K.violet);
}

export const cellCycle = {
  animated: true,
  create: ccCreate,
  draw: ccDraw,
} satisfies SimModule;

/* ---------- osmosis ---------- */
interface OS extends SimModel {
  hL: number;
  hR: number;
  nL: number;
  nR: number;
  k: number;
  flow: number;
}

function osCreate(p: Params): SimModel {
  const m: OS = {
    hL: 1,
    hR: 1,
    nL: clamp(num(p, 'sugarLeft', 20), 0, 100),
    nR: clamp(num(p, 'sugarRight', 60), 0, 100),
    k: clamp(num(p, 'permeability', 0.3), 0.05, 1),
    flow: 0,
    step(dt: number) {
      let left = clamp(dt, 0, 0.1);
      while (left > 1e-9) {
        const h = Math.min(left, 0.01);
        const cL = m.nL / m.hL;
        const cR = m.nR / m.hR;
        // Water moves toward the side with more solute (higher concentration of solute).
        const J = m.k * 0.02 * (cR - cL);
        m.flow = J;
        m.hR = clamp(m.hR + J * h, 0.2, 1.8);
        m.hL = clamp(2 - m.hR, 0.2, 1.8);
        left -= h;
      }
    },
    readouts() {
      return [
        ro('hL', 'مستوى الماء الأيسر', 'Left water level', m.hL, '', 2),
        ro('hR', 'مستوى الماء الأيمن', 'Right water level', m.hR, '', 2),
        ro('cL', 'تركيز المذاب الأيسر', 'Left solute concentration', m.nL / m.hL, '', 1),
        ro('cR', 'تركيز المذاب الأيمن', 'Right solute concentration', m.nR / m.hR, '', 1),
        ro('flow', 'اتجاه تدفق الماء (+ لليمين)', 'Water flow (+ is rightward)', m.flow, '', 3),
      ];
    },
    bars(): Bar[] {
      return [
        { key: 'L', label: { ar: 'الماء الأيسر', en: 'Left water' }, value: m.hL / 2, max: 1, color: K.blue },
        { key: 'R', label: { ar: 'الماء الأيمن', en: 'Right water' }, value: m.hR / 2, max: 1, color: K.teal },
      ];
    },
  };
  return m;
}

function osDraw(d: DrawCtx, model: SimModel): void {
  const m = model as OS;
  const { ctx, w, h } = d;
  card(d, tr(d, 'الخاصية الأسموزية عبر غشاء', 'Osmosis across a membrane'));
  const top = 96;
  const bottom = h - 80;
  const bw = w * 0.3;
  const lx = w * 0.1;
  const rx = w * 0.6;
  const fill = (x: number, hv: number, nv: number, name: string) => {
    box(ctx, x, top, bw, bottom - top, 8, '#f8fafc', '#94a3b8');
    const fh = ((bottom - top) * clamp(hv, 0.2, 1.8)) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 2, bottom - fh, bw - 4, fh - 2);
    ctx.fillStyle = 'rgba(56,189,248,0.35)';
    ctx.fill();
    ctx.restore();
    const count = Math.round(clamp(nv, 0, 100) / 4);
    for (let i = 0; i < count; i++) {
      const gx = x + 14 + ((i * 53) % (bw - 28));
      const gy = bottom - 12 - ((i * 37) % Math.max(10, fh - 16));
      dot(ctx, gx, gy, 3.5, K.amber);
    }
    label(ctx, name, x + bw / 2, top - 14, { size: 13, weight: 700, align: 'center' });
  };
  fill(lx, m.hL, m.nL, tr(d, 'محلول أقل تركيز', 'Left side'));
  fill(rx, m.hR, m.nR, tr(d, 'محلول أعلى تركيز', 'Right side'));
  const mx = w / 2;
  seg(ctx, [[mx, top - 4], [mx, bottom]], K.ink, 3, [8, 6]);
  label(ctx, tr(d, 'غشاء شبه منفذ', 'Semi-permeable membrane'), mx, bottom + 14, { size: 12, color: K.sub, align: 'center' });
  const dirRight = m.flow >= 0;
  const len = clamp(Math.abs(m.flow) * 900, 0, w * 0.18);
  if (len > 2) {
    const y = top + 30;
    const x1 = mx - len / 2;
    const x2 = mx + len / 2;
    seg(ctx, [dirRight ? [x1, y] : [x2, y], dirRight ? [x2, y] : [x1, y]], K.blue, 4);
  }
  label(ctx, tr(d, 'الماء بيتحرك للجهة الأعلى تركيزاً من المذاب', 'Water moves toward the side with more solute'), w / 2, h - 34, { size: 12, color: K.sub, align: 'center' });
}

export const osmosis = {
  animated: true,
  create: osCreate,
  draw: osDraw,
} satisfies SimModule;

/* ---------- photosynthesis rate ---------- */
interface PH extends SimModel {
  t: number;
  light: number;
  co2: number;
  temp: number;
}

function factors(light: number, co2: number, temp: number): { lf: number; cf: number; tf: number; rate: number } {
  const lf = 1 - Math.exp(-light / 250);
  const cf = co2 / (co2 + 150);
  const tf = Math.exp(-(((temp - 30) / 10) ** 2));
  return { lf, cf, tf, rate: Math.min(lf, cf) * tf };
}

function phCreate(p: Params): SimModel {
  const m: PH = {
    t: 0,
    light: clamp(num(p, 'light', 400), 0, 1000),
    co2: clamp(num(p, 'co2', 400), 0, 1000),
    temp: clamp(num(p, 'temp', 25), 5, 45),
    step(dt: number) {
      m.t += clamp(dt, 0, 0.1);
    },
    readouts() {
      const f = factors(m.light, m.co2, m.temp);
      return [
        ro('lf', 'أثر الضوء', 'Light effect', f.lf, '', 2),
        ro('cf', 'أثر ثاني أكسيد الكربون', 'CO₂ effect', f.cf, '', 2),
        ro('tf', 'أثر الحرارة', 'Temperature effect', f.tf, '', 2),
        ro('rate', 'معدل البناء الضوئي (نسبي)', 'Photosynthesis rate (relative)', f.rate * 100, '%', 0),
      ];
    },
    bars(): Bar[] {
      const f = factors(m.light, m.co2, m.temp);
      return [
        { key: 'lf', label: { ar: 'الضوء', en: 'Light' }, value: f.lf, max: 1, color: K.amber },
        { key: 'cf', label: { ar: 'ثاني أكسيد الكربون', en: 'CO₂' }, value: f.cf, max: 1, color: K.blue },
        { key: 'tf', label: { ar: 'الحرارة', en: 'Temperature' }, value: f.tf, max: 1, color: K.red },
        { key: 'rate', label: { ar: 'المعدل', en: 'Rate' }, value: f.rate, max: 1, color: K.green },
      ];
    },
  };
  return m;
}

function phDraw(d: DrawCtx, model: SimModel, prm: Params): void {
  const m = model as PH;
  const { ctx, w, h } = d;
  card(d, tr(d, 'معدل البناء الضوئي والعامل المحدد', 'Photosynthesis rate and the limiting factor'));
  const light = clamp(num(prm, 'light', 400), 0, 1000);
  const co2 = clamp(num(prm, 'co2', 400), 0, 1000);
  const temp = clamp(num(prm, 'temp', 25), 5, 45);
  const f = factors(light, co2, temp);
  const names = [tr(d, 'الضوء', 'light'), tr(d, 'ثاني أكسيد الكربون', 'CO₂'), tr(d, 'الحرارة', 'temperature')];
  const limit = f.tf < Math.min(f.lf, f.cf) ? 2 : f.lf <= f.cf ? 0 : 1;
  label(ctx, tr(d, `العامل المحدد: ${names[limit] ?? ''}`, `Limiting factor: ${names[limit] ?? ''}`), w / 2, 52, { size: 13, weight: 700, color: K.red, align: 'center' });
  // Leaf with bubbles whose rate follows the output.
  const cx = w * 0.3;
  const cy = h * 0.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.14, h * 0.2, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#bbf7d0';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = K.green;
  ctx.stroke();
  seg(ctx, [[cx - w * 0.12, cy + h * 0.17], [cx + w * 0.02, cy]], K.green, 3);
  const n = Math.round(f.rate * 14);
  for (let i = 0; i < n; i++) {
    const bx = cx + Math.sin(i * 7.3) * w * 0.08;
    const by = cy + h * 0.18 - (((m.t * 40 + i * 37) % (h * 0.5)) + h * 0.01);
    dot(ctx, bx, by, 4, 'rgba(37,99,235,0.7)', K.blue);
  }
  // Three factor bars on the right.
  const px = w * 0.58;
  const rows: [string, number, string][] = [
    [tr(d, 'الضوء', 'Light'), f.lf, K.amber],
    [tr(d, 'ثاني أكسيد الكربون', 'CO₂'), f.cf, K.blue],
    [tr(d, 'الحرارة', 'Temperature'), f.tf, K.red],
    [tr(d, 'المعدل الناتج', 'Output rate'), f.rate, K.green],
  ];
  rows.forEach(([name, v, c], i) => {
    const y = 110 + i * 48;
    label(ctx, name, d.isAr ? w - 26 : px, y, { size: 12, color: K.sub, weight: 700, align: d.isAr ? 'right' : 'left' });
    meter(ctx, px, y + 12, w - px - 26, 12, v, c);
  });
}

export const photosynthesisRate = {
  animated: true,
  create: phCreate,
  draw: phDraw,
} satisfies SimModule;

/* ---------- enzyme kinetics ---------- */
function enzymeV(S: number, Vmax: number, Km: number, I: number, Ki: number): number {
  return (Vmax * S) / (Km * (1 + I / Ki) + S);
}

function enCreate(p: Params): SimModel {
  const S = clamp(num(p, 'S', 20), 0, 100);
  const Vmax = clamp(num(p, 'Vmax', 60), 10, 100);
  const Km = clamp(num(p, 'Km', 10), 1, 50);
  const I = clamp(num(p, 'inhibitor', 0), 0, 10);
  const Ki = clamp(num(p, 'Ki', 5), 0.5, 20);
  const m: SimModel = {
    step() {},
    readouts() {
      const v0 = enzymeV(S, Vmax, Km, 0, Ki);
      const v1 = enzymeV(S, Vmax, Km, I, Ki);
      return [
        ro('v0', 'السرعة بدون مثبط', 'Speed without inhibitor', v0, 'µmol/min', 1),
        ro('v1', 'السرعة مع المثبط', 'Speed with inhibitor', v1, 'µmol/min', 1),
        ro('kmApp', 'Km الظاهري', 'Apparent Km', Km * (1 + I / Ki), 'mM', 1),
        ro('drop', 'نسبة النقص في السرعة', 'Drop in speed', v0 > 0 ? (100 * (v0 - v1)) / v0 : 0, '%', 0),
      ];
    },
  };
  return m;
}

function enDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'حركية الإنزيم والمثبط التنافسي', 'Enzyme kinetics with a competitive inhibitor'));
  const S = clamp(num(prm, 'S', 20), 0, 100);
  const Vmax = clamp(num(prm, 'Vmax', 60), 10, 100);
  const Km = clamp(num(prm, 'Km', 10), 1, 50);
  const I = clamp(num(prm, 'inhibitor', 0), 0, 10);
  const Ki = clamp(num(prm, 'Ki', 5), 0.5, 20);
  const pl = plot(ctx, [58, 56, w - 26, h - 70], [0, 100], [0, Vmax * 1.2], tr(d, 'المادة المتفاعلة [S] (mM)', 'Substrate [S] (mM)'), tr(d, 'السرعة v', 'Speed v'));
  strokeFn(ctx, pl, (x) => enzymeV(x, Vmax, Km, 0, Ki), 0, 100, 0, Vmax * 1.2, K.green, 2.8);
  strokeFn(ctx, pl, (x) => enzymeV(x, Vmax, Km, I, Ki), 0, 100, 0, Vmax * 1.2, K.red, 2.5, [7, 5]);
  seg(ctx, [[pl.X(S), pl.Y(0)], [pl.X(S), pl.Y(enzymeV(S, Vmax, Km, 0, Ki))]], K.faint, 1, [3, 3]);
  dot(ctx, pl.X(S), pl.Y(enzymeV(S, Vmax, Km, 0, Ki)), 5, K.green, '#ffffff');
  dot(ctx, pl.X(S), pl.Y(enzymeV(S, Vmax, Km, I, Ki)), 5, K.red, '#ffffff');
  legend(ctx, pl.x0 + 14, pl.y0 + 12, K.green, tr(d, 'بدون مثبط', 'No inhibitor'));
  legend(ctx, pl.x0 + 14, pl.y0 + 28, K.red, tr(d, 'مع المثبط', 'With inhibitor'));
}

export const enzymeKinetics = {
  animated: false,
  create: enCreate,
  draw: enDraw,
} satisfies SimModule;

/* ---------- blood circulation ---------- */
interface BC extends SimModel {
  t: number;
  hr: number;
  sv: number;
}

function bcCreate(p: Params): SimModel {
  const m: BC = {
    t: 0,
    hr: clamp(num(p, 'heartRate', 72), 40, 180),
    sv: clamp(num(p, 'strokeVolume', 70), 50, 100),
    step(dt: number) {
      m.t += clamp(dt, 0, 0.1);
    },
    readouts() {
      const co = (m.hr * m.sv) / 1000;
      return [
        ro('co', 'الناتج القلبي (لتر/دقيقة)', 'Cardiac output (L/min)', co, 'L/min', 2),
        ro('bpm', 'ضربات القلب', 'Heart rate', m.hr, 'bpm', 0),
        ro('sv', 'حجم الضخة', 'Stroke volume', m.sv, 'mL', 0),
        ro('day', 'الدم الذي يضخه القلب في اليوم', 'Blood pumped per day', (co * 1440) / 1000, 'ألف لتر', 1),
      ];
    },
  };
  return m;
}

function bcDraw(d: DrawCtx, model: SimModel, prm: Params): void {
  const m = model as BC;
  const { ctx, w, h } = d;
  card(d, tr(d, 'الدورة الدموية', 'Blood circulation'));
  const hr = clamp(num(prm, 'heartRate', 72), 40, 180);
  const cx = w * 0.45;
  const cy = h * 0.52;
  const lungs = [cx - w * 0.2, cy - h * 0.25];
  const body = [cx + w * 0.22, cy + h * 0.2];
  const H = [cx, cy];
  // Organs.
  ctx.beginPath();
  ctx.ellipse(lungs[0] ?? 0, lungs[1] ?? 0, w * 0.08, h * 0.12, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#bae6fd';
  ctx.fill();
  label(ctx, tr(d, 'الرئتان', 'Lungs'), lungs[0] ?? 0, (lungs[1] ?? 0) - h * 0.17, { size: 12, color: K.sub, align: 'center' });
  box(ctx, (body[0] ?? 0) - w * 0.1, (body[1] ?? 0) - h * 0.09, w * 0.2, h * 0.18, 14, '#fee2e2', K.red);
  label(ctx, tr(d, 'باقي الجسم', 'Body'), body[0] ?? 0, (body[1] ?? 0) + h * 0.13, { size: 12, color: K.sub, align: 'center' });
  dot(ctx, cx - 10, cy, 18, K.red);
  dot(ctx, cx + 10, cy, 18, '#be123c');
  label(ctx, tr(d, 'القلب', 'Heart'), cx, cy + h * 0.13, { size: 12, color: K.sub, align: 'center' });
  // Loop: heart -> lungs -> heart -> body -> heart. Six dots travel the loop, blue on the way to the lungs.
  const nodes = [H, lungs, H, body, H];
  for (let j = 0; j < 6; j++) {
    const u = ((m.t * hr) / 60 / 2 + j / 6) % 1;
    const s = u * 4;
    const i = Math.min(3, Math.floor(s));
    const a = nodes[i] ?? H;
    const b = nodes[i + 1] ?? H;
    const f = s - i;
    const toLung = i === 0;
    dot(ctx, (a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * f, (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * f, 5, toLung ? K.blue : K.red, '#ffffff');
  }
  label(ctx, tr(d, 'أزرق: دم قليل الأكسجين (إلى الرئتين)، أحمر: دم غني بالأكسجين', 'Blue: low-oxygen blood to lungs. Red: oxygen-rich blood'), w / 2, h - 30, { size: 11, color: K.sub, align: 'center' });
}

export const bloodCirculation = {
  animated: true,
  create: bcCreate,
  draw: bcDraw,
} satisfies SimModule;

/* ---------- neuron action potential (Hodgkin-Huxley) ---------- */
interface AP extends SimModel {
  tms: number;
  acc: number;
  V: number;
  mg: number;
  hg: number;
  ng: number;
  trace: number[][];
  stimI: number;
  stimDur: number;
  gscale: number;
}

function vtrap(x: number, y: number): number {
  return Math.abs(x / y) < 1e-6 ? y * (1 - x / (2 * y)) : x / (1 - Math.exp(-x / y));
}

function apCreate(p: Params): SimModel {
  const V0 = -65;
  const am = 0.1 * vtrap(V0 + 40, 10);
  const bm = 4 * Math.exp(-(V0 + 65) / 18);
  const ah = 0.07 * Math.exp(-(V0 + 65) / 20);
  const bh = 1 / (1 + Math.exp(-(V0 + 35) / 10));
  const an = 0.01 * vtrap(V0 + 55, 10);
  const bn = 0.125 * Math.exp(-(V0 + 65) / 80);
  const m: AP = {
    tms: 0,
    acc: 0,
    V: V0,
    mg: am / (am + bm),
    hg: ah / (ah + bh),
    ng: an / (an + bn),
    trace: [[0, V0]],
    stimI: clamp(num(p, 'current', 10), 0, 20),
    stimDur: clamp(num(p, 'duration', 2), 0.5, 10),
    gscale: clamp(num(p, 'gNa', 1), 0, 1.5),
    step(dt: number) {
      // Simulated time runs at 30 ms per real second; the membrane integrates at 0.01 ms.
      m.acc += clamp(dt, 0, 0.1) * 30;
      let guard = 0;
      while (m.acc >= 0.01 && guard < 20000) {
        m.acc -= 0.01;
        guard += 1;
        const h = 0.01;
        const V = m.V;
        const tl = m.tms % 50;
        const I = tl >= 2 && tl < 2 + m.stimDur ? m.stimI : 0;
        const a1 = 0.1 * vtrap(V + 40, 10);
        const b1 = 4 * Math.exp(-(V + 65) / 18);
        const a2 = 0.07 * Math.exp(-(V + 65) / 20);
        const b2 = 1 / (1 + Math.exp(-(V + 35) / 10));
        const a3 = 0.01 * vtrap(V + 55, 10);
        const b3 = 0.125 * Math.exp(-(V + 65) / 80);
        m.mg += h * (a1 * (1 - m.mg) - b1 * m.mg);
        m.hg += h * (a2 * (1 - m.hg) - b2 * m.hg);
        m.ng += h * (a3 * (1 - m.ng) - b3 * m.ng);
        const INa = 120 * m.gscale * m.mg ** 3 * m.hg * (V - 50);
        const IK = 36 * m.ng ** 4 * (V + 77);
        const IL = 0.3 * (V + 54.4);
        m.V = clamp(V + h * (I - INa - IK - IL), -120, 80);
        m.tms += h;
        if (Math.round(m.tms * 100) % 5 === 0) {
          m.trace.push([m.tms, m.V]);
          if (m.trace.length > 800) m.trace.shift();
        }
      }
    },
    readouts() {
      const peak = m.trace.reduce((acc, s) => Math.max(acc, s[1] ?? acc), -120);
      return [
        ro('V', 'جهد الغشاء الآن', 'Membrane voltage now', m.V, 'mV', 1),
        ro('peak', 'أعلى جهد في النافذة', 'Peak in window', peak, 'mV', 1),
        ro('m', 'بوابة الصوديوم m', 'Sodium gate m', m.mg, '', 3),
        ro('h', 'بوابة الصوديوم h', 'Sodium gate h', m.hg, '', 3),
        ro('n', 'بوابة البوتاسيوم n', 'Potassium gate n', m.ng, '', 3),
      ];
    },
  };
  return m;
}

function apDraw(d: DrawCtx, model: SimModel): void {
  const m = model as AP;
  const { ctx, w, h } = d;
  card(d, tr(d, 'جهد الفعل في الخلية العصبية', 'Neuron action potential'));
  const tEnd = m.tms;
  const pl = plot(ctx, [58, 56, w - 26, h - 70], [Math.max(0, tEnd - 40), Math.max(40, tEnd)], [-90, 60], tr(d, 'الزمن (ms)', 'Time (ms)'), tr(d, 'الجهد (mV)', 'Voltage (mV)'));
  seg(ctx, m.trace.map((s) => [pl.X(s[0] ?? 0), pl.Y(s[1] ?? 0)]), K.violet, 2.8);
  dot(ctx, pl.X(tEnd), pl.Y(m.V), 4, K.violet, '#ffffff');
  label(ctx, tr(d, 'نبضة التيار تفتح قنوات الصوديوم أولاً', 'The current pulse opens sodium channels first'), w / 2, h - 18, { size: 11, color: K.sub, align: 'center' });
}

export const actionPotential = {
  animated: true,
  create: apCreate,
  draw: apDraw,
} satisfies SimModule;

/* ---------- food pyramid ---------- */
function fpCreate(p: Params): SimModel {
  const E = clamp(num(p, 'energy', 10000), 1000, 100000);
  const eff = clamp(num(p, 'efficiency', 10), 5, 20) / 100;
  const levels = Math.round(clamp(num(p, 'levels', 4), 2, 4));
  return {
    step() {},
    readouts() {
      const out: ReturnType<typeof ro>[] = [];
      for (let i = 0; i < levels; i++) out.push(ro(`L${i}`, `الطاقة في المستوى ${i + 1}`, `Energy at level ${i + 1}`, E * eff ** i, 'kJ', 0));
      return out;
    },
  };
}

function fpDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'هرم الطاقة والسلسلة الغذائية', 'Energy pyramid and food chain'));
  const E = clamp(num(prm, 'energy', 10000), 1000, 100000);
  const eff = clamp(num(prm, 'efficiency', 10), 5, 20) / 100;
  const levels = Math.round(clamp(num(prm, 'levels', 4), 2, 4));
  const names = [
    tr(d, 'المنتجات (النباتات)', 'Producers (plants)'),
    tr(d, 'مستهلكات أولية (أعشاب)', 'Primary consumers'),
    tr(d, 'مستهلكات ثانوية', 'Secondary consumers'),
    tr(d, 'مستهلكات ثلاثية', 'Tertiary consumers'),
  ];
  const rowH = (h - 120) / levels;
  for (let i = 0; i < levels; i++) {
    const v = E * eff ** i;
    const bw = Math.max(70, (w * 0.75) * Math.sqrt(v / E));
    const y = 76 + (levels - 1 - i) * rowH;
    box(ctx, w / 2 - bw / 2, y + 6, bw, rowH - 12, 10, ['#86efac', '#fde68a', '#fdba74', '#fca5a5'][i] ?? K.grid);
    label(ctx, `${names[i] ?? ''}: ${fmt(v, 0)} kJ`, w / 2, y + rowH / 2, { size: 12, weight: 700, align: 'center' });
  }
  label(ctx, tr(d, `كل مستوى يحتفظ بحوالي ${fmt(eff * 100, 0)}% من طاقة اللي تحته`, `Each level keeps about ${fmt(eff * 100, 0)}% of the energy below`), w / 2, h - 22, { size: 12, color: K.sub, align: 'center' });
}

export const foodPyramid = {
  animated: false,
  create: fpCreate,
  draw: fpDraw,
} satisfies SimModule;

/* ---------- SIR epidemic ---------- */
interface SIR extends SimModel {
  t: number;
  S: number;
  I: number;
  R: number;
  beta: number;
  gamma: number;
  speed: number;
  acc: number;
  hist: number[][];
  next: number;
}

function sirCreate(p: Params): SimModel {
  const vacc = clamp(num(p, 'vaccinated', 0), 0, 80) / 100;
  const I0 = 0.01;
  const m: SIR = {
    t: 0,
    S: 1 - vacc - I0,
    I: I0,
    R: vacc,
    beta: clamp(num(p, 'beta', 0.5), 0.1, 1.5),
    gamma: clamp(num(p, 'gamma', 0.2), 0.05, 1),
    speed: clamp(num(p, 'speed', 5), 1, 20),
    acc: 0,
    hist: [[0, 1 - vacc - I0, I0, vacc]],
    next: 0.5,
    step(dt: number) {
      m.acc += clamp(dt, 0, 0.1) * m.speed;
      while (m.acc > 1e-9) {
        const h = Math.min(m.acc, 0.05);
        m.acc -= h;
        const f = (S: number, I: number): [number, number] => [-m.beta * S * I, m.beta * S * I - m.gamma * I];
        const [a1, b1] = f(m.S, m.I);
        const [a2, b2] = f(m.S + (h / 2) * a1, m.I + (h / 2) * b1);
        const [a3, b3] = f(m.S + (h / 2) * a2, m.I + (h / 2) * b2);
        const [a4, b4] = f(m.S + h * a3, m.I + h * b3);
        m.S = clamp(m.S + (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4), 0, 1);
        m.I = clamp(m.I + (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4), 0, 1);
        m.R = clamp(1 - m.S - m.I, 0, 1);
        m.t += h;
        if (m.t >= m.next) {
          m.next += 0.5;
          m.hist.push([m.t, m.S, m.I, m.R]);
          if (m.hist.length > 600) m.hist.shift();
        }
      }
    },
    readouts() {
      const R0 = m.beta / m.gamma;
      return [
        ro('day', 'اليوم', 'Day', m.t, '', 0),
        ro('S', 'المعرضون للعدوى', 'Susceptible', m.S * 100, '%', 1),
        ro('I', 'المصابون الآن', 'Infected now', m.I * 100, '%', 1),
        ro('R', 'المتعافون أو المطعّمون', 'Recovered or vaccinated', m.R * 100, '%', 1),
        ro('R0', 'رقم التكاثر الأساسي R0', 'Basic reproduction number R0', R0, '', 2),
        ro('thr', 'نسبة المناعة القطيعية المطلوبة', 'Herd immunity threshold', R0 > 1 ? (1 - 1 / R0) * 100 : 0, '%', 1),
      ];
    },
  };
  return m;
}

function sirDraw(d: DrawCtx, model: SimModel): void {
  const m = model as SIR;
  const { ctx, w, h } = d;
  card(d, tr(d, 'انتشار الوباء (نموذج SIR)', 'Epidemic spread (SIR model)'));
  const tEnd = m.hist.reduce((acc, s) => Math.max(acc, s[0] ?? 0), 0);
  const pl = plot(ctx, [58, 56, w - 26, h - 70], [0, Math.max(20, tEnd)], [0, 1], tr(d, 'الأيام', 'Days'), '');
  yTitle(ctx, tr(d, 'نسبة السكان', 'Share of people'), pl.x0, pl.y0, w, { size: 12 });
  seg(ctx, m.hist.map((s) => [pl.X(s[0] ?? 0), pl.Y(s[1] ?? 0)]), K.blue, 2.5);
  seg(ctx, m.hist.map((s) => [pl.X(s[0] ?? 0), pl.Y(s[2] ?? 0)]), K.red, 2.8);
  seg(ctx, m.hist.map((s) => [pl.X(s[0] ?? 0), pl.Y(s[3] ?? 0)]), K.green, 2.5);
  const third = (pl.x1 - pl.x0) / 3;
  fitLegend(ctx, pl.x0 + 6, h - 16, K.blue, tr(d, 'معرضون', 'Susceptible'), false, pl.x0, pl.x0 + third - 4);
  fitLegend(ctx, pl.x0 + third + 6, h - 16, K.red, tr(d, 'مصابون', 'Infected'), false, pl.x0 + third, pl.x0 + 2 * third - 4);
  fitLegend(ctx, pl.x0 + 2 * third + 6, h - 16, K.green, tr(d, 'متعافون/مطعّمون', 'Recovered/vaccinated'), false, pl.x0 + 2 * third, pl.x1);
}

export const sirEpidemic = {
  animated: true,
  create: sirCreate,
  draw: sirDraw,
} satisfies SimModule;
