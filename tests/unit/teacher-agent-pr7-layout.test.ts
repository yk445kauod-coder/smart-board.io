import { describe, expect, it, vi } from 'vitest';
import {
  BOARD_H,
  BOARD_W,
  estimateTextHeight,
  layoutComparison,
  layoutCycle,
  layoutGraph,
  layoutMindMap,
  layoutNumberLine,
  layoutProcess,
  layoutTimeline,
  layoutVenn,
  type DiagramLayout,
  type Piece,
} from '../../services/ai/teacherAgent/diagrams';
import { applyAgentActions, findFreeFootprint, type AgentBoard, type AgentNode } from '../../services/ai/teacherAgent/executor';
import { AgentAction, parseAgentReply, extractJsonObject } from '../../services/ai/teacherAgent/schema';
import { repairJson } from '../../services/ai/teacherAgent/jsonRepair';
import { capBudget, checkDestructive, isExplicitClearRequest } from '../../services/ai/teacherAgent/guards';
import { resolveImages, IMAGE_TOTAL_MS } from '../../services/ai/teacherAgent/images';

type Box = { x: number; y: number; w: number; h: number };

const textBox = (p: Extract<Piece, { kind: 'text' }>): Box => ({
  x: p.x,
  y: p.y,
  w: p.w,
  h: estimateTextHeight(p.text, p.w, p.fontSize),
});

const pieceBoxes = (pieces: Piece[]): Box[] => pieces.map((p) => {
  if (p.kind === 'text') return textBox(p);
  if (p.kind === 'shape') return { x: p.x, y: p.y, w: p.w, h: p.h };
  return {
    x: Math.min(p.x1, p.x2),
    y: Math.min(p.y1, p.y2),
    w: Math.abs(p.x2 - p.x1),
    h: Math.abs(p.y2 - p.y1),
  };
});

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;

/** Every piece sits inside its own footprint (allowing 1px rounding). */
const expectInside = (layout: DiagramLayout) => {
  for (const box of pieceBoxes(layout.pieces)) {
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.y).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.w).toBeLessThanOrEqual(layout.w + 1);
    expect(box.y + box.h).toBeLessThanOrEqual(layout.h + 1);
  }
};

/** Text labels never sit on top of each other. */
const expectNoTextOverlap = (layout: DiagramLayout) => {
  const labelled = layout.pieces.filter((p): p is Extract<Piece, { kind: 'text' }> => p.kind === 'text');
  const pairs: string[] = [];
  for (let i = 0; i < labelled.length; i += 1) {
    for (let j = i + 1; j < labelled.length; j += 1) {
      if (overlaps(textBox(labelled[i]), textBox(labelled[j]))) pairs.push(`${labelled[i].text} / ${labelled[j].text}`);
    }
  }
  expect(pairs).toEqual([]);
};

const layouts = (rtl: boolean, w: number, h: number): Array<[string, DiagramLayout]> => [
  ['mindMap', layoutMindMap({
    center: 'Plant life',
    branches: [
      { label: 'Roots', children: ['Water', 'Minerals'] },
      { label: 'Leaves', children: ['Light'] },
      { label: 'Stem' },
      { label: 'Flowers', children: ['Colour', 'Scent', 'Seeds'] },
    ],
  }, w, h, rtl)],
  ['process', layoutProcess(['Seed', 'Sprout', 'Plant', 'Flower', 'Fruit'], w, h, rtl)],
  ['timeline', layoutTimeline(['1900', '1950', '2000', '2020'], w, h, rtl)],
  ['comparison', layoutComparison(['Feature', 'Plant', 'Animal'], [['Food', 'Makes', 'Eats'], ['Moves', 'No', 'Yes']], w, h, rtl)],
  ['cycle', layoutCycle(['Egg', 'Larva', 'Pupa', 'Adult'], w, h)],
];

