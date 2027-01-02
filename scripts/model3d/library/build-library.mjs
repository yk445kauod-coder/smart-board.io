// Dev-time build of the ready-made 3D model library.
// For each entry in sources.json: download the source (curl, https) into a raw folder that must be
// new or empty, compress it with gltf-transform (prune, dedup, textures resized to 192px WebP,
// simplify only for dense meshes, meshopt), write public/model3d/library/<id>.glb, then write the
// machine-readable manifest and LICENSES/models.md. Not part of the app bundle.
// Usage: node scripts/model3d/library/build-library.mjs <new-empty-raw-dir> [--only id,id]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..');
const argv = process.argv.slice(2);
const rawDir = path.resolve(argv[0] ?? '');
if (!argv[0]) throw new Error('usage: build-library.mjs <new-empty-raw-dir> [--only a,b]');
if (fs.existsSync(rawDir) && fs.readdirSync(rawDir).length) throw new Error('raw dir must be new or empty');
fs.mkdirSync(rawDir, { recursive: true });
const oi = argv.indexOf('--only');
const only = oi > 0 ? argv[oi + 1].split(',') : null;

const RAW_BASE = 'https://github.com';
const KHR_BASE = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models';
const LICENCE_URL = {
  'CC0-1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/',
};
const ALLOWED = new Set(Object.keys(LICENCE_URL));
const MAX_TOTAL = 8 * 1024 * 1024;
const MAX_TRIANGLES = 12000;
const outDir = path.join(root, 'public', 'model3d', 'library');
const manifestPath = path.join(root, 'services', 'ai', 'teacherAgent', 'model3d', 'library', 'manifest.json');
const licPath = path.join(root, 'LICENSES', 'models.md');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.dirname(manifestPath), { recursive: true });

const sources = JSON.parse(fs.readFileSync(path.join(here, 'sources.json'), 'utf8'));
for (const s of sources) if (!ALLOWED.has(s.spdx)) throw new Error(`licence not allowed for ${s.id}: ${s.spdx}`);

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Column-major local matrix from translation, rotation quaternion and scale. */
function trs(node) {
  const [tx, ty, tz] = node.getTranslation();
  const [x, y, z, w] = node.getRotation();
  const [sx, sy, sz] = node.getScale();
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [
    sx * (1 - 2 * (yy + zz)), sx * 2 * (xy + wz), sx * 2 * (xz - wy), 0,
    sy * 2 * (xy - wz), sy * (1 - 2 * (xx + zz)), sy * 2 * (yz + wx), 0,
    sz * 2 * (xz + wy), sz * 2 * (yz - wx), sz * (1 - 2 * (xx + yy)), 0,
    tx, ty, tz, 1,
  ];
}
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let v = 0;
    for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = v;
  }
  return o;
}

/** World-space bounds and triangle count of every mesh in the default scenes. */
function measure(doc) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  const visit = (node, parent) => {
    const world = mul(parent, trs(node));
    const mesh = node.getMesh();
    for (const prim of mesh ? mesh.listPrimitives() : []) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const idx = prim.getIndices();
      triangles += Math.floor((idx ? idx.getCount() : pos.getCount()) / 3);
      const lo = pos.getMin([0, 0, 0]);
      const hi = pos.getMax([0, 0, 0]);
      for (let i = 0; i < 8; i++) {
        const p = [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]];
        for (let k = 0; k < 3; k++) {
          const v = world[k] * p[0] + world[4 + k] * p[1] + world[8 + k] * p[2] + world[12 + k];
          min[k] = Math.min(min[k], v);
          max[k] = Math.max(max[k], v);
        }
      }
    }
    for (const child of node.listChildren()) visit(child, world);
  };
  const scenes = doc.getRoot().listScenes();
  if (scenes.length) for (const s of scenes) for (const n of s.listChildren()) visit(n, IDENTITY);
  else for (const n of doc.getRoot().listNodes()) if (!n.getParentNode()) visit(n, IDENTITY);
  const r = (v) => Math.round(v * 1000) / 1000;
  if (!Number.isFinite(min[0])) return { triangles, bbox: null };
  return {
    triangles,
    bbox: { min: min.map(r), max: max.map(r), size: min.map((v, k) => r(max[k] - v)) },
  };
}

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);

/** Reads the JSON chunk of a GLB file and returns its external image URIs (not data: URIs). */
function externalImageUris(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'glTF') return [];
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + len));
  return (json.images ?? []).map((i) => i.uri).filter((u) => u && !u.startsWith('data:'));
}

