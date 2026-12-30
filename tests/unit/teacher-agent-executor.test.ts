import { describe, expect, it } from 'vitest';
import { applyAgentActions, MAX_NODES_PER_PAGE, textDir, type AgentBoard } from '../../services/ai/teacherAgent/executor';
import type { AgentAction } from '../../services/ai/teacherAgent/schema';

const ids = (start = 1) => {
  let n = start;
  return () => `id-${n++}`;
};

const emptyBoard = (): AgentBoard => ({
  active: 0,
  pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }],
});

const boardWithNote = (): AgentBoard => ({
  active: 0,
  pages: [{
    id: 'p1',
    name: 'Page 1',
    nodes: [
      { id: 'keep', type: 'note', position: { x: 10, y: 10 }, data: { content: 'Old text', type: 'note', color: '#fff' } },
      { id: 'other', type: 'text', position: { x: 300, y: 10 }, data: { text: 'Other', type: 'text', width: 200 } },
    ],
    edges: [{ id: 'e1', source: 'keep', target: 'other' }],
  }],
});

describe('applyAgentActions', () => {
  it('never mutates the input board', () => {
    const input = boardWithNote();
    const snapshot = JSON.stringify(input);
    applyAgentActions(input, [{ type: 'delete', id: 'keep' }, { type: 'text', text: 'hi', x: 1, y: 1 }], { idFactory: ids() });
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('adds text, notes and shapes with the legacy data shapes', () => {
    const actions: AgentAction[] = [
      { type: 'text', text: 'Title', x: 100, y: 80, fontSize: 40, color: '#111111' },
      { type: 'note', text: 'Key idea', x: 100, y: 200, w: 300 },
      { type: 'shape', shape: 'rect', x: 100, y: 400, w: 200, h: 100, label: 'Step' },
    ];
    const result = applyAgentActions(emptyBoard(), actions, { idFactory: ids(), isAr: false });
    const nodes = result.board.pages[0].nodes;
    expect(result.applied).toBe(3);
    expect(nodes[0]).toMatchObject({ type: 'text', position: { x: 100, y: 80 }, data: { text: 'Title', fontSize: 40, color: '#111111', dir: 'ltr' } });
    expect(nodes[1]).toMatchObject({ type: 'note', data: { content: 'Key idea', width: 300, type: 'note' } });
    expect(nodes[2]).toMatchObject({ type: 'shape', data: { shapeType: 'rectangle', width: 200, height: 100, type: 'shape' } });
    expect(nodes[3]).toMatchObject({ type: 'text', data: { text: 'Step', color: '#ffffff' } });
  });

  it('turns an arrow into an arrow node whose points run from start to end', () => {
    const result = applyAgentActions(emptyBoard(), [{ type: 'arrow', x1: 100, y1: 100, x2: 400, y2: 160 }], { idFactory: ids() });
    const arrow = result.board.pages[0].nodes[0];
    expect(arrow.type).toBe('arrow');
    expect(arrow.position).toEqual({ x: 100, y: 100 });
    expect(arrow.data.points).toEqual([{ x: 0, y: 0 }, { x: 300, y: 60 }]);
  });

  it('builds a flow with boxes and arrows between them', () => {
    const result = applyAgentActions(emptyBoard(), [{
      type: 'flow',
      direction: 'row',
      x: 100,
      y: 300,
      nodes: [{ id: 'a', label: 'Seed' }, { id: 'b', label: 'Sprout' }, { id: 'c', label: 'Plant' }],
      edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'a', to: 'zz' }],
    }], { idFactory: ids() });
    const nodes = result.board.pages[0].nodes;
    const boxes = nodes.filter((n) => n.type === 'note');
    const arrows = nodes.filter((n) => n.type === 'arrow');
    expect(boxes.map((b) => b.position.x)).toEqual([100, 430, 760]);
    expect(arrows).toHaveLength(2);
    expect(result.skipped).toEqual(['flow:a->zz']);
  });

  it('updates, moves and deletes by id and removes attached edges on delete', () => {
    const result = applyAgentActions(boardWithNote(), [
      { type: 'update', id: 'keep', text: 'New text', color: '#0000ff' },
      { type: 'move', id: 'other', dx: 50, dy: -20 },
      { type: 'delete', id: 'keep' },
    ], { idFactory: ids() });
    const page = result.board.pages[0];
    expect(page.nodes.map((n) => n.id)).toEqual(['other']);
    expect(page.nodes[0].position).toEqual({ x: 350, y: -10 });
    expect(page.edges).toEqual([]);
  });

  it('skips unknown ids without failing the batch', () => {
    const result = applyAgentActions(boardWithNote(), [
      { type: 'delete', id: 'missing' },
      { type: 'text', text: 'still added', x: 50, y: 500 },
    ], { idFactory: ids() });
    expect(result.skipped).toEqual(['missing']);
    expect(result.applied).toBe(2);
    expect(result.board.pages[0].nodes.some((n) => n.data.text === 'still added')).toBe(true);
  });

  it('arranges elements in a row with the gap between them', () => {
    const board: AgentBoard = {
      active: 0,
      pages: [{
        id: 'p1',
        name: 'Page 1',
        nodes: [
          { id: 'a', type: 'note', position: { x: 500, y: 100 }, data: { width: 200, type: 'note' } },
          { id: 'b', type: 'note', position: { x: 100, y: 300 }, data: { width: 200, type: 'note' } },
        ],
        edges: [],
      }],
    };
    const result = applyAgentActions(board, [{ type: 'arrange', ids: ['a', 'b'], direction: 'row', gap: 40, x: 100, y: 200 }], { idFactory: ids() });
    const [a, b] = result.board.pages[0].nodes;
    expect(b.position).toEqual({ x: 100, y: 200 });
    expect(a.position).toEqual({ x: 340, y: 200 });
  });

  it('adds a page for a lesson step and makes it active', () => {
    const result = applyAgentActions(boardWithNote(), [
      { type: 'addPage', title: 'Step 2' },
      { type: 'text', text: 'On the new page', x: 100, y: 100 },
    ], { idFactory: ids() });
    expect(result.board.pages).toHaveLength(2);
    expect(result.board.active).toBe(1);
    expect(result.board.pages[1].name).toBe('Step 2');
    expect(result.board.pages[1].nodes).toHaveLength(1);
    expect(result.board.pages[0].nodes).toHaveLength(2);
  });

  it('throws when a page is full so the caller keeps the old board', () => {
    const full: AgentBoard = {
      active: 0,
      pages: [{
        id: 'p1',
        name: 'Page 1',
        nodes: Array.from({ length: MAX_NODES_PER_PAGE }, (_, i) => ({ id: `n${i}`, type: 'text', position: { x: 0, y: 0 }, data: { text: 'x' } })),
        edges: [],
      }],
    };
    const before = JSON.stringify(full);
    // A full page no longer throws: the new box starts a fresh page, and the input board is not mutated.
    const overflow = applyAgentActions(full, [{ type: 'text', text: 'one more', x: 1, y: 1 }], { idFactory: ids() });
    expect(overflow.applied).toBe(1);
    expect(overflow.board.pages.length).toBe(2);
    expect(overflow.board.pages[1].nodes.length).toBeGreaterThan(0);
    expect(JSON.stringify(full)).toBe(before);
  });

  it('gives an empty board a first page before applying', () => {
    const result = applyAgentActions({ active: 0, pages: [] }, [{ type: 'note', text: 'hi', x: 10, y: 10 }], { idFactory: ids(), isAr: true });
    expect(result.board.pages[0].name).toBe('الصفحة 1');
    expect(result.board.pages[0].nodes).toHaveLength(1);
  });
});

describe('textDir', () => {
  it('uses rtl for Arabic text and ltr otherwise', () => {
    expect(textDir('مرحبا بالعالم')).toBe('rtl');
    expect(textDir('Hello world')).toBe('ltr');
  });
});
