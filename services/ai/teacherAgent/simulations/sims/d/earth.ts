import { fitLabel } from './layout';
import type { DrawCtx, Params, SimModel, SimModule } from '../../types';
import { K, arrow, box, card, clamp, dot, fmt, label, legend, meter, ro, seg, tr } from './kit';
import { num } from '../util';

// Earth and space: seasons, Moon phases, day and night, plate tectonics, rock cycle, water cycle,
// and the greenhouse effect. Simplified models, labelled as such where it matters.

const DEG = Math.PI / 180;

/* ---------- seasons ---------- */
interface SE extends SimModel {
  t: number;
  day0: number;
  speed: number;
}

/** Sun declination (simplified sine model) and what it means for one latitude. */
function seasonState(day: number, tilt: number, lat: number): { dec: number; alt: number; hours: number } {
  const dec = tilt * Math.sin((2 * Math.PI * (day - 81)) / 365);
  const alt = 90 - Math.abs(lat - dec);
  const c = -Math.tan(lat * DEG) * Math.tan(dec * DEG);
  const hours = c >= 1 ? 0 : c <= -1 ? 24 : (24 * Math.acos(c)) / Math.PI;
  return { dec, alt, hours };
}

function seDay(m: SE): number {
  return (((m.day0 + m.t * m.speed) % 365) + 365) % 365;
}

function seCreate(p: Params): SimModel {
  const tilt = clamp(num(p, 'tilt', 23.4), 0, 45);
  const lat = clamp(num(p, 'latitude', 30), -66, 66);
  const m: SE = {
    t: 0,
    day0: clamp(num(p, 'day', 172), 0, 365),
    speed: clamp(num(p, 'speed', 10), 0, 60),
    step(dt: number) {
      m.t += clamp(dt, 0, 0.1);
    },
    readouts() {
      const day = seDay(m);
      const s = seasonState(day, tilt, lat);
      return [
        ro('dec', 'ميل الشمس عن خط الاستواء', 'Sun declination', s.dec, '°', 1),
        ro('alt', 'ارتفاع الشمس عند الظهر', 'Noon sun altitude', s.alt, '°', 1),
        ro('hours', 'ساعات النهار', 'Hours of daylight', s.hours, 'h', 1),
        ro('day', 'اليوم في السنة', 'Day of the year', Math.round(day), '', 0),
      ];
    },
  };
  return m;
}

