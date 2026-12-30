import { describe, expect, it } from 'vitest';
import { AgentAction, extractJsonObject, parseAgentReply, AGENT_MAX_ACTIONS } from '../../services/ai/teacherAgent/schema';

describe('AgentAction schema', () => {
  it('accepts each supported action type', () => {
    const valid = [
      { type: 'text', text: 'مرحبا', x: 100, y: 120 },
      { type: 'note', text: 'Remember this', x: 10, y: 20, color: '#fef08a' },
      { type: 'shape', shape: 'rect', x: 0, y: 0, w: 200, h: 120, label: 'Plant' },
      { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 0 },
      { type: 'flow', nodes: [{ id: 'a', label: 'Seed' }, { id: 'b', label: 'Plant' }], edges: [{ from: 'a', to: 'b' }] },
      { type: 'update', id: 'el-1', text: 'new' },
      { type: 'move', id: 'el-1', dx: 20, dy: -10 },
      { type: 'delete', id: 'el-1' },
      { type: 'arrange', ids: ['a', 'b'], direction: 'column', gap: 30 },
      { type: 'addPage', title: 'Step 2' },
    ];
    for (const item of valid) {
      expect(AgentAction.safeParse(item).success, JSON.stringify(item)).toBe(true);
    }
  });

  it('rejects unknown types, bad colours, out-of-range coordinates and empty text', () => {
    const invalid = [
      { type: 'eval', code: 'alert(1)' },
      { type: 'text', text: 'x', x: 10, y: 10, color: 'red' },
      { type: 'text', text: '   ', x: 10, y: 10 },
      { type: 'shape', shape: 'hexagon', x: 0, y: 0, w: 100, h: 100 },
      { type: 'flow', nodes: [{ id: 'a', label: 'only one' }] },
      { type: 'move', id: 'el-1', dx: 'far', dy: 0 },
    ];
    for (const item of invalid) {
      expect(AgentAction.safeParse(item).success, JSON.stringify(item)).toBe(false);
    }
  });
});

describe('extractJsonObject', () => {
  it('reads an object wrapped in code fences and prose', () => {
    const raw = 'Here you go:\n```json\n{"explanation":"ok","actions":[]}\n```\nDone.';
    expect(extractJsonObject(raw)).toEqual({ explanation: 'ok', actions: [] });
  });

  it('returns null when there is no readable object', () => {
    expect(extractJsonObject('no braces here')).toBeNull();
    expect(extractJsonObject('{not json}')).toBeNull();
  });
});

describe('parseAgentReply', () => {
  it('keeps valid actions and drops only the malformed ones', () => {
    const raw = JSON.stringify({
      explanation: 'Added a title.',
      actions: [
        { type: 'text', text: 'Photosynthesis', x: 200, y: 120, fontSize: 40 },
        { type: 'shape', shape: 'star', x: 0, y: 0, w: 10, h: 10 },
        { type: 'note', text: 'Plants need light', x: 200, y: 300 },
      ],
    });
    const parsed = parseAgentReply(raw);
    expect(parsed.malformed).toBe(false);
    expect(parsed.explanation).toBe('Added a title.');
    expect(parsed.actions.map((a) => a.type)).toEqual(['text', 'note']);
    expect(parsed.dropped).toBe(1);
  });

  it('caps the number of actions', () => {
    const many = Array.from({ length: AGENT_MAX_ACTIONS + 5 }, (_, i) => ({ type: 'text', text: `t${i}`, x: 100, y: 100 }));
    const parsed = parseAgentReply(JSON.stringify({ explanation: '', actions: many }));
    expect(parsed.actions).toHaveLength(AGENT_MAX_ACTIONS);
    expect(parsed.dropped).toBe(5);
  });

  it('treats plain text as an explanation with no board changes', () => {
    const parsed = parseAgentReply('Photosynthesis turns light into sugar.');
    expect(parsed.actions).toEqual([]);
    expect(parsed.malformed).toBe(false);
    expect(parsed.explanation).toBe('Photosynthesis turns light into sugar.');
  });

  it('marks a broken envelope as malformed', () => {
    const parsed = parseAgentReply('{"explanation": "x", "actions": [');
    expect(parsed.malformed).toBe(true);
    expect(parsed.actions).toEqual([]);
  });
});

describe('AgentAction loose coordinates', () => {
  it('clamps out-of-range and drops non-numeric coordinates instead of rejecting the action', () => {
    const far = AgentAction.parse({ type: 'text', text: 'x', x: 99999, y: 10 });
    expect(far).toMatchObject({ x: 4000, y: 10 });
    const junk = AgentAction.parse({ type: 'text', text: 'x', x: 'abc', y: Number.NaN });
    expect(junk.x).toBeUndefined();
    expect(junk.y).toBeUndefined();
  });
});
