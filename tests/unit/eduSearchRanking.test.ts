import { describe, expect, it } from 'vitest';
import { searchModels } from '../../services/ai/teacherAgent/model3d/library/search';

/** Top-1 expectations for education models: exact topical match first, generic words get a sensible default. */
const CASES: [string, string][] = [
  ['cell', 'cell.animal'],
  ['plant cell', 'cell.plant'],
  ['خلية نباتية', 'cell.plant'],
  ['ذرة', 'atom.H'],
  ['atom', 'atom.H'],
  ['hydrogen', 'atom.H'],
  ['carbon', 'atom.C'],
  ['كربون', 'atom.C'],
  ['oxygen', 'atom.O'],
  ['water', 'molecule.water'],
  ['ماء', 'molecule.water'],
  ['H2O', 'molecule.water'],
  ['hydrogen peroxide', 'molecule.h2o2'],
  ['solar system', 'solar.system'],
  ['المجموعة الشمسية', 'solar.system'],
  ['planet', 'solar.system'],
  ['كوكب', 'solar.system'],
  ['earth', 'earth.tilt'],
  ['Earth layers', 'earth.layers'],
  ['heart', 'heart.human'],
  ['قلب', 'heart.human'],
  ['moon phases', 'moon.phases'],
  ['DNA', 'dna.helix'],
  ['glucose', 'molecule.glucose'],
  ['blood', 'blood.cells'],
  ['الدم', 'blood.cells'],
  ['virus', 'virus.spike'],
  ['فيروس', 'virus.spike'],
  ['magnet', 'magnet.field'],
  ['flower', 'plant.flower'],
  ['tetrahedron', 'solid.tetrahedron'],
  ['ethanol', 'molecule.ethanol'],
];

describe('education model search ranking', () => {
  it.each(CASES)('"%s" returns %s first', (query, id) => {
    expect(searchModels(query, 3)[0]?.model.id).toBe(id);
  });

  it('ranks the exact whole-name hit above a single shared word', () => {
    const hits = searchModels('cell', 5).map((h) => h.model.id);
    expect(hits.indexOf('blood.cells')).toBeGreaterThan(hits.indexOf('cell.animal'));
  });
});
