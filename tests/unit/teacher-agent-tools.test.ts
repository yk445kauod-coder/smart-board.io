import { describe, expect, it } from 'vitest';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import type { AgentBoard } from '../../services/ai/teacherAgent/executor';
import { createDesign, DESIGN_MAX_PARTS, validateDesign, type DesignStore } from '../../services/ai/teacherAgent/model3d/design';
import { actionTools, agentRegistry, convertTool } from '../../services/ai/teacherAgent/tools';
import { checkArgs, parseToolReply, runToolBatch, ToolRegistry, type ToolCall } from '../../services/ai/teacherAgent/tools/registry';
import { EXAMPLE_DESIGNS } from '../../services/ai/teacherAgent/tools/examples';

const board = (): AgentBoard => ({
  active: 0,
  pages: [{ id: 'p1', name: 'Page 1', nodes: [{ id: 'n1', type: 'note', position: { x: 10, y: 10 }, data: { content: 'Plants', type: 'note' } }], edges: [] }],
});
const models = (): DesignStore => new Map();
const run = (calls: ToolCall[], b = board(), m = models()) => runToolBatch(agentRegistry(), calls, { board: b, models: m }, { isAr: false });
const nodeCount = (b: AgentBoard) => b.pages[0].nodes.length;

describe('tool registry (MCP shape)', () => {
  it('lists unique tools with object JSON schemas', () => {
    const list = agentRegistry().list();
    const names = list.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of list) {
      expect(t.inputSchema.type).toBe('object');
      expect(t.description.length).toBeGreaterThan(0);
    }
  });

  it('exposes every existing action type as a tool', () => {
    const types = AgentAction.options.map((o) => {
      const lit = o.shape.type as unknown as { value?: unknown; values?: Set<unknown> };
      return String(lit.value ?? [...(lit.values ?? [])][0]);
    });
    const names = new Set(agentRegistry().list().map((t) => t.name));
    for (const type of types) expect(names.has(type.includes('.') ? type : `board.${type}`)).toBe(true);
    expect(actionTools().length).toBe(types.length);
  });

  it('exposes the read and model tools by name', () => {
    const names = new Set(agentRegistry().list().map((t) => t.name));
    for (const n of ['board.get_world', 'board.find_free_space', 'assets.search_icons', 'assets.search_scenes', 'models.list']) expect(names.has(n)).toBe(true);
    for (const n of ['model.create', 'model.add_part', 'model.set_material', 'model.group', 'model.mirror', 'model.array', 'model.animate', 'model.label_part', 'model.preview', 'model.place_on_board', 'board.convert_to_3d']) expect(names.has(n)).toBe(true);
  });

  it('tools/call returns content and isError, and an unknown tool is an error', () => {
    const reg = agentRegistry();
    const ok = reg.call('board.get_world', {}, { board: board(), models: models(), isAr: false });
    expect(ok.isError).toBeUndefined();
    expect(ok.content[0].type).toBe('text');
    const bad = reg.call('no.such.tool', {}, { board: board(), models: models(), isAr: false });
    expect(bad.isError).toBe(true);
  });

  it('refuses a duplicate tool name', () => {
    expect(() => new ToolRegistry([convertTool, convertTool])).toThrow(/duplicate/);
  });

  it('resolves a near-miss name', () => {
    expect(agentRegistry().resolve('Board-Get World')?.name).toBe('board.get_world');
  });

  it('convert_to_3d is honestly unavailable', () => {
    const r = agentRegistry().call('board.convert_to_3d', { id: 'n1' }, { board: board(), models: models(), isAr: false });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toMatch(/not available/);
  });
});

describe('schema checks', () => {
  const schema = { type: 'object' as const, properties: { n: { type: 'number', minimum: 1, maximum: 5 }, kind: { type: 'string', enum: ['a', 'b'] } }, required: ['n'] };
  it('reports missing, wrong type, enum and range problems', () => {
    expect(checkArgs(schema, {})).toMatch(/missing n/);
    expect(checkArgs(schema, { n: 'x' })).toMatch(/must be a number/);
    expect(checkArgs(schema, { n: 9 })).toMatch(/above/);
    expect(checkArgs(schema, { n: 2, kind: 'z' })).toMatch(/one of/);
    expect(checkArgs(schema, { n: 2, kind: 'a' })).toBeNull();
  });
});

