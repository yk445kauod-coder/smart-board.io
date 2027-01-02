import { resolveBoardFont } from '../../../shared/board/fonts';
import { z } from 'zod';
import { repairJsonDetailed } from './jsonRepair';
import { isRegionName, sanitizeNumber, type RegionName } from './layout';
import { normalizeAction, normalizeEnvelope } from './normalize';
import { sceneSpec } from './scenes/registry';
import { SVG_MAX_CHARS, SVG_PRESETS, svgProblem } from './scenes/sanitize';
import { CanvasActionSchema } from './canvas/schema';
import { sanitizeAt } from './atParse';

/**
 * Structured actions the AI Teacher may ask the board to perform.
 * The model only ever returns these; anything else is dropped before it
 * reaches the board (see parseAgentReply).
 *
 * Placement is decided by the board, not by the model. Coordinates are still
 * accepted (they are a hint), but they are sanitized: numeric strings are read,
 * NaN, Infinity and non-numbers are ignored, and out-of-range numbers are clamped.
 * A bad coordinate never drops the whole action.
 */

export const AGENT_MAX_ACTIONS = 40;
const AGENT_MAX_EXPLANATION = 600;
/** Smallest font the board will draw. Smaller requests are raised to this. */
const MIN_TEXT_FONT = 22;

const coord = z.number().finite().min(-4000).max(4000);
const delta = z.number().finite().min(-4000).max(4000);
const size = z.number().finite().min(10).max(2000);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected #rrggbb');
const elementId = z.string().trim().min(1).max(64);
const text = z.string().trim().min(1).max(600);
const shortText = z.string().trim().min(1).max(120);
const direction = z.enum(['row', 'column']);
const alignAxis = z.enum(['left', 'center', 'right', 'top', 'middle', 'bottom']);
const cardKind = z.enum(['title', 'concept', 'definition', 'example', 'steps', 'bullets', 'summary']);

/** A coordinate the model may send in any shape: sanitized to a number or dropped (undefined). */
const looseCoord = z.unknown().optional().transform((value) => sanitizeNumber(value, -4000, 4000));
/** A region name; an unknown name is dropped (undefined) so the board picks a place. */
const looseRegion = z.unknown().optional().transform((value): RegionName | undefined => (isRegionName(value) ? value : undefined));
/** A font size, raised to the readable minimum. */
const fontSizeField = z.number().finite().min(8).max(96).transform((v) => Math.max(MIN_TEXT_FONT, v));
/** Optional relative placement (right of, below, inside, between, grid). A bad shape is dropped. */
const atField = z.unknown().optional().transform((value) => sanitizeAt(value));

/** Short label text for visuals. */
const capText = z.string().trim().min(1).max(160);
/** A board font name: near-miss spellings are mapped to the catalogue, anything else is dropped. */
const fontFamilyField = z.unknown().transform((value) => resolveBoardFont(value)).optional();

/** Optional place and size for a diagram. Missing values mean "find free space". */
const footprint = {
  x: looseCoord,
  y: looseCoord,
  region: looseRegion,
  at: atField,
  w: z.number().finite().min(200).max(1500).optional(),
  h: z.number().finite().min(200).max(900).optional(),
};

// Optional: how the text is shown. Missing means the app detects it from the text.
const richFormat = z.enum(['markdown', 'latex', 'plain']);

