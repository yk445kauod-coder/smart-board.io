/**
 * Named presets. Each one returns a raw spec that goes through the same
 * normalizer as a model's own spec, so a preset can never bypass the limits.
 * Coordinates assume the default 1280 x 720 stage; x and y are centres.
 */

type Raw = Record<string, unknown>;
type Params = Record<string, unknown>;

const ACCENT = '#2563eb';
const str = (v: unknown, def: string): string => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : def);
const list = (v: unknown, def: string[], max: number): string[] => {
  const out = Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x.trim().slice(0, 120) : '')).filter(Boolean) : [];
  return (out.length ? out : def).slice(0, max);
};
const num = (v: unknown, def: number, lo: number, hi: number): number => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
};
const doc = (title: string, layers: Raw[]): Raw => ({ w: 1280, h: 720, title, layers });

function introTitle(p: Params): Raw {
  const title = str(p.title, 'عنوان الدرس');
  return doc(title, [
    { id: 'band', kind: 'shape', shape: 'rect', at: 0, dur: 700, x: 640, y: 330, w: 1280, h: 170, color: str(p.color, ACCENT) },
    { id: 'title', kind: 'text', text: title, x: 640, y: 330, size: 84, reveal: 'slide', at: 300, dur: 800, stagger: 90, color: '#ffffff' },
    { id: 'sub', kind: 'text', text: str(p.subtitle, 'مقدمة سريعة'), x: 640, y: 460, size: 36, reveal: 'fade', at: 1100, dur: 600, color: '#334155' },
    { id: 'ul', kind: 'draw', d: 'M 380 500 Q 640 522 900 500', width: 6, at: 1000, dur: 700, color: str(p.color, ACCENT) },
  ]);
}

function conceptReveal(p: Params): Raw {
  return doc(str(p.concept, 'المفهوم'), [
    { id: 'halo', kind: 'glow', x: 640, y: 300, r: 240, at: 0, dur: 1400, pulses: 1, color: '#93c5fd' },
    { id: 'concept', kind: 'text', text: str(p.concept, 'المفهوم'), x: 640, y: 290, size: 84, reveal: 'scale', at: 200, dur: 700, color: '#1e3a8a' },
    { id: 'line', kind: 'draw', d: 'M 420 345 Q 640 365 860 345', width: 6, at: 700, dur: 600, color: ACCENT },
    { id: 'def', kind: 'text', text: str(p.definition, 'شرح مختصر للمفهوم'), x: 640, y: 440, size: 34, reveal: 'blur', at: 1000, dur: 900, stagger: 60, color: '#334155' },
    { id: 'down', kind: 'arrow', x: 640, y: 500, x2: 640, y2: 600, at: 1500, dur: 500, color: '#64748b', width: 5 },
  ]);
}

function processSteps(p: Params): Raw {
  const steps = list(p.steps, ['الخطوة الأولى', 'الخطوة الثانية', 'الخطوة الثالثة'], 6);
  const n = steps.length;
  const gap = 40;
  const cardW = Math.min(220, Math.floor((960 - (n - 1) * gap) / n));
  const small = cardW < 170;
  const xs = steps.map((_, i) => 160 + cardW / 2 + i * (cardW + gap));
  const layers: Raw[] = [
    { id: 'flow', kind: 'particles', mode: 'flow', d: 'M 160 340 L 1120 340', count: 14, size: 5, speed: 0.2, at: 0, dur: 3000, color: '#f59e0b' },
  ];
  steps.forEach((label, i) => {
    const x = xs[i] ?? 640;
    layers.push({ id: `card${i}`, kind: 'shape', shape: 'pill', x, y: 340, w: cardW, h: 120, at: 200 + i * 700, dur: 500, color: ACCENT });
    layers.push({ id: `step${i}`, kind: 'text', text: label, x, y: 340, size: small ? 22 : 30, reveal: 'slide', at: 320 + i * 700, dur: 500, stagger: 40, color: '#ffffff' });
    const next = xs[i + 1];
    if (next !== undefined) {
      layers.push({ id: `arr${i}`, kind: 'arrow', x: x + cardW / 2 + 6, y: 340, x2: next - cardW / 2 - 6, y2: 340, at: 560 + i * 700, dur: 400, color: '#64748b', width: 5 });
    }
  });
  return doc(str(p.title, 'خطوات العمل'), layers);
}

