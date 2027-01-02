import {
  PAL,
  SCENE_W,
  SceneCanvas,
  circ,
  cloud,
  ell,
  el,
  flowDots,
  grad,
  grp,
  hill,
  leaf,
  lin,
  pth,
  rct,
  skyBackground,
  stagger,
  txt,
  type Box,
} from './svgKit';
import type { SceneSpec } from './types';

/** Left or right callouts, spread evenly down the scene so their leader lines do not cross pills. */
type Item = [string, number, number, Box?];
function sideCallouts(c: SceneCanvas, items: Item[], size = 20): void {
  const sorted = [...items].sort((a, b) => a[2] - b[2]);
  const left = sorted.filter((i) => i[1] < SCENE_W / 2);
  const right = sorted.filter((i) => i[1] >= SCENE_W / 2);
  const place = (list: Item[], cx: number): void => {
    list.forEach(([key, tx, ty, box], i) => {
      const cy = list.length === 1 ? ty : 90 + (i * 340) / (list.length - 1);
      c.callout(key, cx, cy, tx, ty, { box, size });
    });
  };
  place(left, 160);
  place(right, 640);
}

function sun(c: SceneCanvas, x: number, y: number, r: number, rays = 10): void {
  let marks = '';
  for (let i = 0; i < rays; i += 1) {
    marks += el('line', {
      x1: x, y1: y - r * 1.25, x2: x, y2: y - r * 1.65,
      stroke: '#f59e0b', 'stroke-width': 5, 'stroke-linecap': 'round',
      transform: `rotate(${(i * 360) / rays} ${x} ${y})`,
    });
  }
  c.add(grp({ class: 'in' },
    circ(x, y, r * 1.8, '#fde68a', { filter: c.url('glow'), class: 'pulse', opacity: 0.8 })
    + grp({ class: 'spin', style: '--T:40s' }, marks)
    + circ(x, y, r, PAL.sun, { stroke: '#fde68a', 'stroke-width': 6 })));
}

function ground(c: SceneCanvas, y: number, far: string, near: string): void {
  c.add(hill(y - 40, 46, far, 30, { class: 'in' }));
  c.add(hill(y, 30, near, -20, { class: 'in' }));
}

/* ---------- plants and cells ---------- */

function photosynthesis(c: SceneCanvas): void {
  c.add(skyBackground(c, '#e0f2fe', '#ecfdf5'));
  sun(c, 110, 90, 40, 12);
  c.tag('sun', 110, 178, { x: 70, y: 50, w: 80, h: 80 });
  ground(c, 400, '#86efac', '#16a34a');
  c.add(pth('M400 440 C396 380 404 320 400 250', { stroke: PAL.stem, 'stroke-width': 12, fill: 'none', 'stroke-linecap': 'round', class: 'in' }));
  c.add(lin(160, 150, 300, 270, '#fde047', 5, { class: 'flow', 'stroke-opacity': 0.9 }));
  c.add(lin(150, 140, 330, 220, '#fde047', 4, { class: 'flow', 'stroke-opacity': 0.6 }));
  c.add(leaf(400, 330, 130, 74, 200, PAL.leafDark, { class: 'in' }));
  c.add(leaf(398, 320, 170, 96, 195, PAL.leaf, { class: 'sway' }));
  c.add(leaf(402, 300, 170, 96, -15, PAL.leaf, { class: 'sway' }));
  c.add(leaf(400, 250, 110, 60, -100, PAL.leafLight, { class: 'sway' }));
  c.add(leaf(402, 380, 120, 70, 20, PAL.leafLight, { class: 'sway' }));
  [[340, 304], [310, 296], [372, 314]].forEach(([x = 0, y = 0], i) => {
    c.add(ell(x, y, 12, 7, '#14532d', { class: 'tw', style: `--T:${2 + i}s;--d:${i * 0.4}s`, transform: `rotate(-15 ${x} ${y})` }));
  });
  c.add(flowDots(c, { path: 'M60 330 C150 300 230 300 320 300', n: 4, dur: 3.2, r: 9, fill: '#cbd5e1', stroke: '#64748b' }));
  c.add(flowDots(c, { path: 'M300 470 C330 430 360 380 396 330', n: 4, dur: 3.6, r: 9, fill: PAL.water, stroke: PAL.waterDeep }));
  c.add(flowDots(c, { path: 'M420 270 C500 230 560 180 640 120', n: 4, dur: 3.4, r: 9, fill: '#e0f2fe', stroke: PAL.water }));
  sideCallouts(c, [
    ['co2', 230, 300],
    ['water', 300, 470],
    ['chloroplast', 300, 296, { x: 290, y: 278, w: 92, h: 40 }],
    ['oxygen', 600, 130],
    ['glucose', 400, 232],
    ['leaf', 480, 280, { x: 440, y: 200, w: 120, h: 150 }],
  ]);
}

function waterCycle(c: SceneCanvas): void {
  c.add(skyBackground(c, '#bae6fd', '#e0f2fe'));
  sun(c, 90, 80, 36, 10);
  c.add(pth('M430 390 L560 190 L640 300 L700 230 L800 390Z', { fill: '#94a3b8', class: 'in' }));
  c.add(rct(420, 380, 380, 120, 0, '#4ade80', { class: 'in' }));
  c.add(cloud(300, 150, 1.1));
  c.add(cloud(590, 90, 0.8));
  const sea = grad(c, 'sea', [[0, '#38bdf8'], [1, '#0369a1']]);
  c.add(rct(0, 380, 420, 120, 0, sea, { class: 'in' }));
  c.add(pth('M0 390 Q40 375 80 390 T160 390 T240 390 T320 390 T420 390', { stroke: '#e0f2fe', 'stroke-width': 4, fill: 'none', class: 'slide', 'stroke-linecap': 'round' }));
  c.add(flowDots(c, { path: 'M170 370 C170 300 200 260 250 200', n: 4, dur: 3.5, r: 8, fill: '#e0f2fe', stroke: PAL.water }));
  c.add(flowDots(c, { path: 'M300 190 C300 250 320 300 320 370', n: 5, dur: 2.2, r: 7, fill: PAL.water, stroke: PAL.waterDeep }));
  c.add(flowDots(c, { path: 'M330 395 C300 420 250 440 150 470', n: 3, dur: 3, r: 6, fill: '#0ea5e9', stroke: PAL.white }));
  sideCallouts(c, [
    ['sun', 90, 80],
    ['evaporation', 230, 230],
    ['condensation', 300, 140],
    ['precipitation', 320, 300],
    ['runoff', 200, 450],
    ['sea', 80, 420],
  ]);
}

