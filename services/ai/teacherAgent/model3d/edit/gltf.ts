/**
 * Headless edit engine for 3D scenes. A scene is a glTF 2.0 JSON document plus its binary
 * chunk. Library GLBs are read as they are: only the JSON chunk is rewritten and the binary
 * chunk is kept byte for byte, so meshopt-compressed library models stay valid. Agent-designed
 * models (design.ts) are turned into the same form by designToAsset.
 *
 * Immutable source: every edit works on a deep copy of the JSON, and the source asset is never
 * changed. An edit list is applied to the source from the start, so undo is "drop the last edit".
 * Any edit that breaks a cap throws and changes nothing.
 *
 * No browser, no DOM, no Node-only APIs: it runs in the worker and in Node tests.
 */
import type { ModelDesign, DesignMaterial, PrimKind } from '../design';

export const SCENE_MAX_PARTS = 120;
export const SCENE_MAX_VERTICES = 400_000;
export const SCENE_MAX_NODES = 4_000;
export const SCENE_MAX_FILE_BYTES = 8 * 1024 * 1024;
export const SCENE_MAX_EDITS = 40;
export const SCENE_MAX_ARRAY_COUNT = 20;
export const SCENE_MAX_MOVE = 1000;
export const SCENE_MAX_SCALE = 100;
const TREE_MAX_DEPTH = 64;

export type V3 = [number, number, number];
export type M4 = number[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = Record<string, any>;
export interface Asset {
  json: Json;
  bin: Uint8Array | null;
}
export interface Visit {
  idx: number;
  parent: number;
  name: string;
  path: string;
  world: M4;
}

export type Edit =
  | { op: 'transform'; part?: string; move?: V3; rotate?: V3; scale?: V3 }
  | {
      op: 'material';
      part: string;
      color?: string;
      metalness?: number;
      roughness?: number;
      emissive?: string;
      emissiveIntensity?: number;
      opacity?: number;
      glass?: boolean;
    }
  | { op: 'remove'; part: string }
  | { op: 'merge'; other: Asset; label: string; offset: V3 }
  | { op: 'duplicate'; part: string; offset: V3 }
  | { op: 'array'; part: string; count: number; step: V3 }
  | { op: 'mirror'; part: string; axis: 'x' | 'y' | 'z'; at: number }
  | { op: 'label'; part: string; text: string };

// ---------- matrices (column-major, as glTF stores them) ----------
const I = (): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function mul(a: M4, b: M4): M4 {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}
const T = (x: number, y: number, z: number): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const S = (x: number, y: number, z: number): M4 => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
const rad = (d: number) => (d * Math.PI) / 180;
const RX = (d: number): M4 => {
  const a = rad(d), c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
};
const RY = (d: number): M4 => {
  const a = rad(d), c = Math.cos(a), s = Math.sin(a);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
};
const RZ = (d: number): M4 => {
  const a = rad(d), c = Math.cos(a), s = Math.sin(a);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
};
/** Euler degrees, applied X first, then Y, then Z. */
const rotXYZ = (v: V3): M4 => mul(RZ(v[2]), mul(RY(v[1]), RX(v[0])));
function quatMat(q: number[]): M4 {
  const [x, y, z, w] = q;
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    0, 0, 0, 1,
  ];
}
/** The node's own transform (parent space), from matrix or translation/rotation/scale. */
export function localMatrix(node: Json): M4 {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) return node.matrix as M4;
  const t = (node.translation as V3) ?? [0, 0, 0];
  const r = (node.rotation as number[]) ?? [0, 0, 0, 1];
  const s = (node.scale as V3) ?? [1, 1, 1];
  return mul(mul(T(t[0], t[1], t[2]), quatMat(r)), S(s[0], s[1], s[2]));
}
const setLocal = (node: Json, m: M4) => {
  node.matrix = m;
  delete node.translation;
  delete node.rotation;
  delete node.scale;
};

