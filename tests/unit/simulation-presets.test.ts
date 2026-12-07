import { describe, expect, it } from 'vitest';
import { SIMULATION_PRESETS } from '../../src/board/simulationPresets';

describe('simulation presets', () => {
  it('ships at least 12 offline simulations', () => {
    expect(SIMULATION_PRESETS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(SIMULATION_PRESETS.map((preset) => preset.id)).size).toBe(SIMULATION_PRESETS.length);
    expect(SIMULATION_PRESETS.every((preset) => preset.title && preset.html.includes('new p5'))).toBe(true);
  });
  it('contains syntactically valid browser scripts', () => {
    for (const preset of SIMULATION_PRESETS) {
      const scripts = [...preset.html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
      expect(scripts.length).toBeGreaterThan(0);
      for (const script of scripts) expect(() => new Function(script[1] ?? '')).not.toThrow();
    }
  });
  it('covers the core subjects', () => {
    const subjects = new Set(SIMULATION_PRESETS.map((preset) => preset.subject));
    for (const subject of ['فيزياء', 'كيمياء', 'أحياء', 'رياضيات', 'جغرافيا']) expect(subjects.has(subject)).toBe(true);
  });
});
