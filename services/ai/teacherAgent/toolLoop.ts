/**
 * One request's tool loop. The model sees the compact tool list and answers with tool calls.
 * Read tools run here, and their results go back to the model, at most MAX_READ_ROUNDS times.
 * Then the action calls of the last reply form one all-or-nothing batch.
 * If the model fails (no usable answer, or a timeout), the request is asked once more in the
 * legacy action format, which the parser still reads.
 */
import type { AgentAction } from './schema';
import type { AgentBoard } from './executor';
import type { DesignStore } from './model3d/design';
import { normalizeAction } from './normalize';
import { agentRegistry } from './tools';
import { parseToolReply, TOOL_MAX_CALLS, type ToolCall, type ToolRegistry } from './tools/registry';

export const MAX_READ_ROUNDS = 2;
/** No new read round starts after this much time, so one request stays bounded. */
export const TOOL_LOOP_BUDGET_MS = 120_000;
const RESULT_MAX = 2000;

/** One model call. Null means the model gave nothing usable (a failure or a timeout). */
export type Ask = (system: string, user: string) => Promise<string | null>;

export interface LoopReply {
  explanation: string;
  actions: AgentAction[];
  dropped: number;
  malformed: boolean;
  mode: 'tools' | 'legacy';
  /** Read calls the model asked for. They are answered in the next round and never staged. */
  readCalls: ToolCall[];
  /** Why the batch was refused (empty when every call passed). */
  errors: string[];
}

export interface StageResult {
  ok: boolean;
  actions: AgentAction[];
  errors: string[];
}

const COLOUR_NAMES: Record<string, string> = {
  red: '#e53935', green: '#43a047', blue: '#1e88e5', yellow: '#fdd835', orange: '#fb8c00', purple: '#8e24aa', pink: '#ec407a',
  white: '#ffffff', black: '#212121', grey: '#9e9e9e', gray: '#9e9e9e', brown: '#8d6e63',
};

const KIND_ALIASES: Record<string, string> = {
  atom: 'sphere', ball: 'sphere', bead: 'sphere', bond: 'cylinder', stick: 'cylinder', rod: 'cylinder', tube: 'cylinder', cube: 'box', cuboid: 'box', block: 'box', cap: 'capsule',
};

/** Model ids must be lowercase letters, digits or underscores (molecule.water becomes molecule_water). */
export function modelIdFix(value: string): string {
  const fixed = value.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^[^a-z]+/, '').slice(0, 32);
  return fixed || value;
}

/** Part ids follow the same rule as model ids, up to 40 characters. */
export function partIdFix(value: string): string {
  const fixed = value.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^[^a-z]+/, 'p').slice(0, 40);
  return fixed || value;
}

