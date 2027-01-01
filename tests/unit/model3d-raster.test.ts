import { describe, expect, it } from 'vitest';
import { SceneBuilder, boxMesh, sphereMesh, translation, IDENTITY } from '../../services/ai/teacherAgent/model3d/geom';
import { renderFrame, frameHash } from '../../services/ai/teacherAgent/model3d/raster';
import { buildScene, getModel, frameCamera } from '../../services/ai/teacherAgent/model3d/models';
import type { Scene } from '../../services/ai/teacherAgent/model3d/geom';

function sceneOf(build: (b: SceneBuilder) => void): Scene {
  const b = new SceneBuilder();
  build(b);
  return {
    objects: b.objects,
    center: [0, 0, 0],
    radius: 1,
    ground: false,
    shadow: false,
  } as unknown as Scene;
}

const cam = { yaw: 0.3, pitch: 0.2 };

describe('rasteriser', () => {
  it('returns a straight RGBA buffer of the requested size', () => {
    const scene = buildScene(getModel('cube')!, null, 0);
    const r = renderFrame(scene, { width: 64, height: 48, ss: 1, camera: cam });
    expect(r.rgba.length).toBe(64 * 48 * 4);
  });

  it('is deterministic: the same frame gives the same hash', () => {
    const scene = buildScene(getModel('cube')!, null, 0);
    const a = renderFrame(scene, { width: 64, height: 64, ss: 2, camera: cam });
    const b = renderFrame(scene, { width: 64, height: 64, ss: 2, camera: cam });
    expect(frameHash(a.rgba)).toBe(frameHash(b.rgba));
  });

  it('changes the frame when the camera turns', () => {
    const scene = buildScene(getModel('cube')!, null, 0);
    const a = renderFrame(scene, { width: 64, height: 64, ss: 1, camera: cam });
    const b = renderFrame(scene, { width: 64, height: 64, ss: 1, camera: { yaw: 1.2, pitch: 0.2 } });
    expect(frameHash(a.rgba)).not.toBe(frameHash(b.rgba));
  });

  it('gives the same picture whatever order the objects were added in (z-buffer)', () => {
    const mesh = sphereMesh(16, 12);
    const near = translation(0, 0, 0.6);
    const far = translation(0, 0, -0.6);
    const ab = sceneOf((b) => {
      b.add('near', '#ff0000', mesh, near);
      b.add('far', '#00ff00', mesh, far);
    });
    const ba = sceneOf((b) => {
      b.add('far', '#00ff00', mesh, far);
      b.add('near', '#ff0000', mesh, near);
    });
    const r1 = renderFrame(ab, { width: 80, height: 80, ss: 1, camera: cam });
    const r2 = renderFrame(ba, { width: 80, height: 80, ss: 1, camera: cam });
    expect(frameHash(r1.rgba)).toBe(frameHash(r2.rgba));
  });

  it('projects a part to a box that contains its visible pixels', () => {
    const scene = sceneOf((b) => b.add('core', '#3366ff', boxMesh(1, 1, 1), IDENTITY));
    const r = renderFrame(scene, { width: 96, height: 96, ss: 1, camera: { yaw: 0, pitch: 0 } });
    const box = r.boxes.core;
    expect(box).toBeDefined();
    const [x0, y0, x1, y1] = box!;
    expect(x0).toBeGreaterThanOrEqual(0);
    expect(y0).toBeGreaterThanOrEqual(0);
    expect(x1).toBeLessThanOrEqual(96);
    expect(y1).toBeLessThanOrEqual(96);
    const cx = Math.round((x0 + x1) / 2);
    const cy = Math.round((y0 + y1) / 2);
    expect(r.rgba[(cy * 96 + cx) * 4 + 3]).toBeGreaterThan(0);
  });

  it('draws nothing for an object pushed far behind the camera', () => {
    const scene = sceneOf((b) => b.add('gone', '#ffffff', boxMesh(1, 1, 1), translation(0, 0, -200)));
    const r = renderFrame(scene, { width: 32, height: 32, ss: 1, camera: { yaw: 0, pitch: 0 } });
    expect(r.boxes.gone).toBeUndefined();
  });

  it('keeps camera angles for clips inside a full loop', () => {
    const def = getModel('water')!;
    const a = frameCamera(def, 'vibrate', 0, 36);
    expect(Number.isFinite(a.yaw)).toBe(true);
    expect(Number.isFinite(a.pitch)).toBe(true);
  });
});
