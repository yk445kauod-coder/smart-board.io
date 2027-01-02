import { describe, expect, it, beforeAll, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { libraryTools } from '../../services/ai/teacherAgent/tools/libraryTools';
import { ToolRegistry } from '../../services/ai/teacherAgent/tools/registry';
import { setLibraryLoader, takeSceneExport } from '../../services/ai/teacherAgent/tools/sceneTools';
import { parseGlb, SCENE_MAX_FILE_BYTES, SCENE_MAX_PARTS } from '../../services/ai/teacherAgent/model3d/edit/gltf';
import type { ModelDesign } from '../../services/ai/teacherAgent/model3d/design';

const root = path.resolve(__dirname, '..', '..');
const registry = new ToolRegistry(libraryTools);
let models = new Map<string, ModelDesign>();
let ctx = { board: {}, models, isAr: false } as never;

const house = (): ModelDesign => {
  const mat = { color: '#c0392b', metalness: 0, roughness: 0.5, emissive: '#000000', emissiveIntensity: 0, glass: false };
  return {
    id: 'house',
    name: 'House',
    parts: [
      { id: 'body', kind: 'box', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], material: mat },
      { id: 'roof', kind: 'cone', position: [0, 0.75, 0], rotation: [0, 0, 0], scale: [1.2, 0.5, 1.2], material: mat },
    ],
    groups: [{ id: 'all', parts: ['body', 'roof'] }],
    animations: [],
  };
};

// each test gets a fresh reply (the open-model limit is per reply)
beforeEach(() => {
  models = new Map<string, ModelDesign>();
  models.set('house', house());
  ctx = { board: {}, models, isAr: false } as never;
});

const call = (name: string, args: Record<string, unknown>) => {
  const r = registry.call(name, args, ctx);
  const text = r.content[0].text;
  return { error: !!r.isError, text, data: r.isError ? null : JSON.parse(text).data };
};
const ok = (name: string, args: Record<string, unknown>) => {
  const r = call(name, args);
  if (r.error) throw new Error(`${name} failed: ${r.text}`);
  return r.data;
};

beforeAll(() => {
  setLibraryLoader((file) => new Uint8Array(fs.readFileSync(path.join(root, 'public', file))));
});

describe('scene edit tools: import and inspect', () => {
  it('imports a library model with a part tree and size', () => {
    const d = ok('model.import', { library_id: 'dna.helix' });
    expect(d.scene_id).toMatch(/^scene\d+$/);
    expect(d.parts.length).toBeGreaterThan(0);
    expect(d.box.size.every((x: number) => x > 0)).toBe(true);
    expect(d.parts.some((p: { mesh: boolean }) => p.mesh)).toBe(true);
  });

  it('refuses an unknown library id and a missing file without throwing out of the registry', () => {
    expect(call('model.import', { library_id: 'no-such-model' }).error).toBe(true);
    setLibraryLoader(null);
    expect(call('model.import', { library_id: 'dna.helix' }).text).toContain('not available');
    setLibraryLoader((file) => new Uint8Array(fs.readFileSync(path.join(root, 'public', file))));
  });

  it('asks for exactly one source', () => {
    expect(call('model.import', {}).error).toBe(true);
  });

  it('refuses a file that is not a GLB, and an oversized one, before parsing', () => {
    expect(() => parseGlb(new Uint8Array(64))).toThrow('not a GLB');
    expect(() => parseGlb(new Uint8Array(SCENE_MAX_FILE_BYTES + 1))).toThrow('too large');
    expect(() => parseGlb(new Uint8Array(4))).toThrow();
  });

  it('lists parts and previews the box of an open model', () => {
    const id = ok('model.import', { library_id: 'dna.helix' }).scene_id;
    const list = ok('model.list_parts', { scene_id: id });
    expect(list.parts.length).toBeGreaterThan(0);
    const info = ok('model.preview_info', { scene_id: id });
    expect(info.parts).toBeGreaterThan(0);
    expect(info.vertices).toBeGreaterThan(0);
  });

  it('rejects unknown scene ids', () => {
    expect(call('model.preview_info', { scene_id: 'scene999999' }).error).toBe(true);
  });
});