function cell(c: SceneCanvas, kind: 'plant' | 'animal'): void {
  const plant = kind === 'plant';
  c.add(skyBackground(c, plant ? '#ecfccb' : '#fdf2f8', plant ? '#f0fdf4' : '#eef2ff'));
  if (plant) {
    c.add(rct(200, 70, 400, 360, 70, '#d9f99d', { class: 'in' }));
    c.add(rct(200, 70, 400, 360, 70, 'none', { stroke: '#65a30d', 'stroke-width': 14, class: 'in' }));
    c.add(rct(216, 86, 368, 328, 56, 'none', { stroke: '#a3e635', 'stroke-width': 4, 'stroke-dasharray': '10 8' }));
    c.add(ell(440, 270, 110, 78, '#bae6fd', { class: 'in', stroke: PAL.water, 'stroke-width': 3 }));
    c.add(circ(320, 210, 52, '#c4b5fd', { stroke: PAL.purple, 'stroke-width': 5, class: 'in' }));
    c.add(circ(330, 200, 16, '#7c3aed'));
    [[246, 300], [290, 355], [570, 140], [590, 320]].forEach(([x = 0, y = 0], i) => {
      c.add(ell(x, y, 24, 14, PAL.leafDark, { class: 'tw', style: `--T:${2.5 + i * 0.4}s`, transform: `rotate(-20 ${x} ${y})` }));
    });
  } else {
    c.add(ell(400, 250, 230, 180, '#fce7f3', { stroke: '#db2777', 'stroke-width': 8, class: 'in' }));
    c.add(circ(400, 240, 58, '#c4b5fd', { stroke: PAL.purple, 'stroke-width': 5, class: 'in' }));
    c.add(circ(410, 232, 16, '#7c3aed'));
    c.add(circ(300, 330, 18, '#bae6fd', { stroke: PAL.water, 'stroke-width': 2 }));
    c.add(circ(500, 180, 14, '#bae6fd', { stroke: PAL.water, 'stroke-width': 2 }));
  }
  for (let i = 0; i < 22; i += 1) {
    c.add(circ(240 + ((i * 137) % 320), 110 + ((i * 89) % 280), 3, '#f9a8d4', { class: 'tw', opacity: 0.6, style: `--T:${2 + (i % 4)}s` }));
  }
  const mito: Array<[number, number]> = plant ? [[260, 330], [620, 240]] : [[270, 180], [520, 320]];
  mito.forEach(([x = 0, y = 0], i) => {
    c.add(ell(x, y, 30, 16, '#fb7185', { class: 'pulse', stroke: '#be123c', 'stroke-width': 3, style: `animation-delay:${i * 0.5}s` }));
    c.add(lin(x - 16, y, x + 16, y, '#be123c', 2.5));
  });
  const items: Item[] = plant
    ? [
      ['wall', 202, 200],
      ['membrane', 560, 88],
      ['nucleus', 320, 210],
      ['chloroplast', 246, 300, { x: 226, y: 280, w: 40, h: 40 }],
      ['vacuole', 440, 270],
      ['mitochondria', 260, 330],
      ['cytoplasm', 380, 400],
    ]
    : [
      ['membrane', 170, 250],
      ['nucleus', 400, 240],
      ['mitochondria', 270, 180],
      ['vacuole', 500, 180],
      ['cytoplasm', 440, 330],
    ];
  sideCallouts(c, items);
}

/* ---------- space and time ---------- */

function solarSystem(c: SceneCanvas): void {
  c.add(skyBackground(c, '#020617', '#1e1b4b'));
  for (let i = 0; i < 36; i += 1) {
    c.add(circ((i * 233) % 800, (i * 151) % 500, 1.6 + (i % 3) * 0.6, '#e2e8f0', { class: 'tw', style: `--T:${2 + (i % 4)}s;--d:${(i % 5) * 0.3}s` }));
  }
  sun(c, 150, 250, 46, 12);
  c.add(circ(150, 250, 150, 'none', { stroke: '#64748b', 'stroke-width': 1.5, 'stroke-dasharray': '6 8' }));
  c.add(circ(150, 250, 230, 'none', { stroke: '#64748b', 'stroke-width': 1.5, 'stroke-dasharray': '6 8' }));
  c.add(grp({ class: 'orb', style: 'transform-origin:150px 250px;--T:20s' },
    circ(300, 250, 20, '#3b82f6', { stroke: '#93c5fd', 'stroke-width': 3 })
    + circ(296, 244, 6, '#22c55e')
    + circ(318, 240, 6, '#e2e8f0')));
  c.add(grp({ class: 'orb', style: 'transform-origin:150px 250px;--T:36s' },
    circ(380, 250, 15, '#f97316', { stroke: '#fdba74', 'stroke-width': 3 })));
  c.tag('sun', 150, 350, { x: 100, y: 200, w: 100, h: 100 });
  c.tag('earth', 640, 150, { x: 280, y: 228, w: 44, h: 44 });
  c.tag('mars', 640, 260, { x: 364, y: 234, w: 32, h: 32 });
  c.tag('orbit', 640, 370, { x: 60, y: 90, w: 180, h: 320 });
}

function dayNight(c: SceneCanvas): void {
  c.add(skyBackground(c, '#dbeafe', '#fef3c7'));
  sun(c, 110, 250, 46, 12);
  c.add(lin(560, 100, 560, 400, PAL.greyDark, 3, { 'stroke-dasharray': '6 6' }));
  c.add(circ(560, 250, 120, '#38bdf8', { stroke: '#0369a1', 'stroke-width': 4, class: 'in' }));
  c.add(pth('M520 200 q30 -20 50 0 t30 30 q-10 30 -40 20 t-40 -50Z', { fill: '#4ade80', opacity: 0.9 }));
  c.add(pth('M590 300 q25 -10 40 10 q-5 25 -35 20Z', { fill: '#4ade80', opacity: 0.9 }));
  c.add(grp({ class: 'orb', style: 'transform-origin:560px 250px;--T:16s' },
    pth('M560 130 A120 120 0 0 1 560 370 Z', { fill: '#0f172a', opacity: 0.72 })));
  c.add(flowDots(c, { path: 'M200 250 L430 250', n: 4, dur: 2.4, r: 8, fill: '#fde047', stroke: PAL.sunDeep }));
  c.tag('day', 300, 130, { x: 200, y: 150, w: 200, h: 200 });
  c.tag('night', 690, 420, { x: 600, y: 260, w: 140, h: 140 });
  c.tag('earth', 420, 420, { x: 440, y: 130, w: 240, h: 240 });
  sideCallouts(c, [['sun', 110, 250], ['axis', 560, 150]]);
}