function seDraw(d: DrawCtx, model: SimModel, prm: Params): void {
  const m = model as SE;
  const { ctx, w, h } = d;
  card(d, tr(d, 'الفصول وميل محور الأرض', "Seasons and Earth's tilt"));
  const tilt = clamp(num(prm, 'tilt', 23.4), 0, 45);
  const lat = clamp(num(prm, 'latitude', 30), -66, 66);
  const day = seDay(m);
  const s = seasonState(day, tilt, lat);
  const cx = w * 0.6;
  const cy = h * 0.46;
  const R = Math.min(w * 0.2, h * 0.3);
  for (const k of [-0.8, -0.4, 0, 0.4, 0.8]) seg(ctx, [[w * 0.18, cy + k * R * 1.2], [cx - R * 0.95, cy + k * R * 1.2]], K.amber, 2);
  dot(ctx, w * 0.12, cy, 16, K.amber);
  fitLabel(ctx, tr(d, 'الشمس', 'Sun'), w * 0.12 - 40, w * 0.12 + 40, cy + 32, { size: 12, color: K.sub, align: 'center' });
  // Earth: sunlit half on the left, night on the right.
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = '#1e3a8a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, R, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.fillStyle = '#93c5fd';
  ctx.fill();
  // Axis tilt relative to the sun's rays equals the declination.
  const dr = s.dec * DEG;
  const ux = -Math.sin(dr);
  const uy = -Math.cos(dr);
  seg(ctx, [[cx - ux * R * 1.3, cy - uy * R * 1.3], [cx + ux * R * 1.3, cy + uy * R * 1.3]], K.ink, 2, [5, 4]);
  const lr = lat * DEG;
  const ex = -Math.cos(dr);
  const ey = Math.sin(dr);
  const px = cx + R * (Math.cos(lr) * ex + Math.sin(lr) * ux);
  const py = cy + R * (Math.cos(lr) * ey + Math.sin(lr) * uy);
  dot(ctx, px, py, 6, K.red, '#ffffff');
  fitLabel(ctx, tr(d, `المكان (${fmt(lat, 0)}°)`, `Place (${fmt(lat, 0)}°)`), px < cx ? 4 : px + 10, px < cx ? px - 10 : w - 4, py - 10, { size: 11, weight: 700, color: K.red, align: px < cx ? 'right' : 'left' });
  fitLabel(ctx, tr(d, 'القطب الشمالي', 'North pole'), cx + ux * R * 1.35 - 60, cx + ux * R * 1.35 + 60, cy + uy * R * 1.35 - 6, { size: 11, color: K.sub, align: 'center' });
  meter(ctx, w * 0.1, h - 52, w * 0.8, 12, s.hours / 24, K.amber);
  fitLabel(ctx, tr(d, `ساعات النهار: ${fmt(s.hours, 1)}`, `Hours of daylight: ${fmt(s.hours, 1)}`), 8, w - 8, h - 64, { size: 12, color: K.sub, align: 'center' });
  fitLabel(ctx, tr(d, `اليوم ${Math.round(day)} من السنة. الفصل يتغير مع ميل المحور`, `Day ${Math.round(day)} of the year. The season changes with the tilt`), 8, w - 8, h - 20, { size: 11, color: K.sub, align: 'center' });
}

export const seasons = {
  animated: true,
  create: seCreate,
  draw: seDraw,
} satisfies SimModule;

/* ---------- Moon phases ---------- */
const LUNAR = 29.53;
const MOON_AR = ['محاق', 'هلال متزايد', 'التربيع الأول', 'أحدب متزايد', 'بدر', 'أحدب متناقص', 'التربيع الأخير', 'هلال متناقص'];
const MOON_EN = ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];

interface MP extends SimModel {
  t: number;
  age0: number;
  speed: number;
}

function mpAge(m: MP): number {
  return (((m.age0 + m.t * m.speed) % LUNAR) + LUNAR) % LUNAR;
}

function mpPhase(age: number): number {
  return ((Math.round(age / (LUNAR / 8)) % 8) + 8) % 8;
}

function mpCreate(p: Params): SimModel {
  const m: MP = {
    t: 0,
    age0: clamp(num(p, 'age', 7), 0, LUNAR),
    speed: clamp(num(p, 'speed', 0.5), 0, 3),
    step(dt: number) {
      m.t += clamp(dt, 0, 0.1);
    },
    readouts() {
      const age = mpAge(m);
      const theta = (2 * Math.PI * age) / LUNAR;
      return [
        ro('age', 'عمر القمر (يوم)', 'Moon age (days)', age, 'day', 1),
        ro('ill', 'نسبة الإضاءة', 'Illuminated share', ((1 - Math.cos(theta)) / 2) * 100, '%', 0),
        ro('ph', 'رقم الطور (من 1 إلى 8)', 'Phase number (1 to 8)', mpPhase(age) + 1, '', 0),
      ];
    },
  };
  return m;
}

