import { describe, expect, it } from 'vitest';
import { VISUAL_TEMPLATES } from '../../shared/ai/visuals';
import { BoardDoc } from '../../shared/board/model';
import { templateBoardDoc } from '../../src/board/templateGallery';

describe('template gallery', () => {
  it('turns every built-in lesson template into a valid board', () => {
    expect(VISUAL_TEMPLATES.length).toBeGreaterThanOrEqual(7);
    for (const template of VISUAL_TEMPLATES) {
      const doc = templateBoardDoc(template);
      expect(() => BoardDoc.parse(doc), template.id).not.toThrow();
      expect(doc.title, template.id).toBe(template.title);
      expect(doc.elements.length, template.id).toBeGreaterThan(5);
    }
  });

  it('keeps the water-cycle template visual and Arabic', () => {
    const template = VISUAL_TEMPLATES.find((item) => item.id === 'water-cycle');
    expect(template).toBeDefined();
    const doc = templateBoardDoc(template!);
    expect(doc.elements.some((element) => element.kind === 'line' || element.kind === 'shape')).toBe(true);
    const text = doc.elements
      .filter((element) => element.kind === 'text')
      .map((element) => element.kind === 'text' ? element.text : '')
      .join(' ');
    expect(text).toContain('تبخر');
  });
});
