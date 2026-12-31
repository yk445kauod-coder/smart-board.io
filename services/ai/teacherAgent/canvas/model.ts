/**
 * Shared sizes, colours and text measuring for the Miro-style canvas layer.
 * Every object the agent places on the board (frames, sticky notes, pills, headings)
 * is sized with these numbers, so layouts and the drawn nodes agree.
 */
import { estimateLines } from '../diagrams';

/** Smallest text the canvas draws. Matches the board rule: at least 22px at fit zoom. */
export const CANVAS_FONT = 30;
export const TITLE_FONT = 34;
export const HEADING_FONT = 40;
export const LINE_HEIGHT = 1.6;
/** Inner padding of a note or pill. */
export const PAD = 16;
/** Space between siblings. Also the minimum gap that keeps shadows and tilt clear. */
export const GAP = 20;
export const FRAME_PAD = 24;
export const FRAME_TITLE_H = 64;
export const NOTE_W = 260;

/** Sticky note paper colours (soft, Miro-like). */
export const NOTE_COLORS = ['#fde68a', '#fbcfe8', '#bbf7d0', '#bfdbfe', '#fed7aa', '#ddd6fe'] as const;
/** Soft frame backgrounds. */
export const FRAME_BG = ['#f0fdfa', '#eff6ff', '#fdf2f8', '#fffbeb', '#f5f3ff', '#ecfdf5'] as const;
/** Mind map branch colours. Each branch keeps its colour all the way down its tree. */
export const BRANCH_COLORS = ['#0F766E', '#2563eb', '#db2777', '#d97706', '#7c3aed', '#059669', '#dc2626', '#0891b2'] as const;
export const ROOT_COLOR = '#0F766E';
export const INK = '#1f2937';
export const LINE_COLOR = '#334155';

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A slight, stable tilt for a sticky note: between -1.5 and +1.5 degrees. */
export const tiltFor = (key: string): number => ((hashString(key) % 7) - 3) * 0.5;

/** Height of a text block of a given box width and font size, padding included. */
export function textHeight(text: string, width: number, fontSize: number = CANVAS_FONT): number {
  const inner = Math.max(60, width - 2 * PAD);
  const lines = Math.max(1, estimateLines(text, inner, fontSize));
  return Math.ceil(lines * fontSize * LINE_HEIGHT) + 2 * PAD;
}
