import { describe, expect, it } from 'vitest';
import { MAX_PRIMITIVES, primitivesToScene, validatePrimitives } from '../../services/ai/teacherAgent/model3d/dsl';
import { resolveModel, modelPromptLine, MODEL_IDS } from '../../services/ai/teacherAgent/model3d';

const good = { shape: 'cube', position: [0, 0, 0], scale: [1, 1, 1], color: '#3366ff', part: 'block' };

describe('primitives DSL', () => {
  it('keeps a valid list', () => {
    const r = validatePrimitives([good, { shape: 'sphere', color: '#ff0000', part: 'ball' }]);
    expect(r.ok).toBe(true);
    expect(r.primitives).toHaveLength(2);
    expect(r.dropped).toBe(0);
  });

  it('drops bad items one by one and keeps the rest', () => {
    const r = validatePrimitives([good, { shape: 'banana' }, { ...good, color: 'red' }, { ...good, position: [99, 0, 0] }]);
    expect(r.primitives).toHaveLength(1);
    expect(r.dropped).toBe(3);
    expect(r.reasons.length).toBeGreaterThan(0);
  });

  it('caps the number of primitives', () => {
    const many = Array.from({ length: MAX_PRIMITIVES + 5 }, (_, i) => ({ ...good, part: `p${i}` }));
    const r = validatePrimitives(many);
    expect(r.primitives.length).toBeLessThanOrEqual(MAX_PRIMITIVES);
  });

  it('rejects a non-list input without throwing', () => {
    const r = validatePrimitives('nope');
    expect(r.ok).toBe(false);
    expect(r.primitives).toEqual([]);
  });

  it('turns clean primitives into a scene', () => {
    const r = validatePrimitives([good]);
    const scene = primitivesToScene(r.primitives);
    expect(scene.objects.length).toBeGreaterThan(0);
  });
});

describe('model lookup', () => {
  it('resolves exact ids and keywords', () => {
    expect(resolveModel('cube')?.id).toBe('cube');
    expect(resolveModel('الخلية')?.id).toBe('cell.animal');
    expect(resolveModel(undefined, 'مكعب')?.id).toBe('cube');
    expect(resolveModel(undefined, 'جزيء الماء')?.id).toBe('molecule.water');
    // The education solar system (solar.system) now owns this phrase; the legacy 'solar' model is only reached by its own id.
    expect(resolveModel(undefined, 'النظام الشمسي')?.id).toBe('solar.system');
  });

  it('tolerates a small typo', () => {
    expect(resolveModel('wter')?.id).toBe('molecule.water');
  });

  it('returns nothing for an unknown model', () => {
    expect(resolveModel('dinosaur')).toBeUndefined();
  });

  it('lists every model id in the prompt line', () => {
    const line = modelPromptLine();
    // Education ids are reached through models.search; every other id must be listed.
    const SHORT_ALIASES = ['water', 'co2', 'methane', 'atom', 'dna', 'cell', 'solar', 'earth'];
    for (const id of MODEL_IDS) if (!id.includes('.') && !SHORT_ALIASES.includes(id)) expect(line).toContain(id);
    expect(line.length).toBeLessThan(2000);
  });
});
