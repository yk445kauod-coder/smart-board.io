// Bake-time scenes for the teaching models. Runs only in the bake browser, never in the app.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;
const CLIP_YAW = 0.5;
const GL = 1024;
const FOV = 22;

let renderer = null;
let envTex = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gl'), antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(GL, GL, false);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  const pmrem = new THREE.PMREMGenerator(renderer);
  envTex = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  pmrem.dispose();
  window.__ready = true;
} catch (e) {
  window.__err = String((e && e.message) || e);
}

// ---------- helpers ----------

function mat(color, o = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: o.roughness ?? 0.4,
    metalness: o.metalness ?? 0,
    clearcoat: o.clearcoat ?? 0.6,
    clearcoatRoughness: o.ccr ?? 0.2,
    transparent: (o.opacity ?? 1) < 1,
    opacity: o.opacity ?? 1,
    depthWrite: o.depthWrite ?? true,
    flatShading: o.flat ?? false,
    side: o.side ?? THREE.FrontSide,
  });
}

function add(parent, partId, geo, material, pos = [0, 0, 0], rot = null, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  if (partId) m.userData.part = partId;
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function flat(geo) {
  const g = geo.toNonIndexed();
  g.computeVertexNormals();
  return g;
}

function ball(parent, partId, r, color, pos, o = {}) {
  return add(parent, partId, new THREE.SphereGeometry(r, 64, 40), mat(color, o), pos);
}

function bond(parent, partId, a, b, r, color = '#cbd5e1') {
  const A = new THREE.Vector3(a[0], a[1], a[2]);
  const B = new THREE.Vector3(b[0], b[1], b[2]);
  const d = B.clone().sub(A);
  const len = d.length();
  const mid = A.clone().add(B).multiplyScalar(0.5);
  const m = add(parent, partId, new THREE.CylinderGeometry(r, r, len, 24), mat(color, { roughness: 0.3, clearcoat: 0.9 }), mid.toArray());
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

function regular(n, r, off = 0) {
  return Array.from({ length: n }, (_, k) => {
    const th = off + (k * TAU) / n;
    return [r * Math.sin(th), r * Math.cos(th)];
  });
}

// Flat cap lying in the XZ plane at height y. Points are [x, z].
function cap(pts, y) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return flat(g);
}

function roundSquare(w, h, depth, r, bevel) {
  const x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0);
  s.quadraticCurveTo(x1, y0, x1, y0 + r);
  s.lineTo(x1, y1 - r);
  s.quadraticCurveTo(x1, y1, x1 - r, y1);
  s.lineTo(x0 + r, y1);
  s.quadraticCurveTo(x0, y1, x0, y1 - r);
  s.lineTo(x0, y0 + r);
  s.quadraticCurveTo(x0, y0, x0 + r, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

function gearGeo(teeth, rOut, rIn, hole) {
  const s = new THREE.Shape();
  const step = TAU / teeth;
  const profile = [[0, rIn], [0.22, rOut], [0.48, rOut], [0.72, rIn]];
  let first = true;
  for (let k = 0; k < teeth; k++) {
    for (const [f, r] of profile) {
      const a = (k + f) * step;
      if (first) s.moveTo(r * Math.cos(a), r * Math.sin(a));
      else s.lineTo(r * Math.cos(a), r * Math.sin(a));
      first = false;
    }
  }
  s.closePath();
  s.holes.push(new THREE.Path().absarc(0, 0, hole, 0, TAU, true));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3, curveSegments: 3 });
  g.translate(0, 0, -0.15);
  return g;
}