function seasons(c: SceneCanvas): void {
  c.add(skyBackground(c, '#f0f9ff', '#fefce8'));
  sun(c, 400, 250, 46, 12);
  c.add(circ(400, 250, 150, 'none', { stroke: '#94a3b8', 'stroke-width': 2, 'stroke-dasharray': '6 8' }));
  const spots: Array<[string, number, number]> = [['spring', 400, 100], ['summer', 550, 250], ['autumn', 400, 400], ['winter', 250, 250]];
  spots.forEach(([key, x, y], i) => {
    const toward = (Math.atan2(250 - y, 400 - x) * 180) / Math.PI;
    c.add(grp({ class: 'in', style: stagger(i, 0.2, 0.3) },
      circ(x, y, 34, '#3b82f6', { stroke: '#1e40af', 'stroke-width': 2 })
      + grp({ transform: `rotate(${toward} ${x} ${y})` }, pth(`M${x} ${y - 34} A34 34 0 0 1 ${x} ${y + 34} Z`, { fill: '#fde68a', opacity: 0.85 }))
      + grp({ transform: `rotate(-23.5 ${x} ${y})` }, lin(x, y - 44, x, y + 44, PAL.ink, 2.5, { 'stroke-dasharray': '4 4' }))));
    c.part(key, { x: x - 34, y: y - 34, w: 68, h: 68 });
  });
  c.tag('spring', 400, 42, { x: 366, y: 66, w: 68, h: 68 });
  c.tag('summer', 680, 250, { x: 516, y: 216, w: 68, h: 68 });
  c.tag('autumn', 400, 470, { x: 366, y: 366, w: 68, h: 68 });
  c.tag('winter', 120, 250, { x: 216, y: 216, w: 68, h: 68 });
}

/* ---------- life and ecology ---------- */

function tree(x: number, y: number, s: number): string {
  return rct(x - 8 * s, y - 60 * s, 16 * s, 60 * s, 4, '#78350f')
    + grp({ class: 'bob' }, circ(x, y - 90 * s, 50 * s, PAL.leaf, { stroke: PAL.leafDark, 'stroke-width': 3 }));
}

function ecosystem(c: SceneCanvas): void {
  c.add(skyBackground(c, '#bae6fd', '#ecfccb'));
  sun(c, 700, 90, 40, 10);
  c.add(cloud(360, 100, 0.9));
  ground(c, 380, '#86efac', '#65a30d');
  c.add(rct(0, 420, 800, 80, 0, '#92400e', { class: 'in' }));
  c.add(tree(130, 380, 1.1));
  c.add(tree(640, 370, 0.9));
  c.add(ell(300, 410, 120, 30, '#38bdf8', { class: 'in' }));
  c.add(pth('M200 410 Q250 400 300 410 T400 410', { stroke: '#e0f2fe', 'stroke-width': 3, fill: 'none', class: 'slide' }));
  c.add(grp({ class: 'in' }, ell(500, 340, 26, 17, '#e5e7eb') + circ(522, 322, 14, '#e5e7eb') + ell(518, 300, 5, 14, '#e5e7eb') + ell(526, 300, 5, 14, '#e5e7eb')));
  c.add(grp({ class: 'float' }, pth('M380 150 q10 -10 20 0 q10 -10 20 0', { stroke: PAL.ink, 'stroke-width': 3, fill: 'none' })));
  for (let i = 0; i < 16; i += 1) {
    c.add(circ(260 + ((i * 97) % 300), 440 + ((i * 41) % 40), 3, '#fde68a', { class: 'tw', style: `--T:${2 + (i % 3)}s` }));
  }
  sideCallouts(c, [
    ['sun', 700, 90],
    ['plants', 130, 330],
    ['animals', 500, 340],
    ['water', 300, 410],
    ['decomposers', 420, 470],
    ['soil', 300, 470],
  ]);
}

function foodChain(c: SceneCanvas): void {
  c.add(skyBackground(c, '#f0fdf4', '#fefce8'));
  const xs = [100, 280, 460, 640];
  const keys = ['sun', 'grass', 'rabbit', 'fox'];
  xs.forEach((x, i) => {
    c.add(circ(x, 250, 58, PAL.white, { filter: c.url('shadow'), class: 'in', style: stagger(i, 0.25) }));
  });
  sun(c, pick(xs, 0), 250, 24, 8);
  c.add(grp({ class: 'in', style: stagger(1, 0.25) }, leaf(pick(xs, 1) - 10, 290, 60, 22, -120, PAL.leaf) + leaf(pick(xs, 1), 290, 60, 22, -90, PAL.leafDark) + leaf(pick(xs, 1) + 10, 290, 60, 22, -60, PAL.leaf)));
  c.add(grp({ class: 'in', style: stagger(2, 0.25) },
    ell(pick(xs, 2), 262, 30, 20, '#e5e7eb') + circ(pick(xs, 2) + 22, 240, 14, '#e5e7eb') + ell(pick(xs, 2) + 18, 216, 5, 14, '#e5e7eb') + ell(pick(xs, 2) + 26, 216, 5, 14, '#e5e7eb')));
  c.add(grp({ class: 'in', style: stagger(3, 0.25) },
    ell(pick(xs, 3), 265, 34, 20, '#fb923c') + pth(`M${pick(xs, 3) + 22} 252 L${pick(xs, 3) + 44} 224 L${pick(xs, 3) + 40} 258Z`, { fill: '#fb923c' })));
  for (let i = 0; i < 3; i += 1) {
    const x1 = pick(xs, i) + 64;
    const x2 = pick(xs, i + 1) - 64;
    c.add(lin(x1, 250, x2 - 10, 250, PAL.greyDark, 4, { class: 'flow', 'stroke-opacity': 0.8 }));
    c.add(el('polygon', { points: `${x2},250 ${x2 - 12},243 ${x2 - 12},257`, fill: PAL.greyDark }));
    c.add(flowDots(c, { path: `M${x1} 250 L${x2} 250`, n: 2, dur: 2, r: 7, fill: PAL.sun, stroke: PAL.sunDeep }));
  }
  keys.forEach((key, i) => c.tag(key, pick(xs, i), 370, { x: pick(xs, i) - 58, y: 192, w: 116, h: 116 }));
  c.tag('energy', 390, 440, { x: 120, y: 226, w: 540, h: 48 });
}

function digestive(c: SceneCanvas): void {
  const path = 'M220 60 C420 60 440 120 360 160 C280 200 300 240 460 270 C600 300 560 380 460 380 C360 380 380 440 560 450';
  c.add(skyBackground(c, '#fdf4ff', '#fff7ed'));
  c.add(pth(path, { stroke: '#fb7185', 'stroke-width': 40, fill: 'none', 'stroke-linecap': 'round', opacity: 0.35, class: 'in' }));
  c.add(pth(path, { stroke: '#fbbf24', 'stroke-width': 26, fill: 'none', 'stroke-linecap': 'round', class: 'in' }));
  c.add(circ(220, 60, 26, '#fb7185', { class: 'pulse' }));
  c.add(ell(330, 200, 60, 40, '#f9a8d4', { transform: 'rotate(-20 330 200)', class: 'in' }));
  c.add(ell(560, 170, 50, 30, '#b45309', { class: 'in' }));
  c.add(flowDots(c, { path, n: 6, dur: 7, r: 8, fill: '#65a30d', stroke: PAL.white }));
  sideCallouts(c, [
    ['mouth', 220, 60],
    ['stomach', 330, 200],
    ['intestine', 470, 320],
    ['liver', 560, 170],
    ['food', 380, 420],
  ]);
}

