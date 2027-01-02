import { describe, expect, it } from 'vitest';
import { META_A } from '../../services/ai/teacherAgent/simulations/metaA';
import { SIM_IDS, loadSim } from '../../services/ai/teacherAgent/simulations/registry';
import { defaultParams } from '../../services/ai/teacherAgent/simulations/core/params';
import type { Params, Readout, SimMeta, SimModel } from '../../services/ai/teacherAgent/simulations/types';

const STEP = 1 / 120;

/** A canvas context stub: every method is a no-op, measureText returns a width. */
function fakeCtx(): CanvasRenderingContext2D {
  const store: Record<string, unknown> = {};
  const handler: ProxyHandler<Record<string, unknown>> = {
    get(t, prop) {
      if (prop in t) return t[prop as string];
      if (prop === 'measureText') return () => ({ width: 10 });
      return () => undefined;
    },
    set(t, prop, v) {
      t[prop as string] = v;
      return true;
    },
  };
  return new Proxy(store, handler) as unknown as CanvasRenderingContext2D;
}

function readoutMap(model: SimModel): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of model.readouts() as Readout[]) out[r.key] = r.value;
  return out;
}

async function run(meta: SimMeta, params: Params, steps: number) {
  const mod = await loadSim(meta.id);
  const model = mod.create(params);
  for (let i = 0; i < steps; i++) model.step(STEP);
  return { mod, model };
}

describe('batch A simulations: registry', () => {
  it('lists every batch A id in the registry with a loader', async () => {
    for (const m of META_A) {
      expect(SIM_IDS).toContain(m.id);
      const mod = await loadSim(m.id);
      expect(typeof mod.create).toBe('function');
      expect(typeof mod.draw).toBe('function');
    }
    expect(META_A.length).toBe(24);
  });

  it('has bilingual titles, summaries and keywords', () => {
    for (const m of META_A) {
      expect(m.title.ar.length).toBeGreaterThan(0);
      expect(m.title.en.length).toBeGreaterThan(0);
      expect(m.summary.ar.length).toBeGreaterThan(0);
      expect(m.keywords.length).toBeGreaterThan(0);
    }
  });
});

describe.each(META_A.map((m) => [m.id, m] as const))('simulation %s', (_id, meta) => {
  it('runs 600 steps with default parameters and gives finite readouts', async () => {
    const { model } = await run(meta, defaultParams(meta), 600);
    const map = readoutMap(model);
    expect(Object.keys(map).length).toBeGreaterThan(0);
    for (const [k, v] of Object.entries(map)) expect(Number.isFinite(v), k).toBe(true);
    for (const r of model.readouts() as Readout[]) {
      expect(r.label.ar.length).toBeGreaterThan(0);
      expect(r.label.en.length).toBeGreaterThan(0);
    }
  });

  it('stays finite at every slider minimum and maximum', async () => {
    const base = defaultParams(meta);
    for (const p of meta.params) {
      if (p.kind !== 'number') continue;
      for (const v of [p.min, p.max]) {
        const { model } = await run(meta, { ...base, [p.key]: v }, 200);
        for (const [k, val] of Object.entries(readoutMap(model))) {
          expect(Number.isFinite(val), `${p.key}=${v} ${k}`).toBe(true);
        }
      }
    }
  });

  it('draws without throwing in Arabic and English', async () => {
    const { mod, model } = await run(meta, defaultParams(meta), 50);
    for (const isAr of [true, false]) {
      expect(() => mod.draw({ ctx: fakeCtx(), w: 480, h: 320, isAr }, model, defaultParams(meta), 1)).not.toThrow();
    }
  });
});

describe('batch A simulations: physics checks', () => {
  it('kepler period is 2π in units where GM = a = 1', async () => {
    const { model } = await run(META_A.find((m) => m.id === 'kepler') as SimMeta, { ecc: 0.3 }, 10);
    expect(readoutMap(model).T).toBeCloseTo(2 * Math.PI, 6);
  });

  it('carnot efficiency is 1 - Tc/Th', async () => {
    const meta = META_A.find((m) => m.id === 'carnotPV') as SimMeta;
    const { model } = await run(meta, { hotTemp: 600, coldTemp: 300 }, 1);
    expect(readoutMap(model).eff).toBeCloseTo(50, 6);
  });

  it('calorimetry without a cup gives the mass-weighted final temperature', async () => {
    const meta = META_A.find((m) => m.id === 'calorimetry') as SimMeta;
    const { model } = await run(meta, { hotMass: 0.2, hotTemp: 80, coldMass: 0.3, coldTemp: 20, cupHeat: 0 }, 1);
    expect(readoutMap(model).tf).toBeCloseTo(44, 6);
  });

  it('spring series and parallel constants combine correctly', async () => {
    const meta = META_A.find((m) => m.id === 'springSeriesParallel') as SimMeta;
    const { model } = await run(meta, { k1: 40, k2: 80, load: 10 }, 1);
    const map = readoutMap(model);
    expect(map.ks).toBeCloseTo((40 * 80) / 120, 6);
    expect(map.kp).toBeCloseTo(120, 6);
  });

  it('buoyancy submerged fraction is object density over fluid density', async () => {
    const meta = META_A.find((m) => m.id === 'buoyancy') as SimMeta;
    const { model } = await run(meta, { objDensity: 600, fluidDensity: 1000, volume: 2 }, 1);
    expect(readoutMap(model).frac).toBeCloseTo(60, 6);
  });

  it('thermal expansion follows ΔL = L0 α ΔT for steel', async () => {
    const meta = META_A.find((m) => m.id === 'thermalExpansion') as SimMeta;
    const { model } = await run(meta, { material: 0, length: 1, deltaT: 50 }, 1);
    expect(readoutMap(model).dL).toBeCloseTo(0.6, 6);
  });

  it('carnot work equals heat in minus heat out', async () => {
    const meta = META_A.find((m) => m.id === 'carnotPV') as SimMeta;
    const { model } = await run(meta, { hotTemp: 600, coldTemp: 300 }, 1);
    const map = readoutMap(model);
    expect(map.w).toBeCloseTo(map.qh - map.qc, 6);
  });
});
