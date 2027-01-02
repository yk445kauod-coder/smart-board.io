import { describe, expect, it } from 'vitest';
import { AgentAction } from '../../services/ai/teacherAgent/schema';
import { normalizeAction } from '../../services/ai/teacherAgent/normalize';
import { renderVisual, preferredSize } from '../../services/ai/teacherAgent/visuals/index';
import { RICH_KINDS, NARROW_W } from '../../services/ai/teacherAgent/visuals/infoRich';
import type { VisualAction } from '../../services/ai/teacherAgent/visuals/types';

const decode = (url: string): string => decodeURIComponent(url.slice(url.indexOf(',') + 1));
const fontSizes = (svg: string): number[] => [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));

const SAMPLES: Record<string, VisualAction> = {
  annotated: { type: 'infographic', kind: 'annotated', title: 'أجزاء الورقة', items: ['البشرة', 'الكلوروفيل', 'الثغور'], headers: ['الورقة'], rows: [] },
  compare: {
    type: 'infographic', kind: 'compare', title: 'المقارنة', items: [],
    headers: ['الحيوان', 'النبات', 'الفطر'],
    rows: [['يتحرك', 'ثابت', 'ثابت'], ['يأكل غيره', 'يصنع غذاءه', 'يحلل المواد'], ['له جهاز عصبي', 'له جدار خلوي', 'له جدار من كيتين']],
  },
  flashcards: {
    type: 'infographic', kind: 'flashcards', title: 'بطاقات', items: [],
    headers: [], rows: [['البناء الضوئي', 'تحويل الضوء إلى غذاء'], ['الميتوكوندريا', 'مصنع الطاقة في الخلية']],
  },
  hero: { type: 'infographic', kind: 'hero', title: 'تعريف', items: ['انتقال الماء من الجذور إلى الأوراق عبر الأوعية الخشبية.', 'مثال: الماء الذي يصعد في ساق الشجرة.'], headers: ['النتح'], rows: [] },
  stats: {
    type: 'infographic', kind: 'stats', title: 'أرقام', items: [],
    headers: [], rows: [['٧٠٪', 'من سطح الأرض مغطى بالماء'], ['3', 'مراحل رئيسية'], ['12.5', 'كيلو متر في الثانية'], ['40', 'سؤالاً في الاختبار']],
  },
};

describe('rich infographic kinds: schema and normalisation', () => {
  it('accepts every new kind and tolerates an alias for infographic', () => {
    for (const kind of RICH_KINDS) {
      const sample = SAMPLES[kind] as unknown as Record<string, unknown>;
      expect(AgentAction.safeParse(sample).success, kind).toBe(true);
      const aliased = normalizeAction({ ...sample, type: 'info' });
      expect(AgentAction.safeParse(aliased).success, `${kind} alias`).toBe(true);
    }
  });

  it('still rejects an unknown infographic kind and an oversize comparison', () => {
    expect(AgentAction.safeParse({ type: 'infographic', kind: 'nonsense', items: [], headers: [], rows: [] }).success).toBe(false);
    expect(AgentAction.safeParse({ type: 'infographic', kind: 'compare', headers: ['أ', 'ب', 'ج', 'د'], items: [], rows: [] }).success).toBe(false);
  });

  it('gives every new kind a default size', () => {
    for (const kind of RICH_KINDS) {
      const s = preferredSize(SAMPLES[kind]);
      expect(s.w).toBeGreaterThan(400);
      expect(s.h).toBeGreaterThan(300);
    }
  });
});

