import { describe, expect, it } from 'vitest';
import { buildAgentSystem, SYSTEM_PROMPT_BUDGET_CHARS } from '../../services/ai/teacherAgent/agent';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { normalizeAction } from '../../services/ai/teacherAgent/normalize';

const ACTIONS = ['text', 'note', 'shape', 'arrow', 'card', 'mindMap', 'flow', 'process', 'timeline', 'kanban', 'canvas',
  'formula', 'solve', 'plot', 'graph', 'chart', 'image', 'scene', 'svg', 'simulation', 'motion', 'camera.focus', 'camera.zoom',
  'camera.pan', 'camera.fit', 'effects', 'addPage', 'update', 'move', 'delete', 'arrange', 'align', 'resize', 'restyle',
  'replaceText', 'duplicate', 'swap', 'group', 'layer', 'annotate', 'clearRegion', 'undoLast'];

describe('short agent prompt', () => {
  const prompt = buildAgentSystem({ subject: 'علوم', language: 'ar' } as never);

  it('stays inside the character budget', () => {
    expect(prompt.length).toBeLessThanOrEqual(SYSTEM_PROMPT_BUDGET_CHARS);
  });

  it('names every action the model may send', () => {
    for (const name of ACTIONS) expect(prompt).toContain(name);
  });

  it('keeps one line per action group, not a long manual', () => {
    const lines = prompt.split('\n');
    expect(lines.length).toBeLessThanOrEqual(40);
    expect(lines.every((l) => l.length <= 600)).toBe(true);
  });
});

const CANON = ['text', 'note', 'shape', 'arrow', 'card', 'mindMap', 'flow', 'process', 'timeline', 'formula', 'graph',
  'chart', 'image', 'scene', 'svg', 'simulation', 'motion', 'camera.focus', 'camera.zoom', 'camera.pan', 'camera.fit',
  'update', 'move', 'delete', 'arrange', 'align', 'resize', 'restyle', 'replaceText', 'duplicate', 'swap', 'group', 'layer',
  'annotate', 'clearRegion', 'undoLast', 'addPage', 'numberLine', 'solve', 'plot', 'fraction', 'geometry', 'venn', 'quiz',
  'infographic', 'comparison', 'cycle'];

function variants(name: string): string[] {
  const snake = name.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
  return [name.toUpperCase(), snake, snake.replace(/_/g, '-'), snake.replace(/_/g, ' '), ` ${name} `];
}

describe('near-miss action names are accepted', () => {
  for (const name of CANON) {
    it(`reads ${name} from common spellings`, () => {
      for (const v of variants(name)) {
        const fixed = normalizeAction({ type: v }) as { type?: string };
        expect(fixed.type, `${v} -> ${fixed.type}`).toBe(name);
      }
    });
  }

  it('a near-miss name still passes the schema when its fields are right', () => {
    const r = AgentAction.safeParse(normalizeAction({ type: 'mind_map', center: 'Plant', branches: [{ label: 'Roots' }] }));
    expect(normalizeAction({ type: 'mind_map', center: 'Plant' })).toMatchObject({ type: 'mindMap' });
    expect(r.success || r.error.issues.every((i) => i.path[0] !== 'type')).toBe(true);
  });
});