/** Fixes the argument slips the live keyless replies made: dotted model ids, uppercase part ids and non-listed part kinds. */
export function repairModelArgs(name: string, args: Record<string, unknown>): Record<string, unknown> {
  if (!name.startsWith('model.')) return args;
  const out: Record<string, unknown> = { ...args };
  if (typeof out.design === 'string') out.design = modelIdFix(out.design);
  if (name === 'model.create' && typeof out.id === 'string') out.id = modelIdFix(out.id);
  if (name !== 'model.create') {
    if (typeof out.id === 'string') out.id = partIdFix(out.id);
    if (typeof out.part === 'string') out.part = partIdFix(out.part);
    if (typeof out.newId === 'string') out.newId = partIdFix(out.newId);
    if (Array.isArray(out.parts)) out.parts = out.parts.map((x) => (typeof x === 'string' ? partIdFix(x) : x));
  }
  if (out.colour === undefined && typeof out.color === 'string') {
    out.colour = out.color;
    delete out.color;
  }
  if (typeof out.colour === 'string' && !/^#[0-9a-fA-F]{6}$/.test(out.colour)) out.colour = COLOUR_NAMES[out.colour.trim().toLowerCase()] ?? out.colour;
  if (name === 'model.add_part' && typeof out.kind === 'string') out.kind = KIND_ALIASES[out.kind.toLowerCase()] ?? out.kind;
  return out;
}

export function stageCalls(registry: ToolRegistry, calls: ToolCall[], board: AgentBoard, isAr: boolean): StageResult {
  if (calls.length > TOOL_MAX_CALLS) return { ok: false, actions: [], errors: [`too many calls, at most ${TOOL_MAX_CALLS}`] };
  const models: DesignStore = new Map();
  const ctx = { board, models, isAr };
  const actions: AgentAction[] = [];
  const errors: string[] = [];
  for (const call of calls) {
    if (call.legacy) {
      actions.push(call.legacy);
      continue;
    }
    // Near-miss shapes (op, sticky, middle...) are repaired by the same normaliser as the legacy path.
    const tool = registry.resolve(call.name);
    let args: Record<string, unknown> = repairModelArgs(call.name, call.arguments);
    if (tool?.kind === 'action') {
      const { type: _type, ...rest } = normalizeAction({ type: tool.name.replace(/^board\./, ''), ...call.arguments }) as Record<string, unknown>;
      args = rest;
    }
    const r = registry.invoke(call.name, args, ctx);
    if (r.ok === false) {
      errors.push(r.error);
      continue;
    }
    if (r.ret.stage?.length) actions.push(...r.ret.stage);
  }
  return { ok: errors.length === 0, actions, errors };
}

/** Reads one model reply, in either format. Legacy replies give exactly the parser's own actions. */
export function readReply(text: string, board: AgentBoard, isAr: boolean): LoopReply {
  const parsed = parseToolReply(text);
  if (parsed.mode === 'legacy') {
    return {
      explanation: parsed.explanation,
      actions: parsed.calls.flatMap((c) => (c.legacy ? [c.legacy] : [])),
      dropped: parsed.dropped,
      malformed: parsed.malformed,
      mode: 'legacy',
      readCalls: [],
      errors: [],
    };
  }
  const registry = agentRegistry();
  const readCalls = parsed.calls.filter((c) => registry.resolve(c.name)?.kind === 'read');
  const actionCalls = parsed.calls.filter((c) => !readCalls.includes(c));
  const staged = stageCalls(registry, actionCalls, board, isAr);
  return {
    explanation: parsed.explanation,
    actions: staged.ok ? staged.actions : [],
    dropped: 0,
    malformed: false,
    mode: 'tools',
    readCalls,
    errors: staged.errors,
  };
}

function runReads(calls: ToolCall[], board: AgentBoard, isAr: boolean): Array<{ tool: string; result: string }> {
  const registry = agentRegistry();
  return calls.map((c) => ({
    tool: registry.resolve(c.name)?.name ?? c.name,
    result: registry.call(c.name, c.arguments, { board, models: new Map(), isAr }).content[0].text.slice(0, RESULT_MAX),
  }));
}

function buildReadUser(user: string, results: Array<{ tool: string; result: string }>, isAr: boolean): string {
  return [
    user,
    '',
    isAr ? 'نتائج الأدوات التي طلبتها:' : 'Results of the read tools you asked for:',
    ...results.map((r) => `${r.tool}: ${r.result}`),
    '',
    isAr
      ? 'الآن أرسل الرد النهائي: استدعاءات أدوات اللوحة فقط، في JSON واحد.'
      : 'Now send the final reply: one JSON object with the board tool calls only.',
  ].join('\n');
}

function buildBatchRepairUser(user: string, errors: string[], isAr: boolean): string {
  return [
    user,
    '',
    isAr ? 'استدعاءات رُفضت، ولم يتغير شيء في اللوحة:' : 'These tool calls were refused, so nothing changed on the board:',
    ...errors.slice(0, 6).map((e) => e.slice(0, 120)),
    '',
    isAr
      ? 'أرسل الرد كاملاً مرة واحدة فقط كـ JSON واحد مصحح، واستخدم أسماء الأدوات الموجودة في القائمة فقط.'
      : 'Send the whole reply once more as ONE corrected JSON object. Use only the tool names from the list.',
  ].join('\n');
}

export interface LoopInput {
  /** The tool-format system prompt. */
  system: string;
  /** The legacy single-shot system prompt, used only when the model fails. */
  legacySystem: string;
  user: string;
  board: AgentBoard;
  isAr: boolean;
  /** The first tool-format call (it keeps its own retry). */
  first: Ask;
  /** Every later call (one attempt, with its own timeout). */
  next: Ask;
}

export interface LoopResult {
  text: string | null;
  reply: LoopReply | null;
  readRounds: number;
  fellBack: boolean;
}

export async function runToolLoop(input: LoopInput): Promise<LoopResult> {
  const started = Date.now();
  const inTime = (): boolean => Date.now() - started < TOOL_LOOP_BUDGET_MS;
  let readRounds = 0;
  let fellBack = false;
  let text: string | null = await input.first(input.system, input.user);
  let reply: LoopReply | null = text ? readReply(text, input.board, input.isAr) : null;

  while (text && reply && reply.readCalls.length > 0 && readRounds < MAX_READ_ROUNDS && inTime()) {
    readRounds += 1;
    const results = runReads(reply.readCalls, input.board, input.isAr);
    const more: string | null = await input.next(input.system, buildReadUser(input.user, results, input.isAr));
    if (!more) {
      text = null;
      break;
    }
    text = more;
    reply = readReply(more, input.board, input.isAr);
  }

  if (!text || !reply) {
    fellBack = true;
    text = await input.next(input.legacySystem, input.user);
    reply = text ? { ...readReply(text, input.board, input.isAr), readCalls: [] } : null;
  }

  if (text && reply && reply.errors.length > 0) {
    const fixedText = await input.next(input.system, buildBatchRepairUser(input.user, reply.errors, input.isAr));
    const fixed = fixedText ? readReply(fixedText, input.board, input.isAr) : null;
    if (fixedText && fixed && !fixed.malformed && fixed.errors.length === 0) {
      text = fixedText;
      reply = { ...fixed, readCalls: [] };
    } else {
      reply = { ...reply, actions: [], malformed: true };
    }
  }

  return { text, reply, readRounds, fellBack };
}
