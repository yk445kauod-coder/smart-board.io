import { describe, expect, it } from 'vitest';
import { normalizeAction } from '../../services/ai/teacherAgent/normalize';
import { AgentAction } from '../../services/ai/teacherAgent/schema';

describe('model3d near-miss normalisation', () => {
  it('maps common spellings of the model action onto model3d', () => {
    for (const type of ['model3d', 'model_3d', 'model', '3d model', 'threed_model']) {
      const out = normalizeAction({ type, model: 'cell', labels: true }) as Record<string, unknown>;
      expect(out.type).toBe('model3d');
      expect(out.model).toBe('cell');
    }
  });

  it('a normalised model action passes the agent schema', () => {
    const out = normalizeAction({ type: 'model', model: 'cell', region: 'right' });
    const parsed = AgentAction.safeParse(out);
    expect(parsed.success).toBe(true);
  });
});
