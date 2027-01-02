/**
 * Materials for r3Dfr. The software rasteriser has no transparency, so glass is a light tint with a hard highlight,
 * and metal is a grey tint with a sharp highlight. Paper is matte. The WebGL backend (threeFrames.ts) reads the same
 * ids and builds physically based materials from them.
 */
import type { Gloss, Vec3 } from '../model3d/geom';

export const MATERIAL_IDS = ['plastic', 'metal', 'glass', 'paper', 'gold', 'wood', 'rubber', 'chrome', 'marble', 'neon'] as const;
export type MaterialId = (typeof MATERIAL_IDS)[number];
export const DEFAULT_MATERIAL: MaterialId = 'plastic';

interface LookDef {
  gloss: Gloss;
  tint: Vec3;
  /** How far the element colour is pulled towards the tint (0 = keep colour). */
  amount: number;
}

const LOOKS: Record<MaterialId, LookDef> = {
  plastic: { gloss: { amount: 0.32, exp: 40 }, tint: [1, 1, 1], amount: 0 },
  metal: { gloss: { amount: 0.9, exp: 64 }, tint: [0.72, 0.74, 0.78], amount: 0.6 },
  glass: { gloss: { amount: 0.75, exp: 110 }, tint: [0.8, 0.95, 1], amount: 0.45 },
  paper: { gloss: { amount: 0.02, exp: 4 }, tint: [1, 0.98, 0.94], amount: 0.5 },
  gold: { gloss: { amount: 0.95, exp: 80 }, tint: [0.9, 0.72, 0.32], amount: 0.8 },
  wood: { gloss: { amount: 0.1, exp: 8 }, tint: [0.62, 0.38, 0.2], amount: 0.6 },
  rubber: { gloss: { amount: 0.03, exp: 4 }, tint: [0.1, 0.1, 0.1], amount: 0.7 },
  chrome: { gloss: { amount: 0.98, exp: 120 }, tint: [0.92, 0.94, 0.97], amount: 0.7 },
  marble: { gloss: { amount: 0.3, exp: 30 }, tint: [0.96, 0.95, 0.93], amount: 0.3 },
  neon: { gloss: { amount: 0.1, exp: 10 }, tint: [1, 1, 1], amount: 0 },
};

export function materialLook(id: MaterialId, base: Vec3): { color: Vec3; gloss: Gloss } {
  const l = LOOKS[id];
  const mix = (i: number): number => base[i]! * (1 - l.amount) + l.tint[i]! * l.amount;
  return { color: [mix(0), mix(1), mix(2)], gloss: l.gloss };
}
