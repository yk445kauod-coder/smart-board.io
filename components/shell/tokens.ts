/**
 * Colour tokens for the shell. The same values are set as CSS variables in shell.css;
 * the unit tests check that the text pairs reach WCAG AA contrast (4.5:1).
 */
export const LIGHT = {
  bg: '#fbf8f1',
  surface: '#ffffff',
  surfaceAlt: '#f3efe6',
  text: '#17202b',
  textMuted: '#75685a',
  primary: '#0f766e',
  focus: '#0f766e',
} as const;

export const DARK = {
  bg: '#111827',
  surface: '#1b2431',
  surfaceAlt: '#263142',
  text: '#eef2f7',
  textMuted: '#aab4c3',
  primary: '#5fd0c4',
  focus: '#5fd0c4',
} as const;

export type TokenName = keyof typeof LIGHT;

/** Text on a background that must reach 4.5:1 in both themes. */
export const TEXT_PAIRS: [TokenName, TokenName][] = [
  ['text', 'surface'],
  ['text', 'surfaceAlt'],
  ['text', 'bg'],
  ['textMuted', 'surface'],
  ['textMuted', 'surfaceAlt'],
  ['primary', 'surface'],
];

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
