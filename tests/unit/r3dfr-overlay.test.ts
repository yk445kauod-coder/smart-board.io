import { describe, expect, it } from 'vitest';
import { convertSelectedTo3d, flattenSelected, overlayIdFor, r3dfrPaletteAction } from '../../services/ai/teacherAgent/r3dfr/overlay';

const shape = (id: string, selected = false) =>
  ({ id, type: 'shape', position: { x: 10, y: 20 }, selected, data: { id, type: 'shape', width: 200, height: 100, shapeType: 'rectangle', color: '#123456' } }) as never;
const stroke = (id: string) =>
  ({ id, type: 'sketch', position: { x: 0, y: 0 }, selected: true, data: { id, type: 'sketch', width: 120, height: 80, points: [[0, 0], [60, 40], [120, 0], [60, 80]] } }) as never;

describe('r3Dfr overlay on the board', () => {
  it('adds one overlay over the selected element and keeps the element', () => {
    const nodes = [shape('a', true), shape('b')];
    const out = convertSelectedTo3d(nodes)!;
    expect(out).toHaveLength(3);
    const ov = out.find((n) => n.id === overlayIdFor('a'))!;
    expect(ov.type).toBe('r3dfr');
    expect(ov.position).toEqual({ x: 10, y: 20 });
    expect((ov.data as any).sourceId).toBe('a');
    expect((ov.data as any).r3dfr.spin).toBe(false);
    expect(out.find((n) => n.id === 'a')).toBe(nodes[0]);
  });

  it('does nothing with no selection, two selections or an element that is already 3D', () => {
    expect(convertSelectedTo3d([shape('a'), shape('b')])).toBeNull();
    expect(convertSelectedTo3d([shape('a', true), shape('b', true)])).toBeNull();
    const once = convertSelectedTo3d([shape('a', true)])!;
    expect(convertSelectedTo3d(once)).toBeNull();
  });

  it('converts a drawn stroke, and a second press flattens it back to the original list', () => {
    const nodes = [stroke('s')];
    const out = convertSelectedTo3d(nodes)!;
    const spec = (out[1].data as any).r3dfr;
    expect(spec.points.length).toBeGreaterThanOrEqual(3);
    const flat = flattenSelected(out)!;
    expect(flat.map((n) => n.id)).toEqual(['s']);
  });

  it('flattening an element with no overlay returns null', () => {
    expect(flattenSelected([shape('a', true)])).toBeNull();
  });

  it('palette entry carries Arabic and English labels and runs the given action', () => {
    let ran = 0;
    const ar = r3dfrPaletteAction(true, () => ran++);
    const en = r3dfrPaletteAction(false, () => ran++);
    expect(ar.label).toBe('حوّل لـ٣D');
    expect(en.label).toBe('Convert to 3D');
    ar.run();
    expect(ran).toBe(1);
  });
});
