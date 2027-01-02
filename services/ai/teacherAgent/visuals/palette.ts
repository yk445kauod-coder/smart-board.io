/** Curated flat-vector palette for teacher visuals. Every colour is #rrggbb. */
export const C = {
  ink: '#1e293b',
  sub: '#475569',
  muted: '#64748b',
  line: '#cbd5e1',
  paper: '#ffffff',
  panel: '#f8fafc',
  teal: '#0f766e',
  tealMid: '#14b8a6',
  tealLight: '#99f6e4',
  tealPale: '#f0fdfa',
  indigo: '#4338ca',
  indigoMid: '#6366f1',
  indigoLight: '#c7d2fe',
  indigoPale: '#eef2ff',
  amber: '#b45309',
  amberMid: '#f59e0b',
  amberLight: '#fde68a',
  amberPale: '#fffbeb',
  rose: '#be123c',
  roseMid: '#f43f5e',
  roseLight: '#fecdd3',
  rosePale: '#fff1f2',
  sky: '#0369a1',
  skyMid: '#0ea5e9',
  skyLight: '#bae6fd',
  skyPale: '#f0f9ff',
  green: '#15803d',
  greenMid: '#22c55e',
  greenLight: '#bbf7d0',
  greenPale: '#f0fdf4',
  violet: '#6d28d9',
  violetMid: '#8b5cf6',
  violetLight: '#ddd6fe',
  violetPale: '#f5f3ff',
} as const;

/** Series colours as [light, deep] pairs, used in order. */
export const SERIES: ReadonlyArray<readonly [string, string]> = [
  [C.tealMid, C.teal],
  [C.indigoMid, C.indigo],
  [C.amberMid, C.amber],
  [C.roseMid, C.rose],
  [C.skyMid, C.sky],
  [C.greenMid, C.green],
  [C.violetMid, C.violet],
];

export const FONT_AR = "'Noto Sans Arabic','Noto Kufi Arabic','Segoe UI','Tahoma',Arial,sans-serif";
export const FONT_LATIN = "'DejaVu Sans','Segoe UI',Arial,sans-serif";
export const FONT_MATH = "'DejaVu Serif','Cambria Math','Times New Roman',serif";
