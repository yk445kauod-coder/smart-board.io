import { z } from 'zod';
import { extractJsonObject } from '../schema';
import { repairJsonDetailed } from '../jsonRepair';
import { normalizeForMatch, type StudioChunk } from './sources';

/**
 * Output contracts for each Studio generator. A reply is accepted only when the
 * whole object validates; a partial object is never shown.
 */

const str = (max: number) => z.string().trim().min(1).max(max);
const cites = z.array(z.string().trim().max(8)).max(4).default([]);

export const SummarySchema = z.object({
  title: str(120),
  short: str(700),
  sections: z.array(z.object({ heading: str(100), text: str(500), cites })).min(1).max(6),
});

export const GuideSchema = z.object({
  title: str(120),
  terms: z.array(z.object({ term: str(80), meaning: str(300), cites })).min(3).max(12),
  questions: z.array(str(200)).max(5).default([]),
});

export const CardsSchema = z.object({
  title: str(120),
  cards: z.array(z.object({ front: str(160), back: str(300), cites })).min(3).max(15),
});

export const QuizSchema = z.object({
  title: str(120),
  questions: z.array(z.discriminatedUnion('type', [
    z.object({
      type: z.literal('mcq'),
      question: str(260),
      options: z.array(str(140)).length(4),
      answer: z.number().int().min(0).max(3),
      explanation: str(320),
      cites,
    }),
    z.object({
      type: z.literal('short'),
      question: str(260),
      answer: str(240),
      explanation: str(320),
      cites,
    }),
  ])).min(3).max(10),
});

export const AudioSchema = z.object({
  title: str(120),
  lines: z.array(z.object({ speaker: z.enum(['teacher', 'student']), text: str(260) })).min(4).max(14),
});

export const MindMapSchema = z.object({
  center: str(120),
  branches: z.array(z.object({ label: str(120), children: z.array(str(120)).max(4).optional() })).min(2).max(8),
});

export const STUDIO_SCHEMAS = {
  summary: SummarySchema,
  guide: GuideSchema,
  cards: CardsSchema,
  quiz: QuizSchema,
  audio: AudioSchema,
  mindmap: MindMapSchema,
} as const;

export type StudioKind = keyof typeof STUDIO_SCHEMAS;

export interface StudioData {
  summary: z.infer<typeof SummarySchema>;
  guide: z.infer<typeof GuideSchema>;
  cards: z.infer<typeof CardsSchema>;
  quiz: z.infer<typeof QuizSchema>;
  audio: z.infer<typeof AudioSchema>;
  mindmap: z.infer<typeof MindMapSchema>;
}

export type StudioQuizQuestion = StudioData['quiz']['questions'][number];

/**
 * Fixes only what is safe to fix without guessing: citation ids written as
 * numbers or in brackets, citations to passages that do not exist (dropped),
 * an MCQ answer written as the option text or a letter, and a missing type.
 */
export function normalizeStudio(kind: StudioKind, value: Record<string, unknown>, knownIds: string[]): Record<string, unknown> {
  const ids = new Set(knownIds);
  const fixCites = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(fixCites);
      return;
    }
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (key === 'cites' && Array.isArray(record[key])) {
        record[key] = (record[key] as unknown[])
          .map((c) => (typeof c === 'number' ? `S${c}` : String(c).trim().toUpperCase().replace(/^\[|\]$/g, '')))
          .filter((c) => ids.has(c));
      } else {
        fixCites(record[key]);
      }
    }
  };
  fixCites(value);

  if (kind === 'quiz' && Array.isArray(value.questions)) {
    for (const q of value.questions as Record<string, unknown>[]) {
      if (!q || typeof q !== 'object') continue;
      if (!q.type && Array.isArray(q.options)) q.type = 'mcq';
      if (q.type !== 'mcq' || !Array.isArray(q.options) || typeof q.answer !== 'string') continue;
      const answer = normalizeForMatch(q.answer);
      let index = (q.options as unknown[]).findIndex((o) => normalizeForMatch(String(o)) === answer);
      if (index < 0 && /^[a-d]$/i.test(answer)) index = answer.toLowerCase().charCodeAt(0) - 97;
      if (index < 0 && /^[1-4]$/.test(answer)) index = Number(answer) - 1;
      if (index >= 0) q.answer = index;
    }
  }
  return value;
}

export type StudioParse =
  | { ok: true; data: unknown }
  | { ok: false; reason: 'malformed' | 'invalid' };

/**
 * Reads one model reply: finds the JSON object (repairing small damage), checks
 * that it was not cut off, normalizes it, and validates the whole thing against
 * the kind's schema.
 */
export function parseStudioReply(kind: StudioKind, raw: string, knownIds: string[]): StudioParse {
  const start = raw.indexOf('{');
  if (start < 0) return { ok: false, reason: 'malformed' };
  const end = raw.lastIndexOf('}');
  const body = raw.slice(start, end >= start ? end + 1 : undefined);
  const repaired = repairJsonDetailed(body);
  // A reply cut off mid-object is never shown, even if a repair could close it.
  if (repaired.truncated) return { ok: false, reason: 'malformed' };
  let value: unknown;
  try {
    value = JSON.parse(repaired.text);
  } catch {
    value = extractJsonObject(raw);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, reason: 'malformed' };

  const normalized = normalizeStudio(kind, value as Record<string, unknown>, knownIds);
  const parsed = STUDIO_SCHEMAS[kind].safeParse(normalized);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, reason: 'invalid' };
}

/** Ids the model may cite, taken from the passages it was given. */
export function knownIdsOf(chunks: StudioChunk[]): string[] {
  return chunks.map((c) => c.id);
}
