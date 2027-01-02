import { describe, expect, it } from 'vitest';
import { eduById } from '../../services/ai/teacherAgent/model3d/edu/index';
import { modelToGlb } from '../../services/ai/teacherAgent/model3d/edu/glb';
import { hasEduViewer } from '../../services/ai/teacherAgent/model3d/library/eduViewer';

describe('free view opens for education models placed on the board', () => {
  it.each(['molecule.water', 'cell.animal', 'heart.human', 'solar.system'])('%s has a viewer', (id) => {
    expect(hasEduViewer(id)).toBe(true);
    expect(eduById(id)).toBeDefined();
  });

  it('refuses ids that are not education models', () => {
    expect(hasEduViewer('d_made_by_agent')).toBe(false);
  });

  it('writes a binary glTF (magic "glTF") with bytes for each education model', () => {
    for (const id of ['molecule.water', 'cell.animal', 'heart.human', 'solar.system']) {
      const m = eduById(id);
      expect(m).toBeDefined();
      const bytes = modelToGlb(m!);
      expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('glTF');
      expect(bytes.byteLength).toBeGreaterThan(1000);
    }
  });
});
