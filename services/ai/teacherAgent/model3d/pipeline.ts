/**
 * Frame sequence rendering in small time slices, and atlas encoding.
 * Runs in a Web Worker when available, or on the main thread in slices.
 */
import { getModel, buildScene, frameCamera, ModelDef } from './models';
import { renderFrame } from './raster';
import { BoxMap } from './playback';
import { Tier, TierId, TIERS, atlasGrid } from './lod';

export interface SequenceSpec {
  modelId: string;
  clip: string | null;
  tier: TierId;
}

export class SequenceJob {
  readonly frames: Uint8ClampedArray[] = [];
  readonly boxes: BoxMap[] = [];
  private i = 0;
  readonly n: number;
  private readonly def: ModelDef;

  constructor(
    readonly spec: SequenceSpec,
    readonly tier: Tier,
  ) {
    const def = getModel(spec.modelId);
    if (!def) throw new Error(`unknown model ${spec.modelId}`);
    this.def = def;
    this.n = tier.frames;
  }

  get progress(): number {
    return this.i / this.n;
  }

  get done(): boolean {
    return this.i >= this.n;
  }

  /** Renders frames until the time budget is used up. Returns true when finished. */
  step(budgetMs: number): boolean {
    const t0 = Date.now();
    while (this.i < this.n) {
      const cam = frameCamera(this.def, this.spec.clip, this.i, this.n);
      const scene = buildScene(this.def, this.spec.clip, this.i / this.n);
      const r = renderFrame(scene, { width: this.tier.width, height: this.tier.height, ss: this.tier.ss, camera: cam });
      this.frames.push(r.rgba);
      this.boxes.push(r.boxes);
      this.i++;
      if (Date.now() - t0 >= budgetMs) break;
    }
    return this.done;
  }
}

/** Packs frames into one atlas image (WebP, or PNG where WebP is missing). */
export async function encodeAtlas(frames: Uint8ClampedArray[], tier: Tier): Promise<Blob> {
  const { cols, rows } = atlasGrid(frames.length);
  const cw = tier.width * cols;
  const ch = tier.height * rows;
  const canvas: OffscreenCanvas | HTMLCanvasElement =
    typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(cw, ch) : document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  if (!ctx) throw new Error('no 2d context');
  frames.forEach((f, i) => {
    const img = new ImageData(new Uint8ClampedArray(f), tier.width, tier.height);
    ctx.putImageData(img, (i % cols) * tier.width, Math.floor(i / cols) * tier.height);
  });
  if (typeof HTMLCanvasElement !== 'undefined' && canvas instanceof HTMLCanvasElement) {
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/webp', 0.92),
    );
  }
  return (canvas as OffscreenCanvas).convertToBlob({ type: 'image/webp', quality: 0.92 });
}

export interface AtlasMeta {
  key: string;
  modelId: string;
  clip: string | null;
  tier: TierId;
  cols: number;
  rows: number;
  n: number;
  width: number;
  height: number;
  boxes: BoxMap[];
  decodedBytes: number;
}

export function atlasMeta(job: SequenceJob, key: string): AtlasMeta {
  const { cols, rows } = atlasGrid(job.n);
  return {
    key,
    modelId: job.spec.modelId,
    clip: job.spec.clip,
    tier: job.spec.tier,
    cols,
    rows,
    n: job.n,
    width: job.tier.width,
    height: job.tier.height,
    boxes: job.boxes,
    decodedBytes: job.n * job.tier.width * job.tier.height * 4,
  };
}

