/**
 * Where the live viewer gets its GLB for a model on the board. Ready-made library
 * models have a file in the library manifest. Education models (water molecule,
 * animal cell, heart, solar system, ...) are built procedurally, so their GLB is
 * written in memory from the same kit the board uses, and freed when the viewer closes.
 */
import { eduById } from '../edu/index';
import { modelToGlb } from '../edu/glb';

/** True when the live viewer can show this designed model (an education model). */
export function hasEduViewer(modelId: string): boolean {
  return eduById(modelId) !== undefined;
}

/** An object URL for the education model's GLB, or null when the id is not an education model. Caller revokes it. */
export function eduViewerUrl(modelId: string): string | null {
  const m = eduById(modelId);
  if (!m) return null;
  const bytes = modelToGlb(m);
  return URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'model/gltf-binary' }));
}
