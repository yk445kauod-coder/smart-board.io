/**
 * Lesson cards. A card is a group of board elements: a rounded background, a pill label
 * in the subject colour, a title, the body, numbered step badges or bullet dots.
 * Everything is measured first so the card height is known before placement, and text
 * wraps inside the card width. Text sizes never go below 22px. Colours come from the
 * subject palette in theme.ts, and text colours are checked to read at AA on their background.
 */
import { iconForText, type IconName } from './icons';
import { alignFor, isolateLatinRuns, lessonDir, measureText, normalizeArabicPunctuation, toArabicDigits } from './rtl';
import { NEUTRAL, RADIUS, SPACE, TYPE, paletteFor, readableOn, subjectFromText, type Subject } from './theme';

export type CardKind = 'title' | 'concept' | 'definition' | 'example' | 'steps' | 'bullets' | 'summary';

export interface CardPieceRect {
  kind: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** Corner radius in board pixels. Pills use half the height. */
  radius?: number;
  /** Soft drop shadow (renders as a board shadow, not a flat line). */
  shadow?: boolean;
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
  align: 'right' | 'left' | 'center';
}

/** A built-in vector icon, drawn with no network. `w` and `h` are the box size. */
export interface CardPieceIcon {
  kind: 'icon';
  x: number;
  y: number;
  w: number;
  h: number;
  icon: IconName;
  color: string;
}

export type CardPiece = CardPieceRect | CardPieceText | CardPieceIcon;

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
  /** Overrides the subject colour for this card. */
  accent?: string;
  /** Subject for the palette. Read from the words when not given. */
  subject?: Subject;
  /** Page number shown on a title band (Arabic lessons show Arabic-Indic digits). */
  pageNo?: number;
}

export const CARD_MIN_FONT = TYPE.min;
const PAD = SPACE.md;
const GAP = SPACE.sm;
/** Vertical padding inside content cards (side padding stays at PAD). */
const VPAD = SPACE.sm;
/** Gap between list rows (steps and bullets). */
const ROW_GAP = SPACE.xs;
const ACCENT_W = SPACE.xs;
const TITLE_SIZE = TYPE.title;
const BODY_SIZE = TYPE.body;
const LABEL_SIZE = TYPE.label;
const BAND_TITLE_SIZE = TYPE.hero;
const PILL_H = 40;
const PILL_PAD = SPACE.sm;
const BADGE_D = 40;
const BULLET_D = 12;
const BAND_ICON = 56;
const BAND_PAGE_W = 140;
const GLYPH = 0.62;

