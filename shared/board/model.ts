import { resolveBoardFont } from './fonts';
import { z } from 'zod';

export const BOARD_VERSION = 1 as const;
export const BOARD_MODES = ['canvas', 'infinite', 'slides', 'document', 'timeline', 'visuals'] as const;
export const SLIDE_MODES = ['canvas', 'infinite'] as const;
export type BoardMode = (typeof BOARD_MODES)[number];
export type SlideMode = (typeof SLIDE_MODES)[number];
export const BOARD_WIDTH = 1600;
export const BOARD_HEIGHT = 900;

export const ElementId = z.string().min(1).max(64);

/** Hex colors only. Keeps every renderer (Konva, SVG, canvas) safe. */
export const BoardColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected #rrggbb');

const Point = z.object({ x: z.number().finite(), y: z.number().finite() });

const base = {
  id: ElementId,
  z: z.number().int().min(0).max(1_000_000).optional(),
};

const box = {
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().finite().min(0).max(10_000),
  h: z.number().finite().min(0).max(10_000),
};

export const StrokeElement = z.object({
  ...base,
  kind: z.literal('stroke'),
  tool: z.enum(['pen', 'highlighter']),
  points: z.array(Point).min(2).max(4000),
  color: BoardColor,
  width: z.number().min(1).max(64),
});

export const TextElement = z.object({
  ...base,
  kind: z.literal('text'),
  ...box,
  text: z.string().max(5000),
  color: BoardColor,
  fontSize: z.number().min(10).max(200),
  align: z.enum(['start', 'middle', 'end']).default('start'),
  bold: z.boolean().default(false),
  fontFamily: z.unknown().transform((value) => resolveBoardFont(value)).optional(),
});

/** Shape library. The first three ids are the original shapes. */
export const SHAPE_IDS = [
  'rect', 'ellipse', 'triangle',
  'round-rect', 'pill', 'right-triangle', 'diamond', 'parallelogram', 'trapezoid',
  'pentagon', 'hexagon', 'octagon', 'star4', 'star5', 'star6', 'heart', 'plus', 'cross',
  'arrow-right', 'arrow-left', 'arrow-up', 'arrow-down', 'double-arrow', 'chevron',
  'home-plate', 'cylinder', 'callout', 'cloud', 'document', 'semicircle',
] as const;

export type ShapeId = (typeof SHAPE_IDS)[number];

export const ShapeElement = z.object({
  ...base,
  kind: z.literal('shape'),
  shape: z.enum(SHAPE_IDS),
  ...box,
  color: BoardColor,
  fill: z.union([BoardColor, z.literal('transparent')]).default('transparent'),
  strokeWidth: z.number().min(1).max(32).default(3),
  /** Text drawn centred inside the shape. */
  label: z.string().max(300).optional(),
  /** clean = crisp vector (default); sketch = hand-drawn look. */
  style: z.enum(['clean', 'sketch']).optional(),
  /** Fill pattern, used by the sketch style. */
  pattern: z.enum(['solid', 'hachure', 'zigzag', 'cross-hatch', 'dots']).optional(),
  dash: z.enum(['solid', 'dashed', 'dotted']).optional(),
});

export const LineElement = z.object({
  ...base,
  kind: z.literal('line'),
  x1: z.number().finite(),
  y1: z.number().finite(),
  x2: z.number().finite(),
  y2: z.number().finite(),
  color: BoardColor,
  strokeWidth: z.number().min(1).max(32).default(3),
  arrow: z.boolean().default(false),
  /** Connector binding: the endpoints follow these elements when they move. */
  fromId: ElementId.optional(),
  toId: ElementId.optional(),
  route: z.enum(['straight', 'orthogonal', 'curved']).optional(),
  label: z.string().max(300).optional(),
  dash: z.enum(['solid', 'dashed', 'dotted']).optional(),
  arrowStart: z.boolean().optional(),
});

export const StickyElement = z.object({
  ...base,
  kind: z.literal('sticky'),
  ...box,
  w: z.number().min(80).max(800),
  h: z.number().min(60).max(800),
  text: z.string().max(2000),
  color: BoardColor,
  textColor: BoardColor,
  fontSize: z.number().min(12).max(64).default(22),
  fontFamily: z.unknown().transform((value) => resolveBoardFont(value)).optional(),
});

export const ToolElement = z.object({
  ...base,
  kind: z.literal('tool'),
  ...box,
  tool: z.enum(['atlas', 'science']),
  title: z.string().max(160),
  region: z.string().max(40).optional(),
  pins: z.string().max(2000).optional(),
  element: z.number().int().min(1).max(118).optional(),
});