// ---------- reading GLB ----------
export function parseGlb(bytes: Uint8Array): Asset {
  if (bytes.byteLength > SCENE_MAX_FILE_BYTES) throw new Error('the model file is too large');
  if (bytes.byteLength < 20) throw new Error('the model file is empty or cut short');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('the model file is not a GLB');
  if (dv.getUint32(4, true) !== 2) throw new Error('unsupported GLB version');
  const total = dv.getUint32(8, true);
  if (total > bytes.byteLength) throw new Error('the GLB is cut short');
  let json: Json | null = null;
  let bin: Uint8Array | null = null;
  let off = 12;
  while (off + 8 <= total) {
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    const start = off + 8;
    const end = start + len;
    if (end > total) throw new Error('the GLB is cut short');
    const slice = bytes.subarray(start, end);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(slice)) as Json;
    else if (type === 0x004e4942) bin = new Uint8Array(slice);
    off = end;
  }
  if (!json) throw new Error('the GLB has no scene part');
  return { json: normalise(json), bin };
}

/** Fills in the scene list when it is missing, and refuses documents that are too big. */
function normalise(json: Json): Json {
  if (!Array.isArray(json.nodes)) json.nodes = [];
  if (!Array.isArray(json.meshes)) json.meshes = [];
  if (!Array.isArray(json.materials)) json.materials = [];
  if (!Array.isArray(json.accessors)) json.accessors = [];
  if (!Array.isArray(json.bufferViews)) json.bufferViews = [];
  if (json.nodes.length > SCENE_MAX_NODES) throw new Error(`this model has ${json.nodes.length} nodes; the limit is ${SCENE_MAX_NODES}`);
  if (json.skins?.length) throw new Error('models with skinned animation cannot be edited yet');
  if (!Array.isArray(json.scenes) || json.scenes.length === 0) {
    const kids = new Set<number>();
    for (const n of json.nodes) for (const c of n.children ?? []) kids.add(c);
    json.scenes = [{ nodes: json.nodes.map((_: unknown, i: number) => i).filter((i: number) => !kids.has(i)) }];
    json.scene = 0;
  }
  return json;
}

function roots(j: Json): number[] {
  const sc = j.scenes?.[j.scene ?? 0] ?? j.scenes?.[0];
  return Array.isArray(sc?.nodes) ? [...sc.nodes] : [];
}

/** Depth-first list of every node reachable from the scene roots, with its world matrix. */
export function visit(j: Json): Visit[] {
  const out: Visit[] = [];
  const nodes: Json[] = j.nodes ?? [];
  const seen = new Set<number>();
  const walk = (idx: number, parent: number, parentWorld: M4, parentPath: string, depth: number) => {
    if (depth > TREE_MAX_DEPTH) throw new Error('the model tree is too deep');
    if (!Number.isInteger(idx) || idx < 0 || idx >= nodes.length) throw new Error('the model tree points at a missing part');
    if (seen.has(idx)) throw new Error('the model tree loops back on itself');
    seen.add(idx);
    const node = nodes[idx];
    const world = mul(parentWorld, localMatrix(node));
    const name = typeof node.name === 'string' && node.name ? node.name : `part${idx}`;
    const path = parentPath ? `${parentPath}/${name}` : name;
    out.push({ idx, parent, name, path, world });
    for (const c of node.children ?? []) walk(c, idx, world, path, depth + 1);
  };
  for (const r of roots(j)) walk(r, -1, I(), '', 0);
  return out;
}

/** Counts parts (nodes with a mesh) and vertices of the live tree, and checks every cap. */
export function measure(j: Json): { parts: number; vertices: number; nodes: number } {
  const vis = visit(j);
  const parts = vis.filter((v) => j.nodes[v.idx].mesh !== undefined);
  const acc = new Set<number>();
  for (const p of parts) for (const prim of j.meshes[j.nodes[p.idx].mesh]?.primitives ?? []) if (prim.attributes?.POSITION !== undefined) acc.add(prim.attributes.POSITION);
  let vertices = 0;
  for (const a of acc) vertices += j.accessors[a]?.count ?? 0;
  if (parts.length > SCENE_MAX_PARTS) throw new Error(`this model would have ${parts.length} parts; the limit is ${SCENE_MAX_PARTS}`);
  if (vertices > SCENE_MAX_VERTICES) throw new Error(`this model would have ${vertices} vertices; the limit is ${SCENE_MAX_VERTICES}`);
  return { parts: parts.length, vertices, nodes: j.nodes.length };
}

/** Finds the parts a selector names: a full path first, then a plain name that is unique. */
export function select(j: Json, sel: string): Visit[] {
  const vis = visit(j);
  const byPath = vis.filter((v) => v.path === sel);
  if (byPath.length === 1) return byPath;
  const byName = vis.filter((v) => v.name === sel);
  if (byName.length > 1) throw new Error(`"${sel}" matches ${byName.length} parts; use the full path`);
  if (byName.length === 0) throw new Error(`no part called "${sel}"`);
  return byName;
}

