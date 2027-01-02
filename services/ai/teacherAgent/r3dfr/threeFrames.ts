/**
 * r3Dfr WebGL backend (three.js). Builds a physically based body for the element and lights it with a procedural
 * studio environment (RoomEnvironment, no network). Text becomes real extruded glyph geometry (the browser shapes the
 * text, see glyphs.ts); other elements are a bevelled extrusion of their outline. The body casts a soft shadow onto a
 * ground plane with two contact layers under it, and the turntable frames are rendered at 2x and box-filtered down.
 * Output has the same shape as the software rasteriser, so the atlas encoder, cache and player do not change.
 * Only loaded through a dynamic import, so it never sits in the main bundle.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Tier } from '../model3d/lod';
import { R3DFR_FRAMES, type R3dfrSpec } from './frames';
import { textOutlines, type OutlineGroup, type TextCanvas } from './glyphs';
import type { MaterialId } from './materials';

/** Camera looks slightly down so the thickness reads as 3D (same as the software rig). */
const PITCH = 0.22;
const GROUND_Y = -0.52;
const FOV_DEG = 28;
const CAMERA_DIST = 3.2;
const SLAB_BEVEL_MAX = 0.03;
const TEXT_BEVEL_MAX = 0.012;
const GOLD = 0xe7b65a;
const WARM_WHITE = 0xfbf7ef;

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

/** Seeded PRNG so the same element always bakes to the same pixels (the cache key depends on it). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function ctx2d(c: AnyCanvas): CanvasRenderingContext2D {
  return c.getContext('2d') as CanvasRenderingContext2D;
}

function texFromCanvas(c: AnyCanvas, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c as HTMLCanvasElement);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Horizontal streaks, like brushed steel. Used as a roughness map: values near 0.3 to 0.5. */
function brushedTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = ctx2d(c);
  const img = g.createImageData(S, S);
  const r = rng(7);
  for (let y = 0; y < S; y++) {
    const row = 0.4 + (r() - 0.5) * 0.18;
    for (let x = 0; x < S; x++) {
      const v = Math.min(1, Math.max(0, row + (r() - 0.5) * 0.06)) * 255;
      const i = (y * S + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return texFromCanvas(c, false);
}

/** Fine grey noise, used as a bump map for paper and rubber. */
function grainTexture(seed: number): THREE.CanvasTexture {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = ctx2d(c);
  const img = g.createImageData(S, S);
  const r = rng(seed);
  for (let i = 0; i < S * S; i++) {
    const v = 110 + r() * 145;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return texFromCanvas(c, false);
}

/** Wood: horizontal grain with slow rings. Colour map (sRGB). */
function woodTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = makeCanvas(S, S);
  const g = ctx2d(c);
  const img = g.createImageData(S, S);
  const r = rng(11);
  const dark = [92, 51, 23];
  const light = [192, 138, 85];
  for (let y = 0; y < S; y++) {
    const ring = 0.5 + 0.5 * Math.sin(y * 0.09 + 2.5 * Math.sin(y * 0.017 + 1.3));
    const streak = (r() - 0.5) * 0.08;
    for (let x = 0; x < S; x++) {
      const t = Math.min(1, Math.max(0, ring * 0.8 + streak + (r() - 0.5) * 0.04));
      const i = (y * S + x) * 4;
      for (let k = 0; k < 3; k++) img.data[i + k] = dark[k]! + (light[k]! - dark[k]!) * t;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return texFromCanvas(c, true);
}

/** Marble: pale stone with thin grey veins that wander across the slab. Multiplies the element colour (sRGB). */
function marbleTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = makeCanvas(S, S);
  const g = ctx2d(c);
  const img = g.createImageData(S, S);
  const r = rng(45);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const wobble = 2.6 * Math.sin(x * 0.021 + Math.sin(y * 0.017) * 2.1) + 1.4 * Math.sin(y * 0.043 + x * 0.009);
      const v = Math.abs(Math.sin((x * 0.6 + y * 0.8) * 0.031 + wobble));
      const vein = Math.pow(1 - v, 22);
      const haze = 0.5 + 0.5 * Math.sin(x * 0.05 + y * 0.013 + wobble * 0.7);
      const t = Math.min(1, Math.max(0, 0.97 - 0.42 * vein - 0.05 * haze + (r() - 0.5) * 0.02));
      const i = (y * S + x) * 4;
      const val = t * 255;
      img.data[i] = val;
      img.data[i + 1] = val;
      img.data[i + 2] = val;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return texFromCanvas(c, true);
}

/** Soft radial dark spot under the slab: the contact shadow where it touches the ground. */
function contactTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = makeCanvas(S, S);
  const g = ctx2d(c);
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.8)');
  grad.addColorStop(0.4, 'rgba(0,0,0,0.42)');
  grad.addColorStop(0.75, 'rgba(0,0,0,0.1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return texFromCanvas(c, true);
}

function bbox(points: [number, number][]): { x0: number; y0: number; x1: number; y1: number; size: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1, size: Math.max(x1 - x0, y1 - y0) || 1 };
}

/** Outline to a bevelled slab in model units: longest side = 1, centred, y pointing up (the board's y points down). */
export function slabGeometry(spec: R3dfrSpec): THREE.BufferGeometry {
  const { x0, y0, x1, y1, size } = bbox(spec.points);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const shape = new THREE.Shape(spec.points.map(([x, y]) => new THREE.Vector2((x - cx) / size, -(y - cy) / size)));
  const depth = Math.min(0.8, Math.max(0.01, spec.depth));
  const bevel = Math.min(SLAB_BEVEL_MAX, depth * 0.4);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 1,
    steps: 1,
  });
  geo.computeBoundingBox();
  const c = geo.boundingBox!.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z);
  return geo;
}

