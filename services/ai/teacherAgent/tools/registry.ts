/**
 * MCP-shaped tool layer for the AI Teacher agent.
 *
 * Every tool has a name, a description, a JSON-Schema inputSchema and a handler.
 * The registry answers tools/list and tools/call with {content, isError}.
 *
 * A model reply becomes a batch of tool calls. The batch is all-or-nothing: it is
 * checked on a copy first, and only when every call passes is it applied, once,
 * through the one executor (applyAgentActions), so it is one undo step.
 * The existing action JSON ({"type": "text", ...}) is accepted as a legacy alias
 * and is staged the same way, so saved replies and fixtures keep working.
 */
import { AGENT_MAX_ACTIONS, AgentAction, extractJsonDetailed, parseAgentReply } from '../schema';
import { applyAgentActions, type AgentBoard, type ApplyResult } from '../executor';
import type { DesignStore } from '../model3d/design';

export const TOOL_MAX_CALLS = AGENT_MAX_ACTIONS;

export type ToolKind = 'read' | 'model' | 'action';

export interface JsonSchema {
  type: 'object';
  properties: Record<string, Record<string, unknown>>;
  required?: string[];
}

export interface ToolCtx {
  board: AgentBoard;
  models: DesignStore;
  isAr: boolean;
}

/** What a handler returns: data for the reply, and board actions to apply in the batch. */
export interface ToolReturn {
  data?: unknown;
  stage?: AgentAction[];
}

export type ToolHandler = (args: Record<string, unknown>, ctx: ToolCtx) => ToolReturn;

export interface McpTool {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  kind: ToolKind;
  handler: ToolHandler;
}

export interface ToolResult {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

export interface ToolCall {
  name: string;
  arguments: Record<string, unknown>;
  /** A legacy action already validated by the existing schema (the action JSON alias). */
  legacy?: AgentAction;
}

const RESULT_TEXT_MAX = 4000;
const textResult = (value: unknown, isError = false): ToolResult => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return { content: [{ type: 'text', text: (text ?? 'null').slice(0, RESULT_TEXT_MAX) }], ...(isError ? { isError: true } : {}) };
};

/** Compact key for near-miss tool names: case, dots, dashes and spaces do not matter. */
const nameKey = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Checks arguments against the inputSchema (required keys, basic types, enum, ranges). Returns a short problem or null. */
export function checkArgs(schema: JsonSchema, args: unknown): string | null {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return 'arguments must be an object';
  const a = args as Record<string, unknown>;
  for (const key of schema.required ?? []) if (a[key] === undefined) return `missing ${key}`;
  for (const [key, prop] of Object.entries(schema.properties)) {
    const v = a[key];
    if (v === undefined) continue;
    const t = prop.type as string | undefined;
    if (t === 'string' && typeof v !== 'string') return `${key} must be text`;
    if (t === 'number' && (typeof v !== 'number' || !Number.isFinite(v))) return `${key} must be a number`;
    if (t === 'integer' && (typeof v !== 'number' || !Number.isInteger(v))) return `${key} must be a whole number`;
    if (t === 'boolean' && typeof v !== 'boolean') return `${key} must be true or false`;
    if (t === 'array' && !Array.isArray(v)) return `${key} must be a list`;
    if (t === 'object' && (typeof v !== 'object' || v === null || Array.isArray(v))) return `${key} must be an object`;
    if (Array.isArray(prop.enum) && !prop.enum.includes(v as never)) return `${key} must be one of ${(prop.enum as unknown[]).join(', ')}`;
    if (typeof v === 'number') {
      if (typeof prop.minimum === 'number' && v < prop.minimum) return `${key} is below ${prop.minimum}`;
      if (typeof prop.maximum === 'number' && v > prop.maximum) return `${key} is above ${prop.maximum}`;
    }
    if (typeof v === 'string' && typeof prop.maxLength === 'number' && v.length > prop.maxLength) return `${key} is too long`;
  }
  return null;
}

export class ToolRegistry {
  private readonly tools = new Map<string, McpTool>();

  constructor(tools: McpTool[]) {
    for (const t of tools) {
      if (this.tools.has(t.name)) throw new Error(`duplicate tool ${t.name}`);
      this.tools.set(t.name, t);
    }
  }

  /** tools/list */
  list(): Array<{ name: string; description: string; inputSchema: JsonSchema }> {
    return [...this.tools.values()].map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
  }

  get size(): number {
    return this.tools.size;
  }

  /** Exact name, then the board. prefix, then any spelling of the name (near-miss). */
  resolve(name: string): McpTool | undefined {
    const direct = this.tools.get(name) ?? this.tools.get(`board.${name}`);
    if (direct) return direct;
    const key = nameKey(name);
    for (const t of this.tools.values()) {
      if (nameKey(t.name) === key || nameKey(t.name.replace(/^board\./, '')) === key) return t;
    }
    return undefined;
  }

  /** Runs one tool. Throws are turned into {isError: true}. Used by the batch and by tools/call. */
  invoke(name: string, args: unknown, ctx: ToolCtx): { ok: true; tool: McpTool; ret: ToolReturn } | { ok: false; error: string } {
    const tool = this.resolve(name);
    if (!tool) return { ok: false, error: `unknown tool ${name || '(empty)'}` };
    const problem = checkArgs(tool.inputSchema, args);
    if (problem) return { ok: false, error: `${tool.name}: ${problem}` };
    try {
      return { ok: true, tool, ret: tool.handler(args as Record<string, unknown>, ctx) };
    } catch (err) {
      return { ok: false, error: `${tool.name}: ${err instanceof Error ? err.message : 'failed'}` };
    }
  }

