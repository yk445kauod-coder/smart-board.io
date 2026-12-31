import { useState, type MouseEvent } from 'react';
import { elementBounds, type Box } from '../../../shared/board/geometry';
import type { BoardElement } from '../../../shared/board/model';
import { TEMPLATE_IDS, TEMPLATE_LABELS, type TemplateId } from '../../../shared/board/engine/templates';

/**
 * Corner panel for the board engine: a minimap of every element with the visible area
 * (click to jump), a sketch / clean style switch for new shapes, and the templates sheet.
 */
interface EngineDockProps {
  elements: BoardElement[];
  /** Visible area in board units. */
  view: Box;
  sketch: boolean;
  onToggleSketch: () => void;
  onPanTo: (x: number, y: number) => void;
  onTemplate: (id: TemplateId) => void;
}

const panel = {
  background: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: 12,
  padding: 6,
  boxShadow: '0 8px 24px rgba(15,23,42,.16)',
} as const;

const chip = (active = false) =>
  ({
    border: '1px solid #94a3b8',
    borderRadius: 8,
    padding: '4px 8px',
    fontSize: 13,
    background: active ? '#059669' : '#f8fafc',
    color: active ? '#ffffff' : '#0f172a',
    cursor: 'pointer',
  }) as const;

function unionBox(boxes: Box[]): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function colorOf(el: BoardElement): string {
  return 'color' in el && typeof el.color === 'string' ? el.color : '#94a3b8';
}

export function EngineDock({ elements, view, sketch, onToggleSketch, onPanTo, onTemplate }: EngineDockProps) {
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const bounds = unionBox([...elements.map(elementBounds), view, { x: 0, y: 0, w: 1600, h: 900 }]);
  const pad = 40;
  const b = { x: bounds.x - pad, y: bounds.y - pad, w: bounds.w + pad * 2, h: bounds.h + pad * 2 };
  const miniH = Math.min(160, Math.max(60, Math.round((188 * b.h) / b.w)));

  const onMinimapClick = (event: MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const fx = (event.clientX - rect.left) / rect.width;
    const fy = (event.clientY - rect.top) / rect.height;
    onPanTo(b.x + fx * b.w, b.y + fy * b.h);
  };

  return (
    <div
      dir="rtl"
      className="engine-dock"
      style={{ position: 'absolute', left: 12, bottom: 84, zIndex: 20, display: 'flex', flexDirection: 'column', gap: 6, width: 200 }}
    >
      {templatesOpen && (
        <div role="dialog" aria-label="القوالب" style={{ ...panel, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {TEMPLATE_IDS.map((id) => (
            <button
              key={id}
              type="button"
              style={chip()}
              onClick={() => {
                onTemplate(id);
                setTemplatesOpen(false);
              }}
            >
              {TEMPLATE_LABELS[id]}
            </button>
          ))}
        </div>
      )}
      <div style={panel}>
        <svg
          role="img"
          aria-label="الخريطة المصغّرة للوح"
          viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`}
          width={188}
          height={miniH}
          preserveAspectRatio="none"
          onClick={onMinimapClick}
          style={{ display: 'block', cursor: 'pointer', background: '#f8fafc', borderRadius: 8 }}
        >
          {elements.map((el) => {
            const eb = elementBounds(el);
            return (
              <rect
                key={el.id}
                x={eb.x}
                y={eb.y}
                width={Math.max(eb.w, 6)}
                height={Math.max(eb.h, 6)}
                fill={colorOf(el)}
                opacity={0.6}
              />
            );
          })}
          <rect
            x={view.x}
            y={view.y}
            width={view.w}
            height={view.h}
            fill="rgba(5,150,105,.08)"
            stroke="#059669"
            strokeWidth={Math.max(b.w / 120, 2)}
          />
        </svg>
        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
          <button type="button" aria-pressed={sketch} style={chip(sketch)} onClick={onToggleSketch}>
            {sketch ? 'رسم يدوي' : 'رسم نظيف'}
          </button>
          <button type="button" aria-expanded={templatesOpen} style={chip(templatesOpen)} onClick={() => setTemplatesOpen((v) => !v)}>
            القوالب
          </button>
        </div>
      </div>
    </div>
  );
}