describe('scene edit tools: edits and caps', () => {
  it('moves the whole model and shifts the box by the same amount', () => {
    const id = ok('model.import', { library_id: 'dna.helix' }).scene_id;
    const before = ok('model.preview_info', { scene_id: id }).box;
    ok('model.transform', { scene_id: id, move: [10, 0, 0] });
    const after = ok('model.preview_info', { scene_id: id }).box;
    expect(after.min[0] - before.min[0]).toBeCloseTo(10, 2);
    expect(after.size[0]).toBeCloseTo(before.size[0], 2);
  });

  it('checks move, rotate and scale limits', () => {
    const id = ok('model.import', { library_id: 'dna.helix' }).scene_id;
    expect(call('model.transform', { scene_id: id, move: [5000, 0, 0] }).error).toBe(true);
    expect(call('model.transform', { scene_id: id, scale: 0 }).error).toBe(true);
    expect(call('model.transform', { scene_id: id, scale: [1, 1, 500] }).error).toBe(true);
    expect(call('model.transform', { scene_id: id }).error).toBe(true);
    expect(call('model.transform', { scene_id: id, part: 'no-such-part', move: [1, 0, 0] }).error).toBe(true);
  });

  it('failed edits change nothing, and undo drops the last edit', () => {
    const id = ok('model.import', { library_id: 'dna.helix' }).scene_id;
    const a = ok('model.preview_info', { scene_id: id });
    expect(call('model.transform', { scene_id: id, part: 'no-such-part', move: [1, 0, 0] }).error).toBe(true);
    expect(ok('model.preview_info', { scene_id: id }).edits).toBe(0);
    ok('model.transform', { scene_id: id, scale: 2 });
    expect(ok('model.preview_info', { scene_id: id }).edits).toBe(1);
    ok('model.undo', { scene_id: id });
    const b = ok('model.preview_info', { scene_id: id });
    expect(b.box).toEqual(a.box);
    expect(call('model.undo', { scene_id: id }).error).toBe(true);
  });

  it('caps the number of edits per model', () => {
    const id = ok('model.import', { library_id: 'dna.helix' }).scene_id;
    for (let i = 0; i < 40; i++) ok('model.transform', { scene_id: id, move: [0, 0, 0.01] });
    expect(call('model.transform', { scene_id: id, move: [0, 0, 0.01] }).error).toBe(true);
  });

  it('recolours, removes, duplicates, arrays, mirrors and labels parts without changing the library', () => {
    const id = ok('model.import', { library_id: 'dna.helix' }).scene_id;
    const parts = ok('model.list_parts', { scene_id: id }).parts.filter((p: { mesh: boolean }) => p.mesh).map((p: { path: string }) => p.path);
    expect(parts.length).toBeGreaterThanOrEqual(2);
    const n0 = ok('model.preview_info', { scene_id: id }).parts;
    ok('model.scene_set_material', { scene_id: id, part: parts[0], color: '#ff0000', glass: true });
    ok('model.remove_part', { scene_id: id, part: parts[1] });
    expect(ok('model.preview_info', { scene_id: id }).parts).toBeLessThan(n0);
    ok('model.duplicate', { scene_id: id, part: parts[0], offset: [0, 1, 0] });
    ok('model.scene_array', { scene_id: id, part: parts[0], count: 3, step: [0.5, 0, 0] });
    ok('model.scene_mirror', { scene_id: id, part: parts[0], axis: 'x', at: 0 });
    ok('model.scene_label_part', { scene_id: id, part: parts[0], text: 'seat' });
    expect(call('model.scene_array', { scene_id: id, part: parts[0], count: 21, step: [1, 0, 0] }).error).toBe(true);
    expect(call('model.scene_set_material', { scene_id: id, part: parts[0], color: 'red' }).error).toBe(true);
    // the library file itself is untouched: a new import still has the original count
    const fresh = ok('model.import', { library_id: 'dna.helix' }).scene_id;
    expect(ok('model.preview_info', { scene_id: fresh }).parts).toBe(n0);
  });

  it('keeps the part count under the cap when arrays repeat', () => {
    const id = ok('model.import', { library_id: 'dna.helix' }).scene_id;
    const part = ok('model.list_parts', { scene_id: id }).parts.find((p: { mesh: boolean }) => p.mesh).path;
    let err = '';
    for (let i = 0; i < 12 && !err; i++) {
      const r = call('model.scene_array', { scene_id: id, part, count: 20, step: [0.1 * (i + 1), 0, 0] });
      if (r.error) err = r.text;
    }
    expect(err).toContain('limit');
    expect(ok('model.preview_info', { scene_id: id }).parts).toBeLessThanOrEqual(SCENE_MAX_PARTS);
  });

  it('imports an agent design as an editable scene', () => {
    const d = ok('model.import', { design_id: 'house' });
    expect(d.parts.map((p: { path: string }) => p.path)).toContain('all/roof');
    expect(d.box.size[1]).toBeGreaterThan(0.9);
    expect(call('model.import', { design_id: 'nothing' }).error).toBe(true);
  });
});

