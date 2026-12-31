import { describe, expect, it } from 'vitest';
import { Timeline } from '../../services/ai/teacherAgent/mograph/timeline';
import { cubicBezier, resolveEase, spring } from '../../services/ai/teacherAgent/mograph/easing';
import { normalizeSpec } from '../../services/ai/teacherAgent/mograph/spec';
import { OVERLAY_PRESET_EFFECTS, planMotion } from '../../services/ai/teacherAgent/mograph/motion';
import { PRESET_NAMES } from '../../services/ai/teacherAgent/mograph/presets';
import { splitParts } from '../../services/ai/teacherAgent/mograph/text';
import { AgentAction } from '../../services/ai/teacherAgent/schema';

describe('motion timeline', () => {
  it('tweens a value linearly and holds the end value', () => {
    const tl = new Timeline({ duration: 1000 });
    tl.tween('box', 'x', 0, 100, 0, 1000, 'linear');
    expect(tl.value('box', 'x', 500)).toBeCloseTo(50, 1);
    expect(tl.value('box', 'x', 1000)).toBeCloseTo(100, 1);
  });

  it('staggers two tracks by their start times', () => {
    const tl = new Timeline({ duration: 1000 });
    tl.tween('a', 'x', 0, 10, 0, 500, 'linear');
    tl.tween('b', 'x', 0, 10, 200, 500, 'linear');
    expect(tl.value('b', 'x', 100)).toBeCloseTo(0, 3);
    expect(tl.value('a', 'x', 250)).toBeCloseTo(5, 1);
  });
});

describe('easing', () => {
  it('bezier and named eases start at 0 and end at 1', () => {
    const f = cubicBezier(0.2, 0, 0.2, 1);
    expect(f(0)).toBeCloseTo(0, 3);
    expect(f(1)).toBeCloseTo(1, 3);
    expect(resolveEase('outCubic')(1)).toBeCloseTo(1, 3);
  });

  it('spring settles near its target', () => {
    expect(spring()(1)).toBeGreaterThan(0.98);
  });
});

describe('motion planner', () => {
  it('staggers overlay targets and keeps the order', () => {
    const plan = planMotion({ targets: ['n1', 'n2', 'n3'], preset: 'pop', stagger: 150, duration: 600 });
    expect(plan.mode).toBe('overlay');
    if (plan.mode !== 'overlay') return;
    expect(plan.targets).toEqual(['n1', 'n2', 'n3']);
    expect(plan.spec.layers.map((l) => (l as { at: number }).at)).toEqual([0, 150, 300]);
  });

  it('maps reveal and draw presets to overlay effects', () => {
    const reveal = planMotion({ target: 'n1', preset: 'reveal' });
    expect(reveal.mode).toBe('overlay');
    if (reveal.mode === 'overlay') expect((reveal.spec.layers[0] as { effect: string }).effect).toBe('reveal');
    expect(OVERLAY_PRESET_EFFECTS.arrow).toBe('draw');
  });

  it('draws stage presets over a region and rejects empty requests', () => {
    expect(planMotion({ preset: 'counter', value: 1200, text: 'الطلاب' }).mode).toBe('stage');
    expect(planMotion({ region: 'center', preset: 'intro_title', text: 'مقدمة' }).mode).toBe('stage');
    expect(planMotion({}).mode).toBe('none');
    expect(PRESET_NAMES).toContain('counter');
  });

  it('clamps loose numbers instead of failing', () => {
    const plan = planMotion({ target: 'n1', preset: 'pop', duration: 999999, delay: -5 });
    expect(plan.mode).toBe('overlay');
    if (plan.mode === 'overlay') expect(plan.spec.duration).toBeLessThanOrEqual(20000);
  });

  it('normalises an overlay draw layer from a raw spec', () => {
    const parsed = normalizeSpec({ duration: 1000, layers: [{ kind: 'overlay', target: 'a1', effect: 'draw', at: 0, dur: 500 }] });
    expect(parsed).not.toBeNull();
    expect((parsed?.spec.layers[0] as { effect: string }).effect).toBe('draw');
  });
});

describe('kinetic Arabic text', () => {
  it('animates whole Arabic words, never single letters', () => {
    const parts = splitParts('مرحبا بالجميع', 'slide').filter((p) => p.animate);
    expect(parts.map((p) => p.text)).toEqual(['مرحبا', 'بالجميع']);
  });
});

describe('motion agent action', () => {
  it('accepts a staggered motion over several targets', () => {
    const r = AgentAction.safeParse({ type: 'motion', targets: ['n1', 'n2'], preset: 'pop', stagger: 120 });
    expect(r.success).toBe(true);
  });

  it('accepts out-of-range numbers, which the planner clamps', () => {
    const r = AgentAction.safeParse({ type: 'motion', target: 'n1', duration: 99999 });
    expect(r.success).toBe(true);
  });
});
