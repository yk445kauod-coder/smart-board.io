/**
 * Loads atlases: memory LRU, then IndexedDB, then a worker (or the main
 * thread in slices when workers are missing). Results are cached by key.
 */
import { ByteLru, pruneOrder, sequenceKey } from './cache';
import { AtlasMeta, SequenceJob, SequenceSpec, atlasMeta, encodeAtlas } from './pipeline';
import type { BoxMap } from './playback';
import { TIERS, Tier, decodedBytes } from './lod';
import { BakedEntry, bakedFileUrl, bakedKey, loadBakedManifest } from './baked';

export interface LoadedSequence {
  bitmap: ImageBitmap;
  meta: AtlasMeta;
}

const DB_NAME = 'hyv-model3d';
const STORE = 'atlas';
const DISK_BUDGET = 160 * 1024 * 1024;
const memory = new ByteLru<LoadedSequence>(TIERS.mid.memoryBytes);
const inflight = new Map<string, Promise<LoadedSequence>>();

/** Lets the device tier change the in-memory budget. */
export function setMemoryBudget(bytes: number): void {
  memory.setBudget(bytes);
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

interface StoredAtlas {
  key: string;
  blob: Blob;
  meta: AtlasMeta;
  lastUsed: number;
  bytes: number;
}

async function readDisk(key: string): Promise<StoredAtlas | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const req = db.transaction(STORE, 'readwrite').objectStore(STORE).get(key);
    req.onsuccess = () => {
      const row = req.result as StoredAtlas | undefined;
      if (row) {
        db.transaction(STORE, 'readwrite').objectStore(STORE).put({ ...row, lastUsed: Date.now() });
      }
      resolve(row ?? null);
    };
    req.onerror = () => resolve(null);
  });
}

async function writeDisk(row: StoredAtlas): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
  store.put(row);
  const all = await new Promise<StoredAtlas[]>((resolve) => {
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as StoredAtlas[]) ?? []);
    req.onerror = () => resolve([]);
  });
  const drop = pruneOrder(all.map((r) => ({ key: r.key, bytes: r.bytes, lastUsed: r.lastUsed })), DISK_BUDGET);
  const tx = db.transaction(STORE, 'readwrite').objectStore(STORE);
  for (const k of drop) tx.delete(k);
}

function renderInWorker(spec: SequenceSpec, onProgress: (p: number) => void): Promise<{ blob: Blob; meta: AtlasMeta } | null> {
  if (typeof Worker === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return resolve(null);
    }
    worker.onmessage = (ev: MessageEvent<{ type: string; value?: number; blob?: Blob; meta?: AtlasMeta }>) => {
      const m = ev.data;
      if (m.type === 'progress') onProgress(m.value ?? 0);
      if (m.type === 'done' && m.blob && m.meta) {
        worker.terminate();
        resolve({ blob: m.blob, meta: m.meta });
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
    worker.postMessage({ type: 'start', spec });
  });
}

async function renderOnMainThread(spec: SequenceSpec, tier: Tier, onProgress: (p: number) => void) {
  const job = new SequenceJob(spec, tier);
  while (!job.step(8)) {
    onProgress(job.progress);
    await new Promise((r) => setTimeout(r, 0));
  }
  const blob = await encodeAtlas(job.frames, tier);
  return { blob, meta: atlasMeta(job, sequenceKey(spec.modelId, spec.clip, spec.tier)) };
}

async function toLoaded(blob: Blob, meta: AtlasMeta): Promise<LoadedSequence> {
  const bitmap = await createImageBitmap(blob);
  return { bitmap, meta };
}

/** Returns a decoded atlas, from memory, disk or a fresh render. */
let renderQueue: Promise<unknown> = Promise.resolve();

/** One render at a time: cards that mount together would otherwise fight for the same CPU. */
function queueRender<T>(fn: () => Promise<T>): Promise<T> {
  const next = renderQueue.then(fn, fn);
  renderQueue = next.catch(() => undefined);
  return next;
}

/** Picks the shipped frame size: the tier's own size when present, else the largest shipped size. */
function bakedSize(entry: BakedEntry, want: number): number | null {
  if (entry.files[String(want)]) return want;
  const sizes = Object.keys(entry.files).map(Number).filter((n) => n > 0);
  return sizes.length ? Math.max(...sizes) : null;
}

/** Uses a pre-rendered atlas from public/model3d when one exists for this model and clip. */
async function loadBaked(spec: SequenceSpec): Promise<LoadedSequence | null> {
  const manifest = await loadBakedManifest();
  const entry: BakedEntry | undefined = manifest?.models[bakedKey(spec.modelId, spec.clip)];
  if (!entry || typeof fetch === 'undefined') return null;
  const size = bakedSize(entry, TIERS[spec.tier].width);
  const file = size ? entry.files[String(size)] : undefined;
  if (!size || !file) return null;
  try {
    const res = await fetch(bakedFileUrl(file));
    if (!res.ok) return null;
    const blob = await res.blob();
    const meta: AtlasMeta = {
      key: sequenceKey(spec.modelId, spec.clip, spec.tier),
      modelId: spec.modelId,
      clip: spec.clip,
      tier: TIERS[spec.tier].id,
      cols: entry.cols,
      rows: entry.rows,
      n: entry.n,
      width: size,
      height: size,
      boxes: entry.boxes.map((frame) => {
        const out: BoxMap = {};
        for (const [id, b] of Object.entries(frame)) {
          out[id] = [b[0] * size, b[1] * size, b[2] * size, b[3] * size];
        }
        return out;
      }),
      decodedBytes: entry.n * size * size * 4,
    };
    return await toLoaded(blob, meta);
  } catch {
    return null;
  }
}

export function loadSequence(spec: SequenceSpec, onProgress: (p: number) => void = () => {}): Promise<LoadedSequence> {
  const key = sequenceKey(spec.modelId, spec.clip, spec.tier);
  const hit = memory.get(key);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(key);
  if (running) return running;
  const run = (async () => {
    const baked = await loadBaked(spec);
    if (baked) {
      memory.put(key, baked, baked.meta.decodedBytes);
      return baked;
    }
    const disk = await readDisk(key);
    let loaded: LoadedSequence;
    if (disk) {
      loaded = await toLoaded(disk.blob, disk.meta);
    } else {
      const tier = TIERS[spec.tier];
      const out = await queueRender(async () => (await renderInWorker(spec, onProgress)) ?? (await renderOnMainThread(spec, tier, onProgress)));
      loaded = await toLoaded(out.blob, out.meta);
      void writeDisk({ key, blob: out.blob, meta: out.meta, lastUsed: Date.now(), bytes: out.blob.size }).catch(() => {});
    }
    memory.put(key, loaded, loaded.meta.decodedBytes);
    return loaded;
  })();
  inflight.set(key, run);
  run.finally(() => inflight.delete(key)).catch(() => {});
  return run;
}