function mpDraw(d: DrawCtx, model: SimModel): void {
  const m = model as MP;
  const { ctx, w, h } = d;
  card(d, tr(d, 'أطوار القمر', 'Phases of the Moon'));
  const age = mpAge(m);
  const theta = (2 * Math.PI * age) / LUNAR;
  const c = Math.cos(theta);
  const ill = (1 - c) / 2;
  const idx = mpPhase(age);
  const cx = w / 2;
  const cy = h * 0.46;
  const R = Math.min(w * 0.22, h * 0.3);
  const lit = '#fde68a';
  const dark = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = dark;
  ctx.fill();
  // Sunlit side is the right half. The terminator ellipse trims it (waxing) or adds to it (waning).
  ctx.beginPath();
  ctx.arc(cx, cy, R, -Math.PI / 2, Math.PI / 2);
  ctx.fillStyle = lit;
  ctx.fill();
  if (c > 0) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, R * c, R, 0, -Math.PI / 2, Math.PI / 2);
    ctx.fillStyle = dark;
    ctx.fill();
  } else if (c < 0) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, R * -c, R, 0, Math.PI / 2, (3 * Math.PI) / 2);
    ctx.fillStyle = lit;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.strokeStyle = K.sub;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  dot(ctx, w * 0.88, h * 0.18, 10, K.amber);
  label(ctx, tr(d, 'الشمس', 'Sun'), w * 0.88, h * 0.18 + 24, { size: 11, color: K.sub, align: 'center' });
  label(ctx, tr(d, MOON_AR[idx] ?? '', MOON_EN[idx] ?? ''), w / 2, h - 50, { size: 15, weight: 800, align: 'center' });
  label(ctx, tr(d, `نسبة الإضاءة ${fmt(ill * 100, 0)}%  ·  عمر القمر ${fmt(age, 1)} يوم`, `Lit ${fmt(ill * 100, 0)}%  ·  Moon age ${fmt(age, 1)} days`), w / 2, h - 26, { size: 12, color: K.sub, align: 'center' });
}

export const moonPhases = {
  animated: true,
  create: mpCreate,
  draw: mpDraw,
} satisfies SimModule;

/* ---------- day and night zones ---------- */
/** Longitude under the Sun at a given UTC hour (equinox approximation, Sun on the equator). */
function subsolarLon(utc: number): number {
  const l = (12 - utc) * 15;
  return ((((l + 180) % 360) + 360) % 360) - 180;
}

function sunAltitude(lat: number, lon: number, utc: number): number {
  const H = (lon - subsolarLon(utc)) * DEG;
  return Math.asin(clamp(Math.cos(lat * DEG) * Math.cos(H), -1, 1)) / DEG;
}

function dnCreate(p: Params): SimModel {
  const utc = clamp(num(p, 'utc', 12), 0, 24);
  const lon = clamp(num(p, 'lon', 31), -180, 180);
  const lat = clamp(num(p, 'lat', 30), -60, 60);
  return {
    step() {},
    readouts() {
      const local = ((((utc + lon / 15) % 24) + 24) % 24);
      const alt = sunAltitude(lat, lon, utc);
      return [
        ro('local', 'الوقت المحلي للمكان', 'Local solar time at the place', local, 'h', 1),
        ro('alt', 'ارتفاع الشمس فوق المكان', 'Sun altitude over the place', alt, '°', 0),
        ro('up', 'الشمس فوق المكان؟ (1 = نعم)', 'Sun above the place? (1 = yes)', alt > 0 ? 1 : 0, '', 0),
      ];
    },
  };
}

function dnDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'النهار والليل حول الكرة الأرضية', 'Day and night around the world'));
  const utc = clamp(num(prm, 'utc', 12), 0, 24);
  const lon = clamp(num(prm, 'lon', 31), -180, 180);
  const lat = clamp(num(prm, 'lat', 30), -60, 60);
  const x0 = 24;
  const y0 = 60;
  const mw = w - 48;
  const mh = h - 130;
  const cols = 24;
  const rows = 12;
  const cw = mw / cols;
  const ch = mh / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const latc = 82.5 - r * 15;
      const lonc = -172.5 + c * 15;
      const alt = sunAltitude(latc, lonc, utc);
      ctx.fillStyle = alt > 0 ? `rgba(251,191,36,${(0.12 + 0.7 * Math.sin(alt * DEG)).toFixed(3)})` : 'rgba(30,58,138,0.55)';
      ctx.fillRect(x0 + c * cw, y0 + r * ch, cw + 0.5, ch + 0.5);
    }
  }
  seg(ctx, [[x0, y0], [x0 + mw, y0], [x0 + mw, y0 + mh], [x0, y0 + mh], [x0, y0]], K.ink, 1.2);
  seg(ctx, [[x0 + mw / 2, y0], [x0 + mw / 2, y0 + mh]], K.faint, 1, [3, 3]);
  seg(ctx, [[x0, y0 + mh / 2], [x0 + mw, y0 + mh / 2]], K.faint, 1, [3, 3]);
  const sx = x0 + ((subsolarLon(utc) + 180) / 360) * mw;
  const sy = y0 + mh / 2;
  dot(ctx, sx, sy, 8, K.amber, '#ffffff');
  label(ctx, tr(d, 'الشمس هنا (ظهر)', 'Sun overhead here'), sx, sy - 14, { size: 11, weight: 700, align: 'center' });
  const px = x0 + ((lon + 180) / 360) * mw;
  const py = y0 + ((90 - lat) / 180) * mh;
  dot(ctx, px, py, 6, K.red, '#ffffff');
  label(ctx, tr(d, 'المكان الذي تختاره', 'Chosen place'), px, py - 12, { size: 11, weight: 700, color: K.red, align: 'center' });
  legend(ctx, x0 + 10, h - 40, 'rgba(251,191,36,0.9)', tr(d, 'نهار', 'Day'));
  legend(ctx, x0 + 120, h - 40, 'rgba(30,58,138,0.8)', tr(d, 'ليل', 'Night'));
  label(ctx, tr(d, 'تقريب: الشمس على خط الاستواء (وقت الاعتدال)', 'Approximation: the Sun is over the equator (equinox)'), w / 2, h - 18, { size: 11, color: K.sub, align: 'center' });
}

export const dayNightZones = {
  animated: false,
  create: dnCreate,
  draw: dnDraw,
} satisfies SimModule;

/* ---------- plate tectonics ---------- */
interface PT extends SimModel {
  t: number;
}

function ptParams(p: Params) {
  return {
    boundary: Math.round(clamp(num(p, 'boundary', 0), 0, 2)),
    speed: clamp(num(p, 'speed', 5), 1, 10),
  };
}

function ptCreate(p: Params): SimModel {
  const q = ptParams(p);
  const m: PT = {
    t: 0,
    step(dt: number) {
      // Simulated time in millions of years: 0.2 Myr per real second.
      m.t += clamp(dt, 0, 0.1) * 0.2;
    },
    readouts() {
      const disp = q.speed * 10 * m.t;
      return [
        ro('t', 'الزمن (مليون سنة)', 'Time (million years)', m.t, 'Myr', 1),
        ro('move', 'حركة كل صفيحة منذ البداية', 'Movement of each plate so far', disp, 'km', 1),
        ro('sep', 'الفرق الكلي بين الصفيحتين', 'Total change between the two plates', 2 * disp, 'km', 1),
      ];
    },
  };
  return m;
}

