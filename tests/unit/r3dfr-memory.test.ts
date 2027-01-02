import { describe, expect, it } from 'vitest';
import { R3DFR_FRAMES, R3DFR_TIER } from '../../services/ai/teacherAgent/r3dfr/frames';
import { TIERS, atlasGrid, decodedBytes } from '../../services/ai/teacherAgent/model3d/lod';

// Regression guard for the r3Dfr crash work: one decoded atlas must fit inside its tier's memory budget, otherwise
// the in-memory cache evicts on every element and the board re-decodes atlases while the reader drags.
describe('r3Dfr memory budget', () => {
  it('one decoded atlas fits the memory budget of every tier', () => {
    for (const tier of Object.values(TIERS)) {
      expect(decodedBytes(tier)).toBeLessThanOrEqual(tier.memoryBytes);
    }
  });

  it('the r3Dfr default tier is low (mid and high were too slow on a throttled CPU)', () => {
    expect(R3DFR_TIER).toBe('low');
  });

  it('the atlas grid holds all turntable frames and no empty rows', () => {
    const { cols, rows } = atlasGrid(R3DFR_FRAMES);
    expect(cols * rows).toBeGreaterThanOrEqual(R3DFR_FRAMES);
    expect((rows - 1) * cols).toBeLessThan(R3DFR_FRAMES);
  });
});