const failures = [];
const models = [];
for (const s of sources) {
  if (only && !only.includes(s.id)) continue;
  try {
  const repoPath = s.repo ? s.path : `${s.khr}/glTF-Binary/${s.khr}.glb`;
  const url = s.repo ? `${RAW_BASE}/${s.repo}/raw/HEAD/${s.path.split('/').map(encodeURIComponent).join('/')}` : `${KHR_BASE}/${s.khr}/glTF-Binary/${s.khr}.glb`;
  const raw = path.join(rawDir, s.repo ?? 'khronos', repoPath);
  fs.mkdirSync(path.dirname(raw), { recursive: true });
  if (!fs.existsSync(raw)) execFileSync('curl', ['-sSL', '--fail', '--max-time', '300', '-o', raw, url], { stdio: 'inherit' });
  // Textures that a GLB points at by relative path are fetched from the same repo folder.
  const base = url.slice(0, url.lastIndexOf('/') + 1);
  for (const uri of externalImageUris(raw)) {
    const dest = path.join(path.dirname(raw), uri);
    if (fs.existsSync(dest)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const tex = base + uri.split('/').map(encodeURIComponent).join('/');
    execFileSync('curl', ['-sSL', '--fail', '--max-time', '120', '-o', dest, tex], { stdio: 'inherit' });
  }
  const doc = await io.read(raw);
  const before = measure(doc);
  const ratio = before.triangles > MAX_TRIANGLES ? MAX_TRIANGLES / before.triangles : 1;
  await doc.transform(
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [192, 192] }),
    ...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 })] : []),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const file = `${s.id}.glb`;
  const out = path.join(outDir, file);
  await io.write(out, doc);
  const after = measure(doc);
  const bytes = fs.statSync(out).size;
  const sourceUrl = s.repo ? `https://github.com/${s.repo}` : `https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/${s.khr}`;
  models.push({
    id: s.id,
    name: { en: s.en, ar: s.ar },
    keywords: { en: s.kw, ar: s.kwAr },
    tags: [s.category, ...s.tags],
    category: s.category,
    file: `/model3d/library/${file}`,
    bytes,
    triangles: after.triangles,
    bbox: after.bbox,
    licence: {
      spdx: s.spdx,
      url: LICENCE_URL[s.spdx],
      author: s.author,
      attribution: s.attribution ?? `${s.collection}, ${s.author}, ${s.spdx}`,
      collection: s.collection,
      sourceUrl,
      fileUrl: url,
    },
  });
  console.log(`${s.id}: ${fs.statSync(raw).size} -> ${bytes} bytes, ${before.triangles} -> ${after.triangles} tris, ratio ${ratio.toFixed(2)}`);
  } catch (err) {
    failures.push({ id: s.id, reason: String(err.message ?? err).split('\n')[0] });
    console.log(`FAILED ${s.id}: ${failures.at(-1).reason}`);
  }
}
if (failures.length) console.log(`failures: ${JSON.stringify(failures)}`);

const total = models.reduce((n, m) => n + m.bytes, 0);
if (total > MAX_TOTAL) throw new Error(`library is ${total} bytes, over the ${MAX_TOTAL} budget`);
models.sort((a, b) => a.id.localeCompare(b.id));
if (!only) {
  fs.writeFileSync(manifestPath, `${JSON.stringify({ version: 1, total_bytes: total, count: models.length, models }, null, 1)}\n`);
  const rows = models.map((m) => `| ${m.id} | ${m.name.en} (${m.name.ar}) | ${m.category} | ${m.licence.spdx} | ${m.licence.author} | ${m.licence.sourceUrl} | ${Math.round(m.bytes / 1024)} KB |`);
  fs.writeFileSync(licPath, [
    '# 3D model library: licences and sources',
    '',
    'Every model in `public/model3d/library/` is used under one of two licences: CC0 1.0 (public domain dedication) or CC BY 4.0 (attribution required).',
    'Attribution for each model is the "attribution" field in `services/ai/teacherAgent/model3d/library/manifest.json`.',
    'Models were compressed (texture resize to 192 px WebP, mesh simplification where dense, meshopt encoding); no other edits.',
    'Sources: Kenney starter kits on GitHub (KenneyNL, CC0 1.0) and the Khronos glTF-Sample-Assets repository (per-model licences as listed).',
    '',
    '| id | name | category | licence | author | source | size |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    `Total: ${models.length} models, ${Math.round(total / 1024)} KB.`,
    '',
  ].join('\n'));
}
console.log(`done: ${models.length} models, ${total} bytes`);
