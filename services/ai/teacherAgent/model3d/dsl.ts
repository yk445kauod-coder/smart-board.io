/**
 * Validated primitives DSL: the agent can describe a small custom model as a
 * list of solids. Invalid items are dropped one by one, never the whole list.
 */
import { MeshData, Scene, SceneBuilder, Vec3, boxMesh, coneMesh, cylinderMesh, prismMesh, pyramidMesh, scaling, sphereMesh, torusMesh, translation, mul } from './geom';

export const MAX_PRIMITIVES = 40;
export const SHAPES = ['cube', 'sphere', 'cylinder', 'cone', 'prism', 'pyramid', 'torus'] as const;
export type ShapeName = (typeof SHAPES)[number];

export interface Primitive {
  shape: ShapeName;
  position?: number[];
  scale?: number[];
  color?: string;
  part?: string;
  sides?: number;
}

export interface CleanPrimitive {
  shape: ShapeName;
  position: Vec3;
  scale: Vec3;
  color: string;
  part: string;
  sides: number;
}

export interface DslResult {
  ok: boolean;
  primitives: CleanPrimitive[];
  dropped: number;
  reasons: string[];
}

const COORD_MAX = 4;
const SCALE_MIN = 0.05;
const SCALE_MAX = 4;
const PART_RE = /^[a-z][a-z0-9_]{0,31}$/;
const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function vec3(v: unknown, lo: number, hi: number, fallback: Vec3): Vec3 | null {
  if (v === undefined) return fallback;
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out: number[] = [];
  for (const x of v) {
    if (typeof x !== 'number' || !Number.isFinite(x) || x < lo || x > hi) return null;
    out.push(x);
  }
  return [out[0] ?? 0, out[1] ?? 0, out[2] ?? 0];
}

/** Checks a raw list (from the agent or any JSON) and returns clean primitives. */
export function validatePrimitives(raw: unknown): DslResult {
  const reasons: string[] = [];
  if (!Array.isArray(raw)) return { ok: false, primitives: [], dropped: 0, reasons: ['not a list'] };
  let list = raw;
  if (list.length > MAX_PRIMITIVES) {
    reasons.push(`too many shapes, kept ${MAX_PRIMITIVES}`);
    list = list.slice(0, MAX_PRIMITIVES);
  }
  const primitives: CleanPrimitive[] = [];
  let dropped = raw.length - list.length;
  for (const item of list) {
    if (!item || typeof item !== 'object') {
      dropped++;
      continue;
    }
    const p = item as Record<string, unknown>;
    const shape = SHAPES.find((s) => s === p.shape);
    const position = vec3(p.position, -COORD_MAX, COORD_MAX, [0, 0, 0]);
    const scale = vec3(p.scale, SCALE_MIN, SCALE_MAX, [1, 1, 1]);
    const color = p.color === undefined ? '#94a3b8' : typeof p.color === 'string' && HEX_RE.test(p.color) ? p.color : null;
    const part = p.part === undefined ? 'part' : typeof p.part === 'string' && PART_RE.test(p.part) ? p.part : null;
    const sides = p.sides === undefined ? (shape === 'pyramid' ? 4 : 3) : Number.isInteger(p.sides) && (p.sides as number) >= 3 && (p.sides as number) <= 8 ? (p.sides as number) : null;
    if (!shape || !position || !scale || color === null || part === null || sides === null) {
      dropped++;
      reasons.push('a shape was dropped');
      continue;
    }
    primitives.push({ shape, position, scale, color, part, sides });
  }
  return { ok: primitives.length > 0, primitives, dropped, reasons };
}

function meshFor(p: CleanPrimitive, cache: Map<string, MeshData>): MeshData {
  const key = `${p.shape}:${p.sides}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let m: MeshData;
  switch (p.shape) {
    case 'cube':
      m = boxMesh(1, 1, 1);
      break;
    case 'sphere':
      m = sphereMesh(16, 10);
      break;
    case 'cylinder':
      m = cylinderMesh(16);
      break;
    case 'cone':
      m = coneMesh(16);
      break;
    case 'prism':
      m = prismMesh(p.sides);
      break;
    case 'pyramid':
      m = pyramidMesh(p.sides);
      break;
    case 'torus':
      m = torusMesh(0.8, 0.25, 20, 10);
      break;
  }
  cache.set(key, m);
  return m;
}

/** Turns clean primitives into a scene that the rasteriser and player understand. */
export function primitivesToScene(prims: CleanPrimitive[]): Scene {
  const b = new SceneBuilder();
  const cache = new Map<string, MeshData>();
  let r = 0.8;
  let minY = 0;
  for (const p of prims) {
    const m = mul(translation(p.position[0], p.position[1], p.position[2]), scaling(p.scale[0], p.scale[1], p.scale[2]));
    b.add(p.part, p.color, meshFor(p, cache), m);
    const reach = Math.hypot(p.position[0], p.position[1], p.position[2]) + Math.max(...p.scale);
    r = Math.max(r, reach);
    minY = Math.min(minY, p.position[1] - p.scale[1] / 2);
  }
  return { objects: b.objects, center: [0, 0, 0], radius: r * 1.05, ground: minY - 0.05, shadow: true };
}
