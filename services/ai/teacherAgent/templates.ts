/**
 * Page templates. A lesson page is picked from the content it holds, not at random:
 * a page with a concept and an example becomes a two-column page, a page with steps
 * is built around the steps, and a page of short points is stacked. The template
 * only decides where a card goes when the model did not name a region itself.
 */
import type { CardKind } from './cards';
import type { RegionName } from './layout';

export type PageTemplate = 'band-only' | 'split' | 'steps' | 'stacked' | 'closing';

export interface CardHint {
  kind: CardKind;
  items?: number;
}

/** Pick the page template from the kinds of cards on the page and how many items they carry. */
export function chooseTemplate(cards: CardHint[]): PageTemplate {
  const content = cards.filter((c) => c.kind !== 'title' && c.kind !== 'summary');
  if (content.length === 0) return cards.some((c) => c.kind === 'summary') ? 'closing' : 'band-only';
  if (content.some((c) => c.kind === 'steps' && (c.items ?? 0) >= 2)) return 'steps';
  const kinds = content.map((c) => c.kind);
  const pair = content.length === 2 && kinds.includes('example');
  if (pair && (kinds.includes('concept') || kinds.includes('definition'))) return 'split';
  return 'stacked';
}

/**
 * Region for a card when the model gave none. Split pages put the idea on the right
 * (where Arabic reading starts) and the example on the left; steps sit centred; stacked
 * and closing pages let the board find room.
 */
export function regionForCard(template: PageTemplate, kind: CardKind): RegionName | undefined {
  if (template === 'split') return kind === 'example' || kind === 'bullets' ? 'left' : 'right';
  if (template === 'steps') return kind === 'steps' ? 'center' : undefined;
  return undefined;
}
