import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOARD_FONTS } from '../../shared/board/fonts';

// Every family the app uses must be declared in boardFonts.css and served from the bundled woff2 files.
// Nothing may load from a third-party host (the HTML pages used to pull fonts from Google).
const ROOT = new URL('../../', import.meta.url);
const css = readFileSync(new URL('src/board/boardFonts.css', ROOT), 'utf8');

interface Face {
  family: string;
  weight: string;
  urls: string[];
  formats: string[];
  unicodeRange: boolean;
}

const faces: Face[] = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => {
  const body = m[1] ?? '';
  return {
    family: /font-family:\s*['"]([^'"]+)['"]/.exec(body)?.[1] ?? '',
    weight: /font-weight:\s*(\d+)/.exec(body)?.[1] ?? '',
    urls: [...body.matchAll(/url\(\s*['"]?([^'")]+?)['"]?\s*\)/g)].map((u) => u[1] ?? ''),
    formats: [...body.matchAll(/format\(\s*['"]([^'"]+)['"]\s*\)/g)].map((f) => f[1] ?? ''),
    unicodeRange: /unicode-range:/.test(body),
  };
});

/** Families the app asks for by name: the 15 picker fonts plus the two UI and display faces. */
const FAMILIES = [
  'IBM Plex Sans Arabic',
  'Space Grotesk',
  ...BOARD_FONTS.map((font) => `SB ${font.name}`),
];

describe('bundled font faces', () => {
  it.each(FAMILIES)('declares %s with a bundled woff2 face', (family) => {
    const face = faces.find((f) => f.family === family);
    expect(face, family).toBeDefined();
  });

  it('points every face at an existing woff2 file in public/', () => {
    for (const face of faces) {
      expect(face.urls.length, face.family).toBe(1);
      expect(face.formats, face.family).toEqual(['woff2']);
      expect(face.unicodeRange, face.family).toBe(true);
      const url = face.urls[0] ?? '';
      expect(url.startsWith('/fonts/'), url).toBe(true);
      const file = new URL(`public${url}`, ROOT);
      expect(existsSync(file), url).toBe(true);
      expect(statSync(file).size, url).toBeGreaterThan(3000);
      expect(readFileSync(file).subarray(0, 4).toString('latin1'), url).toBe('wOF2');
    }
  });

  it('keeps the two UI families on their bundled files, not on Google', () => {
    for (const family of ['IBM Plex Sans Arabic', 'Space Grotesk']) {
      const weights = [...new Set(faces.filter((f) => f.family === family).map((f) => f.weight))].sort();
      expect(weights, family).toEqual(['400', '500', '600', '700']);
    }
  });

  it('loads no font from a third-party host in the HTML pages', () => {
    for (const page of ['index.html', 'modern.html', 'legacy.html']) {
      const html = readFileSync(new URL(page, ROOT), 'utf8');
      expect(html, page).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
    }
  });
});
