import { describe, expect, it } from 'vitest';
import {
  SIM_IDS,
  findSimByText,
  getMeta,
  loadSim,
  prepareSim,
  resolveSimId,
} from '../../services/ai/teacherAgent/simulations/registry';
import { phOf } from '../../services/ai/teacherAgent/simulations/sims/ph';
import { rng } from '../../services/ai/teacherAgent/simulations/sims/util';
import { defaultParams, sanitizeParams } from '../../services/ai/teacherAgent/simulations/core/params';

const STEP = 1 / 120;

describe('simulation registry', () => {
  it('has metadata and a loader for every id', async () => {
    expect(SIM_IDS.length).toBeGreaterThanOrEqual(16);
    for (const id of SIM_IDS) {
      expect(getMeta(id)).toBeDefined();
      const mod = await loadSim(id);
      expect(typeof mod.create).toBe('function');
      expect(typeof mod.draw).toBe('function');
    }
  });

  it('resolves Arabic keywords to the right simulation', () => {
    expect(resolveSimId('بندول')).toBe('pendulum');
    expect(resolveSimId('مقذوف')).toBe('projectile');
    expect(resolveSimId('دائرة كهربية')).toBe('circuit');
    expect(resolveSimId('عدسة')).toBe('optics');
    expect(resolveSimId('الرقم الهيدروجيني')).toBe('ph');
  });

  it('keyword fallback finds a simulation inside a lesson sentence', () => {
    expect(findSimByText('نشرح حركة البندول البسيط في الفيزياء')).toBe('pendulum');
    expect(findSimByText('قانون أوم في دائرة كهربائية بسيطة')).toBe('circuit');
    expect(findSimByText('درس في الجغرافيا عن الأنهار')).toBeUndefined();
  });

  it('returns undefined for unknown ids and prepares known ones', () => {
    expect(resolveSimId('no-such-sim-xyz')).toBeUndefined();
    expect(prepareSim('no-such-sim-xyz', {})).toBeUndefined();
    const prepared = prepareSim('pendulum', {});
    expect(prepared?.id).toBe('pendulum');
  });
});

describe('simulation parameters', () => {
  it('reads Arabic-Indic digits and snaps values to the slider step', () => {
    const meta = getMeta('ph');
    expect(meta).toBeDefined();
    if (!meta) return;
    const { params } = sanitizeParams(meta, { acidConc: '٠٫٢٥', baseConc: 99 });
    expect(params.acidConc).toBeCloseTo(0.25, 5);
    expect(params.baseConc).toBeLessThanOrEqual(0.5);
  });

  it('falls back to defaults for missing values', () => {
    const meta = getMeta('states');
    if (!meta) throw new Error('missing meta');
    expect(sanitizeParams(meta, {}).params).toEqual(defaultParams(meta));
  });
});

describe('deterministic physics', () => {
  async function trace(id: string, steps: number): Promise<string> {
    const mod = await loadSim(id);
    const meta = getMeta(id);
    if (!meta) throw new Error(`missing meta ${id}`);
    const model = mod.create(defaultParams(meta));
    for (let i = 0; i < steps; i++) model.step(STEP);
    return JSON.stringify(model.readouts().map((r) => r.value));
  }

  it('gives the same numbers on two runs for every simulation', async () => {
    for (const id of SIM_IDS) {
      const a = await trace(id, 600);
      const b = await trace(id, 600);
      expect(a, id).toBe(b);
      expect(a.includes('NaN'), id).toBe(false);
    }
  });

  it('pH: strong acid and strong base give the expected values', () => {
    // 0.1 M acid, 25 mL: excess H+ concentration is 0.1 M, so pH 1.
    expect(phOf(0.1, 25, 0.1, 0)).toBeCloseTo(1, 2);
    // Equal moles of acid and base: neutral.
    expect(phOf(0.1, 25, 0.1, 25)).toBe(7);
    // Base in excess by 2.5 mmol over 75 mL: [OH-] = 0.0333 M, pH about 12.52.
    const basic = phOf(0.1, 25, 0.1, 50);
    expect(basic).toBeGreaterThan(12);
    expect(basic).toBeLessThan(13);
  });

  it('seeded generator repeats its sequence', () => {
    const a = rng(7);
    const b = rng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
