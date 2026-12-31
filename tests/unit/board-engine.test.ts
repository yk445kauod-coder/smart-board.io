import { describe, expect, it } from 'vitest';
import { BoardElement, BOARD_VERSION, SHAPE_IDS, emptyDoc, type BoardDoc } from '../../shared/board/model';
import { applyCommand, commit, createHistory, undo } from '../../shared/board/reducer';
import { SHAPE_LABELS, shapeOutline } from '../../shared/board/engine/shapes';
import { sketchOutline, seedFromId } from '../../shared/board/engine/sketch';
import { bestSides, rebindConnectors, resolveConnector, routeBetween } from '../../shared/board/engine/connectors';
import { snapBox, snapToGrid } from '../../shared/board/engine/snap';
import { alignDeltas, distributeDeltas } from '../../shared/board/engine/align';
import { recognizeStroke, simplifyPath } from '../../shared/board/engine/recognize';
import { splitStroke, strokeTouched } from '../../shared/board/engine/erase';
import { treeLayout } from '../../shared/board/engine/layout';
import { flowchartToElements, parseFlowchart } from '../../shared/board/engine/mermaid';
import { TEMPLATE_IDS, templateElements } from '../../shared/board/engine/templates';
import { migrateBoard } from '../../shared/board/engine/migrate';

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });

function circlePoints(cx: number, cy: number, r: number, n = 60) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

describe('shape library', () => {
  it('has 30 shapes, each with a label and an outline inside its box', () => {
    expect(SHAPE_IDS.length).toBe(30);
    for (const id of SHAPE_IDS) {
      expect(SHAPE_LABELS[id].length).toBeGreaterThan(0);
      const pts = shapeOutline(id, box(100, 200, 300, 150));
      expect(pts.length).toBeGreaterThanOrEqual(3);
      for (const p of pts) {
        expect(p.x).toBeGreaterThanOrEqual(100 - 1e-6);
        expect(p.x).toBeLessThanOrEqual(400 + 1e-6);
        expect(p.y).toBeGreaterThanOrEqual(200 - 1e-6);
        expect(p.y).toBeLessThanOrEqual(350 + 1e-6);
      }
    }
  });

  it('builds sketch outlines deterministically from the element id', () => {
    const pts = shapeOutline('hexagon', box(0, 0, 200, 200));
    const a = sketchOutline(pts, { color: '#000000', strokeWidth: 2, seed: seedFromId('el-1') });
    const b = sketchOutline(pts, { color: '#000000', strokeWidth: 2, seed: seedFromId('el-1') });
    expect(a.length).toBeGreaterThan(0);
    expect(a.map((p) => p.d)).toEqual(b.map((p) => p.d));
    expect(a[0]?.d.startsWith('M')).toBe(true);
  });
});

describe('connectors', () => {
  it('faces the sides that point at each other', () => {
    expect(bestSides(box(0, 0, 100, 100), box(300, 10, 100, 100))).toEqual(['right', 'left']);
    expect(bestSides(box(0, 0, 100, 100), box(0, 300, 100, 100))).toEqual(['bottom', 'top']);
  });

  it('routes orthogonal connectors with right angles and curved ones between the sides', () => {
    const a = box(0, 0, 100, 100);
    const b = box(300, 200, 100, 100);
    const ortho = routeBetween(a, b, 'orthogonal');
    expect(ortho).toHaveLength(4);
    for (let i = 1; i < ortho.length - 1; i += 1) {
      const p = ortho[i - 1];
      const q = ortho[i];
      expect(p && q && (p.x === q.x || p.y === q.y)).toBe(true);
    }
    const curved = routeBetween(a, b, 'curved');
    expect(curved[0]).toEqual({ x: 100, y: 50 });
    expect(curved[curved.length - 1]).toEqual({ x: 300, y: 250 });
  });

  it('keeps bound connectors attached when the element moves, and unbinds on delete', () => {
    const doc: BoardDoc = {
      ...emptyDoc('t'),
      elements: [
        { id: 'a', kind: 'shape', shape: 'rect', x: 0, y: 0, w: 100, h: 100, color: '#000000', fill: 'transparent', strokeWidth: 3 },
        { id: 'b', kind: 'shape', shape: 'rect', x: 300, y: 0, w: 100, h: 100, color: '#000000', fill: 'transparent', strokeWidth: 3 },
        { id: 'l', kind: 'line', x1: 100, y1: 50, x2: 300, y2: 50, color: '#000000', strokeWidth: 3, arrow: true, fromId: 'a', toId: 'b', route: 'straight' },
      ],
    };
    const moved = applyCommand(doc, { type: 'element.move', ids: ['b'], dx: 0, dy: 100 });
    const line = moved.elements.find((e) => e.id === 'l');
    expect(line?.kind === 'line' && line.y2).toBe(150);
    const deleted = applyCommand(moved, { type: 'element.delete', ids: ['b'] });
    const orphan = deleted.elements.find((e) => e.id === 'l');
    expect(orphan?.kind === 'line' && orphan.toId).toBeUndefined();
    expect(rebindConnectors(doc)).toBe(doc);
  });

  it('resolves unbound connectors to their own endpoints', () => {
    const doc = emptyDoc('t');
    const line = { id: 'x', kind: 'line' as const, x1: 0, y1: 0, x2: 50, y2: 0, color: '#000000', strokeWidth: 2, arrow: false };
    expect(resolveConnector(doc, line)).toEqual([{ x: 0, y: 0 }, { x: 50, y: 0 }]);
  });
});

