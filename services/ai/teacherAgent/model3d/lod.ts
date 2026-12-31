/**
 * Device quality tiers. A weak device gets fewer, smaller frames and a lower
 * cache budget. Choosing a tier never changes the model, only the detail.
 */

export type TierId = 'low' | 'mid' | 'high';

export interface Tier {
  id: TierId;
  frames: number;
  width: number;
  height: number;
  fps: number;
  /** Supersampling per axis before the box filter. */
  ss: number;
  /** Byte budget for decoded atlases in memory. */
  memoryBytes: number;
}

export const TIERS: Record<TierId, Tier> = {
  low: { id: 'low', frames: 24, width: 256, height: 256, fps: 15, ss: 2, memoryBytes: 24 * 1024 * 1024 },
  mid: { id: 'mid', frames: 24, width: 512, height: 512, fps: 20, ss: 2, memoryBytes: 48 * 1024 * 1024 },
  high: { id: 'high', frames: 24, width: 512, height: 512, fps: 24, ss: 2, memoryBytes: 96 * 1024 * 1024 },
};

export interface DeviceHints {
  cores?: number;
  memoryGB?: number;
  saveData?: boolean;
}

export function chooseTier(h: DeviceHints): Tier {
  if (h.saveData) return TIERS.low;
  const cores = h.cores ?? 4;
  const mem = h.memoryGB ?? 4;
  if (cores <= 2 || mem <= 2) return TIERS.low;
  if (cores >= 8 && mem >= 8) return TIERS.high;
  return TIERS.mid;
}

/** Decoded RGBA size of one atlas: frames x width x height x 4 bytes. */
export function decodedBytes(t: Tier): number {
  return t.frames * t.width * t.height * 4;
}

/** Atlas grid: as square as possible. */
export function atlasGrid(frames: number): { cols: number; rows: number } {
  const cols = Math.ceil(Math.sqrt(frames));
  return { cols, rows: Math.ceil(frames / cols) };
}
