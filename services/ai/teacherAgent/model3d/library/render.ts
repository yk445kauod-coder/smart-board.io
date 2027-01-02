/**
 * Bakes a 24-frame turntable atlas (448 px frames, 6 by 4, WebP) from a library GLB with
 * three.js. Only this file and atlas.ts import three, and only through a lazy import,
 * so the board bundle does not grow until a library model is shown.
 *
 * Lighting: studio room environment (PMREM), ACES tone mapping, one soft shadow light
 * and a shadow-only ground under the model. The model is centred and scaled so its
 * largest side is 2 units, then framed from a fixed camera. Edits are applied to cloned
 * materials, so the shared loaded scene is never changed.
 */
import type * as THREE_NS from 'three';
import { resolvePartEdit, type ModelEdits } from './edits';

export const FRAME_PX = 448;
export const FRAMES = 24;
export const COLS = 6;
export const ROWS = 4;
const FOV_DEG = 30;
const CAMERA_ELEVATION = 0.3;

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

type ThreeModule = typeof THREE_NS;

/** Loads the GLB (meshopt and WebP textures are decoded on load). Lazy: three is fetched here only. */
export async function loadLibraryRoot(url: string): Promise<{ three: ThreeModule; scene: THREE_NS.Group }> {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  return { three: THREE, scene: gltf.scene };
}

/** Applies ModelEdits to a loaded scene: visibility and transforms by node name, materials by mesh or ancestor name. */
export function applyEditsToScene(root: THREE_NS.Object3D, edits: ModelEdits | undefined): void {
  const parts = edits?.parts ?? {};
  const deg = Math.PI / 180;
  root.traverse((obj) => {
    const own = parts[obj.name];
    if (own) {
      if (own.visible !== undefined) obj.visible = own.visible;
      if (own.position) obj.position.set(...own.position);
      if (own.rotation) obj.rotation.set(own.rotation[0] * deg, own.rotation[1] * deg, own.rotation[2] * deg);
      if (own.scale) obj.scale.set(...own.scale);
    }
    const mesh = obj as THREE_NS.Mesh;
    if (!mesh.isMesh) return;
    let key = '';
    for (let o: THREE_NS.Object3D | null = obj; o && o !== root.parent; o = o.parent) {
      if (parts[o.name]) {
        key = o.name;
        break;
      }
    }
    const p = resolvePartEdit(edits, key);
    if (Object.keys(p).length === 0) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mesh.material = list.map((src) => {
      const m = (src as THREE_NS.MeshStandardMaterial).clone();
      if (p.color) m.color.set(p.color);
      if (p.metalness !== undefined) m.metalness = p.metalness;
      if (p.roughness !== undefined) m.roughness = p.roughness;
      if (p.emissive) m.emissive.set(p.emissive);
      if (p.emissiveIntensity !== undefined) m.emissiveIntensity = p.emissiveIntensity;
      if (p.opacity !== undefined) {
        m.opacity = p.opacity;
        m.transparent = p.opacity < 1;
        m.depthWrite = p.opacity >= 1;
      }
      return m;
    });
  });
}

/** Centres the scene and scales its bounding sphere to radius 1 (so no corner is cut by the frame), inside a pivot that spins. */
export function normalisePivot(THREE: ThreeModule, scene: THREE_NS.Object3D): THREE_NS.Group {
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const radius = size.length() / 2 || 1;
  const pivot = new THREE.Group();
  scene.position.sub(centre);
  scene.scale.multiplyScalar(1 / radius);
  pivot.add(scene);
  return pivot;
}

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function encodeWebp(c: AnyCanvas): Promise<Blob> {
  if ('convertToBlob' in c) return c.convertToBlob({ type: 'image/webp', quality: 0.86 });
  return new Promise((resolve, reject) =>
    (c as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/webp', 0.86),
  );
}

export interface BakeResult {
  blob: Blob;
  frames: number;
  cols: number;
  rows: number;
  frameMs: number[];
  totalMs: number;
}

/** Renders the turntable and packs it into one WebP atlas. Main-thread path; throws on WebGL failure. */
export async function bakeLibraryTurntable(url: string, edits: ModelEdits | undefined): Promise<BakeResult> {
  const t0 = performance.now();
  const { three: THREE, scene: loaded } = await loadLibraryRoot(url);
  applyEditsToScene(loaded, edits);
  const pivot = normalisePivot(THREE, loaded);

  const view = makeCanvas(FRAME_PX, FRAME_PX);
  const renderer = new THREE.WebGLRenderer({ canvas: view as HTMLCanvasElement, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(FRAME_PX, FRAME_PX, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const stage = new THREE.Scene();
  const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
  const pmrem = new THREE.PMREMGenerator(renderer);
  stage.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  stage.add(pivot);

  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(2.5, 4, 3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0005;
  stage.add(key);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.22 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.01;
  ground.receiveShadow = true;
  stage.add(ground);

  const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.1, 50);
  const dist = (1 / Math.sin((FOV_DEG * Math.PI) / 360)) * 1.12;
  camera.position.set(0, dist * CAMERA_ELEVATION, dist);
  camera.lookAt(0, 0, 0);

  const atlas = makeCanvas(FRAME_PX * COLS, FRAME_PX * ROWS);
  const ctx = (atlas as HTMLCanvasElement).getContext('2d') as CanvasRenderingContext2D;
  const frameMs: number[] = [];
  try {
    for (let i = 0; i < FRAMES; i++) {
      const f0 = performance.now();
      pivot.rotation.y = (i / FRAMES) * Math.PI * 2;
      renderer.render(stage, camera);
      ctx.drawImage(view as HTMLCanvasElement, (i % COLS) * FRAME_PX, Math.floor(i / COLS) * FRAME_PX);
      frameMs.push(performance.now() - f0);
    }
    const blob = await encodeWebp(atlas);
    return { blob, frames: FRAMES, cols: COLS, rows: ROWS, frameMs, totalMs: performance.now() - t0 };
  } finally {
    pmrem.dispose();
    stage.traverse((o) => {
      const m = o as THREE_NS.Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((x) => x.dispose());
    });
    renderer.dispose();
    renderer.forceContextLoss?.();
  }
}