function heart(c: SceneCanvas): void {
  c.add(skyBackground(c, '#fff1f2', '#fdf2f8'));
  c.add(ell(240, 200, 60, 90, '#fbcfe8', { opacity: 0.7, class: 'in' }));
  c.add(ell(560, 200, 60, 90, '#fbcfe8', { opacity: 0.7, class: 'in' }));
  c.add(pth('M400 180 C420 120 470 90 520 100', { stroke: '#f87171', 'stroke-width': 26, fill: 'none', 'stroke-linecap': 'round' }));
  c.add(pth('M400 380 C300 300 250 240 260 190 C270 140 340 120 400 180 C460 120 530 140 540 190 C550 240 500 300 400 380Z', { fill: '#ef4444', class: 'pulse', stroke: '#b91c1c', 'stroke-width': 5 }));
  c.add(lin(400, 190, 400, 300, '#fecaca', 5));
  c.add(flowDots(c, { path: 'M400 180 C460 120 520 110 560 100 C620 90 660 160 600 260 C560 320 480 330 420 300', n: 6, dur: 5, r: 8, fill: '#dc2626', stroke: PAL.white }));
  c.add(flowDots(c, { path: 'M300 230 C250 180 190 200 200 260', n: 3, dur: 3, r: 7, fill: '#2563eb', stroke: PAL.white }));
  sideCallouts(c, [
    ['heart', 300, 250],
    ['aorta', 480, 110],
    ['lungs', 240, 200],
    ['blood', 580, 300],
    ['vessels', 620, 150],
  ]);
}

/* ---------- physics, chemistry and maths ---------- */

function atom(c: SceneCanvas): void {
  c.add(rct(0, 0, SCENE_W, 500, 0, '#eef2ff'));
  c.add(circ(400, 250, 120, 'none', { stroke: '#818cf8', 'stroke-width': 2, 'stroke-dasharray': '8 8' }));
  c.add(circ(400, 250, 200, 'none', { stroke: '#818cf8', 'stroke-width': 2, 'stroke-dasharray': '8 8' }));
  c.add(circ(400, 250, 54, '#fef3c7', { class: 'in' }));
  [[384, 240], [416, 240], [400, 262]].forEach(([x = 0, y = 0]) => c.add(circ(x, y, 15, '#ef4444', { stroke: '#fff', 'stroke-width': 2 })));
  [[384, 268], [416, 268], [400, 226]].forEach(([x = 0, y = 0]) => c.add(circ(x, y, 15, '#94a3b8', { stroke: '#fff', 'stroke-width': 2 })));
  c.add(grp({ class: 'orb', style: 'transform-origin:400px 250px;--T:5s' },
    circ(520, 250, 11, '#2563eb', { stroke: '#fff', 'stroke-width': 3 }) + circ(280, 250, 11, '#2563eb', { stroke: '#fff', 'stroke-width': 3 })));
  c.add(grp({ class: 'orb', style: 'transform-origin:400px 250px;--T:9s' },
    circ(600, 250, 11, '#2563eb', { stroke: '#fff', 'stroke-width': 3 })
    + circ(400 - 100, 250 - 173, 11, '#2563eb', { stroke: '#fff', 'stroke-width': 3 })
    + circ(400 - 100, 250 + 173, 11, '#2563eb', { stroke: '#fff', 'stroke-width': 3 })));
  sideCallouts(c, [
    ['nucleus', 350, 250],
    ['proton', 384, 240],
    ['neutron', 416, 268],
    ['shell', 280, 250],
    ['electron', 600, 250],
  ]);
}

function molecule(c: SceneCanvas): void {
  c.add(rct(0, 0, SCENE_W, 500, 0, '#f0fdfa'));
  if (c.str('kind', 'water') === 'co2') {
    c.add(grp({ class: 'float' },
      lin(250, 236, 400, 236, '#94a3b8', 12) + lin(250, 264, 400, 264, '#94a3b8', 12)
      + lin(400, 236, 550, 236, '#94a3b8', 12) + lin(400, 264, 550, 264, '#94a3b8', 12)
      + circ(250, 250, 50, PAL.red, { stroke: '#fecaca', 'stroke-width': 6 })
      + circ(550, 250, 50, PAL.red, { stroke: '#fecaca', 'stroke-width': 6 })
      + circ(400, 250, 42, '#334155', { stroke: '#cbd5e1', 'stroke-width': 6, class: 'jig', style: '--jx:2px;--jy:2px;--T:1.2s' })));
    c.add(txt(250, 258, 'O', { size: 40, fill: PAL.white }));
    c.add(txt(400, 258, 'C', { size: 40, fill: PAL.white }));
    c.add(txt(550, 258, 'O', { size: 40, fill: PAL.white }));
    sideCallouts(c, [['oxygen', 250, 226], ['carbon', 400, 210], ['bond', 475, 236]]);
    return;
  }
  c.add(grp({ class: 'float' },
    lin(400, 250, 310, 310, '#94a3b8', 14, { 'stroke-linecap': 'round' })
    + lin(400, 250, 490, 310, '#94a3b8', 14, { 'stroke-linecap': 'round' })
    + circ(400, 250, 58, PAL.red, { stroke: '#fecaca', 'stroke-width': 6 })
    + circ(310, 310, 30, '#f1f5f9', { stroke: '#94a3b8', 'stroke-width': 3, class: 'jig', style: '--jx:3px;--jy:2px;--T:1.4s' })
    + circ(490, 310, 30, '#f1f5f9', { stroke: '#94a3b8', 'stroke-width': 3, class: 'jig', style: '--jx:-3px;--jy:2px;--T:1.6s' })));
  c.add(txt(400, 262, 'O', { size: 44, fill: PAL.white }));
  c.add(txt(310, 319, 'H', { size: 28, fill: PAL.ink }));
  c.add(txt(490, 319, 'H', { size: 28, fill: PAL.ink }));
  sideCallouts(c, [['oxygen', 372, 240], ['bond', 355, 280], ['hydrogen', 310, 310], ['hydrogen', 490, 310]]);
}

