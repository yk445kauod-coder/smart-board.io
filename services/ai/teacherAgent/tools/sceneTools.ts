/**
 * Headless edit tools for 3D models: import a library model or an agent design as an editable
 * scene, then move, recolour, remove, merge, copy, mirror, label, preview and export it.
 *
 * Each scene is an immutable source plus an edit list. Every tool call checks its edit on a copy
 * and only then appends it, so a failed call changes nothing. Undo drops the last edit.
 * Tools do not touch the board. The exported GLB is kept on the scene; the host fetches it with
 * takeSceneExport and sends it as a file.
 *
 * Names: model.scene_set_material, model.scene_array, model.scene_mirror and model.scene_label_part
 * carry the scene_ prefix because model.set_material, model.array, model.mirror and
 * model.label_part already belong to the design tools.
 */
import { eduById } from '../model3d/edu/index';
import { modelToGlb } from '../model3d/edu/glb';
import { LIBRARY } from '../model3d/library/search';
import type { DesignStore } from '../model3d/design';
import {
  applyEdit,
  applyEdits,
  designToAsset,
  exportGlb,
  measure,
  parseGlb,

  visit,
  worldBox,
  SCENE_MAX_ARRAY_COUNT,
  SCENE_MAX_EDITS,
  SCENE_MAX_MOVE,
  SCENE_MAX_SCALE,
  type Asset,
  type Edit,
  type V3,
} from '../model3d/edit/gltf';
import type { McpTool, ToolCtx } from './registry';

type Loader = (file: string) => Uint8Array | null;
let libraryLoader: Loader | null = null;
/** The host sets how library files are read (the board serves them under /model3d/library). */
export function setLibraryLoader(fn: Loader | null): void {
  libraryLoader = fn;
}

interface Scene {
  id: string;
  label: string;
  source: Asset;
  edits: Edit[];
  current: Asset;
  lastExport?: Uint8Array;
}
interface SceneBook {
  seq: number;
  scenes: Map<string, Scene>;
}
// Keyed by the reply's design store, so scenes live as long as one reply does.
const books = new WeakMap<object, SceneBook>();
const bookOf = (ctx: ToolCtx): SceneBook => {
  let b = books.get(ctx.models);
  if (!b) {
    b = { seq: 0, scenes: new Map() };
    books.set(ctx.models, b);
  }
  return b;
};
const sceneOf = (ctx: ToolCtx, id: unknown): Scene => {
  const s = bookOf(ctx).scenes.get(String(id ?? ''));
  if (!s) throw new Error('no editable model with that id; import one first');
  return s;
};

/** Takes the last exported GLB of a scene (once). The host sends it as a file. */
export function takeSceneExport(models: DesignStore, sceneId: string): Uint8Array | null {
  const s = books.get(models)?.scenes.get(sceneId);
  const out = s?.lastExport ?? null;
  if (s) s.lastExport = undefined;
  return out;
}

const commit = (s: Scene, edit: Edit): void => {
  if (s.edits.length >= SCENE_MAX_EDITS) throw new Error(`a model takes at most ${SCENE_MAX_EDITS} edits`);
  const next = applyEdit(s.current, edit);
  s.edits.push(edit);
  s.current = next;
};

const loadOther = (args: Record<string, unknown>, ctx: ToolCtx): { asset: Asset; label: string } => {
  if (typeof args.library_id === 'string') {
    const edu = eduById(args.library_id);
    if (edu) return { asset: measured(parseGlb(modelToGlb(edu))), label: edu.en };
    const entry = LIBRARY.find((m) => m.id === args.library_id);
    if (!entry) throw new Error('no library model with that id');
    if (!libraryLoader) throw new Error('this model file is not available on the board yet');
    const bytes = libraryLoader(entry.file);
    if (!bytes) throw new Error('this model file is not available on the board yet');
    return { asset: measured(parseGlb(bytes)), label: entry.name.en };
  }
  if (typeof args.design_id === 'string') {
    const d = ctx.models.get(args.design_id);
    if (!d) throw new Error('no model with that id in this reply');
    return { asset: measured(designToAsset(d)), label: d.name };
  }
  throw new Error('give library_id or design_id');
};
const measured = (a: Asset): Asset => {
  measure(a.json);
  return a;
};

