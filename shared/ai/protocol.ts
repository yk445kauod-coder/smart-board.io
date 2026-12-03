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

/** Parses a model response into a validated lesson script. Throws AiProtocolError. */
export function parseLessonScript(input: unknown): LessonScript {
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

function textSize(text: string, fontSize: number, width?: number): { w: number; h: number } {
  const w = width ?? Math.min(820, Math.max(220, Math.round(text.length * fontSize * 0.62)));
  const lines = Math.max(1, Math.ceil(text.length / Math.max(8, Math.floor(w / (fontSize * 0.6)))));
  const h = Math.max(fontSize * 1.6, lines * fontSize * 1.45 + 20);
  return { w, h };
}

/**
 * Converts validated AI ops into the single BoardCommand path. Layout and
 * text-overlap avoidance happen here, in code, never in the model.
 */
export function opsToCommands(script: LessonScript, base: BoardDoc): BoardCommand[] {
  const commands: BoardCommand[] = [];
  let working = base;
  const used = new Set<string>();

  const add = (element: BoardElement) => {
    const command: BoardCommand = { type: 'element.add', element };
    working = applyCommand(working, command);
    commands.push(command);
  };

  script.steps.forEach((step, stepIndex) => {
    step.ops.forEach((op, opIndex) => {
      const prefix = `ai-${stepIndex + 1}-${opIndex + 1}`;
      switch (op.op) {
        case 'title': {
          const command: BoardCommand = { type: 'board.title', title: op.title };
          working = applyCommand(working, command);
          commands.push(command);
          break;
        }
        case 'clear': {
          const command: BoardCommand = { type: 'board.clear' };
          working = applyCommand(working, command);
          commands.push(command);
          break;
        }
        case 'erase': {
          const ids = op.ids.filter((id) => working.elements.some((element) => element.id === id));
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
        case 'line':
          add({
            id: idFor(`${prefix}-line`, base, used),
            kind: 'line',
            x1: op.x1,
            y1: op.y1,
            x2: op.x2,
            y2: op.y2,
            color: op.color ?? '#0f172a',
            strokeWidth: op.width ?? 3,
            arrow: op.arrow ?? false,
          });
          break;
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
