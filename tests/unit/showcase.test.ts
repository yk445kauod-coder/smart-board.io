import { describe, expect, it } from 'vitest';
import { buildShowcaseDoc } from '../../shared/board/engine/showcase';
import { outlineToPath } from '../../src/board/engine/render';

describe('showcase board', () => {
  it('drops no elements and includes 30 shapes', () => {
    const { doc, dropped } = buildShowcaseDoc();
    expect(dropped).toBe(0);
    expect(doc.elements.filter((e) => e.kind === 'shape').length).toBeGreaterThanOrEqual(30);
    expect(doc.elements.filter((e) => e.kind === 'line' && e.id.startsWith('sc-c')).length).toBe(5);
  });
});

describe('outlineToPath', () => {
  it('builds closed quadratic path data', () => {
    const d = outlineToPath([[0, 0], [10, 0], [10, 10]]);
    expect(d.startsWith('M 0 0 Q')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(outlineToPath([])).toBe('');
  });
});
