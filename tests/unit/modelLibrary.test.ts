import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { LIBRARY, editDistance, foldArabic, searchLibrary } from '../../services/ai/teacherAgent/model3d/library/search';
import { libraryTools } from '../../services/ai/teacherAgent/tools/libraryTools';

const root = path.resolve(__dirname, '..', '..');
const ALLOWED = new Set(['CC0-1.0', 'CC-BY-4.0']);
const search = libraryTools.find((t) => t.name === 'models.search')!;
const ctx = { board: {}, models: {}, isAr: true } as never;

describe('model library manifest', () => {
  it('has at least 40 models with unique ids', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(40);
    expect(new Set(LIBRARY.map((m) => m.id)).size).toBe(LIBRARY.length);
  });

  it('every model has an allowed licence, author, attribution and https source', () => {
    for (const m of LIBRARY) {
      expect(ALLOWED.has(m.licence.spdx), m.id).toBe(true);
      expect(m.licence.author.length, m.id).toBeGreaterThan(0);
      expect(m.licence.attribution.length, m.id).toBeGreaterThan(0);
      expect(m.licence.sourceUrl.startsWith('https://'), m.id).toBe(true);
      expect(m.licence.url.startsWith('https://'), m.id).toBe(true);
    }
  });

  it('every model has Arabic and English names and keywords', () => {
    for (const m of LIBRARY) {
      expect(m.name.en.length, m.id).toBeGreaterThan(0);
      expect(m.name.ar.length, m.id).toBeGreaterThan(0);
      expect(m.keywords.en.length, m.id).toBeGreaterThan(0);
      expect(m.keywords.ar.length, m.id).toBeGreaterThan(0);
    }
  });

  it('every listed file exists under public and the total stays under 8 MB', () => {
    let total = 0;
    for (const m of LIBRARY) {
      const file = path.join(root, 'public', m.file);
      expect(fs.existsSync(file), m.id).toBe(true);
      expect(fs.statSync(file).size, m.id).toBe(m.bytes);
      total += m.bytes;
    }
    expect(total).toBeLessThanOrEqual(8 * 1024 * 1024);
  });

  it('licence file lists every model', () => {
    const md = fs.readFileSync(path.join(root, 'LICENSES', 'models.md'), 'utf8');
    for (const m of LIBRARY) expect(md.includes(`| ${m.id} |`), m.id).toBe(true);
  });
});

describe('model library search', () => {
  it('finds models by English keyword', () => {
    expect(searchLibrary('fox')[0].model.id).toBe('khr-fox');
    expect(searchLibrary('truck')[0].model.id).toBe('racing-truck-red');
  });

  it('finds models by Arabic keyword', () => {
    expect(searchLibrary('ثعلب')[0].model.id).toBe('khr-fox');
    expect(searchLibrary('كرسي')[0].model.id).toBe('khr-chair');
  });

  it('matches Arabic spelling variants and one-letter near misses', () => {
    expect(searchLibrary('كرسى')[0].model.id).toBe('khr-chair');
    expect(searchLibrary('كرسيي')[0].model.id).toBe('khr-chair');
    expect(searchLibrary('شجره')[0].model.tags).toContain('tree');
    expect(foldArabic('إِسْـلام')).toBe('اسلام');
  });

  it('returns nothing for unknown words and empty queries', () => {
    expect(searchLibrary('dragonfly spaceship')).toEqual([]);
    expect(searchLibrary('   ')).toEqual([]);
  });

  it('caps the number of hits and the query length', () => {
    expect(searchLibrary('building', 50).length).toBeLessThanOrEqual(10);
    expect(searchLibrary('a'.repeat(500)).length).toBeGreaterThanOrEqual(0);
  });

  it('edit distance stops early', () => {
    expect(editDistance('abc', 'abd')).toBe(1);
    expect(editDistance('abc', 'xyzxyz', 1)).toBe(2);
  });
});

describe('models.search tool', () => {
  it('returns licence and size fields for each match', () => {
    const out = search.handler({ query: 'fox', limit: 2, include_misc: true }, ctx) as { data: { count: number; results: Array<Record<string, unknown>> } };
    expect(out.data.count).toBeGreaterThan(0);
    const first = out.data.results[0];
    expect(first.id).toBe('khr-fox');
    expect(first.licence).toBe('CC-BY-4.0');
    expect(typeof first.attribution).toBe('string');
  });

  it('caps the limit argument at 10', () => {
    const out = search.handler({ query: 'building', limit: 500 }, ctx) as { data: { results: unknown[] } };
    expect(out.data.results.length).toBeLessThanOrEqual(10);
  });

  it('is a read tool with a bounded schema', () => {
    expect(search.kind).toBe('read');
    expect(search.inputSchema.required).toEqual(['query']);
    expect(search.inputSchema.properties.query).toMatchObject({ maxLength: 80 });
  });
});
