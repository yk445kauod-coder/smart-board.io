import type { AiOp, LessonScript, LessonStep } from './protocol';

export interface VisualTemplate {
  id: string;
  match: RegExp;
  title: string;
  steps: LessonStep[];
}

type TextOptions = {
  w?: number;
  fontSize?: number;
  bold?: boolean;
  color?: string;
};

function write(text: string, x: number, y: number, options: TextOptions = {}): AiOp {
  return { op: 'write', text, x, y, ...options };
}

function box(x: number, y: number, w: number, h: number, fill = 'transparent', color = '#0f172a'): AiOp {
  return { op: 'rect', x, y, w, h, fill, color, strokeWidth: 4 };
}

function circle(x: number, y: number, w: number, h: number, fill = 'transparent', color = '#0f172a'): AiOp {
  return { op: 'ellipse', x, y, w, h, fill, color, strokeWidth: 4 };
}

function arrow(x1: number, y1: number, x2: number, y2: number, color = '#059669'): AiOp {
  return { op: 'line', x1, y1, x2, y2, color, width: 5, arrow: true };
}

function step(title: string, say: string, ops: AiOp[]): LessonStep {
  return { title, say, ops };
}

const fractions: VisualTemplate = {
  id: 'fractions',
  match: /كسر|كسور|بسط|مقام|نسبة|fraction|numerator|denominator/i,
  title: 'الكسور: جزء من كل',
  steps: [
    step('معنى الكسر', 'الكسر هو جزء من كل. المقام يقول إلى كم جزءاً قسمنا الكل، والبسط يقول كم جزءاً أخذنا.', [
      { op: 'title', title: 'الكسور: جزء من كل' },
      write('الكسر = جزء من كل', 60, 120, { fontSize: 30, bold: true, w: 600 }),
      box(80, 210, 500, 180, '#ffffff'),
      box(80, 210, 125, 180, '#34d399'),
      { op: 'line', x1: 205, y1: 210, x2: 205, y2: 390, color: '#0f172a', width: 4 },
      { op: 'line', x1: 330, y1: 210, x2: 330, y2: 390, color: '#0f172a', width: 4 },
      { op: 'line', x1: 455, y1: 210, x2: 455, y2: 390, color: '#0f172a', width: 4 },
      write('البسط = 1', 620, 230, { fontSize: 26, bold: true, color: '#065f46', w: 160 }),
      write('المقام = 4', 620, 310, { fontSize: 26, bold: true, color: '#065f46', w: 160 }),
      write('الجزء الملوّن = 1/4', 620, 390, { fontSize: 20, w: 180 }),
    ]),
    step('على خط الأعداد', 'نقسم المسافة بين صفر وواحد إلى أربعة أجزاء متساوية. كل علامة تمثل ربعاً.', [
      write('خط الأعداد', 60, 560, { fontSize: 26, bold: true, w: 220 }),
      { op: 'line', x1: 80, y1: 680, x2: 740, y2: 680, color: '#0f172a', width: 5 },
      ...[0, 165, 330, 495, 660].map((offset) => ({ op: 'line' as const, x1: 80 + offset, y1: 660, x2: 80 + offset, y2: 700, color: '#0f172a', width: 4 })),
      write('0', 60, 710, { fontSize: 24, w: 80 }),
      write('1/4', 225, 710, { fontSize: 24, w: 80 }),
      write('2/4', 390, 710, { fontSize: 24, w: 80 }),
      write('3/4', 555, 710, { fontSize: 24, w: 80 }),
      write('1', 720, 710, { fontSize: 24, w: 80 }),
    ]),
    step('مثال من الحياة', 'لو قسمنا بيتزا إلى أربعة أجزاء وأخذنا جزءاً واحداً، تكون النسبة ربع البيتزا.', [
      box(900, 180, 240, 240, '#fef3c7', '#92400e'),
      box(900, 180, 120, 120, '#fbbf24', '#92400e'),
      { op: 'line', x1: 1020, y1: 180, x2: 1020, y2: 420, color: '#92400e', width: 4 },
      { op: 'line', x1: 900, y1: 300, x2: 1140, y2: 300, color: '#92400e', width: 4 },
      write('ربع البيتزا', 1180, 230, { fontSize: 28, bold: true, color: '#92400e', w: 300 }),
      write('البسط = 1', 1180, 310, { fontSize: 24, w: 220 }),
      write('المقام = 4', 1180, 380, { fontSize: 24, w: 220 }),
    ]),
    step('تدرّب', 'سؤال سريع: ما الكسر الذي يمثل ثلاثة أجزاء من أصل خمسة؟ الإجابة 3/5.', [
      box(880, 560, 620, 260, '#ecfdf5', '#059669'),
      write('تمرين: ثلاثة أجزاء من خمسة', 920, 600, { fontSize: 28, bold: true, color: '#065f46', w: 520 }),
      write('اكتب الكسر بنفسك', 920, 680, { fontSize: 24, w: 300 }),
      write('؟', 1320, 680, { fontSize: 52, bold: true, color: '#059669', w: 160 }),
      write('الإجابة في الشرح الصوتي', 920, 770, { fontSize: 20, w: 320 }),
    ]),
  ],
};