// Value noise and fractal sum, used for the procedural Earth.
function hash(i, j, k) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c00 = L(hash(xi, yi, zi), hash(xi + 1, yi, zi), u);
  const c10 = L(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u);
  const c01 = L(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u);
  const c11 = L(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u);
  return L(L(c00, c10, v), L(c01, c11, v), w);
}
function fbm(x, y, z) {
  let s = 0, a = 0.5, f = 1;
  for (let o = 0; o < 5; o++) {
    s += a * vnoise(x * f, y * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s / 0.96875;
}

let earthCache = null;
function earthMaps() {
  if (earthCache) return earthCache;
  const W = 1024, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const cg = cv.getContext('2d');
  const img = cg.createImageData(W, H);
  const cl = document.createElement('canvas');
  cl.width = W; cl.height = H;
  const clg = cl.getContext('2d');
  const cimg = clg.createImageData(W, H);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (let y = 0; y < H; y++) {
    const lat = Math.PI * (0.5 - y / H);
    for (let x = 0; x < W; x++) {
      const lon = TAU * (x / W);
      const px = Math.cos(lat) * Math.cos(lon), py = Math.sin(lat), pz = Math.cos(lat) * Math.sin(lon);
      const n = fbm(px * 2.4 + 3, py * 2.4, pz * 2.4 + 1);
      let col;
      if (Math.abs(py) > 0.9) col = [236, 244, 250];
      else if (n > 0.5) col = lerp([70, 122, 56], [176, 142, 90], Math.min(1, (n - 0.5) * 4));
      else col = lerp([10, 48, 118], [34, 124, 184], Math.min(1, (0.5 - n) * 2));
      const i = (y * W + x) * 4;
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      const c = Math.max(0, Math.min(1, (fbm(px * 3.2 + 9, py * 3.2, pz * 3.2) - 0.5) * 5));
      cimg.data[i] = 255; cimg.data[i + 1] = 255; cimg.data[i + 2] = 255; cimg.data[i + 3] = Math.round(c * 255);
    }
  }
  cg.putImageData(img, 0, 0);
  clg.putImageData(cimg, 0, 0);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  earthCache = { map, cloud: new THREE.CanvasTexture(cl) };
  return earthCache;
}

function radialTex(alphaIn, rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${rgb},${alphaIn})`);
  gr.addColorStop(0.5, `rgba(${rgb},${alphaIn * 0.45})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// ---------- models ----------

const B = {};

B.sphere = () => {
  const root = new THREE.Group();
  add(root, 'body', new THREE.SphereGeometry(1, 128, 96), mat('#2563eb', { roughness: 0.22, clearcoat: 1 }));
  return { root };
};

B.cube = (clip) => {
  const root = new THREE.Group();
  add(root, null, new RoundedBoxGeometry(1.86, 1.86, 1.86, 6, 0.08), mat('#1f2937', { roughness: 0.6, clearcoat: 0 }));
  const FACES = [
    { id: 'face_front', n: [0, 0, 1], color: '#ef4444' },
    { id: 'face_top', n: [0, 1, 0], color: '#22c55e' },
    { id: 'face_right', n: [1, 0, 0], color: '#3b82f6' },
    { id: 'face_back', n: [0, 0, -1], color: '#eab308' },
    { id: 'face_left', n: [-1, 0, 0], color: '#a855f7' },
    { id: 'face_bottom', n: [0, -1, 0], color: '#14b8a6' },
  ];
  const movers = [];
  for (const f of FACES) {
    const g = new THREE.Group();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(f.n[0], f.n[1], f.n[2]));
    add(g, f.id, roundSquare(1.8, 1.8, 0.08, 0.2, 0.03), mat(f.color, { roughness: 0.32, clearcoat: 0.9 }), [0, 0, 0.93]);
    root.add(g);
    movers.push({ g, n: f.n });
  }
  return {
    root,
    update(t) {
      const e = clip === 'explode' ? (0.3 * (1 - Math.cos(TAU * t))) / 2 : 0;
      for (const { g, n } of movers) g.position.set(n[0] * e, n[1] * e, n[2] * e);
    },
  };
};

B.prism = () => {
  const root = new THREE.Group();
  const h = 2.2;
  add(root, 'body', flat(new THREE.CylinderGeometry(1, 1, h, 3, 1, true)), mat('#38bdf8', { roughness: 0.3, clearcoat: 0.9, flat: true, side: THREE.DoubleSide }));
  add(root, 'body', cap(regular(3, 1), h / 2), mat('#f97316', { roughness: 0.3, clearcoat: 0.9, flat: true, side: THREE.DoubleSide }));
  add(root, 'body', cap(regular(3, 1), -h / 2), mat('#f97316', { roughness: 0.3, clearcoat: 0.9, flat: true, side: THREE.DoubleSide }));
  return { root };
};

B.pyramid = () => {
  const root = new THREE.Group();
  const H = 1.9, rb = 1.15;
  add(root, 'body', flat(new THREE.ConeGeometry(rb, H, 4, 1, true)), mat('#f59e0b', { roughness: 0.3, clearcoat: 0.9, flat: true, side: THREE.DoubleSide }));
  add(root, 'body', cap(regular(4, rb), -H / 2), mat('#22d3ee', { roughness: 0.3, clearcoat: 0.9, flat: true, side: THREE.DoubleSide }));
  return { root };
};

B.cylinder = () => {
  const root = new THREE.Group();
  add(root, 'body', new THREE.CylinderGeometry(1, 1, 2, 128, 1, true), mat('#38bdf8', { roughness: 0.3, clearcoat: 0.9, side: THREE.DoubleSide }));
  add(root, 'body', cap(regular(128, 1), 1), mat('#f59e0b', { roughness: 0.3, clearcoat: 0.9, side: THREE.DoubleSide }));
  add(root, 'body', cap(regular(128, 1), -1), mat('#f59e0b', { roughness: 0.3, clearcoat: 0.9, side: THREE.DoubleSide }));
  return { root };
};

B.cone = () => {
  const root = new THREE.Group();
  add(root, 'body', new THREE.ConeGeometry(1, 2, 128, 1, true), mat('#f472b6', { roughness: 0.3, clearcoat: 0.9, side: THREE.DoubleSide }));
  add(root, 'body', cap(regular(128, 1), -1), mat('#fb7185', { roughness: 0.3, clearcoat: 0.9, side: THREE.DoubleSide }));
  return { root };
};

B.torus = () => {
  const root = new THREE.Group();
  add(root, 'body', new THREE.TorusGeometry(1, 0.38, 80, 200), mat('#a78bfa', { roughness: 0.28, clearcoat: 1 }));
  return { root };
};

B.gear = (clip) => {
  const root = new THREE.Group();
  const big = new THREE.Group();
  big.position.x = -0.72;
  root.add(big);
  const small = new THREE.Group();
  small.position.x = 0.72;
  root.add(small);
  add(big, 'gear_big', gearGeo(16, 1.0, 0.84, 0.26), mat('#f59e0b', { metalness: 0.5, roughness: 0.28, clearcoat: 0.8 }), [0, 0, 0], null);
  add(small, 'gear_small', gearGeo(8, 0.52, 0.38, 0.16), mat('#38bdf8', { metalness: 0.5, roughness: 0.28, clearcoat: 0.8 }), [0, 0, 0], null);
  return {
    root,
    update(t) {
      big.rotation.z = clip === 'spin' ? TAU * t : 0;
      small.rotation.z = clip === 'spin' ? -2 * TAU * t : 0;
    },
  };
};

B.water = (clip) => {
  const root = new THREE.Group();
  const k = new THREE.Group();
  root.add(k);
  const O = [0, 0, 0], H1 = [0.79, -0.61, 0], H2 = [-0.79, -0.61, 0];
  ball(k, 'oxygen', 0.5, '#ef4444', O, { roughness: 0.22, clearcoat: 1 });
  ball(k, 'hydrogen_1', 0.3, '#f8fafc', H1, { roughness: 0.2, clearcoat: 1 });
  ball(k, 'hydrogen_2', 0.3, '#f8fafc', H2, { roughness: 0.2, clearcoat: 1 });
  bond(k, 'bond_1', O, H1, 0.09);
  bond(k, 'bond_2', O, H2, 0.09);
  return { root, update(t) { k.scale.setScalar(clip === 'vibrate' ? 1 + 0.06 * Math.sin(TAU * t) : 1); } };
};

B.co2 = (clip) => {
  const root = new THREE.Group();
  const k = new THREE.Group();
  root.add(k);
  const C = [0, 0, 0], O1 = [-1.16, 0, 0], O2 = [1.16, 0, 0];
  ball(k, 'carbon', 0.42, '#374151', C, { roughness: 0.3, clearcoat: 1 });
  ball(k, 'oxygen_1', 0.36, '#ef4444', O1, { roughness: 0.22, clearcoat: 1 });
  ball(k, 'oxygen_2', 0.36, '#ef4444', O2, { roughness: 0.22, clearcoat: 1 });
  bond(k, 'bonds', C, O1, 0.1);
  bond(k, 'bonds', C, O2, 0.1);
  return { root, update(t) { k.scale.setScalar(clip === 'vibrate' ? 1 + 0.1 * Math.sin(TAU * t) : 1); } };
};

B.methane = () => {
  const root = new THREE.Group();
  const C = [0, 0, 0];
  ball(root, 'carbon', 0.45, '#374151', C, { roughness: 0.3, clearcoat: 1 });
  const dirs = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  for (const d of dirs) {
    const n = Math.sqrt(3) * 1.0;
    const p = [(d[0] * 1.09) / n, (d[1] * 1.09) / n, (d[2] * 1.09) / n];
    ball(root, 'hydrogens', 0.28, '#f8fafc', p, { roughness: 0.2, clearcoat: 1 });
    bond(root, 'bonds', C, p, 0.085);
  }
  return { root };
};

B.atom = (clip) => {
  const root = new THREE.Group();
  const nuc = new THREE.Group();
  root.add(nuc);
  for (const p of [[0.14, 0.1, 0.05], [-0.12, 0.12, -0.08], [0.04, -0.14, 0.1]]) ball(nuc, 'nucleus', 0.16, '#ef4444', p, { roughness: 0.3, clearcoat: 0.8 });
  for (const p of [[-0.06, -0.04, 0.16], [0.12, -0.1, -0.1], [-0.1, 0.02, -0.14]]) ball(nuc, 'nucleus', 0.16, '#94a3b8', p, { roughness: 0.35, clearcoat: 0.6 });
  const shells = [
    { R: 0.95, k: 3, n: 2, tilt: [0, 0, 0], c: '#38bdf8' },
    { R: 1.4, k: 2, n: 3, tilt: [1.1, 0.4, 0], c: '#60a5fa' },
    { R: 1.85, k: 1, n: 4, tilt: [0.4, -0.9, 0.3], c: '#818cf8' },
  ];
  const elec = [];
  for (const s of shells) {
    const g = new THREE.Group();
    g.rotation.set(s.tilt[0], s.tilt[1], s.tilt[2]);
    root.add(g);
    add(g, 'orbits', new THREE.TorusGeometry(s.R, 0.008, 12, 256), mat('#94a3b8', { opacity: 0.75, roughness: 0.5 }), [0, 0, 0], [Math.PI / 2, 0, 0], false);
    for (let j = 0; j < s.n; j++) {
      const m = ball(g, 'electrons', 0.1, s.c, [0, 0, 0], { roughness: 0.2, clearcoat: 1 });
      elec.push({ m, R: s.R, k: s.k, off: (TAU * j) / s.n });
    }
  }
  return {
    root,
    update(t) {
      for (const e of elec) {
        const th = e.off + (clip === 'orbit' ? TAU * e.k * t : 0);
        e.m.position.set(e.R * Math.cos(th), 0, e.R * Math.sin(th));
      }
    },
  };
};

B.dna = (clip) => {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);
  const N = 22, rise = 0.32, R = 0.9, turn = TAU / 10;
  const helix = (offset) => {
    const pts = [];
    const M = (N - 1) * 16;
    for (let s = 0; s <= M; s++) {
      const th = (s / 16) * turn + offset;
      const y = (s / 16 - (N - 1) / 2) * rise;
      pts.push(new THREE.Vector3(R * Math.cos(th), y, R * Math.sin(th)));
    }
    return new THREE.CatmullRomCurve3(pts);
  };
  add(spin, 'strand_a', new THREE.TubeGeometry(helix(0), (N - 1) * 32, 0.07, 16, false), mat('#3b82f6', { roughness: 0.3, clearcoat: 1 }));
  add(spin, 'strand_b', new THREE.TubeGeometry(helix(Math.PI), (N - 1) * 32, 0.07, 16, false), mat('#f97316', { roughness: 0.3, clearcoat: 1 }));
  const PAIR = [['#22c55e', '#eab308'], ['#ef4444', '#a855f7'], ['#22c55e', '#ef4444'], ['#eab308', '#a855f7']];
  for (let i = 0; i < N; i++) {
    const th = i * turn, y = (i - (N - 1) / 2) * rise;
    const a = [R * Math.cos(th), y, R * Math.sin(th)];
    const b = [R * Math.cos(th + Math.PI), y, R * Math.sin(th + Math.PI)];
    const mid = [0, y, 0];
    const pc = PAIR[i % 4];
    bond(spin, 'base_pairs', a, mid, 0.045, pc[0]);
    bond(spin, 'base_pairs', mid, b, 0.045, pc[1]);
    ball(spin, 'strand_a', 0.085, '#3b82f6', a, { roughness: 0.3, clearcoat: 1 });
    ball(spin, 'strand_b', 0.085, '#f97316', b, { roughness: 0.3, clearcoat: 1 });
  }
  return { root, update(t) { spin.rotation.y = clip === 'twist' ? TAU * t : 0; } };
};

