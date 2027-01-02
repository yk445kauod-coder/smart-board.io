/**
 * Turntable atlases for library models. Memory first, then IndexedDB (separate database
 * from the designed-model cache), then a bake. The key is the model id plus a hash of its
 * edits, so a recoloured model never reuses the plain atlas. Failures reject; the board
 * node then shows its placeholder and the rest of the board keeps working.
 */
import type { LoadedSequence } from '../loader';
import type { AtlasMeta } from '../pipeline';
import { LIBRARY } from './search';
import { libraryCacheKey, normalizeEdits, type ModelEdits } from './edits';
import { bakeLibraryTurntable, COLS, FRAME_PX, FRAMES, ROWS } from './render';

const DB_NAME = 'hyv-model3d-library';
const STORE = 'atlas';
const DISK_BUDGET = 120 * 1024 * 1024;
const ENGINE = 'lib-1';

const inflight = new Map<string, Promise<LoadedSequence>>();
const memory = new Map<string, LoadedSequence>();
const MEMORY_LIMIT = 24;

interface StoredAtlas {
  key: string;
  blob: Blob;
  bytes: number;
  lastUsed: number;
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

async function readDisk(key: string): Promise<StoredAtlas | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve((req.result as StoredAtlas | undefined) ?? null);
    req.onerror = () => resolve(null);
  });
}

/** Keeps the newest atlases under DISK_BUDGET. */
async function writeDisk(row: StoredAtlas): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
  store.put(row);
  const all = await new Promise<StoredAtlas[]>((resolve) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as StoredAtlas[]) ?? []);
    req.onerror = () => resolve([]);
  });
  let total = all.reduce((s, r) => s + r.bytes, 0);
  const oldestFirst = [...all].filter((r) => r.key !== row.key).sort((a, b) => a.lastUsed - b.lastUsed);
  const tx = db.transaction(STORE, 'readwrite').objectStore(STORE);
  for (const r of oldestFirst) {
    if (total <= DISK_BUDGET) break;
    tx.delete(r.key);
    total -= r.bytes;
  }
}

function metaFor(modelId: string, key: string): AtlasMeta {
  return {
    key,
    modelId,
    clip: null,
    tier: 'mid',
    cols: COLS,
    rows: ROWS,
    n: FRAMES,
    width: FRAME_PX,
    height: FRAME_PX,
    boxes: Array.from({ length: FRAMES }, () => ({})),
  } as unknown as AtlasMeta;
}

function remember(key: string, seq: LoadedSequence): void {
  memory.delete(key);
  memory.set(key, seq);
  while (memory.size > MEMORY_LIMIT) {
    const first = memory.keys().next().value;
    if (first === undefined) break;
    memory.delete(first);
  }
}

/** The library entry for an id, or null when the id is not in the manifest. */
export function libraryFile(modelId: string): string | null {
  return LIBRARY.find((m) => m.id === modelId)?.file ?? null;
}

/**
 * Returns the atlas for a library model with the given edits. Same shape as the
 * designed-model loader, so the board player draws both the same way.
 */
export function loadLibraryAtlas(modelId: string, edits: ModelEdits | undefined): Promise<LoadedSequence> {
  const clean = normalizeEdits(edits);
  if (clean.ok === false) return Promise.reject(new Error(clean.error));
  const file = libraryFile(modelId);
  if (!file) return Promise.reject(new Error('unknown library model'));
  const key = libraryCacheKey(modelId, clean.value, ENGINE);
  const hit = memory.get(key);
  if (hit) return Promise.resolve(hit);
  const pending = inflight.get(key);
  if (pending) return pending;

  const job = (async (): Promise<LoadedSequence> => {
    const stored = await readDisk(key);
    if (stored) {
      const seq = { bitmap: await createImageBitmap(stored.blob), meta: metaFor(modelId, key) };
      remember(key, seq);
      return seq;
    }
    const baked = await bakeLibraryTurntable(file, clean.value);
    const seq = { bitmap: await createImageBitmap(baked.blob), meta: metaFor(modelId, key) };
    remember(key, seq);
    void writeDisk({ key, blob: baked.blob, bytes: baked.blob.size, lastUsed: Date.now() });
    return seq;
  })();
  inflight.set(key, job);
  job.finally(() => inflight.delete(key)).catch(() => undefined);
  return job;
}
