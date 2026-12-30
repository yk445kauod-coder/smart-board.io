import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  hasArabic,
  isolateLatinRuns,
  measureText,
  normalizeArabicPunctuation,
  toArabicDigits,
} from '../../services/ai/teacherAgent/rtl';
import { CARD_MIN_FONT, cardWidth, layoutCard } from '../../services/ai/teacherAgent/cards';

describe('RTL helpers', () => {
  it('detects Arabic text', () => {
    expect(hasArabic('مرحبا')).toBe(true);
    expect(hasArabic('hello')).toBe(false);
  });

  it('turns digits into Arabic-Indic digits', () => {
    expect(toArabicDigits('12')).toBe('١٢');
  });

  it('uses the Arabic question mark in Arabic text only', () => {
    expect(normalizeArabicPunctuation('لماذا?')).toBe('لماذا؟');
    expect(normalizeArabicPunctuation('why?')).toBe('why?');
  });

  it('isolates Latin runs inside Arabic text', () => {
    const out = isolateLatinRuns('الدرس الأول عن Photosynthesis هنا');
    expect(out).toContain('⁦Photosynthesis⁩');
  });

  it('escapes markup so generated text cannot inject HTML', () => {
    const out = escapeHtml('<img src=x onerror=alert(1)>&');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
    expect(out).toContain('&amp;');
  });

  it('measures wrapped lines and height for a long Arabic paragraph', () => {
    const m = measureText('كلمة '.repeat(60), 400, 22);
    expect(m.lines).toBeGreaterThanOrEqual(2);
    expect(m.height).toBeGreaterThanOrEqual(m.lines * 22);
  });
});

describe('lesson cards', () => {
  it('keeps the minimum card font at 22px or more', () => {
    expect(CARD_MIN_FONT).toBeGreaterThanOrEqual(22);
  });

  it('gives title and summary cards the full width and others a column width', () => {
    expect(cardWidth('title')).toBe(1520);
    expect(cardWidth('summary')).toBe(1520);
    expect(cardWidth('concept')).toBe(700);
  });

  it('lays out a long Arabic concept card without throwing', () => {
    expect(() => layoutCard({ kind: 'concept', title: 'البناء الضوئي', body: 'كلمة '.repeat(80), items: ['نقطة'] }, true, 700)).not.toThrow();
  });
});