function compareWipe(p: Params): Raw {
  return doc(str(p.title, 'مقارنة'), [
    { id: 'left', kind: 'shape', shape: 'rect', x: 320, y: 350, w: 560, h: 360, at: 0, dur: 500, color: '#fee2e2' },
    { id: 'right', kind: 'wipe', x: 960, y: 350, w: 560, h: 360, at: 1200, dur: 900, color: '#dcfce7' },
    { id: 'divider', kind: 'draw', d: 'M 640 180 L 640 560', width: 4, at: 600, dur: 600, color: '#334155' },
    { id: 'leftTitle', kind: 'text', text: str(p.leftTitle, 'الوضع الأول'), x: 320, y: 250, size: 40, reveal: 'slide', at: 0, dur: 600, color: '#991b1b' },
    { id: 'rightTitle', kind: 'text', text: str(p.rightTitle, 'الوضع الثاني'), x: 960, y: 250, size: 40, reveal: 'slide', at: 1500, dur: 600, color: '#166534' },
    { id: 'leftBody', kind: 'text', text: str(p.left, 'الخصائص الأولى'), x: 320, y: 380, size: 30, reveal: 'fade', at: 500, dur: 600, color: '#1f2937' },
    { id: 'rightBody', kind: 'text', text: str(p.right, 'الخصائص الثانية'), x: 960, y: 380, size: 30, reveal: 'fade', at: 2000, dur: 600, color: '#1f2937' },
  ]);
}

function equationTransform(p: Params): Raw {
  const x = str(p.x, 'x');
  const term = str(p.term, '+ 5');
  const rhs = str(p.rhs, '12');
  const flipped = term.startsWith('+')
    ? `− ${term.slice(1).trim()}`
    : `+ ${term.replace(/^[-−]\s*/, '')}`;
  return doc('معادلة', [
    { id: 'row1', kind: 'text', text: `${x} ${term} = ${rhs}`, x: 640, y: 250, size: 110, reveal: 'fade', at: 0, dur: 500, out: 1400, color: '#0f172a' },
    { id: 'termMove', kind: 'text', text: term, x: 900, y: 430, size: 110, reveal: 'fade', at: 1400, dur: 900, move: { dx: -300, dy: -170 }, out: 2300, color: ACCENT },
    { id: 'row2', kind: 'text', text: `${x} = ${rhs} ${flipped}`, x: 640, y: 430, size: 110, reveal: 'slide', at: 2300, dur: 800, stagger: 60, color: '#0f172a' },
  ]);
}

function beforeAfter(p: Params): Raw {
  return doc(str(p.title, 'قبل وبعد'), [
    { id: 'panelA', kind: 'shape', shape: 'rect', x: 320, y: 380, w: 560, h: 360, at: 0, dur: 500, color: '#fee2e2' },
    { id: 'panelB', kind: 'shape', shape: 'rect', x: 960, y: 380, w: 560, h: 360, at: 0, dur: 500, color: '#dcfce7' },
    { id: 'beforeTitle', kind: 'text', text: str(p.before, 'قبل'), x: 320, y: 230, size: 44, reveal: 'slide', at: 300, dur: 600, color: '#991b1b' },
    { id: 'afterTitle', kind: 'text', text: str(p.after, 'بعد'), x: 960, y: 230, size: 44, reveal: 'slide', at: 300, dur: 600, color: '#166534' },
    { id: 'beforeBody', kind: 'text', text: str(p.beforeBody, 'الوضع القديم'), x: 320, y: 380, size: 32, reveal: 'fade', at: 800, dur: 600, color: '#1f2937' },
    { id: 'afterBody', kind: 'text', text: str(p.afterBody, 'الوضع الجديد'), x: 960, y: 380, size: 32, reveal: 'fade', at: 1000, dur: 600, color: '#1f2937' },
    { id: 'slider', kind: 'shape', shape: 'rect', x: 640, y: 380, w: 8, h: 380, at: 1200, dur: 1000, move: { dx: -160, dy: 0 }, ease: 'inout', color: '#0f172a' },
  ]);
}

function countdown(p: Params): Raw {
  const seconds = Math.round(num(p.seconds, 3, 1, 10));
  const ms = seconds * 1000;
  return doc('عد تنازلي', [
    { id: 'ring', kind: 'ring', x: 640, y: 360, r: 220, from: 1, value: 0, at: 0, dur: ms, ease: 'linear', width: 22, color: ACCENT },
    { id: 'num', kind: 'counter', x: 640, y: 360, from: seconds, to: 0, size: 200, at: 0, dur: ms, ease: { steps: seconds }, out: ms, color: '#0f172a' },
    { id: 'label', kind: 'text', text: str(p.label, 'استعد'), x: 640, y: 600, size: 40, reveal: 'fade', at: 0, dur: 500, color: '#334155' },
    { id: 'go', kind: 'text', text: str(p.go, 'ابدأ!'), x: 640, y: 360, size: 120, reveal: 'scale', at: ms + 150, dur: 500, color: '#16a34a' },
  ]);
}

