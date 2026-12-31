import { describe, expect, it } from 'vitest';
import { normaliseVisualFirst } from '../../services/ai/teacherAgent/visualFirst';
import type { AgentAction } from '../../services/ai/teacherAgent/schema';

const asRec = (a: AgentAction) => a as unknown as Record<string, unknown>;

describe('card killer: boxed cards become visual blocks', () => {
  it('a bullets card becomes a mind map with at most five labelled branches and a free title', () => {
    const card = { type: 'card', kind: 'bullets', title: 'أنواع النباتات', items: ['جذر', 'ساق', 'ورقة', 'زهرة', 'ثمرة', 'بذرة'] } as unknown as AgentAction;
    const out = normaliseVisualFirst([card], true);
    expect(out.some((a) => a.type === 'card')).toBe(false);
    const map = out.find((a) => a.type === 'mindMap');
    expect(map).toBeDefined();
    expect(asRec(map as AgentAction).branches as unknown[]).toHaveLength(5);
    const title = out.find((a) => a.type === 'text' && asRec(a).text === 'أنواع النباتات');
    expect(title && asRec(title).fontSize).toBe(44);
  });

  it('a steps card becomes a process', () => {
    const card = { type: 'card', kind: 'steps', title: 'خطوات', items: ['الضوء', 'الماء', 'الهواء'] } as unknown as AgentAction;
    const out = normaliseVisualFirst([card], true);
    expect(out.some((a) => a.type === 'process')).toBe(true);
    expect(out.some((a) => a.type === 'card')).toBe(false);
  });

  it('a body-only card is free text, not a bordered box', () => {
    const card = { type: 'card', kind: 'text', title: 'تعريف', body: 'البناء الضوئي عملية تحويل الضوء إلى طاقة كيميائية' } as unknown as AgentAction;
    const out = normaliseVisualFirst([card], true);
    expect(out.some((a) => a.type === 'card')).toBe(false);
    expect(out.filter((a) => a.type === 'text').length).toBeGreaterThanOrEqual(1);
  });
});
