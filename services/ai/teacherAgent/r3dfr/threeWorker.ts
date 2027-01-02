/// <reference lib="webworker" />
/**
 * Web Worker entry for the r3Dfr WebGL backend. Renders the frames on an OffscreenCanvas, posts progress, then one
 * atlas image. The worker is created for one render and terminated after it, so three is released with it.
 * The loader falls back to the software worker when this one reports an error.
 */
import { TIERS, TierId } from '../model3d/lod';
import { encodeAtlas } from '../model3d/pipeline';
import type { R3dfrSpec } from './frames';
import { renderThreeFrames } from './threeFrames';
import { loadBundledFonts } from './glyphs';

interface StartMessage {
  type: 'start-three';
  spec: R3dfrSpec;
  tier: TierId;
}

self.onmessage = async (ev: MessageEvent<StartMessage>) => {
  const msg = ev.data;
  if (msg.type !== 'start-three') return;
  try {
    const tier = TIERS[msg.tier];
    await loadBundledFonts();
    const canvas = new OffscreenCanvas(tier.width * tier.ss, tier.height * tier.ss);
    const frames = renderThreeFrames(msg.spec, tier, canvas, (value) => self.postMessage({ type: 'progress', value }));
    const blob = await encodeAtlas(frames, tier);
    self.postMessage({ type: 'done', blob });
  } catch (e) {
    self.postMessage({ type: 'error', message: String((e as Error)?.stack ?? e).slice(0, 500) });
  }
};
