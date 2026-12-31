import type { DrawCtx, Params, Readout, SimModel, SimModule } from '../types';
import { clear, line, text } from '../core/draw';
import { COLORS, num, rng } from './util';

/**
 * Particles in a box, one simple model for all three phases. Solid: each particle is held to its
 * lattice site by a spring. Liquid: particles fall under gravity and settle at the bottom. Gas:
 * free flight. Speed grows with the square root of temperature. There are no particle-particle
 * forces, so this shows the idea of the phases rather than exact melting and boiling points.
 */
const MELT_K = 273;
const BOIL_K = 373;
const SIDE = 6;
const SPRING = 100;
const DAMP = 0.6;
const GRAVITY = 0.6;

type Phase = 'solid' | 'liquid' | 'gas';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  sx: number;
  sy: number;
}

interface StatesModel extends SimModel {
  phase: Phase;
  parts: Particle[];
}

function phaseOf(T: number): Phase {
  if (T < MELT_K) return 'solid';
  return T < BOIL_K ? 'liquid' : 'gas';
}

function create(p: Params): SimModel {
  const T = Math.max(1, num(p, 'temperature', 250));
  const phase = phaseOf(T);
  const rand = rng(42);
  const speed = (phase === 'solid' ? 0.45 : phase === 'liquid' ? 0.22 : 0.32) * Math.sqrt(T / 300);
  const parts: Particle[] = [];
  for (let i = 0; i < SIDE * SIDE; i++) {
    const col = i % SIDE;
    const row = Math.floor(i / SIDE);
    const sx = 0.1 + (0.8 * col) / (SIDE - 1);
    const sy = 0.1 + (0.8 * row) / (SIDE - 1);
    const a = rand() * Math.PI * 2;
    const mag = speed * (0.6 + 0.8 * rand());
    let x = sx;
    let y = sy;
    if (phase === 'liquid') {
      x = 0.05 + 0.9 * rand();
      y = 0.05 + 0.55 * rand();
    } else if (phase === 'gas') {
      x = 0.05 + 0.9 * rand();
      y = 0.05 + 0.9 * rand();
    }
    parts.push({ x, y, vx: Math.cos(a) * mag, vy: Math.sin(a) * mag, sx, sy });
  }
  const m: StatesModel = {
    phase,
    parts,
    step(dt: number) {
      for (const q of parts) {
        if (phase === 'solid') {
          q.vx += (-SPRING * (q.x - q.sx) - DAMP * q.vx) * dt;
          q.vy += (-SPRING * (q.y - q.sy) - DAMP * q.vy) * dt;
        } else if (phase === 'liquid') {
          q.vy -= GRAVITY * dt;
        }
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        if (q.x < 0) {
          q.x = -q.x;
          q.vx = Math.abs(q.vx);
        }
        if (q.x > 1) {
          q.x = 2 - q.x;
          q.vx = -Math.abs(q.vx);
        }
        if (q.y < 0) {
          q.y = -q.y;
          q.vy = Math.abs(q.vy);
        }
        if (q.y > 1) {
          q.y = 2 - q.y;
          q.vy = -Math.abs(q.vy);
        }
      }
    },
    readouts(): Readout[] {
      const avg = parts.reduce((s, q) => s + Math.hypot(q.vx, q.vy), 0) / parts.length;
      return [
        { key: 'T', label: { ar: 'درجة الحرارة', en: 'Temperature' }, value: T, unit: 'K', digits: 0 },
        { key: 'speed', label: { ar: 'متوسط السرعة (نسبي)', en: 'Average speed (relative)' }, value: avg, digits: 2 },
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel) {
    const s = model as StatesModel;
    const { ctx, w, h, isAr } = d;
    clear(ctx, w, h);
    const bs = Math.max(60, Math.min(w - 40, h - 60));
    const x0 = (w - bs) / 2;
    const y0 = 40;
    const X = (x: number) => x0 + x * bs;
    const Y = (y: number) => y0 + (1 - y) * bs;
    if (s.phase === 'liquid') {
      ctx.fillStyle = 'rgba(14,165,233,0.14)';
      ctx.fillRect(x0, Y(0.6), bs, Y(0) - Y(0.6));
    }
    ctx.strokeStyle = 'rgba(15,23,42,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, y0, bs, bs);
    if (s.phase === 'solid') {
      s.parts.forEach((q, i) => {
        const right = i % SIDE < SIDE - 1 ? s.parts[i + 1] : undefined;
        const below = i + SIDE < s.parts.length ? s.parts[i + SIDE] : undefined;
        for (const n of [right, below]) {
          if (n) line(ctx, [[X(q.x), Y(q.y)], [X(n.x), Y(n.y)]], 'rgba(15,23,42,0.25)', 2);
        }
      });
    }
    const r = Math.max(3, bs * 0.025);
    for (const q of s.parts) {
      ctx.beginPath();
      ctx.arc(X(q.x), Y(q.y), r, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.accent;
      ctx.fill();
    }
    const label = s.phase === 'solid' ? (isAr ? 'صلب' : 'Solid') : s.phase === 'liquid' ? (isAr ? 'سائل' : 'Liquid') : (isAr ? 'غاز' : 'Gas');
    text(ctx, label, isAr ? w - 14 : 14, 16, { size: 16, align: isAr ? 'right' : 'left', color: COLORS.ink });
  },
} satisfies SimModule;
