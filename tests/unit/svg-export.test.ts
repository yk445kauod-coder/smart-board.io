import { describe, expect, it } from 'vitest';
import { BoardSlide, type BoardElement } from '../../shared/board/model';
import { slideSvg } from '../../src/board/exportSvg';

const elements: BoardElement[] = [
  { id: 's1', kind: 'stroke', tool: 'pen', points: [{ x: 10, y: 10 }, { x: 30, y: 40 }], color: '#0f172a', width: 3 },
  { id: 't1', kind: 'text', x: 40, y: 50, w: 300, h: 80, text: 'الماء <script>alert(1)</script>', color: '#0f172a', fontSize: 24, align: 'start', bold: true },
  { id: 'r1', kind: 'shape', shape: 'rect', x: 100, y: 100, w: 200, h: 100, color: '#2563eb', fill: '#dbeafe', strokeWidth: 3 },
  { id: 'e1', kind: 'shape', shape: 'ellipse', x: 400, y: 100, w: 120, h: 80, color: '#059669', fill: 'transparent', strokeWidth: 3 },
  { id: 'g1', kind: 'shape', shape: 'triangle', x: 600, y: 100, w: 100, h: 90, color: '#b91c1c', fill: 'transparent', strokeWidth: 3 },
  { id: 'l1', kind: 'line', x1: 10, y1: 200, x2: 200, y2: 300, color: '#059669', strokeWidth: 4, arrow: true },
  { id: 'n1', kind: 'sticky', x: 300, y: 200, w: 220, h: 140, text: 'فكرة', color: '#fef08a', textColor: '#0f172a', fontSize: 22 },
  { id: 'tool1', kind: 'tool', x: 900, y: 120, w: 300, h: 180, tool: 'atlas', title: 'خريطة مصر' },
  { id: 'sim1', kind: 'interactive', x: 900, y: 340, w: 300, h: 180, title: 'بندول', html: '<div></div>' },
  { id: 'img1', kind: 'image', x: 900, y: 560, w: 300, h: 180, src: 'javascript:alert(1)', alt: '' },
  { id: 'img2', kind: 'image', x: 1200, y: 560, w: 200, h: 120, src: 'https://upload.wikimedia.org/a.png', alt: '' },
];

describe('SVG export', () => {
  const slide = BoardSlide.parse({ id: 's', title: 'درس', background: '#ffffff', elements, document: '', mode: 'canvas' });

  it('renders every board element type as SVG', () => {
    const svg = slideSvg(slide);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('<polyline');
    expect(svg).toContain('<rect');
    expect(svg).toContain('<ellipse');
    expect(svg).toContain('<polygon');
    expect(svg).toContain('<line');
    expect(svg).toContain('<text');
    expect(svg).toContain('<image');
    expect(svg).toContain('الماء');
  });

  it('escapes text and rejects javascript image URLs', () => {
    const svg = slideSvg(slide);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).not.toContain('javascript:');
    expect(svg).toContain('stroke-dasharray');
  });
});
