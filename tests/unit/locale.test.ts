import { describe, expect, it } from 'vitest';
import { applyDocumentLocale, dirOf, localeOf, tr } from '../../services/locale';

describe('locale', () => {
  it('uses Arabic for empty or Arabic languages and English for the rest', () => {
    expect(localeOf('')).toBe('ar');
    expect(localeOf(undefined)).toBe('ar');
    expect(localeOf('Arabic')).toBe('ar');
    expect(localeOf('ar-EG')).toBe('ar');
    expect(localeOf('English')).toBe('en');
    expect(localeOf('French')).toBe('en');
  });

  it('maps the locale to a text direction', () => {
    expect(dirOf('ar')).toBe('rtl');
    expect(dirOf('en')).toBe('ltr');
  });

  it('sets lang and dir on the document root', () => {
    const root = { lang: '', dir: '' };
    const doc = { documentElement: root } as unknown as Document;
    expect(applyDocumentLocale('English', doc)).toBe('en');
    expect(root).toEqual({ lang: 'en', dir: 'ltr' });
    applyDocumentLocale('Arabic', doc);
    expect(root).toEqual({ lang: 'ar', dir: 'rtl' });
  });

  it('returns English strings and falls back to Arabic when one is missing', () => {
    expect(tr('en', 'run.exit')).toBe('Exit run');
    expect(tr('ar', 'run.exit')).toBe('إنهاء العرض');
    expect(tr('en', 'run.fullscreenFallback')).toContain('Full screen');
    // Every key has an Arabic string, so English gaps always resolve.
    expect(tr('en', 'onboarding.skip')).toBe('Skip for now');
  });
});