B.cell = (clip) => {
  const root = new THREE.Group();
  add(root, 'membrane', new THREE.SphereGeometry(1.5, 128, 96), mat('#86efac', { roughness: 0.25, clearcoat: 1, opacity: 0.22, depthWrite: false }), [0, 0, 0], null, false);
  const inner = new THREE.Group();
  root.add(inner);
  add(inner, 'nucleus', new THREE.SphereGeometry(0.5, 96, 64), mat('#7c3aed', { roughness: 0.35, clearcoat: 0.8 }), [0.05, 0.1, 0]);
  add(inner, 'nucleus', new THREE.SphereGeometry(0.2, 48, 32), mat('#4c1d95', { roughness: 0.4 }), [0.12, 0.15, 0.05]);
  for (const [p, r] of [[[0.9, -0.3, 0.5], [0.4, 0.2, 0.9]], [[-0.8, 0.5, 0.4], [1.1, 0.4, 0.2]], [[0.4, 0.75, -0.9], [0.3, 1.2, 0.2]]]) {
    add(inner, 'mitochondria', new THREE.CapsuleGeometry(0.13, 0.42, 12, 32), mat('#f59e0b', { roughness: 0.3, clearcoat: 1 }), p, [r[0], r[1], r[2]]);
  }
  add(inner, 'vacuole', new THREE.SphereGeometry(0.38, 64, 48), mat('#bae6fd', { roughness: 0.08, clearcoat: 1, opacity: 0.85 }), [-0.6, -0.55, -0.4]);
  add(inner, 'er', new THREE.TorusKnotGeometry(0.2, 0.05, 160, 16, 2, 3), mat('#bef264', { roughness: 0.4, clearcoat: 0.4 }), [0.5, -0.8, 0.3], null).scale.setScalar(0.9);
  return { root, update(t) { inner.rotation.y = clip === 'spin_organelles' ? TAU * t : 0; } };
};

