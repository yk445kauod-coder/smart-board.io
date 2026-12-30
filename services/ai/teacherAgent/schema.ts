import { z } from 'zod';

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
const direction = z.enum(['row', 'column']);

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
  z.object({ type: z.literal('addPage'), title: z.string().trim().max(120).optional() }),
]);

export type AgentAction = z.infer<typeof AgentAction>;

export interface ParsedAgentReply {
  explanation: string;
  actions: AgentAction[];
  /** Actions that were present in the reply but failed validation. */
  dropped: number;
  /** True when the reply looked like the action envelope but could not be read. */
  malformed: boolean;
}

/** Pull the first JSON object out of a model reply (handles code fences and stray prose). */
export function extractJsonObject(raw: string): unknown | null {
  const cleaned = raw.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Read a model reply. Malformed individual actions are dropped one by one so a
 * single bad item never blocks the rest. A reply that is plain text (no JSON)
 * is treated as an explanation with no board changes.
 */
export function parseAgentReply(raw: string): ParsedAgentReply {
  const trimmed = (raw || '').trim();
  const looksStructured = /"actions"|"explanation"/.test(trimmed) || trimmed.startsWith('{');
  const envelope = extractJsonObject(trimmed);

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
