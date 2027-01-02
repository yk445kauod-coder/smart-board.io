import { SCENE_H, SCENE_W, SceneCanvas, circ, cloud, ell, flowDots, grad, grp, leaf, lin, pth, rct, skyBackground, stagger, txt, type Box } from './svgKit';
import type { SceneSpec } from './types';

/**
 * Richer illustrated scenes. Each one has gradients, soft shadows, moving particles and
 * labelled callouts whose target points are exported as anchors (see SceneCanvas.anchors).
 * Ids carry a rich_ prefix because the plain versions of these topics already exist.
 */

const TAU = Math.PI * 2;

function richCell(c: SceneCanvas): void {
  c.add(skyBackground(c, '#fdf2f8', '#ecfeff'));
  c.add(ell(400, 250, 250, 185, grad(c, 'mem', [[0, '#ffffff'], [1, '#fbcfe8']], true), { filter: c.url('shadow') }));
  c.add(ell(400, 250, 242, 177, 'none', { stroke: '#db2777', 'stroke-width': 9, class: 'in' }));
  c.add(ell(400, 250, 234, 169, grad(c, 'cyto', [[0, '#fff1f2'], [1, '#fdf4ff']], true)));
  const mito = (x: number, y: number, a: number, d: number): string =>
    grp({ class: 'bob', style: `--d:${d.toFixed(1)}s` },
      ell(x, y, 40, 18, '#fb923c', { transform: `rotate(${a} ${x} ${y})`, stroke: '#c2410c', 'stroke-width': 2 })
      + lin(x - 28, y, x + 28, y, '#c2410c', 3, { transform: `rotate(${a} ${x} ${y})` }));
  c.add(mito(300, 320, 20, 0.2) + mito(520, 300, -30, 0.5) + mito(470, 380, 10, 0.8));
  c.add(grp({ class: 'pulse' },
    circ(400, 225, 70, grad(c, 'nuc', [[0, '#ddd6fe'], [1, '#7c3aed']], true), { filter: c.url('shadow') })
    + circ(400, 225, 70, 'none', { stroke: '#5b21b6', 'stroke-width': 5 })
    + circ(412, 214, 20, '#4c1d95', { opacity: 0.6 })));
  for (const [x, y] of [[560, 240], [590, 268], [340, 190], [520, 340], [250, 260]] as const) {
    c.add(circ(x, y, 5, '#0f766e', { class: 'tw', style: `--T:${2 + (x % 3)}s` }));
  }
  c.add(pth('M240 300 q12 -12 24 0 t24 0 t24 0 t24 0', { fill: 'none', stroke: '#38bdf8', 'stroke-width': 3, 'stroke-opacity': 0.6 }));
  c.callout('membrane', 120, 100, 196, 150, { color: '#be185d' });
  c.callout('cytoplasm', 120, 260, 240, 292, { color: '#be185d' });
  c.callout('mitochondria', 120, 400, 300, 322, { color: '#c2410c' });
  c.callout('nucleus', 690, 100, 440, 200, { color: '#5b21b6' });
  c.callout('ribosome', 690, 300, 560, 240, { color: '#0f766e' });
}

