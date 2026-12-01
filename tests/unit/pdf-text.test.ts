import { describe, expect, it } from 'vitest';
import { joinTextItems, truncatePdfContext } from '../../src/pdf/text';

describe('PDF text extraction helpers', () => {
  it('joins text items and keeps explicit line breaks', () => {
    expect(joinTextItems([
      { str: 'دورة' },
      { str: ' الماء' },
      { str: '', hasEOL: true },
      { str: 'التبخر' },
    ])).toBe('دورة الماء\nالتبخر');
  });

  it('collapses excessive blank lines and trims', () => {
    expect(joinTextItems([{ str: 'a\n\n\n\nb  ' }])).toBe('a\n\nb');
  });

  it('bounds the context without breaking a surrogate pair', () => {
    const text = `abc${'😀'.repeat(10)}`;
    const result = truncatePdfContext(text, 6);
    expect(result.length).toBeLessThanOrEqual(6);
    expect(result.endsWith('😀')).toBe(true);
  });
});
