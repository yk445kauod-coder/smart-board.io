import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ARABIC_FAMILY, BUNDLED_FONT_FILES, LATIN_FAMILY, fontFor } from '../../services/ai/teacherAgent/r3dfr/glyphs';

const REPO = path.resolve(__dirname, '../..');

describe('r3Dfr text fonts are bundled files', () => {
  it('points at woff2 files that exist in the repo public folder', () => {
    for (const rel of Object.values(BUNDLED_FONT_FILES)) {
      expect(rel).toMatch(/^fonts\/[a-z0-9-]+\/[a-z0-9-]+\.woff2$/);
      const abs = path.join(REPO, 'public', rel);
      expect(fs.existsSync(abs)).toBe(true);
      expect(fs.statSync(abs).size).toBeGreaterThan(1000);
      expect(fs.readFileSync(abs).subarray(0, 4).toString('ascii')).toBe('wOF2');
    }
  });

  it('uses the bundled families for Arabic and Latin text, never a system Noto stack', () => {
    const arabic = fontFor('السبورة');
    expect(arabic.rtl).toBe(true);
    expect(arabic.family.startsWith(`"${ARABIC_FAMILY}"`)).toBe(true);
    expect(arabic.family).toContain(`"${LATIN_FAMILY}"`);
    expect(arabic.family).not.toMatch(/Noto/);

    const latin = fontFor('Smart Board');
    expect(latin.rtl).toBe(false);
    expect(latin.family.startsWith(`"${LATIN_FAMILY}"`)).toBe(true);
    expect(latin.family).not.toMatch(/Noto/);
  });
});