function richSolarSystem(c: SceneCanvas): void {
  c.add(skyBackground(c, '#020617', '#1e1b4b'));
  for (let i = 0; i < 30; i += 1) {
    c.add(circ((i * 97) % 780 + 10, (i * 53) % 480 + 10, 1 + (i % 3) * 0.6, '#e0e7ff', { class: 'tw', style: `--T:${2 + (i % 4)}s;--d:${((i % 7) * 0.2).toFixed(1)}s` }));
  }
  const sx = 150;
  const sy = 250;
  for (const rx of [90, 160, 230, 300]) {
    c.add(ell(sx, sy, rx, rx * 0.45, 'none', { stroke: '#94a3b8', 'stroke-opacity': 0.5, 'stroke-width': 1.5, 'stroke-dasharray': '4 6' }));
  }
  for (let k = 0; k < 24; k += 1) {
    const t = (k / 24) * TAU;
    c.add(circ(sx + 265 * Math.cos(t), sy + 265 * 0.45 * Math.sin(t), 2, '#a8a29e'));
  }
  c.add(circ(sx, sy, 96, '#fde047', { opacity: 0.3, filter: c.url('glow') }));
  c.add(circ(sx, sy, 60, grad(c, 'sun', [[0, '#fef9c3'], [0.6, '#fbbf24'], [1, '#f97316']], true), { class: 'pulse' }));
  const planets: Array<[string, number, number, number, string]> = [
    ['mercury', 90, -0.6, 8, '#a8a29e'],
    ['venus', 160, 0.5, 13, '#fde68a'],
    ['earth', 230, 1.0, 14, '#3b82f6'],
    ['mars', 300, -0.2, 11, '#ef4444'],
  ];
  const pos = (rx: number, th: number): [number, number] => [sx + rx * Math.cos(th), sy + rx * 0.45 * Math.sin(th)];
  planets.forEach(([, rx, th, r, col], i) => {
    const [px, py] = pos(rx, th);
    c.add(circ(px, py, r, col, { class: 'bob', style: stagger(i, 0.1), filter: c.url('shadow') }));
    c.add(circ(px - r * 0.35, py - r * 0.35, r * 0.3, '#ffffff', { opacity: 0.5 }));
  });
  c.callout('sun', 690, 50, sx, sy - 60, { color: '#f59e0b' });
  const [mx, my] = pos(90, -0.6);
  const [vx, vy] = pos(160, 0.5);
  const [ex, ey] = pos(230, 1.0);
  const [rx2, ry2] = pos(300, -0.2);
  c.callout('mercury', 690, 120, mx, my, { color: '#57534e' });
  c.callout('venus', 690, 190, vx, vy, { color: '#a16207' });
  c.callout('earth', 690, 260, ex, ey, { color: '#1d4ed8' });
  c.callout('mars', 690, 330, rx2, ry2, { color: '#b91c1c' });
  const [ox, oy] = pos(230, -1.2);
  c.callout('orbit', 690, 400, ox, oy, { color: '#cbd5e1' });
}

function richWaterCycle(c: SceneCanvas): void {
  c.add(skyBackground(c, '#7dd3fc', '#e0f2fe'));
  c.add(circ(110, 90, 45, grad(c, 'wsun', [[0, '#fef9c3'], [1, '#f59e0b']], true), { filter: c.url('shadow') }));
  c.add(circ(110, 90, 70, '#fde047', { opacity: 0.35, filter: c.url('glow') }));
  c.add(pth('M500 360 L610 200 L690 290 L740 230 L800 360 Z', { fill: '#94a3b8' }));
  c.add(pth('M610 200 L632 232 L615 226 L600 240 L590 222Z', { fill: '#ffffff' }));
  c.add(pth('M0 380 Q100 360 200 380 T400 380 T600 380 T800 380 V500 H0Z', { fill: grad(c, 'sea', [[0, '#38bdf8'], [1, '#0369a1']]) }));
  c.add(pth('M240 430 C280 420 320 440 360 430', { fill: 'none', stroke: '#e0f2fe', 'stroke-width': 3, 'stroke-opacity': 0.7, class: 'sway' }));
  c.add(pth('M260 390 C230 330 250 260 330 200', { fill: 'none', stroke: '#f8fafc', 'stroke-width': 4, 'stroke-dasharray': '10 12', class: 'flow', 'stroke-opacity': 0.9 }));
  c.add(pth('M640 250 C610 300 680 330 650 390', { fill: 'none', stroke: '#0284c7', 'stroke-width': 8, 'stroke-linecap': 'round' }));
  c.add(cloud(400, 120, 1.1, { style: 'filter:drop-shadow(0 4px 6px rgba(15,23,42,.2))' }));
  for (let i = 0; i < 6; i += 1) {
    const x = 350 + i * 22;
    c.add(lin(x, 160, x - 6, 178, '#1d4ed8', 4, { class: 'fall', style: `--d:${(i * 0.25).toFixed(2)}s;--T:1.4s;--fall:170px` }));
  }
  c.callout('sun', 690, 40, 150, 75, { color: '#f59e0b' });
  c.callout('condensation', 120, 130, 390, 120, { color: '#334155' });
  c.callout('precipitation', 690, 150, 440, 232, { color: '#1d4ed8' });
  c.callout('evaporation', 120, 300, 260, 300, { color: '#0f172a' });
  c.callout('runoff', 690, 300, 640, 320, { color: '#0369a1' });
  c.callout('sea', 120, 440, 200, 440, { color: '#0c4a6e' });
}

