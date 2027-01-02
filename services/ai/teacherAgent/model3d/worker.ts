/// <reference lib="webworker" />
/**
 * Web Worker entry: renders a whole sequence off the main thread and posts
 * back the atlas blob plus per-frame part boxes.
 */
import { SequenceJob, SequenceSpec, atlasMeta, encodeAtlas } from './pipeline';
import { sequenceKey } from './cache';
import { TIERS } from './lod';

interface StartMessage {
  type: 'start';
  spec: SequenceSpec;
}

self.onmessage = async (ev: MessageEvent<StartMessage>) => {
  const msg = ev.data;
  if (msg.type !== 'start') return;
  try {
    const tier = TIERS[msg.spec.tier];
    const job = new SequenceJob(msg.spec, tier);
    while (!job.step(12)) {
      self.postMessage({ type: 'progress', value: job.progress });
    }
    const blob = await encodeAtlas(job.frames, tier);
    const key = sequenceKey(msg.spec.modelId, msg.spec.clip, msg.spec.tier);
    self.postMessage({ type: 'done', blob, meta: atlasMeta(job, key) });
  } catch {
    self.postMessage({ type: 'error' });
  }
};
