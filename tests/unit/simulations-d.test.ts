import { describe, expect, it } from 'vitest';
import { META_D } from '../../services/ai/teacherAgent/simulations/metaD';
import { LOADERS_D } from '../../services/ai/teacherAgent/simulations/sims/d/loaders';
import { clampNumber, defaultParams } from '../../services/ai/teacherAgent/simulations/core/params';
import type { NumberParam, Params, SimModel, SimModule } from '../../services/ai/teacherAgent/simulations/types';

const STEP = 1 / 120;
const FRAMES = 600;

async function load(id: string): Promise<SimModule> {
  const mod = await LOADERS_D[id]();
  return mod.default as SimModule;
}

function extremeParams(base: Params, meta: (typeof META_D)[number], edge: 'min' | 'max'): Params {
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

describe('batch D simulations', () => {
  it('has one loader and one meta entry per sim, with unique ids', () => {
    const ids = META_D.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(34);
    for (const id of ids) expect(LOADERS_D[id]).toBeDefined();
  });

  it('marks the 3D sim as 3D in its title', () => {
    const meta = META_D.find((m) => m.id === 'isoSolids');
    expect(meta).toBeDefined();
    expect(meta!.title.en).toContain('3D');
    expect(meta!.title.ar).toContain('3D');
  });

  it('gives every sim Arabic and English keywords', () => {
    for (const meta of META_D) {
      expect(meta.keywords.length).toBeGreaterThan(0);
      expect(meta.title.ar.length).toBeGreaterThan(0);
      expect(meta.title.en.length).toBeGreaterThan(0);
    }
  });

  for (const meta of META_D) {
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

  it('moon illumination stays between 0 and 100 percent', async () => {
    const meta = META_D.find((m) => m.id === 'moonPhases')!;
    const mod = await load('moonPhases');
    const model = mod.create(defaultParams(meta));
    for (let i = 0; i < FRAMES; i++) {
      model.step(STEP);
      const ill = readout(model, 'ill');
      expect(ill).toBeGreaterThanOrEqual(0);
      expect(ill).toBeLessThanOrEqual(100);
    }
  });

  it('daylight hours stay between 0 and 24 at every latitude and day', async () => {
    const meta = META_D.find((m) => m.id === 'seasons')!;
    const mod = await load('seasons');
    for (const edge of ['min', 'max'] as const) {
      const model = mod.create(extremeParams(defaultParams(meta), meta, edge));
      for (let i = 0; i < FRAMES; i++) {
        model.step(STEP);
        const hrs = readout(model, 'hours');
        expect(hrs).toBeGreaterThanOrEqual(0);
        expect(hrs).toBeLessThanOrEqual(24);
      }
    }
  });

  it('greenhouse surface is never colder than the bare Earth', async () => {
    const meta = META_D.find((m) => m.id === 'greenhouseEffect')!;
    const mod = await load('greenhouseEffect');
    for (const edge of ['min', 'max'] as const) {
      const model = mod.create(extremeParams(defaultParams(meta), meta, edge));
      expect(readout(model, 'warm')).toBeGreaterThanOrEqual(0);
    }
  });

  it('predator and prey populations never go negative', async () => {
    const meta = META_D.find((m) => m.id === 'predatorPrey')!;
    const mod = await load('predatorPrey');
    const model = mod.create(defaultParams(meta));
    for (let i = 0; i < FRAMES; i++) {
      model.step(STEP);
      for (const r of model.readouts()) {
        if (/prey|pred/i.test(r.key)) expect(r.value).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('simplified fraction is the same value as the original fraction', async () => {
    const meta = META_D.find((m) => m.id === 'fractionArea')!;
    const mod = await load('fractionArea');
    const model = mod.create(defaultParams(meta));
    const num = readout(model, 's1');
    const den = readout(model, 's1d');
    expect(den).toBeGreaterThan(0);
    expect(num / den).toBeCloseTo(readout(model, 'f1'), 9);
  });

  it('Riemann approximation error is a finite non-negative percentage', async () => {
    const meta = META_D.find((m) => m.id === 'riemannSums')!;
    const mod = await load('riemannSums');
    const model = mod.create(defaultParams(meta));
    const err = readout(model, 'err');
    expect(err).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(err)).toBe(true);
  });
});
