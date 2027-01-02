/**
 * One scheduler for everything the AI Teacher plays over the board in one turn:
 * the camera tour (motion engine), the effects beats (agent effects bus) and the
 * mograph motion requests. Starting a new turn cancels the last one, so two channels
 * never run on the same page at once, and the reduced-motion answer is read once per turn
 * and handed to every channel.
 */
import { agentFx, reduceMotion, scheduleBeats, type FxBeat, type FxBus, type FxEffect } from './agentFx';

export type Cancel = () => void;

/** A channel starts its motion and returns how to stop it (or null when it had nothing to play). */
export interface TurnEffects {
  camera?: (reduced: boolean) => Cancel | null;
  beats?: FxBeat[];
  motions?: (reduced: boolean) => Cancel | null;
}

export interface EffectsSchedulerDeps {
  bus?: FxBus;
  /** The one reduced-motion check. Read once per turn. */
  reduced: () => boolean;
  /** Short wait so React can paint new elements before effects look for them. */
  settleMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export interface EffectsScheduler {
  play: (turn: TurnEffects, targets: string[]) => void;
  cancel: () => void;
}

/** Effects that point at the same place a camera tour already frames; dropped while a tour runs. */
const CAMERA_OWNS: ReadonlySet<FxEffect['kind']> = new Set<FxEffect['kind']>(['zoomCallout']);

/** Gives effects with no element of their own the new elements of this turn, in order. */
export function withTargets(beats: FxBeat[], targets: string[]): FxBeat[] {
  let k = 0;
  return beats.map((beat) => ({
    ...beat,
    effects: beat.effects.map((e) => (e.target || e.rect || targets.length === 0 ? e : { ...e, target: targets[k++ % targets.length] })),
  }));
}

export function createEffectsScheduler(deps: EffectsSchedulerDeps): EffectsScheduler {
  const bus = deps.bus ?? agentFx;
  const settleMs = deps.settleMs ?? 160;
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let active: Array<() => void> = [];
  let settle: unknown = null;

  const cancel = (): void => {
    if (settle !== null) clearTimer(settle);
    settle = null;
    for (const stop of active) stop();
    active = [];
  };

  return {
    cancel,
    play(turn, targets) {
      cancel();
      const reduced = deps.reduced();
      const stops: Array<() => void> = [];
      const camera = turn.camera?.(reduced) ?? null;
      if (camera) stops.push(camera);
      const beats = (turn.beats ?? []).map((beat) => (camera
        ? { ...beat, effects: beat.effects.filter((e) => !CAMERA_OWNS.has(e.kind)) }
        : beat));
      const hasBeats = beats.some((b) => b.effects.length > 0);
      active = stops;
      // Mograph motions and effects beats start together, after a short wait so React paints the new elements.
      if (turn.motions || hasBeats) {
        settle = setTimer(() => {
          settle = null;
          const motions = turn.motions?.(reduced) ?? null;
          if (motions) stops.push(motions);
          if (hasBeats) stops.push(scheduleBeats(withTargets(beats, targets), { reducedMotion: reduced, bus }));
        }, settleMs);
      }
    },
  };
}
