import { describe, expect, it } from 'vitest';
import { EDU_MODELS, eduById } from '../../services/ai/teacherAgent/model3d/edu/index';
import { electronShells, ELEMENTS } from '../../services/ai/teacherAgent/model3d/edu/kit';
import { MOLECULE_SPECS, validateMolecule } from '../../services/ai/teacherAgent/model3d/edu/molecules';
import { facesOf, SOLID_MODELS, SOLIDS } from '../../services/ai/teacherAgent/model3d/edu/geometry';
import { modelToGlb } from '../../services/ai/teacherAgent/model3d/edu/glb';
import { parseGlb } from '../../services/ai/teacherAgent/model3d/edit/gltf';

const built = (id: string) => {
  const m = eduById(id);
  if (!m) throw new Error(`missing ${id}`);
  return { m, scene: m.build(null, 0) };
};

describe('educational model kit', () => {
  it('has unique ids, named parts and keywords for every model', () => {
    const ids = EDU_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of EDU_MODELS) {
      expect(m.ar.length).toBeGreaterThan(0);
      expect(m.en.length).toBeGreaterThan(0);
      expect(m.parts.length).toBeGreaterThan(0);
      expect(m.kw.ar.length).toBeGreaterThan(0);
      expect(m.kw.en.length).toBeGreaterThan(0);
    }
  });

  it('every model builds, every object belongs to a declared part, and every declared part is drawn', () => {
    for (const m of EDU_MODELS) {
      const scene = m.build(null, 0);
      expect(scene.objects.length, m.id).toBeGreaterThan(0);
      const declared = new Set(m.parts.map((p) => p.id));
      const drawn = new Set(scene.objects.map((o) => o.part));
      for (const o of scene.objects) expect(declared.has(o.part), `${m.id} undeclared part ${o.part}`).toBe(true);
      for (const id of declared) expect(drawn.has(id), `${m.id} part ${id} not drawn`).toBe(true);
    }
  });

  it('electron shells follow 2, 8, 8, 2 for Z = 1..20 and sum to Z', () => {
    expect(electronShells(11)).toEqual([2, 8, 1]);
    expect(electronShells(18)).toEqual([2, 8, 8]);
    expect(electronShells(20)).toEqual([2, 8, 8, 2]);
    for (const el of ELEMENTS) {
      const s = electronShells(el.z);
      expect(s.reduce((a, b) => a + b, 0), el.en).toBe(el.z);
      expect(Math.max(...s), el.en).toBeLessThanOrEqual(8);
    }
  });

  it('each atom has exactly Z protons and one ring per shell', () => {
    for (const el of ELEMENTS) {
      const { scene } = built(`atom.${el.symbol}`);
      const protons = scene.objects.filter((o) => o.part === 'protons').length;
      const rings = scene.objects.filter((o) => /^shell_\d+$/.test(o.part)).length;
      expect(protons, el.en).toBe(el.z);
      expect(rings, el.en).toBe(electronShells(el.z).length);
    }
  });

  it('molecules obey valence: H2O has 2 bonds, CH4 4, CO2 double bonds, N2 triple', () => {
    for (const spec of MOLECULE_SPECS) expect(validateMolecule(spec), spec.id).toEqual([]);
    const bonds = (id: string) => MOLECULE_SPECS.find((s) => s.id === id)!.bonds;
    expect(bonds('molecule.water').length).toBe(2);
    expect(bonds('molecule.methane').length).toBe(4);
    expect(bonds('molecule.co2').every((b) => b.order === 2)).toBe(true);
    expect(bonds('molecule.nitrogen')[0].order).toBe(3);
  });

  it('water has the right bond length (0.9572 A) and angle (104.5 degrees)', () => {
    const s = MOLECULE_SPECS.find((x) => x.id === 'molecule.water')!;
    const K = 1.6;
    const O = s.atoms[0].pos;
    const d = (p: number[]) => Math.hypot(p[0] - O[0], p[1] - O[1], p[2] - O[2]);
    const h1 = s.atoms[1].pos;
    const h2 = s.atoms[2].pos;
    expect(d(h1) / K).toBeCloseTo(0.9572, 3);
    const dot = (h1[0] * h2[0] + h1[1] * h2[1]) / (d(h1) * d(h2));
    expect((Math.acos(dot) * 180) / Math.PI).toBeCloseTo(104.52, 1);
  });

  it('platonic solids have the right face counts and face sizes', () => {
    const expected: Record<string, [number, number]> = {
      tetrahedron: [4, 3],
      octahedron: [8, 3],
      icosahedron: [20, 3],
      dodecahedron: [12, 5],
      cube: [6, 4],
    };
    for (const s of SOLIDS) {
      const faces = facesOf(s);
      expect(faces.length, s.en).toBe(expected[s.en][0]);
      for (const f of faces) expect(f.length, s.en).toBe(expected[s.en][1]);
    }
    expect(SOLID_MODELS.length).toBe(5);
  });

  it('every model exports to GLB and reads back with the same number of nodes', () => {
    for (const m of EDU_MODELS) {
      const bytes = modelToGlb(m);
      const asset = parseGlb(bytes);
      expect(asset.json.nodes.length, m.id).toBe(m.build(null, 0).objects.length);
    }
  });
});
