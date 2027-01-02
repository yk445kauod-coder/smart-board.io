import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { normalizeAction, normalizeEnvelope } from '../../services/ai/teacherAgent/normalize';
import { normaliseVisualFirst } from '../../services/ai/teacherAgent/visualFirst';
import { fallbackSceneAction } from '../../services/ai/teacherAgent/scenes/chooser';
import { ARC_PROMPT_LINE, arcLint, arcStage, looseSentencesToMap, orderByArc, pagesOf, upgradePlainCards } from '../../services/ai/teacherAgent/lessonArc';

const A = (x: Record<string, unknown>) => x as unknown as AgentAction;
const kindOf = (a: AgentAction) => {
  const o = a as unknown as Record<string, unknown>;
  return a.type === 'card' ? `card:${o.kind}` : a.type === 'text' && o.region === 'below' ? 'takeaway' : a.type;
};

describe('lesson arc ordering', () => {
  it('puts a page in hook, concept, process, example, check, recap order', () => {
    const page = [
      A({ type: 'card', kind: 'summary', body: 'Plants make food from light.' }),
      A({ type: 'quiz', question: 'Q?', choices: ['a', 'b'], answer: 0 }),
      A({ type: 'formula', tex: 'x^2' }),
      A({ type: 'process', steps: ['one', 'two'] }),
      A({ type: 'scene', scene: 'plant' }),
      A({ type: 'card', kind: 'concept', title: 'Idea', body: 'A short idea.' }),
    ];
    const order = orderByArc(page).map(kindOf);
    expect(order).toEqual(['scene', 'card:concept', 'process', 'formula', 'quiz', 'card:summary']);
  });

  it('keeps a page-header action first and never mixes two pages', () => {
    const out = orderByArc([
      A({ type: 'addPage', title: 'P1' }),
      A({ type: 'quiz', question: 'Q', choices: ['a'], answer: 0 }),
      A({ type: 'scene', scene: 'plant' }),
      A({ type: 'addPage', title: 'P2' }),
      A({ type: 'process', steps: ['x'] }),
      A({ type: 'scene', scene: 'cell' }),
    ]).map(kindOf);
    expect(out).toEqual(['addPage', 'scene', 'quiz', 'addPage', 'scene', 'process']);
  });

  it('a question text counts as the hook, and an unknown kind keeps its place', () => {
    expect(arcStage(A({ type: 'text', text: 'ما هو البناء الضوئي؟' }), false)).toBe('hook');
    expect(arcStage(A({ type: 'camera.focus', id: 'x' }), false)).toBeNull();
  });
});

describe('anti-sterile lint', () => {
  it('fails a page that is only sentence cards', () => {
    const [page] = arcLint([
      A({ type: 'card', kind: 'concept', body: 'The cell has a wall and a membrane.' }),
      A({ type: 'card', kind: 'definition', body: 'A cell is the unit of life.' }),
    ]);
    expect(page.pictures).toBe(0);
    expect(page.pass).toBe(false);
  });

  it('passes a page with a picture and a short label', () => {
    const [page] = arcLint([A({ type: 'scene', scene: 'plant' }), A({ type: 'text', text: 'Leaf' })]);
    expect(page.pass).toBe(true);
  });

  it('upgrades a three-sentence explanation card into a process', () => {
    const out = upgradePlainCards([A({ type: 'card', kind: 'concept', title: 'Steps', body: 'First the leaf takes light. Then water rises. Last the sugar moves out.' })]);
    expect(out.map((a) => a.type)).toEqual(['text', 'process']);
  });

  it('counts an unlabelled circle as plain', () => {
    const [page] = arcLint([A({ type: 'shape', shape: 'ellipse' }), A({ type: 'scene', scene: 'plant' })]);
    expect(page.plain).toBe(1);
  });
});

const DIR = join(__dirname, '..', 'fixtures', 'teacher-live');

/** Actions of every saved real reply that carries an action list. */
function savedActions(): AgentAction[][] {
  const out: AgentAction[][] = [];
  for (const file of readdirSync(DIR)) {
    const raw = readFileSync(join(DIR, file), 'utf8');
    const texts: string[] = file.endsWith('.jsonl')
      ? raw.split('\n').filter(Boolean).map((line) => String((JSON.parse(line) as { text?: string }).text ?? ''))
      : [String((JSON.parse(raw) as { text?: string }).text ?? '')];
    for (const text of texts) {
      const s = text.indexOf('{');
      const e = text.lastIndexOf('}');
      if (s < 0 || e < s) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(text.slice(s, e + 1));
      } catch {
        continue;
      }
      const list = (normalizeEnvelope(parsed) as { actions?: unknown }).actions;
      if (!Array.isArray(list)) continue;
      const actions = list.map((x) => AgentAction.safeParse(normalizeAction(x))).flatMap((p) => (p.success ? [p.data] : []));
      if (actions.length) out.push(actions);
    }
  }
  return out;
}

describe('saved real replies pass the arc and the lint', () => {
  const replies = savedActions();

  it('finds the saved replies', () => {
    expect(replies.length).toBeGreaterThanOrEqual(1);
  });

  for (const isAr of [true, false]) {
    it(`every page has a picture and little plain text (${isAr ? 'ar' : 'en'} path)`, () => {
      for (const reply of replies) {
        const shaped = orderByArc(looseSentencesToMap(upgradePlainCards(normaliseVisualFirst(reply, isAr)), isAr));
        const withPicture = fallbackSceneAction(shaped, '', isAr, true);
        for (const [i, page] of arcLint(withPicture).entries()) {
          const kinds = pagesOf(withPicture)[i].map(kindOf).join(' | ');
          expect(page, `${JSON.stringify(page)} :: ${kinds}`).toMatchObject({ pass: true });
        }
        expect(pagesOf(withPicture).length).toBeGreaterThanOrEqual(1);
      }
    });
  }

  it('the prompt line names every arc stage', () => {
    for (const stage of ['hook', 'concept', 'process', 'worked example', 'check', 'recap']) {
      expect(ARC_PROMPT_LINE).toContain(stage);
    }
    expect(ARC_PROMPT_LINE.length).toBeLessThanOrEqual(600);
  });
});
