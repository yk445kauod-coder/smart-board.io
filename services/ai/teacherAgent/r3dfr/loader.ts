/**
 * Loads r3Dfr atlases: memory LRU, then IndexedDB, then a worker (or the main thread in slices when workers are
 * missing). One render runs at a time so several elements on the board do not fight for the CPU.
 */
import { ByteLru, pruneOrder } from '../model3d/cache';
import { TIERS, TierId, atlasGrid } from '../model3d/lod';
import { encodeAtlas } from '../model3d/pipeline';
import { r3dfrKey } from './cache';
import { R3DFR_FRAMES, R3dfrSpec, renderR3dfrFrame, buildR3dfrScene } from './frames';

export interface R3dfrAtlas {
  bitmap: ImageBitmap;
  n: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
}

const DB_NAME = 'hyv-r3dfr';
const STORE = 'atlas';
const DISK_BUDGET = 96 * 1024 * 1024;
const memory = new ByteLru<R3dfrAtlas>(TIERS.mid.memoryBytes);
const inflight = new Map<string, Promise<R3dfrAtlas>>();
let chain: Promise<unknown> = Promise.resolve();

function queue<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn);
  chain = next.catch(() => undefined);
  return next;
}

/** One database connection for the whole session. Opening a new one per read or write leaked connections. */
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' });
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      resolve(null);
    };
  });
  return dbPromise;
}

async function readBlob(key: string): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve((req.result as { blob: Blob } | undefined)?.blob ?? null);
    req.onerror = () => resolve(null);
  });
}

async function writeBlob(key: string, blob: Blob): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
  store.put({ key, blob, bytes: blob.size, lastUsed: Date.now() });
  const rows = await new Promise<{ key: string; bytes: number; lastUsed: number }[]>((resolve) => {
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as { key: string; bytes: number; lastUsed: number }[]) ?? []);
    req.onerror = () => resolve([]);
  });
  const drop = pruneOrder(rows, DISK_BUDGET);
  const tx = db.transaction(STORE, 'readwrite').objectStore(STORE);
  for (const k of drop) tx.delete(k);
}

function renderInWorker(spec: R3dfrSpec, tier: TierId, onProgress: (p: number) => void): Promise<Blob | null> {
  if (typeof Worker === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return resolve(null);
    }
    worker.onmessage = (ev: MessageEvent<{ type: string; value?: number; blob?: Blob }>) => {
      const m = ev.data;
      if (m.type === 'progress') onProgress(m.value ?? 0);
      if (m.type === 'done' && m.blob) {
        worker.terminate();
        resolve(m.blob);
      }
      if (m.type === 'error') {
        worker.terminate();
        resolve(null);
      }
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(null);
    };
    worker.postMessage({ type: 'start', spec, tier });
  });
}

async function renderOnMainThread(spec: R3dfrSpec, tierId: TierId, onProgress: (p: number) => void): Promise<Blob> {
  const tier = TIERS[tierId];
  const scene = buildR3dfrScene(spec);
  const frames: Uint8ClampedArray[] = [];
  for (let i = 0; i < R3DFR_FRAMES; i++) {
    frames.push(renderR3dfrFrame(scene, tier, i));
    onProgress((i + 1) / R3DFR_FRAMES);
    await new Promise((r) => setTimeout(r, 0));
  }
  return encodeAtlas(frames, tier);
}

async function toAtlas(blob: Blob, tierId: TierId): Promise<R3dfrAtlas> {
  const tier = TIERS[tierId];
  const bitmap = await createImageBitmap(blob);
  const { cols, rows } = atlasGrid(R3DFR_FRAMES);
  return { bitmap, n: R3DFR_FRAMES, cols, rows, width: tier.width, height: tier.height };
}

/** Returns a decoded turntable atlas for this element, from memory, disk or a fresh render. */
export function loadR3dfr(spec: R3dfrSpec, tierId: TierId, onProgress: (p: number) => void = () => {}): Promise<R3dfrAtlas> {
  const key = r3dfrKey(spec, tierId);
  const hit = memory.get(key);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(key);
  if (running) return running;
  const run = (async () => {
    let blob = await readBlob(key);
    if (!blob) {
      blob = await queue(async () => (await renderInWorker(spec, tierId, onProgress)) ?? (await renderOnMainThread(spec, tierId, onProgress)));
      void writeBlob(key, blob).catch(() => undefined);
    }
    const atlas = await toAtlas(blob, tierId);
    memory.put(key, atlas, atlas.width * atlas.height * 4 * atlas.n);
    return atlas;
  })();
  inflight.set(key, run);
  run.finally(() => inflight.delete(key)).catch(() => undefined);
  return run;
}
