import type { AgentAction } from './schema';

/**
 * Resolves picture actions before the board is changed. Each picture gets a
 * per-try timeout and one retry; all pictures run in parallel under one overall
 * cap. Anything that fails resolves to null, and the executor puts a labelled
 * placeholder on the board instead. The caller never waits longer than the cap.
 */

export type ImageResolver = (description: string, signal?: AbortSignal) => Promise<string | null>;

export const IMAGE_TRY_MS = 20_000;
export const IMAGE_ATTEMPTS = 2;
export const IMAGE_TOTAL_MS = 25_000;

const withTimeout = <T>(work: Promise<T>, ms: number): Promise<T | null> =>
  new Promise<T | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    work
      .then((value) => resolve(value))
      .catch(() => resolve(null))
      .finally(() => clearTimeout(timer));
  });

async function resolveOne(resolver: ImageResolver, description: string, signal?: AbortSignal): Promise<string | null> {
  for (let attempt = 1; attempt <= IMAGE_ATTEMPTS; attempt += 1) {
    if (signal?.aborted) return null;
    const url = await withTimeout(resolver(description, signal), IMAGE_TRY_MS);
    if (url) return url;
  }
  return null;
}

/** Map of action index to loaded address (or null for placeholder). */
export async function resolveImages(
  actions: AgentAction[],
  resolver: ImageResolver | undefined,
  signal?: AbortSignal,
): Promise<Record<number, string | null>> {
  const result: Record<number, string | null> = {};
  if (!resolver) return result;
  const jobs: Promise<void>[] = [];
  actions.forEach((action, index) => {
    if (action.type !== 'image') return;
    jobs.push(resolveOne(resolver, action.description, signal).then((url) => {
      result[index] = url;
    }));
  });
  if (jobs.length === 0) return result;
  let cap: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(jobs),
    new Promise<void>((resolve) => { cap = setTimeout(resolve, IMAGE_TOTAL_MS); }),
  ]);
  if (cap) clearTimeout(cap);
  // A picture that did not arrive in time has no key, and the executor puts a placeholder.
  return { ...result };
}

/**
 * Browser check that an address actually produces a picture. Resolves false when
 * there is no image loader (for example in tests) or when it fails or times out.
 */
export function imageLoads(url: string, timeoutMs = IMAGE_TRY_MS): Promise<boolean> {
  if (typeof Image === 'undefined') return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      resolve(false);
    }, timeoutMs);
    img.onload = () => {
      clearTimeout(timer);
      resolve(true);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(false);
    };
    img.src = url;
  });
}
