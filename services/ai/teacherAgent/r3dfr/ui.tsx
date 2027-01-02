import React from 'react';
import { useReactFlow, useStore } from 'reactflow';
import type { ElementData } from '../../../../types';
import { convertSelectedTo3d, flattenSelected, has3dOverlay, isConvertible, singleSelected } from './overlay';

/**
 * Shell wiring for r3Dfr (Realtime 3D Frame-by-Frame Rendering). The 3D button floats above the one selected element and is the only UI here:
 * <R3dfrSelectionButton /> must be rendered as a child of <ReactFlow> (Board.tsx does this). The same
 * pure functions back the Ctrl+K command (see r3dfrPaletteAction in overlay.ts). Undo needs nothing extra:
 * the board history records the node list, so one convert or one flat is one undo step.
 */
export function R3dfrSelectionButton({ isAr }: { isAr?: boolean }) {
  const ar = isAr ?? (typeof document === 'undefined' || document.documentElement.lang !== 'en');
  const { setNodes } = useReactFlow<ElementData>();
  // One string from the store, so the component only re-renders when the selected element or its place changes.
  const geo = useStore((s) => {
    let found: { id: string; x: number; y: number; w: number; h: number } | null = null;
    let count = 0;
    s.nodeInternals.forEach((n) => {
      if (n.selected) {
        count += 1;
        found = { id: n.id, x: n.positionAbsolute?.x ?? n.position.x, y: n.positionAbsolute?.y ?? n.position.y, w: n.width ?? 0, h: n.height ?? 0 };
      }
    });
    if (count !== 1 || !found) return '';
    const f = found as { id: string; x: number; y: number; w: number; h: number };
    return `${f.id}|${f.x}|${f.y}|${f.w}|${f.h}`;
  });
  const [tx, ty, zoom] = useStore((s) => s.transform);
  const is3d = useStore((s) => {
    const [id] = geo.split('|');
    return !!id && has3dOverlay(Array.from(s.nodeInternals.values()) as never, id);
  });
  if (!geo) return null;
  const [id, xs, ys, ws, hs] = geo.split('|');
  const x = Number(xs);
  const y = Number(ys);
  const w = Number(ws) || 280;
  // Floats over the top edge of the element, in the board's own coordinates so it moves with pan and zoom.
  const left = (x + w / 2) * zoom + tx;
  const top = y * zoom + ty - 44;

  const onConvert = () => setNodes((nds) => convertSelectedTo3d(nds as never) ?? nds);
  const onFlat = () => setNodes((nds) => flattenSelected(nds as never) ?? nds);
  const label = is3d ? (ar ? 'عرض مسطح' : 'Flat') : (ar ? 'حوّل لـ٣D' : 'Convert to 3D');

  return (
    <div
      dir={ar ? 'rtl' : 'ltr'}
      className="nodrag nopan absolute z-50 -translate-x-1/2"
      style={{ left, top }}
      data-testid="r3dfr-selection"
      data-node-id={id}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="flex items-center gap-1 rounded-full bg-teal-700 px-3 py-1 text-sm font-bold text-white shadow-md hover:bg-teal-800"
        onClick={is3d ? onFlat : onConvert}
        title={label}
        aria-label={label}
        data-testid={is3d ? 'r3dfr-flat' : 'r3dfr-convert'}
      >
        <span aria-hidden="true">3D</span>
        <span>{label}</span>
      </button>
    </div>
  );
}

export { convertSelectedTo3d, flattenSelected, isConvertible, singleSelected };
