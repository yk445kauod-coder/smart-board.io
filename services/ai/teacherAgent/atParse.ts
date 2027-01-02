import { ALIGN_VALUES, type AlignValue, type AtSpec } from './placement';
import { isRegionName, type RegionName } from './layout';

/**
 * Cleans the relative placement the model sends (`at`). Any shape is accepted and the
 * valid parts are kept; a bad or empty `at` becomes undefined, so the board places the
 * element itself. Numeric strings are read as numbers. Names are trimmed and capped.
 */
const MAX_REF = 64;
const REF_KEYS = ['right_of', 'left_of', 'below', 'above', 'inside', 'near', 'anchor'] as const;

const ref = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= MAX_REF ? trimmed : undefined;
};

const int = (value: unknown, min: number, max: number): number | undefined => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, Math.round(n)));
};

export function sanitizeAt(value: unknown): AtSpec | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const src = value as Record<string, unknown>;
  const out: AtSpec = {};
  for (const key of REF_KEYS) {
    const r = ref(src[key]);
    if (r) out[key] = r;
  }
  if (Array.isArray(src.between) && src.between.length === 2) {
    const a = ref(src.between[0]);
    const b = ref(src.between[1]);
    if (a && b) out.between = [a, b];
  }
  if (typeof src.align === 'string' && (ALIGN_VALUES as readonly string[]).includes(src.align)) {
    out.align = src.align as AlignValue;
  }
  if (src.grid && typeof src.grid === 'object') {
    const g = src.grid as Record<string, unknown>;
    const cols = int(g.cols, 1, 12);
    const row = int(g.row, 0, 11);
    const col = int(g.col, 0, 11);
    if (cols !== undefined && row !== undefined && col !== undefined) {
      const rows = int(g.rows, 1, 12);
      const region = isRegionName(g.region) ? (g.region as RegionName) : undefined;
      out.grid = { cols, row, col, ...(rows !== undefined ? { rows } : {}), ...(region ? { region } : {}) };
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