/**
 * Real extruded glyphs for a text element. The text is fitted into the element's box (same units as the slab), the
 * outer outlines and their holes are extruded with a small bevel and smooth normals. Null when the text cannot be
 * drawn or traced, and the caller then falls back to the slab.
 */
export function textGeometry(spec: R3dfrSpec): THREE.BufferGeometry | null {
  if (!spec.text) return null;
  const groups: OutlineGroup[] | null = textOutlines(spec.text, (w, h) => makeCanvas(w, h) as unknown as TextCanvas);
  if (!groups) return null;
  let gx0 = Infinity;
  let gy0 = Infinity;
  let gx1 = -Infinity;
  let gy1 = -Infinity;
  for (const g of groups) {
    for (const [x, y] of g.outer) {
      gx0 = Math.min(gx0, x);
      gy0 = Math.min(gy0, y);
      gx1 = Math.max(gx1, x);
      gy1 = Math.max(gy1, y);
    }
  }
  const gw = gx1 - gx0;
  const gh = gy1 - gy0;
  if (!(gw > 0 && gh > 0)) return null;
  // The element box in the slab's units (longest side 1); the glyphs fill 90% of it, keeping their proportions.
  const el = bbox(spec.points);
  const ew = (el.x1 - el.x0) / el.size;
  const eh = (el.y1 - el.y0) / el.size;
  const s = Math.min((ew * 0.9) / gw, (eh * 0.9) / gh);
  const gcx = (gx0 + gx1) / 2;
  const gcy = (gy0 + gy1) / 2;
  const toModel = (pts: [number, number][]): THREE.Vector2[] =>
    pts.map(([x, y]) => new THREE.Vector2((x - gcx) * s, -(y - gcy) * s));
  const shapes = groups.map((g) => {
    const shape = new THREE.Shape(toModel(g.outer));
    for (const h of g.holes) shape.holes.push(new THREE.Path(toModel(h)));
    return shape;
  });
  const depth = Math.min(0.8, Math.max(0.01, spec.depth));
  const bevel = Math.min(TEXT_BEVEL_MAX, depth * 0.3);
  const raw = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 1,
    steps: 1,
  });
  const geo = mergeVertices(raw.deleteAttribute('normal'));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const c = geo.boundingBox!.getCenter(new THREE.Vector3());
  geo.translate(-c.x, -c.y, -c.z);
  raw.dispose();
  return geo;
}

interface Built {
  body: THREE.Material;
  textures: THREE.Texture[];
}

