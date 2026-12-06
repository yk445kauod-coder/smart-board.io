import { RAG_CHUNK_CHARS, RAG_CHUNK_OVERLAP, RAG_MAX_CHUNKS_PER_DOC } from './model';

function normalize(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Splits on paragraph and sentence boundaries before falling back to a hard
 * cut. A small overlap keeps a definition that straddles a boundary usable.
 */
export function chunkText(
  text: string,
  maxChars = RAG_CHUNK_CHARS,
  overlap = RAG_CHUNK_OVERLAP,
  maxChunks = RAG_MAX_CHUNKS_PER_DOC,
): string[] {
  const clean = normalize(text);
  if (!clean) return [];
  const safeMax = Math.max(200, Math.floor(maxChars));
  const safeOverlap = Math.max(0, Math.min(Math.floor(overlap), Math.floor(safeMax / 3)));
  const pieces: string[] = [];
  for (const paragraph of clean.split(/\n{2,}/)) {
    if (paragraph.length <= safeMax) {
      if (paragraph.trim()) pieces.push(paragraph.trim());
      continue;
    }
    const sentences = paragraph.split(/(?<=[.!?؟])\s+/);
    let current = '';
    for (const sentence of sentences) {
      const next = current ? `${current} ${sentence}` : sentence;
      if (next.length <= safeMax) {
        current = next;
        continue;
      }
      if (current.trim()) pieces.push(current.trim());
      if (sentence.length <= safeMax) {
        current = sentence;
      } else {
        for (let start = 0; start < sentence.length; start += safeMax) {
          const slice = sentence.slice(start, start + safeMax).trim();
          if (slice) pieces.push(slice);
        }
        current = '';
      }
    }
    if (current.trim()) pieces.push(current.trim());
  }

  const chunks: string[] = [];
  for (const piece of pieces) {
    const prefix = chunks.length > 0 && safeOverlap > 0
      ? chunks[chunks.length - 1]!.slice(-safeOverlap)
      : '';
    const candidate = prefix ? `${prefix} ${piece}` : piece;
    if (candidate.length <= safeMax) {
      chunks.push(candidate);
    } else {
      if (prefix) chunks.push(prefix);
      chunks.push(piece.slice(0, safeMax));
    }
    if (chunks.length >= maxChunks) break;
  }
  return chunks.slice(0, maxChunks).map((chunk) => chunk.trim()).filter(Boolean);
}
