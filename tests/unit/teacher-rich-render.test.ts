import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyAgentActions, nodeRect, type AgentBoard } from '../../services/ai/teacherAgent/executor';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { normalizeAction } from '../../services/ai/teacherAgent/normalize';

/**
 * Regression: a visual action goes schema -> executor -> a rendered board node.
 * The earlier defect passed the overlap check while the flashcards never reached the board,
 * so these tests also require every accepted visual to become a node with its text on the page.
 */
const FIXTURE_DIR = new URL('../fixtures/teacher-rich/', import.meta.url);
const load = (name: string): Record<string, { pages: Record<string, { actions: unknown[] }> }> =>
  JSON.parse(readFileSync(new URL(name, FIXTURE_DIR), 'utf8'));

const emptyBoard = (): AgentBoard => ({ active: 0, pages: [{ id: 'p1', name: 'Page 1', nodes: [], edges: [] }] } as AgentBoard);
const decode = (url: string): string => decodeURIComponent(url.slice(url.indexOf(',') + 1));

/** The same path the app takes: normalise, then keep only the actions the schema accepts. */
const accepted = (list: unknown[]): Array<Record<string, unknown>> => list
  .map((a) => AgentAction.safeParse(normalizeAction(a as Record<string, unknown>)))
  .flatMap((r) => (r.success ? [r.data as unknown as Record<string, unknown>] : []));

const run = (list: unknown[]) => applyAgentActions(emptyBoard(), accepted(list) as never, { isAr: true, images: {} } as never);

describe('flashcards reach the board (schema -> executor -> rendered node)', () => {
  const raw = [
    { type: 'addPage', title: 'مقارنة وبطاقات' },
    { type: 'infographic', kind: 'compare', title: 'النبات والحيوان والفطر', items: [], headers: ['النبات', 'الحيوان', 'الفطر'], rows: [['يصنع غذاءه بنفسه', 'يأكل غيره', 'يمتص غذاءه'], ['له جدار خلوي', 'ليس له جدار خلوي', 'له جدار من الكيتين'], ['يعيش في التربة والماء', 'يتحرك بحرية', 'ينمو في الرطوبة']], region: 'left' },
    { type: 'infographic', kind: 'flashcards', title: 'بطاقات مراجعة', items: [], headers: [], rows: [['البناء الضوئي', 'تحويل الضوء إلى غذاء'], ['الكلوروفيل', 'الصبغة الخضراء التي تمتص الضوء'], ['الثغور', 'فتحات في الورقة تدخل منها الغازات']], region: 'right' },
  ];

  it('the flashcards node is on the board with its title and every card', () => {
    expect(accepted(raw).length).toBe(3);
    const result = run(raw);
    expect(result.skipped).toEqual([]);
    const texts = result.board.pages.flatMap((p) => p.nodes.map((n) => {
      const d = n.data as { url?: unknown };
      return typeof d.url === 'string' && d.url.startsWith('data:') ? decode(d.url) : '';
    }));
    const cardNode = result.board.pages.flatMap((p) => p.nodes).find((n) => {
      const d = n.data as { url?: unknown };
      return typeof d.url === 'string' && decode(d.url).includes('بطاقات مراجعة');
    });
    expect(cardNode, 'flashcards node rendered').toBeDefined();
    // Text lines are separate SVG elements: join them, then every word of every card must come out whole.
    const text = decode((cardNode!.data as { url: string }).url).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    for (const word of ['البناء', 'الضوئي', 'الكلوروفيل', 'الثغور', 'الصبغة', 'الخضراء']) {
      expect(text, `word ${word} whole`).toContain(word);
    }
    expect(text).toContain('البناء الضوئي');
    expect(texts.filter((t) => t.includes('النبات والحيوان والفطر')).length).toBe(1);
    const rect = nodeRect(cardNode!);
    expect(rect).not.toBeNull();
    expect(rect!.x).toBeGreaterThanOrEqual(0);
    expect(rect!.x + rect!.w).toBeLessThanOrEqual(1600);
  });
});

describe('every accepted visual on every hand-written page becomes a node', () => {
  for (const file of ['hand-replies-rich.json', 'hand-replies-infog.json']) {
    const data = load(file);
    for (const key of Object.keys(data)) {
      for (const pageNo of Object.keys(data[key].pages)) {
        it(`${file} ${key} page ${pageNo}`, () => {
          const list = accepted(data[key].pages[pageNo].actions);
          const result = run(data[key].pages[pageNo].actions);
          expect(result.skipped).toEqual([]);
          const visuals = list.filter((a) => a.type !== 'addPage');
          const nodes = result.board.pages.flatMap((p) => p.nodes);
          expect(nodes.length).toBeGreaterThanOrEqual(visuals.length);
        });
      }
    }
  }
});

const rectsOf = (page: AgentBoard['pages'][number]) => page.nodes.flatMap((n) => {
  const r = nodeRect(n);
  return r ? [{ id: n.id, group: (n.data as { groupId?: string }).groupId, r, type: n.type }] : [];
});
const hit = (a: { r: { x: number; y: number; w: number; h: number } }, b: { r: { x: number; y: number; w: number; h: number } }): boolean =>
  a.r.x < b.r.x + b.r.w && b.r.x < a.r.x + a.r.w && a.r.y < b.r.y + b.r.h && b.r.y < a.r.y + a.r.h;

describe('strict overlap on the new infographic pages (no group exemption)', () => {
  for (const file of ['hand-replies-infog.json']) {
    const data = load(file);
    for (const key of Object.keys(data)) {
      for (const pageNo of Object.keys(data[key].pages)) {
        it(`${file} ${key} page ${pageNo} has no overlapping boxes`, () => {
          const result = run(data[key].pages[pageNo].actions);
          for (const page of result.board.pages) {
            const list = rectsOf(page);
            const lines = list.map((x) => `${x.type} ${JSON.stringify(x.r)} g=${x.group ? 'y' : 'n'}`);
            const clashes: string[] = [];
            for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
              if (hit(list[i], list[j])) clashes.push(`${i}:${list[i].type}/${j}:${list[j].type}`);
            }
            if (clashes.length) console.log('CLASH', file, key, pageNo, page.name, clashes.join(' '), lines.join(' | '));
            expect(clashes, `${key} page ${pageNo}`).toEqual([]);
          }
        });
      }
    }
  }
});
