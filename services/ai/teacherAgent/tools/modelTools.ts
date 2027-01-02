/**
 * 3D model design tools. They edit a per-reply design (a validated JSON scene graph) and
 * never touch the board, except model.place_on_board, which stages one model3d action.
 * The executor validates the design again before drawing it.
 */
import {
  addPart,
  animate,
  arrayPart,
  createDesign,
  DESIGN_MAX_VERTICES,
  designStats,
  groupParts,
  labelPart,
  mirrorPart,
  setMaterial,
  validateDesign,
  type ModelDesign,
  type Res,
} from '../model3d/design';
import { stageAction, type McpTool, type ToolCtx, type ToolReturn } from './registry';
import { LIBRARY_PLACE_PROPERTIES, parseLibraryPlacement } from '../model3d/library/placement';

const str = (description: string, maxLength = 40) => ({ type: 'string', description, maxLength });
const num = (description: string, minimum?: number, maximum?: number) => ({
  type: 'number',
  description,
  ...(minimum !== undefined ? { minimum } : {}),
  ...(maximum !== undefined ? { maximum } : {}),
});
const vec3 = (description: string) => ({ type: 'array', description, items: { type: 'number' }, minItems: 3, maxItems: 3 });
const DESIGN = str('design id from model.create', 40);

function need(ctx: ToolCtx, id: unknown): ModelDesign {
  const d = ctx.models.get(String(id));
  if (!d) throw new Error(`no design ${String(id)}, call model.create first`);
  return d;
}

/** Turns a Res into a thrown error, so the batch refuses the whole call. */
function ok(res: Res): { ok: true } {
  if (res.ok === false) throw new Error(res.error);
  return { ok: true };
}

const PART_INPUT = {
  kind: { type: 'string', enum: ['box', 'sphere', 'cylinder', 'cone', 'torus', 'capsule'] },
  position: vec3('x, y, z'),
  rotation: vec3('rotation in degrees'),
  scale: vec3('scale x, y, z'),
  color: str('hex color like #3366cc', 9),
};

/** Stages a ready-made library model (id from models.search) with optional edits. */
function placeLibrary(args: Record<string, unknown>): ToolReturn {
  const parsed = parseLibraryPlacement(args);
  if (parsed.ok === false) throw new Error(parsed.error);
  const p = parsed.value;
  return stageAction({
    type: 'model3d',
    library: p.library,
    description: p.model.name.ar,
    edits: p.edits,
    x: p.x,
    y: p.y,
    w: p.w,
    h: p.h,
    ...(p.title ? { title: p.title } : {}),
  });
}

