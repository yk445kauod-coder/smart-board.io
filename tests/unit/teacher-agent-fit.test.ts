import { describe, expect, it } from 'vitest';
import {
  applyAgentActions,
  nodeRect,
  type AgentBoard,
  type AgentNode,
} from '../../services/ai/teacherAgent/executor';
import { SLIDE_H, SLIDE_MARGIN, SLIDE_W, type Rect } from '../../services/ai/teacherAgent/layout';
import { cardWidthOptions } from '../../services/ai/teacherAgent/cards';
import { measureText, GLYPH_WIDTH, TEXT_LINE_HEIGHT } from '../../services/ai/teacherAgent/rtl';
import { toSafeBoardHtml } from '../../components/boardHtml';
import type { AgentAction } from '../../services/ai/teacherAgent/schema';

const ids = (start = 1) => {
  let n = start;
  return () => `id-${n++}`;
};

const emptyBoard = (): AgentBoard => ({
  active: 0,
  pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }],
});

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const inside = (r: Rect): boolean =>
  r.x >= 0 && r.y >= 0 && r.x + r.w <= SLIDE_W && r.y + r.h <= SLIDE_H;

const lessonPage = (title: string): AgentAction[] => [
  { type: 'card', kind: 'title', title, x: 0, y: 0 } as AgentAction,
  { type: 'card', kind: 'concept', title: 'الفكرة الأساسية', body: 'الخلية هي الوحدة الأساسية للحياة، وكل كائن حي يتكون من خلية واحدة أو أكثر.', x: 0, y: 0 } as AgentAction,
  { type: 'card', kind: 'definition', title: 'التعريف', body: 'الأنسجة مجموعة من الخلايا المتشابهة في الشكل والوظيفة.', x: 0, y: 0 } as AgentAction,
  { type: 'card', kind: 'example', body: 'مثال: خلايا الجلد تحمي الجسم من الجراثيم.', x: 0, y: 0 } as AgentAction,
  { type: 'card', kind: 'steps', title: 'خطوات الملاحظة', items: ['نضع العينة على الشريحة', 'نضيف قطرة ماء', 'ننظر تحت المجهر', 'نسجل ما نراه'], x: 0, y: 0 } as AgentAction,
  { type: 'card', kind: 'summary', body: 'الخلية وحدة البناء، والأنسجة تتكون من خلايا.', x: 0, y: 0 } as AgentAction,
];

describe('lesson pages fit on one slide', () => {
  it('a six-card lesson page stays on the first slide with no spill and no empty first slide', () => {
    const result = applyAgentActions(emptyBoard(), lessonPage('الخلية'), { idFactory: ids(), isAr: true });
    expect(result.newPages).toBe(0);
    expect(result.board.pages).toHaveLength(1);
    const nodes = result.board.pages[0].nodes;
    expect(nodes.length).toBeGreaterThan(0);
    for (const node of nodes) {
      const rect = nodeRect(node);
      if (rect) expect(inside(rect)).toBe(true);
    }
  });

  it('a lesson page after addPage starts with content, never an empty first slide', () => {
    const result = applyAgentActions(emptyBoard(), [{ type: 'addPage', title: 'Page 2' }, ...lessonPage('الخلية')], { idFactory: ids(), isAr: true });
    for (const page of result.board.pages) expect(page.nodes.length).toBeGreaterThan(0);
  });

  it('spills to a new slide only when cards cannot fit even at the narrowest width', () => {
    const many: AgentAction[] = Array.from({ length: 14 }, (_, i) => ({
      type: 'card', kind: 'bullets', title: `نقطة ${i + 1}`, body: 'نص طويل يشرح الفكرة بالتفصيل حتى لا تكفي المساحة في الشريحة الواحدة للبطاقات كلها.', items: ['بند أول مفصل', 'بند ثان مفصل', 'بند ثالث مفصل'], x: 0, y: 0,
    } as AgentAction));
    const result = applyAgentActions(emptyBoard(), many, { idFactory: ids(), isAr: true });
    expect(result.newPages).toBeGreaterThanOrEqual(1);
    for (const page of result.board.pages) {
      expect(page.nodes.length).toBeGreaterThan(0);
      for (const node of page.nodes) {
        const rect = nodeRect(node);
        if (rect) expect(inside(rect)).toBe(true);
      }
    }
  });

  it('a card never starts a new slide while a narrower width still fits', () => {
    const one = applyAgentActions(emptyBoard(), lessonPage('الخلية').slice(0, 3), { idFactory: ids(), isAr: true });
    expect(one.newPages).toBe(0);
  });

  it('card width candidates shrink from the default and keep the title band full width', () => {
    expect(cardWidthOptions('concept')).toEqual([700, 600, 520]);
    expect(cardWidthOptions('title')[0]).toBe(1520);
    expect(cardWidthOptions('summary')[0]).toBe(1520);
  });
});