function ptDraw(d: DrawCtx, model: SimModel, prm: Params): void {
  const m = model as PT;
  const { ctx, w, h } = d;
  card(d, tr(d, 'حدود الصفائح التكتونية', 'Tectonic plate boundaries'));
  const q = ptParams(prm);
  const disp = q.speed * 10 * m.t;
  const off = Math.min(w * 0.08, disp * 0.8);
  const pw = w * 0.3;
  const ph = h * 0.3;
  const py = h * 0.42;
  const lx = w * 0.1;
  const rx = w * 0.6;
  const plateFill = '#d6d3d1';
  const plateStroke = '#57534e';
  const plate = (x: number, y: number, name: string) => {
    box(ctx, x, y, pw, ph, 6, plateFill, plateStroke);
    label(ctx, name, x + pw / 2, y + ph / 2, { size: 13, weight: 700, align: 'center' });
  };
  if (q.boundary === 0) {
    // Divergent: plates pull apart, magma rises in the gap.
    const gapL = lx + pw - off;
    const gapR = rx + off;
    ctx.fillStyle = '#fca5a5';
    ctx.beginPath();
    ctx.moveTo(gapL, py + ph);
    ctx.lineTo(gapL, py + ph * 0.5);
    ctx.lineTo((gapL + gapR) / 2, py + ph * 0.15);
    ctx.lineTo(gapR, py + ph * 0.5);
    ctx.lineTo(gapR, py + ph);
    ctx.closePath();
    ctx.fill();
    plate(lx - off, py, tr(d, 'صفيحة A', 'Plate A'));
    plate(rx + off, py, tr(d, 'صفيحة B', 'Plate B'));
    label(ctx, tr(d, 'صخور منصهرة تصعد', 'Magma rising'), (gapL + gapR) / 2, py + ph * 0.7, { size: 11, weight: 700, color: K.red, align: 'center' });
  } else if (q.boundary === 1) {
    // Convergent: the plates meet; the denser one dives under, and a mountain range grows.
    const mid = w / 2;
    plate(lx + off, py, tr(d, 'صفيحة A', 'Plate A'));
    plate(rx - off, py, tr(d, 'صفيحة B', 'Plate B'));
    ctx.fillStyle = '#a8a29e';
    ctx.beginPath();
    ctx.moveTo(mid - w * 0.12, py);
    ctx.lineTo(mid, py - ph * 0.35 - off * 0.5);
    ctx.lineTo(mid + w * 0.12, py);
    ctx.closePath();
    ctx.fill();
    label(ctx, tr(d, 'جبال تتكون عند التصادم', 'Mountains form at the collision'), mid, py - ph * 0.45 - off * 0.5, { size: 11, weight: 700, align: 'center' });
  } else {
    // Transform: plates slide past each other sideways.
    plate(lx, py - off * 0.5, tr(d, 'صفيحة A', 'Plate A'));
    plate(rx, py + off * 0.5, tr(d, 'صفيحة B', 'Plate B'));
    seg(ctx, [[lx + pw, py - off * 0.5 + ph / 2], [rx, py + off * 0.5 + ph / 2]], K.red, 2, [4, 4]);
  }
  const text = [
    tr(d, 'تباعد: صفيحتان تبتعدان وتتكون قشرة جديدة', 'Divergent: plates pull apart and new crust forms'),
    tr(d, 'تصادم: صفيحة تغوص تحت الأخرى وتتكون جبال', 'Convergent: one plate dives under the other and mountains form'),
    tr(d, 'انزلاق: صفيحتان تنزلقان بجانب بعضهما', 'Transform: plates slide past each other'),
  ];
  label(ctx, text[q.boundary] ?? '', w / 2, h - 22, { size: 12, color: K.sub, align: 'center' });
  arrow(ctx, w * 0.1, h * 0.25, w * 0.1 + 40, h * 0.25, K.faint, 2);
  label(ctx, tr(d, `الحركة: ${fmt(q.speed, 0)} سم في السنة لكل صفيحة`, `Motion: ${fmt(q.speed, 0)} cm per year per plate`), w / 2, h * 0.2, { size: 12, weight: 700, align: 'center' });
}

export const plateTectonics = {
  animated: true,
  create: ptCreate,
  draw: ptDraw,
} satisfies SimModule;

/* ---------- rock cycle ---------- */
const ROCK_AR = ['المصهور (الماغما)', 'صخور نارية', 'صخور رسوبية', 'صخور متحولة'];
const ROCK_EN = ['Magma', 'Igneous rock', 'Sedimentary rock', 'Metamorphic rock'];
const ROCK_EDGE_AR = ['تبرد وتتصلب', 'تتعرى وتترسب', 'تُدفن وتتحول بالحرارة والضغط', 'تنصهر مرة أخرى'];
const ROCK_EDGE_EN = ['Cools and hardens', 'Weathers and settles', 'Buried, heated, squeezed', 'Melts again'];

interface RC extends SimModel {
  t: number;
  speed: number;
}

