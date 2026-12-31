import { describe, expect, it } from 'vitest';
import { TIERS } from '../../services/ai/teacherAgent/model3d/lod';
import { frameHash } from '../../services/ai/teacherAgent/model3d/raster';
import { R3DFR_FRAMES, renderR3dfrFrames } from '../../services/ai/teacherAgent/r3dfr/frames';
import { r3dfrKey } from '../../services/ai/teacherAgent/r3dfr/cache';
import { rectOutline } from '../../services/ai/teacherAgent/r3dfr/mesh';
import { normaliseColor, normaliseDepth, normaliseMaterial, normaliseSpin, outlineForElement, specForElement, r3dfrPromptLine } from '../../services/ai/teacherAgent/r3dfr';
import type { R3dfrSpec } from '../../services/ai/teacherAgent/r3dfr/frames';

const tiny = { ...TIERS.low, width: 48, height: 48 };
const base: R3dfrSpec = { points: rectOutline(2, 1, 0.2), depth: 0.12, material: 'plastic', color: '#0f766e' };

describe('r3Dfr frames', () => {
  it('renders 24 frames at the tier size', () => {
    const frames = renderR3dfrFrames(base, tiny);
    expect(frames.length).toBe(R3DFR_FRAMES);
    for (const f of frames) expect(f.length).toBe(48 * 48 * 4);
  });

  it('is deterministic for the same element', () => {
    const a = renderR3dfrFrames(base, tiny);
    const b = renderR3dfrFrames(base, tiny);
    expect(frameHash(a[3]!)).toBe(frameHash(b[3]!));
  });

  it('turns: a quarter turn shows a different picture', () => {
    const frames = renderR3dfrFrames(base, tiny);
    expect(frameHash(frames[0]!)).not.toBe(frameHash(frames[6]!));
  });

  it('metal and glass look different from plastic', () => {
    const plastic = renderR3dfrFrames(base, tiny)[0]!;
    const metal = renderR3dfrFrames({ ...base, material: 'metal' }, tiny)[0]!;
    expect(frameHash(plastic)).not.toBe(frameHash(metal));
  });

  it('reports progress once per frame, ending at 1', () => {
    const seen: number[] = [];
    renderR3dfrFrames(base, tiny, (p) => seen.push(p));
    expect(seen.length).toBe(R3DFR_FRAMES);
    expect(seen[seen.length - 1]).toBe(1);
  });
});

describe('r3Dfr cache key', () => {
  it('is stable for the same content and changes with depth, material or tier', () => {
    const k = r3dfrKey(base, 'low');
    expect(r3dfrKey({ ...base }, 'low')).toBe(k);
    expect(r3dfrKey({ ...base, depth: 0.2 }, 'low')).not.toBe(k);
    expect(r3dfrKey({ ...base, material: 'glass' }, 'low')).not.toBe(k);
    expect(r3dfrKey(base, 'high')).not.toBe(k);
    expect(k.startsWith('r3dfr-2|')).toBe(true);
  });
});

describe('r3Dfr options from the agent', () => {
  it('forgives near-miss material names and falls back to plastic', () => {
    expect(normaliseMaterial('metel')).toBe('metal');
    expect(normaliseMaterial('Glass')).toBe('glass');
    expect(normaliseMaterial('زجاج')).toBe('glass');
    expect(normaliseMaterial('ورق')).toBe('paper');
    expect(normaliseMaterial('banana split')).toBe('plastic');
    expect(normaliseMaterial(undefined)).toBe('plastic');
  });

  it('clamps depth to 2-60 percent and reads numeric strings', () => {
    expect(normaliseDepth(12)).toBeCloseTo(0.12, 9);
    expect(normaliseDepth('30')).toBeCloseTo(0.3, 9);
    expect(normaliseDepth(500)).toBeCloseTo(0.6, 9);
    expect(normaliseDepth(0)).toBeCloseTo(0.02, 9);
    expect(normaliseDepth('deep')).toBeCloseTo(0.12, 9);
  });

  it('reads spin as a clear yes only', () => {
    expect(normaliseSpin(true)).toBe(true);
    expect(normaliseSpin('yes')).toBe(true);
    expect(normaliseSpin('نعم')).toBe(true);
    expect(normaliseSpin('no')).toBe(false);
    expect(normaliseSpin(undefined)).toBe(false);
  });

  it('keeps only 6-digit hex colours', () => {
    expect(normaliseColor('#AABBCC')).toBe('#aabbcc');
    expect(normaliseColor('red')).toBe('#0F766E');
  });

  it('uses the hull for drawn strokes and an ellipse for circles', () => {
    const stroke = outlineForElement({ width: 100, height: 100, points: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }, { x: 25, y: 25 }] });
    expect(stroke.length).toBe(3);
    const circle = outlineForElement({ type: 'shape', width: 100, height: 100, circle: true });
    expect(circle.length).toBe(48);
  });

  it('builds a spec with rounded points and a prompt line within budget', () => {
    const spec = specForElement({ width: 200.123, height: 80, color: '#112233', material: 'metal', depth: 10 });
    expect(spec.material).toBe('metal');
    expect(spec.depth).toBeCloseTo(0.1, 9);
    expect(r3dfrPromptLine().length).toBeLessThan(220);
  });
});