function richPhotosynthesis(c: SceneCanvas): void {
  c.add(skyBackground(c, '#ecfdf5', '#dbeafe'));
  c.add(circ(90, 80, 42, grad(c, 'psun', [[0, '#fef9c3'], [1, '#f97316']], true), { filter: c.url('shadow') }));
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * TAU;
    c.add(lin(90 + 52 * Math.cos(a), 80 + 52 * Math.sin(a), 90 + 66 * Math.cos(a), 80 + 66 * Math.sin(a), '#fbbf24', 4));
  }
  c.add(pth('M230 300 C220 380 250 430 240 500', { fill: 'none', stroke: '#166534', 'stroke-width': 14, 'stroke-linecap': 'round' }));
  c.add(lin(240, 470, 200, 490, '#92400e', 5) + lin(240, 480, 280, 500, '#92400e', 5));
  c.add(leaf(230, 300, 360, 170, -12, grad(c, 'lf', [[0, '#86efac'], [1, '#15803d']]), { class: 'sway', style: 'transform-origin:center' }));
  c.add(leaf(260, 320, 250, 120, -55, '#16a34a', { class: 'bob' }));
  for (const [x, y, a] of [[330, 290, 20], [400, 270, -10], [470, 300, 30], [360, 322, -20], [440, 332, 10]] as const) {
    c.add(ell(x, y, 14, 7, '#14532d', { transform: `rotate(${a} ${x} ${y})`, opacity: 0.8 }));
  }
  c.add(flowDots(c, { path: 'M40 250 L200 290', n: 3, dur: 3.2, r: 9, fill: '#64748b', glyph: 'CO2', textColor: '#ffffff' }));
  c.add(flowDots(c, { path: 'M240 500 L232 300', n: 3, dur: 3.4, r: 9, fill: '#0ea5e9', glyph: 'H2O', textColor: '#ffffff' }));
  c.add(flowDots(c, { path: 'M520 240 L660 150', n: 2, dur: 3, r: 9, fill: '#38bdf8', glyph: 'O2', textColor: '#ffffff' }));
  c.add(flowDots(c, { path: 'M520 330 L680 400', n: 2, dur: 3.6, r: 9, fill: '#f59e0b', glyph: 'C6', textColor: '#ffffff' }));
  c.callout('sun', 690, 60, 120, 80, { color: '#f59e0b' });
  c.callout('co2', 120, 200, 110, 268, { color: '#475569' });
  c.callout('water', 120, 420, 240, 440, { color: '#0369a1' });
  c.callout('chloroplast', 690, 300, 400, 270, { color: '#14532d' });
  c.callout('oxygen', 690, 120, 600, 189, { color: '#0284c7' });
  c.callout('glucose', 690, 420, 600, 365, { color: '#b45309' });
}