describe('snapping and alignment', () => {
  it('snaps edges and centres within the threshold and reports guides', () => {
    const result = snapBox(box(103, 50, 100, 40), [box(100, 200, 100, 100)], 6);
    expect(result.dx).toBe(-3);
    expect(result.guides.some((g) => g.axis === 'x' && g.at === 100)).toBe(true);
    const far = snapBox(box(150, 50, 100, 40), [box(0, 200, 100, 100)], 6);
    expect(far.dx).toBe(0);
  });

  it('snaps to a grid', () => {
    expect(snapToGrid(37, 20)).toBe(40);
    expect(snapToGrid(37, 0)).toBe(37);
  });

  it('aligns to the outer left edge and distributes with equal gaps', () => {
    const items = [
      { id: 'a', box: box(10, 0, 50, 20) },
      { id: 'b', box: box(100, 0, 50, 20) },
      { id: 'c', box: box(300, 0, 50, 20) },
    ];
    const left = alignDeltas(items, 'left');
    expect(left.get('b')?.dx).toBe(-90);
    const dist = distributeDeltas(items, 'x');
    const bx = 100 + (dist.get('b')?.dx ?? 0);
    expect(bx).toBe(155);
  });
});

describe('shape recognition', () => {
  it('turns a straight hand stroke into a line', () => {
    const pts = Array.from({ length: 20 }, (_, i) => ({ x: i * 10, y: i * 2 }));
    expect(recognizeStroke(pts)?.kind).toBe('line');
  });

  it('recognises a drawn circle as an ellipse', () => {
    const result = recognizeStroke(circlePoints(200, 200, 90));
    expect(result?.kind).toBe('ellipse');
  });

  it('recognises a drawn rectangle as a rect', () => {
    const pts = [
      ...Array.from({ length: 10 }, (_, i) => ({ x: i * 20, y: 0 })),
      ...Array.from({ length: 10 }, (_, i) => ({ x: 200, y: i * 20 })),
      ...Array.from({ length: 10 }, (_, i) => ({ x: 200 - i * 20, y: 200 })),
      ...Array.from({ length: 10 }, (_, i) => ({ x: 0, y: 200 - i * 20 })),
      { x: 0, y: 0 },
    ];
    expect(recognizeStroke(pts)?.kind).toBe('rect');
  });

  it('recognises a drawn triangle', () => {
    const pts = [
      ...Array.from({ length: 10 }, (_, i) => ({ x: 100 + i * 10, y: 0 + i * 17 })),
      ...Array.from({ length: 10 }, (_, i) => ({ x: 190 - i * 18, y: 170 })),
      ...Array.from({ length: 10 }, (_, i) => ({ x: 10 + i * 9, y: 170 - i * 17 })),
      { x: 100, y: 0 },
    ];
    expect(recognizeStroke(pts)?.kind).toBe('triangle');
  });

  it('leaves scribbles and tiny marks alone', () => {
    const scribble = Array.from({ length: 40 }, (_, i) => ({ x: (i * 37) % 200, y: (i * 53) % 150 }));
    expect(recognizeStroke(scribble)).toBeNull();
    expect(recognizeStroke([{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 9, y: 9 }, { x: 12, y: 11 }])).toBeNull();
  });

  it('simplifies a path while keeping its ends', () => {
    const pts = Array.from({ length: 11 }, (_, i) => ({ x: i, y: 0 }));
    expect(simplifyPath(pts, 0.1)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
  });
});

describe('stroke eraser', () => {
  it('splits a stroke where the eraser passes', () => {
    const stroke = Array.from({ length: 21 }, (_, i) => ({ x: i * 10, y: 0 }));
    const eraser = [{ x: 100, y: 0 }, { x: 110, y: 0 }];
    const runs = splitStroke(stroke, eraser, 12);
    expect(runs).toHaveLength(2);
    expect(runs[0]?.at(-1)?.x).toBe(80);
    expect(runs[1]?.[0]?.x).toBe(130);
    expect(splitStroke(stroke, [{ x: 500, y: 500 }], 5)).toEqual([stroke]);
    expect(strokeTouched(stroke, eraser, 12)).toBe(true);
  });
});

describe('layout', () => {
  it('places a parent over its children and levels by depth', () => {
    const pos = treeLayout('root', [{ from: 'root', to: 'a' }, { from: 'root', to: 'b' }], { gapX: 100, gapY: 50 });
    expect(pos.get('root')).toEqual({ x: 50, y: 0 });
    expect(pos.get('a')).toEqual({ x: 0, y: 50 });
    expect(pos.get('b')).toEqual({ x: 100, y: 50 });
  });
});

describe('mermaid flowchart import', () => {
  const src = 'graph TD\n%% comment\nA[Start] --> B{Ok?}\nB -->|yes| C(End)\nB -->|no| A';

  it('parses nodes, shapes and labelled links', () => {
    const graph = parseFlowchart(src);
    expect(graph.direction).toBe('TD');
    expect(graph.nodes.map((n) => n.shape)).toEqual(['rect', 'diamond', 'round-rect']);
    expect(graph.edges).toHaveLength(3);
    expect(graph.edges[1]?.label).toBe('yes');
  });

  it('turns the graph into shapes with text and bound connectors that validate', () => {
    const els = flowchartToElements(parseFlowchart(src), { x: 100, y: 100 }, 'fc');
    expect(els.filter((e) => e.kind === 'shape')).toHaveLength(3);
    const links = els.filter((e) => e.kind === 'line');
    expect(links).toHaveLength(3);
    for (const el of els) expect(BoardElement.safeParse(el).success).toBe(true);
    expect(links.every((l) => l.kind === 'line' && l.fromId && l.toId)).toBe(true);
  });

  it('rejects text with no flowchart header or nodes', () => {
    expect(() => parseFlowchart('hello')).toThrow();
    expect(() => parseFlowchart('graph TD\nstyle A fill:#fff')).toThrow();
  });
});

describe('templates', () => {
  it('builds every template with valid, unique ids', () => {
    for (const id of TEMPLATE_IDS) {
      const els = templateElements(id, { x: 80, y: 80 }, `t-${id}`);
      expect(els.length).toBeGreaterThanOrEqual(3);
      const ids = new Set(els.map((e) => e.id));
      expect(ids.size).toBe(els.length);
      for (const el of els) expect(BoardElement.safeParse(el).success).toBe(true);
    }
  });
});

describe('migration and the patch command', () => {
  it('drops broken elements and keeps the rest', () => {
    const { doc, dropped } = migrateBoard({
      version: 1,
      title: 'Old',
      elements: [
        { id: 'ok', kind: 'text', x: 1, y: 1, w: 100, h: 40, text: 'hi', color: '#000000', fontSize: 20 },
        { id: 'bad', kind: 'unknown-thing' },
      ],
    });
    expect(dropped).toBe(1);
    expect(doc.elements.map((e) => e.id)).toEqual(['ok']);
    expect(doc.version).toBe(BOARD_VERSION);
  });

  it('reads a board with no version as the current one, and refuses newer ones', () => {
    expect(migrateBoard({ title: 'x', background: '#ffffff', elements: [] }).doc.version).toBe(BOARD_VERSION);
    expect(() => migrateBoard({ version: 99, elements: [] })).toThrow();
    expect(() => migrateBoard('nope')).toThrow();
  });

  it('patches one element, keeps the kind on a kind change, and undoes as one step', () => {
    let history = createHistory(emptyDoc('t'));
    history = commit(history, {
      type: 'element.add',
      element: { id: 's1', kind: 'shape', shape: 'rect', x: 10, y: 10, w: 100, h: 80, color: '#000000', fill: 'transparent', strokeWidth: 3 },
    });
    history = commit(history, { type: 'element.patch', id: 's1', patch: { label: 'Hello', shape: 'hexagon', style: 'sketch' } });
    const patched = history.present.elements[0];
    expect(patched?.kind === 'shape' && patched.label).toBe('Hello');
    const kindTry = commit(history, { type: 'element.patch', id: 's1', patch: { kind: 'text' } });
    expect(kindTry.present.elements[0]?.kind).toBe('shape');
    const back = undo(history);
    expect(back.present.elements[0]?.kind === 'shape' && back.present.elements[0].label).toBeUndefined();
  });
});
