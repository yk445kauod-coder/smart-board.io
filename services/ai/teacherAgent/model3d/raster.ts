/**
 * Software rasteriser for the pseudo-3D engine. Pure TypeScript, no DOM.
 * Z-buffer on 1/z, Gouraud shading, two-sided lights, outline pass,
 * soft ground shadow, supersampling with a premultiplied box filter.
 * Output is straight RGBA bytes ready for ImageData.
 */
import { Gloss, Mat4, Scene, Vec3, applyDir, applyPoint, mul, norm3, rotX, rotY, translation } from './geom';

export interface CameraSpec {
  yaw: number;
  pitch: number;
}

export interface RenderOptions {
  width: number;
  height: number;
  /** Supersampling factor per axis (1 or 2). */
  ss: number;
  camera: CameraSpec;
}

export interface RenderResult {
  rgba: Uint8ClampedArray;
  /** Projected bounding box per part id, in output pixels: [x0, y0, x1, y1]. */
  boxes: Record<string, [number, number, number, number]>;
}

/** Nearest view-space depth that is still drawn; anything closer is culled. */
const NEAR = 0.05;
/** Direction towards the key light, in view space (camera looks along +z). */
export const LIGHT: Vec3 = norm3([-0.45, 0.65, -0.62]);
/** Direction from the surface towards the camera, in view space. */
const TO_CAM: Vec3 = [0, 0, -1];
const HALF: Vec3 = norm3([LIGHT[0] + TO_CAM[0], LIGHT[1] + TO_CAM[1], LIGHT[2] + TO_CAM[2]]);

const FILL = 0.46;
const AMBIENT = 0.36;
const DIFFUSE = 0.66;
const RIM = 0.22;
const SPEC = 0.3;
const SPEC_EXP = 36;
const OUTLINE = 0.6;
const DEFAULT_GLOSS: Gloss = { amount: SPEC, exp: SPEC_EXP };

/** Camera sits at distance 3.2 radii from the model centre. */
export function cameraDistance(radius: number): number {
  return radius * 3.2;
}

/** View matrix: centre to origin, yaw, pitch (positive looks down from above), then push the model in front of the camera. */
export function viewMatrix(scene: Scene, cam: CameraSpec): Mat4 {
  const [cx, cy, cz] = scene.center;
  const d = cameraDistance(scene.radius);
  return mul(translation(0, 0, d), mul(rotX(-cam.pitch), mul(rotY(cam.yaw), translation(-cx, -cy, -cz))));
}

/** Pixel shade for one vertex. n is in view space; base is the object colour. */
export function shadeVertex(n: Vec3, base: Vec3, emissive: boolean, gloss: Gloss = DEFAULT_GLOSS): [number, number, number] {
  if (emissive) {
    return [Math.min(1, base[0] * 1.1), Math.min(1, base[1] * 1.1), Math.min(1, base[2] * 1.1)];
  }
  // Two-sided lighting: a normal that points away from the camera is flipped.
  const s = n[2] > 0 ? -1 : 1;
  const nx = n[0] * s;
  const ny = n[1] * s;
  const nz = n[2] * s;
  const ndl = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
  const ndh = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
  const ndv = Math.max(0, nx * TO_CAM[0] + ny * TO_CAM[1] + nz * TO_CAM[2]);
  const rim = Math.pow(1 - ndv, 2.5) * RIM;
  const k = AMBIENT + DIFFUSE * ndl + rim;
  const spec = Math.pow(ndh, gloss.exp) * gloss.amount;
  return [
    Math.min(1, base[0] * k + spec),
    Math.min(1, base[1] * k + spec),
    Math.min(1, base[2] * k + spec),
  ];
}

/**
 * Fills one triangle into the buffers. Vertices are [x, y, 1/z] with colour.
 * tri layout: 3 vertices x [x, y, iz, r, g, b].
 */