describe('end to end: library model to edited GLB', () => {
  it('imports, recolours two parts, scales, merges a primitive, exports and re-reads the changes', () => {
    const id = ok('model.import', { library_id: 'dna.helix' }).scene_id;
    const meshParts = ok('model.list_parts', { scene_id: id }).parts.filter((p: { mesh: boolean }) => p.mesh).map((p: { path: string }) => p.path);
    const [p1, p2] = meshParts.slice(0, 2);
    const sizeBefore = ok('model.preview_info', { scene_id: id }).box.size;

    ok('model.scene_set_material', { scene_id: id, part: p1, color: '#ff0000' });
    ok('model.scene_set_material', { scene_id: id, part: p2, color: '#00ff00', metalness: 0.9, roughness: 0.1 });
    ok('model.transform', { scene_id: id, scale: 2 });
    ok('model.merge', { scene_id: id, design_id: 'house', offset: [2, 0, 0], label: 'extra' });

    models.set('prim', {
      id: 'prim',
      name: 'Box',
      parts: [{ id: 'b', kind: 'box', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], material: { color: '#0000ff', metalness: 0, roughness: 0.5, emissive: '#000000', emissiveIntensity: 0, glass: false } }],
      groups: [],
      animations: [],
    });
    const scaledBox = ok('model.preview_info', { scene_id: id }).box;
    // the house merged at x=2 already widens the box, so check it is at least the doubled chair
    expect(scaledBox.size[0]).toBeGreaterThan(sizeBefore[0] * 2 - 0.001);
    ok('model.merge', { scene_id: id, design_id: 'prim', offset: [0, scaledBox.max[1] + 0.5, 0], label: 'primitive' });
    const sizeAfter = ok('model.preview_info', { scene_id: id }).box.size;
    expect(sizeAfter[0]).toBeGreaterThanOrEqual(scaledBox.size[0] - 0.001);
    expect(sizeAfter[1]).toBeGreaterThan(scaledBox.size[1]);

    const exp = ok('model.export_glb', { scene_id: id });
    expect(exp.bytes).toBeGreaterThan(1000);
    const bytes = takeSceneExport(models, id);
    expect(bytes).not.toBeNull();
    const asset = parseGlb(bytes!);
    const j = asset.json;
    const named = (name: string) => j.nodes.findIndex((n: { name?: string }) => n.name === name);
    const mat = (name: string) => {
      const node = j.nodes[named(name)];
      const prim = j.meshes[node.mesh].primitives[0];
      return j.materials[prim.material].pbrMetallicRoughness;
    };
    const redPart = p1.split('/').pop();
    const greenPart = p2.split('/').pop();
    expect(mat(redPart).baseColorFactor.slice(0, 3)).toEqual([1, 0, 0]);
    expect(mat(greenPart).baseColorFactor.slice(0, 3)[1]).toBeCloseTo(1, 3);
    expect(mat(greenPart).metallicFactor).toBeCloseTo(0.9, 3);
    expect(named('merged') !== -1 || named('extra') !== -1).toBe(true);
    expect(named('primitive')).toBeGreaterThan(-1);
    expect(asset.bin!.length).toBeGreaterThan(0);
    // the re-read file has the scaled whole-model transform on its roots
    const scaled = j.scenes[0].nodes.map((i: number) => j.nodes[i].matrix ?? null).filter(Boolean);
    expect(scaled.length).toBeGreaterThan(0);
    expect(takeSceneExport(models, id)).toBeNull();
  });
});
