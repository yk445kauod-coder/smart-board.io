import { migrateBoard } from './migrate';
import { rebindConnectors } from './connectors';
import { parseFlowchart, flowchartToElements } from './mermaid';
import { SHAPE_IDS, SHAPE_LABELS, type ShapeId } from './shapes';
import type { BoardDoc } from '../model';

/** Sample board used to showcase the engine (sketch and clean shapes, bound connectors, pen, sticky notes). */
export function buildShowcaseDoc(): { doc: BoardDoc; dropped: number } {
  const raw: Record<string, unknown>[] = [];
  const add = (el: Record<string, unknown>) => raw.push(el);

  add({ id: 'sc-title', kind: 'text', x: 60, y: 22, w: 1000, h: 56, text: 'نظام الري الذكي: لوحة تجريبية', color: '#0f172a', fontSize: 40, bold: true, align: 'start' });
  add({
    id: 'sc-underline', kind: 'stroke', tool: 'pen', color: '#f59e0b', width: 5,
    points: Array.from({ length: 40 }, (_, i) => ({ x: 64 + i * 16, y: 92 + Math.sin(i * 0.9) * 3 })),
  });

  // Shape library: 30 shapes, 15 clean on the first row and 15 sketched on the second.
  const shapeIds = SHAPE_IDS as readonly ShapeId[];
  shapeIds.forEach((id, i) => {
    const sketch = i >= 15;
    const x = 50 + (i % 15) * 104;
    const y = sketch ? 200 : 120;
    add({
      id: `sc-shape-${i}`, kind: 'shape', shape: id, x, y, w: 90, h: 64, color: sketch ? '#334155' : '#0f766e',
      fill: sketch ? '#f1f5f9' : '#ccfbf1', strokeWidth: 3, style: sketch ? 'sketch' : 'clean',
      pattern: sketch ? 'zigzag' : undefined,
    });
    add({ id: `sc-shape-label-${i}`, kind: 'text', x, y: y + 68, w: 96, h: 22, text: SHAPE_LABELS[id], color: '#334155', fontSize: 13, align: 'middle' });
  });

  // Main diagram: sketch style boxes, clean hexagon and cylinder, and connectors that follow their boxes.
  add({ id: 'sc-sensor', kind: 'shape', shape: 'rect', x: 120, y: 400, w: 230, h: 110, color: '#0f766e', fill: '#ccfbf1', strokeWidth: 3, style: 'sketch', pattern: 'hachure', label: 'مستشعر الرطوبة' });
  add({ id: 'sc-ctrl', kind: 'shape', shape: 'round-rect', x: 540, y: 400, w: 250, h: 110, color: '#1d4ed8', fill: '#dbeafe', strokeWidth: 3, style: 'sketch', pattern: 'cross-hatch', label: 'المتحكم الذكي' });
  add({ id: 'sc-pump', kind: 'shape', shape: 'hexagon', x: 1000, y: 380, w: 190, h: 130, color: '#92400e', fill: '#fde68a', strokeWidth: 3, style: 'clean', label: 'المضخة' });
  add({ id: 'sc-tank', kind: 'shape', shape: 'cylinder', x: 1000, y: 560, w: 190, h: 140, color: '#0369a1', fill: '#e0f2fe', strokeWidth: 3, style: 'clean', label: 'خزان المياه' });
  add({ id: 'sc-field', kind: 'shape', shape: 'ellipse', x: 540, y: 600, w: 250, h: 120, color: '#15803d', fill: '#dcfce7', strokeWidth: 3, style: 'sketch', pattern: 'zigzag', label: 'الزرع' });

  const line = (id: string, fromId: string, toId: string, route: 'straight' | 'orthogonal' | 'curved', color: string, extra: Record<string, unknown> = {}) =>
    add({ id, kind: 'line', x1: 0, y1: 0, x2: 0, y2: 0, color, strokeWidth: 3, arrow: true, fromId, toId, route, ...extra });
  line('sc-c1', 'sc-sensor', 'sc-ctrl', 'straight', '#0f766e', { label: 'قراءة الرطوبة' });
  line('sc-c2', 'sc-ctrl', 'sc-pump', 'orthogonal', '#1d4ed8', { label: 'أمر التشغيل' });
  line('sc-c3', 'sc-pump', 'sc-tank', 'straight', '#92400e');
  line('sc-c4', 'sc-tank', 'sc-field', 'curved', '#0369a1', { label: 'قناة الري', dash: 'dashed' });
  line('sc-c5', 'sc-ctrl', 'sc-field', 'straight', '#64748b', { label: 'مراقبة', dash: 'dotted', arrow: false });

  add({ id: 'sc-loop-note', kind: 'text', x: 120, y: 540, w: 380, h: 44, text: 'الحلقة: قراءة ← قرار ← تشغيل', color: '#334155', fontSize: 24, align: 'start' });

  // Pen annotations: a hand-drawn loop around the pump and a highlighter bar on the controller.
  add({
    id: 'sc-loop', kind: 'stroke', tool: 'pen', color: '#dc2626', width: 5,
    points: Array.from({ length: 61 }, (_, i) => {
      const a = (2 * Math.PI * i) / 60;
      const r = 150 + Math.sin(i * 2.3) * 6;
      return { x: 1095 + Math.cos(a) * r * 1.1, y: 445 + Math.sin(a) * r * 0.82 };
    }),
  });
  add({
    id: 'sc-highlight', kind: 'stroke', tool: 'highlighter', color: '#fde047', width: 18,
    points: Array.from({ length: 12 }, (_, i) => ({ x: 580 + i * 20, y: 448 })),
  });

  add({ id: 'sc-note-1', kind: 'sticky', x: 1280, y: 380, w: 250, h: 120, text: 'تذكير: افحص المستشعر كل أسبوع', color: '#fef08a', textColor: '#713f12', fontSize: 22 });
  add({ id: 'sc-note-2', kind: 'sticky', x: 1280, y: 530, w: 250, h: 120, text: 'هدف الدرس: فهم الحلقة المغلقة للتحكم', color: '#bfdbfe', textColor: '#1e3a8a', fontSize: 22 });

  const flow = parseFlowchart('flowchart LR\nA[جمع القراءات] --> B{الرطوبة منخفضة؟}\nB -->|نعم| C[تشغيل المضخة]\nB -->|لا| D[انتظار]');
  for (const el of flowchartToElements(flow, { x: 120, y: 760 }, 'mm')) add(el as unknown as Record<string, unknown>);

  const migrated = migrateBoard({
    version: 1,
    title: 'عرض محرك اللوح',
    background: '#ffffff',
    mode: 'canvas',
    elements: raw,
  });
  return { doc: rebindConnectors(migrated.doc), dropped: migrated.dropped };
}
