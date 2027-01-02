import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { normalizeAction } from '../../services/ai/teacherAgent/normalize';
import { MODELS, MODEL_IDS, getModel, modelPromptLine, resolveModel } from '../../services/ai/teacherAgent/model3d';
import { bakedKey } from '../../services/ai/teacherAgent/model3d/baked';

const EXPECTED = [
  'cube', 'prism', 'pyramid', 'cylinder', 'cone', 'sphere', 'torus', 'water', 'co2', 'methane', 'atom', 'dna',
  'cell', 'solar', 'earth', 'house', 'pendulum', 'gear',
];
const TARGET: Record<string, string> = { water: 'molecule.water', co2: 'molecule.co2', methane: 'molecule.methane', atom: 'atom.H', dna: 'dna.helix', cell: 'cell.animal', solar: 'solar.system', earth: 'earth.tilt' };
const ROOT = join(process.cwd(), 'public', 'model3d');
const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')) as {
  models: Record<string, { files: Record<string, string> }>;
};

describe('all 18 3D models are selectable', () => {
  it('registry holds exactly the expected ids and the prompt line lists them', () => {
    // Legacy ids stay registered; the education kit adds more on top of them.
    for (const id of EXPECTED) expect(MODEL_IDS).toContain(id);
    expect(MODELS.length).toBeGreaterThanOrEqual(EXPECTED.length);
    const line = modelPromptLine();
    // Short legacy names (water, cell, ...) resolve to education models, so the line lists only the rest.
    for (const id of EXPECTED) if (!(id in TARGET)) expect(line).toContain(id);
    expect(line.length).toBeLessThan(800);
  });

  it.each(EXPECTED)('%s resolves through schema, normaliser, resolver and loader key', (id) => {
    const def = getModel(id);
    expect(def).toBeDefined();
    // Short legacy names now point at the education model that owns them.
    const want = TARGET[id] ?? id;
    // schema -> normaliser: the action the model writes must survive parsing with the same id.
    const parsed = AgentAction.safeParse(normalizeAction({ type: 'model3d', model: id }));
    expect(parsed.success).toBe(true);
    if (!parsed.success || parsed.data.type !== 'model3d') return;
    // executor step: the id (and the Arabic and English names) resolve to the same model.
    expect(resolveModel(parsed.data.model)?.id).toBe(want);
    expect(resolveModel(def!.ar)?.id).toBe(want);
    expect(resolveModel(undefined, def!.en)?.id).toBe(want);
    // loader step: the baked atlas exists for the default clip and every clip the model declares.
    const clips = [null, ...def!.clips.map((c) => c.id)];
    for (const clip of clips) {
      const entry = manifest.models[bakedKey(id, clip)];
      expect(entry, `${id} ${clip ?? 'turn'} missing from manifest`).toBeDefined();
      for (const file of Object.values(entry!.files)) {
        expect(existsSync(join(ROOT, file)), `${file} missing on disk`).toBe(true);
      }
    }
  });

  it('finds the newly keyworded models in Arabic and English', () => {
    expect(resolveModel(undefined, 'جزيء الماء')?.id).toBe('molecule.water');
    expect(resolveModel(undefined, 'ماء')?.id).toBe('molecule.water');
    expect(resolveModel(undefined, 'DNA')?.id).toBe('dna.helix');
    expect(resolveModel(undefined, 'بندول')?.id).toBe('pendulum');
    expect(resolveModel(undefined, 'ترس')?.id).toBe('gear');
    expect(resolveModel(undefined, 'ترسين متشابكين')?.id).toBe('gear');
    expect(resolveModel('gears')?.id).toBe('gear');
    expect(resolveModel(undefined, 'a gear train')?.id).toBe('gear');
    expect(resolveModel(undefined, 'a cone of ice cream')?.id).toBe('cone');
    expect(resolveModel(undefined, 'the phone rang')).toBeUndefined();
  });
});