const KIND_LABEL: Record<CardKind, { ar: string; en: string }> = {
  title: { ar: 'الدرس', en: 'Lesson' },
  concept: { ar: 'مفهوم', en: 'Concept' },
  definition: { ar: 'التعريف', en: 'Definition' },
  example: { ar: 'مثال', en: 'Example' },
  steps: { ar: 'الخطوات', en: 'Steps' },
  bullets: { ar: 'النقاط المهمة', en: 'Key points' },
  summary: { ar: 'خلاصة', en: 'Summary' },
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

const textHeight = (text: string, width: number, size: number): number => measureText(text, width, size).height;

/**
 * Lay out one card at its own origin (0,0). The caller moves the pieces to the place the
 * layout engine finds. `isAr` decides the label language and the side of the accent bar.
 */
export function layoutCard(input: CardInput, isAr: boolean, width = cardWidth(input.kind)): CardLayout {
  const { kind } = input;
  const sample = [input.title, input.body, ...(input.items ?? [])].filter(Boolean).join(' ');
  const palette = paletteFor(input.subject ?? subjectFromText(sample));
  const accent = input.accent ?? palette.accent;
  const dir = lessonDir(sample, isAr);
  const align = alignFor(dir);
  const rtl = dir === 'rtl';
  const label = isAr ? KIND_LABEL[kind].ar : KIND_LABEL[kind].en;
  const prep = (value: string): string => (rtl ? isolateLatinRuns(normalizeArabicPunctuation(value)) : value);
  const pieces: CardPiece[] = [];

  // Full-width title band: subject colour, white title, subject icon and an optional page marker.
  if (kind === 'title') {
    const title = prep(input.title ?? input.body ?? label);
    const band = palette.ink;
    const fg = readableOn(band, NEUTRAL.white);
    const iconReserve = BAND_ICON + SPACE.md;
    const pageReserve = input.pageNo !== undefined ? BAND_PAGE_W + SPACE.md : 0;
    const titleW = width - 2 * PAD - iconReserve - pageReserve;
    const titleH = textHeight(title, titleW, BAND_TITLE_SIZE);
    const h = Math.max(titleH, BAND_ICON) + 2 * PAD;
    pieces.push({ kind: 'rect', x: 0, y: 0, w: width, h, color: band, radius: RADIUS.lg });
    const icon = iconForText(sample) ?? 'book';
    const iconX = rtl ? width - PAD - BAND_ICON : PAD;
    pieces.push({ kind: 'icon', x: iconX, y: (h - BAND_ICON) / 2, w: BAND_ICON, h: BAND_ICON, icon, color: fg });
    const titleX = rtl ? PAD + pageReserve : PAD + iconReserve;
    pieces.push({ kind: 'text', x: titleX, y: PAD, w: titleW, text: title, fontSize: BAND_TITLE_SIZE, color: fg, bold: true, dir, align });
    if (input.pageNo !== undefined) {
      const pageText = isAr ? `صفحة ${toArabicDigits(input.pageNo)}` : `Page ${input.pageNo}`;
      const pillX = rtl ? PAD : width - PAD - BAND_PAGE_W;
      const pillY = (h - PILL_H) / 2;
      const pillFg = readableOn(NEUTRAL.white, palette.ink);
      pieces.push({ kind: 'rect', x: pillX, y: pillY, w: BAND_PAGE_W, h: PILL_H, color: NEUTRAL.white, radius: PILL_H / 2 });
      pieces.push({ kind: 'text', x: pillX, y: pillY + (PILL_H - LABEL_SIZE * 1.6) / 2, w: BAND_PAGE_W, text: pageText, fontSize: LABEL_SIZE, color: pillFg, bold: true, dir, align: 'center' });
    }
    return { w: width, h, pieces };
  }

  // Content card: rounded background with a soft shadow, a thin accent bar on the reading-start side.
  const bg = kind === 'example' || kind === 'summary' ? palette.tint : NEUTRAL.white;
  const barX = rtl ? width - ACCENT_W : 0;
  const leftEdge = rtl ? PAD : PAD + ACCENT_W;
  const contentW = width - 2 * PAD - ACCENT_W;
  const rightEdge = leftEdge + contentW;
  const pillText = label;
  const pillW = Math.ceil(pillText.length * LABEL_SIZE * GLYPH) + 2 * PILL_PAD;
  const pillX = rtl ? rightEdge - pillW : leftEdge;
  const pillFg = readableOn(accent, NEUTRAL.white);
  const titleColor = readableOn(bg, palette.ink);

  const cardPieces: CardPiece[] = [];
  let y = VPAD;
  cardPieces.push({ kind: 'rect', x: pillX, y, w: pillW, h: PILL_H, color: accent, radius: PILL_H / 2 });
  cardPieces.push({ kind: 'text', x: pillX, y: y + (PILL_H - LABEL_SIZE * 1.6) / 2, w: pillW, text: pillText, fontSize: LABEL_SIZE, color: pillFg, bold: true, dir, align: 'center' });
  y += PILL_H + GAP;

  if (input.title) {
    const title = prep(input.title);
    const h = textHeight(title, contentW, TITLE_SIZE);
    cardPieces.push({ kind: 'text', x: leftEdge, y, w: contentW, text: title, fontSize: TITLE_SIZE, color: titleColor, bold: true, dir, align });
    y += h + GAP;
  }

  if (input.body) {
    const body = prep(input.body);
    const h = textHeight(body, contentW, BODY_SIZE);
    cardPieces.push({ kind: 'text', x: leftEdge, y, w: contentW, text: body, fontSize: BODY_SIZE, color: NEUTRAL.body, bold: false, dir, align });
    y += h + GAP;
  }

  const items = (input.items ?? []).map((item) => prep(item)).filter((item) => item.trim().length > 0);
  const isSteps = kind === 'steps';
  const marker = isSteps ? BADGE_D : BULLET_D;
  const indent = marker + GAP;
  items.forEach((item, i) => {
    const textW = contentW - indent;
    const h = textHeight(item, textW, BODY_SIZE);
    const rowY = y;
    const markerX = rtl ? rightEdge - marker : leftEdge;
    const textX = rtl ? leftEdge : leftEdge + indent;
    const textAlign = align;
    if (isSteps) {
      const n = isAr ? toArabicDigits(i + 1) : String(i + 1);
      cardPieces.push({ kind: 'rect', x: markerX, y: rowY, w: BADGE_D, h: BADGE_D, color: accent, radius: BADGE_D / 2 });
      cardPieces.push({ kind: 'text', x: markerX, y: rowY + (BADGE_D - LABEL_SIZE * 1.6) / 2, w: BADGE_D, text: n, fontSize: LABEL_SIZE, color: pillFg, bold: true, dir: 'ltr', align: 'center' });
      cardPieces.push({ kind: 'text', x: textX, y: rowY + Math.max(0, (BADGE_D - BODY_SIZE * 1.6) / 2), w: textW, text: item, fontSize: BODY_SIZE, color: NEUTRAL.body, bold: false, dir, align: textAlign });
      y += Math.max(h, BADGE_D) + ROW_GAP;
    } else {
      const dotY = rowY + (BODY_SIZE * 1.6) / 2 - BULLET_D / 2;
      cardPieces.push({ kind: 'rect', x: markerX, y: dotY, w: BULLET_D, h: BULLET_D, color: accent, radius: BULLET_D / 2 });
      cardPieces.push({ kind: 'text', x: textX, y: rowY, w: textW, text: item, fontSize: BODY_SIZE, color: NEUTRAL.body, bold: false, dir, align: textAlign });
      y += h + ROW_GAP;
    }
  });

  const h = Math.max(y - GAP + VPAD, VPAD * 2 + PILL_H);
  pieces.push({ kind: 'rect', x: 0, y: 0, w: width, h, color: bg, radius: RADIUS.lg, shadow: true });
  pieces.push({ kind: 'rect', x: barX, y: VPAD, w: ACCENT_W, h: h - 2 * VPAD, color: accent, radius: ACCENT_W / 2 });
  pieces.push(...cardPieces);
  return { w: width, h, pieces };
}