const waterCycle: VisualTemplate = {
  id: 'water-cycle',
  match: /دورة الماء|تبخر|تكاثف|هطول|water cycle|evaporation|condensation|precipitation/i,
  title: 'دورة الماء في الطبيعة',
  steps: [
    step('الفكرة الكبيرة', 'الماء يتحرك في دورة مستمرة: يتبخر من البحر، يتكاثف في السحاب، ثم يهطل مطراً ويعود للبحر.', [
      { op: 'title', title: 'دورة الماء في الطبيعة' },
      write('الماء يتحرك في دورة مستمرة', 60, 120, { fontSize: 28, bold: true, w: 600 }),
      circle(1240, 120, 160, 160, '#fde68a'),
      ...[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
        const rad = (angle * Math.PI) / 180;
        return { op: 'line' as const, x1: 1320 + Math.cos(rad) * 95, y1: 200 + Math.sin(rad) * 95, x2: 1320 + Math.cos(rad) * 120, y2: 200 + Math.sin(rad) * 120, color: '#f59e0b', width: 5 };
      }),
      write('الشمس', 1280, 300, { fontSize: 22, bold: true, color: '#92400e', w: 100 }),
    ]),
    step('التبخر', 'حرارة الشمس تجعل ماء البحر يتحول إلى بخار ماء ويتصاعد إلى أعلى.', [
      box(60, 760, 1480, 100, '#bae6fd', '#0284c7'),
      write('البحر', 90, 780, { fontSize: 26, bold: true, color: '#075985', w: 100 }),
      arrow(300, 720, 300, 500, '#dc2626'),
      write('تبخر', 340, 560, { fontSize: 30, bold: true, color: '#b91c1c', w: 120 }),
      write('حرارة الشمس ↑', 340, 620, { fontSize: 22, color: '#b91c1c', w: 220 }),
    ]),
    step('التكاثف', 'البخار يصعد ويبرد في السماء، فيتحول إلى قطرات صغيرة تشكّل السحاب.', [
      circle(520, 220, 180, 110, '#e2e8f0', '#64748b'),
      circle(660, 190, 220, 140, '#e2e8f0', '#64748b'),
      circle(820, 230, 170, 105, '#e2e8f0', '#64748b'),
      write('سحاب', 650, 350, { fontSize: 28, bold: true, color: '#334155', w: 100 }),
      arrow(420, 440, 560, 330, '#2563eb'),
      write('تكاثف', 380, 400, { fontSize: 30, bold: true, color: '#1d4ed8', w: 120 }),
    ]),
    step('الهطول', 'عندما تكبر القطرات وتسقط، يحدث المطر أو الثلج، فيعود الماء إلى الأرض والأنهار والبحر.', [
      ...[650, 720, 790, 860, 930, 1000].map((x, index) => ({ op: 'line' as const, x1: x, y1: 330, x2: x - 30, y2: 500 + (index % 2) * 30, color: '#2563eb', width: 4 })),
      write('هطول', 1020, 500, { fontSize: 30, bold: true, color: '#1d4ed8', w: 100 }),
      arrow(760, 560, 760, 660, '#1d4ed8'),
      write('مطر وثلج', 600, 590, { fontSize: 22, w: 140 }),
      write('ثم يعود الماء للبحر', 900, 590, { fontSize: 22, color: '#075985', w: 260 }),
    ]),
  ],
};

