import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyAgentActions, nodeRect, type AgentBoard } from '../../services/ai/teacherAgent/executor';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { normalizeAction } from '../../services/ai/teacherAgent/normalize';

/** The same path the app takes: normalise, then keep only the actions the schema accepts. */
const accepted = (list: unknown[]): unknown[] => list
  .map((a) => AgentAction.safeParse(normalizeAction(a as Record<string, unknown>)))
  .flatMap((r) => (r.success ? [r.data] : []));

// Hand-written replies (not model output), kept as test fixtures.
const FIXTURE_DIR = new URL('../fixtures/teacher-rich/', import.meta.url);
const load = (name: string): Record<string, { pages: Record<string, { actions: unknown[] }> }> =>
  JSON.parse(readFileSync(new URL(name, FIXTURE_DIR), 'utf8'));

const emptyBoard = (): AgentBoard => ({ active: 0, pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }] } as AgentBoard);
const decode = (url: string): string => decodeURIComponent(url.slice(url.indexOf(',') + 1));

type Rect = { x: number; y: number; w: number; h: number };
type Shot = { id: string; rect: Rect; text: string; group?: string };

/** Rectangles of every drawn node on one page (pictures, cards and text), as the executor sizes them. */
function shots(page: AgentBoard['pages'][number]): Shot[] {
  return page.nodes.flatMap((n) => {
    const r = nodeRect(n);
    if (!r) return [];
    const d = n.data as { url?: unknown; groupId?: string };
    const text = typeof d.url === 'string' && d.url.startsWith('data:') ? decode(d.url) : '';
    return [{ id: n.id, rect: { x: r.x, y: r.y, w: r.w, h: r.h }, text, group: d.groupId }];
  });
}

const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('flashcards second block on the board', () => {
  const actions = [
    { type: 'addPage', title: 'مقارنة وبطاقات' },
    { type: 'infographic', kind: 'compare', title: 'النبات والحيوان والفطر', items: [], headers: ['النبات', 'الحيوان', 'الفطر'], rows: [['يصنع غذاءه بنفسه', 'يأكل غيره', 'يمتص غذاءه'], ['له جدار خلوي', 'ليس له جدار خلوي', 'له جدار من الكيتين']], region: 'left' },
    { type: 'infographic', kind: 'flashcards', title: 'بطاقات مراجعة', items: [], headers: [], rows: [['البناء الضوئي', 'تحويل الضوء إلى غذاء'], ['الكلوروفيل', 'الصبغة الخضراء التي تمتص الضوء']], region: 'right' },
  ];

  it('keeps the flashcards on the same slide as the comparison, inside the slide, and visible', () => {
    const parsed = actions.map((a) => AgentAction.parse(a));
    const result = applyAgentActions(emptyBoard(), parsed as never, { isAr: true, images: {} } as never);
    expect(result.skipped).toEqual([]);
    expect(result.board.pages.length).toBe(1);
    const page = result.board.pages[0];
    const all = shots(page);
    const cards = all.find((s) => s.text.includes('بطاقات مراجعة'));
    const compare = all.find((s) => s.text.includes('النبات والحيوان والفطر'));
    expect(cards, 'flashcards node on the page').toBeDefined();
    expect(compare, 'comparison node on the page').toBeDefined();
    expect(overlaps(cards!.rect, compare!.rect)).toBe(false);
    for (const s of [cards!, compare!]) {
      expect(s.rect.x).toBeGreaterThanOrEqual(0);
      expect(s.rect.y).toBeGreaterThanOrEqual(0);
      expect(s.rect.x + s.rect.w).toBeLessThanOrEqual(1600);
      expect(s.rect.y + s.rect.h).toBeLessThanOrEqual(900);
    }
  });
});

describe('no picture overlaps another on any page of the hand-written replies', () => {
  for (const file of ['hand-replies-rich.json', 'hand-replies-infog.json']) {
    const data = load(file);
    for (const key of Object.keys(data)) {
      const pages = data[key].pages;
      for (const pageNo of Object.keys(pages)) {
        it(`${file} ${key} page ${pageNo}`, () => {
          const parsed = accepted(pages[pageNo].actions);
          expect(parsed.length).toBeGreaterThan(0);
          const result = applyAgentActions(emptyBoard(), parsed as never, { isAr: true, images: {} } as never);
          for (const page of result.board.pages) {
            const list = shots(page);
            for (let i = 0; i < list.length; i += 1) {
              for (let j = i + 1; j < list.length; j += 1) {
                const a = list[i];
                const b = list[j];
                if (a.group && a.group === b.group) continue;
                expect(overlaps(a.rect, b.rect), `${page.name}: ${a.id} overlaps ${b.id}`).toBe(false);
              }
            }
          }
        });
      }
    }
  }
});
