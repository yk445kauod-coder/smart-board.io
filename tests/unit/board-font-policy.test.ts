// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BOARD_FONTS, boardFontStack, defaultBoardFont } from '../../shared/board/fonts';
import { boardFontLoadPlan, loadBoardFonts } from '../../src/board/boardFonts';

// Vitest runs from the repository root; resolving from there works under jsdom too.
const ROOT = process.cwd();

describe('board font stacks', () => {
  it('every font id falls back to the bundled Cairo face and then a generic family', () => {
    for (const font of BOARD_FONTS) {
      const stack = boardFontStack(font.id);
      expect(stack.startsWith(`"SB ${font.name}"`), font.id).toBe(true);
      expect(stack, font.id).toContain('"SB Cairo"');
      expect(stack.endsWith('sans-serif'), font.id).toBe(true);
    }
  });

  it('the default stack never names the unbundled "Cairo" (only "SB Cairo" is declared)', () => {
    const stack = boardFontStack(undefined);
    expect(stack).toContain('"SB Cairo"');
    expect(stack).not.toMatch(/(^|,\s*)Cairo\b/);
    expect(stack.endsWith('sans-serif')).toBe(true);
  });

  it('defaults always point at catalogue ids', () => {
    for (const role of ['title', 'body', 'note'] as const) {
      for (const text of ['', 'مرحبا', 'Hello']) {
        expect(BOARD_FONTS.some((font) => font.id === defaultBoardFont(role, text))).toBe(true);
      }
    }
  });
});

describe('Tauri content security policy', () => {
  for (const file of ['src-tauri/tauri.conf.json', 'src-tauri/tauri.android.conf.json']) {
    it(`${file} allows no Google font host and keeps fonts same-origin`, () => {
      const raw = readFileSync(resolve(ROOT, file), 'utf8');
      const csp = /"csp":\s*"([^"]*)"/.exec(raw)?.[1] ?? '';
      expect(csp).not.toBe('');
      expect(csp).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
      const fontSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('font-src')) ?? '';
      expect(fontSrc).toBe("font-src 'self' data:");
    });
  }
});

describe('board font load plan', () => {
  it('asks only for the requested family and Cairo, each at 400 and 700', () => {
    const plan = boardFontLoadPlan(['caveat']);
    expect(plan).toHaveLength(4);
    expect(plan).toEqual(expect.arrayContaining(['400 24px "SB Caveat"', '700 24px "SB Caveat"', '400 24px "SB Cairo"', '700 24px "SB Cairo"']));
  });

  it('ignores empty and unknown ids, and counts each family once', () => {
    expect(boardFontLoadPlan(['', undefined, 'no-such-font'])).toHaveLength(2);
    expect(boardFontLoadPlan(['playpen', 'playpen-sans-arabic', 'playpen-sans-arabic'])).toHaveLength(4);
  });
});

describe('board font loading gate', () => {
  let calls: string[];

  beforeEach(() => {
    calls = [];
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load: vi.fn(async (spec: string) => { calls.push(spec); return []; }) },
    });
  });

  it('fetches only the families a board uses', async () => {
    await loadBoardFonts(['caveat']);
    expect(calls.filter((c) => c.includes('Caveat'))).toHaveLength(2);
    expect(calls.some((c) => c.includes('Kalam') || c.includes('Lalezar') || c.includes('Inter'))).toBe(false);
  });

  it('never asks for the same family twice', async () => {
    await loadBoardFonts(['kalam']);
    await loadBoardFonts(['kalam']);
    expect(calls.filter((c) => c.includes('Kalam'))).toHaveLength(2);
  });

  it('resolves (does not throw) when a font load fails', async () => {
    Object.defineProperty(document, 'fonts', { configurable: true, value: { load: vi.fn(() => Promise.reject(new Error('blocked'))) } });
    await expect(loadBoardFonts(['lalezar'])).resolves.toBeUndefined();
  });

  it('resolves at once when the browser has no font API', async () => {
    Object.defineProperty(document, 'fonts', { configurable: true, value: undefined });
    await expect(loadBoardFonts(['lalezar'])).resolves.toBeUndefined();
  });
});
