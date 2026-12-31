import { describe, expect, it } from 'vitest';
import { applyAgentActions, type AgentBoard, type AgentNode } from '../../services/ai/teacherAgent/executor';
import type { AgentAction } from '../../services/ai/teacherAgent/schema';

let seq = 0;
const newId = () => `t${++seq}`;
const blank = (): AgentBoard => ({ pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }], active: 0 });
const run = (board: AgentBoard, actions: unknown[]) =>
  applyAgentActions(board, actions as AgentAction[], { idFactory: newId, isAr: true });

const absRect = (n: AgentNode) => ({
  x: n.position.x, y: n.position.y, w: Number(n.data.width), h: Number(n.data.height),
});
const overlaps = (a: ReturnType<typeof absRect>, b: ReturnType<typeof absRect>) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const mindmap = {
  type: 'canvas',
  layout: 'mind map',
  title: 'البناء الضوئي',
  items: [
    { text: 'المدخلات', points: ['ماء', 'ثاني أكسيد الكربون'], source: { doc: 'علوم.pdf', page: 4 } },
    { text: 'المخرجات', points: ['جلوكوز', 'أكسجين'] },
    { text: 'الكلوروفيل', points: ['صبغة خضراء'] },
  ],
};

describe('canvas actions on the board', () => {
  it('a mind map adds canvas nodes and connectors, with the root first', () => {
    const r = run(blank(), [mindmap]);
    expect(r.applied).toBe(1);
    const nodes = r.board.pages[0].nodes;
    expect(nodes.length).toBe(1 + 3 + 5);
    expect(nodes[0].type).toBe('canvasPill');
    expect(nodes[0].data.text).toBe('البناء الضوئي');
    expect(r.board.pages[0].edges.length).toBe(3 + 5);
    for (const e of r.board.pages[0].edges) {
      expect(String(e.sourceHandle)).toMatch(/^out-(top|right|bottom|left)$/);
      expect(String(e.targetHandle)).toMatch(/^in-(top|right|bottom|left)$/);
      expect(nodes.some((n) => n.id === e.source)).toBe(true);
      expect(nodes.some((n) => n.id === e.target)).toBe(true);
    }
  });

  it('keeps the source badge data on the note', () => {
    const r = run(blank(), [mindmap]);
    const withSource = r.board.pages[0].nodes.find((n) => n.data.source);
    expect(withSource?.data.source).toEqual({ doc: 'علوم.pdf', page: 4 });
  });

  it('a second canvas never overlaps the first (top-level objects)', () => {
    const first = run(blank(), [mindmap]);
    const second = run(first.board, [{ type: 'canvas', layout: 'stickies', items: ['a', 'b', 'c', 'd', 'e', 'f'] }]);
    const top = second.board.pages[second.board.active].nodes.filter((n) => !n.parentNode);
    const rects = top.map(absRect);
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        expect(overlaps(rects[i], rects[j])).toBe(false);
      }
    }
  });

  it('frames hold their notes through parentNode, with children after their frame', () => {
    const r = run(blank(), [{ type: 'canvas', layout: 'kanban', items: [
      { text: 'قبل', children: ['درس 1', 'درس 2'] },
      { text: 'أثناء', children: ['درس 3'] },
    ] }]);
    const nodes = r.board.pages[0].nodes;
    const frames = nodes.filter((n) => n.type === 'canvasFrame');
    expect(frames.length).toBe(2);
    const children = nodes.filter((n) => n.parentNode);
    expect(children.length).toBe(3);
    for (const c of children) {
      const frameIndex = nodes.findIndex((n) => n.id === c.parentNode);
      expect(frameIndex).toBeGreaterThanOrEqual(0);
      expect(frameIndex).toBeLessThan(nodes.indexOf(c));
      const frame = nodes[frameIndex];
      expect(c.position.x).toBeGreaterThanOrEqual(0);
      expect(c.position.x + Number(c.data.width)).toBeLessThanOrEqual(Number(frame.data.width) + 0.5);
    }
  });

  it('returns build steps in order: frames and notes first, connectors last', () => {
    const r = applyAgentActions(blank(), [mindmap] as unknown as AgentAction[], { idFactory: newId, isAr: false });
    const build = r.build;
    expect(build.length).toBe(r.board.pages[0].nodes.length + r.board.pages[0].edges.length);
    const orders = build.map((b) => b.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
    expect(new Set(orders).size).toBe(orders.length);
    expect(build[build.length - 1].kind).toBe('connector');
    expect(build.every((b) => b.rect.w > 0 && b.rect.h > 0)).toBe(true);
  });

  it('a canvas with nothing usable is skipped, not fatal', () => {
    const r = run(blank(), [{ type: 'canvas', layout: 'mindmap', items: [] }]);
    expect(r.applied).toBe(0);
    expect(r.board.pages[0].nodes.length).toBe(0);
    expect(r.build).toEqual([]);
  });
});
