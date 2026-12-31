/**
 * Planner for the agent's `motion` action. Pure (no DOM) so it can be tested.
 *
 * A motion either animates elements already on the board (overlay: pop, pulse,
 * shake, fade, reveal, draw on arrows), or draws a full preset over the board
 * (stage: kinetic title, counter, process steps...). Numbers from the model are
 * loose: they are clamped here, never rejected.
 */

import { buildMotion, type BuiltMotion } from './index';
import { LIMITS, normalizeSpec, type MotionSpec } from './spec';
import { PRESET_NAMES } from './presets';

/** Overlay presets and the effect each one uses on a board element. */
export const OVERLAY_PRESET_EFFECTS: Readonly<Record<string, string>> = {
  pop: 'pop',
  callout: 'pop',
  pulse: 'pulse',
  highlight: 'pulse',
  sweep: 'pulse',
  shake: 'shake',
  fade: 'fade',
  reveal: 'reveal',
  draw: 'draw',
  arrow: 'draw',
};

export interface MotionStep {
  target?: string;
  preset?: string;
  delay?: number;
}

export interface MotionRequest {
  target?: string;
  targets?: string[];
  region?: unknown;
  preset?: string;
  text?: string;
  value?: number;
  duration?: number;
  delay?: number;
  stagger?: number;
  sequence?: MotionStep[];
}

export type MotionPlan =
  | { mode: 'overlay'; spec: MotionSpec; warnings: string[]; targets: string[] }
  | { mode: 'stage'; spec: MotionSpec; warnings: string[]; preset: string; built: BuiltMotion }
  | { mode: 'none'; reason: string };

export const MOTION_LIMITS = { duration: [200, 4000], delay: [0, 6000], stagger: [0, 1000], step: 8 } as const;
const DEFAULT_OVERLAY_MS = 700;
const DEFAULT_STAGE_PRESET = 'concept_reveal';

const clampNum = (v: unknown, lo: number, hi: number, dflt: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt;

const cleanId = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const id = v.trim().slice(0, 64);
  return id.length > 0 ? id : null;
};

const isStagePreset = (name: string): boolean => PRESET_NAMES.includes(name);

/** Decide how a motion runs. Stage presets win; then overlay on targets; then a stage over a region. */
export function planMotion(req: MotionRequest): MotionPlan {
  const preset = typeof req.preset === 'string' ? req.preset.trim().toLowerCase() : '';
  const duration = clampNum(req.duration, MOTION_LIMITS.duration[0], MOTION_LIMITS.duration[1], DEFAULT_OVERLAY_MS);
  const delay = clampNum(req.delay, MOTION_LIMITS.delay[0], MOTION_LIMITS.delay[1], 0);
  const stagger = clampNum(req.stagger, MOTION_LIMITS.stagger[0], MOTION_LIMITS.stagger[1], 0);

  if (preset && isStagePreset(preset)) {
    return stagePlan(preset, req);
  }

  const seq = (req.sequence ?? []).slice(0, MOTION_LIMITS.step);
  const steps: Array<{ target: string; effect: string; at: number }> = [];
  if (seq.length > 0) {
    seq.forEach((s, i) => {
      const target = cleanId(s?.target);
      if (!target) return;
      const p = typeof s.preset === 'string' ? s.preset.trim().toLowerCase() : preset;
      steps.push({
        target,
        effect: OVERLAY_PRESET_EFFECTS[p] ?? OVERLAY_PRESET_EFFECTS[preset] ?? 'pop',
        at: delay + clampNum(s.delay, 0, MOTION_LIMITS.delay[1], i * stagger),
      });
    });
  } else {
    const ids = (Array.isArray(req.targets) && req.targets.length > 0 ? req.targets : [req.target])
      .map(cleanId)
      .filter((v): v is string => v !== null)
      .slice(0, LIMITS.targets);
    const effect = OVERLAY_PRESET_EFFECTS[preset] ?? 'pop';
    ids.forEach((target, i) => steps.push({ target, effect, at: delay + i * stagger }));
  }

  if (steps.length > 0) {
    const layers = steps.slice(0, LIMITS.layers).map((s, i) => ({
      kind: 'overlay',
      id: `ov${i + 1}`,
      target: s.target,
      effect: s.effect,
      at: s.at,
      dur: duration,
    }));
    const end = Math.max(...layers.map((l) => l.at + l.dur));
    const parsed = normalizeSpec({ duration: end + 100, layers });
    if (!parsed) return { mode: 'none', reason: 'overlay did not build' };
    return { mode: 'overlay', spec: parsed.spec, warnings: parsed.warnings, targets: layers.map((l) => l.target) };
  }

  if (req.region !== undefined && req.region !== null) {
    return stagePlan(DEFAULT_STAGE_PRESET, req);
  }
  return { mode: 'none', reason: 'no target or region' };
}

function stagePlan(name: string, req: MotionRequest): MotionPlan {
  const built = buildMotion({
    preset: name,
    params: {
      text: typeof req.text === 'string' ? req.text.slice(0, 200) : undefined,
      value: typeof req.value === 'number' ? req.value : undefined,
    },
  });
  if (!built) return { mode: 'none', reason: 'preset did not build' };
  return { mode: 'stage', spec: built.spec, warnings: built.warnings, preset: built.preset ?? name, built };
}