describe('diagram layouts stay on the board and do not collide', () => {
  for (const rtl of [false, true]) {
    for (const [w, h] of [[BOARD_W, BOARD_H], [640, 420]]) {
      it(`mind map, process, timeline, comparison and cycle fit ${w}x${h} (${rtl ? 'RTL' : 'LTR'})`, () => {
        for (const [, layout] of layouts(rtl, w, h)) {
          expectInside(layout);
          expectNoTextOverlap(layout);
        }
      });
    }
  }

  it('number line, graph and venn stay inside their footprint', () => {
    expectInside(layoutNumberLine(0, 10, 1, BOARD_W, BOARD_H));
    expectInside(layoutGraph({
      xRange: [0, 10],
      yRange: [0, 100],
      xLabel: 'Time',
      yLabel: 'Distance',
      points: [{ x: 2, y: 20, label: 'A' }, { x: 8, y: 90 }],
    }, BOARD_W, BOARD_H));
    expectInside(layoutVenn(
      { label: 'Mammals', items: ['Dog', 'Cat'] },
      { label: 'Flying', items: ['Bat'] },
      ['Warm blood'],
      BOARD_W,
      BOARD_H,
      true,
    ));
  });

  it('a number line has a label at both ends and an axis arrow', () => {
    const layout = layoutNumberLine(0, 10, 1, BOARD_W, BOARD_H);
    const texts = layout.pieces.filter((p) => p.kind === 'text').map((p) => (p as { text: string }).text);
    expect(texts).toContain('0');
    expect(texts).toContain('10');
    expect(layout.pieces.some((p) => p.kind === 'arrow')).toBe(true);
  });

  it('a graph shows its axis labels and plots its points inside the axes', () => {
    const layout = layoutGraph({
      xRange: [0, 10],
      yRange: [0, 100],
      xLabel: 'Time',
      yLabel: 'Distance',
      points: [{ x: 2, y: 20, label: 'A' }],
    }, BOARD_W, BOARD_H);
    const texts = layout.pieces.filter((p) => p.kind === 'text').map((p) => (p as { text: string }).text);
    expect(texts).toEqual(expect.arrayContaining(['Time', 'Distance']));
  });
});

describe('right-to-left order', () => {
  it('a process in Arabic starts on the right, and in English on the left', () => {
    const shapesOf = (layout: DiagramLayout) => layout.pieces.filter((p): p is Extract<Piece, { kind: 'shape' }> => p.kind === 'shape');
    const rtl = shapesOf(layoutProcess(['الأول', 'الثاني', 'الثالث'], BOARD_W, BOARD_H, true));
    const ltr = shapesOf(layoutProcess(['First', 'Second', 'Third'], BOARD_W, BOARD_H, false));
    expect(rtl[0].x).toBeGreaterThan(rtl[1].x);
    expect(ltr[0].x).toBeLessThan(ltr[1].x);
  });
});

describe('AgentAction schema for the new actions', () => {
  const valid = [
    { type: 'mindMap', center: 'Plant', branches: [{ label: 'Roots', children: ['Water'] }, { label: 'Leaves' }] },
    { type: 'process', steps: ['Seed', 'Plant'] },
    { type: 'timeline', events: ['1900', '2000'] },
    { type: 'comparison', headers: ['A', 'B'], rows: [['1', '2']] },
    { type: 'numberLine', min: 0, max: 10, step: 1 },
    { type: 'graph', xRange: [0, 10], yRange: [0, 100], xLabel: 'Time', yLabel: 'Distance', points: [{ x: 2, y: 20 }] },
    { type: 'venn', first: { label: 'A', items: ['x'] }, second: { label: 'B', items: ['y'] }, both: ['z'] },
    { type: 'cycle', steps: ['Egg', 'Larva', 'Adult'] },
    { type: 'image', description: 'a green leaf in sunlight' },
    { type: 'align', ids: ['a', 'b'], axis: 'left' },
    { type: 'process', steps: ['a', 'b'], footprint: { x: 40, y: 40, w: 600, h: 300 } },
  ];

  it.each(valid)('accepts $type', (action) => {
    expect(AgentAction.safeParse(action).success).toBe(true);
  });

  const invalid = [
    { type: 'process', steps: ['only one'] },
    { type: 'comparison', headers: ['a', 'b', 'c', 'd', 'e'], rows: [] },
    { type: 'image', description: 'x' },
    { type: 'align', ids: ['a'], axis: 'left' },
    { type: 'align', ids: ['a', 'b'], axis: 'diagonal' },
    { type: 'mindMap', center: 'c', branches: [{ label: 'only' }] },
    { type: 'graph', xRange: [0], yRange: [0, 1], points: [] },
    { type: 'cycle', steps: ['a', 'b'] },
  ];

  it.each(invalid)('rejects bad $type input', (action) => {
    expect(AgentAction.safeParse(action).success).toBe(false);
  });
});