const photosynthesis: VisualTemplate = {
  id: 'photosynthesis',
  match: /ال?بناء ال?ضوئي|ال?تمثيل ال?ضوئي|كلوروفيل|photosynthesis|chlorophyll/i,
  title: 'البناء الضوئي',
  steps: [
    step('المعادلة', 'النبات يصنع غذاءه من الماء وثاني أكسيد الكربون باستخدام ضوء الشمس، وينتج الأكسجين والجلوكوز.', [
      { op: 'title', title: 'البناء الضوئي' },
      write('ماء + ثاني أكسيد كربون + ضوء الشمس', 60, 120, { fontSize: 28, bold: true, w: 700 }),
      arrow(300, 200, 300, 300, '#f59e0b'),
      write('ضوء الشمس', 340, 240, { fontSize: 22, color: '#92400e', w: 180 }),
      write('→ جلوكوز + أكسجين', 60, 360, { fontSize: 30, bold: true, color: '#047857', w: 520 }),
    ]),
    step('الورقة', 'داخل الورقة توجد البلاستيدات الخضراء التي تحتوي الكلوروفيل، وهو الذي يلتقط ضوء الشمس.', [
      circle(880, 180, 560, 320, '#bbf7d0', '#059669'),
      write('ورقة نبات', 1050, 300, { fontSize: 32, bold: true, color: '#065f46', w: 260 }),
      write('كلوروفيل يلتقط الضوء', 980, 400, { fontSize: 24, bold: true, color: '#065f46', w: 380 }),
    ]),
    step('المدخلات', 'الماء يمتصه الجذر من التربة، وثاني أكسيد الكربون يدخل من الثغور في الورقة.', [
      { op: 'path', points: [{ x: 220, y: 820 }, { x: 240, y: 760 }, { x: 220, y: 700 }, { x: 240, y: 640 }], color: '#0284c7', width: 6 },
      write('ماء من الجذور', 60, 820, { fontSize: 24, color: '#075985', w: 260 }),
      arrow(740, 620, 520, 620, '#475569'),
      write('CO₂ من الهواء', 540, 570, { fontSize: 24, color: '#334155', w: 220 }),
    ]),
    step('المخرجات', 'الجلوكوز غذاء للنبات، والأكسجين يخرج إلى الهواء ونستخدمه في التنفس.', [
      arrow(900, 620, 900, 760, '#059669'),
      write('جلوكوز = غذاء', 930, 700, { fontSize: 28, bold: true, color: '#065f46', w: 300 }),
      arrow(1120, 600, 1400, 600, '#2563eb'),
      write('أكسجين O₂', 1200, 650, { fontSize: 28, bold: true, color: '#1d4ed8', w: 220 }),
    ]),
  ],
};

const cell: VisualTemplate = {
  id: 'cell',
  match: /خلية|نواة|ميتوكوندريا|cell|nucleus|mitochondria/i,
  title: 'الخلية: وحدة بناء الكائن الحي',
  steps: [
    step('الغشاء', 'الخلية محاطة بغشاء يتحكم في دخول المواد وخروجها.', [
      { op: 'title', title: 'الخلية: وحدة بناء الكائن الحي' },
      circle(100, 180, 600, 360, '#fef3c7', '#b45309'),
      write('غشاء الخلية', 100, 560, { fontSize: 28, bold: true, color: '#92400e', w: 260 }),
      write('الخلية هي أصغر وحدة حية', 840, 220, { fontSize: 26, bold: true, w: 500 }),
    ]),
    step('النواة', 'النواة مركز التحكم في الخلية، وتحتوي على المادة الوراثية DNA.', [
      circle(250, 250, 240, 220, '#ddd6fe', '#7c3aed'),
      write('النواة', 330, 330, { fontSize: 30, bold: true, color: '#5b21b6', w: 100 }),
      write('DNA', 360, 390, { fontSize: 24, color: '#5b21b6', w: 80 }),
      arrow(510, 360, 780, 360, '#7c3aed'),
      write('مركز التحكم', 840, 330, { fontSize: 24, color: '#5b21b6', w: 200 }),
    ]),
    step('الميتوكوندريا', 'الميتوكوندريا تنتج الطاقة التي تحتاجها الخلية من الغذاء والأكسجين.', [
      circle(150, 620, 200, 110, '#fecaca', '#dc2626'),
      { op: 'path', points: [{ x: 180, y: 650 }, { x: 210, y: 630 }, { x: 240, y: 670 }, { x: 270, y: 640 }, { x: 300, y: 680 }], color: '#991b1b', width: 5 },
      write('ميتوكوندريا', 380, 650, { fontSize: 26, bold: true, color: '#991b1b', w: 240 }),
      write('مصنع الطاقة', 380, 720, { fontSize: 24, color: '#991b1b', w: 200 }),
    ]),
    step('تدرّب', 'سؤال: أي عضية تحتوي على المادة الوراثية؟ الإجابة: النواة.', [
      box(880, 560, 620, 260, '#ecfdf5', '#059669'),
      write('سؤال', 920, 600, { fontSize: 28, bold: true, color: '#065f46', w: 100 }),
      write('أين توجد المادة الوراثية؟', 920, 660, { fontSize: 24, w: 420 }),
          ]),
  ],
};

