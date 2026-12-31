import { describe, expect, it } from 'vitest';
import { overlayEffectFor, planMotion } from '../../services/ai/teacherAgent/mograph/motion';

describe('motion near-miss names', () => {
  it('maps plural and loose spellings to the right overlay effect', () => {
    expect(overlayEffectFor('callouts')).toBe('pop');
    expect(overlayEffectFor('Highlights')).toBe('sweep');
    expect(overlayEffectFor('shakes')).toBe('shake');
    expect(overlayEffectFor('drawn')).toBe('draw');
  });

  it('keeps unknown names out of the overlay map', () => {
    expect(overlayEffectFor('banana')).toBeUndefined();
  });

  it('runs a highlight sweep on a target', () => {
    const plan = planMotion({ target: 'n1', preset: 'highlights' });
    expect(plan.mode).toBe('overlay');
    if (plan.mode !== 'overlay') return;
    const layer = plan.spec.layers[0] as { kind: string; effect?: string };
    expect(layer.effect).toBe('sweep');
  });

  it('a near-miss stage name draws the stage preset', () => {
    const plan = planMotion({ preset: 'intro title', text: 'الكسور' });
    expect(plan.mode).toBe('stage');
  });
});