export const AgentAction = z.discriminatedUnion('type', [
  // Canvas objects (frames, sticky notes, mind maps...). Parsed loosely; canvas/schema.ts normalises them.
  z.object({
    type: z.literal('text'),
    text,
    format: richFormat.optional(),
    x: looseCoord,
    y: looseCoord,
    region: looseRegion,
    fontSize: fontSizeField.optional(),
    at: atField,
    fontFamily: fontFamilyField,
    color: color.optional(),
    id: elementId.optional(),
  }),
  z.object({
    type: z.literal('note'),
    text,
    format: richFormat.optional(),
    fontFamily: fontFamilyField,
    x: looseCoord,
    y: looseCoord,
    region: looseRegion,
    w: z.number().min(80).max(800).optional(),
    at: atField,
    color: color.optional(),
    id: elementId.optional(),
  }),
  z.object({
    type: z.literal('shape'),
    shape: z.enum(['rect', 'ellipse', 'triangle', 'diamond']),
    x: looseCoord,
    y: looseCoord,
    region: looseRegion,
    w: size,
    h: size,
    color: color.optional(),
    label: text.optional(),
    at: atField,
    id: elementId.optional(),
  }),
  z.object({
    type: z.literal('arrow'),
    x1: coord,
    y1: coord,
    x2: coord,
    y2: coord,
    color: color.optional(),
    id: elementId.optional(),
  }),
  // A lesson card: a title band, a concept, definition, example, steps, bullets or summary box.
  z.object({
    type: z.literal('card'),
    kind: cardKind,
    format: richFormat.optional(),
    title: text.optional(),
    body: text.optional(),
    items: z.array(z.string().trim().min(1).max(200)).max(8).default([]),
    accent: color.optional(),
    x: looseCoord,
    y: looseCoord,
    region: looseRegion,
    w: z.number().finite().min(300).max(1520).optional(),
    at: atField,
    id: elementId.optional(),
  }),
  z.object({
    type: z.literal('flow'),
    direction: direction.default('row'),
    x: looseCoord,
    y: looseCoord,
    region: looseRegion,
    nodes: z.array(z.object({ id: elementId, label: text })).min(2).max(12),
    edges: z.array(z.object({ from: elementId, to: elementId })).max(24).default([]),
  }),
  z.object({
    type: z.literal('update'),
    id: elementId,
    text: text.optional(),
    format: richFormat.optional(),
    color: color.optional(),
    x: looseCoord,
    y: looseCoord,
  }),
  z.object({ type: z.literal('move'), id: elementId, dx: delta, dy: delta }),
  z.object({ type: z.literal('delete'), id: elementId }),
  z.object({
    type: z.literal('arrange'),
    ids: z.array(elementId).min(2).max(40),
    direction: direction.default('row'),
    x: looseCoord,
    y: looseCoord,
    gap: z.number().min(0).max(200).default(40),
  }),
  z.object({
    type: z.literal('align'),
    ids: z.array(elementId).min(2).max(40),
    axis: alignAxis,
  }),
  z.object({ type: z.literal('resize'), id: elementId, w: size.optional(), h: size.optional() }),
  z.object({ type: z.literal('restyle'), id: elementId, color: color.optional(), fontSize: fontSizeField.optional(), bold: z.boolean().optional() }),
  z.object({ type: z.literal('replaceText'), id: elementId, find: shortText, replace: z.string().max(600).default('') }),
  z.object({ type: z.literal('duplicate'), id: elementId, at: atField }),
  z.object({ type: z.literal('swap'), a: elementId, b: elementId }),
  z.object({ type: z.literal('group'), ids: z.array(elementId).min(2).max(40) }),
  z.object({ type: z.literal('layer'), id: elementId, to: z.enum(['front', 'back']) }),
  z.object({ type: z.literal('annotate'), id: elementId, kind: z.enum(['underline', 'circle', 'box', 'bracket', 'arrow']), color: color.optional() }),
  z.object({ type: z.literal('clearRegion'), region: z.string().trim().min(1).max(40).refine((v) => isRegionName(v), 'unknown region') }),
  z.object({ type: z.literal('undoLast') }),
  z.object({ type: z.literal('addPage'), title: z.string().trim().max(120).optional() }),

  // Educational diagrams. The executor lays these out; the model gives content only.
  z.object({
    type: z.literal('mindMap'),
    center: shortText,
    branches: z
      .array(z.object({ label: shortText, children: z.array(shortText).max(4).optional() }))
      .min(2)
      .max(8),
    ...footprint,
  }),
  z.object({
    type: z.literal('process'),
    steps: z.array(shortText).min(2).max(10),
    ...footprint,
  }),
  z.object({
    type: z.literal('timeline'),
    events: z.array(shortText).min(2).max(8),
    ...footprint,
  }),
  z.object({
    type: z.literal('comparison'),
    headers: z.array(shortText).min(2).max(4),
    rows: z.array(z.array(shortText).max(4)).min(1).max(6),
    ...footprint,
  }),
  z.object({
    type: z.literal('numberLine'),
    min: z.number().finite().min(-1000).max(1000),
    max: z.number().finite().min(-1000).max(1000),
    step: z.number().finite().min(0.01).max(1000),
    ...footprint,
  }),
  z.object({
    type: z.literal('graph'),
    xRange: z.tuple([z.number().finite().min(-1000).max(1000), z.number().finite().min(-1000).max(1000)]),
    yRange: z.tuple([z.number().finite().min(-1000).max(1000), z.number().finite().min(-1000).max(1000)]),
    xLabel: shortText.optional(),
    yLabel: shortText.optional(),
    points: z
      .array(z.object({
        x: z.number().finite().min(-1000).max(1000),
        y: z.number().finite().min(-1000).max(1000),
        label: shortText.optional(),
      }))
      .max(12)
      .default([]),
    ...footprint,
  }),
  z.object({
    type: z.literal('venn'),
    first: z.object({ label: shortText, items: z.array(shortText).max(4).default([]) }),
    second: z.object({ label: shortText, items: z.array(shortText).max(4).default([]) }),
    both: z.array(shortText).max(3).default([]),
    ...footprint,
  }),
  z.object({
    type: z.literal('cycle'),
    steps: z.array(shortText).min(3).max(8),
    ...footprint,
  }),
  z.object({
    type: z.literal('image'),
    description: z.string().trim().min(3).max(200),
    caption: capText.optional(),
    frame: z.boolean().optional(),
    x: looseCoord,
    y: looseCoord,
    region: looseRegion,
    w: z.number().finite().min(80).max(800).optional(),
    h: z.number().finite().min(80).max(800).optional(),
    id: elementId.optional(),
  }),
  // Animated pseudo-3D model. model is a model id (near misses are fixed later); primitives is a small custom list
  // checked in model3d/dsl.ts. Both are kept loose here so one bad field never drops the whole reply.
  z.object({
    type: z.literal('model3d'),
    model: z.string().trim().max(80).optional(),
    primitives: z.array(z.unknown()).max(60).optional(),
    /** A model the agent designed with the model tools (see model3d/design.ts). Checked again there. */
    design: z.unknown().optional(),
    /** A ready-made library model id (see model3d/library). Its edits are checked in library/edits.ts. */
    library: z.string().trim().max(60).optional(),
    edits: z.unknown().optional(),
    title: z.string().trim().max(80).optional(),
    description: z.string().trim().max(200).optional(),
    animation: z.string().trim().max(40).optional(),
    highlight: z.string().trim().max(40).optional(),
    labels: z.boolean().optional(),
    x: looseCoord,
    y: looseCoord,
    region: looseRegion,
    w: z.number().finite().min(200).max(1200).optional(),
    h: z.number().finite().min(200).max(900).optional(),
    id: elementId.optional(),
  }),
  // r3Dfr: a 3D look for an existing element. material, depth and spin are loose; r3dfr/index.ts forgives near misses.
  z.object({
    type: z.literal('r3dfr'),
    target: elementId,
    material: z.string().trim().max(24).optional(),
    depth: z.union([z.number().finite(), z.string().max(12)]).optional(),
    spin: z.union([z.boolean(), z.string().max(12)]).optional(),
  }),

  // Visual teaching actions. Each renders as one picture on the board (see visuals/).
  z.object({ type: z.literal('formula'), tex: z.string().trim().min(1).max(160), caption: capText.optional(), ...footprint }),
  z.object({
    type: z.literal('solve'),
    title: capText.optional(),
    steps: z.array(capText).min(2).max(8),
    notes: z.array(capText).max(8).optional().transform((v) => v ?? []),
    ...footprint,
  }),
  z.object({
    type: z.literal('plot'),
    title: capText.optional(),
    fns: z.array(z.string().trim().min(1).max(80)).min(1).max(4),
    xRange: z.tuple([z.number().finite(), z.number().finite()]),
    yRange: z.tuple([z.number().finite(), z.number().finite()]),
    points: z.array(z.object({ x: z.number().finite(), y: z.number().finite(), label: capText.optional() })).max(12).optional().transform((v) => v ?? []),
    xLabel: capText.optional(),
    yLabel: capText.optional(),
    ...footprint,
  }),
  z.object({
    type: z.literal('chart'),
    kind: z.enum(['bar', 'pie', 'line']),
    title: capText.optional(),
    labels: z.array(capText).min(1).max(12),
    values: z.array(z.number().finite()).min(1).max(12),
    ...footprint,
  }),
  z.object({
    type: z.literal('fraction'),
    num: z.number().int().min(0).max(12),
    den: z.number().int().min(1).max(12),
    style: z.enum(['bar', 'circle']).optional().transform((v) => v ?? 'bar'),
    title: capText.optional(),
    ...footprint,
  }),
  z.object({
    type: z.literal('geometry'),
    kind: z.enum(['triangle', 'rectangle', 'circle', 'angle', 'cube', 'prism', 'cylinder']),
    title: capText.optional(),
    labels: z.array(capText).max(3).optional().transform((v) => v ?? []),
    angles: z.array(z.number().finite().min(0).max(180)).max(3).optional().transform((v) => v ?? []),
    right: z.boolean().optional(),
    ...footprint,
  }),
  z.object({
    type: z.literal('infographic'),
    kind: z.enum(['steps', 'cycle', 'vs', 'timeline', 'facts', 'stat', 'didYouKnow', 'annotated', 'compare', 'flashcards', 'hero', 'stats']),
    title: capText.optional(),
    items: z.array(capText).max(8).optional().transform((v) => v ?? []),
    headers: z.array(capText).max(3).optional().transform((v) => v ?? []),
    rows: z.array(z.array(capText).max(3)).max(6).optional().transform((v) => v ?? []),
    ...footprint,
  }),
  z.object({
    type: z.literal('quiz'),
    question: z.string().trim().min(3).max(200),
    choices: z.array(capText).min(2).max(4),
    answer: z.union([z.number().int().min(0).max(4), z.string().trim().min(1).max(40)]).optional(),
    ...footprint,
  }),
  // An illustrated, animated scene from the library: a known id and simple parameters only.
  z.object({
    type: z.literal('scene'),
    scene: z.string().trim().min(1).max(40).refine((id) => sceneSpec(id) !== undefined, 'unknown scene'),
    params: z.record(z.string().max(40), z.union([z.string().max(600), z.number().finite(), z.boolean()])).optional(),
    caption: shortText.optional(),
    ...footprint,
    id: elementId.optional(),
  }),
  // A small model-written svg. It must pass the strict sanitizer (shapes and text only, no scripts or links).
  z.object({
    type: z.literal('svg'),
    svg: z.string().min(20).max(SVG_MAX_CHARS).refine((s) => svgProblem(s) === null, 'unsafe or invalid svg'),
    preset: z.enum(SVG_PRESETS).optional(),
    caption: shortText.optional(),
    ...footprint,
  }),
  z.object({
    type: z.literal('simulation'),
    sim: z.string().trim().min(1).max(60),
    params: z.record(z.string().max(40), z.union([z.number(), z.boolean(), z.string()])).optional(),
    autoplay: z.boolean().optional(),
    x: looseCoord,
    y: looseCoord,
    region: looseRegion,
    w: z.number().finite().min(200).max(1000).optional(),
    h: z.number().finite().min(160).max(800).optional(),
    id: elementId.optional(),
  }),

  // Camera actions. They move the view only; they are never part of the board or undo history.
  // camera.focus: follow an element (by id), a named region, or the last thing written (default).
  z.object({
    type: z.literal('camera.focus'),
    id: elementId.optional(),
    region: looseRegion,
    last: z.boolean().optional(),
  }),
  z.object({ type: z.literal('camera.zoom'), zoom: z.number().finite().min(0.1).max(4) }),
  z.object({ type: z.literal('camera.pan'), dx: delta, dy: delta }),
  z.object({ type: z.literal('camera.fit'), region: looseRegion }),
  CanvasActionSchema,

  // Motion actions animate board elements (target, targets, sequence) or draw a preset over a region.
  // They never change the board or the undo history. Numbers are loose here; the planner clamps them.
  z.object({
    type: z.literal('motion'),
    target: elementId.optional(),
    targets: z.array(elementId).max(8).optional(),
    region: looseRegion,
    preset: z.string().trim().max(32).optional(),
    text: z.string().trim().max(200).optional(),
    value: z.number().finite().optional(),
    duration: z.number().finite().optional(),
    delay: z.number().finite().optional(),
    stagger: z.number().finite().optional(),
    sequence: z.array(z.object({
      target: elementId.optional(),
      preset: z.string().trim().max(32).optional(),
      delay: z.number().finite().optional(),
    })).max(8).optional(),
  }),
]);

