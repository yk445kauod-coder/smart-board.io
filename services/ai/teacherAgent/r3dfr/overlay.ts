/**
 * r3Dfr on the board, as pure functions: which node gets the 3D overlay, how the overlay node is built, and how
 * "flat" removes it again. The target element is never changed, so undo (the board history) and flat both only add or
 * remove the overlay node. No React here, so it is unit-tested in Node. The buttons live in ui.tsx.
 */
import type { Node } from 'reactflow';
import type { ElementData } from '../../../../types';
import { specForElement } from './index';

export const R3DFR_NODE_TYPE = 'r3dfr';

/** Overlay id for a source element. Only one overlay per element, so the id is stable. */
export function overlayIdFor(sourceId: string): string {
  return `r3dfr_${sourceId}`;
}

type AnyNode = Node<ElementData>;

/** Any element can take the 3D look except another 3D overlay or a node with no bounds to work from. */
export function isConvertible(node: AnyNode | undefined): node is AnyNode {
  if (!node || node.type === R3DFR_NODE_TYPE) return false;
  const d = node.data as ElementData | undefined;
  return !!d && typeof d.type === 'string';
}

/** A drawn stroke saved only as an SVG path: its numbers, read in pairs, are the outline points (control points included, which the hull absorbs). */
export function pointsFromSvgPath(d: unknown): [number, number][] {
  if (typeof d !== "string") return [];
  const nums = (d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i], nums[i + 1]]);
  return out;
}

/** The 3D overlay for a source element, placed exactly over it. */
export function overlayNodeFor(
  source: AnyNode,
  opts: { material?: unknown; depth?: unknown; spin?: boolean; color?: unknown } = {},
): AnyNode {
  const data = source.data as unknown as Record<string, unknown>;
  const width = typeof data.width === 'number' ? data.width : 280;
  const height = typeof data.height === 'number' ? data.height : 200;
  const spec = specForElement({
    type: typeof data.type === 'string' ? data.type : undefined,
    width,
    height,
    points: data.points ?? pointsFromSvgPath(data.svgPath),
    circle: data.shapeType === 'circle' || data.shapeType === 'ellipse',
    color: opts.color ?? data.color,
    material: opts.material,
    depth: opts.depth,
  });
  return {
    id: overlayIdFor(source.id),
    type: R3DFR_NODE_TYPE,
    position: { x: source.position.x, y: source.position.y },
    selectable: false,
    data: {
      id: overlayIdFor(source.id),
      type: R3DFR_NODE_TYPE,
      width,
      height,
      title: typeof data.title === 'string' ? data.title : undefined,
      sourceId: source.id,
      r3dfr: { ...spec, spin: opts.spin === true },
    } as unknown as ElementData,
  } as AnyNode;
}

/** The single selected element, if exactly one is selected. */
export function singleSelected(nodes: AnyNode[]): AnyNode | undefined {
  const sel = nodes.filter((n) => n.selected);
  return sel.length === 1 ? sel[0] : undefined;
}

/** True when this element already has its 3D overlay on the board. */
export function has3dOverlay(nodes: AnyNode[], sourceId: string): boolean {
  return nodes.some(
    (n) => n.type === R3DFR_NODE_TYPE && (n.id === overlayIdFor(sourceId) || (n.data as unknown as { sourceId?: string }).sourceId === sourceId),
  );
}

/** Adds the 3D overlay for the one selected element. Null when nothing fits or the element is already 3D. */
export function convertSelectedTo3d(nodes: AnyNode[], opts?: { material?: unknown; depth?: unknown; spin?: boolean }): AnyNode[] | null {
  const src = singleSelected(nodes);
  if (!isConvertible(src) || has3dOverlay(nodes, src.id)) return null;
  return [...nodes, overlayNodeFor(src, opts)];
}

/** Removes the 3D overlay of the one selected element, showing it flat again. Null when there is none. */
export function flattenSelected(nodes: AnyNode[]): AnyNode[] | null {
  const src = singleSelected(nodes);
  if (!src || !has3dOverlay(nodes, src.id)) return null;
  return nodes.filter(
    (n) => !(n.type === R3DFR_NODE_TYPE && (n.id === overlayIdFor(src.id) || (n.data as unknown as { sourceId?: string }).sourceId === src.id)),
  );
}

/** Command palette entry (Ctrl+K). The shell passes `run`, which calls convertSelectedTo3d or flattenSelected on its node list. */
export function r3dfrPaletteAction(isAr: boolean, run: () => void) {
  return {
    id: 'r3dfr',
    label: isAr ? 'حوّل لـ٣D' : 'Convert to 3D',
    hint: isAr ? 'حوّل العنصر المختار إلى شكل ثلاثي الأبعاد' : 'Turn the selected element into a 3D look',
    keywords: '3d 3D ثلاثي ثلاثية ثلاثي الأبعاد تحويل convert r3dfr',
    run,
  };
}
