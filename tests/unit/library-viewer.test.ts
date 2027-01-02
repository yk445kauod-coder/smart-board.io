import { describe, expect, it, vi } from 'vitest';
import {
  VIEW_LABELS_AR,
  VIEW_PRESETS,
  disposeTree,
  initialViewerState,
  isDoubleTap,
  presetOffset,
  setWireframeTree,
  viewerReducer,
} from '../../services/ai/teacherAgent/model3d/library/viewerState';

describe('view presets', () => {
  it('puts every preset on the sphere of the given distance', () => {
    for (const p of VIEW_PRESETS) {
      const [x, y, z] = presetOffset(p, 4.3);
      expect(Math.hypot(x, y, z)).toBeCloseTo(4.3, 9);
    }
  });

  it('points each face preset along its own axis', () => {
    const at = (p: (typeof VIEW_PRESETS)[number]) => presetOffset(p, 4);
    expect(at('front')[2]).toBeGreaterThan(0);
    expect(at('back')[2]).toBeLessThan(0);
    expect(at('left')[0]).toBeLessThan(0);
    expect(at('right')[0]).toBeGreaterThan(0);
    expect(at('top')[1]).toBeGreaterThan(0);
    expect(at('bottom')[1]).toBeLessThan(0);
    const iso = at('iso');
    expect(iso.every((v) => v > 0)).toBe(true);
  });

  it('keeps top and bottom off the exact pole so the camera up vector stays defined', () => {
    expect(presetOffset('top', 4)[2]).not.toBe(0);
    expect(presetOffset('bottom', 4)[2]).not.toBe(0);
  });

  it('has an Arabic label for every preset', () => {
    for (const p of VIEW_PRESETS) {
      expect(VIEW_LABELS_AR[p]).toMatch(/[؀-ۿ]/);
    }
  });
});

describe('viewer state', () => {
  it('starts loading, on the iso view, with wireframe and auto-rotate off', () => {
    expect(initialViewerState()).toEqual({ status: 'loading', view: 'iso', wireframe: false, autoRotate: false });
  });

  it('moves between statuses and ignores a second ready', () => {
    let s = viewerReducer(initialViewerState(), { type: 'ready' });
    expect(s.status).toBe('ready');
    const same = viewerReducer(s, { type: 'ready' });
    expect(same).toBe(s);
    s = viewerReducer(s, { type: 'error' });
    expect(s.status).toBe('error');
  });

  it('records the chosen view', () => {
    const s = viewerReducer(initialViewerState(), { type: 'view', view: 'left' });
    expect(s.view).toBe('left');
  });

  it('reset goes back to the iso view but keeps wireframe and auto-rotate', () => {
    let s = viewerReducer(initialViewerState(), { type: 'view', view: 'top' });
    s = viewerReducer(s, { type: 'toggle-wireframe' });
    s = viewerReducer(s, { type: 'toggle-autorotate' });
    const r = viewerReducer(s, { type: 'reset' });
    expect(r.view).toBe('iso');
    expect(r.wireframe).toBe(true);
    expect(r.autoRotate).toBe(true);
  });

  it('toggles wireframe and auto-rotate back and forth', () => {
    let s = initialViewerState();
    s = viewerReducer(s, { type: 'toggle-wireframe' });
    expect(s.wireframe).toBe(true);
    s = viewerReducer(s, { type: 'toggle-wireframe' });
    expect(s.wireframe).toBe(false);
    s = viewerReducer(s, { type: 'toggle-autorotate' });
    expect(s.autoRotate).toBe(true);
  });
});

describe('double tap', () => {
  it('counts two taps inside the window', () => {
    expect(isDoubleTap(1000, 1200)).toBe(true);
    expect(isDoubleTap(1000, 1340)).toBe(true);
  });

  it('ignores a first tap, a slow second tap and a clock that went backwards', () => {
    expect(isDoubleTap(0, 1000)).toBe(false);
    expect(isDoubleTap(1000, 1500)).toBe(false);
    expect(isDoubleTap(1000, 900)).toBe(false);
  });
});

function mesh(geometry: { dispose: () => void }, material: unknown, children: unknown[] = []) {
  return {
    isMesh: true,
    geometry,
    material,
    children,
    traverse(cb: (o: unknown) => void) {
      cb(this);
      for (const c of children as Array<{ traverse: (cb: (o: unknown) => void) => void }>) c.traverse(cb);
    },
  };
}

describe('disposeTree and wireframe', () => {
  it('frees each shared geometry, material and texture exactly once', () => {
    const geoDispose = vi.fn();
    const texDispose = vi.fn();
    const matDispose = vi.fn();
    const geometry = { dispose: geoDispose };
    const texture = { isTexture: true, dispose: texDispose };
    const material = { wireframe: false, map: texture, dispose: matDispose };
    const root = {
      children: [] as unknown[],
      traverse(cb: (o: unknown) => void) {
        cb(this);
        mesh(geometry, material).traverse(cb);
        mesh(geometry, material).traverse(cb);
      },
    };
    const released = disposeTree(root as never);
    expect(geoDispose).toHaveBeenCalledTimes(1);
    expect(texDispose).toHaveBeenCalledTimes(1);
    expect(matDispose).toHaveBeenCalledTimes(1);
    expect(released).toBe(3);
  });

  it('handles multi-material meshes and missing dispose functions', () => {
    const a = { dispose: vi.fn() };
    const b = { dispose: vi.fn() };
    const m = mesh({}, [a, b]);
    const root = { traverse: (cb: (o: unknown) => void) => cb(m) };
    expect(() => disposeTree(root as never)).not.toThrow();
    expect(a.dispose).toHaveBeenCalledTimes(1);
    expect(b.dispose).toHaveBeenCalledTimes(1);
  });

  it('turns wireframe on and off for every mesh material, and leaves non-meshes alone', () => {
    const m1 = { wireframe: false };
    const m2 = { wireframe: false };
    const meshNode = mesh({ dispose() {} }, [m1, m2]);
    const group = { isMesh: false, material: { wireframe: false }, traverse: (cb: (o: unknown) => void) => { cb(group); meshNode.traverse(cb); } };
    setWireframeTree(group as never, true);
    expect(m1.wireframe).toBe(true);
    expect(m2.wireframe).toBe(true);
    expect(group.material.wireframe).toBe(false);
    setWireframeTree(group as never, false);
    expect(m1.wireframe).toBe(false);
  });
});