/** Box of the part's own mesh in its local frame (accessor min and max; no decoding needed). */
// Quantised (normalized integer) accessors may store min/max in the integer domain.
// Bring them back to metres-like float units so the box is real.
function normFactor(a: Json): number {
  if (!a.normalized) return 1;
  const denom: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
  const d = denom[a.componentType as number];
  if (!d) return 1;
  const peak = Math.max(...(a.min as number[]).map(Math.abs), ...(a.max as number[]).map(Math.abs));
  return peak > 1 ? 1 / d : 1;
}

function ownBox(j: Json, idx: number): { min: V3; max: V3 } | null {
  const node = j.nodes[idx];
  if (node.mesh === undefined) return null;
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const prim of j.meshes[node.mesh]?.primitives ?? []) {
    const a = j.accessors[prim.attributes?.POSITION];
    if (!a?.min || !a?.max) continue;
    const f = normFactor(a);
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], a.min[k] * f);
      max[k] = Math.max(max[k], a.max[k] * f);
    }
  }
  return Number.isFinite(min[0]) ? { min, max } : null;
}

/** World-space box of the whole tree (corners of each part's box, moved by its world matrix). */
export function worldBox(j: Json): { min: V3; max: V3; size: V3 } | null {
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const v of visit(j)) {
    const b = ownBox(j, v.idx);
    if (!b) continue;
    for (let c = 0; c < 8; c++) {
      const p = [c & 1 ? b.max[0] : b.min[0], c & 2 ? b.max[1] : b.min[1], c & 4 ? b.max[2] : b.min[2]];
      const m = v.world;
      for (let k = 0; k < 3; k++) {
        const w = m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k];
        min[k] = Math.min(min[k], w);
        max[k] = Math.max(max[k], w);
      }
    }
  }
  if (!Number.isFinite(min[0])) return null;
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return {
    min: min.map(r) as V3,
    max: max.map(r) as V3,
    size: [r(max[0] - min[0]), r(max[1] - min[1]), r(max[2] - min[2])] as V3,
  };
}

// ---------- edits ----------
function removeFromParent(j: Json, idx: number) {
  for (const n of j.nodes) if (Array.isArray(n.children)) n.children = n.children.filter((c: number) => c !== idx);
  for (const sc of j.scenes ?? []) if (Array.isArray(sc.nodes)) sc.nodes = sc.nodes.filter((c: number) => c !== idx);
}

function addChild(j: Json, parent: number, child: number) {
  if (parent < 0) {
    const sc = j.scenes[j.scene ?? 0] ?? j.scenes[0];
    sc.nodes = [...(sc.nodes ?? []), child];
  } else {
    j.nodes[parent].children = [...(j.nodes[parent].children ?? []), child];
  }
}

/** Copies a node and its subtree (meshes are shared, which glTF allows). Returns the new index. */
function cloneSubtree(j: Json, idx: number, suffix: string): number {
  const copy = structuredClone(j.nodes[idx]);
  copy.name = `${copy.name ?? 'part'}${suffix}`.slice(0, 80);
  j.nodes.push(copy);
  const ni = j.nodes.length - 1;
  copy.children = (copy.children ?? []).map((c: number) => cloneSubtree(j, c, ''));
  return ni;
}

function placeCopy(j: Json, v: Visit, m: M4, suffix: string): number {
  const ni = cloneSubtree(j, v.idx, suffix);
  setLocal(j.nodes[ni], m);
  addChild(j, v.parent, ni);
  return ni;
}

function hexToLinear(hex: string): V3 {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error('colour must be a six digit hex code such as #c0392b');
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  }) as V3;
}