const V3_SCHEMA = { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 };
const str = (description: string, maxLength = 80) => ({ type: 'string', description, maxLength });
const sceneId = { type: 'string', description: 'id returned by model.import', maxLength: 20 };
const partArg = str('part name or full path (e.g. "body/wheel"); omit for the whole model where allowed', 160);
const hexArg = (description: string) => ({ type: 'string', description, maxLength: 7, pattern: '^#[0-9a-fA-F]{6}$' });
const num = (description: string, minimum: number, maximum: number) => ({ type: 'number', description, minimum, maximum });

const vec3 = (v: unknown, name: string, max: number): V3 => {
  if (!Array.isArray(v) || v.length !== 3 || v.some((x) => typeof x !== 'number' || !Number.isFinite(x))) throw new Error(`${name} must be three numbers`);
  if (v.some((x) => Math.abs(x) > max)) throw new Error(`${name} is too large (limit ${max})`);
  return [v[0], v[1], v[2]];
};

const summary = (s: Scene) => {
  const c = measure(s.current.json);
  return { parts: c.parts, vertices: c.vertices, edits: s.edits.length };
};

const partsList = (s: Scene) =>
  visit(s.current.json)
    .slice(0, 200)
    .map((v) => ({ path: v.path, mesh: s.current.json.nodes[v.idx].mesh !== undefined, children: (s.current.json.nodes[v.idx].children ?? []).length }));

const openScene = (ctx: ToolCtx, source: Asset, label: string): Scene => {
  const b = bookOf(ctx);
  if (b.scenes.size >= 8) throw new Error('at most 8 models can be open in one reply');
  b.seq += 1;
  const s: Scene = { id: `scene${b.seq}`, label, source, edits: [], current: source };
  b.scenes.set(s.id, s);
  return s;
};

