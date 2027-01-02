import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { card, clamp, K, dot, fmt, label, ro, seg } from './kit';
import { num, rng } from '../util';

const GEN_TIME = 0.8; // s between generations
const CAP = 600; // nuclei drawn at most
const MAX_GEN = 10;

interface FS extends SimModel {
  t: number;
  k: number;
  // gens[g] = number of fissioning nuclei in generation g, parents[g][i] = index of parent in generation g-1
  gens: number[];
  parents: number[][];
}

// Build the branching tree once with a seeded generator.
// Each fission releases floor(k) + Bernoulli(frac(k)) neutrons.
function build(k: number): { gens: number[]; parents: number[][] } {
  const rand = rng(11);
  const gens = [1];
  const parents: number[][] = [[]];
  let total = 1;
  for (let g = 1; g <= MAX_GEN && total < CAP; g++) {
    const par: number[] = [];
    for (let i = 0; i < gens[g - 1]; i++) {
      const base = Math.floor(k);
      const n = base + (rand() < k - base ? 1 : 0);
      for (let j = 0; j < n && total + par.length < CAP; j++) par.push(i);
    }
    if (par.length === 0) break;
    gens.push(par.length);
    parents.push(par);
    total += par.length;
  }
  return { gens, parents };
}

function create(p: Params): SimModel {
  const k = clamp(num(p, 'k', 1.2), 0.5, 2);
  const tree = build(k);
  const m: FS = {
    t: 0,
    k,
    gens: tree.gens,
    parents: tree.parents,
    step(dt: number) {
      m.t += dt;
    },
    readouts() {
      const gen = Math.min(m.gens.length - 1, Math.floor(m.t / GEN_TIME));
      let total = 0;
      for (let g = 0; g <= gen; g++) total += m.gens[g];
      const behaviour = k < 1 ? 0 : k === 1 ? 1 : 2;
      return [
        ro('gen', 'الجيل الحالي', 'Current generation', gen, '', 0),
        ro('total', 'عدد الانشطارات حتى الآن', 'Fissions so far', total, '', 0),
        ro('k', 'معامل التكاثر k', 'Multiplication factor k', k, '', 2),
        ro('mode', 'السلوك (0 يتلاشى، 1 ثابت، 2 يتضاعف)', 'Behaviour (0 dies, 1 steady, 2 grows)', behaviour, '', 0),
      ];
    },
  };
  return m;
}

export default {
  animated: true,
  create,
  draw(d: DrawCtx, model: SimModel, params: Params) {
    const m = model as FS;
    const { ctx, w, h } = d;
    const t = (ar: string, en: string) => (d.isAr ? ar : en);
    card(d, t('سلسلة الانشطار النووي', 'Nuclear fission chain reaction'));
    const k = clamp(num(params, 'k', 1.2), 0.5, 2);
    const gen = Math.min(m.gens.length - 1, Math.floor(m.t / GEN_TIME));
    const top = 76;
    const bot = h - 62;
    const rows = Math.max(1, m.gens.length - 1);
    const rowY = (g: number) => top + (g * (bot - top)) / rows;
    // Horizontal position of item i among n items in a generation.
    const colX = (i: number, n: number) => (w * (i + 1)) / (n + 1);
    // Links from each parent to its children (shown for generations reached so far).
    for (let g = 1; g <= gen; g++) {
      const np = m.gens[g - 1];
      const ny = m.gens[g];
      m.parents[g].forEach((p, i) => {
        seg(ctx, [[colX(p, np), rowY(g - 1)], [colX(i, ny), rowY(g)]], K.faint, 1);
      });
    }
    for (let g = 0; g <= gen; g++) {
      for (let i = 0; i < m.gens[g]; i++) {
        dot(ctx, colX(i, m.gens[g]), rowY(g), 5, g === gen ? K.red : K.amber, '#ffffff');
      }
    }
    const beh = k < 1 ? t('التفاعل يتلاشى', 'Reaction dies out') : k === 1 ? t('تفاعل ثابت', 'Steady reaction') : t('تفاعل متزايد', 'Reaction grows');
    label(ctx, beh, w / 2, h - 36, { size: 13, color: K.ink, align: 'center', weight: 700 });
    label(ctx, t(`معامل التكاثر k = ${fmt(k, 2)}  ·  الجيل ${gen}`, `k = ${fmt(k, 2)}  ·  generation ${gen}`), w / 2, h - 16, { size: 12, color: K.sub, align: 'center' });
    label(ctx, t('كل نقطة نواة تنشطر وتعطي نيوترونات', 'Each dot is a nucleus; each split releases neutrons'), 26, top - 20, { size: 11, color: K.sub, align: 'left' });
  },
} satisfies SimModule;
