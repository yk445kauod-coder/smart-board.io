/**
 * Agent-designed 3D models: a small, validated scene graph the agent builds one
 * tool call at a time (model.create, model.add_part, ...). Every mutation goes
 * through the same checks, so a bad model cannot freeze the page: parts, vertex
 * count and the number of designs are capped.
 *
 * A finished design compiles to a ModelDef, so the existing board renderer
 * (ModelPlayer and the frame pipeline) draws it like a built-in model.
 */
import { IDENTITY, Mat4, SceneBuilder, Vec3, boxMesh, coneMesh, cylinderMesh, mul, rotX, rotY, rotZ, scaling, sphereMesh, torusMesh, translation, MeshData } from './geom';
import type { ClipInfo, ModelDef, PartInfo } from './models';
import { registerDesignedModel } from './models';

export const DESIGN_MAX_PARTS = 60;
export const DESIGN_MAX_VERTICES = 20000;
export const DESIGN_MAX_DESIGNS = 8;
export const DESIGN_MAX_ANIMATIONS = 6;
export const PRIM_KINDS = ['box', 'sphere', 'cylinder', 'cone', 'torus', 'capsule'] as const;
export const ANIM_KINDS = ['spin', 'bob', 'explode', 'orbit'] as const;
export type PrimKind = (typeof PRIM_KINDS)[number];
export type AnimKind = (typeof ANIM_KINDS)[number];

export interface DesignMaterial {
  color: string;
  metalness: number;
  roughness: number;
  emissive: string;
  emissiveIntensity: number;
  glass: boolean;
}

export interface DesignPart {
  id: string;
  kind: PrimKind;
  position: Vec3;
  /** Degrees, applied X then Y then Z. */
  rotation: Vec3;
  scale: Vec3;
  material: DesignMaterial;
  label?: string;
}

export interface DesignGroup {
  id: string;
  parts: string[];
}

export interface DesignAnim {
  kind: AnimKind;
  target?: string;
  speed: number;
}

export interface ModelDesign {
  id: string;
  name: string;
  parts: DesignPart[];
  groups: DesignGroup[];
  animations: DesignAnim[];
}

export type DesignStore = Map<string, ModelDesign>;

export type Res = { ok: true } | { ok: false; error: string };

/** Rough vertex cost per primitive (the meshes are fixed-resolution). */
const VERTS: Record<PrimKind, number> = { box: 24, sphere: 200, cylinder: 100, cone: 70, torus: 220, capsule: 500 };
const HEX = /^#[0-9a-fA-F]{6}$/;
const ID_RE = /^[a-z][a-z0-9_]{0,31}$/;

export const defaultMaterial = (): DesignMaterial => ({
  color: '#94a3b8',
  metalness: 0,
  roughness: 0.6,
  emissive: '#000000',
  emissiveIntensity: 0,
  glass: false,
});

const fail = (error: string): Res => ({ ok: false, error });

export function vertexCost(design: ModelDesign): number {
  return design.parts.reduce((sum, p) => sum + VERTS[p.kind], 0);
}

function checkId(id: unknown, what: string): string | null {
  if (typeof id !== 'string' || !ID_RE.test(id)) return `${what} must be lowercase letters, digits or _ (start with a letter, max 32)`;
  return null;
}

function checkVec(v: unknown, lo: number, hi: number, what: string): Vec3 | string {
  if (v === undefined) return [0, 0, 0];
  if (!Array.isArray(v) || v.length !== 3) return `${what} needs three numbers`;
  for (const x of v) if (typeof x !== 'number' || !Number.isFinite(x) || x < lo || x > hi) return `${what} must be between ${lo} and ${hi}`;
  return [v[0] as number, v[1] as number, v[2] as number];
}

function checkMaterial(patch: Partial<DesignMaterial> & Record<string, unknown>): string | null {
  if (patch.color !== undefined && (typeof patch.color !== 'string' || !HEX.test(patch.color))) return 'colour must be #rrggbb';
  if (patch.emissive !== undefined && (typeof patch.emissive !== 'string' || !HEX.test(patch.emissive))) return 'emissive colour must be #rrggbb';
  for (const key of ['metalness', 'roughness'] as const) {
    const v = patch[key];
    if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1)) return `${key} must be 0 to 1`;
  }
  if (patch.emissiveIntensity !== undefined && (typeof patch.emissiveIntensity !== 'number' || patch.emissiveIntensity < 0 || patch.emissiveIntensity > 2)) return 'emissiveIntensity must be 0 to 2';
  if (patch.glass !== undefined && typeof patch.glass !== 'boolean') return 'glass must be true or false';
  return null;
}