const geometry: VisualTemplate = {
  id: 'geometry',
  match: /مساحة|محيط|مثلث|مستطيل|مربع|هندسة|area|perimeter|triangle|rectangle|square/i,
  title: 'المساحة والمحيط',
  steps: [
    step('المستطيل', 'مساحة المستطيل = الطول × العرض. المحيط = مجموع أطوال الأضلاع الأربعة.', [
      { op: 'title', title: 'المساحة والمحيط' },
      box(100, 240, 380, 180, '#dbeafe', '#1d4ed8'),
      write('الطول = 6 سم', 180, 440, { fontSize: 24, bold: true, color: '#1e3a8a', w: 220 }),
      write('العرض = 4 سم', 500, 330, { fontSize: 24, bold: true, color: '#1e3a8a', w: 200 }),
      write('المساحة = 24 سم²', 500, 240, { fontSize: 22, bold: true, w: 240 }),
      write('المحيط = 20 سم', 500, 310, { fontSize: 22, w: 220 }),
    ]),
    step('المثلث', 'مساحة المثلث = (القاعدة × الارتفاع) ÷ 2.', [
      { op: 'path', points: [{ x: 120, y: 820 }, { x: 600, y: 820 }, { x: 360, y: 560 }, { x: 120, y: 820 }], color: '#059669', width: 6 },
      { op: 'line', x1: 360, y1: 560, x2: 360, y2: 820, color: '#dc2626', width: 4 },
      write('القاعدة', 280, 780, { fontSize: 24, bold: true, w: 140 }),
      write('الارتفاع', 380, 680, { fontSize: 24, bold: true, color: '#b91c1c', w: 140 }),
      write('المساحة = (القاعدة × الارتفاع) ÷ 2', 860, 620, { fontSize: 26, bold: true, color: '#065f46', w: 600 }),
    ]),
    step('تدرّب', 'مستطيل طوله 8 وعرضه 3: مساحته 24، ومحيطه 22.', [
      box(840, 180, 620, 320, '#fef3c7', '#b45309'),
      write('تمرين', 900, 220, { fontSize: 30, bold: true, color: '#92400e', w: 140 }),
      write('طول 8 سم وعرض 3 سم', 900, 290, { fontSize: 26, w: 400 }),
      write('احسب المساحة والمحيط', 900, 360, { fontSize: 24, w: 400 }),

    ]),
  ],
};

const solarSystem: VisualTemplate = {
  id: 'solar-system',
  match: /مجموعة الشمسية|كواكب|الشمس|الأرض|solar system|planets|sun|earth/i,
  title: 'المجموعة الشمسية',
  steps: [
    step('الشمس', 'الشمس نجم في مركز المجموعة الشمسية، وهي مصدر الضوء والحرارة.', [
      { op: 'title', title: 'المجموعة الشمسية' },
      circle(160, 220, 240, 240, '#fde68a', '#f59e0b'),
      write('الشمس', 240, 490, { fontSize: 30, bold: true, color: '#92400e', w: 100 }),
      write('نجم مركزي', 220, 540, { fontSize: 22, color: '#92400e', w: 140 }),
    ]),
    step('المدارات', 'الكواكب تدور حول الشمس في مدارات شبه دائرية.', [
      circle(880, 180, 620, 300, 'transparent', '#94a3b8'),
      write('مدار الأرض', 1180, 210, { fontSize: 22, color: '#475569', w: 180 }),
      write('مدارات شبه دائرية', 1000, 520, { fontSize: 24, color: '#475569', w: 300 }),
    ]),
    step('الكواكب', 'عطارد والزهرة والأرض والمريخ أقرب الكواكب للشمس، ثم المشتري وزحل وأورانوس ونبتون.', [
      circle(120, 620, 70, 70, '#cbd5e1', '#64748b'),
      circle(250, 620, 80, 80, '#fcd34d', '#b45309'),
      circle(390, 620, 85, 85, '#60a5fa', '#1d4ed8'),
      circle(530, 620, 75, 75, '#f87171', '#b91c1c'),
      write('عطارد', 100, 710, { fontSize: 18, w: 80 }),
      write('الزهرة', 230, 710, { fontSize: 18, w: 80 }),
      write('الأرض', 380, 710, { fontSize: 20, bold: true, color: '#1d4ed8', w: 80 }),
      write('المريخ', 520, 710, { fontSize: 18, w: 80 }),
      write('الأرض هي كوكبنا', 620, 630, { fontSize: 22, bold: true, w: 200 }),
    ]),
    step('تدرّب', 'سؤال: ما الكوكب الثالث من الشمس؟ الإجابة: الأرض.', [
      box(880, 560, 620, 260, '#ecfdf5', '#059669'),
      write('سؤال', 920, 600, { fontSize: 28, bold: true, color: '#065f46', w: 100 }),
      write('ما الكوكب الثالث من الشمس؟', 920, 660, { fontSize: 22, w: 420 }),
          ]),
  ],
};

