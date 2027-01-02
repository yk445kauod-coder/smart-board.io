/**
 * The agent's tool list. Built once: read tools, model design tools, one tool per
 * existing board action (generated from the same zod schema the executor uses), and
 * board.convert_to_3d, which is honestly unavailable on this branch.
 */
import { z } from 'zod';
import { AgentAction } from '../schema';
import { ToolRegistry, stageAction, type JsonSchema, type McpTool } from './registry';
import { readTools } from './readTools';
import { modelTools } from './modelTools';
import { libraryTools } from './libraryTools';

export const convertTool: McpTool = {
  name: 'board.convert_to_3d',
  kind: 'action',
  description: 'Turn a board item into a 3D model. Not available on this board yet.',
  inputSchema: { type: 'object', properties: { id: { type: 'string', maxLength: 60 } }, required: ['id'] },
  handler: () => {
    throw new Error('3D conversion is not available on this board yet');
  },
};

/** One tool per existing action type. The type field is not an argument: the tool name carries it. */
export function actionTools(): McpTool[] {
  const out: McpTool[] = [];
  for (const option of AgentAction.options) {
    const lit = option.shape.type as unknown as { value?: unknown; values?: Set<unknown> };
    const type = String(lit.value ?? [...(lit.values ?? [])][0]);
    let raw: Record<string, unknown> = {};
    try {
      raw = z.toJSONSchema(option, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
    } catch {
      raw = {};
    }
    const properties = { ...((raw.properties as Record<string, Record<string, unknown>>) ?? {}) };
    delete properties.type;
    const required = ((raw.required as string[]) ?? []).filter((k) => k !== 'type');
    const inputSchema: JsonSchema = { type: 'object', properties, required };
    out.push({
      name: type.includes('.') ? type : `board.${type}`,
      kind: 'action',
      description: `Board action "${type}". Arguments are the action's fields.`,
      inputSchema,
      handler: (args) => stageAction({ ...args, type }),
    });
  }
  return out;
}

let cached: ToolRegistry | null = null;

/** The one registry the agent uses. */
export function agentRegistry(): ToolRegistry {
  if (!cached) cached = new ToolRegistry([...readTools, ...modelTools, ...libraryTools, convertTool, ...actionTools()]);
  return cached;
}