function richCircuit(c: SceneCanvas): void {
  c.add(skyBackground(c, '#f8fafc', '#e0f2fe'));
  const wire = 'M150 130 H650 V370 H150 Z';
  c.add(pth(wire, { fill: 'none', stroke: '#475569', 'stroke-width': 8, 'stroke-linejoin': 'round' }));
  c.add(flowDots(c, { path: wire, n: 6, dur: 6, r: 5, fill: '#facc15', stroke: '#854d0e' }));
  c.add(rct(122, 190, 56, 120, 10, grad(c, 'bat', [[0, '#22c55e'], [1, '#15803d']]), { filter: c.url('shadow') }));
  c.add(txt(150, 228, '+', { size: 28, fill: '#ffffff' }) + txt(150, 292, '−', { size: 28, fill: '#ffffff' }));
  c.add(circ(400, 130, 55, '#fde047', { opacity: 0.6, filter: c.url('glow'), class: 'pulse' }));
  c.add(circ(400, 130, 30, '#fef9c3', { stroke: '#eab308', 'stroke-width': 3, class: 'in' }));
  c.add(pth('M388 140 q6 -18 12 0 q6 18 12 0', { fill: 'none', stroke: '#f59e0b', 'stroke-width': 2.5 }));
  c.add(rct(385, 158, 30, 12, 3, '#64748b'));
  c.add(rct(440, 362, 80, 16, 0, '#f8fafc'));
  c.add(circ(440, 370, 6, '#334155') + circ(520, 370, 6, '#334155') + lin(440, 370, 505, 340, '#0f172a', 5));
  c.callout('battery', 110, 420, 150, 300, { color: '#15803d' });
  c.callout('bulb', 400, 50, 400, 130, { color: '#a16207' });
  c.callout('switch', 400, 440, 475, 355, { color: '#0f172a' });
  c.callout('current', 690, 250, 650, 250, { color: '#854d0e' });
}

function richHeart(c: SceneCanvas): void {
  c.add(skyBackground(c, '#fff1f2', '#fef2f2'));
  const heartD = 'M400 430 C210 300 170 200 250 160 C310 130 370 170 400 215 C430 170 490 130 550 160 C630 200 590 300 400 430Z';
  c.add(pth('M360 200 C330 150 300 110 260 100', { fill: 'none', stroke: '#3b82f6', 'stroke-width': 16, 'stroke-linecap': 'round' }));
  c.add(pth('M400 215 C380 150 420 90 470 70', { fill: 'none', stroke: '#dc2626', 'stroke-width': 26, 'stroke-linecap': 'round' }));
  c.add(grp({ class: 'pulse' }, pth(heartD, { fill: grad(c, 'hrt', [[0, '#fb7185'], [1, '#b91c1c']]), filter: c.url('shadow') })
    + pth('M400 215 L400 420', { fill: 'none', stroke: '#fecdd3', 'stroke-width': 6, 'stroke-opacity': 0.7 })));
  c.add(flowDots(c, { path: 'M400 215 C380 150 420 90 470 70', n: 3, dur: 3, r: 6, fill: '#fca5a5', stroke: '#ffffff' }));
  c.add(flowDots(c, { path: 'M360 200 C330 150 300 110 260 100', n: 2, dur: 3.4, r: 6, fill: '#93c5fd', stroke: '#ffffff' }));
  c.callout('right_atrium', 110, 110, 320, 200, { color: '#1d4ed8' });
  c.callout('left_atrium', 690, 110, 480, 200, { color: '#b91c1c' });
  c.callout('right_ventricle', 110, 330, 320, 330, { color: '#1d4ed8' });
  c.callout('left_ventricle', 690, 330, 480, 330, { color: '#b91c1c' });
  c.callout('aorta', 690, 50, 409, 126, { color: '#b91c1c' });
}

function richFoodChain(c: SceneCanvas): void {
  c.add(skyBackground(c, '#fef9c3', '#dcfce7'));
  c.add(circ(60, 60, 34, grad(c, 'fsun', [[0, '#fef9c3'], [1, '#f59e0b']], true), { filter: c.url('glow') }));
  c.add(pth('M0 360 Q200 320 400 350 T800 340 V500 H0Z', { fill: '#86efac' }));
  const nodes: Array<[string, number, string, string]> = [
    ['producer', 110, '#4ade80', '#15803d'],
    ['herbivore', 290, '#a3e635', '#4d7c0f'],
    ['carnivore', 470, '#2dd4bf', '#0f766e'],
    ['predator', 650, '#fb923c', '#c2410c'],
  ];
  nodes.forEach(([key, x, light, dark], i) => {
    c.add(circ(x, 290, 56, grad(c, `n${i}`, [[0, light], [1, dark]], true), { class: 'bob', style: stagger(i, 0.2), filter: c.url('shadow') }));
    c.tag(key, x, 200, { x: x - 56, y: 234, w: 112, h: 112 });
  });
  for (let i = 0; i < nodes.length - 1; i += 1) {
    const x1 = nodes[i]![1] + 58;
    const x2 = nodes[i + 1]![1] - 58;
    c.add(lin(x1, 290, x2, 290, '#334155', 4, { class: 'flow' }));
    c.add(flowDots(c, { path: `M${x1} 290 L${x2} 290`, n: 2, dur: 2.4, r: 7, fill: '#f59e0b', glyph: 'E', textColor: '#ffffff' }));
  }
  c.tag('sun', 190, 60, { x: 156, y: 34, w: 68, h: 52 });
}