describe('camera follows what is written', () => {
  it('with no camera action, the camera visits each block written in the batch', () => {
    const result = applyAgentActions(emptyBoard(), lessonPage('الخلية').slice(1, 4), { idFactory: ids(), isAr: true });
    // One frame per written block, plus a final frame that settles on all three together.
    expect(result.camera.length).toBe(4);
    for (const step of result.camera) expect(step.kind).toBe('frame');
  });

  it('camera.focus on an element id that is not on the board falls back to the last thing written', () => {
    const actions: AgentAction[] = [
      { type: 'card', kind: 'concept', title: 'مفهوم', body: 'نص قصير', x: 0, y: 0 } as AgentAction,
      { type: 'camera.focus', id: 'c-concept' } as AgentAction,
    ];
    const result = applyAgentActions(emptyBoard(), actions, { idFactory: ids(), isAr: true });
    expect(result.skipped.length).toBe(1);
    expect(result.camera.length).toBe(1);
    expect(result.camera[0].kind).toBe('frame');
  });
});

describe('text on the board is measured, not guessed', () => {
  it('uses the wider glyph and taller line constants for Arabic-sized text', () => {
    expect(GLYPH_WIDTH).toBeGreaterThanOrEqual(0.6);
    expect(TEXT_LINE_HEIGHT).toBeGreaterThanOrEqual(1.6);
  });

  it('a long Arabic body grows its measured height with the line count', () => {
    const short = measureText('كلمة', 400, 24);
    const long = measureText('كلمات كثيرة جدا تملأ السطر وتنتقل إلى سطور جديدة بالتتابع حتى تنتهي الفقرة كلها', 400, 24);
    expect(long.lines).toBeGreaterThan(short.lines);
    expect(long.height).toBeGreaterThan(short.height);
  });
});

describe('legacy text on the board is avoided by new content', () => {
  it('a legacy text node with words and no height still blocks its rectangle', () => {
    const legacy: AgentNode = { id: 'old', type: 'text', position: { x: 300, y: 300 }, data: { text: 'نص قديم على اللوحة', type: 'text', width: 500, fontSize: 40 } } as unknown as AgentNode;
    const rect = nodeRect(legacy);
    expect(rect).not.toBeNull();
    expect(rect!.h).toBeGreaterThan(0);
  });

  it('new cards do not overlap a legacy text block already on the slide', () => {
    const legacyNode = { id: 'old', type: 'text', position: { x: SLIDE_MARGIN, y: SLIDE_MARGIN }, data: { text: 'عنوان قديم', type: 'text', width: 900, fontSize: 40 } } as unknown as AgentNode;
    const board: AgentBoard = { active: 0, pages: [{ id: 'p1', name: 'Page 1', nodes: [legacyNode], edges: [] }] };
    const legacyRect = nodeRect(legacyNode)!;
    const result = applyAgentActions(board, [{ type: 'card', kind: 'concept', title: 'مفهوم', body: 'نص', x: SLIDE_MARGIN, y: SLIDE_MARGIN } as AgentAction], { idFactory: ids(), isAr: true });
    const added = result.board.pages[0].nodes.filter((n) => n.id !== 'old');
    expect(added.length).toBeGreaterThan(0);
    for (const node of added) {
      const rect = nodeRect(node);
      if (rect) expect(overlaps(rect, legacyRect)).toBe(false);
    }
  });
});

describe('board text HTML is sanitized', () => {
  it('keeps allowed tags and escapes everything else', () => {
    expect(toSafeBoardHtml('<b>مهم</b> و<i>مائل</i>')).toBe('<b>مهم</b> و<i>مائل</i>');
  });

  it('drops script and attribute-bearing tags without rendering them as text', () => {
    const out = toSafeBoardHtml('<img src=x onerror=alert(1)>نص<script>alert(1)</script>');
    expect(out).not.toMatch(/<script|<img|onerror/i);
    expect(out).toContain('نص');
    expect(out).not.toContain('<script');
  });

  it('escapes plain angle brackets and ampersands', () => {
    expect(toSafeBoardHtml('a < b & "c"')).toBe('a &lt; b &amp; &quot;c&quot;');
  });

  it('turns br tags into line breaks and clears attributes from kept tags', () => {
    expect(toSafeBoardHtml('سطر<br class="x">ثان')).toBe('سطر<br />ثان');
    expect(toSafeBoardHtml('<b onclick="x()">k</b>')).toBe('<b>k</b>');
  });

  it('handles empty and missing values', () => {
    expect(toSafeBoardHtml(undefined)).toBe('');
    expect(toSafeBoardHtml(null)).toBe('');
    expect(toSafeBoardHtml(42)).toBe('42');
  });
});
