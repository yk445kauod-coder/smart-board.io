import { describe, it, expect } from 'vitest';
import { readThemeChoice, resolveTheme, toggledChoice } from '../../components/shell/theme';
import { filterActions, normalizeSearch } from '../../components/shell/palette';
import { DARK, LIGHT, TEXT_PAIRS, contrastRatio } from '../../components/shell/tokens';

describe('theme choice', () => {
  it('defaults to following the device when nothing valid is stored', () => {
    expect(readThemeChoice(null)).toBe('system');
    expect(readThemeChoice('nonsense')).toBe('system');
  });

  it('keeps an explicit choice over the device setting', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('follows the device when set to system', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('toggle flips what is shown', () => {
    expect(toggledChoice('light')).toBe('dark');
    expect(toggledChoice('dark')).toBe('light');
  });
});

describe('command search', () => {
  const actions = [
    { id: 'pdf', label: 'Export as PDF', keywords: 'export' },
    { id: 'ai', label: 'Ask the AI teacher' },
    { id: 'pen', label: 'اختيار', keywords: 'قلم رسم' },
  ];

  it('keeps everything for an empty query', () => {
    expect(filterActions(actions, '   ')).toHaveLength(3);
  });

  it('needs every typed word, ignoring case', () => {
    expect(filterActions(actions, 'ASK teacher').map((a) => a.id)).toEqual(['ai']);
    expect(filterActions(actions, 'ask pdf')).toEqual([]);
  });

  it('searches keywords and folds Arabic spelling variants', () => {
    expect(filterActions(actions, 'export').map((a) => a.id)).toEqual(['pdf']);
    expect(filterActions(actions, 'قلم').map((a) => a.id)).toEqual(['pen']);
    expect(normalizeSearch('إضافة')).toBe(normalizeSearch('اضافه'));
  });
});

describe('colour contrast', () => {
  it('text pairs reach 4.5:1 in both themes', () => {
    for (const [fg, bg] of TEXT_PAIRS) {
      expect(contrastRatio(LIGHT[fg], LIGHT[bg])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(DARK[fg], DARK[bg])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('toast and warning banner colours reach 4.5:1', () => {
    expect(contrastRatio('#ffffff', '#9f1239')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#ffffff', '#0f5132')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#78350f', '#fef3c7')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#fde68a', '#3b2a0a')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#111827', '#e5ebf3')).toBeGreaterThanOrEqual(4.5);
  });
});
