import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bakedFileUrl, bakedKey } from '../../services/ai/teacherAgent/model3d/baked';

const manifest = {
  version: 1,
  frames: 2,
  sizes: [512, 256],
  models: {
    'cube|turn': {
      cols: 2,
      rows: 1,
      n: 2,
      files: { '512': 'cube-512.webp', '256': 'cube-256.webp' },
      boxes: [{ face_front: [0, 0, 0.5, 1] }, { face_front: [0.5, 0, 1, 1] }],
    },
  },
};

/** A tiny stand-in for OffscreenCanvas so the render fallback can run under Node. */
class FakeCanvas {
  width = 0;
  height = 0;
  getContext() {
    return new Proxy({}, { get: () => () => undefined });
  }
  async convertToBlob() {
    return new Blob([new Uint8Array([7, 7, 7])], { type: 'image/webp' });
  }
}

const seen: string[] = [];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

beforeEach(() => {
  vi.resetModules();
  seen.length = 0;
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1, height: 1, close() {} })));
  vi.stubGlobal('HTMLCanvasElement', class {});
  vi.stubGlobal(
    'ImageData',
    class {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number,
      ) {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('baked manifest helpers', () => {
  it('builds keys and urls the loader and bake script agree on', () => {
    expect(bakedKey('cube', null)).toBe('cube|turn');
    expect(bakedKey('dna', 'twist')).toBe('dna|twist');
    expect(bakedFileUrl('cube-512.webp')).toBe('/model3d/cube-512.webp');
  });
});

describe('loadSequence baked-first path', () => {
  it('uses the shipped atlas and scales part boxes to the tier size', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.endsWith('manifest.json')) return jsonResponse(manifest);
        return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      }),
    );
    vi.stubGlobal('OffscreenCanvas', undefined);
    const { loadSequence } = await import('../../services/ai/teacherAgent/model3d/loader');
    const out = await loadSequence({ modelId: 'cube', clip: null, tier: 'mid' });
    expect(seen).toEqual(['/model3d/manifest.json', '/model3d/cube-512.webp']);
    expect(out.meta.n).toBe(2);
    expect(out.meta.cols).toBe(2);
    expect(out.meta.width).toBe(512);
    expect(out.meta.boxes[0].face_front).toEqual([0, 0, 256, 512]);
    expect(out.meta.boxes[1].face_front).toEqual([256, 0, 512, 512]);
  });

  it('serves the second request from memory without refetching', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.endsWith('manifest.json')) return jsonResponse(manifest);
        return new Response(new Uint8Array([1]), { status: 200 });
      }),
    );
    const { loadSequence } = await import('../../services/ai/teacherAgent/model3d/loader');
    await loadSequence({ modelId: 'cube', clip: null, tier: 'mid' });
    await loadSequence({ modelId: 'cube', clip: null, tier: 'mid' });
    expect(seen.filter((u) => u.endsWith('cube-512.webp')).length).toBe(1);
  });

  it('falls back to the render path when the manifest is missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        seen.push(url);
        return new Response('nope', { status: 404 });
      }),
    );
    vi.stubGlobal('OffscreenCanvas', FakeCanvas);
    const { loadSequence } = await import('../../services/ai/teacherAgent/model3d/loader');
    const out = await loadSequence({ modelId: 'cube', clip: null, tier: 'low' });
    expect(seen).toEqual(['/model3d/manifest.json']);
    expect(out.meta.width).toBe(256);
    expect(out.meta.n).toBeGreaterThan(0);
    expect(out.meta.boxes.length).toBe(out.meta.n);
  }, 120000);

  it('falls back to the render path for a model that is not in the manifest', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.endsWith('manifest.json')) return jsonResponse(manifest);
        return new Response('nope', { status: 404 });
      }),
    );
    vi.stubGlobal('OffscreenCanvas', FakeCanvas);
    const { loadSequence } = await import('../../services/ai/teacherAgent/model3d/loader');
    const out = await loadSequence({ modelId: 'torus', clip: null, tier: 'low' });
    expect(seen).toContain('/model3d/manifest.json');
    expect(seen.some((u) => u.includes('torus'))).toBe(false);
    expect(out.meta.modelId).toBe('torus');
  }, 120000);

  it('falls back when the atlas file fails to download', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.endsWith('manifest.json')) return jsonResponse(manifest);
        throw new Error('network down');
      }),
    );
    vi.stubGlobal('OffscreenCanvas', FakeCanvas);
    const { loadSequence } = await import('../../services/ai/teacherAgent/model3d/loader');
    const out = await loadSequence({ modelId: 'cube', clip: null, tier: 'mid' });
    expect(seen).toContain('/model3d/cube-512.webp');
    expect(out.meta.modelId).toBe('cube');
    expect(out.meta.width).toBe(512);
  }, 120000);
});
