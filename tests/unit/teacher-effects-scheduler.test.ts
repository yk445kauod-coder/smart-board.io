import { describe, expect, it, vi } from 'vitest';
import { createEffectsScheduler, withTargets } from '../../services/ai/teacherAgent/effectsScheduler';
import { createFxBus } from '../../services/ai/teacherAgent/agentFx';

function clock() {
  let next = 1;
  const timers = new Map<number, () => void>();
  return {
    timers,
    setTimer: (fn: () => void) => { const id = next++; timers.set(id, fn); return id; },
    clearTimer: (id: unknown) => { timers.delete(id as number); },
    fire: () => { const all = [...timers.values()]; timers.clear(); all.forEach((f) => f()); },
  };
}

const beat = (kind: string, target?: string) => ({ effects: [{ kind, target }] }) as never;

describe('one effects scheduler per turn', () => {
  it('runs the camera at once and waits for the settle time before motions and beats', () => {
    const t = clock();
    const camera = vi.fn(() => null);
    const motions = vi.fn(() => () => {});
    const s = createEffectsScheduler({ bus: createFxBus(), reduced: () => false, setTimer: t.setTimer, clearTimer: t.clearTimer });
    s.play({ camera, motions, beats: [beat('pulse', 'a')] }, ['a']);
    expect(camera).toHaveBeenCalledTimes(1);
    expect(motions).not.toHaveBeenCalled();
    t.fire();
    expect(motions).toHaveBeenCalledTimes(1);
  });

  it('reads reduced motion once per turn and hands the same answer to every channel', () => {
    const t = clock();
    const reduced = vi.fn(() => true);
    const seen: boolean[] = [];
    const s = createEffectsScheduler({ bus: createFxBus(), reduced, setTimer: t.setTimer, clearTimer: t.clearTimer });
    s.play({ camera: (r) => { seen.push(r); return null; }, motions: (r) => { seen.push(r); return null; } }, []);
    t.fire();
    expect(reduced).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([true, true]);
  });

  it('a new turn cancels the last turn and its pending timer', () => {
    const t = clock();
    const stop = vi.fn();
    const s = createEffectsScheduler({ bus: createFxBus(), reduced: () => false, setTimer: t.setTimer, clearTimer: t.clearTimer });
    s.play({ motions: () => stop }, []);
    t.fire();
    const late = vi.fn(() => () => {});
    s.play({ motions: late }, []);
    s.play({ motions: () => null }, []);
    expect(stop).toHaveBeenCalledTimes(1);
    t.fire();
    expect(late).not.toHaveBeenCalled();
  });

  it('drops zoom callouts while the camera tour owns the zoom', () => {
    const t = clock();
    const s = createEffectsScheduler({ bus: createFxBus(), reduced: () => false, setTimer: t.setTimer, clearTimer: t.clearTimer });
    const scheduled: unknown[] = [];
    s.play({ camera: () => null, beats: [{ effects: [{ kind: 'zoomCallout', target: 'a' }, { kind: 'pulse', target: 'a' }] }] as never }, ['a']);
    t.fire();
    scheduled.push(...t.timers.values());
    expect(scheduled.length).toBe(0);
  });

  it('gives effects with no target the new elements of the turn in order', () => {
    const out = withTargets([{ effects: [{ kind: 'pulse' }, { kind: 'pulse', target: 'x' }, { kind: 'pulse' }] }] as never, ['n1', 'n2']);
    const targets = (out[0] as { effects: Array<{ target?: string }> }).effects.map((e) => e.target);
    expect(targets).toEqual(['n1', 'x', 'n2']);
  });
});
