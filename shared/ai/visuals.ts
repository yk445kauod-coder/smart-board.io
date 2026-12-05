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
      write('الكسر = جزء من كل', 80, 125, { fontSize: 30, bold: true }),
      box(120, 250, 620, 220, '#ffffff'),
      box(120, 250, 155, 220, '#34d399'),
      { op: 'line', x1: 275, y1: 250, x2: 275, y2: 470, color: '#0f172a', width: 4 },
      { op: 'line', x1: 430, y1: 250, x2: 430, y2: 470, color: '#0f172a', width: 4 },
      { op: 'line', x1: 585, y1: 250, x2: 585, y2: 470, color: '#0f172a', width: 4 },
      write('البسط 1', 820, 280, { fontSize: 28, bold: true, color: '#065f46' }),
      write('المقام 4', 820, 360, { fontSize: 28, bold: true, color: '#065f46' }),
      write('الجزء الملوّن = 1/4', 820, 440, { fontSize: 24 }),
    ]),
    step('على خط الأعداد', 'نقسم المسافة بين صفر وواحد إلى أربعة أجزاء متساوية. كل علامة تمثل ربعاً.', [
      write('خط الأعداد', 80, 575, { fontSize: 26, bold: true }),
      { op: 'line', x1: 120, y1: 650, x2: 1480, y2: 650, color: '#0f172a', width: 5 },
      ...[0, 340, 680, 1020, 1360].map((x) => ({ op: 'line' as const, x1: 120 + x, y1: 630, x2: 120 + x, y2: 670, color: '#0f172a', width: 4 })),
      write('0', 100, 690, { fontSize: 24 }),
      write('1/4', 440, 690, { fontSize: 24 }),
      write('2/4', 780, 690, { fontSize: 24 }),
      write('3/4', 1120, 690, { fontSize: 24 }),
      write('1', 1450, 690, { fontSize: 24 }),
    ]),
    step('مثال من الحياة', 'لو قسمنا بيتزا إلى أربعة أجزاء وأخذنا جزءاً واحداً، تكون النسبة ربع البيتزا.', [
      circle(180, 190, 300, 300, '#fde68a'),
      { op: 'line', x1: 330, y1: 190, x2: 330, y2: 490, color: '#92400e', width: 4 },
      { op: 'line', x1: 180, y1: 340, x2: 480, y2: 340, color: '#92400e', width: 4 },
      write('ربع البيتزا', 560, 280, { fontSize: 30, bold: true, color: '#92400e' }),
      write('البسط = 1', 560, 350, { fontSize: 26 }),
      write('المقام = 4', 560, 410, { fontSize: 26 }),
    ]),
    step('تدرّب', 'سؤال سريع: ما الكسر الذي يمثل ثلاثة أجزاء من أصل خمسة؟ الإجابة 3/5.', [
      box(220, 260, 760, 190, '#ecfdf5', '#059669'),
      write('تمرين: ثلاثة أجزاء من خمسة', 270, 320, { fontSize: 30, bold: true, color: '#065f46' }),
      write('اكتب الكسر بنفسك', 270, 380, { fontSize: 24 }),
      write('3/5', 1100, 320, { fontSize: 56, bold: true, color: '#059669' }),
      write('الإجابة في الشرح الصوتي', 1080, 410, { fontSize: 20 }),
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
      write('الماء يتحرك في دورة مستمرة', 80, 120, { fontSize: 28, bold: true }),
      circle(1260, 90, 150, 150, '#fde68a'),
      ...[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
        const rad = (angle * Math.PI) / 180;
        return { op: 'line' as const, x1: 1335 + Math.cos(rad) * 95, y1: 165 + Math.sin(rad) * 95, x2: 1335 + Math.cos(rad) * 120, y2: 165 + Math.sin(rad) * 120, color: '#f59e0b', width: 5 };
      }),
      write('الشمس', 1285, 250, { fontSize: 22, bold: true, color: '#92400e' }),
    ]),
    step('التبخر', 'حرارة الشمس تجعل ماء البحر يتحول إلى بخار ماء ويتصاعد إلى أعلى.', [
      box(80, 620, 1440, 170, '#bae6fd', '#0284c7'),
      write('البحر', 120, 660, { fontSize: 26, bold: true, color: '#075985' }),
      arrow(350, 600, 350, 330, '#dc2626'),
      write('تبخر', 390, 430, { fontSize: 30, bold: true, color: '#b91c1c' }),
      write('حرارة الشمس ↑', 390, 500, { fontSize: 22, color: '#b91c1c' }),
    ]),
    step('التكاثف', 'البخار يصعد ويبرد في السماء، فيتحول إلى قطرات صغيرة تشكّل السحاب.', [
      circle(600, 150, 180, 110, '#e2e8f0', '#64748b'),
      circle(740, 120, 220, 140, '#e2e8f0', '#64748b'),
      circle(900, 160, 170, 105, '#e2e8f0', '#64748b'),
      write('سحاب', 730, 285, { fontSize: 28, bold: true, color: '#334155' }),
      arrow(430, 420, 620, 280, '#2563eb'),
      write('تكاثف', 430, 330, { fontSize: 30, bold: true, color: '#1d4ed8' }),
    ]),
    step('الهطول', 'عندما تكبر القطرات وتسقط، يحدث المطر أو الثلج، فيعود الماء إلى الأرض والأنهار والبحر.', [
      ...[650, 720, 790, 860, 930, 1000].map((x, index) => ({ op: 'line' as const, x1: x, y1: 290, x2: x - 30, y2: 470 + (index % 2) * 30, color: '#2563eb', width: 4 })),
      write('هطول', 760, 500, { fontSize: 30, bold: true, color: '#1d4ed8' }),
      arrow(760, 520, 760, 610, '#1d4ed8'),
      write('مطر وثلج', 650, 560, { fontSize: 22 }),
      write('ثم يعود الماء للبحر', 1030, 560, { fontSize: 22, color: '#075985' }),
    ]),
  ],
};

