import type { Pt } from '../geometry';
import type { BoardElement } from '../model';
import type { ShapeId } from './shapes';
import { routeBetween } from './connectors';

export const TEMPLATE_IDS = ['swot', 'kanban', 'timeline', 'kwl', 'mindmap', 'cornell', 'lesson-plan'] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const TEMPLATE_LABELS: Record<TemplateId, string> = {
  swot: 'تحليل SWOT',
  kanban: 'كانبان',
  timeline: 'خط زمني',
  kwl: 'جدول KWL',
  mindmap: 'خريطة ذهنية',
  cornell: 'ملاحظات كورنيل',
  'lesson-plan': 'خطة درس',
};

const INK = '#1e293b';

function box(id: string, x: number, y: number, w: number, h: number, color: string, label?: string, shape: ShapeId = 'rect'): BoardElement {
  return { id, kind: 'shape', shape, x, y, w, h, color, fill: 'transparent', strokeWidth: 2, ...(label ? { label } : {}) };
}

function text(id: string, x: number, y: number, w: number, h: number, value: string, fontSize = 26, color = INK): BoardElement {
  return { id, kind: 'text', x, y, w, h, text: value, color, fontSize, align: 'middle', bold: true };
}

function sticky(id: string, x: number, y: number, w: number, h: number, value: string, color = '#fef08a'): BoardElement {
  return { id, kind: 'sticky', x, y, w, h, text: value, color, textColor: INK, fontSize: 22 };
}

/**
 * Ready-made layouts for the template sheet. Each returns plain elements with ids that
 * start with `prefix`, so one insert is one undoable batch.
 */
export function templateElements(id: TemplateId, origin: Pt, prefix: string): BoardElement[] {
  const x0 = origin.x;
  const y0 = origin.y;
  const p = (n: string) => `${prefix}-${n}`;
  switch (id) {
    case 'swot': {
      const quads: Array<[string, string]> = [
        ['نقاط القوة', '#059669'],
        ['نقاط الضعف', '#dc2626'],
        ['الفرص', '#2563eb'],
        ['التهديدات', '#d97706'],
      ];
      return quads.flatMap(([title, color], i) => {
        const x = x0 + (i % 2) * 360;
        const y = y0 + Math.floor(i / 2) * 250;
        return [box(p(`q${i}`), x, y, 340, 230, color), text(p(`h${i}`), x + 10, y + 10, 320, 40, title, 26, color)];
      });
    }
    case 'kanban': {
      const cols = ['للتنفيذ', 'جاري العمل', 'تم'];
      return cols.flatMap((title, i) => {
        const x = x0 + i * 320;
        return [
          box(p(`c${i}`), x, y0, 300, 520, '#94a3b8'),
          text(p(`t${i}`), x + 10, y0 + 10, 280, 44, title, 26),
          sticky(p(`s${i}`), x + 20, y0 + 74, 260, 90, 'مهمة مثال'),
        ];
      });
    }
    case 'timeline': {
      const axisY = y0 + 220;
      const els: BoardElement[] = [
        { id: p('axis'), kind: 'line', x1: x0, y1: axisY, x2: x0 + 1000, y2: axisY, color: INK, strokeWidth: 4, arrow: true },
      ];
      for (let i = 0; i < 5; i += 1) {
        const cx = x0 + 60 + i * 220;
        els.push(box(p(`m${i}`), cx - 11, axisY - 11, 22, 22, '#2563eb', undefined, 'ellipse'));
        els.push(text(p(`d${i}`), cx - 90, i % 2 === 0 ? y0 : axisY + 30, 180, 90, `مرحلة ${i + 1}`, 22, INK));
      }
      return els;
    }
    case 'kwl': {
      const cols: Array<[string, string]> = [
        ['أعرف (K)', '#059669'],
        ['أريد أن أعرف (W)', '#2563eb'],
        ['تعلمت (L)', '#d97706'],
      ];
      return cols.flatMap(([title, color], i) => {
        const x = x0 + i * 340;
        return [box(p(`c${i}`), x, y0, 320, 460, color), text(p(`t${i}`), x + 10, y0 + 10, 300, 44, title, 24, color)];
      });
    }
    case 'mindmap': {
      const cx = x0 + 500;
      const cy = y0 + 260;
      const center = box(p('center'), cx - 120, cy - 60, 240, 120, '#059669', 'الفكرة الرئيسية', 'ellipse');
      const topics = ['فرع 1', 'فرع 2', 'فرع 3', 'فرع 4', 'فرع 5', 'فرع 6'];
      const out: BoardElement[] = [center];
      topics.forEach((label, i) => {
        const a = (i / topics.length) * 2 * Math.PI - Math.PI / 2;
        const sx = cx + Math.cos(a) * 420;
        const sy = cy + Math.sin(a) * 240;
        const node = box(p(`t${i}`), sx - 100, sy - 35, 200, 70, '#2563eb', label);
        out.push(node);
        const pts = routeBetween(
          { x: cx - 120, y: cy - 60, w: 240, h: 120 },
          { x: sx - 100, y: sy - 35, w: 200, h: 70 },
          'curved',
        );
        const first = pts[0];
        const last = pts[pts.length - 1];
        if (first && last) {
          out.unshift({
            id: p(`l${i}`),
            kind: 'line',
            x1: first.x,
            y1: first.y,
            x2: last.x,
            y2: last.y,
            color: '#64748b',
            strokeWidth: 2,
            arrow: false,
            fromId: p('center'),
            toId: p(`t${i}`),
            route: 'curved',
          });
        }
      });
      return out;
    }
    case 'cornell':
      return [
        box(p('cues'), x0, y0, 240, 600, '#94a3b8'),
        text(p('cues-t'), x0 + 10, y0 + 10, 220, 44, 'الأسئلة', 26),
        box(p('notes'), x0 + 260, y0, 740, 600, '#94a3b8'),
        text(p('notes-t'), x0 + 270, y0 + 10, 720, 44, 'الملاحظات', 26),
        box(p('summary'), x0, y0 + 620, 1000, 140, '#94a3b8'),
        text(p('summary-t'), x0 + 10, y0 + 630, 980, 44, 'الملخص', 26),
      ];
    case 'lesson-plan': {
      const blocks = ['الهدف', 'المقدمة', 'الأنشطة', 'التقويم'];
      return blocks.flatMap((title, i) => {
        const x = x0 + (i % 2) * 500;
        const y = y0 + Math.floor(i / 2) * 290;
        return [box(p(`b${i}`), x, y, 480, 260, '#64748b'), text(p(`h${i}`), x + 10, y + 10, 460, 44, title, 26)];
      });
    }
  }
}