export function findPart(design: ModelDesign, id: string): DesignPart | undefined {
  return design.parts.find((p) => p.id === id);
}

export function createDesign(store: DesignStore, id: unknown, name: unknown): Res {
  const bad = checkId(id, 'model id');
  if (bad) return fail(bad);
  if (typeof name !== 'string' || !name.trim() || name.length > 80) return fail('name must be 1 to 80 characters');
  if (store.has(id as string)) return fail(`model ${id} already exists`);
  if (store.size >= DESIGN_MAX_DESIGNS) return fail(`at most ${DESIGN_MAX_DESIGNS} models per reply`);
  store.set(id as string, { id: id as string, name: name.trim(), parts: [], groups: [], animations: [] });
  return { ok: true };
}

export function addPart(design: ModelDesign, input: Record<string, unknown>): Res {
  const bad = checkId(input.id, 'part id');
  if (bad) return fail(bad);
  if (design.parts.some((p) => p.id === input.id)) return fail(`part ${input.id} already exists`);
  if (!(PRIM_KINDS as readonly unknown[]).includes(input.kind)) return fail(`kind must be one of ${PRIM_KINDS.join(', ')}`);
  if (design.parts.length >= DESIGN_MAX_PARTS) return fail(`at most ${DESIGN_MAX_PARTS} parts per model`);
  const position = checkVec(input.position, -4, 4, 'position');
  if (typeof position === 'string') return fail(position);
  const rotation = checkVec(input.rotation, -360, 360, 'rotation');
  if (typeof rotation === 'string') return fail(rotation);
  const scale = checkVec(input.scale ?? [1, 1, 1], 0.05, 4, 'scale');
  if (typeof scale === 'string') return fail(scale);
  const material = { ...defaultMaterial(), ...((input.material as Record<string, unknown>) ?? {}) } as DesignMaterial;
  const matErr = checkMaterial(material as never);
  if (matErr) return fail(matErr);
  if (input.label !== undefined && (typeof input.label !== 'string' || input.label.length > 60)) return fail('label must be up to 60 characters');
  const next: DesignPart = {
    id: input.id as string,
    kind: input.kind as PrimKind,
    position,
    rotation,
    scale,
    material,
    label: typeof input.label === 'string' ? input.label.trim() : undefined,
  };
  if (vertexCost(design) + VERTS[next.kind] > DESIGN_MAX_VERTICES) return fail('the model is too detailed; use fewer or simpler parts');
  design.parts.push(next);
  return { ok: true };
}

export function setMaterial(design: ModelDesign, partId: string, patch: Record<string, unknown>): Res {
  const part = findPart(design, partId);
  if (!part) return fail(`no part called ${partId}`);
  const err = checkMaterial(patch as never);
  if (err) return fail(err);
  part.material = { ...part.material, ...(patch as Partial<DesignMaterial>) };
  return { ok: true };
}

export function groupParts(design: ModelDesign, groupId: string, partIds: string[]): Res {
  const bad = checkId(groupId, 'group id');
  if (bad) return fail(bad);
  if (partIds.length < 2 || partIds.length > 40) return fail('a group needs 2 to 40 parts');
  for (const id of partIds) if (!findPart(design, id)) return fail(`no part called ${id}`);
  design.groups = design.groups.filter((g) => g.id !== groupId);
  design.groups.push({ id: groupId, parts: [...partIds] });
  return { ok: true };
}

export function mirrorPart(design: ModelDesign, partId: string, axis: 'x' | 'y' | 'z', newId: string): Res {
  const src = findPart(design, partId);
  if (!src) return fail(`no part called ${partId}`);
  const bad = checkId(newId, 'part id');
  if (bad) return fail(bad);
  if (design.parts.length >= DESIGN_MAX_PARTS) return fail(`at most ${DESIGN_MAX_PARTS} parts per model`);
  const i = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  const pos: Vec3 = [...src.position];
  pos[i] = -pos[i];
  const rot: Vec3 = [...src.rotation];
  rot[(i + 1) % 3] = -rot[(i + 1) % 3];
  rot[(i + 2) % 3] = -rot[(i + 2) % 3];
  return addPart(design, { id: newId, kind: src.kind, position: pos, rotation: rot, scale: [...src.scale], material: { ...src.material }, label: src.label });
}

