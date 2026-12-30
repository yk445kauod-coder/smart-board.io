import type { KnowledgeDoc } from '../../../types';
import { retrieveFromKnowledge } from '../../knowledge';
import { neutralizeDocText } from '../../../lib/sanitize';

/**
 * Pulls the most relevant passages from the teacher's own uploaded files for one
 * request. The passages go into the prompt with their file names, so the model
 * can say "from your file X". The teacher only ever sees plain file references.
 */

export const MATERIAL_TOP_K = 4;
const MATERIAL_MAX_CHARS = 4000;

export interface TeacherMaterial {
  /** Block to add to the user prompt. Empty when nothing matched. */
  block: string;
  /** File names used, in order of relevance, without duplicates. */
  sources: string[];
}

/** Null when the teacher has no files at all (no material to talk about). */
export function buildTeacherMaterial(query: string, docs: KnowledgeDoc[] | undefined): TeacherMaterial | null {
  if (!docs || docs.length === 0) return null;
  let hits: ReturnType<typeof retrieveFromKnowledge> = [];
  try {
    hits = retrieveFromKnowledge(query, docs, MATERIAL_TOP_K);
  } catch {
    // Retrieval problems must never block the lesson; the turn simply goes on without files.
    return null;
  }
  if (hits.length === 0) return { block: '', sources: [] };

  let used = 0;
  const parts: string[] = [];
  const sources: string[] = [];
  for (const hit of hits) {
    const text = neutralizeDocText(hit.text.trim());
    if (!text) continue;
    if (used + text.length > MATERIAL_MAX_CHARS) break;
    used += text.length;
    parts.push(`[Source: ${hit.docName}]\n${text}`);
    if (!sources.includes(hit.docName)) sources.push(hit.docName);
  }
  if (parts.length === 0) return { block: '', sources: [] };
  return {
    block: [
      '=== Teacher files (use these facts first when relevant; name the file in the explanation) ===',
      parts.join('\n\n'),
      '=== End of teacher files ===',
    ].join('\n'),
    sources,
  };
}
