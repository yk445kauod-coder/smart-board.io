import { describe, expect, it } from 'vitest';
import { fitLayout, layoutSpec, type LNode } from '../../services/ai/teacherAgent/canvas/layouts';
import { normalizeCanvasAction, type CanvasSpec } from '../../services/ai/teacherAgent/canvas/schema';
import { CANVAS_FONT } from '../../services/ai/teacherAgent/canvas/model';

const BOX = { w: 1520, h: 820 };
const opts = (rtl: boolean) => ({ rtl, rootLabel: rtl ? 'الفكرة الرئيسية' : 'Main idea' });

const overlaps = (a: LNode, b: LNode): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const inside = (inner: LNode, outer: LNode): boolean =>
  inner.x >= outer.x && inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w + 0.5 && inner.y + inner.h <= outer.y + outer.h + 0.5;

function specFrom(raw: unknown): CanvasSpec {
  const spec = normalizeCanvasAction(raw);
  if (!spec) throw new Error('sample did not normalise');
  return spec;
}

/** Checks the three promises of a layout: fits the box, nothing overlaps, every text is at least the minimum size. */
function assertClean(nodes: LNode[], layoutW: number, layoutH: number, fits: boolean) {
  expect(fits).toBe(true);
  for (const n of nodes) {
    expect(n.x).toBeGreaterThanOrEqual(-0.5);
    expect(n.y).toBeGreaterThanOrEqual(-0.5);
    expect(n.x + n.w).toBeLessThanOrEqual(layoutW + 0.5);
    expect(n.y + n.h).toBeLessThanOrEqual(layoutH + 0.5);
    expect(n.fontSize).toBeGreaterThanOrEqual(CANVAS_FONT);
  }
  const frames = nodes.filter((n) => n.kind === 'frame');
  const others = nodes.filter((n) => n.kind !== 'frame');
  for (let i = 0; i < frames.length; i++) {
    for (let j = i + 1; j < frames.length; j++) expect(overlaps(frames[i], frames[j])).toBe(false);
  }
  for (const n of others) {
    if (n.parent) {
      const frame = nodes.find((f) => f.key === n.parent);
      expect(frame).toBeDefined();
      expect(inside(n, frame as LNode)).toBe(true);
    }
  }
  for (let i = 0; i < others.length; i++) {
    for (let j = i + 1; j < others.length; j++) {
      expect(overlaps(others[i], others[j])).toBe(false);
    }
  }
}

const en = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => `${prefix} ${i + 1}`);