function rcCreate(p: Params): SimModel {
  const m: RC = {
    t: 0,
    speed: clamp(num(p, 'speed', 1), 0.5, 4),
    step(dt: number) {
      m.t += clamp(dt, 0, 0.1) * m.speed;
    },
    readouts() {
      const stage = Math.floor(m.t) % 4;
      return [
        ro('stage', 'المرحلة الحالية (1 إلى 4)', 'Current stage (1 to 4)', stage + 1, '', 0),
        ro('cycles', 'عدد الدورات المكتملة', 'Full cycles completed', Math.floor(m.t / 4), '', 0),
      ];
    },
  };
  return m;
}

function rcDraw(d: DrawCtx, model: SimModel): void {
  const m = model as RC;
  const { ctx, w, h } = d;
  card(d, tr(d, 'دورة الصخور', 'The rock cycle'));
  const cx = w / 2;
  const cy = h * 0.52;
  const rx = w * 0.3;
  const ry = h * 0.28;
  const pos: [number, number][] = [0, 1, 2, 3].map((i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 2;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
  const bw = w * 0.24;
  const bh = 38;
  const edge = Math.floor(m.t) % 4;
  const frac = m.t - Math.floor(m.t);
  for (let i = 0; i < 4; i++) {
    const a = pos[i] ?? [cx, cy];
    const b = pos[(i + 1) % 4] ?? [cx, cy];
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const lx = cx + (mx - cx) * 1.45;
    const ly = cy + (my - cy) * 1.45;
    const active = i === edge;
    arrow(ctx, a[0], a[1], b[0], b[1], active ? K.red : K.faint, active ? 3 : 2);
    label(ctx, tr(d, ROCK_EDGE_AR[i] ?? '', ROCK_EDGE_EN[i] ?? ''), lx, ly, { size: 11, color: active ? K.red : K.sub, weight: active ? 800 : 600, align: 'center' });
  }
  for (let i = 0; i < 4; i++) {
    const p = pos[i] ?? [cx, cy];
    box(ctx, p[0] - bw / 2, p[1] - bh / 2, bw, bh, 10, i === 0 ? '#fecaca' : '#e0f2fe', K.sub);
    label(ctx, tr(d, ROCK_AR[i] ?? '', ROCK_EN[i] ?? ''), p[0], p[1], { size: 12, weight: 700, align: 'center' });
  }
  const a = pos[edge] ?? [cx, cy];
  const b = pos[(edge + 1) % 4] ?? [cx, cy];
  dot(ctx, a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, 7, K.violet, '#ffffff');
  label(ctx, tr(d, 'الكرة الصغيرة تمثل قطعة من الصخر تنتقل بين الأنواع', 'The small ball is a piece of rock moving between types'), w / 2, h - 18, { size: 11, color: K.sub, align: 'center' });
}

export const rockCycle = {
  animated: true,
  create: rcCreate,
  draw: rcDraw,
} satisfies SimModule;

/* ---------- water cycle (box model) ---------- */
interface WC extends SimModel {
  t: number;
  O: number;
  V: number;
  L: number;
  R: number;
  sun: number;
  speed: number;
}

function wcCreate(p: Params): SimModel {
  const m: WC = {
    t: 0,
    O: 1000,
    V: 20,
    L: 200,
    R: 10,
    sun: clamp(num(p, 'sun', 70), 0, 100),
    speed: clamp(num(p, 'speed', 5), 1, 20),
    step(dt: number) {
      // Fluxes are per day; the simulated day count grows with speed.
      let left = clamp(dt, 0, 0.1) * m.speed;
      while (left > 1e-9) {
        const h = Math.min(left, 0.05);
        const evap = (m.sun / 100) * 0.02 * m.O;
        const rain = 0.15 * m.V;
        const runoff = 0.05 * m.L;
        const riverOut = 0.1 * m.R;
        m.O += h * (-evap + 0.4 * rain + riverOut);
        m.V += h * (evap - rain);
        m.L += h * (0.6 * rain - runoff);
        m.R += h * (runoff - riverOut);
        m.t += h;
        left -= h;
      }
    },
    readouts() {
      const T = m.O + m.V + m.L + m.R;
      return [
        ro('ocean', 'الماء في المحيطات', 'Water in oceans', (m.O / T) * 100, '%', 1),
        ro('vapor', 'بخار الماء في الجو', 'Water vapour in the air', (m.V / T) * 100, '%', 2),
        ro('land', 'الماء على اليابس والأنهار', 'Water on land and rivers', ((m.L + m.R) / T) * 100, '%', 1),
        ro('evap', 'التبخر في اليوم (وحدة)', 'Evaporation per day (units)', (m.sun / 100) * 0.02 * m.O, '', 1),
      ];
    },
  };
  return m;
}

function wcDraw(d: DrawCtx, model: SimModel): void {
  const m = model as WC;
  const { ctx, w, h } = d;
  card(d, tr(d, 'دورة الماء', 'The water cycle'));
  const T = m.O + m.V + m.L + m.R;
  const node = (x: number, y: number, name: string, value: number) => {
    box(ctx, x - w * 0.11, y - h * 0.07, w * 0.22, h * 0.14, 10, '#e0f2fe', K.blue);
    label(ctx, `${name}`, x, y - 6, { size: 12, weight: 700, align: 'center' });
    label(ctx, `${fmt((value / T) * 100, 1)}%`, x, y + 12, { size: 11, color: K.sub, align: 'center' });
  };
  const P = {
    O: [w * 0.18, h * 0.72],
    V: [w * 0.5, h * 0.22],
    L: [w * 0.82, h * 0.72],
    R: [w * 0.5, h * 0.72],
  };
  const flow = (a: number[], b: number[], color: string, text: string, k: number) => {
    arrow(ctx, a[0] ?? 0, a[1] ?? 0, b[0] ?? 0, b[1] ?? 0, color, 2.5);
    const f = (m.t * 0.5 + k * 0.25) % 1;
    dot(ctx, (a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * f, (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * f, 4, color, '#ffffff');
    label(ctx, text, ((a[0] ?? 0) + (b[0] ?? 0)) / 2, ((a[1] ?? 0) + (b[1] ?? 0)) / 2 - 8, { size: 10, color: K.sub, align: 'center' });
  };
  const evap = (m.sun / 100) * 0.02 * m.O;
  const rain = 0.15 * m.V;
  flow(P.O ?? [0, 0], P.V ?? [0, 0], K.blue, tr(d, 'تبخر', 'evaporation'), 0);
  flow(P.V ?? [0, 0], P.L ?? [0, 0], K.green, tr(d, 'مطر', 'rain'), 1);
  flow(P.V ?? [0, 0], P.O ?? [0, 0], K.green, tr(d, 'مطر', 'rain'), 2);
  flow(P.L ?? [0, 0], P.R ?? [0, 0], K.amber, tr(d, 'جريان', 'runoff'), 3);
  flow(P.R ?? [0, 0], P.O ?? [0, 0], K.amber, tr(d, 'نهر يصب', 'river flow'), 4);
  node(P.V[0] ?? 0, P.V[1] ?? 0, tr(d, 'البخار', 'Vapour'), m.V);
  node(P.O[0] ?? 0, P.O[1] ?? 0, tr(d, 'المحيطات', 'Oceans'), m.O);
  node(P.L[0] ?? 0, P.L[1] ?? 0, tr(d, 'اليابس', 'Land'), m.L);
  node(P.R[0] ?? 0, P.R[1] ?? 0, tr(d, 'الأنهار', 'Rivers'), m.R);
  label(ctx, tr(d, `التبخر ${fmt(evap, 1)} والمطر ${fmt(rain, 1)} وحدة في اليوم`, `Evaporation ${fmt(evap, 1)} and rain ${fmt(rain, 1)} units per day`), w / 2, h - 16, { size: 11, color: K.sub, align: 'center' });
}

export const waterCycle = {
  animated: true,
  create: wcCreate,
  draw: wcDraw,
} satisfies SimModule;

/* ---------- greenhouse effect (energy balance) ---------- */
const SIGMA = 5.67e-8;

function ghParams(p: Params) {
  return {
    albedo: clamp(num(p, 'albedo', 0.3), 0, 0.6),
    layers: Math.round(clamp(num(p, 'layers', 1), 0, 3)),
    solar: clamp(num(p, 'solar', 1361), 1000, 1600),
  };
}

/** Surface temperature without and with n simple absorbing layers (simplified model). */
function ghTemps(q: ReturnType<typeof ghParams>): { Te: number; Ts: number } {
  const Te = Math.pow((q.solar * (1 - q.albedo)) / 4 / SIGMA, 0.25);
  const Ts = Te * Math.pow(q.layers + 1, 0.25);
  return { Te, Ts };
}

function ghCreate(p: Params): SimModel {
  const q = ghParams(p);
  return {
    step() {},
    readouts() {
      const { Te, Ts } = ghTemps(q);
      return [
        ro('Te', 'حرارة الأرض بدون غلاف جوي', 'Earth temperature with no air layers', Te, 'K', 0),
        ro('Ts', 'حرارة السطح مع الغلاف الجوي', 'Surface temperature with the air layers', Ts, 'K', 0),
        ro('Tc', 'حرارة السطح بالدرجة المئوية', 'Surface temperature in °C', Ts - 273.15, '°C', 0),
        ro('warm', 'الاحتباس الحراري (الفرق)', 'Extra warming from the layers', Ts - Te, 'K', 0),
      ];
    },
  };
}

function ghDraw(d: DrawCtx, _model: SimModel, prm: Params): void {
  const { ctx, w, h } = d;
  card(d, tr(d, 'تأثير الاحتباس الحراري (نموذج مبسط)', 'Greenhouse effect (simplified model)'));
  const q = ghParams(prm);
  const { Te, Ts } = ghTemps(q);
  const cx = w * 0.62;
  const cy = h * 0.55;
  const R = Math.min(w * 0.17, h * 0.25);
  for (let i = 0; i < q.layers; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * (1.14 + 0.13 * i), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(100,116,139,0.35)';
    ctx.lineWidth = 9;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fillStyle = '#bfdbfe';
  ctx.fill();
  ctx.strokeStyle = K.blue;
  ctx.lineWidth = 2;
  ctx.stroke();
  dot(ctx, w * 0.12, h * 0.25, 14, K.amber);
  arrow(ctx, w * 0.2, h * 0.3, cx - R * 0.7, cy - R * 0.7, K.amber, 3);
  for (const k of [0.2, 0.5]) arrow(ctx, cx + R * k, cy - R * 0.95, cx + R * (k + 0.2), cy - R * 1.5, K.red, 2);
  label(ctx, tr(d, `طبقات تحبس الحرارة: ${q.layers}`, `Heat-trapping layers: ${q.layers}`), cx, cy + R + 36, { size: 12, weight: 700, align: 'center' });
  label(ctx, tr(d, `بدون الغلاف: ${fmt(Te, 0)} K`, `Without air layers: ${fmt(Te, 0)} K`), w * 0.1, h - 60, { size: 12, color: K.sub, align: 'left' });
  label(ctx, tr(d, `مع الغلاف: ${fmt(Ts, 0)} K`, `With air layers: ${fmt(Ts, 0)} K`), w * 0.1, h - 42, { size: 12, weight: 700, color: K.red, align: 'left' });
  label(ctx, tr(d, 'الضوء الداخل أقوى من الأشعة المرتدة إلى الفضاء', 'Sunlight comes in; infrared goes back out through the layers'), w / 2, h - 16, { size: 11, color: K.sub, align: 'center' });
  legend(ctx, w * 0.1, h * 0.28, K.amber, tr(d, 'ضوء الشمس', 'Sunlight'));
}

export const greenhouseEffect = {
  animated: false,
  create: ghCreate,
  draw: ghDraw,
} satisfies SimModule;