export function arrayPart(design: ModelDesign, partId: string, count: number, offset: unknown, prefix: string): Res {
  const src = findPart(design, partId);
  if (!src) return fail(`no part called ${partId}`);
  if (!Number.isInteger(count) || count < 1 || count > 12) return fail('count must be 1 to 12');
  const off = checkVec(offset ?? [1, 0, 0], -4, 4, 'offset');
  if (typeof off === 'string') return fail(off);
  const bad = checkId(prefix, 'prefix');
  if (bad) return fail(bad);
  if (design.parts.length + count > DESIGN_MAX_PARTS) return fail(`at most ${DESIGN_MAX_PARTS} parts per model`);
  for (let k = 1; k <= count; k++) {
    const pos: Vec3 = [src.position[0] + off[0] * k, src.position[1] + off[1] * k, src.position[2] + off[2] * k];
    const res = addPart(design, { id: `${prefix}${k}`, kind: src.kind, position: pos, rotation: [...src.rotation], scale: [...src.scale], material: { ...src.material }, label: undefined });
    if (res.ok === false) return { ok: false, error: res.error };
  }
  return { ok: true };
}

export function animate(design: ModelDesign, kind: unknown, target: unknown, speed: unknown): Res {
  if (!(ANIM_KINDS as readonly unknown[]).includes(kind)) return fail(`kind must be one of ${ANIM_KINDS.join(', ')}`);
  if (design.animations.length >= DESIGN_MAX_ANIMATIONS) return fail(`at most ${DESIGN_MAX_ANIMATIONS} animations`);
  if (target !== undefined && typeof target === 'string' && !findPart(design, target) && !design.groups.some((g) => g.id === target)) {
    return fail(`no part or group called ${target}`);
  }
  const s = speed === undefined ? 1 : speed;
  if (typeof s !== 'number' || !Number.isFinite(s) || s < 0.1 || s > 3) return fail('speed must be 0.1 to 3');
  design.animations.push({ kind: kind as AnimKind, target: typeof target === 'string' ? target : undefined, speed: s });
  return { ok: true };
}

export function labelPart(design: ModelDesign, partId: string, text: string): Res {
  const part = findPart(design, partId);
  if (!part) return fail(`no part called ${partId}`);
  if (typeof text !== 'string' || !text.trim() || text.length > 60) return fail('label must be 1 to 60 characters');
  part.label = text.trim();
  return { ok: true };
}

/** Parts a group or part target covers. */
function affected(design: ModelDesign, target: string | undefined, partId: string): boolean {
  if (!target || target === partId) return true;
  const g = design.groups.find((x) => x.id === target);
  return !!g && g.parts.includes(partId);
}

/** Checks a whole design (for example one arriving from the agent in a single action) by replaying it through the same rules. */
export function validateDesign(raw: unknown): { ok: true; design: ModelDesign } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'design must be an object' };
  const r = raw as Record<string, unknown>;
  const store: DesignStore = new Map();
  const made = createDesign(store, r.id, r.name ?? r.id);
  if (made.ok === false) return { ok: false, error: made.error };
  const design = store.get(r.id as string) as ModelDesign;
  for (const p of Array.isArray(r.parts) ? r.parts : []) {
    if (!p || typeof p !== 'object') return { ok: false, error: 'each part must be an object' };
    const res = addPart(design, p as Record<string, unknown>);
    if (res.ok === false) return { ok: false, error: res.error };
  }
  for (const g of Array.isArray(r.groups) ? r.groups : []) {
    const gg = g as Record<string, unknown>;
    const res = groupParts(design, gg.id as string, Array.isArray(gg.parts) ? (gg.parts as string[]) : []);
    if (res.ok === false) return { ok: false, error: res.error };
  }
  for (const a of Array.isArray(r.animations) ? r.animations : []) {
    const aa = a as Record<string, unknown>;
    const res = animate(design, aa.kind, aa.target, aa.speed);
    if (res.ok === false) return { ok: false, error: res.error };
  }
  return { ok: true, design };
}