function applyMaterial(j: Json, idx: number, e: Extract<Edit, { op: 'material' }>) {
  const node = j.nodes[idx];
  if (node.mesh === undefined) return;
  const mesh = structuredClone(j.meshes[node.mesh]);
  const cache = new Map<number, number>();
  for (const prim of mesh.primitives ?? []) {
    const mi = prim.material ?? -1;
    if (!cache.has(mi)) {
      const mat = structuredClone(mi >= 0 ? j.materials[mi] : {}) as Json;
      mat.pbrMetallicRoughness = mat.pbrMetallicRoughness ?? {};
      const pbr = mat.pbrMetallicRoughness;
      const base = (pbr.baseColorFactor as number[]) ?? [1, 1, 1, 1];
      let alpha = base[3] ?? 1;
      if (e.glass) {
        alpha = 0.35;
        pbr.metallicFactor = 0;
        pbr.roughnessFactor = 0.05;
      }
      if (e.opacity !== undefined) alpha = e.opacity;
      const rgb = e.color !== undefined ? hexToLinear(e.color) : ([base[0] ?? 1, base[1] ?? 1, base[2] ?? 1] as V3);
      pbr.baseColorFactor = [rgb[0], rgb[1], rgb[2], alpha];
      if (e.metalness !== undefined) pbr.metallicFactor = e.metalness;
      if (e.roughness !== undefined) pbr.roughnessFactor = e.roughness;
      if (e.emissive !== undefined || e.emissiveIntensity !== undefined) {
        const em = hexToLinear(e.emissive ?? '#000000');
        const k = Math.min(1, e.emissiveIntensity ?? 1);
        mat.emissiveFactor = em.map((c) => Math.min(1, c * k));
      }
      mat.doubleSided = true;
      if (alpha < 1) mat.alphaMode = 'BLEND';
      else if (mat.alphaMode === 'BLEND') mat.alphaMode = 'OPAQUE';
      j.materials.push(mat);
      cache.set(mi, j.materials.length - 1);
    }
    prim.material = cache.get(mi);
  }
  j.meshes.push(mesh);
  node.mesh = j.meshes.length - 1;
}