B.solar = (clip) => {
  const root = new THREE.Group();
  add(root, 'sun', new THREE.SphereGeometry(0.5, 96, 64), mat('#fbbf24', { roughness: 0.4, clearcoat: 0 }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(0.9, '255,200,80'), transparent: true, depthWrite: false }));
  halo.scale.setScalar(2.0);
  halo.userData.part = 'sun';
  root.add(halo);
  const PL = [
    { R: 0.85, r: 0.07, k: 4, off: 0.4, c: '#a8a29e' },
    { R: 1.2, r: 0.1, k: 3, off: 2.1, c: '#fde68a' },
    { R: 1.6, r: 0.11, k: 2, off: 4.0, c: '#3b82f6' },
    { R: 2.05, r: 0.09, k: 1, off: 1.1, c: '#f87171' },
  ];
  for (const p of PL) add(root, 'orbits', new THREE.TorusGeometry(p.R, 0.006, 8, 256), mat('#94a3b8', { opacity: 0.45, roughness: 0.5 }), [0, 0, 0], [Math.PI / 2, 0, 0], false);
  const bodies = PL.map((p) => ({ p, m: add(root, 'planets', new THREE.SphereGeometry(p.r, 48, 32), mat(p.c, { roughness: 0.55, clearcoat: 0.3 })) }));
  return {
    root,
    update(t) {
      for (const { p, m } of bodies) {
        const th = p.off + (clip === 'orbit' ? TAU * p.k * t : 0);
        m.position.set(p.R * Math.cos(th), 0, p.R * Math.sin(th));
      }
    },
  };
};

