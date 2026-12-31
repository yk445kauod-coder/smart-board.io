/**
 * Lesson replay: the current page's cards in card order, split into beats, become one shot
 * list. Cinematic mode frames each beat (push-ins, pans, pull-backs); Full slide keeps the wide
 * shot and walks the pointer over the cards. Each beat holds a little longer for a title or summary.
 */
import type { CameraStep, ScreenSize, Viewport } from '../camera';
import type { Rect } from '../layout';
import { deriveBeats, type BeatItem, type BeatKind } from './beats';
import { wideFrame, type Insets } from './framing';
import { MOVE_MS, planTour, type Shot } from './shots';

export const BEAT_HOLD_MS: Record<BeatKind, number> = { title: 1400, concept: 500, example: 600, diagram: 800, summary: 1600 };
export const FULL_CARD_HOLD_MS = 700;

export interface ReplayInput {
  items: BeatItem[];
  start: Viewport;
  screen: ScreenSize;
  insets: Insets;
  cinematic: boolean;
  reduced: boolean;
}

export interface ReplayPlan {
  shots: Shot[];
  /** Beat index of each shot. */
  shotBeat: number[];
  /** Card id each shot lands on (null for pull-backs). */
  shotId: Array<string | null>;
  beatIds: string[][];
  beatKinds: BeatKind[];
  /** Tour-milliseconds (speed 1) where each beat starts, and how long it lasts. */
  beatStart: number[];
  beatMs: number[];
  totalMs: number;
}

const centre = (r: Rect): { x: number; y: number } => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

function idAt(p: { x: number; y: number }, items: BeatItem[]): string | null {
  const hit = items.find((it) => {
    const c = centre(it.rect);
    return Math.abs(c.x - p.x) < 0.5 && Math.abs(c.y - p.y) < 0.5;
  });
  return hit ? hit.id : null;
}

export function planReplay(input: ReplayInput): ReplayPlan {
  const { screen, insets, reduced } = input;
  const mv = (ms: number): number => (reduced ? 0 : ms);
  const wide = wideFrame(screen, insets);
  const beats = deriveBeats(input.items);
  const plan: ReplayPlan = { shots: [], shotBeat: [], shotId: [], beatIds: [], beatKinds: [], beatStart: [], beatMs: [], totalMs: 0 };
  let view = input.start;
  let clock = 0;

  beats.forEach((beat, b) => {
    let shots: Shot[];
    if (input.cinematic) {
      shots = planTour({ steps: beat.steps, start: view, screen, insets, establish: b === 0, cinematic: true, reduced });
    } else {
      const frames = beat.steps.filter((s): s is Extract<CameraStep, { kind: 'frame' }> => s.kind === 'frame');
      shots = frames.map((s) => ({ kind: 'establish' as const, view: wide, moveMs: 0, holdMs: FULL_CARD_HOLD_MS, ease: 'inOut' as const, focus: centre(s.rect) }));
      if (b === 0 && shots.length > 0) shots[0] = { ...shots[0], moveMs: mv(MOVE_MS.establish) };
    }
    if (shots.length === 0) {
      shots = [{ kind: 'establish', view, moveMs: 0, holdMs: 0, ease: 'inOut', focus: null }];
    }
    const last = shots[shots.length - 1];
    shots[shots.length - 1] = { ...last, holdMs: last.holdMs + BEAT_HOLD_MS[beat.kind] };

    const beatStart = clock;
    let beatMs = 0;
    for (const shot of shots) {
      plan.shots.push(shot);
      plan.shotBeat.push(b);
      plan.shotId.push(shot.focus ? idAt(shot.focus, input.items) : null);
      beatMs += shot.moveMs + shot.holdMs;
    }
    plan.beatIds.push(beat.ids);
    plan.beatKinds.push(beat.kind);
    plan.beatStart.push(beatStart);
    plan.beatMs.push(beatMs);
    clock += beatMs;
    view = shots[shots.length - 1].view;
  });

  plan.totalMs = clock;
  return plan;
}
