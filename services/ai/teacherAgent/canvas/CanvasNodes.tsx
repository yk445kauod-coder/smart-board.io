/**
 * React node kit for the canvas layer. Each kind is a normal board node: it can be dragged,
 * selected and connected. Notes and pills carry a source badge and hover quick actions.
 * The four sides have handles so connectors attach to the side that faces the other end.
 */
import { memo, type MouseEvent as ReactMouseEvent } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import { CANVAS_FONT, HEADING_FONT, INK, TITLE_FONT, tiltFor } from './model';
import { handleIdFor, SIDES } from './connectors';
import type { CanvasSource, Side } from './types';
import {
  NOTE_ACTION_EVENT, OPEN_SOURCE_EVENT, openSourceDetail, sourceBadge, type NoteAction, type SourceBadge,
} from './sources';

export interface CanvasNodeData {
  text?: string;
  color?: string;
  width?: number;
  height?: number;
  fontSize?: number;
  level?: number;
  dir?: 'rtl' | 'ltr';
  isAr?: boolean;
  source?: CanvasSource;
}

const POSITION: Record<Side, Position> = {
  top: Position.Top, right: Position.Right, bottom: Position.Bottom, left: Position.Left,
};

const HANDLE_STYLE = { opacity: 0, width: 10, height: 10 } as const;

/** Connection points on all four sides. Output and input use separate ids. */
function Anchors() {
  return (
    <>
      {SIDES.map((s) => (
        <Handle key={`in-${s}`} id={handleIdFor('in', s)} type="target" position={POSITION[s]} style={HANDLE_STYLE} />
      ))}
      {SIDES.map((s) => (
        <Handle key={`out-${s}`} id={handleIdFor('out', s)} type="source" position={POSITION[s]} style={HANDLE_STYLE} />
      ))}
    </>
  );
}

function BadgeView({ badge }: { badge: SourceBadge }) {
  const open = () => {
    const detail = openSourceDetail(badge);
    if (detail) window.dispatchEvent(new CustomEvent(OPEN_SOURCE_EVENT, { detail }));
  };
  const base = 'nodrag absolute bottom-2 start-2 max-w-[80%] truncate rounded-full bg-white/90 px-2 py-0.5 text-sm font-bold text-teal-800 shadow-sm';
  return badge.openable ? (
    <button type="button" className={`${base} cursor-pointer hover:bg-teal-50`} onClick={open}>
      {badge.label}
    </button>
  ) : (
    <span className={base}>{badge.label}</span>
  );
}

function QuickActions({ id, text, isAr }: { id: string; text: string; isAr: boolean }) {
  const send = (action: NoteAction) => (e: ReactMouseEvent) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent(NOTE_ACTION_EVENT, { detail: { action, nodeId: id, text } }));
  };
  const labels = isAr ? { explain: 'اشرح الملاحظة', expand: 'وسّعها' } : { explain: 'Explain', expand: 'Expand' };
  const chip = 'nodrag rounded-full bg-white px-2 py-0.5 text-sm font-bold text-slate-700 shadow hover:bg-slate-100';
  return (
    <div className="nodrag absolute -top-4 end-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
      <button type="button" className={chip} onClick={send('explain')}>{labels.explain}</button>
      <button type="button" className={chip} onClick={send('expand')}>{labels.expand}</button>
    </div>
  );
}

export const CanvasSticky = memo(function CanvasSticky({ id, data, selected }: NodeProps<CanvasNodeData>) {
  const d = data ?? {};
  const badge = sourceBadge(d.source, !!d.isAr);
  return (
    <div
      dir={d.dir}
      className="group relative"
      style={{
        width: d.width,
        height: d.height,
        boxSizing: 'border-box',
        padding: 16,
        paddingBottom: badge ? 40 : 16,
        borderRadius: 6,
        background: d.color,
        color: INK,
        fontSize: d.fontSize ?? CANVAS_FONT,
        fontWeight: 600,
        lineHeight: 1.6,
        textAlign: d.dir === 'rtl' ? 'right' : 'left',
        transform: `rotate(${tiltFor(id)}deg)`,
        boxShadow: selected
          ? '0 0 0 3px #0F766E, 0 12px 26px rgba(15,23,42,0.22)'
          : '0 6px 14px rgba(15,23,42,0.18), 0 1px 2px rgba(15,23,42,0.12)',
        overflow: 'hidden',
      }}
    >
      <Anchors />
      <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{d.text}</div>
      <QuickActions id={id} text={d.text ?? ''} isAr={!!d.isAr} />
      {badge && <BadgeView badge={badge} />}
    </div>
  );
});

