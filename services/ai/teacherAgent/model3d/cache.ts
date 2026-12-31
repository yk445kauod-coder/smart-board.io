/**
 * Cache keys, a byte-budgeted LRU, and the eviction order used for the
 * IndexedDB blob store. Pure logic so it can be tested in Node.
 */

/** Bump when the renderer or a model changes, so old atlases are never reused. */
export const ENGINE_VERSION = 'm3d-1';

export function sequenceKey(modelId: string, clip: string | null, tier: string): string {
  return [ENGINE_VERSION, modelId, clip ?? 'turn', tier].join('|');
}

export class ByteLru<V> {
  private map = new Map<string, { value: V; bytes: number }>();
  private used = 0;

  constructor(private budget: number) {}

  get bytesUsed(): number {
    return this.used;
  }

  setBudget(bytes: number): void {
    this.budget = bytes;
  }

  get size(): number {
    return this.map.size;
  }

  get(key: string): V | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    // Re-insert to mark as most recently used.
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.value;
  }

  /** Stores a value and returns the keys that were evicted to stay within budget. */
  put(key: string, value: V, bytes: number): string[] {
    const old = this.map.get(key);
    if (old) {
      this.used -= old.bytes;
      this.map.delete(key);
    }
    this.map.set(key, { value, bytes });
    this.used += bytes;
    const evicted: string[] = [];
    for (const k of [...this.map.keys()]) {
      if (this.used <= this.budget) break;
      if (k === key) continue;
      const e = this.map.get(k);
      if (!e) continue;
      this.used -= e.bytes;
      this.map.delete(k);
      evicted.push(k);
    }
    return evicted;
  }

  has(key: string): boolean {
    return this.map.has(key);
  }
}

export interface StoredEntry {
  key: string;
  bytes: number;
  lastUsed: number;
}

/** Oldest-first keys to delete so the total fits the budget. */
export function pruneOrder(entries: StoredEntry[], budget: number): string[] {
  const sorted = [...entries].sort((a, b) => a.lastUsed - b.lastUsed);
  let total = sorted.reduce((acc, e) => acc + e.bytes, 0);
  const out: string[] = [];
  for (const e of sorted) {
    if (total <= budget) break;
    out.push(e.key);
    total -= e.bytes;
  }
  return out;
}