export function designStats(design: ModelDesign): { parts: number; vertices: number; top: number; spread: number } {
  let top = 0;
  let spread = 0;
  for (const p of design.parts) {
    top = Math.max(top, p.position[1] + p.scale[1] / 2);
    spread = Math.max(spread, Math.hypot(p.position[0], p.position[1], p.position[2]) + Math.max(...p.scale) / 2);
  }
  return { parts: design.parts.length, vertices: vertexCost(design), top, spread };
}

const meshCache = new Map<PrimKind, MeshData>();
function meshOf(kind: PrimKind): MeshData {
  const hit = meshCache.get(kind);
  if (hit) return hit;
  let m: MeshData;
  switch (kind) {
    case 'box': m = boxMesh(1, 1, 1); break;
    case 'sphere': m = sphereMesh(16, 10); break;
    case 'cylinder': m = cylinderMesh(16); break;
    case 'cone': m = coneMesh(16); break;
    case 'torus': m = torusMesh(0.4, 0.12, 20, 10); break;
    case 'capsule': m = cylinderMesh(16); break;
  }
  meshCache.set(kind, m);
  return m;
}

/** World matrix of a part, with an optional animation step applied on top. */
function partMatrix(p: DesignPart, step: Mat4 | null): Mat4 {
  const [rx, ry, rz] = p.rotation.map((d) => (d * Math.PI) / 180);
  const local = mul(translation(p.position[0], p.position[1], p.position[2]), mul(rotZ(rz), mul(rotY(ry), mul(rotX(rx), scaling(p.scale[0], p.scale[1], p.scale[2])))));
  return step ? mul(step, local) : local;
}

/** Compiles a design into a ModelDef the board renderer already knows how to draw. */
export function designToModelDef(design: ModelDesign): ModelDef {
  const id = `d_${design.id}`;
  const parts: PartInfo[] = design.parts.map((p) => ({ id: p.id, ar: p.label || p.id, en: p.label || p.id }));
  const clips: ClipInfo[] = design.animations.map((a, i) => ({ id: `${a.kind}${i}`, ar: a.kind, en: a.kind }));
  const st = designStats(design);
  const mid = design.parts.length ? (Math.max(...design.parts.map((p) => p.position[1])) + Math.min(...design.parts.map((p) => p.position[1]))) / 2 : 0;
  return {
    id,
    ar: design.name,
    en: design.name,
    parts,
    clips,
    pitch: 0.35,
    shadow: true,
    radius: Math.max(1.2, st.spread * 1.15 + 0.5),
    ground: Math.min(-0.05, ...design.parts.map((p) => p.position[1] - p.scale[1] / 2 - 0.05)),
    center: [0, mid, 0],
    build: (clip: string | null, t: number) => {
      const b = new SceneBuilder();
      const idx = clip ? clips.findIndex((c) => c.id === clip) : -1;
      const anim = idx >= 0 ? design.animations[idx] : undefined;
      const angle = 2 * Math.PI * t * (anim?.speed ?? 1);
      for (const p of design.parts) {
        let step: Mat4 | null = null;
        if (anim && affected(design, anim.target, p.id)) {
          if (anim.kind === 'spin') step = null;
          else if (anim.kind === 'orbit') step = rotY(angle);
          else if (anim.kind === 'bob') step = translation(0, Math.sin(angle) * 0.15, 0);
          else if (anim.kind === 'explode') {
            const k = t * 0.4;
            step = translation(p.position[0] * k, p.position[1] * k, p.position[2] * k);
          }
        }
        let m = partMatrix(p, step);
        if (anim?.kind === 'spin' && affected(design, anim.target, p.id)) m = mul(m, rotY(angle));
        b.add(p.id, p.material.color, meshOf(p.kind), m, p.material.emissiveIntensity >= 1);
      }
      return b;
    },
  } as ModelDef;
}

/** Makes a design available to the board under its model id. */
export function registerDesign(design: ModelDesign): ModelDef {
  const def = designToModelDef(design);
  registerDesignedModel(def);
  return def;
}

export { IDENTITY };
