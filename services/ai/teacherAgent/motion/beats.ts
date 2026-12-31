/**
 * Default teaching timeline for a lesson page, derived from the card order on the board.
 * No extra fields from the model: the kind of each card (text, note, shape, arrow, image) and its
 * position in the order is enough. Order: title -> concept -> example -> diagram -> summary.
 */
import type { CameraStep } from '../camera';
import type { Rect } from '../layout';

export type BeatKind = 'title' | 'concept' | 'example' | 'diagram' | 'summary';

export interface BeatItem {
  id: string;
  /** The card kind as the board stores it (text, note, shape, arrow, image). */
  kind?: string;
  rect: Rect;
}

export interface Beat {
  kind: BeatKind;
  ids: string[];
  steps: CameraStep[];
}

const MAX_PER_BEAT: Record<BeatKind, number> = { title: 1, concept: 2, example: 1, diagram: 3, summary: 2 };

function classify(kind: string | undefined, index: number): BeatKind {
  if (index === 0 && (kind === undefined || kind === 'text')) return 'title';
  if (kind === 'image') return 'example';
  if (kind === 'shape' || kind === 'arrow') return 'diagram';
  return 'concept';
}

export function deriveBeats(items: BeatItem[]): Beat[] {
  const groups: Array<{ kind: BeatKind; items: BeatItem[] }> = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const kind = classify(item.kind, i);
    const last = groups[groups.length - 1];
    if (last && last.kind === kind && last.items.length < MAX_PER_BEAT[kind]) {
      last.items.push(item);
    } else {
      groups.push({ kind, items: [item] });
    }
  }
  // The last concept group of a page with more than two groups reads as the summary.
  const tail = groups[groups.length - 1];
  if (tail && tail.kind === 'concept' && groups.length > 2) tail.kind = 'summary';
  return groups.map((g) => ({
    kind: g.kind,
    ids: g.items.map((i) => i.id),
    steps: g.items.map((i) => ({ kind: 'frame' as const, rect: i.rect })),
  }));
}