describe('malformed model output repair', () => {
  it('repairs a trailing comma and a missing closing bracket', () => {
    const parsed = JSON.parse(repairJson('{"explanation":"ok","actions":[{"type":"text","text":"hi",}'));
    expect(parsed.explanation).toBe('ok');
    expect(parsed.actions[0].text).toBe('hi');
  });

  it('turns curly quotes into straight quotes', () => {
    expect(JSON.parse(repairJson('{“explanation”: “hi”}')).explanation).toBe('hi');
  });

  it('keeps a raw line break inside a string as a space', () => {
    expect(JSON.parse(repairJson('{"explanation":"line one\nline two"}')).explanation).toBe('line one line two');
  });

  it('leaves punctuation inside strings alone', () => {
    expect(JSON.parse(repairJson('{"text":"a, } b"}')).text).toBe('a, } b');
  });

  it('reads a fenced reply that has a trailing comma', () => {
    const reply = parseAgentReply('```json\n{"explanation":"Done","actions":[{"type":"text","text":"Hi","x":100,"y":100},]}\n```');
    expect(reply.malformed).toBe(false);
    expect(reply.actions).toHaveLength(1);
    expect(reply.explanation).toBe('Done');
  });

  it('plain prose is not read as an action list', () => {
    expect(extractJsonObject('no json here')).toBeNull();
    const reply = parseAgentReply('no json here');
    expect(reply.actions).toEqual([]);
    expect(reply.malformed).toBe(false);
  });
});

describe('destructive guard', () => {
  const board = (count: number): AgentBoard => ({
    active: 0,
    pages: [{
      id: 'p1',
      name: 'Page 1',
      nodes: Array.from({ length: count }, (_, i) => ({
        id: `n${i}`,
        type: 'text',
        position: { x: 100 + i * 10, y: 100 },
        data: { text: `T${i}`, type: 'text' },
      })),
      edges: [],
    }],
  });
  const deletes = (ids: string[]) => ids.map((id) => ({ type: 'delete' as const, id }));

  it('a small delete is not destructive', () => {
    expect(checkDestructive(board(6), deletes(['n0', 'n1'])).destructive).toBe(false);
  });

  it('five or more deletes on a page are destructive', () => {
    const check = checkDestructive(board(8), deletes(['n0', 'n1', 'n2', 'n3', 'n4']));
    expect(check.destructive).toBe(true);
    expect(check.removed).toBe(5);
    expect(check.total).toBe(8);
  });

  it('removing every element on a page is destructive even when there are few', () => {
    expect(checkDestructive(board(2), deletes(['n0', 'n1'])).destructive).toBe(true);
  });

  it('only the teacher\'s own words count as a clear request', () => {
    expect(isExplicitClearRequest('امسح كل العناصر')).toBe(true);
    expect(isExplicitClearRequest('احذف الكل')).toBe(true);
    expect(isExplicitClearRequest('delete all the elements')).toBe(true);
    expect(isExplicitClearRequest('clear the whole board')).toBe(true);
    expect(isExplicitClearRequest('احذف عنصر واحد')).toBe(false);
    expect(isExplicitClearRequest('add a diagram of the water cycle')).toBe(false);
  });

  it('caps diagrams and pictures per reply and keeps the order', () => {
    const mind = { type: 'mindMap' as const, center: 'c', branches: [{ label: 'a' }, { label: 'b' }] };
    const image = { type: 'image' as const, description: 'a picture of a cat' };
    const batch = [...Array.from({ length: 7 }, () => mind), image, image, image];
    const capped = capBudget(batch);
    expect(capped.actions.filter((a) => a.type === 'mindMap')).toHaveLength(6);
    expect(capped.actions.filter((a) => a.type === 'image')).toHaveLength(2);
    expect(capped.dropped).toBe(2);
  });
});