/** Applies one edit to a deep copy and returns the new asset. Throws if it breaks a rule. */
export function applyEdit(asset: Asset, edit: Edit): Asset {
  const j = structuredClone(asset.json) as Json;
  let bin = asset.bin;
  if (edit.op === 'transform') {
    const targets = edit.part === undefined ? roots(j).map((idx) => ({ idx, parent: -1 })) : select(j, edit.part);
    for (const t of targets) {
      const node = j.nodes[t.idx];
      let m = localMatrix(node);
      if (edit.move) m = mul(T(edit.move[0], edit.move[1], edit.move[2]), m);
      if (edit.rotate) m = mul(m, rotXYZ(edit.rotate));
      if (edit.scale) m = mul(m, S(edit.scale[0], edit.scale[1], edit.scale[2]));
      setLocal(node, m);
    }
  } else if (edit.op === 'material') {
    for (const v of select(j, edit.part)) applyMaterial(j, v.idx, edit);
  } else if (edit.op === 'remove') {
    for (const v of select(j, edit.part)) removeFromParent(j, v.idx);
  } else if (edit.op === 'duplicate') {
    for (const v of select(j, edit.part)) placeCopy(j, v, mul(T(edit.offset[0], edit.offset[1], edit.offset[2]), localMatrix(j.nodes[v.idx])), ' copy');
  } else if (edit.op === 'array') {
    if (edit.count < 2 || edit.count > SCENE_MAX_ARRAY_COUNT) throw new Error(`array count must be 2 to ${SCENE_MAX_ARRAY_COUNT}`);
    for (const v of select(j, edit.part)) {
      const base = localMatrix(j.nodes[v.idx]);
      for (let k = 1; k < edit.count; k++) placeCopy(j, v, mul(T(edit.step[0] * k, edit.step[1] * k, edit.step[2] * k), base), ` ${k + 1}`);
    }
  } else if (edit.op === 'mirror') {
    const at = edit.at;
    const M =
      edit.axis === 'x' ? mul(T(2 * at, 0, 0), S(-1, 1, 1)) : edit.axis === 'y' ? mul(T(0, 2 * at, 0), S(1, -1, 1)) : mul(T(0, 0, 2 * at), S(1, 1, -1));
    for (const v of select(j, edit.part)) placeCopy(j, v, mul(M, localMatrix(j.nodes[v.idx])), ' mirror');
  } else if (edit.op === 'label') {
    const targets = select(j, edit.part);
    if (targets.length !== 1) throw new Error('a label needs exactly one part');
    const v = targets[0];
    const b = ownBox(j, v.idx);
    const anchor: V3 = b ? [(b.min[0] + b.max[0]) / 2, b.max[1], (b.min[2] + b.max[2]) / 2] : [0, 0, 0];
    j.nodes.push({ name: `label ${edit.text}`.slice(0, 80), translation: anchor, extras: { label: edit.text.slice(0, 120) } });
    j.nodes[v.idx].children = [...(j.nodes[v.idx].children ?? []), j.nodes.length - 1];
  } else if (edit.op === 'merge') {
    const other = edit.other;
    if (other.json.buffers && other.json.buffers.length > 1) throw new Error('only single-buffer models can be merged');
    const a = bin ?? new Uint8Array(0);
    const b = other.bin ?? new Uint8Array(0);
    const pad = (4 - (a.length % 4)) % 4;
    const merged = new Uint8Array(a.length + pad + b.length);
    merged.set(a, 0);
    merged.set(b, a.length + pad);
    const bOff = a.length + pad;
    if (merged.length > SCENE_MAX_FILE_BYTES) throw new Error('the merged model would be too large');
    const o = other.json;
    const base = {
      acc: j.accessors.length, bv: j.bufferViews.length, mesh: j.meshes.length, mat: j.materials.length,
      tex: (j.textures ?? []).length, img: (j.images ?? []).length, smp: (j.samplers ?? []).length, node: j.nodes.length,
    };
    const remapTextures = (x: unknown): void => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) return x.forEach(remapTextures);
      for (const [k, v] of Object.entries(x as Json)) {
        if (v && typeof v === 'object' && /texture$/i.test(k) && typeof (v as Json).index === 'number') (v as Json).index += base.tex;
        else remapTextures(v);
      }
    };
    for (const bv of o.bufferViews ?? []) {
      const c = structuredClone(bv);
      c.buffer = 0;
      c.byteOffset = (c.byteOffset ?? 0) + bOff;
      j.bufferViews.push(c);
    }
    for (const x of o.accessors ?? []) {
      const c = structuredClone(x);
      if (c.bufferView !== undefined) c.bufferView += base.bv;
      if (c.sparse) throw new Error('models with sparse data cannot be merged yet');
      j.accessors.push(c);
    }
    for (const m of o.materials ?? []) {
      const c = structuredClone(m);
      remapTextures(c);
      j.materials.push(c);
    }
    for (const m of o.meshes ?? []) {
      const c = structuredClone(m);
      for (const p of c.primitives ?? []) {
        for (const k of Object.keys(p.attributes ?? {})) p.attributes[k] += base.acc;
        if (p.indices !== undefined) p.indices += base.acc;
        if (p.material !== undefined) p.material += base.mat;
      }
      j.meshes.push(c);
    }
    for (const n of o.nodes ?? []) {
      if (n.skin !== undefined || n.camera !== undefined) throw new Error('models with cameras or skins cannot be merged yet');
      const c = structuredClone(n);
      if (c.mesh !== undefined) c.mesh += base.mesh;
      c.children = (c.children ?? []).map((x: number) => x + base.node);
      j.nodes.push(c);
    }
    for (const t of o.textures ?? []) {
      const c = structuredClone(t);
      if (c.source !== undefined) c.source += base.img;
      if (c.sampler !== undefined) c.sampler += base.smp;
      j.textures = [...(j.textures ?? []), c];
    }
    for (const s of o.samplers ?? []) j.samplers = [...(j.samplers ?? []), structuredClone(s)];
    for (const im of o.images ?? []) {
      const c = structuredClone(im);
      if (c.bufferView !== undefined) c.bufferView += base.bv;
      j.images = [...(j.images ?? []), c];
    }
    const wrap = { name: edit.label.slice(0, 80) || 'merged', translation: edit.offset };
    const otherRoots = roots(o).map((x) => x + base.node);
    j.nodes.push({ ...wrap, children: otherRoots });
    addChild(j, -1, j.nodes.length - 1);
    j.extensionsUsed = [...new Set([...(j.extensionsUsed ?? []), ...(o.extensionsUsed ?? [])])];
    j.extensionsRequired = [...new Set([...(j.extensionsRequired ?? []), ...(o.extensionsRequired ?? [])])];
    bin = merged;
  } else {
    throw new Error('unknown edit');
  }
  measure(j);
  return { json: j, bin };
}

/** Applies an edit list to the immutable source, from the start. */
export function applyEdits(source: Asset, edits: Edit[]): Asset {
  if (edits.length > SCENE_MAX_EDITS) throw new Error(`a model takes at most ${SCENE_MAX_EDITS} edits`);
  let cur = source;
  for (const e of edits) cur = applyEdit(cur, e);
  return cur;
}

