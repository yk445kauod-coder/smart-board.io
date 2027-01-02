/**
 * Pure state for the live orbit viewer: view presets, the reducer for the toolbar,
 * wireframe and double-tap helpers, and a disposer for three-like object trees.
 * No three.js import here, so it is unit-tested without a GPU.
 */

export const VIEW_PRESETS = ['front', 'back', 'left', 'right', 'top', 'bottom', 'iso'] as const;
export type ViewPreset = (typeof VIEW_PRESETS)[number];

export const VIEW_LABELS_AR: Record<ViewPreset, string> = {
  front: 'أمام',
  back: 'خلف',
  left: 'يسار',
  right: 'يمين',
  top: 'أعلى',
  bottom: 'أسفل',
  iso: 'زاوية',
};

/** Camera direction for each preset, from the model centre. Top and bottom get a tiny sideways tilt so the camera up vector stays defined. */
const DIRECTIONS: Record<ViewPreset, [number, number, number]> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0.001],
  bottom: [0, -1, 0.001],
  iso: [0.6, 0.5, 0.62],
};

/** Camera position for a preset at the given distance from the centre. */
export function presetOffset(preset: ViewPreset, distance: number): [number, number, number] {
  const [x, y, z] = DIRECTIONS[preset];
  const len = Math.hypot(x, y, z) || 1;
  const k = distance / len;
  return [x * k, y * k, z * k];
}

export type ViewerStatus = 'loading' | 'ready' | 'error';

export interface ViewerState {
  status: ViewerStatus;
  view: ViewPreset;
  wireframe: boolean;
  autoRotate: boolean;
}

export type ViewerAction =
  | { type: 'ready' }
  | { type: 'error' }
  | { type: 'view'; view: ViewPreset }
  | { type: 'reset' }
  | { type: 'toggle-wireframe' }
  | { type: 'toggle-autorotate' };

export function initialViewerState(): ViewerState {
  return { status: 'loading', view: 'iso', wireframe: false, autoRotate: false };
}

/** Reset only returns the camera to the default view; wireframe and auto-rotate stay as chosen. */
export function viewerReducer(state: ViewerState, action: ViewerAction): ViewerState {
  switch (action.type) {
    case 'ready':
      return state.status === 'ready' ? state : { ...state, status: 'ready' };
    case 'error':
      return { ...state, status: 'error' };
    case 'view':
      return { ...state, view: action.view };
    case 'reset':
      return { ...state, view: 'iso' };
    case 'toggle-wireframe':
      return { ...state, wireframe: !state.wireframe };
    case 'toggle-autorotate':
      return { ...state, autoRotate: !state.autoRotate };
  }
}

/** Two taps close in time count as a double tap (used where the browser does not send dblclick). */
export const DOUBLE_TAP_MS = 350;
export function isDoubleTap(previousTapMs: number, nowMs: number, windowMs = DOUBLE_TAP_MS): boolean {
  return previousTapMs > 0 && nowMs - previousTapMs >= 0 && nowMs - previousTapMs <= windowMs;
}

interface MaterialLike {
  wireframe?: boolean;
  dispose?: () => void;
  [key: string]: unknown;
}

interface NodeLike {
  isMesh?: boolean;
  geometry?: { dispose?: () => void };
  material?: MaterialLike | MaterialLike[];
  traverse(cb: (o: NodeLike) => void): void;
}

function materialsOf(node: NodeLike): MaterialLike[] {
  const m = node.material;
  if (!m) return [];
  return Array.isArray(m) ? m : [m];
}

/** Turns wireframe on or off for every mesh material under the root. */
export function setWireframeTree(root: NodeLike, on: boolean): void {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of materialsOf(o)) mat.wireframe = on;
  });
}

/**
 * Frees geometries, materials and textures under the root. Shared objects are
 * disposed once. Returns how many GPU-side objects were released.
 */
export function disposeTree(root: NodeLike): number {
  const geometries = new Set<{ dispose?: () => void }>();
  const materials = new Set<MaterialLike>();
  root.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    for (const mat of materialsOf(o)) materials.add(mat);
  });
  let released = 0;
  for (const g of geometries) {
    g.dispose?.();
    released++;
  }
  const textures = new Set<{ dispose?: () => void }>();
  for (const mat of materials) {
    for (const value of Object.values(mat)) {
      if (value && typeof value === 'object' && (value as { isTexture?: boolean }).isTexture) {
        textures.add(value as { dispose?: () => void });
      }
    }
  }
  for (const t of textures) {
    t.dispose?.();
    released++;
  }
  for (const mat of materials) {
    mat.dispose?.();
    released++;
  }
  return released;
}