export const CanvasPill = memo(function CanvasPill({ id, data, selected }: NodeProps<CanvasNodeData>) {
  const d = data ?? {};
  const root = d.level === 0;
  const badge = sourceBadge(d.source, !!d.isAr);
  return (
    <div
      dir={d.dir}
      className="group relative flex items-center justify-center text-center"
      style={{
        width: d.width,
        height: d.height,
        boxSizing: 'border-box',
        padding: 14,
        paddingBottom: badge ? 34 : 14,
        borderRadius: 999,
        border: `3px solid ${d.color ?? '#0F766E'}`,
        background: root ? (d.color ?? '#0F766E') : '#ffffff',
        color: root ? '#ffffff' : INK,
        fontSize: d.fontSize ?? CANVAS_FONT,
        fontWeight: 700,
        lineHeight: 1.5,
        boxShadow: selected ? '0 0 0 3px #0F766E' : '0 4px 12px rgba(15,23,42,0.12)',
      }}
    >
      <Anchors />
      <span style={{ overflowWrap: 'anywhere' }}>{d.text}</span>
      <QuickActions id={id} text={d.text ?? ''} isAr={!!d.isAr} />
      {badge && <BadgeView badge={badge} />}
    </div>
  );
});

export const CanvasFrame = memo(function CanvasFrame({ data }: NodeProps<CanvasNodeData>) {
  const d = data ?? {};
  return (
    <div
      dir={d.dir}
      style={{
        width: d.width,
        height: d.height,
        boxSizing: 'border-box',
        background: d.color ?? '#f0fdfa',
        border: '2px dashed #94a3b8',
        borderRadius: 18,
        position: 'relative',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 14,
          insetInlineStart: 24,
          fontSize: d.fontSize ?? TITLE_FONT,
          fontWeight: 800,
          color: INK,
        }}
      >
        {d.text}
      </div>
    </div>
  );
});

export const CanvasHeading = memo(function CanvasHeading({ data }: NodeProps<CanvasNodeData>) {
  const d = data ?? {};
  return (
    <div dir={d.dir} style={{ width: d.width, fontSize: d.fontSize ?? HEADING_FONT, fontWeight: 800, color: d.color ?? INK, lineHeight: 1.3, textAlign: d.dir === 'rtl' ? 'right' : 'left' }}>
      {d.text}
    </div>
  );
});

export const CanvasDivider = memo(function CanvasDivider({ data }: NodeProps<CanvasNodeData>) {
  const d = data ?? {};
  return <div style={{ width: d.width, height: d.height ?? 8, borderRadius: 999, background: d.color ?? '#334155' }} />;
});

export const CanvasTag = memo(function CanvasTag({ data }: NodeProps<CanvasNodeData>) {
  const d = data ?? {};
  return (
    <div dir={d.dir} style={{ display: 'inline-block', padding: '4px 14px', borderRadius: 999, background: d.color ?? '#e0f2f1', color: INK, fontSize: d.fontSize ?? CANVAS_FONT, fontWeight: 700 }}>
      {d.text}
    </div>
  );
});

/** Keys match CANVAS_NODE_TYPES in canvas/apply.ts. Spread into the board's nodeTypes. */
export const canvasNodeTypes = {
  canvasFrame: CanvasFrame,
  canvasSticky: CanvasSticky,
  canvasPill: CanvasPill,
  canvasHeading: CanvasHeading,
  canvasDivider: CanvasDivider,
  canvasTag: CanvasTag,
};
