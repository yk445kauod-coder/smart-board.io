import { fitLabel, fitLegend } from './layout';
import type { Bar, DrawCtx, Params, SimModel, SimModule } from '../../types';
import { K, card, clamp, dot, fmt, label, plot, ro, seg, tr } from './kit';
import { num } from '../util';

interface NS extends SimModel {
  s: number;
  gen: number;
  p: number;
  acc: number;
  hist: number[];
}

/** Mean fitness when the light genotype aa has fitness 1 - s and the others have fitness 1. */
function meanFitness(p: number, s: number): number {
  const q = 1 - p;
  return 1 - s * q * q;
}

function create(prm: Params): SimModel {
  const s = clamp(num(prm, 's', 0.3), 0, 0.95);
  const p0 = clamp(num(prm, 'p0', 0.5), 0.05, 0.95);
  const speed = clamp(num(prm, 'speed', 2), 0.5, 6);
  const m: NS = {
    s,
    gen: 0,
    p: p0,
    acc: 0,
    hist: [p0],
    step(dt: number) {
      m.acc += clamp(dt, 0, 0.1) * speed;
      while (m.acc >= 1) {
        m.acc -= 1;
        const w = meanFitness(m.p, m.s);
        // Selection against aa: p' = p(p + q) / w̄ = p / w̄.
        m.p = w > 1e-9 ? clamp(m.p / w, 0, 1) : m.p;
        m.gen += 1;
        m.hist.push(m.p);
        if (m.hist.length > 300) m.hist.shift();
      }
    },
    readouts() {
      const q = 1 - m.p;
      return [
        ro('gen', 'عدد الأجيال', 'Generations', m.gen, '', 0),
        ro('p', 'تردد الأليل الداكن p', 'Dark allele frequency p', m.p, '', 3),
        ro('q', 'تردد الأليل الفاتح q', 'Light allele frequency q', q, '', 3),
        ro('het', 'الأفراد المختلطة (Aa) 2pq', 'Heterozygotes (Aa) 2pq', 2 * m.p * q, '', 3),
        ro('wbar', 'متوسط اللياقة', 'Mean fitness', meanFitness(m.p, m.s), '', 3),
      ];
    },
    bars(): Bar[] {
      return [
        { key: 'p', label: { ar: 'الداكن p', en: 'Dark p' }, value: m.p, max: 1, color: K.violet },
        { key: 'light', label: { ar: 'الفاتح q²', en: 'Light q²' }, value: (1 - m.p) ** 2, max: 1, color: K.amber },
      ];
    },
  };
  return m;
}

function rabbit(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, dark: boolean): void {
  ctx.save();
  ctx.fillStyle = dark ? K.ink : '#f8fafc';
  ctx.strokeStyle = dark ? K.ink : '#94a3b8';
  ctx.lineWidth = 1.2;
  const parts: [number, number, number, number][] = [
    [x, y, r, r],
    [x - r * 0.45, y - r * 1.05, r * 0.22, r * 0.6],
    [x + r * 0.45, y - r * 1.05, r * 0.22, r * 0.6],
  ];
  for (const [cx, cy, rx, ry] of parts) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const m = model as NS;
    const { ctx, w, h } = d;
    card(d, tr(d, 'الانتخاب الطبيعي: الأرانب والأليلات', 'Natural selection: rabbits and alleles'));
    const q = 1 - m.p;
    const dark = Math.round(60 * (1 - q * q));
    const cols = 10;
    const rows = 6;
    const gx = 30;
    const gy = 64;
    const gw = w * 0.44;
    const gh = h * 0.5;
    const r = Math.min(gw / cols, gh / rows) * 0.36;
    for (let i = 0; i < 60; i++) {
      const c = i % cols;
      const rw = Math.floor(i / cols);
      rabbit(ctx, gx + (c + 0.5) * (gw / cols), gy + (rw + 0.7) * (gh / rows), r, (i * 7) % 60 < dark);
    }
        fitLegend(ctx, d.isAr ? w * 0.5 - 4 : gx + 4, h - 46, K.ink, tr(d, 'داكن (AA أو Aa)', 'Dark (AA or Aa)'), d.isAr, gx, w * 0.5 - 4);
    fitLegend(ctx, d.isAr ? w * 0.5 - 4 : gx + 4, h - 28, '#cbd5e1', tr(d, 'فاتح (aa)', 'Light (aa)'), d.isAr, gx, w * 0.5 - 4);
    const pl = plot(ctx, [w * 0.55, 64, w - 26, h - 70], [0, Math.max(10, m.gen)], [0, 1], tr(d, 'الجيل', 'Generation'), 'p');
    const n = m.hist.length;
    const pts = m.hist.map((v, i) => [pl.X(Math.max(0, m.gen - (n - 1 - i))), pl.Y(v)]);
    seg(ctx, pts, K.violet, 2.5);
    dot(ctx, pl.X(m.gen), pl.Y(m.p), 4, K.violet);
    fitLabel(ctx, tr(d, `ضغط الاختيار s = ${fmt(m.s, 2)}`, `Selection s = ${fmt(m.s, 2)}`), w * 0.55, w - 26, h - 18, { size: 12, color: K.sub, align: 'center' });
  },
} satisfies SimModule;