function recapMontage(p: Params): Raw {
  const items = list(p.items, ['النقطة الأولى', 'النقطة الثانية', 'النقطة الثالثة'], 5);
  const layers: Raw[] = [{ id: 'title', kind: 'text', text: str(p.title, 'ملخص الدرس'), x: 640, y: 120, size: 56, reveal: 'slide', at: 0, dur: 600, color: '#0f172a' }];
  items.forEach((item, i) => {
    const y = 230 + i * 90;
    const start = 600 + i * 700;
    layers.push({ id: `item${i}`, kind: 'text', text: item, x: 640, y, size: 40, reveal: 'slide', at: start, dur: 500, stagger: 40, color: '#0f172a' });
    layers.push({ id: `bar${i}`, kind: 'bar', x: 640, y: y + 32, w: 600, h: 8, from: 0, value: 1, at: start + 300, dur: 500, color: ACCENT });
  });
  return doc(str(p.title, 'ملخص الدرس'), layers);
}

function quizReveal(p: Params): Raw {
  const options = list(p.options, ['أ', 'ب', 'ج'], 4);
  const answer = Math.round(num(p.answer, 0, 0, options.length - 1));
  const cy = 300 + answer * 90;
  const layers: Raw[] = [{ id: 'question', kind: 'text', text: str(p.question, 'ما الإجابة الصحيحة؟'), x: 640, y: 150, size: 52, reveal: 'slide', at: 0, dur: 700, stagger: 60, color: '#0f172a' }];
  options.forEach((opt, i) => {
    const y = 300 + i * 90;
    layers.push({ id: `opt${i}`, kind: 'shape', shape: 'pill', x: 640, y, w: 520, h: 70, at: 600 + i * 250, dur: 450, color: '#e2e8f0' });
    layers.push({ id: `optText${i}`, kind: 'text', text: opt, x: 640, y, size: 32, reveal: 'fade', at: 700 + i * 250, dur: 400, color: '#0f172a' });
  });
  layers.push({ id: 'tick', kind: 'draw', d: `M 905 ${cy} L 920 ${cy + 16} L 948 ${cy - 18}`, width: 8, at: 2800, dur: 500, color: '#16a34a' });
  layers.push({ id: 'burst', kind: 'confetti', x: 640, y: cy, count: 60, size: 7, spread: 420, gravity: 420, at: 2800, dur: 1600 });
  return doc('اختبار', layers);
}

function counterPreset(p: Params): Raw {
  const to = num(p.value, 100, 0, 1000000);
  return doc(str(p.text, 'العدد'), [
    { id: 'num', kind: 'counter', x: 640, y: 330, from: 0, to, size: 200, at: 200, dur: 1800, ease: 'outCubic', color: ACCENT, decimals: 0 },
    { id: 'label', kind: 'text', text: str(p.text, 'العدد'), x: 640, y: 560, size: 40, reveal: 'fade', at: 0, dur: 500, color: '#334155' },
  ]);
}

const BUILDERS: Record<string, (p: Params) => Raw> = {
  intro_title: introTitle,
  concept_reveal: conceptReveal,
  process_steps: processSteps,
  compare_wipe: compareWipe,
  equation_transform: equationTransform,
  before_after: beforeAfter,
  countdown,
  recap_montage: recapMontage,
  quiz_reveal: quizReveal,
  counter: counterPreset,
};

export const PRESET_NAMES = Object.keys(BUILDERS);
export type PresetName = string;

const KEYWORDS: Array<[RegExp, string]> = [
  [/مقارنة|قارن|compare|versus|\bvs\b/i, 'compare_wipe'],
  [/قبل\s*و\s*بعد|قبل|بعد|before|after|slider/i, 'before_after'],
  [/معادلة|equation|solve/i, 'equation_transform'],
  [/خطوات|مراحل|خطوة|process|steps|stages/i, 'process_steps'],
  [/عد\s*تنازلي|countdown|timer|عداد/i, 'countdown'],
  [/مراجعة|ملخص|recap|montage|review|summary/i, 'recap_montage'],
  [/اختبار|سؤال|مسابقة|quiz|question/i, 'quiz_reveal'],
  [/مفهوم|تعريف|concept|definition/i, 'concept_reveal'],
  [/مقدمة|عنوان|intro|title/i, 'intro_title'],
];

/** Keyword fallback: the first preset whose keywords appear in the text, or null. */
export function pickPresetFromText(text: string): string | null {
  for (const [re, name] of KEYWORDS) if (re.test(text)) return name;
  return null;
}

/** Exact preset name (spaces and dashes allowed), else keyword fallback. */
export function presetByName(name: string): string | null {
  const key = name.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (Object.prototype.hasOwnProperty.call(BUILDERS, key)) return key;
  return pickPresetFromText(name);
}

export function presetRaw(name: string, params: Params): Raw {
  const known = Object.prototype.hasOwnProperty.call(BUILDERS, name);
  const build = (known ? BUILDERS[name] : undefined) ?? conceptReveal;
  return build(params);
}