const statesOfMatter: VisualTemplate = {
  id: 'states-of-matter',
  match: /حالات المادة|صلب|سائل|غاز|states of matter|solid|liquid|gas/i,
  title: 'حالات المادة',
  steps: [
    step('ثلاث حالات', 'المادة توجد في ثلاث حالات: صلبة، سائلة، وغازية. ترتيب الجزيئات يختلف بينها.', [
      { op: 'title', title: 'حالات المادة' },
      box(80, 220, 180, 220, '#e2e8f0', '#475569'),
      box(300, 220, 180, 220, '#dbeafe', '#2563eb'),
      box(520, 220, 180, 220, '#dcfce7', '#16a34a'),
      write('صلب', 120, 460, { fontSize: 28, bold: true, color: '#334155', w: 100 }),
      write('سائل', 340, 460, { fontSize: 28, bold: true, color: '#1d4ed8', w: 100 }),
      write('غاز', 560, 460, { fontSize: 28, bold: true, color: '#15803d', w: 100 }),
    ]),
    step('الصلب', 'في الصلب تكون الجزيئات متقاربة ومرتبة، لذلك يحتفظ بشكله وحجمه.', [
      ...[0, 1, 2].flatMap((row) => [0, 1, 2, 3].map((col) => circle(120 + col * 60, 620 + row * 60, 34, 34, '#94a3b8', '#475569'))),
      write('جزيئات مرتبة ومتقاربة', 60, 820, { fontSize: 24, bold: true, color: '#334155', w: 420 }),
    ]),
    step('السائل والغاز', 'في السائل تتحرك الجزيئات بحرية نسبية، وفي الغاز تتباعد وتملأ الوعاء.', [
      ...[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => circle(900 + col * 90 + (row % 2) * 25, 580 + row * 80, 34, 34, '#60a5fa', '#1d4ed8'))),
      ...[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => circle(1240 + col * 90 + (row % 2) * 40, 570 + row * 85, 30, 30, '#4ade80', '#15803d'))),
      write('حركة أكبر', 900, 820, { fontSize: 24, bold: true, color: '#1d4ed8', w: 160 }),
      write('تباعد وحركة عشوائية', 1240, 820, { fontSize: 24, bold: true, color: '#15803d', w: 300 }),
    ]),
    step('تدرّب', 'سؤال: أي حالة تأخذ شكل الوعاء؟ الإجابة: السائل والغاز.', [
      box(840, 180, 620, 260, '#ecfdf5', '#059669'),
      write('أي حالة تأخذ شكل الوعاء؟', 900, 240, { fontSize: 28, bold: true, color: '#065f46', w: 500 }),
          ]),
  ],
};

export const VISUAL_TEMPLATES: VisualTemplate[] = [
  fractions,
  waterCycle,
  photosynthesis,
  cell,
  geometry,
  solarSystem,
  statesOfMatter,
];

export function matchVisualTemplate(prompt: string): VisualTemplate | null {
  return VISUAL_TEMPLATES.find((template) => template.match.test(prompt)) ?? null;
}

const STRONG_VISUAL_OPS = new Set(['ellipse', 'path', 'tool', 'mermaid', 'latex']);

function hasStrongVisual(step: LessonStep): boolean {
  // A card + one arrow is still a card. Lines count only when they form a drawing.
  const lines = step.ops.filter((op) => op.op === 'line').length;
  return step.ops.some((op) => STRONG_VISUAL_OPS.has(op.op)) || lines >= 2;
}

/**
 * Replaces only weak text/card steps with a deterministic diagram, keeping the
 * model's narration. A valid model diagram is never thrown away: the templates
 * are a safety net, not the lesson itself.
 */
export function applyVisualTemplate(script: LessonScript, prompt: string): LessonScript {
  const template = matchVisualTemplate(prompt);
  if (!template) return script;
  return {
    title: script.title || template.title,
    steps: script.steps.map((step, index) => templateStepAt(prompt, index, step)),
  };
}

export function templateStepAt(prompt: string, index: number, modelStep: LessonStep): LessonStep {
  const template = matchVisualTemplate(prompt);
  const templateStep = template?.steps[index];
  if (!templateStep || hasStrongVisual(modelStep)) return modelStep;
  return { ...templateStep, say: modelStep.say || templateStep.say };
}