/** Physically based material for one of the r3Dfr material ids. Colours come from the element, tinted per material. */
export function bodyMaterial(id: MaterialId, color: THREE.Color, depth: number): Built {
  const white = new THREE.Color(0xffffff);
  switch (id) {
    case 'plastic': {
      return {
        body: new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 }),
        textures: [],
      };
    }
    case 'metal': {
      const brushed = brushedTexture();
      const steel = color.clone().lerp(new THREE.Color(0xc4cad3), 0.55);
      return {
        body: new THREE.MeshPhysicalMaterial({
          color: steel,
          metalness: 1,
          roughness: 1,
          roughnessMap: brushed,
          anisotropy: 0.5,
        }),
        textures: [brushed],
      };
    }
    case 'chrome': {
      return {
        body: new THREE.MeshPhysicalMaterial({
          color: color.clone().lerp(new THREE.Color(0xe9edf2), 0.75),
          metalness: 1,
          roughness: 0.04,
          clearcoat: 0.3,
          clearcoatRoughness: 0.02,
        }),
        textures: [],
      };
    }
    case 'gold': {
      return {
        body: new THREE.MeshPhysicalMaterial({ color: new THREE.Color(GOLD).lerp(color, 0.15), metalness: 1, roughness: 0.22 }),
        textures: [],
      };
    }
    case 'glass': {
      // Glass is see-through by alpha, not by transmission. The frames are transparent PNGs, and a transmission pass
      // refracts an empty backdrop, which reads black. A pale cool tint, a partly open body, a clearcoat and the studio
      // environment give the clear look and the highlights. Both faces draw so the back edge shows through.
      return {
        body: new THREE.MeshPhysicalMaterial({
          color: color.clone().lerp(white, 0.55),
          metalness: 0,
          roughness: 0.03,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          side: THREE.DoubleSide,
          ior: 1.5,
          thickness: depth * 2 + 0.05,
          specularIntensity: 1,
          clearcoat: 1,
          clearcoatRoughness: 0.02,
          envMapIntensity: 3.2,
          attenuationColor: color.clone().lerp(white, 0.25),
          attenuationDistance: 0.5,
        }),
        textures: [],
      };
    }
    case 'marble': {
      const veins = marbleTexture();
      return {
        body: new THREE.MeshPhysicalMaterial({
          map: veins,
          color: color.clone().lerp(white, 0.35),
          roughness: 0.22,
          clearcoat: 0.6,
          clearcoatRoughness: 0.1,
        }),
        textures: [veins],
      };
    }
    case 'neon': {
      return {
        body: new THREE.MeshStandardMaterial({
          color: color.clone().multiplyScalar(0.3),
          emissive: color,
          emissiveIntensity: 1.6,
          roughness: 0.4,
          metalness: 0,
        }),
        textures: [],
      };
    }
    case 'paper': {
      const fiber = grainTexture(21);
      return {
        body: new THREE.MeshPhysicalMaterial({
          color: color.clone().lerp(new THREE.Color(WARM_WHITE), 0.55),
          roughness: 0.95,
          metalness: 0,
          sheen: 0.35,
          sheenRoughness: 0.8,
          bumpMap: fiber,
          bumpScale: 0.6,
        }),
        textures: [fiber],
      };
    }
    case 'wood': {
      const wood = woodTexture();
      return {
        body: new THREE.MeshPhysicalMaterial({
          map: wood,
          color: white.clone().lerp(color, 0.2),
          roughness: 0.55,
          clearcoat: 0.4,
          clearcoatRoughness: 0.25,
        }),
        textures: [wood],
      };
    }
    case 'rubber': {
      const grain = grainTexture(33);
      return {
        body: new THREE.MeshStandardMaterial({
          color: color.clone().multiplyScalar(0.35),
          roughness: 0.92,
          metalness: 0,
          bumpMap: grain,
          bumpScale: 0.3,
        }),
        textures: [grain],
      };
    }
  }
}

function readFrame(gl: WebGL2RenderingContext, W: number, H: number, tier: Tier): Uint8ClampedArray {
  const ss = tier.ss;
  const buf = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  const tw = tier.width;
  const th = tier.height;
  const out = new Uint8ClampedArray(tw * th * 4);
  const n = ss * ss;
  for (let ty = 0; ty < th; ty++) {
    for (let tx = 0; tx < tw; tx++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < ss; sy++) {
        const y = H - 1 - (ty * ss + sy); // GL rows start at the bottom
        for (let sx = 0; sx < ss; sx++) {
          const i = (y * W + tx * ss + sx) * 4;
          r += buf[i]!;
          g += buf[i + 1]!;
          b += buf[i + 2]!;
          a += buf[i + 3]!;
        }
      }
      // Colour is stored premultiplied by alpha: un-premultiply over the block so edges stay clean.
      const o = (ty * tw + tx) * 4;
      if (a > 0) {
        out[o] = (r * 255) / a;
        out[o + 1] = (g * 255) / a;
        out[o + 2] = (b * 255) / a;
      }
      out[o + 3] = a / n;
    }
  }
  return out;
}

