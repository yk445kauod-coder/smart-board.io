import type { BoardDoc, BoardElement } from '../board/model';
import { elementBounds } from '../board/geometry';

export const KIND_LABEL: Record<BoardElement['kind'], string> = {
  stroke: 'رسم',
  text: 'نص',
  shape: 'شكل',
  line: 'خط',
  sticky: 'ملاحظة',
  tool: 'أداة',
  image: 'صورة',
  interactive: 'تفاعلي',
};

export function selectionDetail(element: BoardElement): string {
  switch (element.kind) {
    case 'text':
    case 'sticky':
      return `${KIND_LABEL[element.kind]}: ${element.text.slice(0, 160)}`;
    case 'shape':
      return `شكل ${element.shape}`;
    case 'line':
      return `خط ${element.arrow ? 'بسهم' : 'عادي'}`;
    case 'stroke':
      return `رسم حر من ${element.points.length} نقطة`;
    case 'tool':
      return `أداة ${element.tool}: ${element.title}`;
    case 'image':
      return `صورة: ${element.alt.slice(0, 120)}`;
    case 'interactive':
      return `تفاعلي: ${element.title}`;
  }
}

export function boardSummary(doc: BoardDoc, selection?: BoardElement | null): string {
  const texts = doc.elements
    .filter((element) => element.kind === 'text' || element.kind === 'sticky')
    .slice(-12)
    .map((element) => `- ${element.text.slice(0, 120)}`);
  const lines = [`العنوان: ${doc.title}`, `عدد العناصر: ${doc.elements.length}`, ...texts];
  if (selection) {
    const bounds = elementBounds(selection);
    lines.push(
      `- العنصر المحدد: id=${selection.id} kind=${selection.kind} x=${Math.round(bounds.x)} y=${Math.round(bounds.y)} w=${Math.round(bounds.w)} h=${Math.round(bounds.h)} — ${selectionDetail(selection)}`,
    );
  }
  return lines.join('\n');
}