function states(c: SceneCanvas): void {
  c.add(rct(0, 0, SCENE_W, 500, 0, '#f8fafc'));
  const panels: Array<[string, number]> = [['solid', 60], ['liquid', 300], ['gas', 540]];
  panels.forEach(([key, x]) => {
    c.add(rct(x, 110, 200, 290, 24, '#eff6ff', { stroke: '#93c5fd', 'stroke-width': 3, class: 'in' }));
    c.tag(key, x + 100, 440, { x, y: 110, w: 200, h: 290 });
  });
  for (let j = 0; j < 4; j += 1) {
    for (let i = 0; i < 4; i += 1) {
      c.add(circ(90 + i * 40, 150 + j * 60, 15, '#2563eb', { class: 'jig', style: `--jx:2px;--jy:1px;--T:${0.8 + ((i + j) % 3) * 0.2}s` }));
      c.add(circ(330 + i * 40 + ((j * 7) % 5), 150 + j * 60 + ((i * 5) % 7), 15, '#0ea5e9', { class: 'jig', style: `--jx:6px;--jy:5px;--T:${1.3 + ((i + j) % 3) * 0.3}s` }));
    }
  }
  for (let i = 0; i < 12; i += 1) {
    c.add(circ(560 + ((i * 73) % 160), 130 + ((i * 131) % 250), 11, '#f97316', { class: 'slide', style: `--sx:${(i % 3) * 15 + 15}px;--T:${2 + (i % 4) * 0.7}s` }));
  }
}

function circuit(c: SceneCanvas): void {
  const closed = c.params.closed !== false;
  const loop = 'M160 150 H640 V350 H160 Z';
  c.add(rct(0, 0, SCENE_W, 500, 0, '#f8fafc'));
  c.add(pth(loop, { stroke: '#334155', 'stroke-width': 8, fill: 'none', 'stroke-linejoin': 'round' }));
  if (closed) c.add(flowDots(c, { path: loop, n: 6, dur: 5, r: 7, fill: PAL.sunDeep, stroke: PAL.white }));
  c.add(lin(146, 215, 146, 285, PAL.ink, 10));
  c.add(lin(170, 232, 170, 268, PAL.ink, 6));
  c.add(txt(120, 262, '+', { size: 30, fill: PAL.ink }));
  c.add(txt(200, 262, '-', { size: 30, fill: PAL.ink }));
  c.add(circ(400, 150, 30, closed ? '#fde047' : '#e2e8f0', { stroke: '#64748b', 'stroke-width': 3, class: closed ? 'pulse' : undefined, filter: closed ? c.url('glow') : undefined }));
  c.add(circ(400, 150, 30, closed ? '#fef08a' : '#e2e8f0', { stroke: '#64748b', 'stroke-width': 3 }));
  c.add(closed ? lin(640, 200, 640, 300, PAL.ink, 8) : lin(640, 200, 605, 245, PAL.ink, 8));
  sideCallouts(c, [['battery', 146, 250], ['bulb', 400, 150], ['switch', 640, 250], ['wire', 500, 350]]);
}

function fractions(c: SceneCanvas): void {
  const d = Math.round(Math.min(12, Math.max(2, c.num('denominator', 4))));
  const n = Math.round(Math.min(d, Math.max(1, c.num('numerator', 3))));
  c.add(rct(0, 0, SCENE_W, 500, 0, '#fffbeb'));
  c.add(txt(400, 110, `${n}/${d}`, { size: 64, fill: PAL.ink }));
  const x0 = 100;
  const w = 600;
  const y0 = 170;
  const h = 110;
  const seg = w / d;
  c.add(rct(x0, y0, w, h, 14, PAL.white, { stroke: PAL.ink, 'stroke-width': 4, class: 'in' }));
  for (let i = 0; i < n; i += 1) {
    c.add(rct(x0 + i * seg + 4, y0 + 4, seg - 8, h - 8, 8, '#fb923c', { class: 'in', style: stagger(i, 0.12, 0.2) }));
  }
  for (let i = 1; i < d; i += 1) c.add(lin(x0 + i * seg, y0, x0 + i * seg, y0 + h, PAL.ink, 3));
  const ly = 370;
  c.add(lin(x0, ly, x0 + w, ly, PAL.ink, 4));
  for (let i = 0; i <= d; i += 1) {
    const x = x0 + (w * i) / d;
    c.add(lin(x, ly - 14, x, ly + 14, PAL.ink, 3));
    if (d <= 8) c.add(txt(x, ly + 44, `${i}/${d}`, { size: 26, fill: PAL.body }));
  }
  const mx = x0 + (w * n) / d;
  c.add(circ(mx, ly, 16, PAL.sunDeep, { class: 'pulse', stroke: PAL.white, 'stroke-width': 3 }));
  sideCallouts(c, [
    ['part', x0 + seg / 2, y0 + h / 2],
    ['whole', x0 + w - 10, y0 + 12],
    ['line', mx, ly - 16],
  ]);
}

function angle(c: SceneCanvas): void {
  const deg = Math.min(179, Math.max(1, c.num('degrees', 60)));
  const r = (deg * Math.PI) / 180;
  const vx = 260;
  const vy = 390;
  c.add(rct(0, 0, SCENE_W, 500, 0, '#f8fafc'));
  c.add(lin(vx, vy, vx + 330, vy, PAL.ink, 8, { class: 'in' }));
  c.add(lin(vx, vy, vx + 330 * Math.cos(r), vy - 330 * Math.sin(r), PAL.blue, 8, { class: 'in' }));
  c.add(pth(`M${vx + 90} ${vy} A90 90 0 ${deg > 180 ? 1 : 0} 0 ${vx + 90 * Math.cos(r)} ${vy - 90 * Math.sin(r)}`,
    { fill: 'none', stroke: PAL.sunDeep, 'stroke-width': 6, pathLength: 1, class: 'draw', style: '--d:0.6s' }));
  c.add(circ(vx, vy, 10, PAL.ink));
  const mx = vx + 130 * Math.cos(r / 2);
  const my = vy - 130 * Math.sin(r / 2);
  c.add(txt(mx, my, `${deg}°`, { size: 40, fill: PAL.sunDeep, extra: { class: 'in', style: stagger(0, 0.1, 0.9) } }));
  sideCallouts(c, [['vertex', vx, vy], ['angle', mx, my], ['arm', vx + 330, vy - 0]]);
}

function magnet(c: SceneCanvas): void {
  const repel = c.str('mode', 'attract') === 'repel';
  c.add(rct(0, 0, SCENE_W, 500, 0, '#f8fafc'));
  const blue = '#2563eb';
  const red = '#dc2626';
  c.add(grp({ class: 'float' },
    rct(170, 200, 100, 90, 14, blue, { class: 'in' }) + rct(270, 200, 100, 90, 14, red, { class: 'in' })
    + rct(430, 200, 100, 90, 14, repel ? red : blue, { class: 'in' }) + rct(530, 200, 100, 90, 14, repel ? blue : red, { class: 'in' })));
  c.add(txt(220, 258, 'S', { size: 40, fill: PAL.white }));
  c.add(txt(320, 258, 'N', { size: 40, fill: PAL.white }));
  c.add(txt(480, 258, repel ? 'N' : 'S', { size: 40, fill: PAL.white }));
  c.add(txt(580, 258, repel ? 'S' : 'N', { size: 40, fill: PAL.white }));
  c.add(pth('M370 205 C390 130 410 130 430 205', { stroke: '#64748b', 'stroke-width': 4, fill: 'none', 'stroke-dasharray': '8 8', class: 'flow' }));
  c.add(pth('M370 285 C390 360 410 360 430 285', { stroke: '#64748b', 'stroke-width': 4, fill: 'none', 'stroke-dasharray': '8 8', class: 'flow' }));
  c.tag(repel ? 'repel' : 'attract', 400, 400, { x: 330, y: 380, w: 140, h: 40 });
  sideCallouts(c, [['south', 220, 245], ['north', 320, 245], ['field', 400, 170]]);
}