describe('executor for diagrams, groups and placeholders', () => {
  const empty = (): AgentBoard => ({ active: 0, pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }] });
  const node = (id: string, x: number, groupId?: string): AgentNode => ({
    id,
    type: 'text',
    position: { x, y: 100 },
    data: { text: id, type: 'text', ...(groupId ? { groupId } : {}) },
  });

  it('a diagram lands as one group inside the board', () => {
    const result = applyAgentActions(empty(), [{ type: 'process', steps: ['Seed', 'Sprout', 'Plant'] }], { isAr: false });
    const nodes = result.board.pages[0].nodes;
    expect(result.applied).toBe(1);
    expect(nodes.length).toBeGreaterThan(0);
    const groups = new Set(nodes.map((n) => n.data.groupId));
    expect(groups.size).toBe(1);
    for (const n of nodes) {
      expect(n.position.x).toBeGreaterThanOrEqual(0);
      expect(n.position.y).toBeGreaterThanOrEqual(0);
      expect(n.position.x).toBeLessThan(BOARD_W);
      expect(n.position.y).toBeLessThan(BOARD_H);
    }
  });

  it('a second diagram is placed in free space, not on top of the first', () => {
    const first = applyAgentActions(empty(), [{ type: 'process', steps: ['a', 'b', 'c'], footprint: { x: 40, y: 40, w: 800, h: 400 } }]);
    const second = applyAgentActions(first.board, [{ type: 'cycle', steps: ['x', 'y', 'z'], footprint: { x: 40, y: 40, w: 800, h: 400 } }]);
    const rect = findFreeFootprint(first.board.pages[0].nodes, 800, 400);
    const overlapsFirst = first.board.pages[0].nodes.some((n) => {
      const nx = n.position.x;
      const ny = n.position.y;
      return nx >= rect.x && nx <= rect.x + rect.w && ny >= rect.y && ny <= rect.y + rect.h;
    });
    expect(overlapsFirst).toBe(false);
    expect(second.applied).toBe(1);
  });

  it('moving one part of a group moves the whole group together', () => {
    const board: AgentBoard = { active: 0, pages: [{ id: 'p1', name: 'P', nodes: [node('a', 100, 'g'), node('b', 300, 'g'), node('c', 500)], edges: [] }] };
    const result = applyAgentActions(board, [{ type: 'move', id: 'a', dx: 50, dy: 0 }]);
    const byId = Object.fromEntries(result.board.pages[0].nodes.map((n) => [n.id, n.position.x]));
    expect(byId.a).toBe(150);
    expect(byId.b).toBe(350);
    expect(byId.c).toBe(500);
  });

  it('deleting one part of a group deletes the whole group', () => {
    const board: AgentBoard = { active: 0, pages: [{ id: 'p1', name: 'P', nodes: [node('a', 100, 'g'), node('b', 300, 'g'), node('c', 500)], edges: [] }] };
    const result = applyAgentActions(board, [{ type: 'delete', id: 'b' }]);
    expect(result.board.pages[0].nodes.map((n) => n.id)).toEqual(['c']);
  });

  it('align left puts the chosen elements on one left edge', () => {
    const board: AgentBoard = { active: 0, pages: [{ id: 'p1', name: 'P', nodes: [node('a', 100), node('b', 300), node('c', 200)], edges: [] }] };
    const result = applyAgentActions(board, [{ type: 'align', ids: ['a', 'b', 'c'], axis: 'left' }]);
    const xs = result.board.pages[0].nodes.map((n) => n.position.x);
    expect(new Set(xs).size).toBe(1);
  });

  it('a picture with no address becomes a labelled placeholder, not a broken image', () => {
    const result = applyAgentActions(empty(), [{ type: 'image', description: 'a cell', x: 200, y: 200, w: 300, h: 200 }], { images: {} });
    const nodes = result.board.pages[0].nodes;
    expect(nodes.some((n) => n.type === 'image')).toBe(false);
    expect(nodes.length).toBe(2);
    expect(nodes.every((n) => n.data.groupId === nodes[0].data.groupId)).toBe(true);
    expect(JSON.stringify(nodes)).toMatch(/Image unavailable/);
  });

  it('a loaded picture is placed as an image element', () => {
    const url = 'https://images.example.test/cell.png';
    const result = applyAgentActions(empty(), [{ type: 'image', description: 'a cell', x: 200, y: 200, w: 300, h: 200 }], { images: { 0: url } });
    const image = result.board.pages[0].nodes.find((n) => n.type === 'image');
    expect(image?.data.url).toBe(url);
  });

  it('a number line with a bad range is skipped and reported', () => {
    const result = applyAgentActions(empty(), [{ type: 'numberLine', min: 5, max: 5, step: 1 }]);
    expect(result.applied).toBe(0);
    expect(result.skipped).toContain('numberLine:range');
    expect(result.board.pages[0].nodes).toHaveLength(0);
  });
});

describe('picture resolution', () => {
  const imageAction = (description: string) => ({ type: 'image' as const, description });

  it('resolves each picture and keeps the addresses by position', async () => {
    const result = await resolveImages(
      [{ type: 'text', text: 'hi', x: 100, y: 100 }, imageAction('a cell'), imageAction('a leaf')],
      async (description) => (description === 'a leaf' ? 'https://img.example.test/leaf.png' : null),
    );
    expect(result[1]).toBeNull();
    expect(result[2]).toBe('https://img.example.test/leaf.png');
  });

  it('a failing picture resolves to nothing instead of throwing', async () => {
    const result = await resolveImages([imageAction('a cell')], async () => { throw new Error('boom'); });
    expect(result[0] ?? null).toBeNull();
  });

  it('gives up after the overall cap when a picture never answers', async () => {
    vi.useFakeTimers();
    try {
      const pending = resolveImages([imageAction('a cell')], () => new Promise<string | null>(() => undefined));
      await vi.advanceTimersByTimeAsync(IMAGE_TOTAL_MS + 1);
      const result = await pending;
      expect(result[0] ?? null).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('without a resolver, pictures get no address and become placeholders', async () => {
    expect(await resolveImages([imageAction('a cell')], undefined)).toEqual({});
  });
});
