/**
 * Design tokens for the AI Teacher's lesson pages: palette per subject, type scale,
 * 8px spacing grid, radii, shadows and stroke widths. Every colour pair used for text
 * is checked against WCAG AA (4.5:1) in the unit tests, so a token change that
 * breaks readability fails the build instead of reaching a classroom.
 */

export type Subject = 'science' | 'math' | 'language' | 'history' | 'geography' | 'general';

export interface Swatch {
  /** Strong colour for titles and labels on light backgrounds. */
  ink: string;
  /** Main accent: label pills, badges, icons. White text sits on it. */
  accent: string;
  /** Light background for hero and example cards. */
  tint: string;
}

export const SUBJECT_PALETTE: Record<Subject, Swatch> = {
  science: { ink: '#14532D', accent: '#15803D', tint: '#F0FDF4' },
  math: { ink: '#1E3A8A', accent: '#1D4ED8', tint: '#EFF6FF' },
  language: { ink: '#7C2D12', accent: '#C2410C', tint: '#FFF7ED' },
  history: { ink: '#78350F', accent: '#92400E', tint: '#FFFBEB' },
  geography: { ink: '#134E4A', accent: '#0F766E', tint: '#F0FDFA' },
  general: { ink: '#312E81', accent: '#4338CA', tint: '#EEF2FF' },
};

/** Neutral colours shared by every subject. */
export const NEUTRAL = {
  white: '#FFFFFF',
  ink: '#0F172A',
  body: '#1F2937',
  muted: '#475569',
  line: '#E2E8F0',
  paper: '#FFFFFF',
} as const;

/** Type scale in slide pixels (1600 x 900 board). Teaching text never goes below 22. */
export const TYPE = {
  band: 48,
  hero: 40,
  title: 36,
  body: 26,
  label: 22,
  caption: 22,
  min: 22,
  lineHeight: 1.6,
} as const;

/** 8px grid. Padding and gaps are multiples of 8. */
export const SPACE = { xs: 8, sm: 16, md: 24, lg: 32, xl: 48 } as const;

export const RADIUS = { sm: 12, md: 16, lg: 24, pill: 999 } as const;

export const STROKE = { hairline: 2, strong: 4 } as const;

/** Soft two-layer shadow for cards and boxes (CSS box-shadow syntax). */
export const SHADOW_SOFT = '0 1px 2px rgba(15, 23, 42, 0.06), 0 8px 24px rgba(15, 23, 42, 0.08)';

/** Font stack for board text. The Arabic face comes first, so Latin and digits follow it. */
export const FONT_STACK = '"IBM Plex Sans Arabic", Cairo, "Noto Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif';

const channel = (hex: string, i: number): number => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;

/** Relative luminance (WCAG 2.x) of a #RRGGBB colour. */
export function relativeLuminance(hex: string): number {
  const lin = [0, 1, 2].map((i) => {
    const c = channel(hex, i);
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** WCAG contrast ratio between two #RRGGBB colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const AA_TEXT = 4.5;

/** Returns `preferred` when it reads on `bg` at AA, otherwise the more readable of ink or white. */
export function readableOn(bg: string, preferred: string): string {
  if (contrastRatio(preferred, bg) >= AA_TEXT) return preferred;
  return contrastRatio(NEUTRAL.ink, bg) >= contrastRatio(NEUTRAL.white, bg) ? NEUTRAL.ink : NEUTRAL.white;
}

/** Subject from plain words in the title or text. Arabic and English keywords. Defaults to general. */
const SUBJECT_WORDS: Array<[Subject, RegExp]> = [
  ['science', /(بناء ضوئي|ضوء|خلي|نبات|كائن|علم|كيمياء|فيزياء|أحياء|احياء|ماء|جذر|photosynth|cell|plant|science|chem|physic|biolog|atom|energy)/i],
  ['math', /(رياض|معادل|عدد|جمع|طرح|ضرب|قسم|كسر|هندس|مساح|math|equation|fraction|geometry|number|algebra)/i],
  ['language', /(نحو|إعراب|اعراب|قواعد|لغة|نص|شعر|إملاء|املاء|grammar|language|reading|poem|english)/i],
  ['history', /(تاريخ|حرب|ملك|دولة|حضار|history|war|empire|king)/i],
  ['geography', /(جغراف|خريط|قارة|نهر|جبل|مناخ|geograph|map|river|continent|climate)/i],
];

export function subjectFromText(text: string): Subject {
  const hit = SUBJECT_WORDS.find(([, re]) => re.test(text));
  return hit ? hit[0] : 'general';
}

export const paletteFor = (subject: Subject | undefined): Swatch => SUBJECT_PALETTE[subject ?? 'general'];