B.earth = (clip) => {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.rotation.z = 0.41;
  root.add(tilt);
  const spin = new THREE.Group();
  tilt.add(spin);
  const { map, cloud } = earthMaps();
  add(spin, 'globe', new THREE.SphereGeometry(1, 160, 112), new THREE.MeshPhysicalMaterial({ map, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.4 }));
  add(spin, 'globe', new THREE.SphereGeometry(1.012, 128, 96), new THREE.MeshPhysicalMaterial({ map: cloud, transparent: true, depthWrite: false, roughness: 0.9 }), [0, 0, 0], null, false);
  return { root, update(t) { spin.rotation.y = clip === 'spin' ? TAU * t : 0; } };
};

B.house = (clip) => {
  const root = new THREE.Group();
  add(root, 'walls', new RoundedBoxGeometry(1.6, 1.1, 1.4, 4, 0.04), mat('#fef3c7', { roughness: 0.85, clearcoat: 0 }), [0, 0.55, 0]);
  const rs = new THREE.Shape();
  rs.moveTo(-1.02, 0);
  rs.lineTo(1.02, 0);
  rs.lineTo(0, 0.85);
  rs.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(rs, { depth: 1.7, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  roofGeo.translate(0, 0, -0.85);
  add(root, 'roof', roofGeo, mat('#b91c1c', { roughness: 0.55, clearcoat: 0.3 }), [0, 1.1, 0]);
  const door = new THREE.Group();
  door.position.set(-0.15, 0, 0.71);
  root.add(door);
  add(door, 'door', new RoundedBoxGeometry(0.3, 0.58, 0.05, 2, 0.02), mat('#7c2d12', { roughness: 0.6, clearcoat: 0.2 }), [0.15, 0.29, 0]);
  const glass = () => mat('#bfdbfe', { roughness: 0.05, clearcoat: 1, metalness: 0.1 });
  add(root, 'window_1', new THREE.BoxGeometry(0.28, 0.26, 0.05), glass(), [0.45, 0.68, 0.71]);
  add(root, 'window_2', new THREE.BoxGeometry(0.28, 0.26, 0.05), glass(), [-0.5, 0.68, 0.71]);
  add(root, 'chimney', new RoundedBoxGeometry(0.22, 0.7, 0.22, 2, 0.02), mat('#9a3412', { roughness: 0.8, clearcoat: 0 }), [0.45, 1.45, -0.2]);
  return { root, update(t) { door.rotation.y = clip === 'open' ? (-0.9 * (1 - Math.cos(TAU * t))) / 2 : 0; } };
};

B.pendulum = (clip) => {
  const root = new THREE.Group();
  add(root, 'base', new RoundedBoxGeometry(1.5, 0.14, 0.9, 4, 0.05), mat('#78350f', { roughness: 0.45, clearcoat: 0.6 }), [0, -1.05, 0]);
  for (const x of [-0.7, 0.7]) add(root, 'pillar', new THREE.CylinderGeometry(0.05, 0.05, 2.1, 32), mat('#a16207', { metalness: 0.6, roughness: 0.3 }), [x, 0, 0]);
  add(root, 'pillar', new RoundedBoxGeometry(1.55, 0.12, 0.14, 2, 0.04), mat('#78350f', { roughness: 0.45 }), [0, 1.05, 0]);
  const pivot = new THREE.Group();
  pivot.position.set(0, 1.0, 0);
  root.add(pivot);
  add(pivot, 'rod', new THREE.CylinderGeometry(0.012, 0.012, 1.5, 12), mat('#cbd5e1', { metalness: 1, roughness: 0.3 }), [0, -0.75, 0]);
  add(pivot, 'bob', new THREE.SphereGeometry(0.22, 64, 48), mat('#fbbf24', { metalness: 1, roughness: 0.18, clearcoat: 0 }), [0, -1.5, 0]);
  return { root, update(t) { pivot.rotation.z = clip === 'swing' ? 0.5 * Math.sin(TAU * t) : 0.2; } };
};

// ---------- rendering ----------

function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.map && m.map.dispose) m.map.dispose();
        m.dispose();
      }
    }
  });
}

