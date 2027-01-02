/**
 * r3Dfr (Realtime 3D Frame-by-Frame Rendering) frames: builds the lit slab for an element and renders the turntable frames with the shared software
 * rasteriser. Pure, so the worker, the main-thread fallback and the tests all use the same code.
 */
import { IDENTITY, hexToRgb } from '../model3d/geom';
import type { Scene } from '../model3d/geom';
import { renderFrame } from '../model3d/raster';
import type { Tier, TierId } from '../model3d/lod';
import { Pt, extrudeOutline } from './mesh';
import { MaterialId, materialLook } from './materials';

export const R3DFR_FRAMES = 24;
/**
 * Tier used for every r3Dfr element. Measured with a 6x CPU slowdown on the real board: mid took 6.7 to 8.3 s per
 * element and high is the same render size, so low (256 px, 3.5 to 4.8 s) is the default. Shared model3d tier
 * choice is unchanged.
 */
export const R3DFR_TIER: TierId = 'low';
/** The camera looks slightly down so the thickness reads as 3D. */
const PITCH = 0.22;
/** Edge rounding as a share of the element size. */
const BEVEL_RATIO = 0.03;

export interface R3dfrSpec {
  /** Closed outline in any units; it is scaled to fit. */
  points: Pt[];
  /** Thickness in model units (the longest side is 1). */
  depth: number;
  material: MaterialId;
  /** #rrggbb */
  color: string;
  /** Text to extrude as real glyphs (WebGL backend). Absent for shapes, images and drawings. */
  text?: string;
}

export function buildR3dfrScene(spec: R3dfrSpec): Scene {
  const look = materialLook(spec.material, hexToRgb(spec.color));
  const mesh = extrudeOutline(spec.points, { depth: spec.depth, bevel: BEVEL_RATIO });
  return {
    objects: [{ part: 'body', color: look.color, mesh, m: IDENTITY, emissive: false, gloss: look.gloss }],
    center: [0, 0, 0],
    radius: Math.hypot(0.5, 0.5, spec.depth / 2),
    ground: -0.52,
    shadow: true,
  };
}

/** One frame of the turntable. Frame i of R3DFR_FRAMES is at yaw 2*pi*i/N, so the loop closes. */
export function renderR3dfrFrame(scene: Scene, tier: Tier, i: number): Uint8ClampedArray {
  const camera = { yaw: (Math.PI * 2 * i) / R3DFR_FRAMES, pitch: PITCH };
  return renderFrame(scene, { width: tier.width, height: tier.height, ss: tier.ss, camera }).rgba;
}

export function renderR3dfrFrames(spec: R3dfrSpec, tier: Tier, onFrame: (progress: number) => void = () => {}): Uint8ClampedArray[] {
  const scene = buildR3dfrScene(spec);
  const frames: Uint8ClampedArray[] = [];
  for (let i = 0; i < R3DFR_FRAMES; i++) {
    frames.push(renderR3dfrFrame(scene, tier, i));
    onFrame((i + 1) / R3DFR_FRAMES);
  }
  return frames;
}