  /** tools/call: one tool, one MCP-shaped result. Board actions are returned, not applied. */
  call(name: string, args: unknown, ctx: ToolCtx): ToolResult {
    const r = this.invoke(name, args, ctx);
    if (r.ok === false) return textResult(r.error, true);
    const out: Record<string, unknown> = {};
    if (r.ret.data !== undefined) out.data = r.ret.data;
    if (r.ret.stage?.length) out.staged = r.ret.stage.length;
    return textResult(out);
  }
}

/** Reads a model reply as tool calls. Accepts {"tool_calls": [{name, arguments}]} or the legacy action envelope. */
export interface ParsedToolReply {
  explanation: string;
  calls: ToolCall[];
  /** Legacy replies only: actions dropped by the existing per-item validation. */
  dropped: number;
  malformed: boolean;
  mode: 'tools' | 'legacy';
}

export function parseToolReply(raw: string): ParsedToolReply {
  const found = extractJsonDetailed((raw || '').trim());
  const obj = found && !found.truncated && found.value && typeof found.value === 'object' && !Array.isArray(found.value)
    ? (found.value as Record<string, unknown>)
    : null;
  const list = obj ? (Array.isArray(obj.tool_calls) ? obj.tool_calls : Array.isArray(obj.calls) ? obj.calls : null) : null;
  if (!obj || !list) {
    const legacy = parseAgentReply(raw);
    return {
      explanation: legacy.explanation,
      calls: legacy.actions.map((a) => {
        const { type, ...rest } = a as AgentAction & Record<string, unknown>;
        return { name: type, arguments: rest as Record<string, unknown>, legacy: a };
      }),
      dropped: legacy.dropped,
      malformed: legacy.malformed,
      mode: 'legacy',
    };
  }
  const calls: ToolCall[] = [];
  for (const item of list.slice(0, TOOL_MAX_CALLS + 1)) {
    const c = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const name = typeof c.name === 'string' ? c.name.trim() : typeof c.tool === 'string' ? c.tool.trim() : '';
    let args: unknown = c.arguments ?? c.args ?? {};
    if (typeof args === 'string') {
      try {
        args = JSON.parse(args);
      } catch {
        args = null;
      }
    }
    // A broken call is kept as an empty name, so the whole batch is refused rather than silently shortened.
    calls.push(name && args && typeof args === 'object' && !Array.isArray(args) ? { name, arguments: args as Record<string, unknown> } : { name: '', arguments: {} });
  }
  return {
    explanation: typeof obj.explanation === 'string' ? obj.explanation.trim().slice(0, 600) : '',
    calls,
    dropped: 0,
    malformed: false,
    mode: 'tools',
  };
}

export interface BatchOutput {
  ok: boolean;
  results: ToolResult[];
  board: AgentBoard;
  applied: ApplyResult | null;
}

/**
 * Runs a batch. Read and model tools run on a copy; action tools are validated and
 * staged. If any call fails, nothing changes. Otherwise the staged actions go to the
 * executor in one call, which is one undo step.
 */
export function runToolBatch(
  registry: ToolRegistry,
  calls: ToolCall[],
  input: { board: AgentBoard; models: DesignStore },
  opts: { isAr: boolean; idFactory?: () => string },
): BatchOutput {
  if (calls.length > TOOL_MAX_CALLS) {
    return { ok: false, results: [textResult(`too many calls, at most ${TOOL_MAX_CALLS}`, true)], board: input.board, applied: null };
  }
  const scratch: DesignStore = new Map([...input.models].map(([k, v]) => [k, structuredClone(v)]));
  const ctx: ToolCtx = { board: input.board, models: scratch, isAr: opts.isAr };
  const results: ToolResult[] = [];
  const staged: AgentAction[] = [];
  let failed = false;
  for (const call of calls) {
    if (call.legacy) {
      staged.push(call.legacy);
      results.push(textResult({ ok: true }));
      continue;
    }
    const r = registry.invoke(call.name, call.arguments, ctx);
    if (r.ok === false) {
      failed = true;
      results.push(textResult(r.error, true));
      continue;
    }
    results.push(textResult(r.ret.data ?? { ok: true }));
    if (r.ret.stage?.length) staged.push(...r.ret.stage);
  }
  if (failed) return { ok: false, results, board: input.board, applied: null };
  // Commit: the model store takes the copy, and the board gets one executor pass.
  input.models.clear();
  for (const [k, v] of scratch) input.models.set(k, v);
  if (staged.length === 0) return { ok: true, results, board: input.board, applied: null };
  const applied = applyAgentActions(input.board, staged, { isAr: opts.isAr, idFactory: opts.idFactory });
  return { ok: true, results, board: applied.board as AgentBoard, applied };
}

/** Helper for handlers that only stage one action. The action is checked with the same schema the executor uses. */
export function stageAction(input: Record<string, unknown>): ToolReturn {
  const parsed = AgentAction.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`${String(issue?.path?.join('.') ?? 'action')} is not valid`);
  }
  return { stage: [parsed.data] };
}
