/**
 * Scene to GLB for the educational kit. Every object is baked into world space
 * (so node transforms are not needed), one mesh per object, one material per
 * colour. Normals use the rotation part of the matrix, which is exact for
 * rotations and uniform scales; the kit only uses those.
 */
import { Asset, Json, exportGlb } from '../edit/gltf';
import { SceneBuilder, Vec3, applyPoint } from '../geom';
import type { EduModel } from './kit';

const ARRAY_BUFFER = 34962;
const ELEMENT_BUFFER = 34963;
const FLOAT = 5126;
const UINT = 5125;

function dirOf(m: readonly number[], n: Vec3): Vec3 {
  const x = m[0] * n[0] + m[1] * n[1] + m[2] * n[2];
  const y = m[4] * n[0] + m[5] * n[1] + m[6] * n[2];
  const z = m[8] * n[0] + m[9] * n[1] + m[10] * n[2];
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

export function sceneToAsset(b: SceneBuilder, name: string): Asset {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const bufferViews: Json[] = [];
  const accessors: Json[] = [];
  const meshes: Json[] = [];
  const nodes: Json[] = [];
  const materials: Json[] = [];
  const matIndex = new Map<string, number>();

  const pushView = (bytes: Uint8Array, target: number): number => {
    const pad = (4 - (total % 4)) % 4;
    if (pad) {
      chunks.push(new Uint8Array(pad));
      total += pad;
    }
    bufferViews.push({ buffer: 0, byteOffset: total, byteLength: bytes.byteLength, target });
    chunks.push(bytes);
    total += bytes.byteLength;
    return bufferViews.length - 1;
  };

  b.objects.forEach((o, i) => {
    const n = o.mesh.pos.length / 3;
    const P = new Float32Array(n * 3);
    const N = new Float32Array(n * 3);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < n; k++) {
      const p = applyPoint(o.m, o.mesh.pos[3 * k], o.mesh.pos[3 * k + 1], o.mesh.pos[3 * k + 2]);
      const d = dirOf(o.m, [o.mesh.nrm[3 * k], o.mesh.nrm[3 * k + 1], o.mesh.nrm[3 * k + 2]]);
      for (let c = 0; c < 3; c++) {
        P[3 * k + c] = p[c];
        N[3 * k + c] = d[c];
        min[c] = Math.min(min[c], p[c]);
        max[c] = Math.max(max[c], p[c]);
      }
    }
    const pv = pushView(new Uint8Array(P.buffer), ARRAY_BUFFER);
    const nv = pushView(new Uint8Array(N.buffer), ARRAY_BUFFER);
    const iv = pushView(new Uint8Array(new Uint32Array(o.mesh.idx).buffer), ELEMENT_BUFFER);
    accessors.push({ bufferView: pv, componentType: FLOAT, count: n, type: 'VEC3', min, max });
    const posAcc = accessors.length - 1;
    accessors.push({ bufferView: nv, componentType: FLOAT, count: n, type: 'VEC3' });
    const nrmAcc = accessors.length - 1;
    accessors.push({ bufferView: iv, componentType: UINT, count: o.mesh.idx.length, type: 'SCALAR' });
    const idxAcc = accessors.length - 1;

    const key = `${o.color.join(',')}|${o.emissive}`;
    let mat = matIndex.get(key);
    if (mat === undefined) {
      materials.push({
        name: key,
        pbrMetallicRoughness: { baseColorFactor: [...o.color, 1], metallicFactor: 0, roughnessFactor: 0.55 },
        emissiveFactor: o.emissive ? [...o.color] : [0, 0, 0],
        doubleSided: true,
      });
      mat = materials.length - 1;
      matIndex.set(key, mat);
    }
    meshes.push({ name: o.part, primitives: [{ attributes: { POSITION: posAcc, NORMAL: nrmAcc }, indices: idxAcc, material: mat }] });
    nodes.push({ name: o.part, mesh: i, extras: { label: o.part } });
  });

  const bin = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    bin.set(c, off);
    off += c.byteLength;
  }
  const json: Json = {
    asset: { version: '2.0', generator: 'smartboard edu kit' },
    scene: 0,
    scenes: [{ name, nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: total }],
  };
  return { json, bin };
}

/** Builds a model at rest and returns GLB bytes. */
export function modelToGlb(m: EduModel): Uint8Array {
  return exportGlb(sceneToAsset(m.build(null, 0), m.id));
}