export const modelTools: McpTool[] = [
  {
    name: 'model.create',
    kind: 'model',
    description: 'Start a new 3D model. Give it an id and a name. Returns the id to use in the other model tools.',
    inputSchema: { type: 'object', properties: { id: str('short id, letters and digits', 40), name: str('name shown to the student', 80) }, required: ['id', 'name'] },
    handler: (args, ctx) => {
      ok(createDesign(ctx.models, args.id, args.name));
      return { data: { design: String(args.id) } };
    },
  },
  {
    name: 'model.add_part',
    kind: 'model',
    description: 'Add one shape to a model: box, sphere, cylinder, cone, torus or capsule. Sizes come from scale.',
    inputSchema: {
      type: 'object',
      properties: { design: DESIGN, id: str('part id', 40), ...PART_INPUT, label: str('optional label text', 60) },
      required: ['design', 'id', 'kind'],
    },
    handler: (args, ctx) => {
      const { design, color, ...rest } = args;
      const part: Record<string, unknown> = { ...rest, ...(color !== undefined ? { material: { color } } : {}) };
      return { data: { part: part.id, ok: ok(addPart(need(ctx, design), part)).ok } };
    },
  },
  {
    name: 'model.set_material',
    kind: 'model',
    description: 'Set a part color, metal, roughness, glow or glass look.',
    inputSchema: {
      type: 'object',
      properties: {
        design: DESIGN,
        part: str('part id', 40),
        color: str('hex color', 9),
        metalness: num('0 to 1', 0, 1),
        roughness: num('0 to 1', 0, 1),
        emissive: str('glow color', 9),
        emissiveIntensity: num('glow strength', 0, 4),
        glass: { type: 'boolean' },
      },
      required: ['design', 'part'],
    },
    handler: (args, ctx) => {
      const { design, part, ...patch } = args;
      return { data: { ok: ok(setMaterial(need(ctx, design), String(part), patch)).ok } };
    },
  },
  {
    name: 'model.group',
    kind: 'model',
    description: 'Group several parts so they move together in an animation.',
    inputSchema: {
      type: 'object',
      properties: { design: DESIGN, group: str('group id', 40), parts: { type: 'array', items: { type: 'string' }, maxItems: 60 } },
      required: ['design', 'group', 'parts'],
    },
    handler: (args, ctx) => ({ data: { ok: ok(groupParts(need(ctx, args.design), String(args.group), args.parts as string[])).ok } }),
  },
  {
    name: 'model.mirror',
    kind: 'model',
    description: 'Copy a part mirrored across an axis (x, y or z). Use it for symmetric parts.',
    inputSchema: {
      type: 'object',
      properties: { design: DESIGN, part: str('part id', 40), axis: { type: 'string', enum: ['x', 'y', 'z'] }, newId: str('id of the copy', 40) },
      required: ['design', 'part', 'axis', 'newId'],
    },
    handler: (args, ctx) => ({ data: { ok: ok(mirrorPart(need(ctx, args.design), String(args.part), args.axis as 'x' | 'y' | 'z', String(args.newId))).ok } }),
  },
  {
    name: 'model.array',
    kind: 'model',
    description: 'Repeat a part in a row. count copies, each moved by offset.',
    inputSchema: {
      type: 'object',
      properties: { design: DESIGN, part: str('part id', 40), count: num('copies', 2, 12), offset: vec3('step between copies'), prefix: str('id prefix', 20) },
      required: ['design', 'part', 'count', 'offset', 'prefix'],
    },
    handler: (args, ctx) => ({
      data: { ok: ok(arrayPart(need(ctx, args.design), String(args.part), Number(args.count), args.offset, String(args.prefix))).ok },
    }),
  },
  {
    name: 'model.animate',
    kind: 'model',
    description: 'Make a part or the whole model move: spin, bob, explode or orbit.',
    inputSchema: {
      type: 'object',
      properties: {
        design: DESIGN,
        kind: { type: 'string', enum: ['spin', 'bob', 'explode', 'orbit'] },
        target: str('part or group id, empty for the whole model', 40),
        speed: num('speed, 0.2 to 3', 0.2, 3),
      },
      required: ['design', 'kind'],
    },
    handler: (args, ctx) => ({ data: { ok: ok(animate(need(ctx, args.design), args.kind, (typeof args.target === 'string' && args.target ? args.target : null), args.speed ?? 1)).ok } }),
  },
  {
    name: 'model.label_part',
    kind: 'model',
    description: 'Put a text label on a part. The label is shown on the model.',
    inputSchema: {
      type: 'object',
      properties: { design: DESIGN, part: str('part id', 40), text: str('label text', 60) },
      required: ['design', 'part', 'text'],
    },
    handler: (args, ctx) => ({ data: { ok: ok(labelPart(need(ctx, args.design), String(args.part), String(args.text))).ok } }),
  },
  {
    name: 'model.preview',
    kind: 'model',
    description: 'Check a model: number of parts, vertex count, size. Use it before placing.',
    inputSchema: { type: 'object', properties: { design: DESIGN }, required: ['design'] },
    handler: (args, ctx) => ({ data: designStats(need(ctx, args.design)) }),
  },
  {
    name: 'model.place_on_board',
    kind: 'model',
    description: 'Put a finished model on the board at x, y with a width and height.',
    inputSchema: {
      type: 'object',
      properties: {
        design: DESIGN,
        ...LIBRARY_PLACE_PROPERTIES,
        x: num('x position'),
        y: num('y position'),
        w: num('width', 40, 1200),
        h: num('height', 40, 1200),
        title: str('title', 80),
      },
      required: ['x', 'y', 'w', 'h'],
    },
    handler: (args, ctx) => {
      if (args.library !== undefined) return placeLibrary(args);
      if (args.design === undefined) throw new Error('give a design id or a library id');
      const d = need(ctx, args.design);
      const stats = designStats(d);
      if (stats.vertices > DESIGN_MAX_VERTICES) throw new Error(`model is too heavy (${stats.vertices} vertices)`);
      const checked = validateDesign(d);
      if (checked.ok === false) throw new Error(checked.error);
      return stageAction({
        type: 'model3d',
        model: `d_${d.id}`,
        description: d.name,
        design: d,
        x: args.x,
        y: args.y,
        w: args.w,
        h: args.h,
        ...(args.title ? { title: args.title } : {}),
      });
    },
  },
];
