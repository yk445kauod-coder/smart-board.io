import { describe, expect, it } from 'vitest';
import type { AgentBoard, AgentNode } from '../../services/ai/teacherAgent/executor';
import { nodeRect } from '../../services/ai/teacherAgent/executor';
import { buildWorldDigest, boardIssues, estimateTokens, freeSpots, readingOrder, visibleBoardRect, DIGEST_TOKEN_BUDGET } from '../../services/ai/teacherAgent/world';
import { SLIDE_H, SLIDE_W, type Rect } from '../../services/ai/teacherAgent/layout';

const text = (id: string, x: number, y: number, words: string, width = 420, data: Record<string, unknown> = {}): AgentNode => ({
  id,
  type: 'text',
  position: { x, y },
  data: { text: words, width, fontSize: 28, ...data },
});

const boardOf = (nodes: AgentNode[], name = 'Lesson'): AgentBoard => ({
  pages: [{ id: 'p1', name, nodes, edges: [] }],
  active: 0,
});

describe('world digest', () => {
  it('is deterministic: the same board gives the same text', () => {
    const nodes = [text('a', 80, 60, 'Hello'), text('b', 80, 260, 'World'), text('c', 900, 60, 'Right side')];
    const first = buildWorldDigest(boardOf(nodes), { isAr: false });
    const second = buildWorldDigest(boardOf([...nodes]), { isAr: false });
    expect(first.text).toBe(second.text);
    expect(first.tokens).toBe(estimateTokens(first.text));
  });

  it('stays inside the token budget even for a crowded page', () => {
    const nodes: AgentNode[] = [];
    for (let i = 0; i < 300; i += 1) {
      nodes.push(text(`n${i}`, (i % 15) * 100, Math.floor(i / 15) * 90, `عنصر رقم ${i} مع كلام طويل شوية للاختبار`, 90));
    }
    const digest = buildWorldDigest(boardOf(nodes), { isAr: true });
    expect(digest.tokens).toBeLessThanOrEqual(DIGEST_TOKEN_BUDGET);
    expect(digest.total).toBe(300);
    expect(digest.shown).toBeLessThan(300);
    expect(digest.text).toMatch(/more by area/);
  });

  it('lists elements in reading order, right to left on Arabic pages', () => {
    const nodes = [text('left', 80, 100, 'A'), text('right', 900, 100, 'B')];
    const ltr = readingOrder(
      nodes.map((n, index) => ({ rect: nodeRect(n)!, index, id: n.id })),
      false,
    ).map((e) => e.id);
    const rtl = readingOrder(
      nodes.map((n, index) => ({ rect: nodeRect(n)!, index, id: n.id })),
      true,
    ).map((e) => e.id);
    expect(ltr).toEqual(['left', 'right']);
    expect(rtl).toEqual(['right', 'left']);
  });

  it('reports overlapping boxes but not members of one group', () => {
    const a = text('a', 100, 100, 'One', 500);
    const b = text('b', 120, 110, 'Two', 500);
    const grouped1 = text('g1', 900, 400, 'X', 300, { groupId: 'card' });
    const grouped2 = text('g2', 920, 420, 'Y', 300, { groupId: 'card' });
    const issues = boardIssues([a, b, grouped1, grouped2]);
    const overlap = issues.filter((i) => i.kind === 'overlap');
    expect(overlap).toEqual([{ kind: 'overlap', ids: ['a', 'b'] }]);
  });

  it('reports elements outside the slide and off the screen', () => {
    const far = text('far', SLIDE_W + 300, 100, 'Far');
    const view = { viewport: { x: 0, y: 0, zoom: 1 }, screen: { w: 800, h: 600 } };
    const issues = boardIssues([far], view);
    expect(issues.map((i) => i.kind)).toEqual(expect.arrayContaining(['outside-slide', 'off-screen']));
  });

  it('computes the visible board rectangle from the viewport', () => {
    const rect = visibleBoardRect({ viewport: { x: -200, y: -100, zoom: 2 }, screen: { w: 800, h: 600 } });
    expect(rect).toEqual({ x: 100, y: 50, w: 400, h: 300 });
  });

  it('lists free regions and a strip below the lowest element', () => {
    const occupied: Rect[] = [{ x: 40, y: 40, w: 1520, h: 100 }];
    const spots = freeSpots(occupied);
    expect(spots.some((s) => s.startsWith('below '))).toBe(true);
    expect(spots.some((s) => s.startsWith('center '))).toBe(true);
  });

  it('says the page is empty when it has no elements', () => {
    const digest = buildWorldDigest(boardOf([]), { isAr: true });
    expect(digest.text).toContain('empty page');
    expect(digest.issues).toEqual([]);
    expect(digest.text).toContain('View: unknown.');
  });

  it('does not repeat the coordinate convention per element', () => {
    const digest = buildWorldDigest(boardOf([text('a', 80, 60, 'x')]), { isAr: false });
    expect(digest.text.match(/Slide frame/g)?.length).toBe(1);
  });
});
