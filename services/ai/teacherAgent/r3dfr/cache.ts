/**
 * Cache keys for r3Dfr (Realtime 3D Frame-by-Frame Rendering) atlases. The key is a content hash of the outline, depth, material and colour, plus the
 * device tier, so the same element never renders twice. Bump R3DFR_ENGINE when the renderer or mesh changes.
 */
import type { Pt } from './mesh';

export const R3DFR_ENGINE = 'r3dfr-3';

export interface KeyInput {
  points: Pt[];
  depth: number;
  material: string;
  color: string;
  text?: string;
}

/** FNV-1a 32-bit over a string, from a chosen seed. Two seeds give a 64-bit key. */
function fnv(text: string, seed: number): string {
  let h = seed;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function r3dfrKey(spec: KeyInput, tierId: string): string {
  const text = JSON.stringify([spec.points, spec.depth, spec.material, spec.color, spec.text ?? '']);
  return [R3DFR_ENGINE, fnv(text, 0x811c9dc5), fnv(text, 0x9e3779b9), tierId].join('|');
}
