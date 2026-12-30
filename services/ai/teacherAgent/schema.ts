import { z } from 'zod';
import { repairJsonDetailed } from './jsonRepair';

/**
 * Structured actions the AI Teacher may ask the board to perform.
 * The model only ever returns these; anything else is dropped before it
 * reaches the board (see parseAgentReply).
 */

export const AGENT_MAX_ACTIONS = 40;
const AGENT_MAX_EXPLANATION = 600;

const coord = z.number().finite().min(-4000).max(4000);
const delta = z.number().finite().min(-4000).max(4000);
const size = z.number().finite().min(10).max(2000);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected #rrggbb');
const elementId = z.string().trim().min(1).max(64);
const text = z.string().trim().min(1).max(600);
const shortText = z.string().trim().min(1).max(120);
const direction = z.enum(['row', 'column']);
const alignAxis = z.enum(['left', 'center', 'right', 'top', 'middle', 'bottom']);

/** Optional place and size for a diagram. Missing values mean "find free space". */
const footprint = {
  x: coord.optional(),
  y: coord.optional(),
  w: z.number().finite().min(200).max(1500).optional(),
  h: z.number().finite().min(200).max(900).optional(),
};

export const AgentAction = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('text'),
    text,
    x: coord,
    y: coord,
    fontSize: z.number().min(12).max(96).optional(),
    color: color.optional(),
    id: elementId.optional(),
  }),
  z.object({
    type: z.literal('note'),
    text,
    x: coord,
    y: coord,
    w: z.number().min(80).max(800).optional(),
    color: color.optional(),
    id: elementId.optional(),
  }),
  z.object({
    type: z.literal('shape'),
    shape: z.enum(['rect', 'ellipse', 'triangle', 'diamond']),
    x: coord,
    y: coord,
    w: size,
    h: size,
    color: color.optional(),
    label: text.optional(),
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
  z.object({
    type: z.literal('flow'),
    direction: direction.default('row'),
    x: coord.optional(),
    y: coord.optional(),
    nodes: z.array(z.object({ id: elementId, label: text })).min(2).max(12),
    edges: z.array(z.object({ from: elementId, to: elementId })).max(24).default([]),
  }),
  z.object({
    type: z.literal('update'),
    id: elementId,
    text: text.optional(),
    color: color.optional(),
    x: coord.optional(),
    y: coord.optional(),
  }),
  z.object({ type: z.literal('move'), id: elementId, dx: delta, dy: delta }),
  z.object({ type: z.literal('delete'), id: elementId }),
  z.object({
    type: z.literal('arrange'),
    ids: z.array(elementId).min(2).max(40),
    direction: direction.default('row'),
    x: coord.optional(),
    y: coord.optional(),
    gap: z.number().min(0).max(200).default(40),
  }),
  z.object({
    type: z.literal('align'),
    ids: z.array(elementId).min(2).max(40),
    axis: alignAxis,
  }),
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
    x: coord.optional(),
    y: coord.optional(),
    w: z.number().finite().min(80).max(800).optional(),
    h: z.number().finite().min(80).max(800).optional(),
    id: elementId.optional(),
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
  const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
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
  const envelope = found && !found.truncated ? found.value : null;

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
    const parsed = AgentAction.safeParse(item);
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
