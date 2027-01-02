import { describe, expect, it } from 'vitest';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { applyAgentActions, type AgentBoard } from '../../services/ai/teacherAgent/executor';
import {
  BODY_WORD_BUDGET,
  fitLessonPages,
  LABEL_WORD_BUDGET,
  VISUAL_BLOCK_BUDGET,
  wordCount,
} from '../../services/ai/teacherAgent/visualFirst';

const PICTURES = new Set(['process', 'mindMap', 'scene', 'image']);
const pictures = (page: AgentAction[]) => page.filter((a) => PICTURES.has(a.type)).length;
const bodyWords = (page: AgentAction[]) => page.reduce((n, a) => {
  const o = a as unknown as Record<string, unknown>;
  const text = typeof o.body === 'string' ? o.body : a.type === 'text' && o.fontSize === 24 && typeof o.text === 'string' ? o.text : '';
  return n + wordCount(text);
}, 0);
const words = (n: number, stem = 'كلمة') => Array.from({ length: n }, (_, i) => `${stem}${i}`).join(' ');

describe('lesson page caps', () => {
  it('keeps at most five pictures on a page and moves the rest to a new page', () => {
    const actions = Array.from({ length: 7 }, (_, i) => AgentAction.parse({ type: 'process', steps: [`خطوة ${i}`, 'ب'] }));
    const pages = fitLessonPages(actions, true);
    expect(pages).toHaveLength(2);
    expect(pictures(pages[0])).toBe(VISUAL_BLOCK_BUDGET);
    expect(pictures(pages[1])).toBe(2);
  });

  it('moves body words past the page budget to a new page at the same size', () => {
    const card = AgentAction.parse({ type: 'card', kind: 'concept', title: 'عنوان', body: words(40) });
    const pages = fitLessonPages([card], true);
    expect(pages).toHaveLength(2);
    expect(bodyWords(pages[0])).toBeLessThanOrEqual(BODY_WORD_BUDGET);
    const rest = pages[1].find((a) => a.type === 'text') as unknown as { text: string; fontSize: number };
    expect(rest.fontSize).toBe(24);
    expect(wordCount(rest.text)).toBe(40 - BODY_WORD_BUDGET);
  });

  it('never makes text smaller than the body size on any page', () => {
    const cards = Array.from({ length: 4 }, (_, i) => AgentAction.parse({ type: 'card', kind: 'concept', title: `عنوان ${i}`, body: words(30, `ب${i}`) }));
    const pages = fitLessonPages(cards, true);
    const sizes = pages.flat().filter((a) => a.type === 'text').map((a) => (a as unknown as { fontSize: number }).fontSize);
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24);
    for (const page of pages) expect(bodyWords(page)).toBeLessThanOrEqual(BODY_WORD_BUDGET);
  });

  it('cuts labels to four words on a lesson page', () => {
    const pages = fitLessonPages([AgentAction.parse({ type: 'process', steps: ['one two three four five six', 'b'] })], true);
    const step = (pages[0][0] as unknown as { steps: string[] }).steps[0];
    expect(wordCount(step)).toBeLessThanOrEqual(LABEL_WORD_BUDGET);
  });

  it('builds an overflow page on the board so its pictures land on the new page', () => {
    const actions = Array.from({ length: 7 }, (_, i) => AgentAction.parse({ type: 'process', steps: [`خطوة ${i}`, 'ب'] }));
    const pages = fitLessonPages(actions, true);
    const empty: AgentBoard = { pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }], active: 0 };
    const first = applyAgentActions(empty, pages[0], { isAr: true }).board;
    const res = applyAgentActions(first, [{ type: 'addPage', title: 'تابع' } as AgentAction, ...pages[1]], { isAr: true });
    expect(res.board.pages).toHaveLength(2);
    expect(res.board.active).toBe(1);
    expect(res.board.pages[1].nodes.length).toBeGreaterThan(0);
    expect(res.board.pages[0].nodes).toHaveLength(first.pages[0].nodes.length);
  });

  it('keeps a short page on one page', () => {
    const pages = fitLessonPages([AgentAction.parse({ type: 'card', kind: 'concept', title: 'عنوان', body: words(10) })], true);
    expect(pages).toHaveLength(1);
  });
});