// ---------- writing GLB ----------
export function exportGlb(asset: Asset): Uint8Array {
  const j = structuredClone(asset.json) as Json;
  if (asset.bin && asset.bin.length) {
    j.buffers = [{ byteLength: asset.bin.length }];
  } else {
    delete j.buffers;
  }
  j.asset = { version: '2.0', generator: 'SmartBoard' };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(j));
  const jPad = (4 - (jsonBytes.length % 4)) % 4;
  const bin = asset.bin ?? new Uint8Array(0);
  const binPad = (4 - (bin.length % 4)) % 4;
  const hasBin = bin.length > 0;
  const total = 12 + 8 + jsonBytes.length + jPad + (hasBin ? 8 + bin.length + binPad : 0);
  if (total > SCENE_MAX_FILE_BYTES) throw new Error('the exported model would be too large');
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonBytes.length + jPad, true);
  dv.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonBytes.length + jPad);
  let off = 20 + jsonBytes.length + jPad;
  if (hasBin) {
    dv.setUint32(off, bin.length + binPad, true);
    dv.setUint32(off + 4, 0x004e4942, true);
    out.set(bin, off + 8);
    off += 8 + bin.length + binPad;
  }
  return out;
}

// ---------- agent-designed models ----------
function quadFaces(): { pos: number[]; nrm: number[]; idx: number[] } {
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
  for (let a = 0; a < 3; a++)
    for (const sgn of [-1, 1]) {
      const n = [0, 0, 0];
      n[a] = sgn;
      const u = [0, 0, 0], v = [0, 0, 0];
      u[(a + 1) % 3] = 1;
      v[(a + 2) % 3] = 1;
      const base = pos.length / 3;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        for (let k = 0; k < 3; k++) pos.push(n[k] * 0.5 + u[k] * su * 0.5 + v[k] * sv * 0.5);
        nrm.push(n[0], n[1], n[2]);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  return { pos, nrm, idx };
}

/** Surface of revolution around Y: profile is a list of [radius, y] from bottom to top. */
function lathe(profile: Array<[number, number]>, segs: number) {
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
  const n = profile.length;
  for (let i = 0; i < n; i++) {
    const a = profile[Math.max(0, i - 1)], b = profile[Math.min(n - 1, i + 1)];
    const dr = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dr, dy) || 1;
    const nr = dy / L, ny = -dr / L;
    for (let j = 0; j <= segs; j++) {
      const t = (j / segs) * Math.PI * 2;
      const c = Math.cos(t), s = Math.sin(t);
      pos.push(profile[i][0] * c, profile[i][1], profile[i][0] * s);
      nrm.push(nr * c, ny, nr * s);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < segs; j++) {
      const a = i * (segs + 1) + j, b = a + segs + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return { pos, nrm, idx };
}
function arc(cy: number, r: number, a0: number, a1: number, n: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + ((a1 - a0) * i) / n;
    out.push([r * Math.cos(t), cy + r * Math.sin(t)]);
  }
  return out;
}
const PROFILES: Record<PrimKind, () => { pos: number[]; nrm: number[]; idx: number[] }> = {
  box: quadFaces,
  sphere: () => lathe(arc(0, 0.5, -Math.PI / 2, Math.PI / 2, 12), 16),
  cylinder: () => lathe([[0, -0.5], [0.5, -0.5], [0.5, 0.5], [0, 0.5]], 16),
  cone: () => lathe([[0, -0.5], [0.5, -0.5], [0, 0.5]], 16),
  capsule: () => lathe([...arc(-0.25, 0.25, -Math.PI / 2, 0, 6), ...arc(0.25, 0.25, 0, Math.PI / 2, 6)], 16),
  torus: () => lathe(Array.from({ length: 25 }, (_, i) => [0.35 + 0.15 * Math.cos((i / 24) * 2 * Math.PI), 0.15 * Math.sin((i / 24) * 2 * Math.PI)] as [number, number]), 20),
};

/** Turns an agent design into the same form as a GLB: one mesh per part, groups as parent nodes. */
export function designToAsset(design: ModelDesign): Asset {
  const chunks: Uint8Array[] = [];
  let off = 0;
  const j: Json = { asset: { version: '2.0' }, buffers: [], bufferViews: [], accessors: [], meshes: [], materials: [], nodes: [], scenes: [{ nodes: [] }], scene: 0 };
  const addBytes = (u8: Uint8Array): number => {
    const pad = (4 - (off % 4)) % 4;
    if (pad) {
      chunks.push(new Uint8Array(pad));
      off += pad;
    }
    const at = off;
    chunks.push(u8);
    off += u8.length;
    return at;
  };
  const geo = new Map<PrimKind, { pos: number; nrm: number; idx: number }>();
  const accFor = (kind: PrimKind) => {
    if (geo.has(kind)) return geo.get(kind)!;
    const g = PROFILES[kind]();
    const p = new Float32Array(g.pos), n = new Float32Array(g.nrm);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[i + k]);
      max[k] = Math.max(max[k], p[i + k]);
    }
    const addView = (u8: Uint8Array, target: number, byteStride?: number) => {
      j.bufferViews.push({ buffer: 0, byteOffset: addBytes(u8), byteLength: u8.length, target, ...(byteStride ? { byteStride } : {}) });
      return j.bufferViews.length - 1;
    };
    const pv = addView(new Uint8Array(p.buffer), 34962, 12);
    j.accessors.push({ bufferView: pv, componentType: 5126, count: p.length / 3, type: 'VEC3', min, max });
    const pa = j.accessors.length - 1;
    const nv = addView(new Uint8Array(n.buffer), 34962, 12);
    j.accessors.push({ bufferView: nv, componentType: 5126, count: n.length / 3, type: 'VEC3' });
    const na = j.accessors.length - 1;
    const wide = g.idx.length && Math.max(...g.idx) > 65535;
    const ix = wide ? new Uint32Array(g.idx) : new Uint16Array(g.idx);
    const iv = addView(new Uint8Array(ix.buffer), 34963);
    j.accessors.push({ bufferView: iv, componentType: wide ? 5125 : 5123, count: ix.length, type: 'SCALAR' });
    const entry = { pos: pa, nrm: na, idx: j.accessors.length - 1 };
    geo.set(kind, entry);
    return entry;
  };
  const partNode = new Map<string, number>();
  for (const part of design.parts) {
    const g = accFor(part.kind);
    const m: DesignMaterial = part.material;
    const [r, gg, b] = hexToLinear(m.color);
    const glass = !!m.glass;
    const em = hexToLinear(m.emissive ?? '#000000').map((c) => Math.min(1, c * Math.min(1, m.emissiveIntensity ?? 0)));
    j.materials.push({
      pbrMetallicRoughness: {
        baseColorFactor: [r, gg, b, glass ? 0.35 : 1],
        metallicFactor: Math.min(1, Math.max(0, m.metalness ?? 0)),
        roughnessFactor: Math.min(1, Math.max(0, m.roughness ?? 0.5)),
      },
      emissiveFactor: em,
      doubleSided: true,
      ...(glass ? { alphaMode: 'BLEND' } : {}),
    });
    j.meshes.push({ name: part.id, primitives: [{ attributes: { POSITION: g.pos, NORMAL: g.nrm }, indices: g.idx, material: j.materials.length - 1 }] });
    const mat = localFromDesign(part.position, part.rotation, part.scale);
    j.nodes.push({ name: part.id, mesh: j.meshes.length - 1, matrix: mat, ...(part.label ? { extras: { label: part.label } } : {}) });
    partNode.set(part.id, j.nodes.length - 1);
  }
  const grouped = new Set<string>();
  for (const grp of design.groups) {
    const kids = grp.parts.map((p) => partNode.get(p)).filter((x): x is number => x !== undefined);
    kids.forEach((k) => grouped.add(j.nodes[k].name));
    j.nodes.push({ name: grp.id, children: kids });
    j.scenes[0].nodes.push(j.nodes.length - 1);
  }
  for (const [id, ni] of partNode) if (!grouped.has(id)) j.scenes[0].nodes.push(ni);
  const bin = new Uint8Array(off);
  let at = 0;
  for (const c of chunks) {
    bin.set(c, at);
    at += c.length;
  }
  j.buffers = bin.length ? [{ byteLength: bin.length }] : [];
  if (!bin.length) delete j.buffers;
  return { json: normalise(j), bin: bin.length ? bin : null };
}

function localFromDesign(p: V3, r: V3, s: V3): M4 {
  return mul(mul(T(p[0], p[1], p[2]), rotXYZ(r)), S(s[0], s[1], s[2]));
}
