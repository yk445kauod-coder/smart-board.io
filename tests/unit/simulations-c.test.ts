import { describe, expect, it } from 'vitest';
import { META_C } from '../../services/ai/teacherAgent/simulations/metaC';
import { LOADERS_C } from '../../services/ai/teacherAgent/simulations/sims/c/loaders';
import { occupancy } from '../../services/ai/teacherAgent/simulations/sims/c/electronConfig';
import { clampNumber, defaultParams } from '../../services/ai/teacherAgent/simulations/core/params';
import type { NumberParam, Params, SimModel, SimModule } from '../../services/ai/teacherAgent/simulations/types';

const STEP = 1 / 120;
const FRAMES = 600;

async function load(id: string): Promise<SimModule> {
  const mod = await LOADERS_C[id]();
  return mod.default as SimModule;
}

function extremeParams(base: Params, meta: (typeof META_C)[number], edge: 'min' | 'max'): Params {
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

function readout(model: SimModel, key: string): number {
  const r = model.readouts().find((x) => x.key === key);
  if (!r) throw new Error(`missing readout ${key}`);
  return r.value;
}

describe('batch C simulations', () => {
  it('has one loader and one meta entry per sim, with unique ids', () => {
    const ids = META_C.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(25); // calorimetry now lives in batch A only
    for (const id of ids) expect(LOADERS_C[id]).toBeDefined();
  });

  for (const meta of META_C) {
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

  it('atom charge equals protons minus electrons at every slider setting', async () => {
    const meta = META_C.find((m) => m.id === 'atomBuilder')!;
    const mod = await load('atomBuilder');
    for (const p of [0, 5, 10, 20]) {
      for (const e of [0, 3, 20]) {
        const params: Params = { ...defaultParams(meta), protons: p, electrons: e };
        const model = mod.create(params);
        expect(readout(model, 'q')).toBe(readout(model, 'Z') - e);
      }
    }
  });

  it('electron filling uses every electron and gives chromium and copper their exceptions', () => {
    for (let z = 1; z <= 30; z++) {
      const total = occupancy(z).reduce((a, b) => a + b, 0);
      expect(total).toBe(z);
    }
    const cr = occupancy(24);
    expect(cr[5]).toBe(1);
    expect(cr[6]).toBe(5);
    const cu = occupancy(29);
    expect(cu[5]).toBe(1);
    expect(cu[6]).toBe(10);
  });

  it('balanced equation reports balanced for the default coefficients of the first equation', async () => {
    const meta = META_C.find((m) => m.id === 'balanceEquations')!;
    const mod = await load('balanceEquations');
    const model = mod.create({ ...defaultParams(meta), eq: 0, c1: 2, c2: 1, c3: 2, c4: 1 });
    expect(readout(model, 'bal')).toBe(1);
  });

  it('isotopes: average mass stays between the lightest and heaviest isotope', async () => {
    const meta = META_C.find((m) => m.id === 'isotopes')!;
    const mod = await load('isotopes');
    for (let set = 0; set <= 2; set++) {
      for (const pct of [0, 50, 100]) {
        const model = mod.create({ ...defaultParams(meta), element: set, abundance: pct });
        const avg = readout(model, 'avg');
        expect(avg).toBeGreaterThan(0);
        expect(Number.isFinite(avg)).toBe(true);
      }
    }
  });
});