function richAtom(c: SceneCanvas): void {
  c.add(skyBackground(c, '#1e1b4b', '#0f172a'));
  const cx = 400;
  const cy = 250;
  c.add(circ(cx, cy, 60, '#f97316', { opacity: 0.25, filter: c.url('glow') }));
  const orbitPts = (deg: number): string => {
    const a = (deg * Math.PI) / 180;
    const pts: string[] = [];
    for (let k = 0; k < 48; k += 1) {
      const t = (k / 48) * TAU;
      const x = 210 * Math.cos(t);
      const y = 90 * Math.sin(t);
      pts.push(`${(cx + x * Math.cos(a) - y * Math.sin(a)).toFixed(1)} ${(cy + x * Math.sin(a) + y * Math.cos(a)).toFixed(1)}`);
    }
    return `M${pts.join('L')}Z`;
  };
  [0, 60, -60].forEach((deg, i) => {
    const d = orbitPts(deg);
    c.add(pth(d, { fill: 'none', stroke: '#a5b4fc', 'stroke-width': 2, 'stroke-opacity': 0.55 }));
    c.add(flowDots(c, { path: d, n: 2, dur: 4 + i, r: 6, fill: '#38bdf8', stroke: '#e0f2fe' }));
  });
  const particles: Array<[number, number, 'p' | 'n']> = [[-12, -10, 'n'], [12, -10, 'p'], [0, 4, 'p'], [-14, 12, 'n'], [14, 12, 'n'], [0, -22, 'p'], [-6, -2, 'n'], [8, -2, 'p']];
  for (const [dx, dy, kind] of particles) {
    const fill = kind === 'p' ? '#ef4444' : '#94a3b8';
    c.add(circ(cx + dx, cy + dy, 11, fill, { stroke: '#ffffff', 'stroke-width': 2, class: 'tw', style: `--T:${2 + Math.abs(dx) / 10}s` }));
  }
  c.callout('nucleus', 120, 100, 412, 236, { color: '#e2e8f0' });
  c.callout('proton', 690, 110, 400, 254, { color: '#e2e8f0' });
  c.callout('neutron', 120, 380, 388, 240, { color: '#e2e8f0' });
  c.callout('electron', 690, 250, 610, 250, { color: '#e2e8f0' });
  c.callout('orbit', 690, 400, 505, 432, { color: '#e2e8f0' });
}

const L = (ar: string, en: string): [string, string] => [ar, en];

