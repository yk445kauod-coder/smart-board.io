import { BoardDoc, BoardElement, BoardSlide, BOARD_MODES, BOARD_VERSION, BoardColor, type BoardDoc as BoardDocT } from '../model';

export interface MigrateResult {
  doc: BoardDocT;
  /** Elements (and slide elements) that could not be read and were left out. */
  dropped: number;
}

const MAX_ELEMENTS = 2000;

function readElements(list: unknown, counter: { dropped: number }): BoardElement[] {
  const items = Array.isArray(list) ? list : [];
  const kept: BoardElement[] = [];
  for (const item of items) {
    const parsed = BoardElement.safeParse(item);
    if (parsed.success) kept.push(parsed.data);
    else counter.dropped += 1;
  }
  if (kept.length > MAX_ELEMENTS) {
    counter.dropped += kept.length - MAX_ELEMENTS;
    return kept.slice(0, MAX_ELEMENTS);
  }
  return kept;
}

/**
 * Reads a stored board of any known version and returns a current BoardDoc. Broken
 * elements are dropped and counted rather than failing the whole board. A board from a
 * newer format is refused so it is not silently damaged.
 */
export function migrateBoard(input: unknown): MigrateResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('board data is not an object');
  }
  const raw = input as Record<string, unknown>;
  const version = raw.version ?? BOARD_VERSION;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new Error('board version is not valid');
  }
  if (version > BOARD_VERSION) throw new Error('board was saved by a newer version');

  const counter = { dropped: 0 };
  const elements = readElements(raw.elements, counter);

  const slidesRaw = Array.isArray(raw.slides) ? raw.slides : [];
  const slides: BoardSlide[] = [];
  for (const item of slidesRaw.slice(0, 100)) {
    if (!item || typeof item !== 'object') {
      counter.dropped += 1;
      continue;
    }
    const s = item as Record<string, unknown>;
    const slide = BoardSlide.safeParse({
      ...s,
      elements: readElements(s.elements, counter),
      document: typeof s.document === 'string' ? s.document.slice(0, 200_000) : '',
    });
    if (slide.success) slides.push(slide.data);
    else counter.dropped += 1;
  }

  const title = typeof raw.title === 'string' ? raw.title.slice(0, 200) : '';
  const background = BoardColor.safeParse(raw.background);
  const mode = typeof raw.mode === 'string' && (BOARD_MODES as readonly string[]).includes(raw.mode) ? raw.mode : 'canvas';
  const activeSlide = typeof raw.activeSlide === 'number' && Number.isInteger(raw.activeSlide) ? raw.activeSlide : 0;

  const doc = BoardDoc.parse({
    version: BOARD_VERSION,
    title,
    background: background.success ? background.data : '#ffffff',
    elements,
    mode,
    document: typeof raw.document === 'string' ? raw.document.slice(0, 200_000) : '',
    slides,
    activeSlide: Math.min(Math.max(activeSlide, 0), Math.max(slides.length - 1, 0), 99),
    ...(raw.legacy && typeof raw.legacy === 'object' && !Array.isArray(raw.legacy) ? { legacy: raw.legacy } : {}),
  });
  return { doc, dropped: counter.dropped };
}