export function fillTriangle(
  tri: Float64Array,
  w: number,
  h: number,
  id: number,
  zbuf: Float32Array,
  ids: Int32Array,
  col: Float32Array,
): void {
  const ax = tri[0]!;
  const ay = tri[1]!;
  const az = tri[2]!;
  const bx = tri[6]!;
  const by = tri[7]!;
  const bz = tri[8]!;
  const cx = tri[12]!;
  const cy = tri[13]!;
  const cz = tri[14]!;
  const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(den) < 1e-12) return;
  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
  const inv = 1 / den;
  for (let py = minY; py <= maxY; py++) {
    const fy = py + 0.5;
    for (let px = minX; px <= maxX; px++) {
      const fx = px + 0.5;
      const w0 = ((by - cy) * (fx - cx) + (cx - bx) * (fy - cy)) * inv;
      const w1 = ((cy - ay) * (fx - cx) + (ax - cx) * (fy - cy)) * inv;
      const w2 = 1 - w0 - w1;
      if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
      const iz = w0 * az + w1 * bz + w2 * cz;
      const p = py * w + px;
      if (iz <= (zbuf[p] ?? 0)) continue;
      zbuf[p] = iz;
      ids[p] = id;
      const o = p * 3;
      col[o] = w0 * tri[3]! + w1 * tri[9]! + w2 * tri[15]!;
      col[o + 1] = w0 * tri[4]! + w1 * tri[10]! + w2 * tri[16]!;
      col[o + 2] = w0 * tri[5]! + w1 * tri[11]! + w2 * tri[17]!;
    }
  }
}

