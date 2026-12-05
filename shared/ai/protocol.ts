import { z } from 'zod';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  type BoardCommand,
  type BoardDoc,
  type BoardElement,
} from '../board/model';
import { applyCommand } from '../board/reducer';
import { findFreeSpot } from '../board/geometry';

export const AI_BOARD_WIDTH = BOARD_WIDTH;
export const AI_BOARD_HEIGHT = BOARD_HEIGHT;

const Point = z.object({ x: z.number().finite(), y: z.number().finite() });
const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const Finite = z.number().finite();

const WriteOp = z.object({
  op: z.literal('write'),
  text: z.string().min(1).max(1200),
  x: Finite.optional(),
  y: Finite.optional(),
  w: z.number().min(80).max(1200).optional(),
  fontSize: z.number().min(14).max(96).optional(),
  color: Color.optional(),
  bold: z.boolean().optional(),
});

const LineOp = z.object({
  op: z.literal('line'),
  x1: Finite,
  y1: Finite,
  x2: Finite,
  y2: Finite,
  color: Color.optional(),
  width: z.number().min(1).max(24).optional(),
  arrow: z.boolean().optional(),
});

const BoxOp = z.object({
  op: z.enum(['rect', 'ellipse']),
  x: Finite,
  y: Finite,
  w: z.number().min(8).max(1600),
  h: z.number().min(8).max(900),
  color: Color.optional(),
  fill: z.union([Color, z.literal('transparent')]).optional(),
  strokeWidth: z.number().min(1).max(24).optional(),
});

const PathOp = z.object({
  op: z.literal('path'),
  points: z.array(Point).min(2).max(4000),
  color: Color.optional(),
  width: z.number().min(1).max(24).optional(),
});

const StickyOp = z.object({
  op: z.literal('sticky'),
  text: z.string().min(1).max(2000),
  x: Finite.optional(),
  y: Finite.optional(),
  w: z.number().min(120).max(600).optional(),
  h: z.number().min(80).max(500).optional(),
  color: Color.optional(),
});

const ToolOp = z.object({
  op: z.literal('tool'),
  tool: z.enum(['atlas', 'science']),
  title: z.string().min(1).max(160),
  region: z.string().max(40).optional(),
  pins: z.string().max(2000).optional(),
  element: z.number().int().min(1).max(118).optional(),
  x: Finite.optional(),
  y: Finite.optional(),
  w: z.number().min(180).max(900).optional(),
  h: z.number().min(110).max(600).optional(),
});
const ClearOp = z.object({ op: z.literal('clear') });
const TitleOp = z.object({ op: z.literal('title'), title: z.string().min(1).max(200) });
const EraseOp = z.object({ op: z.literal('erase'), ids: z.array(z.string().min(1).max(64)).min(1).max(200) });

export const AiOp = z.discriminatedUnion('op', [
  WriteOp,
  LineOp,
  BoxOp,
  PathOp,
  StickyOp,
  ToolOp,
  ClearOp,
  TitleOp,
  EraseOp,
]);

export type AiOp = z.infer<typeof AiOp>;

export const LessonStep = z.object({
  title: z.string().min(1).max(200),
  say: z.string().min(1).max(5000),
  ops: z.array(AiOp).max(300),
});

export type LessonStep = z.infer<typeof LessonStep>;

export const LessonScript = z.object({
  title: z.string().min(1).max(200).optional(),
  steps: z.array(LessonStep).min(1).max(40),
});

export type LessonScript = z.infer<typeof LessonScript>;

export class AiProtocolError extends Error {
  readonly issues: string[];

  constructor(message: string, issues: string[] = []) {
    super(message);
    this.name = 'AiProtocolError';
    this.issues = issues;
  }
}

function stripFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced?.[1]?.trim() ?? trimmed;
}

function extractJson(text: string): string | null {
  const cleaned = stripFence(text);
  if (cleaned.startsWith('{') || cleaned.startsWith('[')) return cleaned;
  const objectStart = cleaned.indexOf('{');
  const arrayStart = cleaned.indexOf('[');
  const start = objectStart < 0 ? arrayStart : arrayStart < 0 ? objectStart : Math.min(objectStart, arrayStart);
  if (start < 0) return null;
  const end = cleaned.lastIndexOf(cleaned[start] === '{' ? '}' : ']');
  return end > start ? cleaned.slice(start, end + 1) : null;
}

export interface ParseLessonOptions {
  /** Reject a lesson made only of text; a board lesson must draw something. */
  requireVisual?: boolean;
}