export type AgentAction = z.infer<typeof AgentAction>;

export const DIAGRAM_TYPES = [
  'mindMap',
  'process',
  'timeline',
  'comparison',
  'numberLine',
  'graph',
  'venn',
  'cycle',
] as const;

export interface ParsedAgentReply {
  explanation: string;
  actions: AgentAction[];
  /** Actions that were present in the reply but failed validation. */
  dropped: number;
  /** True when the reply looked like the action envelope but could not be read. */
  malformed: boolean;
}

/**
 * Pull the first JSON object out of a model reply. Handles code fences and stray
 * prose, then retries once after repairing common damage (trailing commas,
 * curly quotes, missing closing brackets).
 */
export function extractJsonDetailed(raw: string): { value: unknown; truncated: boolean } | null {
  // Fences are not removed here: the braces below already cut them off, and a fence inside a string (a code block) must survive.
  const cleaned = raw.trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const slice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned.slice(Math.max(0, start));
  if (start < 0 || !slice) return null;
  try {
    return { value: JSON.parse(slice), truncated: false };
  } catch {
    // Fall through to repair.
  }
  const repaired = repairJsonDetailed(slice);
  try {
    return { value: JSON.parse(repaired.text), truncated: repaired.truncated };
  } catch {
    return null;
  }
}

