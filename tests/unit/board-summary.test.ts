import { describe, expect, it } from 'vitest';
import { emptyDoc, type BoardDoc } from '../../shared/board/model';
import { boardSummary, selectionDetail } from '../../shared/ai/boardSummary';

function docWithSelection(): { doc: BoardDoc; selection: BoardDoc['elements'][number] } {
  const selection = {
    id: 'ai-2-1-text',
    kind: 'text' as const,
    x: 120,
    y: 240,
    w: 300,
    h: 48,
    text: 'دورة الماء تبدأ بالتبخر',
    color: '#0f172a',
    fontSize: 28,
    align: 'start' as const,
    bold: false,
  };
  return { doc: { ...emptyDoc('دورة الماء'), elements: [selection] }, selection };
}

describe('boardSummary', () => {
  it('passes the selected element id, kind, bounds and text to the agent', () => {
    const { doc, selection } = docWithSelection();
    const summary = boardSummary(doc, selection);
    expect(summary).toContain('id=ai-2-1-text');
    expect(summary).toContain('kind=text');
    expect(summary).toContain('x=120 y=240 w=300 h=48');
    expect(summary).toContain('دورة الماء تبدأ بالتبخر');
  });

  it('does not invent a selected element when nothing is selected', () => {
    const { doc } = docWithSelection();
    expect(boardSummary(doc, null)).not.toContain('العنصر المحدد');
  });

  it('describes non-text selections without leaking image data', () => {
    expect(selectionDetail({
      id: 'img-1', kind: 'image', x: 0, y: 0, w: 100, h: 80,
      src: 'data:image/png;base64,secret', alt: 'رسم توضيحي',
    })).toBe('صورة: رسم توضيحي');
  });
});
