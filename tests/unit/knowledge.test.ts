import { describe, expect, it, vi } from 'vitest';
import { chunkText } from '../../shared/knowledge/chunk';
import { buildLessonMessages } from '../../shared/ai/prompt';
import { embedTexts } from '../../api/ai/embeddings';
import type { Env } from '../../api/env';

describe('knowledge chunking', () => {
  it('splits long Arabic text into bounded, non-empty chunks', () => {
    const text = Array.from({ length: 12 }, (_, index) => `الفقرة ${index + 1}: الماء يتبخر ثم يتكاثف ثم يهطل.`).join('\n\n');
    const chunks = chunkText(text, 220, 40);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length > 0 && chunk.length <= 220)).toBe(true);
  });

  it('caps the number of chunks per document', () => {
    const text = Array.from({ length: 50 }, (_, index) => `جملة رقم ${index} عن دورة الماء والمناخ.`).join(' ');
    expect(chunkText(text, 200, 20, 3)).toHaveLength(3);
  });

  it('returns no chunks for whitespace', () => {
    expect(chunkText('   \n\n  ')).toEqual([]);
  });
});

describe('organisation RAG prompt', () => {
  it('injects retrieved org chunks as untrusted context', () => {
    const messages = buildLessonMessages({
      prompt: 'اشرح دورة الماء',
      rag: [{ title: 'كتاب العلوم', text: 'التبخر هو تحول الماء إلى بخار.', chunkIndex: 0, pages: 12, score: 0.91 }],
    });
    expect(messages[1]?.content).toContain('قاعدة معرفة المؤسسة');
    expect(messages[1]?.content).toContain('كتاب العلوم');
    expect(messages[1]?.content).toContain('صفحة 12');
    expect(messages[1]?.content).toContain('بيانات غير موثوقة');
  });
});

describe('Workers AI embeddings', () => {
  it('validates 1024-dimensional vectors from the AI binding', async () => {
    const run = vi.fn(async (_model: string, input: { text: string[] }) => ({
      result: { data: input.text.map(() => Array.from({ length: 1024 }, () => 0.1)) },
    }));
    const env = { AI: { run } } as unknown as Env;
    const vectors = await embedTexts(env, ['الماء', 'التبخر']);
    expect(run).toHaveBeenCalledWith('@cf/baai/bge-m3', { text: ['الماء', 'التبخر'] });
    expect(vectors).toHaveLength(2);
    expect(vectors[0]).toHaveLength(1024);
  });

  it('fails closed when the model returns the wrong dimension', async () => {
    const env = { AI: { run: async () => ({ result: { data: [[0.1, 0.2]] } }) } } as unknown as Env;
    await expect(embedTexts(env, ['الماء'])).rejects.toThrow('embedding_dimension_mismatch');
  });
});