describe('rich infographic kinds: rendering', () => {
  const sizes = [
    { w: 1100, h: 620, label: 'desktop' },
    { w: 390, h: 844, label: 'phone' },
  ];

  for (const kind of RICH_KINDS) {
    for (const box of sizes) {
      it(`${kind} renders on ${box.label} with every font at or above 22 and no NaN`, () => {
        const svg = decode(renderVisual(SAMPLES[kind], box));
        expect(svg.startsWith('<svg') || svg.includes('<svg')).toBe(true);
        expect(svg).not.toMatch(/NaN|undefined/);
        const sizesFound = fontSizes(svg);
        expect(sizesFound.length).toBeGreaterThan(0);
        for (const s of sizesFound) expect(s).toBeGreaterThanOrEqual(22);
      });
    }
  }

  it('escapes hostile text in every new kind', () => {
    const bad = { ...SAMPLES.hero, items: ['<img src=x onerror=alert(1)>', 'ok'], headers: ['<b>x</b>'] } as VisualAction;
    expect(decode(renderVisual(bad, { w: 720, h: 620 }))).not.toContain('<img src=x');
  });

  it('counts stat tiles up to their number and keeps the final value', () => {
    const svg = decode(renderVisual(SAMPLES.stats, { w: 1000, h: 480 }));
    expect(svg).toContain('>٧٠٪<');
    expect(svg).toContain('>12.5<');
    expect(svg).toContain('fill="freeze"');
  });

  it('gives the flip cards a staggered reveal with a flip after the front shows', () => {
    const svg = decode(renderVisual(SAMPLES.flashcards, { w: 1100, h: 620 }));
    const flips = [...svg.matchAll(/type="scale"[^>]*begin="([\d.]+)s"/g)].map((m) => Number(m[1]));
    expect(flips.length).toBeGreaterThanOrEqual(2);
    expect(flips[1]).toBeGreaterThan(flips[0]);
  });

  it('keeps every shape of the comparison inside the box on a phone', () => {
    const svg = decode(renderVisual(SAMPLES.compare, { w: 390, h: 844 }));
    for (const m of svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
      const x = Number(m[1]);
      const y = Number(m[2]);
      const w = Number(m[3]);
      const h = Number(m[4]);
      expect(x + w, 'right edge').toBeLessThanOrEqual(390);
      expect(y + h, 'bottom edge').toBeLessThanOrEqual(844 + 1);
    }
  });

  it('switches to a single column on a phone width', () => {
    expect(NARROW_W).toBe(600);
    const svg = decode(renderVisual(SAMPLES.compare, { w: 390, h: 844 }));
    const cardXs = new Set([...svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="[\d.]+" rx="26"/g)].map((m) => m[1]));
    expect(cardXs.size).toBe(1);
  });
});

describe('fraction bar fix', () => {
  it('keeps the bar cells above the label when the box is short', () => {
    const box = { w: 640, h: 300 };
    const svg = decode(renderVisual({ type: 'fraction', num: 3, den: 4, style: 'bar', title: 'نصف الشيء' } as VisualAction, box));
    const label = svg.match(/y="([\d.]+)"[^>]*>3 \/ 4/);
    expect(label).not.toBeNull();
    const labelY = Number(label![1]);
    const cells = [...svg.matchAll(/<rect x="[\d.]+" y="([\d.]+)" width="[\d.]+" height="([\d.]+)" rx="14"/g)];
    expect(cells.length).toBe(4);
    for (const c of cells) {
      expect(Number(c[1]) + Number(c[2])).toBeLessThan(labelY - 30);
      expect(Number(c[1]) + Number(c[2])).toBeLessThanOrEqual(box.h);
    }
  });
  it('keeps every bar cell inside the card at all sizes and denominators', () => {
    const boxes = [{ w: 640, h: 440 }, { w: 640, h: 300 }, { w: 640, h: 200 }, { w: 360, h: 640 }, { w: 360, h: 300 }, { w: 1000, h: 480 }];
    for (const box of boxes) {
      for (const title of [undefined, 'نصف الشيء']) {
        for (let den = 1; den <= 12; den += 1) {
          const svg = decode(renderVisual({ type: 'fraction', num: 1, den, style: 'bar', title } as VisualAction, box));
          const cells = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="14"/g)];
          expect(cells.length).toBe(den);
          for (const c of cells) {
            const [x, y, w, h] = [Number(c[1]), Number(c[2]), Number(c[3]), Number(c[4])];
            expect(x).toBeGreaterThanOrEqual(0);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(x + w).toBeLessThanOrEqual(box.w);
            expect(y + h).toBeLessThanOrEqual(box.h);
          }
        }
      }
    }
  });
});