export const ImageElement = z.object({
  ...base,
  kind: z.literal('image'),
  ...box,
  src: z.string().min(1).max(4_000_000),
  alt: z.string().max(300).default(''),
});

export const InteractiveElement = z.object({
  ...base,
  kind: z.literal('interactive'),
  ...box,
  title: z.string().min(1).max(160),
  html: z.string().min(1).max(120_000),
});

export const BoardElement = z.discriminatedUnion('kind', [
  StrokeElement,
  TextElement,
  ShapeElement,
  LineElement,
  StickyElement,
  ToolElement,
  ImageElement,
  InteractiveElement,
]);

export type BoardElement = z.infer<typeof BoardElement>;
export type ElementKind = BoardElement['kind'];

export const BoardSlide = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(200).default(''),
  background: BoardColor.default('#ffffff'),
  elements: z.array(BoardElement).max(2000),
  document: z.string().max(200_000).default(''),
  mode: z.enum(SLIDE_MODES).default('canvas'),
});

export type BoardSlide = z.infer<typeof BoardSlide>;

/** Optional payload for the original React Flow engine. The modern renderer ignores it. */
export const LegacySnapshot = z.record(z.string(), z.unknown());

export const BoardDoc = z.object({
  version: z.literal(BOARD_VERSION),
  title: z.string().max(200),
  background: BoardColor,
  elements: z.array(BoardElement).max(2000),
  mode: z.enum(BOARD_MODES).default('canvas'),
  document: z.string().max(200_000).default(''),
  /** Canonical slide deck. Empty means a legacy single-page board. */
  slides: z.array(BoardSlide).max(100).default([]),
  activeSlide: z.number().int().min(0).max(99).default(0),
  /** Exact original-engine snapshot (nodes/edges/settings/slides/chat). */
  legacy: LegacySnapshot.optional(),
});

export type BoardDoc = z.infer<typeof BoardDoc>;

const MoveDelta = z.number().finite().min(-20_000).max(20_000);

export const BoardCommand = z.discriminatedUnion('type', [
  z.object({ type: z.literal('element.add'), element: BoardElement }),
  z.object({ type: z.literal('element.replace'), element: BoardElement }),
  z.object({
    type: z.literal('element.move'),
    ids: z.array(ElementId).min(1).max(200),
    dx: MoveDelta,
    dy: MoveDelta,
  }),
  z.object({ type: z.literal('element.delete'), ids: z.array(ElementId).min(1).max(200) }),
  z.object({ type: z.literal('element.patch'), id: ElementId, patch: z.record(z.string(), z.unknown()) }),
  z.object({
    type: z.literal('element.duplicate'),
    id: ElementId,
    newId: ElementId,
    dx: MoveDelta.optional(),
    dy: MoveDelta.optional(),
  }),
  z.object({
    type: z.literal('element.reorder'),
    id: ElementId,
    direction: z.enum(['front', 'back', 'forward', 'backward']),
  }),
  z.object({ type: z.literal('board.clear') }),
  z.object({ type: z.literal('board.background'), color: BoardColor }),
  z.object({ type: z.literal('board.title'), title: z.string().max(200) }),
  z.object({ type: z.literal('board.mode'), mode: z.enum(BOARD_MODES) }),
  z.object({ type: z.literal('board.slide.add'), title: z.string().max(200).optional() }),
  z.object({ type: z.literal('board.slide.duplicate') }),
  z.object({ type: z.literal('board.slide.delete') }),
  z.object({ type: z.literal('board.slide.select'), index: z.number().int().min(0).max(99) }),
  z.object({
    type: z.literal('board.document'),
    markdown: z.string().max(200_000),
    mode: z.enum(BOARD_MODES).optional(),
  }),
  z.object({ type: z.literal('board.restore'), doc: BoardDoc }),
  z.object({ type: z.literal('board.new'), title: z.string().min(1).max(200) }),
]);

export type BoardCommand = z.infer<typeof BoardCommand>;

export const DEFAULT_DOC: BoardDoc = {
  version: BOARD_VERSION,
  title: 'سبورة جديدة',
  background: '#ffffff',
  elements: [],
  mode: 'canvas',
  document: '',
  slides: [],
  activeSlide: 0,
};

export const STICKY_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fecdd3', '#e9d5ff'] as const;

export function emptyDoc(title = DEFAULT_DOC.title): BoardDoc {
  return { ...DEFAULT_DOC, title, elements: [] };
}

export function parseDoc(input: unknown): BoardDoc {
  return BoardDoc.parse(input);
}

export function safeParseDoc(input: unknown) {
  return BoardDoc.safeParse(input);
}

export function parseCommand(input: unknown): BoardCommand {
  return BoardCommand.parse(input);
}