export function extractJsonObject(raw: string): unknown | null {
  return extractJsonDetailed(raw)?.value ?? null;
}

/**
 * Read a model reply. Malformed individual actions are dropped one by one so a
 * single bad item never blocks the rest. A reply that is plain text (no JSON)
 * is treated as an explanation with no board changes.
 */
export function parseAgentReply(raw: string): ParsedAgentReply {
  const trimmed = (raw || '').trim();
  const looksStructured = /"actions"|"explanation"/.test(trimmed) || trimmed.startsWith('{');
  // A reply cut off mid-way is treated as malformed: its actions may be incomplete.
  const found = extractJsonDetailed(trimmed);
  const envelope = found && !found.truncated ? normalizeEnvelope(found.value) : null;

  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    return {
      explanation: looksStructured ? '' : trimmed.slice(0, AGENT_MAX_EXPLANATION),
      actions: [],
      dropped: 0,
      malformed: looksStructured,
    };
  }

  const obj = envelope as Record<string, unknown>;
  const explanation = typeof obj.explanation === 'string'
    ? obj.explanation.trim().slice(0, AGENT_MAX_EXPLANATION)
    : '';
  const rawActions = Array.isArray(obj.actions) ? obj.actions : [];
  const actions: AgentAction[] = [];
  let dropped = 0;
  for (const item of rawActions) {
    if (actions.length >= AGENT_MAX_ACTIONS) {
      dropped += 1;
      continue;
    }
    const parsed = AgentAction.safeParse(normalizeAction(item));
    if (parsed.success) actions.push(parsed.data);
    else dropped += 1;
  }
  return { explanation, actions, dropped, malformed: false };
}

/**
 * True when the reply is the agent's own envelope, {"explanation": ..., "actions": [...]}.
 * The route validator used to accept only legacy command arrays, so valid agent replies
 * were rejected and the request fell back to the offline builder.
 */
export function isAgentEnvelope(raw: string): boolean {
  const value = extractJsonObject(raw);
  return value !== null && typeof value === 'object' && Array.isArray((value as { actions?: unknown }).actions);
}