/** Renders one frame. Deterministic: the same scene and camera give the same bytes. */
export function renderFrame(scene: Scene, opts: RenderOptions): RenderResult {
  const { width, height, camera } = opts;
  const ss = Math.max(1, Math.min(2, Math.round(opts.ss)));
  const W = width * ss;
  const H = height * ss;
  const n = W * H;
  const zbuf = new Float32Array(n);
  const ids = new Int32Array(n);
  const col = new Float32Array(n * 3);
  const alpha = new Float32Array(n);
  const f = FILL * Math.min(W, H) * (cameraDistance(scene.radius) / scene.radius);
  const cxS = W / 2;
  const cyS = H / 2;
  const view = viewMatrix(scene, camera);
  const boxes: Record<string, [number, number, number, number]> = {};
  const tri = new Float64Array(18);

  scene.objects.forEach((obj, oi) => {
    const id = oi + 1;
    const mv = mul(view, obj.m);
    const verts = obj.mesh.pos;
    const norms = obj.mesh.nrm;
    const vc = obj.mesh.col;
    const count = verts.length / 3;
    const sx = new Float64Array(count);
    const sy = new Float64Array(count);
    const siz = new Float64Array(count);
    const shade = new Float64Array(count * 3);
    const front = new Uint8Array(count);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let v = 0; v < count; v++) {
      const p = applyPoint(mv, verts[v * 3]!, verts[v * 3 + 1]!, verts[v * 3 + 2]!);
      const isFront = p[2] > NEAR;
      front[v] = isFront ? 1 : 0;
      const iz = 1 / Math.max(NEAR, p[2]);
      const px = cxS + f * p[0] * iz;
      const py = cyS - f * p[1] * iz;
      sx[v] = px;
      sy[v] = py;
      siz[v] = iz;
      if (isFront) {
        x0 = Math.min(x0, px);
        y0 = Math.min(y0, py);
        x1 = Math.max(x1, px);
        y1 = Math.max(y1, py);
      }
      const nd = applyDir(mv, norms[v * 3]!, norms[v * 3 + 1]!, norms[v * 3 + 2]!);
      const nn = norm3(nd);
      const c = shadeVertex(nn, obj.color, obj.emissive, obj.gloss ?? DEFAULT_GLOSS);
      const k = vc ? [vc[v * 3] ?? 1, vc[v * 3 + 1] ?? 1, vc[v * 3 + 2] ?? 1] : [1, 1, 1];
      shade[v * 3] = c[0] * (k[0] ?? 1);
      shade[v * 3 + 1] = c[1] * (k[1] ?? 1);
      shade[v * 3 + 2] = c[2] * (k[2] ?? 1);
    }
    if (x0 !== Infinity) {
      const prev = boxes[obj.part];
      const box: [number, number, number, number] = [x0 / ss, y0 / ss, x1 / ss, y1 / ss];
      boxes[obj.part] = prev
        ? [Math.min(prev[0], box[0]), Math.min(prev[1], box[1]), Math.max(prev[2], box[2]), Math.max(prev[3], box[3])]
        : box;
    }
    const idx = obj.mesh.idx;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      // Cull triangles that touch the near plane or lie behind the camera.
      if (!front[idx[t]!] || !front[idx[t + 1]!] || !front[idx[t + 2]!]) continue;
      for (let k = 0; k < 3; k++) {
        const v = idx[t + k]!;
        tri[k * 6] = sx[v]!;
        tri[k * 6 + 1] = sy[v]!;
        tri[k * 6 + 2] = siz[v]!;
        tri[k * 6 + 3] = shade[v * 3]!;
        tri[k * 6 + 4] = shade[v * 3 + 1]!;
        tri[k * 6 + 5] = shade[v * 3 + 2]!;
      }
      fillTriangle(tri, W, H, id, zbuf, ids, col);
    }
  });

  // Coverage per sample, colour premultiplied by alpha (objects are opaque).
  for (let p = 0; p < n; p++) if (ids[p]! > 0) alpha[p] = 1;

  // Soft ground shadow under the model, drawn only where no object is.
  if (scene.shadow) {
    const gp = applyPoint(view, scene.center[0], scene.ground, scene.center[2]);
    const giz = 1 / Math.max(1e-4, gp[2]);
    const gx = cxS + f * gp[0] * giz;
    const gy = cyS - f * gp[1] * giz;
    const rx = 0.95 * scene.radius * f * giz;
    const ry = rx * 0.28;
    const y0 = Math.max(0, Math.floor(gy - ry));
    const y1 = Math.min(H - 1, Math.ceil(gy + ry));
    const x0 = Math.max(0, Math.floor(gx - rx));
    const x1 = Math.min(W - 1, Math.ceil(gx + rx));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const p = py * W + px;
        if (ids[p]! > 0) continue;
        const dx = (px + 0.5 - gx) / rx;
        const dy = (py + 0.5 - gy) / ry;
        const r2 = dx * dx + dy * dy;
        if (r2 >= 1) continue;
        alpha[p] = 0.3 * Math.pow(1 - r2, 1.5);
      }
    }
  }

  // Outline: darken object pixels whose right or lower neighbour is a different id.
  const outlined = new Float32Array(n * 3);
  outlined.set(col);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const p = py * W + px;
      const id0 = ids[p]!;
      if (id0 === 0) continue;
      const right = px + 1 < W ? ids[p + 1]! : id0;
      const down = py + 1 < H ? ids[p + W]! : id0;
      if (right !== id0 || down !== id0) {
        const o = p * 3;
        outlined[o] = outlined[o]! * OUTLINE;
        outlined[o + 1] = outlined[o + 1]! * OUTLINE;
        outlined[o + 2] = outlined[o + 2]! * OUTLINE;
      }
    }
  }

  // Box-filter down to the output size (premultiplied).
  const out = new Uint8ClampedArray(width * height * 4);
  const inv = 1 / (ss * ss);
  for (let oy = 0; oy < height; oy++) {
    for (let ox = 0; ox < width; ox++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy2 = 0; sy2 < ss; sy2++) {
        for (let sx2 = 0; sx2 < ss; sx2++) {
          const p = (oy * ss + sy2) * W + ox * ss + sx2;
          const pa = alpha[p]!;
          r += outlined[p * 3]! * pa;
          g += outlined[p * 3 + 1]! * pa;
          b += outlined[p * 3 + 2]! * pa;
          a += pa;
        }
      }
      const o = (oy * width + ox) * 4;
      if (a > 0) {
        out[o] = Math.round((r / a) * 255);
        out[o + 1] = Math.round((g / a) * 255);
        out[o + 2] = Math.round((b / a) * 255);
        out[o + 3] = Math.round(a * inv * 255);
      }
    }
  }
  return { rgba: out, boxes };
}

/** FNV-1a 32-bit hash of the pixel bytes; used by tests to pin frames. */
export function frameHash(bytes: Uint8ClampedArray | Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i]!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
