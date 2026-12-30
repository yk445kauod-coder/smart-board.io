/**
 * Lesson cards. A card is a group of board elements: a background box, a coloured
 * accent bar, a small kind label, a title, the body or numbered/bulleted items.
 * Everything is measured first so the card height is known before placement, and
 * text wraps inside the card width. Text sizes never go below 22px.
 */
import {
  alignFor,
  lessonDir,
  measureText,
  normalizeArabicPunctuation,
  toArabicDigits,
} from './rtl';

export type CardKind = 'title' | 'concept' | 'definition' | 'example' | 'steps' | 'bullets' | 'summary';

export interface CardPieceRect {
  kind: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

export interface CardPieceText {
  kind: 'text';
  x: number;
  y: number;
  w: number;
  text: string;
  fontSize: number;
  color: string;
  bold: boolean;
  dir: 'rtl' | 'ltr';
  align: 'right' | 'left';
}

export type CardPiece = CardPieceRect | CardPieceText;

export interface CardLayout {
  w: number;
  h: number;
  pieces: CardPiece[];
}

export interface CardInput {
  kind: CardKind;
  title?: string;
  body?: string;
  items?: string[];
  accent?: string;
}

export const CARD_MIN_FONT = 22;
const PAD = 28;
const ACCENT_W = 10;
const GAP = 12;
const TITLE_SIZE = 34;
const BODY_SIZE = 24;
const LABEL_SIZE = 22;
const BAND_TITLE_SIZE = 40;

const DEFAULT_ACCENT: Record<CardKind, string> = {
  title: '#0F766E',
  concept: '#2563EB',
  definition: '#7C3AED',
  example: '#D97706',
  steps: '#0F766E',
  bullets: '#DB2777',
  summary: '#059669',
};

const KIND_LABEL: Record<CardKind, { ar: string; en: string }> = {
  title: { ar: 'الدرس', en: 'Lesson' },
  concept: { ar: 'مفهوم', en: 'Concept' },
  definition: { ar: 'التعريف', en: 'Definition' },
  example: { ar: 'مثال', en: 'Example' },
  steps: { ar: 'الخطوات', en: 'Steps' },
  bullets: { ar: 'النقاط المهمة', en: 'Key points' },
  summary: { ar: 'الخلاصة', en: 'Summary' },
};

/** Default card width: the title band and summary use the full slide, the rest a half column. */
export const cardWidth = (kind: CardKind): number => (kind === 'title' || kind === 'summary' ? 1520 : 700);

/**
 * Widths tried for a card, most comfortable first. When the slide has no room for the
 * first one, a narrower card is measured again (its text wraps more, so it is taller),
 * which keeps the lesson on one slide before a new slide is started.
 */
export const cardWidthOptions = (kind: CardKind): number[] => (
  kind === 'title' ? [1520, 1200, 900] : kind === 'summary' ? [1520, 1200, 900, 700] : [700, 600, 520]
);

/** Background tint for each card kind (kept light so text stays readable). */
const TINT: Record<CardKind, string> = {
  title: '#0F766E',
  concept: '#EFF6FF',
  definition: '#F5F3FF',
  example: '#FFFBEB',
  steps: '#F0FDFA',
  bullets: '#FDF2F8',
  summary: '#ECFDF5',
};

const textHeight = (text: string, width: number, size: number): number => measureText(text, width, size).height;

/**
 * Lay out one card at its own origin (0,0). The caller moves the pieces to the
 * place the layout engine finds. `isAr` decides the label language and the side of the accent bar.
 */
export function layoutCard(input: CardInput, isAr: boolean, width = cardWidth(input.kind)): CardLayout {
  const { kind } = input;
  const accent = input.accent ?? DEFAULT_ACCENT[kind];
  const sample = [input.title, input.body, ...(input.items ?? [])].filter(Boolean).join(' ');
  const dir = lessonDir(sample, isAr);
  const align = alignFor(dir);
  const rtl = dir === 'rtl';
  const pieces: CardPiece[] = [];
  const label = isAr ? KIND_LABEL[kind].ar : KIND_LABEL[kind].en;
  const prep = (value: string): string => (rtl ? normalizeArabicPunctuation(value) : value);

  // Full-width title band: a filled bar with a large white title.
  if (kind === 'title') {
    const title = prep(input.title ?? input.body ?? label);
    const innerW = width - 2 * PAD;
    const titleH = textHeight(title, innerW, BAND_TITLE_SIZE);
    const h = titleH + 2 * PAD;
    pieces.push({ kind: 'rect', x: 0, y: 0, w: width, h, color: accent });
    pieces.push({ kind: 'text', x: PAD, y: PAD, w: innerW, text: title, fontSize: BAND_TITLE_SIZE, color: '#ffffff', bold: true, dir, align });
    return { w: width, h, pieces };
  }

  const accentOnRight = rtl;
  const contentX = accentOnRight ? PAD : PAD + ACCENT_W;
  const contentW = width - 2 * PAD - ACCENT_W;
  let y = PAD;
  const stack: Array<() => void> = [];

  const labelText = label;
  const labelH = textHeight(labelText, contentW, LABEL_SIZE);
  const labelY = y;
  stack.push(() => pieces.push({ kind: 'text', x: contentX, y: labelY, w: contentW, text: labelText, fontSize: LABEL_SIZE, color: accent, bold: true, dir, align }));
  y += labelH + 4;

  if (input.title) {
    const title = prep(input.title);
    const h = textHeight(title, contentW, TITLE_SIZE);
    const at = y;
    stack.push(() => pieces.push({ kind: 'text', x: contentX, y: at, w: contentW, text: title, fontSize: TITLE_SIZE, color: '#0f172a', bold: true, dir, align }));
    y += h + GAP;
  }

  if (input.body) {
    const body = prep(input.body);
    const h = textHeight(body, contentW, BODY_SIZE);
    const at = y;
    stack.push(() => pieces.push({ kind: 'text', x: contentX, y: at, w: contentW, text: body, fontSize: BODY_SIZE, color: '#1f2937', bold: false, dir, align }));
    y += h + GAP;
  }

  const items = (input.items ?? []).map((item) => prep(item)).filter((item) => item.trim().length > 0);
  if (items.length > 0) {
    const lines = items.map((item, i) => {
      if (kind === 'steps') return `${isAr ? toArabicDigits(i + 1) : String(i + 1)}. ${item}`;
      return `• ${item}`;
    });
    const text = lines.join('\n');
    const h = textHeight(text, contentW, BODY_SIZE);
    const at = y;
    stack.push(() => pieces.push({ kind: 'text', x: contentX, y: at, w: contentW, text, fontSize: BODY_SIZE, color: '#1f2937', bold: false, dir, align }));
    y += h + GAP;
  }

  const h = Math.max(y - GAP + PAD, PAD * 2 + LABEL_SIZE * 2);
  pieces.unshift({ kind: 'rect', x: 0, y: 0, w: width, h, color: TINT[kind] });
  pieces.push({ kind: 'rect', x: accentOnRight ? width - ACCENT_W : 0, y: 0, w: ACCENT_W, h, color: accent });
  stack.forEach((push) => push());
  return { w: width, h, pieces };
}
