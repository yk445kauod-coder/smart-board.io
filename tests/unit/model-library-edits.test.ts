import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  commitEdit,
  editsHash,
  hashText,
  libraryCacheKey,
  normalizeEdits,
  resolvePartEdit,
  startHistory,
  undoEdit,
  type ModelEdits,
} from '../../services/ai/teacherAgent/model3d/library/edits';
import { parseLibraryPlacement } from '../../services/ai/teacherAgent/model3d/library/placement';
import { LIBRARY } from '../../services/ai/teacherAgent/model3d/library/search';

describe('library model edits', () => {
  it('accepts an empty edit list and treats it as no edits', () => {
    const r = normalizeEdits(undefined);
    expect(r).toEqual({ ok: true, value: { version: 1 } });
  });

  it('lowercases colours and keeps only valid part fields', () => {
    const r = normalizeEdits({ parts: { Body: { color: '#FF8800', roughness: 0.4, visible: true } } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.parts?.Body).toEqual({ color: '#ff8800', roughness: 0.4, visible: true });
  });

  it('rejects bad colours, out-of-range numbers, unknown fields and non-object input', () => {
    expect(normalizeEdits({ parts: { '*': { color: 'red' } } }).ok).toBe(false);
    expect(normalizeEdits({ parts: { '*': { metalness: 1.5 } } }).ok).toBe(false);
    expect(normalizeEdits({ parts: { '*': { opacity: Number.NaN } } }).ok).toBe(false);
    expect(normalizeEdits({ parts: { '*': { shader: 'x' } } }).ok).toBe(false);
    expect(normalizeEdits({ rotateSpeed: 5 }).ok).toBe(false);
    expect(normalizeEdits({ parts: { '*': { visible: 'yes' } } }).ok).toBe(false);
    expect(normalizeEdits({ script: 'x' }).ok).toBe(false);
    expect(normalizeEdits([]).ok).toBe(false);
    expect(normalizeEdits({ parts: { '': { visible: false } } }).ok).toBe(false);
  });

  it('limits how many parts can be edited', () => {
    const parts: Record<string, { visible: boolean }> = {};
    for (let i = 0; i < 65; i++) parts[`p${i}`] = { visible: true };
    expect(normalizeEdits({ parts }).ok).toBe(false);
  });

  it('checks transforms and rotate speed ranges', () => {
    expect(normalizeEdits({ rotateSpeed: 2.5 }).ok).toBe(true);
    expect(normalizeEdits({ parts: { a: { position: [1, 2] } } }).ok).toBe(false);
    expect(normalizeEdits({ parts: { a: { scale: [0, 1, 1] } } }).ok).toBe(false);
    expect(normalizeEdits({ parts: { a: { rotation: [0, 90, -45] } } }).ok).toBe(true);
  });
});

describe('hash and cache keys', () => {
  it('gives the same hash whatever the key order', () => {
    const a: ModelEdits = { version: 1, parts: { x: { color: '#112233', visible: false } } };
    const b = { parts: { x: { visible: false, color: '#112233' } }, version: 1 } as ModelEdits;
    expect(editsHash(a)).toBe(editsHash(b));
    expect(canonicalJson(a)).toBe(canonicalJson(b));
  });

  it('treats no edits and empty edits as the same', () => {
    expect(editsHash(undefined)).toBe(editsHash({ version: 1 }));
  });

  it('changes when a colour changes', () => {
    const a = editsHash({ version: 1, parts: { '*': { color: '#000000' } } });
    const b = editsHash({ version: 1, parts: { '*': { color: '#000001' } } });
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f]{14}$/);
  });

  it('builds cache keys from model id plus edits', () => {
    const k1 = libraryCacheKey('khr-teacup', undefined);
    const k2 = libraryCacheKey('khr-chair', undefined);
    const k3 = libraryCacheKey('khr-teacup', { version: 1, rotateSpeed: 2 });
    expect(k1).not.toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1.startsWith('lib-1|khr-teacup|')).toBe(true);
    expect(hashText('abc')).toBe(hashText('abc'));
  });
});

describe('part overrides and undo', () => {
  it('lets a named part override the "*" values field by field', () => {
    const e: ModelEdits = { version: 1, parts: { '*': { color: '#ffffff', roughness: 0.2 }, lid: { color: '#ff0000' } } };
    expect(resolvePartEdit(e, 'lid')).toEqual({ color: '#ff0000', roughness: 0.2 });
    expect(resolvePartEdit(e, 'base')).toEqual({ color: '#ffffff', roughness: 0.2 });
    expect(resolvePartEdit(undefined, 'base')).toEqual({});
  });

  it('undoes one committed change at a time', () => {
    let h = startHistory(undefined);
    h = commitEdit(h, { version: 1, parts: { '*': { color: '#ff0000' } } });
    h = commitEdit(h, { version: 1, parts: { '*': { color: '#00ff00' } } });
    expect(h.present.parts?.['*']?.color).toBe('#00ff00');
    h = undoEdit(h);
    expect(h.present.parts?.['*']?.color).toBe('#ff0000');
    h = undoEdit(h);
    expect(h.present).toEqual({ version: 1 });
    expect(undoEdit(h)).toBe(h);
  });

  it('ignores a commit that changes nothing', () => {
    const h = startHistory(undefined);
    expect(commitEdit(h, { version: 1 })).toBe(h);
  });
});

describe('model.place_on_board library arguments', () => {
  it('has a unique id for each of the library models', () => {
    expect(LIBRARY.length).toBe(45);
    expect(new Set(LIBRARY.map((m) => m.id)).size).toBe(45);
  });

  it('accepts a known model with position, size, title and edits', () => {
    const r = parseLibraryPlacement({
      library: 'khr-teacup',
      x: 100,
      y: 200,
      w: 360,
      h: 300,
      title: 'Teacup',
      edits: { parts: { '*': { color: '#3366CC' } } },
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.library).toBe('khr-teacup');
      expect(r.value.edits.parts?.['*']?.color).toBe('#3366cc');
      expect(r.value.title).toBe('Teacup');
    }
  });

  it('refuses unknown ids, bad sizes, long titles and bad edits', () => {
    const base = { library: 'khr-teacup', x: 0, y: 0, w: 360, h: 300 };
    expect(parseLibraryPlacement({ ...base, library: 'no-such-model' }).ok).toBe(false);
    expect(parseLibraryPlacement({ ...base, library: undefined }).ok).toBe(false);
    expect(parseLibraryPlacement({ ...base, w: 10 }).ok).toBe(false);
    expect(parseLibraryPlacement({ ...base, h: 5000 }).ok).toBe(false);
    expect(parseLibraryPlacement({ ...base, x: Number.NaN }).ok).toBe(false);
    expect(parseLibraryPlacement({ ...base, title: 'x'.repeat(81) }).ok).toBe(false);
    expect(parseLibraryPlacement({ ...base, edits: { parts: { '*': { color: 'blue' } } } }).ok).toBe(false);
  });
});
