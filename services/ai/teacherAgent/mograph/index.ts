/**
 * Entry point for the motion graphics engine. Turns an action from the agent
 * (a preset name with params, a raw spec, or free text) into a normalised spec,
 * and builds overlay specs that animate existing board elements.
 */
import { LIMITS, normalizeSpec, type MotionSpec } from './spec';
import { presetByName, presetRaw, pickPresetFromText } from './presets';

export type { MotionSpec } from './spec';
export { PRESET_NAMES } from './presets';

export interface MotionInput {
  preset?: string;
  params?: Record<string, unknown>;
  spec?: unknown;
  text?: string;
}

export interface BuiltMotion {
  spec: MotionSpec;
  warnings: string[];
  preset: string | null;
}

/** A raw spec wins when it is usable. Otherwise a preset is expanded (exact name, then keywords, then concept_reveal). */
export function buildMotion(input: MotionInput): BuiltMotion | null {
  if (input.spec && typeof input.spec === 'object') {
    const fromSpec = normalizeSpec(input.spec);
    if (fromSpec) return { spec: fromSpec.spec, warnings: fromSpec.warnings, preset: null };
  }
  const name = presetByName(input.preset ?? '') ?? pickPresetFromText(input.text ?? '') ?? 'concept_reveal';
  const fromPreset = normalizeSpec(presetRaw(name, input.params ?? {}));
  if (!fromPreset) return null;
  return { spec: fromPreset.spec, warnings: fromPreset.warnings, preset: name };
}

/** Overlay spec: one short effect per existing board element, all starting together. */
export function buildOverlay(ids: string[], effect: string): BuiltMotion | null {
  const targets = ids.filter((id) => typeof id === 'string' && id.length > 0).slice(0, LIMITS.targets);
  if (targets.length === 0) return null;
  const layers = targets.map((target, i) => ({
    kind: 'overlay',
    id: `ov${i + 1}`,
    target,
    effect,
    at: 0,
    dur: 700,
  }));
  const parsed = normalizeSpec({ duration: 900, layers });
  if (!parsed) return null;
  return { spec: parsed.spec, warnings: parsed.warnings, preset: null };
}
