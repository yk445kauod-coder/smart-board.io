// @vitest-environment jsdom
import katex from 'katex';
import 'katex/contrib/mhchem';
import { describe, expect, it } from 'vitest';
import { detectFormat } from '../../services/ai/teacherAgent/richtext/format';
import { findMath } from '../../services/ai/teacherAgent/richtext/math';
import { markdownToHtml } from '../../services/ai/teacherAgent/richtext/markdown';
import { sanitizeRichHtml } from '../../services/ai/teacherAgent/richtext/sanitize';
import { renderRich } from '../../services/ai/teacherAgent/richtext/render';
import { extractJsonDetailed } from '../../services/ai/teacherAgent/schema';

const render = (source: string): string => markdownToHtml(source, katex, sanitizeRichHtml);

describe('prices are not maths', () => {
  it.each([
    'سعر الكتاب $5 و$10 ليس معادلة',
    'costs $5 and $10',
    'ثمن $5 و $10',
    'ثمن الكيلو $12 والعلبة $3.50',
  ])('keeps "%s" as text', async (text) => {
    expect(detectFormat(text)).toBe('plain');
    expect(findMath(text)).toEqual([]);
    const out = await renderRich(text);
    expect(out.format).toBe('plain');
    expect(out.html).not.toContain('katex');
  });

  it('still finds real maths next to a price', () => {
    expect(findMath('سعر $5 و $10 و$x$').map((s) => s.tex)).toEqual(['x']);
    expect(findMath('القيمة $x^2+1$ هنا').map((s) => s.tex)).toEqual(['x^2+1']);
    expect(findMath('$2 \\cdot 3$').map((s) => s.tex)).toEqual(['2 \\cdot 3']);
    expect(detectFormat('القيمة $x^2+1$ هنا')).toBe('latex');
  });
});

describe('task boxes and code blocks', () => {
  it('draws task boxes without form controls', () => {
    const html = render('- [x] تم\n- [ ] لم يتم');
    expect(html).not.toContain('<input');
    expect(html).toContain('<span class="tr-task tr-task-done"></span>');
    expect(html).toContain('<span class="tr-task"></span>');
  });

  it('draws task boxes when the line has bidi marks around the brackets', () => {
    const html = render('- \u2066[x]\u2069 تم\n- \u2066[ ]\u2069 لم يتم');
    expect(html).toContain('<span class="tr-task tr-task-done"></span>');
    expect(html).not.toContain('[x]');
  });

  it('keeps a fenced code block as a code block', () => {
    const html = render('```python\ndef rate(light):\n    return 0.8 * light\n```');
    expect(html).toContain('<pre class="tr-code" dir="ltr">');
    expect(html).toContain('tok-kw');
    expect(html).not.toContain('```');
  });

  it('keeps a fence inside a JSON string of a model reply', () => {
    const raw = '```json\n{"text":"```python\\ndef f():\\n    pass\\n```"}\n```';
    const parsed = extractJsonDetailed(raw);
    expect((parsed?.value as { text: string }).text).toContain('```python');
  });
});