const photosynthesis: VisualTemplate = {
  id: 'photosynthesis',
  match: /بناء ضوئي|تمثيل ضوئي|كلوروفيل|photosynthesis|chlorophyll/i,
  title: 'البناء الضوئي',
  steps: [
    step('المعادلة', 'النبات يصنع غذاءه من الماء وثاني أكسيد الكربون باستخدام ضوء الشمس، وينتج الأكسجين والجلوكوز.', [
      { op: 'title', title: 'البناء الضوئي' },
      write('ماء + ثاني أكسيد كربون + ضوء الشمس', 90, 120, { fontSize: 28, bold: true }),
      arrow(300, 200, 300, 300, '#f59e0b'),
      write('ضوء الشمس', 330, 240, { fontSize: 22, color: '#92400e' }),
      write('→ جلوكوز + أكسجين', 90, 350, { fontSize: 30, bold: true, color: '#047857' }),
    ]),
    step('الورقة', 'داخل الورقة توجد البلاستيدات الخضراء التي تحتوي الكلوروفيل، وهو الذي يلتقط ضوء الشمس.', [
      circle(250, 230, 650, 320, '#bbf7d0', '#059669'),
      write('ورقة نبات', 470, 360, { fontSize: 32, bold: true, color: '#065f46' }),
      circle(1160, 120, 180, 180, '#fde68a'),
      write('الشمس', 1200, 310, { fontSize: 22, bold: true, color: '#92400e' }),
      arrow(1110, 280, 920, 350, '#f59e0b'),
      write('كلوروفيل', 1020, 390, { fontSize: 24, bold: true, color: '#065f46' }),
    ]),
    step('المدخلات', 'الماء يمتصه الجذر من التربة، وثاني أكسيد الكربون يدخل من الثغور في الورقة.', [
      { op: 'path', points: [{ x: 300, y: 720 }, { x: 320, y: 650 }, { x: 300, y: 590 }, { x: 320, y: 540 }], color: '#0284c7', width: 6 },
      write('ماء من الجذور', 90, 740, { fontSize: 24, color: '#075985' }),
      arrow(1500, 420, 1300, 420, '#475569'),
      write('CO₂ من الهواء', 1200, 360, { fontSize: 24, color: '#334155' }),
    ]),
    step('المخرجات', 'الجلوكوز غذاء للنبات، والأكسجين يخرج إلى الهواء ونستخدمه في التنفس.', [
      arrow(600, 560, 600, 680, '#059669'),
      write('جلوكوز = غذاء', 620, 620, { fontSize: 28, bold: true, color: '#065f46' }),
      arrow(900, 500, 1200, 500, '#2563eb'),
      write('أكسجين O₂', 1180, 540, { fontSize: 28, bold: true, color: '#1d4ed8' }),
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
      circle(120, 170, 900, 560, '#fef3c7', '#b45309'),
      write('غشاء الخلية', 450, 730, { fontSize: 28, bold: true, color: '#92400e' }),
      write('الخلية هي أصغر وحدة حية', 1000, 220, { fontSize: 26, bold: true }),
    ]),
    step('النواة', 'النواة مركز التحكم في الخلية، وتحتوي على المادة الوراثية DNA.', [
      circle(380, 300, 300, 260, '#ddd6fe', '#7c3aed'),
      write('النواة', 480, 410, { fontSize: 30, bold: true, color: '#5b21b6' }),
      write('DNA', 520, 470, { fontSize: 24, color: '#5b21b6' }),
      arrow(720, 420, 850, 420, '#7c3aed'),
      write('مركز التحكم', 860, 390, { fontSize: 24, color: '#5b21b6' }),
    ]),
    step('الميتوكوندريا', 'الميتوكوندريا تنتج الطاقة التي تحتاجها الخلية من الغذاء والأكسجين.', [
      circle(760, 540, 180, 100, '#fecaca', '#dc2626'),
      { op: 'path', points: [{ x: 790, y: 570 }, { x: 820, y: 550 }, { x: 850, y: 590 }, { x: 880, y: 560 }, { x: 910, y: 600 }], color: '#991b1b', width: 5 },
      write('ميتوكوندريا', 700, 660, { fontSize: 26, bold: true, color: '#991b1b' }),
      write('مصنع الطاقة', 1000, 560, { fontSize: 24, color: '#991b1b' }),
    ]),
    step('تدرّب', 'سؤال: أي عضية تحتوي على المادة الوراثية؟ الإجابة: النواة.', [
      box(1000, 300, 500, 220, '#ecfdf5', '#059669'),
      write('سؤال', 1040, 340, { fontSize: 28, bold: true, color: '#065f46' }),
      write('أين توجد المادة الوراثية؟', 1040, 400, { fontSize: 24 }),
      write('الإجابة في الشرح', 1040, 460, { fontSize: 20 }),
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
      box(180, 250, 620, 330, '#dbeafe', '#1d4ed8'),
      write('الطول = 6 سم', 300, 590, { fontSize: 26, bold: true, color: '#1e3a8a' }),
      write('العرض = 4 سم', 820, 390, { fontSize: 26, bold: true, color: '#1e3a8a' }),
      write('المساحة = 6 × 4 = 24 سم²', 1000, 260, { fontSize: 28, bold: true }),
      write('المحيط = 6 + 4 + 6 + 4 = 20 سم', 1000, 340, { fontSize: 26 }),
    ]),
    step('المثلث', 'مساحة المثلث = (القاعدة × الارتفاع) ÷ 2.', [
      { op: 'path', points: [{ x: 180, y: 650 }, { x: 650, y: 650 }, { x: 420, y: 300 }, { x: 180, y: 650 }], color: '#059669', width: 6 },
      { op: 'line', x1: 420, y1: 300, x2: 420, y2: 650, color: '#dc2626', width: 4 },
      write('القاعدة', 360, 690, { fontSize: 24, bold: true }),
      write('الارتفاع', 440, 470, { fontSize: 24, bold: true, color: '#b91c1c' }),
      write('المساحة = (القاعدة × الارتفاع) ÷ 2', 850, 450, { fontSize: 28, bold: true, color: '#065f46' }),
    ]),
    step('تدرّب', 'مستطيل طوله 8 وعرضه 3: مساحته 24، ومحيطه 22.', [
      box(200, 250, 600, 260, '#fef3c7', '#b45309'),
      write('تمرين', 260, 300, { fontSize: 30, bold: true, color: '#92400e' }),
      write('طول 8 سم وعرض 3 سم', 260, 370, { fontSize: 26 }),
      write('احسب المساحة والمحيط', 260, 430, { fontSize: 24 }),
      write('الإجابة في الشرح الصوتي', 900, 370, { fontSize: 22 }),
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
      circle(620, 320, 260, 260, '#fde68a', '#f59e0b'),
      write('الشمس', 700, 590, { fontSize: 30, bold: true, color: '#92400e' }),
      write('نجم مركزي', 690, 640, { fontSize: 22, color: '#92400e' }),
    ]),
    step('المدارات', 'الكواكب تدور حول الشمس في مدارات شبه دائرية.', [
      circle(320, 160, 900, 600, 'transparent', '#94a3b8'),
      circle(180, 60, 1180, 800, 'transparent', '#cbd5e1'),
      write('مدار الأرض', 1180, 170, { fontSize: 22, color: '#475569' }),
    ]),
    step('الكواكب', 'عطارد والزهرة والأرض والمريخ أقرب الكواكب للشمس، ثم المشتري وزحل وأورانوس ونبتون.', [
      circle(480, 300, 70, 70, '#cbd5e1', '#64748b'),
      circle(600, 220, 85, 85, '#fcd34d', '#b45309'),
      circle(760, 260, 90, 90, '#60a5fa', '#1d4ed8'),
      circle(900, 380, 75, 75, '#f87171', '#b91c1c'),
      write('عطارد', 450, 390, { fontSize: 18 }),
      write('الزهرة', 580, 160, { fontSize: 18 }),
      write('الأرض', 750, 360, { fontSize: 20, bold: true, color: '#1d4ed8' }),
      write('المريخ', 890, 470, { fontSize: 18 }),
      write('الأرض هي كوكبنا', 1050, 500, { fontSize: 24, bold: true }),
    ]),
    step('تدرّب', 'سؤال: ما الكوكب الثالث من الشمس؟ الإجابة: الأرض.', [
      box(1020, 180, 470, 200, '#ecfdf5', '#059669'),
      write('سؤال', 1060, 220, { fontSize: 28, bold: true, color: '#065f46' }),
      write('ما الكوكب الثالث من الشمس؟', 1060, 280, { fontSize: 22 }),
      write('الإجابة في الشرح', 1060, 340, { fontSize: 20 }),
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
      box(100, 220, 400, 300, '#e2e8f0', '#475569'),
      box(600, 220, 400, 300, '#dbeafe', '#2563eb'),
      box(1100, 220, 400, 300, '#dcfce7', '#16a34a'),
      write('صلب', 250, 560, { fontSize: 30, bold: true, color: '#334155' }),
      write('سائل', 750, 560, { fontSize: 30, bold: true, color: '#1d4ed8' }),
      write('غاز', 1250, 560, { fontSize: 30, bold: true, color: '#15803d' }),
    ]),
    step('الصلب', 'في الصلب تكون الجزيئات متقاربة ومرتبة، لذلك يحتفظ بشكله وحجمه.', [
      ...[0, 1, 2].flatMap((row) => [0, 1, 2, 3].map((col) => circle(160 + col * 70, 270 + row * 70, 38, 38, '#94a3b8', '#475569'))),
      write('جزيئات مرتبة ومتقاربة', 120, 620, { fontSize: 24, bold: true, color: '#334155' }),
    ]),
    step('السائل والغاز', 'في السائل تتحرك الجزيئات بحرية نسبية، وفي الغاز تتباعد وتملأ الوعاء.', [
      ...[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => circle(650 + col * 95 + (row % 2) * 25, 270 + row * 85, 38, 38, '#60a5fa', '#1d4ed8'))),
      ...[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => circle(1130 + col * 120 + (row % 2) * 40, 260 + row * 90, 32, 32, '#4ade80', '#15803d'))),
      write('حركة أكبر', 650, 620, { fontSize: 24, bold: true, color: '#1d4ed8' }),
      write('تباعد وحركة عشوائية', 1100, 620, { fontSize: 24, bold: true, color: '#15803d' }),
    ]),
    step('تدرّب', 'سؤال: أي حالة تأخذ شكل الوعاء؟ الإجابة: السائل والغاز.', [
      box(300, 200, 1000, 180, '#ecfdf5', '#059669'),
      write('أي حالة تأخذ شكل الوعاء؟', 360, 260, { fontSize: 30, bold: true, color: '#065f46' }),
      write('الإجابة في الشرح الصوتي', 360, 330, { fontSize: 22 }),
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

/** Replaces weak text-only/card visuals with a deterministic diagram, keeping the model's narration. */
export function applyVisualTemplate(script: LessonScript, prompt: string): LessonScript {
  const template = matchVisualTemplate(prompt);
  if (!template) return script;
  return {
    title: template.title,
    steps: template.steps.map((templateStep, index) => ({
      ...templateStep,
      say: script.steps[index]?.say ?? templateStep.say,
    })),
  };
}

export function templateStepAt(prompt: string, index: number, modelStep: LessonStep): LessonStep {
  const template = matchVisualTemplate(prompt);
  const templateStep = template?.steps[index];
  if (!templateStep) return modelStep;
  return { ...templateStep, say: modelStep.say || templateStep.say };
}