function labeledFigure(c: SceneCanvas): void {
  c.add(rct(0, 0, SCENE_W, 500, 0, '#faf5ff'));
  const title = c.str('title', '');
  if (title) c.add(txt(400, 70, title, { size: 34, fill: PAL.ink }));
  c.add(circ(400, 280, 110, '#ede9fe', { stroke: PAL.purple, 'stroke-width': 8, class: 'in' }));
  c.add(circ(400, 280, 50, '#c4b5fd', { class: 'pulse' }));
  sideCallouts(c, [['p1', 330, 215], ['p3', 330, 345], ['p2', 470, 215], ['p4', 470, 345]]);
}

/** A straight arrow with a filled head, from (x1, y1) to (x2, y2). */
function arrowTo(c: SceneCanvas, x1: number, y1: number, x2: number, y2: number, color: string): void {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const ax = x2 - Math.cos(ang) * 16;
  const ay = y2 - Math.sin(ang) * 16;
  const px = -Math.sin(ang) * 10;
  const py = Math.cos(ang) * 10;
  c.add(lin(x1, y1, ax, ay, color, 7, { 'stroke-linecap': 'round' }));
  c.add(pth(`M${x2} ${y2} L${(ax + px).toFixed(1)} ${(ay + py).toFixed(1)} L${(ax - px).toFixed(1)} ${(ay - py).toFixed(1)}Z`, { fill: color, class: 'in' }));
}

function pyramid(c: SceneCanvas): void {
  c.add(skyBackground(c, '#fde68a', '#fef3c7'));
  c.add(circ(660, 90, 42, '#fbbf24', { class: 'in' }));
  c.add(pth('M0 360 Q200 320 400 350 T800 340 L800 500 L0 500Z', { fill: '#f5d08a', class: 'in' }));
  c.add(pth('M170 380 L400 110 L400 380Z', { fill: '#fde68a', stroke: '#92400e', 'stroke-width': 3, class: 'in' }));
  c.add(pth('M400 110 L630 380 L400 380Z', { fill: '#d97706', stroke: '#92400e', 'stroke-width': 3, class: 'in' }));
  c.add(lin(400, 110, 400, 380, '#7c2d12', 3, { 'stroke-dasharray': '8 8' }));
  c.add(rct(0, 380, SCENE_W, 120, 0, '#fcd34d', { class: 'in' }));
  sideCallouts(c, [['apex', 400, 110], ['face', 280, 250], ['base', 400, 380], ['height', 400, 245]]);
}

