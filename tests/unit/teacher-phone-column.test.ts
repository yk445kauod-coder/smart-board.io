import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseAgentReply } from '../../services/ai/teacherAgent/schema';
import { applyAgentActions, nodeRect, type AgentBoard, type AgentNode } from '../../services/ai/teacherAgent/executor';
import { fitNodesToColumn } from '../../services/ai/teacherAgent/phoneColumn';
import { collides, forceNarrowBoard, slideMargin, slideSize } from '../../services/ai/teacherAgent/layout';

afterEach(() => forceNarrowBoard(null));

const empty = (): AgentBoard => ({ active: 0, pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }] });

/** The first three saved live lesson pages, applied one after another as the app does. */
function lessonBoard(): AgentBoard {
  const url = new URL('../fixtures/teacher-live/r2-blockrun-saved.jsonl', import.meta.url);
  const rows = readFileSync(fileURLToPath(url), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { stage?: string; text?: string });
  const pages = rows.filter((r) => r.stage === 'page' && typeof r.text === 'string').slice(0, 3);
  let board = empty();
  for (const row of pages) board = applyAgentActions(board, parseAgentReply(row.text as string).actions, { isAr: true }).board;
  return board;
}

const allNodes = (board: AgentBoard): AgentNode[] => board.pages.flatMap((p) => p.nodes);

describe('phone lesson column', () => {
  it('a lesson written on a phone stays inside the column, left and right', () => {
    forceNarrowBoard(true);
    const nodes = allNodes(lessonBoard()).filter((n) => n.type !== 'arrow');
    expect(nodes.length).toBeGreaterThan(20);
    const m = slideMargin();
    const right = slideSize().w - m;
    for (const node of nodes) {
      const r = nodeRect(node);
      expect(r).not.toBeNull();
      expect(r!.x).toBeGreaterThanOrEqual(m - 0.5);
      expect(r!.x + r!.w).toBeLessThanOrEqual(right + 0.5);
    }
  });

  it('the column fit keeps every font size the model asked for', () => {
    forceNarrowBoard(false);
    const desktop = allNodes(lessonBoard()).filter((n) => n.type === 'text').map((n) => n.data.fontSize);
    forceNarrowBoard(true);
    const phone = allNodes(lessonBoard()).filter((n) => n.type === 'text').map((n) => n.data.fontSize);
    expect(phone).toEqual(desktop);
  });

  it('side-by-side units are narrowed into the column and stacked one under another', () => {
    forceNarrowBoard(true);
    const a: AgentNode = { id: 'a', type: 'text', position: { x: 40, y: 100 }, data: { text: 'أول', fontSize: 28, width: 300, type: 'text' } };
    const b: AgentNode = { id: 'b', type: 'text', position: { x: 400, y: 100 }, data: { text: 'ثاني', fontSize: 28, width: 300, type: 'text' } };
    fitNodesToColumn([a, b], nodeRect);
    const ra = nodeRect(a)!;
    const rb = nodeRect(b)!;
    const m = slideMargin();
    const right = slideSize().w - m;
    for (const r of [ra, rb]) {
      expect(r.x).toBeGreaterThanOrEqual(m - 0.5);
      expect(r.x + r.w).toBeLessThanOrEqual(right + 0.5);
    }
    expect(collides(ra, rb, 16)).toBe(false);
  });

  it('a group keeps its members side by side after it is narrowed', () => {
    forceNarrowBoard(true);
    const card: AgentNode = { id: 'c', type: 'shape', position: { x: 40, y: 200 }, data: { shapeType: 'rectangle', width: 680, height: 200, groupId: 'g1', type: 'shape' } };
    const tag: AgentNode = { id: 't', type: 'shape', position: { x: 600, y: 200 }, data: { shapeType: 'rectangle', width: 80, height: 40, groupId: 'g1', type: 'shape' } };
    fitNodesToColumn([card, tag], nodeRect);
    const rc = nodeRect(card)!;
    const rt = nodeRect(tag)!;
    expect(rt.x).toBeGreaterThan(rc.x);
    expect(rt.x + rt.w).toBeLessThanOrEqual(slideSize().w - slideMargin() + 0.5);
    expect(rc.x).toBeGreaterThanOrEqual(slideMargin() - 0.5);
  });

  it('an image with no description is captioned, not labelled with the raw word model', () => {
    forceNarrowBoard(false);
    const board = applyAgentActions(empty(), [{ type: 'model3d' } as never], { isAr: false }).board;
    const texts = allNodes(board).filter((n) => n.type === 'text').map((n) => String(n.data.text));
    expect(texts.length).toBe(1);
    expect(texts[0]).toContain('Illustration');
    expect(texts[0]).not.toMatch(/:\s*model$/);
  });
});
