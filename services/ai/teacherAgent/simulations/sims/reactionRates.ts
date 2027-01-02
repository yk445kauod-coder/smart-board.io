import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { clear, line, text } from '../core/draw';
import { COLORS, num, rng } from './util';

/**
 * Molecules A and B move in a box and collide elastically. An A-B collision reacts (both become
 * product C) only when its relative energy reaches the activation energy. Higher temperature means
 * faster molecules, so more collisions pass that threshold and the product forms faster.
 */
const RADIUS = 0.025;
const KIND_COLOR = ['#2563eb', '#ea580c', '#16a34a'];
const SAMPLE_EVERY = 0.25;
const MAX_SAMPLES = 240;

interface Molecule {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 0 | 1 | 2;
}

interface RateModel extends SimModel {
  mols: Molecule[];
  products: number;
  time: number;
  nextSample: number;
  history: number[];
}

function create(p: Params): SimModel {
  const T = Math.max(1, num(p, 'temperature', 300));
  const N = Math.max(2, Math.round(num(p, 'particles', 30)));
  const Ea = Math.max(0, num(p, 'activation', 0.3));
  const rand = rng(7);
  const speed = 0.35 * Math.sqrt(T / 300);
  const mols: Molecule[] = [];
  for (let i = 0; i < N; i++) {
    const a = rand() * Math.PI * 2;
    mols.push({
      x: 0.05 + 0.9 * rand(),
      y: 0.05 + 0.9 * rand(),
      vx: Math.cos(a) * speed * (0.5 + rand()),
      vy: Math.sin(a) * speed * (0.5 + rand()),
      kind: i % 2 === 0 ? 0 : 1,
    });
  }
  const m: RateModel = {
    mols,
    products: 0,
    time: 0,
    nextSample: SAMPLE_EVERY,
    history: [0],
    step(dt: number) {
      for (const q of mols) {
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        if (q.x < RADIUS) {
          q.x = 2 * RADIUS - q.x;
          q.vx = Math.abs(q.vx);
        }
        if (q.x > 1 - RADIUS) {
          q.x = 2 * (1 - RADIUS) - q.x;
          q.vx = -Math.abs(q.vx);
        }
        if (q.y < RADIUS) {
          q.y = 2 * RADIUS - q.y;
          q.vy = Math.abs(q.vy);
        }
        if (q.y > 1 - RADIUS) {
          q.y = 2 * (1 - RADIUS) - q.y;
          q.vy = -Math.abs(q.vy);
        }
      }
      const minD2 = (2 * RADIUS) * (2 * RADIUS);
      for (let i = 0; i < mols.length; i++) {
        const a = mols[i];
        if (!a) continue;
        for (let j = i + 1; j < mols.length; j++) {
          const b = mols[j];
          if (!b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= minD2 || d2 < 1e-12) continue;
          const dvx = a.vx - b.vx;
          const dvy = a.vy - b.vy;
          if (dvx * dx + dvy * dy <= 0) continue;
          const energy = dvx * dvx + dvy * dvy;
          if (energy >= Ea && a.kind + b.kind === 1) {
            a.kind = 2;
            b.kind = 2;
            m.products += 1;
          }
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          const vn = dvx * nx + dvy * ny;
          a.vx -= vn * nx;
          a.vy -= vn * ny;
          b.vx += vn * nx;
          b.vy += vn * ny;
        }
      }
      m.time += dt;
      if (m.time >= m.nextSample) {
        m.history.push(m.products);
        if (m.history.length > MAX_SAMPLES) m.history.shift();
        m.nextSample += SAMPLE_EVERY;
      }
    },
    readouts(): Readout[] {
      return [
        { key: 'products', label: { ar: 'عدد جزيئات الناتج', en: 'Product molecules' }, value: m.products, digits: 0 },
        { key: 'rate', label: { ar: 'سرعة التكوين (تقريبي)', en: 'Formation rate (approx.)' }, value: m.time > 0.5 ? m.products / m.time : 0, unit: '/s', digits: 2 },
        { key: 'T', label: { ar: 'درجة الحرارة', en: 'Temperature' }, value: T, unit: 'K', digits: 0 },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const s = model as RateModel;
    const { ctx, w, h, isAr } = d;
    clear(ctx, w, h);
    const bs = Math.max(80, Math.min(w - 32, h * 0.6));
    const x0 = (w - bs) / 2;
    const y0 = 34;
    ctx.strokeStyle = 'rgba(15,23,42,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, y0, bs, bs);
    const r = Math.max(3, RADIUS * bs);
    for (const q of s.mols) {
      ctx.beginPath();
      ctx.arc(x0 + q.x * bs, y0 + q.y * bs, r, 0, Math.PI * 2);
      ctx.fillStyle = KIND_COLOR[q.kind] ?? COLORS.ink;
      ctx.fill();
    }
    text(ctx, isAr ? 'أ + ب → ج' : 'A + B → C', w / 2, 16, { size: 15, align: 'center', weight: 700, color: COLORS.ink });
    const gy0 = y0 + bs + 26;
    const gh = h - gy0 - 18;
    const gx0 = 44;
    const gx1 = w - 16;
    if (gh > 30) {
      ctx.strokeStyle = 'rgba(15,23,42,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx0, gy0);
      ctx.lineTo(gx0, gy0 + gh);
      ctx.lineTo(gx1, gy0 + gh);
      ctx.stroke();
      const max = Math.max(5, ...s.history);
      const pts = s.history.map((v, i): [number, number] => [
        gx0 + (i / (MAX_SAMPLES - 1)) * (gx1 - gx0),
        gy0 + gh - (v / max) * gh,
      ]);
      line(ctx, pts, COLORS.warm, 2.5);
      text(ctx, isAr ? 'الناتج عبر الزمن' : 'Product over time', gx0, gy0 - 10, { size: 12, color: COLORS.muted, align: isAr ? 'right' : 'left' });
    }
  },
} satisfies SimModule;
