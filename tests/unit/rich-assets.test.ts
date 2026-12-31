import { describe, expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { findIcon, iconCount, iconSvg, normalizeTerm } from '../../services/ai/teacherAgent/richAssets/iconIndex';
import { findIcon as findIconAsync } from '../../services/ai/teacherAgent/richAssets';
import { RICH_SCENE_SPECS } from '../../services/ai/teacherAgent/scenes/richLibrary';
import { listSceneIds, renderScene } from '../../services/ai/teacherAgent/scenes/registry';

describe('icon library', () => {
  it('bundles at least 150 icons', () => {
    expect(iconCount()).toBeGreaterThanOrEqual(150);
  });

  it('finds an English icon by name and by plain word', () => {
    const top = findIcon('heart', 'en').map((m) => m.name);
    expect(top).toContain('heart');
  });

  it('finds an Arabic icon through the Arabic keyword index', () => {
    const top = findIcon('الشمس', 'ar').map((m) => m.name);
    expect(top.length).toBeGreaterThan(0);
  });

  it('matches near misses (one typed letter off)', () => {
    expect(findIcon('hart', 'en').map((m) => m.name)).toContain('heart');
    expect(findIcon('mgnet', 'en').map((m) => m.name)).toContain('magnet');
  });

  it('ignores Arabic tashkeel and the definite article when matching', () => {
    expect(normalizeTerm('الكَهْرَبَاء')).toBe(normalizeTerm('الكهرباء'));
    const plain = findIcon('كهرباء', 'ar').map((m) => m.name);
    const marked = findIcon('الكَهْرَبَاء', 'ar').map((m) => m.name);
    expect(marked).toEqual(plain);
  });

  it('returns scored results, best first, and nothing for gibberish', () => {
    const res = findIcon('cell', 'en', 5);
    expect(res.length).toBeGreaterThan(0);
    for (let i = 1; i < res.length; i += 1) expect(res[i - 1].score).toBeGreaterThanOrEqual(res[i].score);
    expect(findIcon('zqxjvk', 'en')).toEqual([]);
  });

  it('serves the same results through the lazy entry point', async () => {
    const direct = findIcon('water', 'en').map((m) => m.name);
    const lazy = (await findIconAsync('water', 'en')).map((m) => m.name);
    expect(lazy).toEqual(direct);
  });

  it('renders a standalone svg for a known icon and null for an unknown one', () => {
    const svg = iconSvg('heart', '#e11d48');
    expect(svg).toContain('<svg');
    expect(svg).toContain('#e11d48');
    expect(iconSvg('no-such-icon-xyz')).toBeNull();
  });

  it('keeps the icon module within the 400KB gzipped budget', () => {
    const src = readFileSync(fileURLToPath(new URL('../../services/ai/teacherAgent/richAssets/iconData.generated.ts', import.meta.url)));
    expect(gzipSync(src).length).toBeLessThan(400 * 1024);
  });
});

describe('rich scene kits', () => {
  it('registers eight rich scenes in the chooser', () => {
    expect(RICH_SCENE_SPECS).toHaveLength(8);
    const ids = listSceneIds();
    for (const s of RICH_SCENE_SPECS) expect(ids).toContain(s.id);
  });

  it('gives every rich scene Arabic and English titles and keywords', () => {
    for (const s of RICH_SCENE_SPECS) {
      expect(s.title[0]).toMatch(/[؀-ۿ]/);
      expect(s.title[1]).toMatch(/[A-Za-z]/);
      expect(s.keywords.some((k) => /[؀-ۿ]/.test(k))).toBe(true);
      expect(s.keywords.some((k) => /[A-Za-z]/.test(k))).toBe(true);
    }
  });

  for (const spec of RICH_SCENE_SPECS) {
    it(`renders ${spec.id} with anchors inside the canvas`, () => {
      const out = renderScene(spec.id, {}, `t-${spec.id}`);
      expect(out.markup).toContain('<svg');
      expect(out.markup).toContain('viewBox="0 0 800 500"');
      const anchors = Object.entries(out.anchors);
      expect(anchors.length).toBeGreaterThan(0);
      for (const [key, p] of anchors) {
        expect(p.x, key).toBeGreaterThanOrEqual(0);
        expect(p.x, key).toBeLessThanOrEqual(800);
        expect(p.y, key).toBeGreaterThanOrEqual(0);
        expect(p.y, key).toBeLessThanOrEqual(500);
      }
    });
  }
});