function partBoxes(root, camera) {
  const acc = {};
  root.traverse((o) => {
    const p = o.userData.part;
    if (!p) return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.isEmpty()) return;
    acc[p] = acc[p] ? acc[p].union(b) : b.clone();
  });
  const out = {};
  const v = new THREE.Vector3();
  for (const [p, b] of Object.entries(acc)) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (let k = 0; k < 8; k++) {
      v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).project(camera);
      const x = (v.x + 1) / 2, y = (1 - v.y) / 2;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    out[p] = [x0, y0, x1, y1].map((z) => Math.round(Math.min(1, Math.max(0, z)) * 1000) / 1000);
  }
  return out;
}

// Renders n frames of one model (turntable, or a fixed-yaw clip) into WebP atlases at each size.
window.renderAtlas = (id, clip, n, sizes, q, pitch) => {
  const build = B[id];
  if (!build) throw new Error('no builder for ' + id);
  const bundle = build(clip);
  const root = bundle.root;
  const box = new THREE.Box3();
  for (const s of clip ? [0, 0.25, 0.5, 0.75] : [0]) {
    bundle.update?.(s);
    root.updateMatrixWorld(true);
    box.union(new THREE.Box3().setFromObject(root));
  }
  bundle.update?.(0);
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const rad = size.length() / 2;
  const dist = (rad * 1.12) / Math.sin((FOV * Math.PI) / 360);
  const gy = box.min.y - 0.002;
  const cam0 = pitch ?? 0.3;

  const scene = new THREE.Scene();
  scene.environment = envTex;
  scene.environmentIntensity = 0.6;
  scene.add(root);
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(c.x + rad * 1.4, c.y + rad * 2.6, c.z + rad * 2.2);
  key.target.position.copy(c);
  scene.add(key.target);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -rad * 1.6;
  key.shadow.camera.right = rad * 1.6;
  key.shadow.camera.top = rad * 1.6;
  key.shadow.camera.bottom = -rad * 1.6;
  key.shadow.camera.near = 0.1;
  key.shadow.camera.far = rad * 10;
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe3ff, 1.1);
  rim.position.set(c.x - rad * 2.5, c.y + rad * 1.5, c.z - rad * 2.5);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa5b1, 0.35));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(rad * 20, rad * 20), new THREE.ShadowMaterial({ opacity: 0.22 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(c.x, gy, c.z);
  floor.receiveShadow = true;
  scene.add(floor);
  const fp = Math.max(size.x, size.z) * 0.62;
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(fp * 2.2, fp * 2.2), new THREE.MeshBasicMaterial({ map: radialTex(0.5, '0,0,0'), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(c.x, gy + 0.003, c.z);
  scene.add(blob);

  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const canvases = {};
  for (const S of sizes) {
    const cv = document.createElement('canvas');
    cv.width = S * cols;
    cv.height = S * rows;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    canvases[S] = { cv, ctx };
  }
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, rad * 40);
  const boxes = [];
  for (let i = 0; i < n; i++) {
    bundle.update?.(clip ? i / n : 0);
    const yaw = clip ? CLIP_YAW : (TAU * i) / n;
    camera.position.set(
      c.x + dist * Math.cos(cam0) * Math.sin(yaw),
      c.y + dist * Math.sin(cam0),
      c.z + dist * Math.cos(cam0) * Math.cos(yaw),
    );
    camera.lookAt(c);
    camera.updateMatrixWorld();
    root.updateMatrixWorld(true);
    renderer.render(scene, camera);
    const col = i % cols, row = Math.floor(i / cols);
    for (const S of sizes) canvases[S].ctx.drawImage(renderer.domElement, 0, 0, GL, GL, col * S, row * S, S, S);
    boxes.push(partBoxes(root, camera));
  }
  const images = {};
  for (const S of sizes) images[S] = canvases[S].cv.toDataURL('image/webp', q);
  scene.remove(root);
  disposeTree(root);
  disposeTree(scene);
  return { cols, rows, boxes, images };
};