/** Parses a model response into a validated lesson script. Throws AiProtocolError. */
export function parseLessonScript(input: unknown, options: ParseLessonOptions = {}): LessonScript {
  let value = input;
  if (typeof input === 'string') {
    const json = extractJson(input);
    if (!json) throw new AiProtocolError('response contains no JSON');
    try {
      value = JSON.parse(json);
    } catch {
      throw new AiProtocolError('response is not valid JSON');
    }
  }
  if (Array.isArray(value)) value = { steps: value };
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (!Array.isArray(record.steps) && record.lesson && typeof record.lesson === 'object') {
      value = record.lesson;
    }
  }
  const parsed = LessonScript.safeParse(value);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`);
    throw new AiProtocolError('lesson response failed validation', issues);
  }
  if (options.requireVisual) {
    const visual = new Set(['line', 'rect', 'ellipse', 'path', 'tool', 'sticky']);
    const hasVisual = parsed.data.steps.some((step) => step.ops.some((op) => visual.has(op.op)));
    if (!hasVisual) throw new AiProtocolError('lesson has no visual ops', ['steps: add at least one drawing op']);
  }
  return parsed.data;
}

function idFor(prefix: string, base: BoardDoc, used: Set<string>): string {
  let id = prefix;
  let index = 2;
  while (base.elements.some((element) => element.id === id) || used.has(id)) {
    id = `${prefix}-${index}`;
    index += 1;
  }
  used.add(id);
  return id;
}

interface Box { x: number; y: number; w: number; h: number }

function boxOf(element: BoardElement): Box | null {
  if (element.kind !== 'text' && element.kind !== 'sticky' && element.kind !== 'tool') return null;
  return { x: element.x, y: element.y, w: element.w, h: element.h };
}

function overlaps(a: Box, b: Box, pad = 10): boolean {
  return a.x < b.x + b.w + pad
    && a.x + a.w + pad > b.x
    && a.y < b.y + b.h + pad
    && a.y + a.h + pad > b.y;
}

/** Move a line clear of text-bearing elements. Arrows over labels are a readability bug. */
function avoidTextForLine(
  elements: BoardElement[],
  line: { x1: number; y1: number; x2: number; y2: number },
): { x1: number; y1: number; x2: number; y2: number } {
  const boxes = elements.map(boxOf).filter((box): box is Box => Boolean(box));
  let { x1, y1, x2, y2 } = line;
  for (let pass = 0; pass < 8; pass += 1) {
    const box: Box = {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      w: Math.abs(x2 - x1),
      h: Math.abs(y2 - y1),
    };
    const hit = boxes.find((candidate) => overlaps(box, candidate));
    if (!hit) break;
    const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
    const tryShift = (delta: number, axis: 'x' | 'y') => {
      const next = axis === 'x'
        ? { x1: x1 + delta, y1, x2: x2 + delta, y2 }
        : { x1, y1: y1 + delta, x2, y2: y2 + delta };
      const min = axis === 'x' ? Math.min(next.x1, next.x2) : Math.min(next.y1, next.y2);
      const max = axis === 'x' ? Math.max(next.x1, next.x2) : Math.max(next.y1, next.y2);
      return min >= 8 && max <= (axis === 'x' ? BOARD_WIDTH : BOARD_HEIGHT) - 8 ? next : null;
    };
    const candidates = horizontal
      ? [
          { delta: hit.y - 16 - box.y - box.h, axis: 'y' as const },
          { delta: hit.y + hit.h + 16 - box.y, axis: 'y' as const },
          { delta: hit.x - 16 - box.x - box.w, axis: 'x' as const },
          { delta: hit.x + hit.w + 16 - box.x, axis: 'x' as const },
        ]
      : [
          { delta: hit.x - 16 - box.x - box.w, axis: 'x' as const },
          { delta: hit.x + hit.w + 16 - box.x, axis: 'x' as const },
          { delta: hit.y - 16 - box.y - box.h, axis: 'y' as const },
          { delta: hit.y + hit.h + 16 - box.y, axis: 'y' as const },
        ];
    let shifted: { x1: number; y1: number; x2: number; y2: number } | null = null;
    for (const candidate of [...candidates].sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta))) {
      shifted = tryShift(candidate.delta, candidate.axis);
      if (shifted) break;
    }
    if (!shifted) break;
    ({ x1, y1, x2, y2 } = shifted);
  }
  return { x1, y1, x2, y2 };
}

function textSize(text: string, fontSize: number, width?: number): { w: number; h: number } {
  const w = width ?? Math.min(820, Math.max(220, Math.round(text.length * fontSize * 0.62)));
  const lines = Math.max(1, Math.ceil(text.length / Math.max(8, Math.floor(w / (fontSize * 0.6)))));
  const h = Math.max(fontSize * 1.6, lines * fontSize * 1.45 + 20);
  return { w, h };
}

const CARD = { w: 400, h: 190, gapX: 60, gapY: 50, startX: 80, startY: 230, cols: 3 };

function flowCard(index: number): { x: number; y: number } {
  const row = Math.floor(index / CARD.cols);
  const col = index % CARD.cols;
  const visualCol = row % 2 === 0 ? col : CARD.cols - 1 - col;
  return {
    x: CARD.startX + visualCol * (CARD.w + CARD.gapX),
    y: CARD.startY + row * (CARD.h + CARD.gapY),
  };
}

const GENERIC_STEP = /^(مقدمة|مقدمه|الملخص|ملخص|الخلاصة|خلاصة|الاستنتاج|استنتاج|الختام|ختام|الخاتمة|التذكير|تذكير|المراجعة|مراجعة|الدرس)$/;

/** Turns a free-form request into a short board title. */
export function cleanTopic(prompt: string): string {
  const topic = prompt
    .replace(/^(اشرح|اشرحي|حضّر|حضري|حضّر لي|ارسم|ارسمي|درس|درس عن|علّمني|علمني)\s+/i, '')
    .split(/لطلاب|للطالب|للصف|في\s+\d+|بمدة|خلال/i)[0] ?? ''
  const cleaned = topic
    .replace(/[.؟!،,]+$/g, '')
    .trim();
  return (cleaned || prompt.trim() || 'الدرس').slice(0, 60);
}

/**
 * Small models often emit a vertical list of labels and arrows. Lay every
 * content step out as a card. Card positions depend on the step index, so a
 * streaming partial script never moves an earlier card.
 */
function normalizeFlowLayout(script: LessonScript, topic?: string): LessonScript {
  const allOps = script.steps.flatMap((step) => step.ops);
  const firstWrite = script.steps[0]?.ops.find((op) => op.op === 'write')?.text.trim();
  const title = (script.title
    ?? allOps.find((op) => op.op === 'title')?.title
    ?? firstWrite
    ?? (topic ? cleanTopic(topic) : undefined)
    ?? script.steps[0]?.title
    ?? 'الدرس').slice(0, 80);
  const seen = new Set<string>([title]);

  const titleStep: LessonStep = {
    title,
    say: script.steps[0]?.say ?? title,
    ops: [
      { op: 'title', title },
      { op: 'write', text: title, x: 500, y: 45, w: 600, fontSize: 44, bold: true, color: '#0f172a' },
    ],
  };

  const cards: Array<{ label: string; detail: string; say: string }> = [];
  script.steps.forEach((step) => {
    const writes = step.ops.filter((op): op is Extract<AiOp, { op: 'write' }> => op.op === 'write');
    const stepTitle = step.title.trim();
    const label = ((GENERIC_STEP.test(stepTitle) || stepTitle === title ? writes[0]?.text.trim() : stepTitle)
      || stepTitle
      || writes[0]?.text.trim()
      || '').slice(0, 80);
    if (!label || seen.has(label)) return;
    const detail = (writes
      .map((write) => write.text.trim())
      .filter((text) => text && text !== label && text !== title)
      .join(' → ')
      || step.say.split(/[.!?؟\n]/)[0]
      || '').trim().slice(0, 90);
    if (!detail) return;
    seen.add(label);
    cards.push({ label, detail, say: step.say });
  });

  // Keep the intro and closing visible when a model emits more steps than fit.
  const selected = cards.length <= 7 ? cards : [...cards.slice(0, 3), ...cards.slice(-4)];
  const steps: LessonStep[] = [titleStep];
  let previous: { x: number; y: number; index: number } | null = null;

  selected.forEach((card, cardIndex) => {
    const at = flowCard(cardIndex);
    const opsForCard: AiOp[] = [
      { op: 'rect', x: at.x, y: at.y, w: CARD.w, h: CARD.h, color: '#059669', fill: '#ecfdf5', strokeWidth: 3 },
      { op: 'write', text: card.label, x: at.x + 20, y: at.y + 14, w: 360, fontSize: 28, bold: true, color: '#065f46' },
      { op: 'write', text: card.detail, x: at.x + 20, y: at.y + 90, w: 360, fontSize: 20, color: '#334155' },
    ];
    if (previous) {
      const sameRow = Math.floor(cardIndex / CARD.cols) === Math.floor(previous.index / CARD.cols);
      if (sameRow) {
        const forward = Math.floor(cardIndex / CARD.cols) % 2 === 0;
        const y = at.y + CARD.h / 2;
        const x1 = forward ? previous.x + CARD.w : previous.x;
        const x2 = forward ? at.x : at.x + CARD.w;
        opsForCard.push({ op: 'line', x1, y1: y, x2, y2: y, arrow: true, color: '#059669' });
      } else {
        const x = at.x + CARD.w / 2;
        opsForCard.push({ op: 'line', x1: x, y1: previous.y + CARD.h, x2: x, y2: at.y, arrow: true, color: '#059669' });
      }
    }
    previous = { ...at, index: cardIndex };
    steps.push({ title: card.label, say: card.say, ops: opsForCard });
  });

  return { title, steps };
}

/**
 * Converts validated AI ops into the single BoardCommand path. Layout and
 * text-overlap avoidance happen here, in code, never in the model.
 */
export function opsToCommands(
  script: LessonScript,
  base: BoardDoc,
  options: { flowLayout?: boolean; topic?: string } = {},
): BoardCommand[] {
  const commands: BoardCommand[] = [];
  let working = base;
  const used = new Set<string>();

  const add = (element: BoardElement) => {
    const command: BoardCommand = { type: 'element.add', element };
    working = applyCommand(working, command);
    commands.push(command);
  };

  const effective = options.flowLayout ? normalizeFlowLayout(script, options.topic) : script;
  effective.steps.forEach((step, stepIndex) => {
    step.ops.forEach((op, opIndex) => {
      const prefix = `ai-${stepIndex + 1}-${opIndex + 1}`;
      switch (op.op) {
        case 'title': {
          const command: BoardCommand = { type: 'board.title', title: op.title };
          working = applyCommand(working, command);
          commands.push(command);
          break;
        }
        case 'clear':
          // A lesson must never wipe the board. Clearing is a user action.
          break;
        case 'erase': {
          // Only agent-owned elements may be erased by a model.
          const ids = op.ids.filter((id) => id.startsWith('ai-') && working.elements.some((element) => element.id === id));
          if (ids.length > 0) {
            const command: BoardCommand = { type: 'element.delete', ids };
            working = applyCommand(working, command);
            commands.push(command);
          }
          break;
        }
        case 'write': {
          const fontSize = op.fontSize ?? 30;
          const size = textSize(op.text, fontSize, op.w);
          const spot = findFreeSpot(working, size.w, size.h, { x: op.x ?? 80, y: op.y ?? 120 });
          add({
            id: idFor(`${prefix}-text`, base, used),
            kind: 'text',
            ...spot,
            ...size,
            text: op.text,
            color: op.color ?? '#0f172a',
            fontSize,
            align: 'start',
            bold: op.bold ?? false,
          });
          break;
        }
        case 'sticky': {
          const w = op.w ?? 260;
          const h = op.h ?? 180;
          const spot = findFreeSpot(working, w, h, { x: op.x ?? 900, y: op.y ?? 120 });
          add({
            id: idFor(`${prefix}-sticky`, base, used),
            kind: 'sticky',
            ...spot,
            w,
            h,
            text: op.text,
            color: op.color ?? '#fef08a',
            textColor: '#0f172a',
            fontSize: 22,
          });
          break;
        }
        case 'tool': {
          const w = op.w ?? 340;
          const h = op.h ?? 190;
          const spot = findFreeSpot(working, w, h, { x: op.x ?? 900, y: op.y ?? 120 });
          add({
            id: idFor(`${prefix}-${op.tool}`, base, used),
            kind: 'tool',
            tool: op.tool,
            title: op.title,
            ...(op.region ? { region: op.region } : {}),
            ...(op.pins ? { pins: op.pins } : {}),
            ...(op.element ? { element: op.element } : {}),
            ...spot,
            w,
            h,
          });
          break;
        }
        case 'line': {
          const line = avoidTextForLine(working.elements, op);
          add({
            id: idFor(`${prefix}-line`, base, used),
            kind: 'line',
            ...line,
            color: op.color ?? '#0f172a',
            strokeWidth: op.width ?? 3,
            arrow: op.arrow ?? false,
          });
          break;
        }
        case 'rect':
        case 'ellipse':
          add({
            id: idFor(`${prefix}-${op.op}`, base, used),
            kind: 'shape',
            shape: op.op,
            x: op.x,
            y: op.y,
            w: op.w,
            h: op.h,
            color: op.color ?? '#0f172a',
            fill: op.fill ?? 'transparent',
            strokeWidth: op.strokeWidth ?? 3,
          });
          break;
        case 'path':
          add({
            id: idFor(`${prefix}-path`, base, used),
            kind: 'stroke',
            tool: 'pen',
            points: op.points,
            color: op.color ?? '#0f172a',
            width: op.width ?? 3,
          });
          break;
        default: {
          const exhaustive: never = op;
          throw new AiProtocolError(`unsupported op: ${JSON.stringify(exhaustive)}`);
        }
      }
    });
  });

  return commands;
}

export function scriptSummary(script: LessonScript): string {
  return script.steps
    .map((step, index) => `${index + 1}. ${step.title} — ${step.ops.length} عملية`)
    .join('\n');
}

export function estimateOps(script: LessonScript): number {
  return script.steps.reduce((total, step) => total + step.ops.length, 0);
}
