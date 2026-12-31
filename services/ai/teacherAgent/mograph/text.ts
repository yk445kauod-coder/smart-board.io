/**
 * Text splitting for kinetic reveals. Arabic words are never split by letter,
 * so joined letters stay connected. Latin words may split by letter for the
 * slide, scale and blur reveals. Spaces are kept as plain, unanimated parts.
 */

export interface Part { text: string; animate: boolean }

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;

export function isRtlText(text: string): boolean {
  return ARABIC.test(text);
}

export function splitParts(text: string, reveal: string): Part[] {
  if (reveal === 'typewriter') return text ? [{ text, animate: true }] : [];
  const perLetter = reveal === 'slide' || reveal === 'scale' || reveal === 'blur';
  const out: Part[] = [];
  for (const piece of text.split(/(\s+)/)) {
    if (piece === '') continue;
    if (/^\s+$/.test(piece)) {
      out.push({ text: piece, animate: false });
      continue;
    }
    if (perLetter && !isRtlText(piece)) {
      for (const ch of Array.from(piece)) out.push({ text: ch, animate: true });
    } else {
      out.push({ text: piece, animate: true });
    }
  }
  return out;
}

/** How many separately animated units a text layer makes. Used to compute its total length. */
export function unitCount(text: string, reveal: string): number {
  if (reveal === 'typewriter') return 1;
  return splitParts(text, reveal).filter((p) => p.animate).length;
}
