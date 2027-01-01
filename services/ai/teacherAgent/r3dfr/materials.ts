/**
 * Materials for r3Dfr. The rasteriser has no transparency, so glass is a light tint with a hard highlight,
 * and metal is a grey tint with a sharp highlight. Paper is matte.
 */
import type { Gloss, Vec3 } from '../model3d/geom';

export const MATERIAL_IDS = ['plastic', 'metal', 'glass', 'paper'] as const;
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
};

export function materialLook(id: MaterialId, base: Vec3): { color: Vec3; gloss: Gloss } {
  const l = LOOKS[id];
  const mix = (i: number): number => base[i]! * (1 - l.amount) + l.tint[i]! * l.amount;
  return { color: [mix(0), mix(1), mix(2)], gloss: l.gloss };
}