/** The rich scene kits. Keywords are specific; the plain scenes win ties because they come first. */
export const RICH_SCENE_SPECS: SceneSpec[] = [
  {
    id: 'rich_cell',
    title: L('أجزاء الخلية', 'Cell parts'),
    keywords: ['أجزاء الخلية', 'مكونات الخلية', 'cell parts', 'cell organelles', 'cell diagram'],
    labels: {
      membrane: L('الغشاء الخلوي', 'Cell membrane'), cytoplasm: L('السيتوبلازم', 'Cytoplasm'), nucleus: L('النواة', 'Nucleus'),
      mitochondria: L('الميتوكوندريا', 'Mitochondria'), ribosome: L('الريبوسوم', 'Ribosome'),
    },
    build: richCell,
  },
  {
    id: 'rich_solar_system',
    title: L('النظام الشمسي', 'Solar system'),
    keywords: ['الكواكب الثمانية', 'eight planets', 'solar system model'],
    labels: {
      sun: L('الشمس', 'Sun'), mercury: L('عطارد', 'Mercury'), venus: L('الزهرة', 'Venus'), earth: L('الأرض', 'Earth'),
      mars: L('المريخ', 'Mars'), orbit: L('مدار الكوكب', 'Planet orbit'),
    },
    build: richSolarSystem,
  },
  {
    id: 'rich_water_cycle',
    title: L('دورة الماء في الطبيعة', 'The water cycle'),
    keywords: ['دورة الماء في الطبيعة', 'precipitation', 'water cycle diagram'],
    labels: {
      sun: L('الشمس', 'Sun'), evaporation: L('التبخر', 'Evaporation'), condensation: L('التكاثف', 'Condensation'),
      precipitation: L('الهطول', 'Precipitation'), runoff: L('الجريان', 'Runoff'), sea: L('البحر', 'Sea'),
    },
    build: richWaterCycle,
  },
  {
    id: 'rich_photosynthesis',
    title: L('التمثيل الضوئي', 'Photosynthesis'),
    keywords: ['التمثيل الضوئي', 'تمثيل ضوئي', 'كلوروفيل', 'chlorophyll'],
    labels: {
      sun: L('ضوء الشمس', 'Sunlight'), co2: L('ثاني أكسيد الكربون', 'Carbon dioxide'), water: L('الماء', 'Water'),
      chloroplast: L('البلاستيدة الخضراء', 'Chloroplast'), oxygen: L('الأكسجين', 'Oxygen'), glucose: L('الجلوكوز', 'Glucose'),
    },
    build: richPhotosynthesis,
  },
  {
    id: 'rich_circuit',
    title: L('دائرة كهربائية', 'Electric circuit'),
    keywords: ['دائرة كهربائية', 'دائرة كهربية', 'series circuit', 'circuit diagram'],
    labels: {
      battery: L('البطارية', 'Battery'), bulb: L('المصباح', 'Bulb'), switch: L('المفتاح', 'Switch'), current: L('التيار', 'Current'),
    },
    build: richCircuit,
  },
  {
    id: 'rich_heart',
    title: L('تشريح القلب', 'Heart anatomy'),
    keywords: ['تشريح القلب', 'حجرات القلب', 'الأذين', 'البطين', 'atrium', 'ventricle', 'heart chambers'],
    labels: {
      right_atrium: L('الأذين الأيمن', 'Right atrium'), left_atrium: L('الأذين الأيسر', 'Left atrium'),
      right_ventricle: L('البطين الأيمن', 'Right ventricle'), left_ventricle: L('البطين الأيسر', 'Left ventricle'),
      aorta: L('الأورطي', 'Aorta'),
    },
    build: richHeart,
  },
  {
    id: 'rich_food_chain',
    title: L('السلسلة الغذائية', 'Food chain'),
    keywords: ['السلسلة الغذائية', 'سلسلة غذائية', 'food web', 'trophic levels'],
    labels: {
      sun: L('الشمس', 'Sun'), producer: L('منتج', 'Producer'), herbivore: L('آكل أعشاب', 'Herbivore'),
      carnivore: L('آكل لحوم', 'Carnivore'), predator: L('مفترس قمة', 'Top predator'),
    },
    build: richFoodChain,
  },
  {
    id: 'rich_atom',
    title: L('تركيب الذرة', 'Atom structure'),
    keywords: ['تركيب الذرة', 'نموذج الذرة', 'atomic structure', 'proton', 'neutron'],
    labels: {
      nucleus: L('النواة', 'Nucleus'), proton: L('البروتون (+)', 'Proton (+)'), neutron: L('النيوترون', 'Neutron'),
      electron: L('الإلكترون (-)', 'Electron (-)'), orbit: L('مدار', 'Orbit'),
    },
    build: richAtom,
  },
];

export const RICH_SCENE_IDS = RICH_SCENE_SPECS.map((s) => s.id);
export const RICH_CANVAS_SIZE: Box = { x: 0, y: 0, w: SCENE_W, h: SCENE_H };
