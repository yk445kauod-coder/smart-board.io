import { describe, expect, it } from 'vitest';
import { emptyDoc } from '../../shared/board/model';
import { parseLiveRow } from '../../src/live/useLiveBoard';

describe('live board parsing', () => {
  it('accepts a valid JSONB board document', () => {
    const parsed = parseLiveRow({
      id: 'a',
      title: 'درس مباشر',
      doc: emptyDoc(),
      updated_at: '2026-12-01T00:00:00.000Z',
    });
    expect(parsed?.title).toBe('درس مباشر');
    expect(parsed?.doc.elements).toEqual([]);
    expect(parsed?.updatedAt).toBe('2026-12-01T00:00:00.000Z');
  });

  it('parses stringified JSONB and rejects invalid documents', () => {
    const parsed = parseLiveRow({ title: 'x', doc: JSON.stringify(emptyDoc()) });
    expect(parsed?.doc.elements).toEqual([]);
    expect(parseLiveRow({ title: 'x', doc: { elements: 'nope' } })).toBeNull();
    expect(parseLiveRow({ title: 'x', doc: '{broken' })).toBeNull();
    expect(parseLiveRow(null)).toBeNull();
  });
});
