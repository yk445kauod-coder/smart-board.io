import { describe, expect, it } from 'vitest';
import { META_B } from '../../services/ai/teacherAgent/simulations/metaB';
import { LOADERS_B } from '../../services/ai/teacherAgent/simulations/sims/b/loaders';
import { clampNumber, defaultParams } from '../../services/ai/teacherAgent/simulations/core/params';
import type { NumberParam, Params, SimModel, SimModule } from '../../services/ai/teacherAgent/simulations/types';

const STEP = 1 / 120;
const FRAMES = 600;

async function load(id: string): Promise<SimModule> {
  const mod = await LOADERS_B[id]();
  return mod.default as SimModule;
}

function extremeParams(base: Params, meta: (typeof META_B)[number], edge: 'min' | 'max'): Params {
  const out: Params = { ...base };
  for (const p of meta.params) {
    if (p.kind !== 'number') continue;
    out[p.key] = edge === 'min' ? p.min : p.max;
  }
  return out;
}

function runTrace(model: SimModel, frames: number): void {
  for (let i = 0; i < frames; i++) {
    model.step(STEP);
    for (const r of model.readouts()) {
      if (!Number.isFinite(r.value)) throw new Error(`readout ${r.key} not finite at frame ${i}`);
    }
    for (const b of model.bars?.() ?? []) {
      if (!Number.isFinite(b.value)) throw new Error(`bar ${b.key} not finite at frame ${i}`);
    }
  }
}

describe('batch B simulations', () => {
  it('has one loader and one meta entry per sim, with unique ids', () => {
    const ids = META_B.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(26);
    for (const id of ids) expect(LOADERS_B[id]).toBeDefined();
  });

  for (const meta of META_B) {
    describe(meta.id, () => {
      it('builds with default parameters and runs 600 finite frames', async () => {
        const mod = await load(meta.id);
        expect(typeof mod.create).toBe('function');
        expect(typeof mod.draw).toBe('function');
        const model = mod.create(defaultParams(meta));
        runTrace(model, FRAMES);
        expect(model.readouts().length).toBeGreaterThan(0);
      });

      it('stays finite at the slider limits', async () => {
        const mod = await load(meta.id);
        for (const edge of ['min', 'max'] as const) {
          const model = mod.create(extremeParams(defaultParams(meta), meta, edge));
          runTrace(model, 240);
        }
      });

      it('clamps out-of-range slider values', () => {
        for (const p of meta.params) {
          if (p.kind !== 'number') continue;
          const np: NumberParam = p;
          expect(clampNumber(np, np.max + 1000)).toBeLessThanOrEqual(np.max);
          expect(clampNumber(np, np.min - 1000)).toBeGreaterThanOrEqual(np.min);
        }
      });
    });
  }

  it('half-life count never increases and never goes below zero', async () => {
    const meta = META_B.find((m) => m.id === 'halfLife')!;
    const mod = await load('halfLife');
    const model = mod.create(defaultParams(meta));
    let prev = Infinity;
    for (let i = 0; i < FRAMES; i++) {
      model.step(STEP);
      const n = model.readouts().find((r) => r.key === 'N')!.value;
      expect(n).toBeLessThanOrEqual(prev);
      expect(n).toBeGreaterThanOrEqual(0);
      prev = n;
    }
  });
});
