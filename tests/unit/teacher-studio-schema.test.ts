import { describe, expect, it } from 'vitest';
import { parseStudioReply, normalizeStudio } from '../../services/ai/teacherAgent/studio/schemas';
import { buildStudioChunks, resolveCites, hashText, sourceHash, type StudioChunk } from '../../services/ai/teacherAgent/studio/sources';
import { generateStudio, studioCacheKey, buildStudioPrompt } from '../../services/ai/teacherAgent/studio/generate';

const chunks: StudioChunk[] = [
  { id: 'S1', origin: 'pdf', label: 'Cells.pdf · part 1', text: 'Cells are the basic unit of life.' },
  { id: 'S2', origin: 'pdf', label: 'Cells.pdf · part 2', text: 'Mitochondria make energy.' },
  { id: 'S3', origin: 'board', label: 'Board', text: 'Photosynthesis notes.' },
];
const ids = chunks.map((c) => c.id);

const summaryReply = (cites: unknown) => JSON.stringify({
  title: 'Cells',
  short: 'Cells are the unit of life.',
  sections: [{ heading: 'Basics', text: 'Cells build everything.', cites }],
});

describe('studio schema and repair', () => {
  it('accepts a complete summary and keeps only known citations', () => {
    const res = parseStudioReply('summary', summaryReply(['S1', 'S9']), ids);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect((res.data as { sections: Array<{ cites: string[] }> }).sections[0].cites).toEqual(['S1']);
    }
  });

  it('repairs a reply wrapped in prose and a trailing comma', () => {
    const raw = `Here you go:\n\`\`\`json\n{"title":"Cells","short":"Unit of life.","sections":[{"heading":"A","text":"B","cites":["S1"],}]}\n\`\`\``;
    expect(parseStudioReply('summary', raw, ids).ok).toBe(true);
  });

  it('rejects a reply cut off in the middle (no partial output)', () => {
    const raw = '{"title":"Cells","short":"Unit of li';
    expect(parseStudioReply('summary', raw, ids)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('rejects a whole object when one required part is invalid', () => {
    const bad = JSON.stringify({ title: 'Cells', short: 'x', sections: [] });
    expect(parseStudioReply('summary', bad, ids)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('rejects text that has no object at all', () => {
    expect(parseStudioReply('quiz', 'sorry, I cannot help', ids)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('turns numeric citations and bracketed ids into S-ids', () => {
    const value = normalizeStudio('summary', JSON.parse(summaryReply([1, '[S2]'])), ids) as {
      sections: Array<{ cites: string[] }>;
    };
    expect(value.sections[0].cites).toEqual(['S1', 'S2']);
  });

  it('maps an MCQ answer written as option text or letter to its index', () => {
    const quiz = (answer: string) => JSON.stringify({
      title: 'Q',
      questions: [
        { type: 'mcq', question: 'a', options: ['Red', 'Green', 'Blue', 'Gold'], answer, explanation: 'e', cites: [] },
        { type: 'short', question: 'b', answer: 'energy', explanation: 'e', cites: [] },
        { type: 'short', question: 'c', answer: 'unit', explanation: 'e', cites: [] },
      ],
    });
    const byText = parseStudioReply('quiz', quiz('Blue'), ids);
    const byLetter = parseStudioReply('quiz', quiz('d'), ids);
    expect(byText.ok && (byText.data as { questions: Array<{ answer: number }> }).questions[0].answer).toBe(2);
    expect(byLetter.ok && (byLetter.data as { questions: Array<{ answer: number }> }).questions[0].answer).toBe(3);
  });

  it('requires exactly four options for an MCQ question', () => {
    const raw = JSON.stringify({
      title: 'Q',
      questions: [
        { type: 'mcq', question: 'a', options: ['1', '2'], answer: 0, explanation: 'e', cites: [] },
        { type: 'short', question: 'b', answer: 'x', explanation: 'e', cites: [] },
        { type: 'short', question: 'c', answer: 'y', explanation: 'e', cites: [] },
      ],
    });
    expect(parseStudioReply('quiz', raw, ids).ok).toBe(false);
  });
});

describe('studio sources and citations', () => {
  it('numbers passages and labels them with the file name and part', () => {
    const built = buildStudioChunks({
      docs: [{ id: 'd1', name: 'Cells.pdf', kind: 'pdf', text: 'Cells are small.\n\nMitochondria make energy.', addedAt: 0 } as never],
      includeBoard: true,
      boardText: 'Board line',
      isAr: false,
    });
    expect(built.map((c) => c.id)).toEqual(built.map((_, i) => `S${i + 1}`));
    expect(built[0].label).toMatch(/^Cells\.pdf · part \d+$/);
    expect(built.at(-1)?.origin).toBe('board');
  });

  it('returns nothing when no source has text', () => {
    expect(buildStudioChunks({ docs: [], includeBoard: false, isAr: true })).toEqual([]);
  });

  it('resolves citation chips and drops unknown ids', () => {
    expect(resolveCites(['S2', 'S2', 'S7'], chunks).map((c) => c.id)).toEqual(['S2']);
  });

  it('changes the source hash when a passage changes', () => {
    const changed = chunks.map((c, i) => (i === 1 ? { ...c, text: 'Changed.' } : c));
    expect(sourceHash(chunks)).not.toBe(sourceHash(changed));
    expect(hashText('abc')).toBe(hashText('abc'));
  });

  it('builds a cache key per kind and language', () => {
    expect(studioCacheKey('quiz', 'ar', chunks)).not.toBe(studioCacheKey('quiz', 'en', chunks));
    expect(studioCacheKey('quiz', 'ar', chunks)).not.toBe(studioCacheKey('cards', 'ar', chunks));
  });

  it('asks for Arabic output when the language is Arabic', () => {
    const { system } = buildStudioPrompt('summary', chunks, 'ar');
    expect(system).toContain('Arabic');
  });
});

describe('studio generator', () => {
  it('retries once after a bad reply and returns the good one', async () => {
    const replies = ['not json at all', summaryReply(['S1'])];
    const res = await generateStudio('summary', {
      chunks,
      language: 'en',
      retryDelayMs: 0,
      ask: async () => replies.shift() ?? null,
    });
    expect(res.ok).toBe(true);
  });

  it('reports unreachable when the route never answers', async () => {
    const res = await generateStudio('summary', {
      chunks,
      language: 'en',
      retryDelayMs: 0,
      ask: async () => null,
    });
    expect(res).toEqual({ ok: false, reason: 'unreachable' });
  });

  it('reports empty without calling the route when there are no sources', async () => {
    let called = false;
    const res = await generateStudio('summary', {
      chunks: [],
      language: 'en',
      ask: async () => { called = true; return null; },
    });
    expect(res).toEqual({ ok: false, reason: 'empty' });
    expect(called).toBe(false);
  });

  it('stops quietly when cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    const res = await generateStudio('summary', { chunks, language: 'en', signal: controller.signal, ask: async () => summaryReply(['S1']) });
    expect(res).toEqual({ ok: false, reason: 'cancelled' });
  });
});