export const sceneTools: McpTool[] = [
  {
    name: 'model.import',
    kind: 'model',
    description:
      'Open a library model (library_id from models.search) or an agent design (design_id) as an editable scene. Returns scene_id, the part tree and size. Edits never change the library file.',
    inputSchema: {
      type: 'object',
      properties: { library_id: str('library model id', 80), design_id: str('id of a model made in this reply', 40) },
    },
    handler: (args, ctx) => {
      const { asset, label } = loadOther(args, ctx);
      const s = openScene(ctx, asset, label);
      return { data: { scene_id: s.id, name: label, box: worldBox(asset.json), ...summary(s), parts: partsList(s) } };
    },
  },
  {
    name: 'model.list_parts',
    kind: 'read',
    description: 'List the parts of an open model as a tree of paths (first 200), with whether each part has a mesh.',
    inputSchema: { type: 'object', properties: { scene_id: sceneId }, required: ['scene_id'] },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      return { data: { scene_id: s.id, parts: partsList(s), total: visit(s.current.json).length } };
    },
  },
  {
    name: 'model.transform',
    kind: 'model',
    description:
      'Move, rotate (degrees) or scale one part, or the whole model when part is left out. Move is in the parent space; rotate and scale happen around the part origin.',
    inputSchema: {
      type: 'object',
      properties: {
        scene_id: sceneId,
        part: partArg,
        move: { ...V3_SCHEMA, description: 'x, y, z to move by' },
        rotate: { ...V3_SCHEMA, description: 'x, y, z rotation in degrees' },
        scale: { description: 'one number for all axes, or x, y, z', anyOf: [{ type: 'number' }, V3_SCHEMA] },
      },
      required: ['scene_id'],
    },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      const move = args.move === undefined ? undefined : vec3(args.move, 'move', SCENE_MAX_MOVE);
      const rotate = args.rotate === undefined ? undefined : vec3(args.rotate, 'rotate', 360);
      let scale: V3 | undefined;
      if (typeof args.scale === 'number') scale = [args.scale, args.scale, args.scale];
      else if (args.scale !== undefined) scale = vec3(args.scale, 'scale', SCENE_MAX_SCALE);
      if (scale && scale.some((x) => x <= 0 || x > SCENE_MAX_SCALE)) throw new Error(`scale must be above 0 and at most ${SCENE_MAX_SCALE}`);
      if (!move && !rotate && !scale) throw new Error('give move, rotate or scale');
      commit(s, { op: 'transform', part: typeof args.part === 'string' && args.part ? args.part : undefined, move, rotate, scale });
      return { data: { scene_id: s.id, ...summary(s) } };
    },
  },
  {
    name: 'model.scene_set_material',
    kind: 'model',
    description:
      'Change the colour, metalness, roughness, glow, opacity or glass look of one part. Only that part changes, even if parts shared a material.',
    inputSchema: {
      type: 'object',
      properties: {
        scene_id: sceneId,
        part: partArg,
        color: hexArg('base colour, e.g. #c0392b'),
        metalness: num('0 to 1', 0, 1),
        roughness: num('0 to 1', 0, 1),
        emissive: hexArg('glow colour'),
        emissive_intensity: num('0 to 1', 0, 1),
        opacity: num('0 (clear) to 1 (solid)', 0, 1),
        glass: { type: 'boolean', description: 'true for a clear glass look' },
      },
      required: ['scene_id', 'part'],
    },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      const e: Edit = {
        op: 'material',
        part: String(args.part ?? ''),
        color: args.color as string | undefined,
        metalness: args.metalness as number | undefined,
        roughness: args.roughness as number | undefined,
        emissive: args.emissive as string | undefined,
        emissiveIntensity: args.emissive_intensity as number | undefined,
        opacity: args.opacity as number | undefined,
        glass: args.glass as boolean | undefined,
      };
      if (!e.part) throw new Error('give the part name');
      if (e.color === undefined && e.metalness === undefined && e.roughness === undefined && e.emissive === undefined && e.emissiveIntensity === undefined && e.opacity === undefined && e.glass === undefined) {
        throw new Error('give at least one material value');
      }
      commit(s, e);
      return { data: { scene_id: s.id, ...summary(s) } };
    },
  },
  {
    name: 'model.remove_part',
    kind: 'model',
    description: 'Hide a part and everything under it. Undo with model.undo.',
    inputSchema: { type: 'object', properties: { scene_id: sceneId, part: partArg }, required: ['scene_id', 'part'] },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      commit(s, { op: 'remove', part: String(args.part ?? '') });
      return { data: { scene_id: s.id, ...summary(s) } };
    },
  },
  {
    name: 'model.merge',
    kind: 'model',
    description:
      'Add a second library model or design into the open model, moved by offset. Both keep their own parts and materials.',
    inputSchema: {
      type: 'object',
      properties: {
        scene_id: sceneId,
        library_id: str('library model id', 80),
        design_id: str('id of a model made in this reply', 40),
        offset: { ...V3_SCHEMA, description: 'where to put it, x y z' },
        label: str('name of the merged group', 80),
      },
      required: ['scene_id'],
    },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      const { asset, label } = loadOther(args, ctx);
      const offset = args.offset === undefined ? [0, 0, 0] as V3 : vec3(args.offset, 'offset', SCENE_MAX_MOVE);
      commit(s, { op: 'merge', other: asset, label: typeof args.label === 'string' && args.label ? args.label : label, offset });
      return { data: { scene_id: s.id, parts: partsList(s).length, ...summary(s) } };
    },
  },
  {
    name: 'model.duplicate',
    kind: 'model',
    description: 'Copy one part (with its children) and place the copy offset from the original.',
    inputSchema: {
      type: 'object',
      properties: { scene_id: sceneId, part: partArg, offset: { ...V3_SCHEMA, description: 'offset of the copy, x y z' } },
      required: ['scene_id', 'part'],
    },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      const offset = args.offset === undefined ? [0.5, 0, 0] as V3 : vec3(args.offset, 'offset', SCENE_MAX_MOVE);
      commit(s, { op: 'duplicate', part: String(args.part ?? ''), offset });
      return { data: { scene_id: s.id, ...summary(s) } };
    },
  },
  {
    name: 'model.scene_array',
    kind: 'model',
    description: `Make a row of copies of one part: count copies (2 to ${SCENE_MAX_ARRAY_COUNT}) spaced by step.`,
    inputSchema: {
      type: 'object',
      properties: {
        scene_id: sceneId,
        part: partArg,
        count: { type: 'integer', minimum: 2, maximum: SCENE_MAX_ARRAY_COUNT, description: 'how many copies in all' },
        step: { ...V3_SCHEMA, description: 'spacing between copies, x y z' },
      },
      required: ['scene_id', 'part', 'count', 'step'],
    },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      const step = vec3(args.step, 'step', SCENE_MAX_MOVE);
      commit(s, { op: 'array', part: String(args.part ?? ''), count: Number(args.count), step });
      return { data: { scene_id: s.id, ...summary(s) } };
    },
  },
  {
    name: 'model.scene_mirror',
    kind: 'model',
    description: 'Add a mirrored copy of one part across a plane on x, y or z, at a given position.',
    inputSchema: {
      type: 'object',
      properties: {
        scene_id: sceneId,
        part: partArg,
        axis: { type: 'string', enum: ['x', 'y', 'z'], description: 'the axis the mirror plane is across' },
        at: num('where the plane is along that axis', -SCENE_MAX_MOVE, SCENE_MAX_MOVE),
      },
      required: ['scene_id', 'part', 'axis'],
    },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      const axis = args.axis as 'x' | 'y' | 'z';
      if (!['x', 'y', 'z'].includes(axis)) throw new Error('axis must be x, y or z');
      commit(s, { op: 'mirror', part: String(args.part ?? ''), axis, at: typeof args.at === 'number' ? args.at : 0 });
      return { data: { scene_id: s.id, ...summary(s) } };
    },
  },
  {
    name: 'model.scene_label_part',
    kind: 'model',
    description: 'Attach a text label to the top of one part (a callout anchor the board can draw from).',
    inputSchema: {
      type: 'object',
      properties: { scene_id: sceneId, part: partArg, text: str('label text', 120) },
      required: ['scene_id', 'part', 'text'],
    },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      const text = String(args.text ?? '').trim();
      if (!text) throw new Error('the label text is empty');
      commit(s, { op: 'label', part: String(args.part ?? ''), text });
      return { data: { scene_id: s.id, label: text, ...summary(s) } };
    },
  },
  {
    name: 'model.preview_info',
    kind: 'read',
    description: 'Size, bounding box, part count and vertex count of an open model.',
    inputSchema: { type: 'object', properties: { scene_id: sceneId }, required: ['scene_id'] },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      return { data: { scene_id: s.id, name: s.label, box: worldBox(s.current.json), ...summary(s) } };
    },
  },
  {
    name: 'model.export_glb',
    kind: 'model',
    description: 'Build the GLB file of an open model (headless). The host sends it as a file; it is not shown as text.',
    inputSchema: { type: 'object', properties: { scene_id: sceneId }, required: ['scene_id'] },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      const bytes = exportGlb(s.current);
      s.lastExport = bytes;
      return { data: { scene_id: s.id, bytes: bytes.byteLength, ...summary(s), note: 'file ready' } };
    },
  },
  {
    name: 'model.undo',
    kind: 'model',
    description: 'Undo the last edit of an open model.',
    inputSchema: { type: 'object', properties: { scene_id: sceneId }, required: ['scene_id'] },
    handler: (args, ctx) => {
      const s = sceneOf(ctx, args.scene_id);
      if (s.edits.length === 0) throw new Error('nothing to undo');
      s.edits.pop();
      s.current = applyEdits(s.source, s.edits);
      return { data: { scene_id: s.id, ...summary(s) } };
    },
  },
];

