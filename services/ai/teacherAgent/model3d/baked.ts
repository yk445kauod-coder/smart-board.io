/**
 * Pre-rendered atlases shipped with the app (public/model3d). The dev bake script
 * renders them once, so a device only decodes WebP frames and never runs the 3D renderer.
 */

export interface BakedEntry {
  cols: number;
  rows: number;
  n: number;
  /** Atlas file per frame size in pixels, e.g. { "512": "cube-512.webp" }. */
  files: Record<string, string>;
  /** Per frame: part id to [x0, y0, x1, y1] in 0..1 of the frame. */
  boxes: Array<Record<string, [number, number, number, number]>>;
}

export interface BakedManifest {
  version: number;
  frames: number;
  sizes: number[];
  models: Record<string, BakedEntry>;
}

export const BAKED_DIR = '/model3d/';
const MANIFEST_URL = `${BAKED_DIR}manifest.json`;

let manifest: Promise<BakedManifest | null> | null = null;

/** Loads the manifest once. Returns null when missing, so the renderer fallback still works. */
export function loadBakedManifest(): Promise<BakedManifest | null> {
  if (!manifest) {
    manifest = (async () => {
      if (typeof fetch === 'undefined') return null;
      try {
        const res = await fetch(MANIFEST_URL);
        if (!res.ok) return null;
        return (await res.json()) as BakedManifest;
      } catch {
        return null;
      }
    })();
  }
  return manifest;
}

export function bakedKey(modelId: string, clip: string | null): string {
  return `${modelId}|${clip ?? 'turn'}`;
}

export function bakedFileUrl(file: string): string {
  return `${BAKED_DIR}${file}`;
}
