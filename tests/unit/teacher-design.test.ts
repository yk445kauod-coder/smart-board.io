import { describe, expect, it } from 'vitest';
import { chooseTemplate, regionForCard } from '../../services/ai/teacherAgent/templates';
import { AA_TEXT, NEUTRAL, RADIUS, SPACE, SUBJECT_PALETTE, TYPE, contrastRatio, paletteFor, readableOn, subjectFromText } from '../../services/ai/teacherAgent/theme';
import { ICON_NAMES, iconDataUrl, iconForText, iconSvg } from '../../services/ai/teacherAgent/icons';
import { CARD_MIN_FONT, layoutCard, type CardKind } from '../../services/ai/teacherAgent/cards';
import { isolateLatinRuns, measureText } from '../../services/ai/teacherAgent/rtl';

describe('page templates', () => {
  it('a concept and an example make a split page', () => {
    expect(chooseTemplate([{ kind: 'title' }, { kind: 'concept' }, { kind: 'example' }])).toBe('split');
    expect(chooseTemplate([{ kind: 'definition' }, { kind: 'example' }])).toBe('split');
  });
  it('steps with two or more items make a steps page', () => {
    expect(chooseTemplate([{ kind: 'title' }, { kind: 'steps', items: 4 }, { kind: 'summary' }])).toBe('steps');
  });
  it('a page of short points is stacked', () => {
    expect(chooseTemplate([{ kind: 'title' }, { kind: 'bullets', items: 2 }, { kind: 'concept' }])).toBe('stacked');
  });
  it('a band alone is band-only and a summary alone is closing', () => {
    expect(chooseTemplate([{ kind: 'title' }])).toBe('band-only');
    expect(chooseTemplate([{ kind: 'summary' }])).toBe('closing');
  });
  it('the same content always gets the same template', () => {
    const page = [{ kind: 'concept' as CardKind }, { kind: 'example' as CardKind }];
    expect(chooseTemplate(page)).toBe(chooseTemplate([...page]));
  });
  it('split pages put the idea on the right and the example on the left', () => {
    expect(regionForCard('split', 'concept')).toBe('right');
    expect(regionForCard('split', 'example')).toBe('left');
    expect(regionForCard('stacked', 'concept')).toBeUndefined();
  });
});

describe('design tokens', () => {
  it('every subject keeps text at AA contrast on white, on its tint and on its accent', () => {
    for (const [name, sw] of Object.entries(SUBJECT_PALETTE)) {
      expect(contrastRatio(sw.ink, NEUTRAL.white), `${name} ink on white`).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(sw.ink, sw.tint), `${name} ink on tint`).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(NEUTRAL.body, sw.tint), `${name} body on tint`).toBeGreaterThanOrEqual(AA_TEXT);
      const pillText = readableOn(sw.accent, NEUTRAL.white);
      expect(contrastRatio(pillText, sw.accent), `${name} pill text`).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });
  it('readableOn swaps a faint colour for a readable one', () => {
    const fixed = readableOn(NEUTRAL.white, '#F0F0F0');
    expect(contrastRatio(fixed, NEUTRAL.white)).toBeGreaterThanOrEqual(AA_TEXT);
  });
  it('teaching text is at least 22px and spacing stays on the 8px grid', () => {
    expect(TYPE.min).toBeGreaterThanOrEqual(22);
    expect(CARD_MIN_FONT).toBeGreaterThanOrEqual(22);
    for (const v of Object.values(SPACE)) expect(v % 8).toBe(0);
    expect(RADIUS.lg).toBeGreaterThan(RADIUS.sm);
  });
  it('the subject comes from the words in the lesson', () => {
    expect(subjectFromText('عملية البناء الضوئي في النبات')).toBe('science');
    expect(subjectFromText('جمع الكسور العشرية')).toBe('math');
    expect(subjectFromText('Photosynthesis in a plant')).toBe('science');
    expect(subjectFromText('موضوع عام')).toBe('general');
    expect(paletteFor(undefined)).toBe(SUBJECT_PALETTE.general);
  });
});

