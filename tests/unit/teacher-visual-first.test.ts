import { describe, expect, it } from 'vitest';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { applyAgentActions, type AgentBoard, type AgentNode } from '../../services/ai/teacherAgent/executor';
import { fallbackSceneAction, GENERIC_SCENE_ID } from '../../services/ai/teacherAgent/scenes/chooser';
import {
  BODY_WORD_BUDGET,
  fitPromptLines,
  normaliseVisualFirst,
  scorePageVisuals,
  wordCount,
} from '../../services/ai/teacherAgent/visualFirst';
import { buildAgentSystem, SYSTEM_PROMPT_BUDGET_CHARS } from '../../services/ai/teacherAgent/agent';
import { buildPageMessage } from '../../shared/ai/teacherPrompts';

const card = (kind: string, extra: Record<string, unknown>): AgentAction => AgentAction.parse({ type: 'card', kind, title: 'عنوان', region: 'body', ...extra });
const emptyBoard = (): AgentBoard => ({ pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }], active: 0 });
const bigShape = (id: string, x: number, y: number, w: number, h: number): AgentNode => ({
  id,
  type: 'shape',
  position: { x, y },
  data: { type: 'shape', shapeType: 'rectangle', width: w, height: h, label: '', color: '#fff' },
});

describe('visual-first normaliser', () => {
  it('turns a steps card into a process and a bullets card into a mind map', () => {
    const out = normaliseVisualFirst([
      card('steps', { items: ['امتصاص الضوء', 'تحليل الماء', 'إنتاج الأكسجين'] }),
      card('bullets', { title: 'مكونات الورقة', items: ['الكلوروفيل', 'الثغور', 'البشرة'] }),
    ], true);
    expect(out.map((a) => a.type)).toEqual(['text', 'process', 'text', 'mindMap']);
  });

  it('turns a card that has one item into free text, not a box', () => {
    const out = normaliseVisualFirst([card('steps', { items: ['واحد'] })], true);
    expect(out.map((a) => a.type)).toEqual(['text', 'text']);
  });

  it('cuts card body text to one page budget', () => {
    const long = Array.from({ length: 20 }, (_, i) => `كلمة${i}`).join(' ');
    const out = normaliseVisualFirst([
      card('concept', { title: undefined, body: long }),
      card('concept', { title: undefined, body: long }),
    ], true);
    const total = out.reduce((sum, a) => { const o = a as unknown as Record<string, unknown>; return sum + wordCount(String(o.body ?? o.text ?? '')); }, 0);
    expect(total).toBeLessThanOrEqual(BODY_WORD_BUDGET);
    expect(total).toBe(BODY_WORD_BUDGET);
  });
});

describe('scene fallback on lesson pages', () => {
  it('adds a generic scene when no keyword matches on a lesson page', () => {
    const out = fallbackSceneAction([], 'موضوع بلا كلمات مفتاحية', true, true);
    expect(out.map((a) => (a as { scene?: string }).scene)).toEqual([GENERIC_SCENE_ID]);
  });

  it('adds nothing without the lesson flag and no keyword match', () => {
    expect(fallbackSceneAction([], 'موضوع بلا كلمات مفتاحية', true)).toEqual([]);
  });

  it('places the scene on the lesson page it was asked for, not on a new slide', () => {
    const board = emptyBoard();
    const result = applyAgentActions(board, [AgentAction.parse({ type: 'scene', scene: 'photosynthesis', region: 'right' })], { isAr: true });
    expect(result.board.pages).toHaveLength(1);
    expect(result.board.pages[0].nodes.some((n) => n.type === 'scene')).toBe(true);
  });

  it('skips a scene that has no room, and opens no extra slide for it', () => {
    const board = emptyBoard();
    board.pages[0].nodes.push(bigShape('a', 0, 0, 1600, 900));
    const result = applyAgentActions(board, [AgentAction.parse({ type: 'scene', scene: 'photosynthesis', region: 'right' })], { isAr: true });
    expect(result.board.pages).toHaveLength(1);
    expect(result.skipped).toContain('photosynthesis');
  });
});

describe('visual-first score', () => {
  it('fails a text-only page and passes a page with a picture and few words', () => {
    const textOnly = {
      id: 'p', name: 'p', edges: [],
      nodes: [{ id: 'n', type: 'text', position: { x: 0, y: 0 }, data: { body: 'word '.repeat(40), text: 'x', width: 800 } }] as AgentNode[],
    };
    const score = scorePageVisuals(textOnly);
    expect(score.visuals).toBe(0);
    expect(score.pass).toBe(false);
    expect(score.bodyWords).toBeGreaterThan(BODY_WORD_BUDGET);

    const picture = {
      id: 'p', name: 'p', edges: [],
      nodes: [{ id: 's', type: 'scene', position: { x: 100, y: 100 }, data: { type: 'scene', width: 900, height: 600 } }] as AgentNode[],
    };
    expect(scorePageVisuals(picture).visuals).toBe(1);
    expect(scorePageVisuals(picture).pass).toBe(true);
  });
});

describe('prompt budget', () => {
  it('keeps the agent system prompt inside its character budget and keeps the visual rule', () => {
    const text = buildAgentSystem({ subject: 'علوم', language: 'ar' } as never);
    expect(text.length).toBeLessThanOrEqual(SYSTEM_PROMPT_BUDGET_CHARS);
    expect(text).toContain('Lesson pages are pictures first');
  });

  it('fitPromptLines stops at the budget and keeps order', () => {
    expect(fitPromptLines(['aaaa', 'bbbb', 'cc'], 10)).toEqual(['aaaa', 'bbbb']);
  });

  it('asks for a picture on each lesson page', () => {
    const msg = buildPageMessage({ title: 'ت', pages: [{ title: 'أ', points: ['ب', 'ج'] }] }, 0);
    expect(msg).toContain('as a picture');
    expect(msg).toContain('25 words');
  });
});
