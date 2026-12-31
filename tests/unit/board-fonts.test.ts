import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOARD_FONTS, boardFontStack, defaultBoardFont, resolveBoardFont } from '../../shared/board/fonts';
import { AgentAction } from '../../services/ai/teacherAgent/schema';

describe('board font names', () => {
  it('accepts ids, family names, labels and the SB prefix', () => {
    expect(resolveBoardFont('caveat')).toBe('caveat');
    expect(resolveBoardFont('Playpen Sans Arabic')).toBe('playpen-sans-arabic');
    expect(resolveBoardFont('SB El Messiri')).toBe('el-messiri');
    expect(resolveBoardFont('Shadows Into Light')).toBe('shadows-into-light');
  });

  it('maps near-miss spellings and short aliases', () => {
    expect(resolveBoardFont('Carveat')).toBe('caveat');
    expect(resolveBoardFont('Tajawl')).toBe('tajawal');
    expect(resolveBoardFont('playpen')).toBe('playpen-sans-arabic');
    expect(resolveBoardFont('reem kufi')).toBe('reem-kufi');
  });

  it('drops unknown or non-string names so the default applies', () => {
    expect(resolveBoardFont('Comic Sans')).toBeUndefined();
    expect(resolveBoardFont('IBM Plex Sans Arabic')).toBeUndefined();
    expect(resolveBoardFont('')).toBeUndefined();
    expect(resolveBoardFont(42)).toBeUndefined();
  });

  it('builds a stack that falls back to Cairo and keeps the old look without an id', () => {
    expect(boardFontStack('caveat')).toBe('"SB Caveat", "SB Cairo", Tahoma, sans-serif');
    expect(boardFontStack(undefined)).toContain('IBM Plex Sans Arabic');
  });

  it('picks a default per role and language', () => {
    expect(defaultBoardFont('title', 'مرحبا')).toBe('el-messiri');
    expect(defaultBoardFont('body', 'مرحبا')).toBe('cairo');
    expect(defaultBoardFont('body', 'Hello')).toBe('inter');
    expect(defaultBoardFont('note', 'ملاحظة')).toBe('playpen-sans-arabic');
    expect(defaultBoardFont('note', 'Remember this')).toBe('caveat');
  });

  it('ships a woff2 folder for every catalogue font', () => {
    const root = new URL('../../public/fonts/', import.meta.url);
    for (const font of BOARD_FONTS) {
      const dir = new URL(`${font.id}/`, root);
      expect(existsSync(dir), font.id).toBe(true);
      expect(readdirSync(dir).some((file) => file.endsWith('.woff2')), font.id).toBe(true);
    }
  });

  it('accepts a near-miss fontFamily in the teacher agent text action', () => {
    const parsed = AgentAction.safeParse({ type: 'text', text: 'مرحبا', x: 10, y: 10, region: 'center', fontFamily: 'Carveat' });
    expect(parsed.success).toBe(true);
    if (parsed.success && parsed.data.type === 'text') expect(parsed.data.fontFamily).toBe('caveat');
  });
});
