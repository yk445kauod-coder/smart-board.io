import type { KnowledgeDoc } from '../../../../types';
import { chunkText, retrieveFromKnowledge } from '../../../knowledge';
import { neutralizeDocText } from '../../../../lib/sanitize';

/**
 * Source picking for the Studio. Every output is built from numbered passages
 * ("S1", "S2", ...). Each passage keeps a human label (file name and part number,
 * or the board / the pasted notes) so the citations can be shown as chips.
 * Page numbers are not stored with the uploaded text, so the "part" is the
 * chunk number inside the file.
 */

export type StudioOrigin = 'pdf' | 'board' | 'notes';

export interface StudioChunk {
  id: string;
  origin: StudioOrigin;
  label: string;
  text: string;
}

export const STUDIO_MAX_CHARS = 6000;
export const STUDIO_MAX_PDF_CHUNKS = 8;
const PASSAGE_MAX_CHARS = 1600;

export interface StudioInputs {
  docs: KnowledgeDoc[];
  /** Ids of the files the member ticked. Undefined means every file. */
  selectedDocIds?: string[];
  includeBoard: boolean;
  boardText?: string;
  notes?: string;
  /** Retrieval query for long files. The Studio uses a general study query. */
  query?: string;
  isAr: boolean;
}

export const STUDIO_DEFAULT_QUERY = 'main ideas key concepts definitions important facts';

interface PickedPassage {
  docName: string;
  part: number;
  text: string;
}

/** Part number (1-based) of a passage inside its file, using the same chunking the search index uses. */
function partOf(doc: KnowledgeDoc, passage: string): number {
  const index = chunkText(doc.text).indexOf(passage);
  return index < 0 ? 1 : index + 1;
}

/**
 * Up to k passages from the chosen files. Short files are used whole. For longer
 * files the existing BM25 retrieval picks the best matches; if it finds nothing,
 * passages are spread evenly across the file so the summary still covers it.
 */
export function pickPdfPassages(docs: KnowledgeDoc[], query: string, k = STUDIO_MAX_PDF_CHUNKS): PickedPassage[] {
  if (docs.length === 0) return [];
  const all: PickedPassage[] = [];
  for (const doc of docs) {
    chunkText(doc.text).forEach((text, i) => all.push({ docName: doc.name, part: i + 1, text }));
  }
  if (all.length <= k) return all;

  const q = query.trim();
  let hits: ReturnType<typeof retrieveFromKnowledge> = [];
  if (q) {
    try {
      hits = retrieveFromKnowledge(q, docs, k);
    } catch {
      hits = [];
    }
  }
  if (hits.length > 0) {
    return hits.map((hit) => {
      const doc = docs.find((d) => d.id === hit.docId);
      return { docName: hit.docName, part: doc ? partOf(doc, hit.text) : 1, text: hit.text };
    });
  }
  const step = all.length / k;
  return Array.from({ length: k }, (_, i) => all[Math.floor(i * step)]);
}

/** Builds the numbered passages for one Studio run. Empty when there is nothing to read. */
export function buildStudioChunks(inputs: StudioInputs): StudioChunk[] {
  const docs = (inputs.docs ?? []).filter((d) => d.text?.trim()
    && (!inputs.selectedDocIds || inputs.selectedDocIds.includes(d.id)));
  const part = inputs.isAr ? 'جزء' : 'part';
  const drafts: Array<{ origin: StudioOrigin; label: string; text: string }> = [];

  for (const picked of pickPdfPassages(docs, inputs.query ?? STUDIO_DEFAULT_QUERY)) {
    drafts.push({ origin: 'pdf', label: `${picked.docName} · ${part} ${picked.part}`, text: picked.text });
  }
  if (inputs.includeBoard && inputs.boardText?.trim()) {
    drafts.push({ origin: 'board', label: inputs.isAr ? 'السبورة' : 'Board', text: inputs.boardText.trim() });
  }
  if (inputs.notes?.trim()) {
    chunkText(inputs.notes.trim(), 1200).slice(0, 4).forEach((text, i) => {
      drafts.push({ origin: 'notes', label: `${inputs.isAr ? 'ملاحظاتك' : 'Your notes'} · ${part} ${i + 1}`, text });
    });
  }

  const kept: StudioChunk[] = [];
  let used = 0;
  for (const draft of drafts) {
    const text = neutralizeDocText(draft.text).slice(0, PASSAGE_MAX_CHARS).trim();
    if (!text) continue;
    if (used + text.length > STUDIO_MAX_CHARS) break;
    used += text.length;
    kept.push({ id: `S${kept.length + 1}`, origin: draft.origin, label: draft.label, text });
  }
  return kept;
}

/** Plain text for matching and hashing: no diacritics, no punctuation, lower case. */
export function normalizeForMatch(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** 32-bit FNV-1a over a string, as base 36. Used only as a cache key. */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Changes when any passage, its label or its order changes. */
export function sourceHash(chunks: StudioChunk[]): string {
  return hashText(chunks.map((c) => `${c.origin}|${c.label}|${c.text}`).join('\n\u0001'));
}

/** Citation chips for the ids a generated item names. Unknown ids are ignored. */
export function resolveCites(ids: string[] | undefined, chunks: StudioChunk[]): StudioChunk[] {
  if (!ids || ids.length === 0) return [];
  const seen = new Set<string>();
  const out: StudioChunk[] = [];
  for (const id of ids) {
    const chunk = chunks.find((c) => c.id === id);
    if (chunk && !seen.has(id)) {
      seen.add(id);
      out.push(chunk);
    }
  }
  return out;
}

/** The numbered block that goes into the prompt. */
export function sourcesBlock(chunks: StudioChunk[]): string {
  return chunks.map((c) => `[${c.id}] ${c.label}\n${c.text}`).join('\n\n');
}