describe('batches are all or nothing', () => {
  it('applies a valid batch once and changes the board', () => {
    const b = board();
    const out = run(
      [
        { name: 'board.text', arguments: { text: 'Parts of a plant', x: 200, y: 120 } },
        { name: 'board.shape', arguments: { shape: 'ellipse', x: 200, y: 300, w: 200, h: 120, label: 'Leaf' } },
      ],
      b,
    );
    expect(out.ok).toBe(true);
    expect(nodeCount(out.board as AgentBoard)).toBeGreaterThan(nodeCount(b));
    expect(out.results.every((r) => !r.isError)).toBe(true);
  });

  it('a single bad call refuses the whole batch and leaves the board unchanged', () => {
    const b = board();
    const before = JSON.stringify(b);
    const out = run(
      [
        { name: 'board.text', arguments: { text: 'Hello', x: 200, y: 120 } },
        { name: 'board.shape', arguments: { shape: 'ellipse' } },
      ],
      b,
    );
    expect(out.ok).toBe(false);
    expect(out.applied).toBeNull();
    expect(out.results[1].isError).toBe(true);
    expect(JSON.stringify(b)).toBe(before);
  });

  it('a failing model call leaves the model store unchanged', () => {
    const m = models();
    const out = run([{ name: 'model.create', arguments: { id: 'a', name: 'A' } }, { name: 'model.add_part', arguments: { design: 'missing', id: 'p', kind: 'box' } }], board(), m);
    expect(out.ok).toBe(false);
    expect(m.size).toBe(0);
  });

  it('refuses more calls than the cap', () => {
    const calls: ToolCall[] = Array.from({ length: 41 }, () => ({ name: 'board.text', arguments: { text: 'x', x: 1, y: 1 } }));
    expect(run(calls).ok).toBe(false);
  });
});

describe('legacy action JSON stays a working alias', () => {
  it('reads the old envelope as legacy calls and applies them', () => {
    const raw = JSON.stringify({ explanation: 'Added.', actions: [{ type: 'text', text: 'Hi', x: 200, y: 120 }, { type: 'bogus' }] });
    const parsed = parseToolReply(raw);
    expect(parsed.mode).toBe('legacy');
    expect(parsed.dropped).toBe(1);
    const out = run(parsed.calls);
    expect(out.ok).toBe(true);
    expect(nodeCount(out.board as AgentBoard)).toBeGreaterThan(1);
  });

  it('reads tool_calls as the new format', () => {
    const raw = JSON.stringify({ explanation: 'Ok', tool_calls: [{ name: 'board.text', arguments: { text: 'Hi', x: 1, y: 2 } }] });
    const parsed = parseToolReply(raw);
    expect(parsed.mode).toBe('tools');
    expect(parsed.calls[0].name).toBe('board.text');
  });
});

describe('model design tools', () => {
  it('create, add, material, group, mirror, array, animate, label, preview and place', () => {
    for (const [name, calls] of Object.entries(EXAMPLE_DESIGNS)) {
      const out = run(calls);
      expect(out.results.filter((r) => r.isError).map((r) => r.content[0].text).join(' | '), name).toBe('');
      expect(out.ok, name).toBe(true);
      expect(out.applied, name).not.toBeNull();
      const placed = out.applied!.board as AgentBoard;
      expect(nodeCount(placed), name).toBeGreaterThan(1);
    }
  });

  it('place_on_board stages a model3d action with the design attached', () => {
    const m = models();
    const b = board();
    const out = run(EXAMPLE_DESIGNS.water, b, m);
    expect(out.ok).toBe(true);
    const node = (out.applied!.board as AgentBoard).pages[0].nodes.find((n) => n.type === 'model3d');
    expect(node).toBeDefined();
  });

  it('refuses more than the part cap', () => {
    const d = createDesign(new Map(), 'big', 'Big');
    expect(d.ok).toBe(true);
    const m: DesignStore = new Map();
    createDesign(m, 'big', 'Big');
    const calls: ToolCall[] = [{ name: 'model.create', arguments: { id: 'big', name: 'Big' } }];
    for (let i = 0; i <= DESIGN_MAX_PARTS; i++) calls.push({ name: 'model.add_part', arguments: { design: 'big', id: `p${i}`, kind: 'box', position: [0, 0, 0], scale: [1, 1, 1] } });
    const out = runToolBatch(agentRegistry(), calls, { board: board(), models: new Map() }, { isAr: false });
    expect(out.ok).toBe(false);
  });

  it('validateDesign rejects a design over the part cap', () => {
    const parts = Array.from({ length: DESIGN_MAX_PARTS + 1 }, (_, i) => ({ id: `p${i}`, kind: 'box', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }));
    expect(validateDesign({ id: 'x', name: 'x', parts, groups: [], animations: [] }).ok).toBe(false);
  });

  it('example designs are the four hand-written models', () => {
    expect(Object.keys(EXAMPLE_DESIGNS).sort()).toEqual(['gear', 'house', 'pendulum', 'water']);
  });
});
