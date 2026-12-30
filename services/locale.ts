/**
 * One place that decides the interface direction and the short UI strings for
 * the classroom screens. Arabic is RTL; English (and other Latin-script
 * languages) are LTR. Missing English strings fall back to Arabic.
 */

export type UiLocale = 'ar' | 'en';

/** Arabic unless the chosen language is clearly not Arabic. An empty value keeps the Arabic default. */
export function localeOf(language?: string | null): UiLocale {
  const value = (language ?? '').trim().toLowerCase();
  if (!value || value.startsWith('ar')) return 'ar';
  return 'en';
}

export function dirOf(locale: UiLocale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

/** Sets `lang` and `dir` on the document root and returns the resolved locale. */
export function applyDocumentLocale(language?: string | null, doc?: Document): UiLocale {
  const target = doc ?? (typeof document !== 'undefined' ? document : undefined);
  const locale = localeOf(language);
  if (target) {
    target.documentElement.lang = locale;
    target.documentElement.dir = dirOf(locale);
  }
  return locale;
}

export type StringKey =
  | 'run.enter'
  | 'run.exit'
  | 'run.aiTeacher'
  | 'run.toolbar'
  | 'run.undo'
  | 'run.redo'
  | 'run.select'
  | 'run.pen'
  | 'run.eraser'
  | 'run.prevSlide'
  | 'run.nextSlide'
  | 'run.fullscreenFallback'
  | 'onboarding.skip';

const AR: Record<StringKey, string> = {
  'run.enter': 'تشغيل اللوحة',
  'run.exit': 'إنهاء العرض',
  'run.aiTeacher': 'المعلم الذكي',
  'run.toolbar': 'أدوات العرض',
  'run.undo': 'تراجع',
  'run.redo': 'إعادة',
  'run.select': 'تحديد',
  'run.pen': 'القلم',
  'run.eraser': 'الممحاة',
  'run.prevSlide': 'الشريحة السابقة',
  'run.nextSlide': 'الشريحة التالية',
  'run.fullscreenFallback': 'ملء الشاشة غير متاح هنا، تم تكبير العرض داخل الصفحة.',
  'onboarding.skip': 'تخطي الآن',
};

const EN: Partial<Record<StringKey, string>> = {
  'run.enter': 'Run board',
  'run.exit': 'Exit run',
  'run.aiTeacher': 'AI Teacher',
  'run.toolbar': 'Presentation tools',
  'run.undo': 'Undo',
  'run.redo': 'Redo',
  'run.select': 'Select',
  'run.pen': 'Pen',
  'run.eraser': 'Eraser',
  'run.prevSlide': 'Previous slide',
  'run.nextSlide': 'Next slide',
  'run.fullscreenFallback': 'Full screen is not available here, so the board fills the page.',
  'onboarding.skip': 'Skip for now',
};

/** Returns the string for the locale, falling back to Arabic when it is missing. */
export function tr(locale: UiLocale, key: StringKey): string {
  return (locale === 'en' ? EN[key] : undefined) ?? AR[key];
}