describe('canvas layouts: no overlap, fit the box, minimum text size', () => {
  const mindmapItems = Array.from({ length: 6 }, (_, i) => ({
    text: `Branch ${i + 1}`,
    children: en(3, `Leaf ${i + 1}`).map((text) => ({ text })),
  }));
  const cases: Array<[string, unknown, boolean]> = [
    ['mind map (Arabic)', { layout: 'mind map', title: 'البناء الضوئي', items: [
      { text: 'المدخلات', points: ['ماء', 'ثاني أكسيد الكربون', 'ضوء الشمس'] },
      { text: 'المخرجات', points: ['جلوكوز', 'أكسجين'] },
      { text: 'الكلوروفيل', subs: ['صبغة خضراء', 'داخل البلاستيدات'] },
      { text: 'الأهمية', points: ['غذاء الكائنات', 'تنقية الهواء'] },
    ] }, true],
    ['mind map (6 branches x 3)', { layout: 'mindmap', items: mindmapItems }, true],
    ['flow (7 steps)', { layout: 'flow', items: en(7, 'Step with a longer label') }, true],
    ['flow (30 steps, must drop)', { layout: 'flow', items: en(30, 'Step') }, true],
    ['timeline (5 events)', { layout: 'timeline', items: en(5, 'Event') }, true],
    ['kanban (3 columns)', { layout: 'kanban', items: [
      { text: 'To do', children: en(4, 'Card') }, { text: 'Doing', children: en(3, 'Card') }, { text: 'Done', children: en(5, 'Card') },
    ] }, true],
    ['matrix (2x2)', { layout: '2x2', items: [
      { text: 'High impact', children: en(3, 'Idea') }, { text: 'Quick wins', children: en(2, 'Idea') },
      { text: 'Big bets', children: en(2, 'Idea') }, { text: 'Low value', children: en(2, 'Idea') },
    ] }, true],
    ['cluster (4 groups)', { layout: 'clusters', items: [
      { text: 'Cells', children: en(3, 'Cell') }, { text: 'Organs', children: en(3, 'Organ') },
      { text: 'Tissue', children: en(2, 'Tissue') }, { text: 'Organism', children: en(2, 'Body') },
    ] }, true],
    ['frame (12 notes)', { layout: 'frame', title: 'Lesson', items: en(12, 'Note') }, true],
    ['stickies (20 notes)', { layout: 'stickies', items: en(20, 'Idea') }, true],
    ['concept map (6 nodes)', { layout: 'concept', items: en(6, 'Concept'), links: [[0, 1, 'leads to'], [1, 2]] }, true],
  ];

  for (const rtl of [false, true]) {
    for (const [name, raw] of cases) {
      it(`${name} fits and is clean (${rtl ? 'RTL' : 'LTR'})`, () => {
        const spec = specFrom(raw);
        const { layout } = fitLayout(spec, BOX, opts(rtl));
        assertClean(layout.nodes, layout.w, layout.h, layout.fits);
        expect(layout.w).toBeLessThanOrEqual(BOX.w);
        expect(layout.h).toBeLessThanOrEqual(BOX.h);
      });
    }
  }

  it('mind map colours each branch and its leaves with one colour', () => {
    const { layout } = fitLayout(specFrom({ layout: 'mindmap', items: mindmapItems }), BOX, opts(false));
    const byKey = new Map(layout.nodes.map((n) => [n.key, n]));
    for (const e of layout.edges.filter((x) => x.from === 'root')) {
      const branch = byKey.get(e.to);
      expect(branch?.color).toBe(e.color);
      for (const leaf of layout.edges.filter((x) => x.from === e.to)) {
        expect(byKey.get(leaf.to)?.color).toBe(branch?.color);
      }
    }
  });

  it('mind map places branches on both sides of the root', () => {
    const { layout } = fitLayout(specFrom({ layout: 'mindmap', items: mindmapItems.slice(0, 4) }), BOX, opts(false));
    const root = layout.nodes.find((n) => n.key === 'root') as LNode;
    const cx = root.x + root.w / 2;
    const branches = layout.nodes.filter((n) => n.level === 1);
    expect(branches.some((b) => b.x + b.w / 2 < cx)).toBe(true);
    expect(branches.some((b) => b.x + b.w / 2 > cx)).toBe(true);
  });

  it('a flow with too many steps drops the extra steps instead of drawing off the box', () => {
    const spec = specFrom({ layout: 'flow', items: en(30, 'Step') });
    const { layout, dropped } = fitLayout(spec, BOX, opts(false));
    // Every step that survives normalising is either drawn or reported as dropped; nothing is lost silently.
    expect(layout.nodes.length + dropped).toBe(spec.items.length);
    expect(layout.fits).toBe(true);
  });

  it('a frame whose notes do not fit folds the rest into a "+N" note', () => {
    const spec = specFrom({ layout: 'frame', items: en(60, 'Long note') });
    const layout = layoutSpec(spec, { w: 900, h: 500 }, opts(false));
    expect(layout.truncated).toBeGreaterThan(0);
    const texts = layout.nodes.map((n) => n.text);
    expect(texts.some((t) => /^\+\d+$/.test(t))).toBe(true);
  });

  it('a simple list of strings becomes stickies, a tree becomes a mind map', () => {
    expect(normalizeCanvasAction({ type: 'canvas', items: ['a', 'b'] })?.layout).toBe('stickies');
    expect(normalizeCanvasAction({ type: 'canvas', items: [{ text: 'a', children: ['x'] }] })?.layout).toBe('mindmap');
  });
});
