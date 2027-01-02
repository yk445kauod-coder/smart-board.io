import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { EDU_MODELS } from '../../services/ai/teacherAgent/model3d/edu/index';
import { getModel, MODELS } from '../../services/ai/teacherAgent/model3d/models';
import { resolveModel } from '../../services/ai/teacherAgent/model3d/index';
import { searchModels } from '../../services/ai/teacherAgent/model3d/library/search';
import { libraryTools } from '../../services/ai/teacherAgent/tools/libraryTools';
import { ToolRegistry } from '../../services/ai/teacherAgent/tools/registry';

const root = path.resolve(__dirname, '..', '..');
const registry = new ToolRegistry(libraryTools);
const ctx = { board: {}, models: new Map(), isAr: false } as never;

const search = (query: string, limit = 5, includeMisc = false) => {
  const r = registry.call('models.search', { query, limit, include_misc: includeMisc }, ctx);
  return r.isError ? null : (JSON.parse(r.content[0].text).data as { count: number; results: { id: string; category: string }[] });
};

describe('education models are registered', () => {
  it('every education model is in the model registry', () => {
    for (const m of EDU_MODELS) expect(getModel(m.id)?.id).toBe(m.id);
    expect(MODELS.length).toBeGreaterThanOrEqual(EDU_MODELS.length);
  });

  it('ids are unique', () => {
    const ids = EDU_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('models.search ranks education models first', () => {
  const cases: [string, string][] = [
    ['ماء', 'molecule.water'],
    ['جزيء الماء', 'molecule.water'],
    ['water molecule', 'molecule.water'],
    ['خلية', 'cell.'],
    ['cell', 'cell.'],
    ['ذرة', 'atom.'],
    ['حمض نووي', 'dna.'],
    ['DNA', 'dna.'],
    ['كوكب', 'solar.'],
  ];
  for (const [query, prefix] of cases) {
    it(`"${query}" finds ${prefix}`, () => {
      const data = search(query);
      expect(data).not.toBeNull();
      expect(data!.count).toBeGreaterThan(0);
      expect(data!.results.slice(0, 3).some((r) => r.id.startsWith(prefix))).toBe(true);
    });
  }

  it('education hits come before any library hit', () => {
    const hits = searchModels('ماء', 10, true);
    const firstLib = hits.findIndex((h) => h.kind === 'library');
    const lastEdu = hits.map((h) => h.kind).lastIndexOf('education');
    if (firstLib >= 0) expect(lastEdu).toBeLessThan(firstLib);
  });

  it('older misc library entries are left out by default', () => {
    const data = search('fox', 10);
    expect(data).not.toBeNull();
    for (const r of data!.results) expect(r.category).not.toBe('misc');
  });

  it('include_misc brings the misc entries back', () => {
    // manifest.json is an object ({ version, count, models: [...] }), not an array.
    const manifest = (JSON.parse(fs.readFileSync(path.join(root, 'services/ai/teacherAgent/model3d/library/manifest.json'), 'utf8')) as { models: { category: string }[] }).models;
    expect(manifest.length).toBeGreaterThan(0);
    expect(manifest.every((m) => m.category === 'misc')).toBe(true);
    const hits = searchModels('fox', 10, true);
    expect(hits.some((h) => h.kind === 'library')).toBe(true);
  });
});

describe('prompt resolution', () => {
  it('"water molecule" resolves to molecule.water', () => {
    expect(resolveModel('water molecule', '')?.id).toBe('molecule.water');
  });

  it('Arabic water name resolves to molecule.water', () => {
    expect(resolveModel('ماء', '')?.id).toBe('molecule.water');
  });
});

describe('model.import works on education models', () => {
  it('imports an education model without error', () => {
    const r = registry.call('model.import', { library_id: 'molecule.water' }, ctx);
    expect(r.isError).toBeFalsy();
  });
});
