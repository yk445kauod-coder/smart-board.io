/**
 * Source badges and note quick actions. A badge names the PDF and page a note came from;
 * clicking it asks the board to open that PDF at that page. The quick actions ("Explain this
 * note", "Expand this note") turn a note into a question for the teacher. Both travel as
 * window events so the canvas stays free of board state.
 */
import type { CanvasSource } from './types';

export const OPEN_SOURCE_EVENT = 'smartboard:open-source';
export const NOTE_ACTION_EVENT = 'smartboard:note-action';

export type NoteAction = 'explain' | 'expand';

export interface SourceBadge {
  label: string;
  doc?: string;
  page?: number;
  /** True when the badge can open a PDF at a page. */
  openable: boolean;
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arDigits = (n: number): string => String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);

/** Label shown on the note. Null when the note has no source at all. */
export function sourceBadge(source: CanvasSource | undefined, isAr: boolean): SourceBadge | null {
  if (!source) return null;
  const { doc, page, section } = source;
  if (!doc && page === undefined && !section) return null;
  const pageText = page !== undefined ? (isAr ? `ص ${arDigits(page)}` : `p. ${page}`) : '';
  const label = doc && pageText
    ? `${doc} · ${pageText}`
    : pageText || section || doc || '';
  return { label, ...(doc ? { doc } : {}), ...(page !== undefined ? { page } : {}), openable: page !== undefined };
}

/** Payload of the open-source event: which PDF and which page. */
export function openSourceDetail(badge: SourceBadge): { doc?: string; page: number } | null {
  if (!badge.openable || badge.page === undefined) return null;
  return { ...(badge.doc ? { doc: badge.doc } : {}), page: badge.page };
}

/** The question the teacher is asked when a member presses a quick action on a note. */
export function noteActionPrompt(action: NoteAction, text: string, isAr: boolean): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (isAr) {
    return action === 'explain'
      ? `اشرح لي هذه الملاحظة بكلام بسيط: "${clean}"`
      : `وسّع هذه الملاحظة بنقطتين أو ثلاث من المصدر: "${clean}"`;
  }
  return action === 'explain'
    ? `Explain this note in simple words: "${clean}"`
    : `Expand this note with two or three points from the source: "${clean}"`;
}
