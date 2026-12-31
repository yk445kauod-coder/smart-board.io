import type { ComponentProps } from 'react';
import { Arrow, Group, Line, Path, Rect, Text as KonvaText } from 'react-konva';
import { getStroke } from 'perfect-freehand';
import type { BoardDoc, BoardElement } from '../../../shared/board/model';
import type { Pt } from '../../../shared/board/geometry';
import { shapeOutline } from '../../../shared/board/engine/shapes';
import { sketchOutline, seedFromId, type FillPattern } from '../../../shared/board/engine/sketch';
import { resolveConnector } from '../../../shared/board/engine/connectors';

/**
 * Renderers for the board engine. Each one is a pure drawing piece that BoardEditor
 * calls from its element switch. New element kinds add a renderer here and one branch
 * in BoardEditor; nothing else changes. See docs/board-engine.md.
 */

/** Event props that every element node takes from BoardEditor (selection, drag, double click). */
export type BodyProps = Pick<
  ComponentProps<typeof Group>,
  'id' | 'draggable' | 'onClick' | 'onTap' | 'onDblClick' | 'onDblTap' | 'onDragEnd'
>;

const FONT = 'IBM Plex Sans Arabic, Cairo, sans-serif';

const flat = (pts: Pt[]): number[] => pts.flatMap((p) => [p.x, p.y]);

const isArabicText = (text: string): boolean => /[؀-ۿ]/.test(text);

function dashFor(dash?: 'solid' | 'dashed' | 'dotted'): number[] | undefined {
  if (dash === 'dashed') return [12, 8];
  if (dash === 'dotted') return [2, 7];
  return undefined;
}

/** SVG path data for a perfect-freehand outline (smooth quadratic curves through midpoints). */
export function outlineToPath(outline: number[][]): string {
  const first = outline[0];
  if (!first) return '';
  const d: Array<string | number> = ['M', first[0] ?? 0, first[1] ?? 0, 'Q'];
  outline.forEach((p, i) => {
    const next = outline[(i + 1) % outline.length] ?? p;
    d.push(p[0] ?? 0, p[1] ?? 0, ((p[0] ?? 0) + (next[0] ?? 0)) / 2, ((p[1] ?? 0) + (next[1] ?? 0)) / 2);
  });
  d.push('Z');
  return d.join(' ');
}

/** Pressure-smoothed pen stroke, or a flat translucent highlighter bar. */
export function PenStroke({
  points,
  color,
  width,
  highlighter = false,
  ...body
}: { points: Pt[]; color: string; width: number; highlighter?: boolean } & BodyProps) {
  const outline = getStroke(
    points.map((p) => [p.x, p.y]),
    highlighter
      ? { size: width, thinning: 0, smoothing: 0.5, streamline: 0.4, simulatePressure: false, last: true }
      : { size: width, thinning: 0.5, smoothing: 0.6, streamline: 0.5, simulatePressure: true, last: true },
  );
  return (
    <Path
      {...body}
      data={outlineToPath(outline)}
      fill={color}
      opacity={highlighter ? 0.35 : 1}
      globalCompositeOperation={highlighter ? 'multiply' : undefined}
    />
  );
}

function ElementLabel({ text, w, h, color }: { text: string; w: number; h: number; color: string }) {
  const size = Math.max(14, Math.min(26, Math.min(w, h) / 4.5));
  return (
    <KonvaText
      x={8}
      y={8}
      width={Math.max(0, w - 16)}
      height={Math.max(0, h - 16)}
      text={text}
      fontSize={size}
      fontFamily={FONT}
      fill={color}
      align="center"
      verticalAlign="middle"
      wrap="word"
      direction={isArabicText(text) ? 'rtl' : 'ltr'}
      listening={false}
    />
  );
}

/** A library shape in local coordinates (the Group already sits at x, y). Clean or sketched. */
export function ShapeBody({ element }: { element: Extract<BoardElement, { kind: 'shape' }> }) {
  const outline = shapeOutline(element.shape, { x: 0, y: 0, w: element.w, h: element.h });
  const label = element.label ? <ElementLabel text={element.label} w={element.w} h={element.h} color={element.color} /> : null;
  if (element.style === 'sketch') {
    const paths = sketchOutline(outline, {
      color: element.color,
      strokeWidth: element.strokeWidth,
      fill: element.fill,
      pattern: (element.pattern ?? 'hachure') as FillPattern,
      seed: seedFromId(element.id),
    });
    return (
      <>
        {paths.map((p, i) => (
          <Path key={i} data={p.d} stroke={p.stroke} strokeWidth={p.strokeWidth} fill={p.fill} lineCap="round" lineJoin="round" />
        ))}
        {label}
      </>
    );
  }
  return (
    <>
      <Line
        points={flat(outline)}
        closed
        stroke={element.color}
        strokeWidth={element.strokeWidth}
        fill={element.fill}
        dash={dashFor(element.dash)}
        lineJoin="round"
      />
      {label}
    </>
  );
}

/**
 * A line or connector. Bound connectors (fromId/toId) or ones with a route are drawn by
 * the connector router, so they follow their boxes; plain lines keep their two ends.
 */
export function ConnectorBody({
  element,
  doc,
  ...body
}: { element: Extract<BoardElement, { kind: 'line' }>; doc: BoardDoc } & BodyProps) {
  const routed = Boolean(element.fromId || element.toId || element.route);
  const pts = routed
    ? resolveConnector(doc, element)
    : [
        { x: element.x1, y: element.y1 },
        { x: element.x2, y: element.y2 },
      ];
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first || !last) return null;
  const mid = pts[Math.floor(pts.length / 2)] ?? first;
  return (
    <>
      <Arrow
        {...body}
        points={flat(pts)}
        stroke={element.color}
        fill={element.color}
        strokeWidth={element.strokeWidth}
        dash={dashFor(element.dash)}
        lineJoin="round"
        pointerLength={element.arrow ? 14 : 0}
        pointerWidth={element.arrow ? 12 : 0}
        pointerAtBeginning={Boolean(element.arrowStart)}
      />
      {element.label ? (
        <>
          <Rect x={mid.x - 80} y={mid.y - 30} width={160} height={26} fill="#ffffff" opacity={0.9} cornerRadius={6} listening={false} />
          <KonvaText
            x={mid.x - 80}
            y={mid.y - 27}
            width={160}
            text={element.label}
            fontSize={18}
            fontFamily={FONT}
            fill={element.color}
            align="center"
            direction={isArabicText(element.label) ? 'rtl' : 'ltr'}
            listening={false}
          />
        </>
      ) : null}
    </>
  );
}