function dna(c: SceneCanvas): void {
  c.add(rct(0, 0, SCENE_W, 500, 0, '#f0f9ff'));
  const a: string[] = [];
  const b: string[] = [];
  for (let x = 170; x <= 630; x += 4) {
    const t = ((x - 170) / 460) * Math.PI * 4;
    const ya = 250 + Math.sin(t) * 110;
    const yb = 250 - Math.sin(t) * 110;
    const cmd = x === 170 ? 'M' : 'L';
    a.push(`${cmd}${x} ${ya.toFixed(1)}`);
    b.push(`${cmd}${x} ${yb.toFixed(1)}`);
  }
  const colors = ['#f59e0b', '#10b981', '#ef4444', '#3b82f6'];
  for (let x = 190, k = 0; x <= 610; x += 30, k += 1) {
    const t = ((x - 170) / 460) * Math.PI * 4;
    const ya = 250 + Math.sin(t) * 110;
    const yb = 250 - Math.sin(t) * 110;
    c.add(lin(x, ya, x, yb, '#94a3b8', 6));
    c.add(circ(x, ya, 11, colors[k % 4] ?? '#f59e0b'));
    c.add(circ(x, yb, 11, colors[(k + 2) % 4] ?? '#3b82f6'));
  }
  c.add(pth(a.join(' '), { stroke: '#7c3aed', 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round', class: 'in' }));
  c.add(pth(b.join(' '), { stroke: '#0891b2', 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round', class: 'in' }));
  sideCallouts(c, [['strand', 227, 360], ['pair', 220, 250], ['helix', 400, 250]]);
}

function numberLine(c: SceneCanvas): void {
  c.add(rct(0, 0, SCENE_W, 500, 0, '#fefce8'));
  const to = Math.max(2, Math.min(12, Math.round(c.num('to', 10))));
  const mark = Math.max(0, Math.min(to, Math.round(c.num('mark', 3))));
  const x0 = 100;
  const x1 = 700;
  const step = (x1 - x0) / to;
  const y = 300;
  c.add(lin(x0 - 30, y, x1 + 30, y, '#334155', 6, { 'stroke-linecap': 'round' }));
  for (let i = 0; i <= to; i += 1) {
    const x = x0 + i * step;
    c.add(lin(x, y - 16, x, y + 16, '#334155', 4));
    c.add(txt(x, y + 60, String(i), { size: 30, fill: PAL.ink, weight: 700 }));
  }
  const mx = x0 + mark * step;
  c.add(pth(`M${x0} ${y - 30} Q${((x0 + mx) / 2).toFixed(1)} ${y - 170} ${mx.toFixed(1)} ${y - 30}`, { stroke: '#f97316', 'stroke-width': 5, fill: 'none', 'stroke-dasharray': '10 8', class: 'flow' }));
  c.add(circ(x0, y, 10, '#0f172a'));
  c.add(circ(mx, y, 16, '#f97316', { class: 'pulse' }));
  sideCallouts(c, [['zero', x0, y], ['jump', (x0 + mx) / 2, y - 120], ['mark', mx, y]]);
}

function forces(c: SceneCanvas): void {
  c.add(rct(0, 0, SCENE_W, 500, 0, '#f1f5f9'));
  c.add(rct(0, 380, SCENE_W, 120, 0, '#cbd5e1'));
  const push = Math.max(1, Math.min(10, c.num('force', 6)));
  c.add(rct(330, 290, 140, 90, 12, '#38bdf8', { class: 'in' }));
  const cx = 400;
  arrowTo(c, 470, 335, 470 + 40 + push * 16, 335, '#ef4444');
  arrowTo(c, 330, 355, 260, 355, '#f97316');
  arrowTo(c, cx, 300, cx, 372, '#1e293b');
  arrowTo(c, cx, 372 - 60, cx, 230, '#16a34a');
  sideCallouts(c, [['push', 470 + 40 + push * 16, 335], ['friction', 260, 355], ['weight', cx, 372], ['normal', cx, 230], ['block', 350, 300]]);
}

function timeline(c: SceneCanvas): void {
  c.add(rct(0, 0, SCENE_W, 500, 0, '#fff7ed'));
  c.add(lin(60, 260, 740, 260, '#9a3412', 8, { 'stroke-linecap': 'round' }));
  const xs = [150, 310, 470, 630];
  xs.forEach((x, i) => {
    c.add(circ(x, 260, 18, i % 2 ? '#fb923c' : '#f97316', { class: 'in', style: stagger(i, 0.15, 0.2) }));
  });
  c.callout('e1', 150, 150, 150, 260);
  c.callout('e2', 310, 370, 310, 260);
  c.callout('e3', 470, 150, 470, 260);
  c.callout('e4', 630, 370, 630, 260);
}

/** Every scene the board can show. Ids are the names the model and the keyword matcher use. */
export const SCENE_SPECS: SceneSpec[] = [
  {
    id: 'photosynthesis',
    title: ['البناء الضوئي', 'Photosynthesis'],
    keywords: ['البناء الضوئي', 'photosynth'],
    labels: {
      sun: ['الشمس', 'Sun'], co2: ['ثاني أكسيد الكربون', 'Carbon dioxide'], water: ['الماء من الجذر', 'Water from roots'],
      chloroplast: ['البلاستيدة الخضراء', 'Chloroplast'], oxygen: ['الأكسجين يخرج', 'Oxygen out'],
      glucose: ['الغذاء (جلوكوز)', 'Food (glucose)'], leaf: ['الورقة', 'Leaf'],
    },
    build: photosynthesis,
  },
  {
    id: 'water_cycle',
    title: ['دورة الماء', 'Water cycle'],
    keywords: ['دورة الماء', 'water cycle'],
    labels: {
      sun: ['الشمس', 'Sun'], evaporation: ['التبخر', 'Evaporation'], condensation: ['التكثف (سحب)', 'Condensation'],
      precipitation: ['الهطول (مطر)', 'Precipitation'], runoff: ['الجريان السطحي', 'Runoff'], sea: ['البحر', 'Sea'],
    },
    build: waterCycle,
  },
  {
    id: 'plant_cell',
    title: ['خلية نباتية', 'Plant cell'],
    keywords: ['خلية نباتية', 'الخلية النباتية', 'plant cell'],
    labels: {
      wall: ['الجدار الخلوي', 'Cell wall'], membrane: ['الغشاء الخلوي', 'Cell membrane'], nucleus: ['النواة', 'Nucleus'],
      chloroplast: ['البلاستيدة الخضراء', 'Chloroplast'], vacuole: ['الفجوة العصارية', 'Vacuole'],
      mitochondria: ['الميتوكوندريا', 'Mitochondria'], cytoplasm: ['السيتوبلازم', 'Cytoplasm'],
    },
    build: (c) => cell(c, 'plant'),
  },
  {
    id: 'animal_cell',
    title: ['خلية حيوانية', 'Animal cell'],
    keywords: ['خلية حيوانية', 'الخلية الحيوانية', 'animal cell'],
    labels: {
      membrane: ['الغشاء الخلوي', 'Cell membrane'], nucleus: ['النواة', 'Nucleus'], vacuole: ['الفجوة', 'Vacuole'],
      mitochondria: ['الميتوكوندريا', 'Mitochondria'], cytoplasm: ['السيتوبلازم', 'Cytoplasm'],
    },
    build: (c) => cell(c, 'animal'),
  },
  {
    id: 'solar_system',
    title: ['المجموعة الشمسية', 'Solar system'],
    keywords: ['المجموعة الشمسية', 'الكواكب', 'solar system', 'planet'],
    labels: {
      sun: ['الشمس', 'Sun'], earth: ['الأرض', 'Earth'], mars: ['المريخ', 'Mars'], orbit: ['المدار', 'Orbit'],
    },
    build: solarSystem,
  },
  {
    id: 'day_night',
    title: ['الليل والنهار', 'Day and night'],
    keywords: ['الليل والنهار', 'دوران الأرض', 'day and night', 'day night'],
    labels: {
      sun: ['الشمس', 'Sun'], day: ['النهار (جهة الشمس)', 'Day (sunlit side)'], night: ['الليل', 'Night'],
      earth: ['الأرض تدور حول محورها', 'Earth spins on its axis'], axis: ['المحور', 'Axis'],
    },
    build: dayNight,
  },
  {
    id: 'seasons',
    title: ['الفصول الأربعة', 'Seasons'],
    keywords: ['الفصول', 'فصول السنة', 'seasons'],
    labels: {
      spring: ['الربيع', 'Spring'], summer: ['الصيف', 'Summer'], autumn: ['الخريف', 'Autumn'], winter: ['الشتاء', 'Winter'],
    },
    build: seasons,
  },
  {
    id: 'ecosystem',
    title: ['النظام البيئي', 'Ecosystem'],
    keywords: ['النظام البيئي', 'البيئة', 'ecosystem'],
    labels: {
      sun: ['الشمس', 'Sun'], plants: ['النباتات (منتجات)', 'Plants (producers)'], animals: ['الحيوانات (مستهلكات)', 'Animals (consumers)'],
      water: ['الماء', 'Water'], decomposers: ['الكائنات المحللة', 'Decomposers'], soil: ['التربة', 'Soil'],
    },
    build: ecosystem,
  },
  {
    id: 'food_chain',
    title: ['السلسلة الغذائية', 'Food chain'],
    keywords: ['السلسلة الغذائية', 'سلسلة غذائية', 'food chain'],
    labels: {
      sun: ['الشمس', 'Sun'], grass: ['العشب (منتج)', 'Grass (producer)'], rabbit: ['الأرنب', 'Rabbit'],
      fox: ['الثعلب', 'Fox'], energy: ['انتقال الطاقة', 'Energy flow'],
    },
    build: foodChain,
  },
  {
    id: 'digestive',
    title: ['الجهاز الهضمي', 'Digestive system'],
    keywords: ['الجهاز الهضمي', 'digestive'],
    labels: {
      mouth: ['الفم', 'Mouth'], stomach: ['المعدة', 'Stomach'], intestine: ['الأمعاء', 'Intestines'],
      liver: ['الكبد', 'Liver'], food: ['الطعام', 'Food'],
    },
    build: digestive,
  },
  {
    id: 'heart',
    title: ['القلب والدورة الدموية', 'Heart and blood'],
    keywords: ['القلب', 'الدورة الدموية', 'heart'],
    labels: {
      heart: ['القلب', 'Heart'], aorta: ['الأورطي', 'Aorta'], lungs: ['الرئتان', 'Lungs'],
      blood: ['الدم', 'Blood'], vessels: ['الأوعية الدموية', 'Blood vessels'],
    },
    build: heart,
  },
  {
    id: 'atom',
    title: ['الذرة', 'Atom'],
    keywords: ['الذرة', 'الذرات', 'atom'],
    labels: {
      nucleus: ['النواة', 'Nucleus'], proton: ['البروتون (+)', 'Proton (+)'], neutron: ['النيوترون', 'Neutron'],
      electron: ['الإلكترون (-)', 'Electron (-)'], shell: ['مدار الإلكترونات', 'Electron shell'],
    },
    build: atom,
  },
  {
    id: 'molecule',
    title: ['الجزيء', 'Molecule'],
    keywords: ['الجزيء', 'الجزيئات', 'molecule'],
    labels: {
      oxygen: ['الأكسجين', 'Oxygen'], hydrogen: ['الهيدروجين', 'Hydrogen'], carbon: ['الكربون', 'Carbon'], bond: ['الرابطة', 'Bond'],
    },
    params: { kind: { kind: 'string', max: 10, default: 'water', values: ['water', 'co2'] } },
    build: molecule,
  },
  {
    id: 'states_of_matter',
    title: ['حالات المادة', 'States of matter'],
    keywords: ['حالات المادة', 'الحالات الثلاث', 'states of matter', 'solid liquid gas'],
    labels: {
      solid: ['صلب: جزيئات متراصة', 'Solid: packed'], liquid: ['سائل: جزيئات متقاربة', 'Liquid: close'], gas: ['غاز: جزيئات متباعدة', 'Gas: spread out'],
    },
    build: states,
  },
  {
    id: 'circuit',
    title: ['الدائرة الكهربية', 'Electric circuit'],
    keywords: ['الدائرة الكهربية', 'الدائرة الكهربائية', 'دائرة كهربية', 'circuit'],
    labels: {
      battery: ['البطارية', 'Battery'], bulb: ['المصباح', 'Bulb'], switch: ['المفتاح', 'Switch'], wire: ['السلك', 'Wire'],
    },
    params: { closed: { kind: 'boolean', default: true } },
    build: circuit,
  },
  {
    id: 'fractions',
    title: ['الكسور', 'Fractions'],
    keywords: ['الكسور', 'كسر', 'fraction'],
    labels: {
      part: ['الجزء المظلل', 'Shaded part'], whole: ['الكل (واحد صحيح)', 'Whole'], line: ['خط الأعداد', 'Number line'],
    },
    params: {
      numerator: { kind: 'number', min: 1, max: 12, default: 3 },
      denominator: { kind: 'number', min: 2, max: 12, default: 4 },
    },
    build: fractions,
  },
  {
    id: 'angle',
    title: ['الزاوية', 'Angle'],
    keywords: ['الزاوية', 'الزوايا', 'angle'],
    labels: {
      vertex: ['الرأس', 'Vertex'], arm: ['الضلع', 'Arm'], angle: ['الزاوية', 'Angle'],
    },
    params: { degrees: { kind: 'number', min: 1, max: 179, default: 60 } },
    build: angle,
  },
  {
    id: 'magnet',
    title: ['المغناطيس', 'Magnet'],
    keywords: ['المغناطيس', 'مغناطيس', 'magnet'],
    labels: {
      north: ['القطب الشمالي (N)', 'North pole (N)'], south: ['القطب الجنوبي (S)', 'South pole (S)'],
      field: ['خطوط المجال', 'Field lines'], attract: ['تتجاذب', 'Attract'], repel: ['تتنافر', 'Repel'],
    },
    params: { mode: { kind: 'string', max: 10, default: 'attract', values: ['attract', 'repel'] } },
    build: magnet,
  },
  {
    id: 'pyramid',
    title: ['الهرم', 'Pyramid'],
    keywords: ['الهرم', 'الأهرام', 'pyramid'],
    labels: {
      apex: ['القمة', 'Apex'], face: ['وجه الهرم', 'Face'], base: ['القاعدة', 'Base'], height: ['الارتفاع', 'Height'],
    },
    build: pyramid,
  },
  {
    id: 'dna',
    title: ['الحمض النووي', 'DNA'],
    keywords: ['الحمض النووي', 'دنا', 'dna'],
    labels: {
      strand: ['شريط السكر والفوسفات', 'Sugar-phosphate strand'], pair: ['زوج من القواعد', 'Base pair'], helix: ['اللولب المزدوج', 'Double helix'],
    },
    build: dna,
  },
  {
    id: 'number_line',
    title: ['خط الأعداد', 'Number line'],
    keywords: ['خط الأعداد', 'خط الاعداد', 'number line'],
    labels: {
      zero: ['الصفر', 'Zero'], jump: ['القفزة', 'Jump'], mark: ['العدد المطلوب', 'The number'],
    },
    params: { to: { kind: 'number', min: 2, max: 12, default: 10 }, mark: { kind: 'number', min: 0, max: 12, default: 3 } },
    build: numberLine,
  },
  {
    id: 'forces',
    title: ['القوى ونيوتن', 'Forces and Newton'],
    keywords: ['قوانين نيوتن', 'نيوتن', 'newton', 'force'],
    labels: {
      push: ['القوة المؤثرة', 'Applied force'], friction: ['الاحتكاك', 'Friction'], weight: ['الوزن', 'Weight'], normal: ['قوة رد الفعل', 'Normal force'], block: ['الجسم (الكتلة)', 'Object (mass)'],
    },
    params: { force: { kind: 'number', min: 1, max: 10, default: 6 } },
    build: forces,
  },
  {
    id: 'timeline',
    title: ['خط زمني', 'Timeline'],
    keywords: ['خط زمني', 'الخط الزمني', 'timeline'],
    labels: {
      e1: ['الحدث الأول', 'First event'], e2: ['الحدث الثاني', 'Second event'], e3: ['الحدث الثالث', 'Third event'], e4: ['الحدث الرابع', 'Fourth event'],
    },
    build: timeline,
  },
  {
    id: 'labeled_figure',
    title: ['رسم توضيحي', 'Labeled figure'],
    keywords: ['رسم توضيحي', 'شكل توضيحي', 'diagram', 'figure'],
    labels: {
      p1: ['جزء 1', 'Part 1'], p2: ['جزء 2', 'Part 2'], p3: ['جزء 3', 'Part 3'], p4: ['جزء 4', 'Part 4'],
    },
    params: { title: { kind: 'string', max: 60, default: '' } },
    build: labeledFigure,
  },
];


/** Safe index into a number list (the fallback is never reached for the fixed layouts used here). */
function pick(list: number[], i: number): number {
  return list[i] ?? 0;
}
