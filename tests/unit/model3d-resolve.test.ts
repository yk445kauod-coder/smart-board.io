import { describe, expect, it } from 'vitest';
import { resolveModel, MODELS, modelPromptLine } from '../../services/ai/teacherAgent/model3d';
import { buildScene, frameCamera } from '../../services/ai/teacherAgent/model3d/models';
import { renderFrame } from '../../services/ai/teacherAgent/model3d/raster';

describe('model3d agent resolution', () => {
  it('finds models from Arabic keywords', () => {
    expect(resolveModel(undefined, 'الخلية')?.id).toBe('cell.animal');
    expect(resolveModel(undefined, 'ارسم مكعب')?.id).toBe('cube');
    expect(resolveModel(undefined, 'جزيء الماء')?.id).toBe('molecule.water');
    expect(resolveModel(undefined, 'النظام الشمسي')?.id).toBe('solar.system');
  });

  it('tolerates case, spacing and small typos', () => {
    expect(resolveModel('Cube')?.id).toBe('cube');
    expect(resolveModel('cubee')?.id).toBe('cube');
    expect(resolveModel('Solar System')?.id).toBe('solar.system');
    expect(resolveModel('methan')?.id).toBe('molecule.methane');
  });

  it('uses the description when the id is unknown', () => {
    expect(resolveModel('shape_xyz', 'show a DNA helix')?.id).toBe('dna.helix');
  });

  it('returns undefined for nothing useful', () => {
    expect(resolveModel(undefined, undefined)).toBeUndefined();
    expect(resolveModel('zzzzqqqq', 'مكتب')).toBeUndefined();
  });

  it('keeps the prompt line short', () => {
    expect(modelPromptLine().length).toBeLessThan(2000);
  });
});

describe('model3d every model draws', () => {
  it.each(MODELS.map((m) => [m.id] as const))('%s renders visible pixels', (id) => {
    const def = MODELS.find((m) => m.id === id)!;
    const scene = buildScene(def, null, 0.25);
    const r = renderFrame(scene, { width: 96, height: 72, ss: 1, camera: frameCamera(def, null, 0, 8) });
    expect(r.rgba.length).toBe(96 * 72 * 4);
    let ink = 0;
    for (let i = 0; i < r.rgba.length; i += 4) if (r.rgba[i] < 240 || r.rgba[i + 1] < 240 || r.rgba[i + 2] < 240) ink++;
    expect(ink).toBeGreaterThan(40);
  });
});
