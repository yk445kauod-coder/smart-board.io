/// <reference lib="webworker" />
/**
 * Web Worker entry for r3Dfr: renders the 24 turntable frames off the main thread, reports progress per frame and
 * posts back one atlas image.
 */
import { TIERS, TierId } from '../model3d/lod';
import { encodeAtlas } from '../model3d/pipeline';
import { R3dfrSpec, renderR3dfrFrames } from './frames';

interface StartMessage {
  type: 'start';
  spec: R3dfrSpec;
  tier: TierId;
}

self.onmessage = async (ev: MessageEvent<StartMessage>) => {
  const msg = ev.data;
  if (msg.type !== 'start') return;
  try {
    const tier = TIERS[msg.tier];
    const frames = renderR3dfrFrames(msg.spec, tier, (value) => self.postMessage({ type: 'progress', value }));
    const blob = await encodeAtlas(frames, tier);
    self.postMessage({ type: 'done', blob });
  } catch {
    self.postMessage({ type: 'error' });
  }
};