/**
 * Renders the 24 turntable frames with WebGL on the given canvas (OffscreenCanvas in a worker, or a DOM canvas).
 * Everything is disposed before it returns, so the GL context is released straight after the bake.
 */
export function renderThreeFrames(
  spec: R3dfrSpec,
  tier: Tier,
  canvas: AnyCanvas,
  onFrame: (progress: number) => void = () => {},
): Uint8ClampedArray[] {
  const W = tier.width * tier.ss;
  const H = tier.height * tier.ss;
  const renderer = new THREE.WebGLRenderer({
    canvas: canvas as HTMLCanvasElement,
    antialias: false,
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: true,
  });
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget: THREE.WebGLRenderTarget | null = null;
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    // Variance shadows with a blur: the shadow edge is soft, like a studio light, not a hard PCF step.
    renderer.shadowMap.type = THREE.VSMShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const gl = renderer.getContext() as WebGL2RenderingContext;

    const scene = new THREE.Scene();
    envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.9;

    const key = new THREE.DirectionalLight(0xffffff, 1.7);
    key.position.set(-1.4, 2.4, 2.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const sc = key.shadow.camera as THREE.OrthographicCamera;
    sc.left = -1.2;
    sc.right = 1.2;
    sc.top = 1.2;
    sc.bottom = -1.2;
    sc.near = 0.5;
    sc.far = 8;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 9;
    key.shadow.blurSamples = 16;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.45);
    fill.position.set(2.5, 0.8, 1.5);
    scene.add(fill);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.ShadowMaterial({ opacity: 0.26 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = GROUND_Y;
    ground.receiveShadow = true;
    geometries.push(ground.geometry);
    materials.push(ground.material);
    scene.add(ground);

    const group = new THREE.Group();
    scene.add(group);
    let geo: THREE.BufferGeometry;
    try {
      geo = textGeometry(spec) ?? slabGeometry(spec);
    } catch {
      geo = slabGeometry(spec);
    }
    geometries.push(geo);
    geo.computeBoundingBox();
    const size = geo.boundingBox!.getSize(new THREE.Vector3());
    const built = bodyMaterial(spec.material, new THREE.Color(spec.color), spec.depth);
    materials.push(built.body);
    textures.push(...built.textures);
    const slab = new THREE.Mesh(geo, built.body);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    // Two contact layers: a tight dark line where the body meets the ground, and a wide soft pool around it.
    const contactTex = contactTexture();
    textures.push(contactTex);
    const tight = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false });
    const wide = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.5 });
    materials.push(tight, wide);
    const tightGeo = new THREE.PlaneGeometry(size.x * 1.06, Math.max(0.1, size.z * 1.6));
    const wideGeo = new THREE.PlaneGeometry(size.x * 1.5, Math.max(0.2, size.z * 4.5));
    geometries.push(tightGeo, wideGeo);
    const tightMesh = new THREE.Mesh(tightGeo, tight);
    const wideMesh = new THREE.Mesh(wideGeo, wide);
    for (const m of [tightMesh, wideMesh]) {
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, GROUND_Y + 0.003, 0);
      group.add(m);
    }
    wideMesh.position.y = GROUND_Y + 0.002;

    const camera = new THREE.PerspectiveCamera(FOV_DEG, W / H, 0.1, 20);
    camera.position.set(0, Math.sin(PITCH) * CAMERA_DIST, Math.cos(PITCH) * CAMERA_DIST);
    camera.lookAt(0, -0.03, 0);

    const out: Uint8ClampedArray[] = [];
    for (let i = 0; i < R3DFR_FRAMES; i++) {
      group.rotation.y = (Math.PI * 2 * i) / R3DFR_FRAMES;
      renderer.render(scene, camera);
      out.push(readFrame(gl, W, H, tier));
      onFrame((i + 1) / R3DFR_FRAMES);
    }
    return out;
  } finally {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
    envTarget?.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/** True when a WebGL 2 context can be made here (a worker or the page). Never throws. */
export function webgl2Available(): boolean {
  try {
    const c = makeCanvas(1, 1);
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}