describe('icons', () => {
  it('every icon is a 24 grid vector with no network reference', () => {
    for (const name of ICON_NAMES) {
      const svg = iconSvg(name, '#123456');
      expect(svg).toContain('viewBox="0 0 24 24"');
      expect(svg).not.toMatch(/href|url\(/);
    }
  });
  it('a lesson word picks a matching icon, and an unknown word picks none', () => {
    expect(iconForText('عملية البناء الضوئي')).toBe('leaf');
    expect(iconForText('الشمس مصدر الضوء')).toBe('sun');
    expect(iconForText('كلام بلا معنى')).toBeNull();
  });
  it('an icon address is self-contained', () => {
    expect(iconDataUrl('atom', '#000000').startsWith('data:image/svg+xml')).toBe(true);
  });
});

describe('card fit and text', () => {
  const kinds: CardKind[] = ['title', 'concept', 'definition', 'example', 'steps', 'bullets', 'summary'];
  const long = 'كلمة مفتاحية طويلة جدا '.repeat(40);

  it('no card text is below 22px', () => {
    for (const kind of kinds) {
      const layout = layoutCard({ kind, title: 'عنوان الدرس', body: long, items: ['نقطة أولى', 'نقطة ثانية'] }, true, 700);
      for (const piece of layout.pieces) {
        if (piece.kind === 'text') expect(piece.fontSize, kind).toBeGreaterThanOrEqual(CARD_MIN_FONT);
      }
    }
  });

  it('card text stays inside the card at the measured height', () => {
    const layout = layoutCard({ kind: 'steps', title: 'خطوات التجربة', items: ['نضع العينة على الشريحة', 'نضيف قطرة ماء', 'ننظر تحت المجهر', 'نسجل ما نراه'] }, true, 700);
    for (const piece of layout.pieces) {
      if (piece.kind !== 'text') continue;
      expect(piece.x).toBeGreaterThanOrEqual(0);
      expect(piece.x + piece.w).toBeLessThanOrEqual(layout.w);
      expect(piece.y + measureText(piece.text, piece.w, piece.fontSize).height).toBeLessThanOrEqual(layout.h + 1);
    }
  });

  it('a steps card has one numbered badge per step', () => {
    const items = ['الأولى', 'الثانية', 'الثالثة'];
    const layout = layoutCard({ kind: 'steps', items }, true, 700);
    const badges = layout.pieces.filter((p) => p.kind === 'rect' && p.w === 40 && p.radius === 20);
    expect(badges).toHaveLength(items.length);
  });

  // Updated: content cards no longer have a box. The card chrome was removed on purpose
  // (cards.ts: "No card chrome"), so a content card is text plus a thin accent bar, with no shadow.
  it('a content card has no box: no shadow behind the text, only a thin accent bar', () => {
    const layout = layoutCard({ kind: 'concept', title: 'مفهوم', body: 'شرح قصير' }, true, 700);
    expect(layout.pieces.some((p) => p.kind === 'rect' && p.shadow === true)).toBe(false);
    const bar = layout.pieces[0];
    expect(bar.kind === 'rect' && bar.w <= 16).toBe(true);
  });

  it('Latin formulas inside Arabic text are isolated so their order holds', () => {
    const out = isolateLatinRuns('الناتج هو C₆H₁₂O₆ و O₂ بعد التفاعل');
    expect(out).toContain('⁦C₆H₁₂O₆⁩');
    const arrow = isolateLatinRuns('النتيجة 6CO₂ + 6H₂O → C₆H₁₂O₆');
    expect(arrow).toContain('⁦6CO₂ + 6H₂O → C₆H₁₂O₆⁩');
    expect(arrow).toContain('→');
  });

  it('title bands are full slide width and the summary too', () => {
    expect(layoutCard({ kind: 'title', title: 'الدرس' }, true).w).toBe(1520);
    expect(layoutCard({ kind: 'summary', body: 'خلاصة' }, true).w).toBe(1520);
  });
});
