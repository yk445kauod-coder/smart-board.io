// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import katex from 'katex';
import 'katex/contrib/mhchem';
import { describe, expect, it } from 'vitest';
import { detectFormat, escapeHtml, resolveFormat } from '../../services/ai/teacherAgent/richtext/format';
import { normalizeRichSource } from '../../services/ai/teacherAgent/richtext/normalize';
import { cleanMathSource, findMath, MAX_MATH_SPANS, mathHtml, mathStepsHtml } from '../../services/ai/teacherAgent/richtext/math';
import { createStepReveal, highlightChange, stepParts } from '../../services/ai/teacherAgent/richtext/steps';
import { markdownToHtml } from '../../services/ai/teacherAgent/richtext/markdown';
import { sanitizeRichHtml } from '../../services/ai/teacherAgent/richtext/sanitize';
import { latexToText, markdownToText, richToPlainText } from '../../services/ai/teacherAgent/richtext/plainText';
import { renderRich } from '../../services/ai/teacherAgent/richtext/render';

const passthrough = (html: string): string => sanitizeRichHtml(html);
const render = (source: string): string => markdownToHtml(source, katex, passthrough);

describe('format detection', () => {
  it('keeps ordinary text plain, even with a bare LaTeX word', () => {
    expect(detectFormat('مرحبا بيك يا أحمد')).toBe('plain');
    expect(detectFormat('the word \\frac alone')).toBe('plain');
    expect(detectFormat('costs $5 and $10 today')).toBe('plain');
  });

  it('detects math by its delimiters and chemistry by \\ce', () => {
    expect(detectFormat('الحل هو $x^2$')).toBe('latex');
    expect(detectFormat('\\(a+b\\)')).toBe('latex');
    expect(detectFormat('$$\\int_0^1 x\\,dx$$')).toBe('latex');
    expect(detectFormat('\\ce{H2O}')).toBe('latex');
  });

  it('detects Markdown from headings, lists, bold, tables and code', () => {
    expect(detectFormat('# العنوان')).toBe('markdown');
    expect(detectFormat('- أول بند\n- ثاني بند')).toBe('markdown');
    expect(detectFormat('هذا **مهم** جدا')).toBe('markdown');
    expect(detectFormat('| a | b |\n|---|---|\n| 1 | 2 |')).toBe('markdown');
    expect(detectFormat('```py\nprint(1)\n```')).toBe('markdown');
  });

  it('uses the requested format when one is given', () => {
    expect(resolveFormat('**bold**', 'plain')).toBe('plain');
    expect(resolveFormat('plain words', 'latex')).toBe('latex');
    expect(resolveFormat('plain words', 'nonsense')).toBe('plain');
  });
});

describe('JSON escape normalisation', () => {
  it('turns doubled backslashes back into single ones before commands', () => {
    expect(normalizeRichSource('$\\\\frac{1}{2}$')).toBe('$\\frac{1}{2}$');
    expect(normalizeRichSource('\\\\(x^2\\\\)')).toBe('\\(x^2\\)');
    expect(normalizeRichSource('\\$\\$x\\$\\$')).toBe('$$x$$');
  });

  it('leaves text without doubled escapes alone', () => {
    expect(normalizeRichSource('  سعر 5 جنيه  ')).toBe('سعر 5 جنيه');
  });
});

describe('math scanning and limits', () => {
  it('finds inline, display, paren and bracket math', () => {
    const spans = findMath('a $x$ b $$y$$ c \\(z\\) d \\[w\\]');
    expect(spans.map((span) => [span.tex, span.display])).toEqual([
      ['x', false],
      ['y', true],
      ['z', false],
      ['w', true],
    ]);
  });

  it('does not treat an escaped or money dollar as math', () => {
    expect(findMath('costs \\$5 and \\$6')).toEqual([]);
    expect(findMath('costs $5 and $10')).toEqual([]);
  });

  it('caps the number of formulas in one text', () => {
    const text = Array.from({ length: MAX_MATH_SPANS + 10 }, () => '$x$').join(' ');
    expect(findMath(text)).toHaveLength(MAX_MATH_SPANS);
  });

  it('turns Arabic punctuation and digits inside a formula into the ones KaTeX reads', () => {
    expect(cleanMathSource('x٬ y؛ z٫٥')).toBe('x, y; z.5');
  });
});

describe('LaTeX render, sanitise and error paths', () => {
  it('renders a valid formula as left-to-right KaTeX output', () => {
    const html = mathHtml(katex, '\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}', true);
    expect(html).toContain('class="tr-math tr-display"');
    expect(html).toContain('dir="ltr"');
    expect(html).toContain('katex');
  });

  it('shows an invalid formula as an error chip with its source, escaped', () => {
    const html = mathHtml(katex, '<img src=x onerror=alert(1)>\\frac{', false);
    expect(html).toContain('tr-math-error');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });

  it('refuses untrusted commands: no link or image is produced', () => {
    for (const tex of ['\\href{https://evil.example}{x}', '\\includegraphics{https://evil.example/a.png}', '\\url{https://evil.example}']) {
      const html = mathHtml(katex, tex, false);
      expect(html).not.toContain('href=');
      expect(html).not.toContain('<img');
      expect(html).not.toContain('<a ');
    }
  });

  it('shows a very long formula as a chip instead of drawing it', () => {
    expect(mathHtml(katex, 'x'.repeat(1300), false)).toContain('tr-math-error');
  });

  it('draws chemistry with \\ce and a light condition', () => {
    const html = mathHtml(katex, '\\ce{6CO2 + 6H2O ->[\\text{light}] C6H12O6 + 6O2}', true);
    expect(html).not.toContain('tr-math-error');
    expect(html).toContain('katex');
  });

  it('builds the reveal steps for an aligned equation', () => {
    const html = mathStepsHtml(katex, '\\begin{aligned}x+2&=5\\\\x&=3\\end{aligned}');
    expect(html.match(/class="tr-step"/g)).toHaveLength(2);
    expect(html).toContain('c2410c');
  });
});

describe('step reveal', () => {
  it('splits an aligned equation into ordered steps', () => {
    const { env, parts } = stepParts('\\begin{align*}a&=1\\\\ b&=2\\end{align*}');
    expect(env).toBe('align*');
    expect(parts).toHaveLength(2);
  });

  it('highlights only the term that changed', () => {
    expect(highlightChange('x+2=5', 'x=3')).toContain('\\textcolor{#c2410c}{=3}');
    expect(highlightChange('a', 'a')).toBe('a');
    expect(highlightChange('x', '\\frac{1}{')).toBe('\\frac{1}{');
  });

  it('reveals one step at a time and can reset', () => {
    const root = document.createElement('div');
    root.innerHTML = mathStepsHtml(katex, '\\begin{aligned}x&=1\\\\y&=2\\\\z&=3\\end{aligned}');
    const seen: number[] = [];
    const reveal = createStepReveal(root, { onStep: (index) => seen.push(index) });
    expect(reveal.total).toBe(3);
    expect(root.querySelectorAll('.tr-step-hidden')).toHaveLength(3);
    reveal.next();
    reveal.next();
    expect(reveal.shown).toBe(2);
    expect(root.querySelectorAll('.tr-step-hidden')).toHaveLength(1);
    expect(root.querySelector('.tr-step-active')?.getAttribute('data-step')).toBe('1');
    reveal.reset();
    expect(root.querySelectorAll('.tr-step-hidden')).toHaveLength(3);
    reveal.showAll();
    expect(reveal.next()).toBe(false);
    expect(seen).toEqual([0, 1]);
  });
});

describe('Markdown and XSS', () => {
  it('escapes raw script and event-handler HTML', () => {
    const html = render('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).not.toMatch(/<[^>]*onerror/);
    expect(html).toContain('&lt;img');
  });

  it('drops links with unsafe schemes and keeps safe ones with rel noopener', () => {
    expect(render('[x](javascript:alert(1))')).not.toContain('href');
    expect(render('[x](data:text/html,hi)')).not.toContain('href');
    const safe = render('[site](https://example.com)');
    expect(safe).toContain('href="https://example.com"');
    expect(safe).toContain('rel="noopener noreferrer nofollow"');
    expect(safe).toContain('target="_blank"');
  });

  it('allows only https and data raster images', () => {
    expect(render('![ok](https://example.com/a.png)')).toContain('src="https://example.com/a.png"');
    expect(render('![no](http://example.com/a.png)')).not.toContain('<img');
    expect(render('![svg](data:image/svg+xml;base64,PHN2Zy8+)')).not.toContain('<img');
    expect(render('![png](data:image/png;base64,iVBORw0KGgo=)')).toContain('data:image/png');
  });

  it('strips SVG, iframe, style and forms even when they reach the sanitiser', () => {
    const html = sanitizeRichHtml('<div onclick="x()">a</div><svg><script>x</script></svg><iframe src="//e"></iframe><span style="color:red">s</span><form action="/x"><input type="text"></form>');
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('style=');
    expect(html).not.toContain('<form');
    expect(html).not.toContain('type="text"');
  });

  it('keeps headings, tables, task lists and code, and colours code without raw HTML', () => {
    const html = render('# عنوان\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] تم\n\n```js\nconst a = "<b>";\n```');
    expect(html).toContain('<h1 dir="auto">');
    expect(html).toContain('<table>');
    expect(html).not.toContain('<input');
    expect(html).toContain('tr-task-done');
    expect(html).toContain('tok-kw');
    expect(html).not.toContain('<b>"');
  });

  it('puts formulas inside Markdown and keeps them out of Markdown parsing', () => {
    const html = render('القانون: $x_{1} * y$ و **مهم**');
    expect(html).toContain('tr-math');
    expect(html).toContain('<strong>مهم</strong>');
  });

  it('renders markdown through the public entry point with a dir on each block', async () => {
    const result = await renderRich('## الدرس\n\n- $\\frac{1}{2}$ جزء');
    expect(result.format).toBe('markdown');
    expect(result.html).toContain('dir="auto"');
    expect(result.html).toContain('tr-math');
  });

  it('shows plain text escaped, with line breaks kept', async () => {
    const result = await renderRich('a <b>x</b>\nسطر ثاني');
    expect(result.format).toBe('plain');
    expect(result.html).toContain('&lt;b&gt;');
    expect(result.html).toContain('<br />');
  });

  it('shows invalid LaTeX as a chip and never throws', async () => {
    const result = await renderRich('الحل $\\frac{1}{$ هنا');
    expect(result.format).toBe('latex');
    expect(result.html).toContain('tr-math-error');
  });
});

describe('bidi isolation', () => {
  it('keeps formula styling isolated and left-to-right in the stylesheet', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const css = readFileSync(resolve(here, '../../services/ai/teacherAgent/richtext/rich.css'), 'utf8');
    const block = css.slice(css.indexOf('.tr-math {'), css.indexOf('}', css.indexOf('.tr-math {')));
    expect(block).toContain('unicode-bidi: isolate');
    expect(block).toContain('direction: ltr');
  });

  it('marks every formula span left-to-right inside Arabic text', () => {
    const html = render('النص العربي $E=mc^2$ يكمل');
    expect(html).toMatch(/<span class="tr-math tr-inline" dir="ltr">/);
  });

  it('escapes HTML text helpers', () => {
    expect(escapeHtml('<a href="x">\'&\'</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});

describe('plain text for export', () => {
  it('turns formulas into readable text', () => {
    expect(latexToText('\\frac{a}{b}')).toBe('(a)/(b)');
    expect(latexToText('\\ce{H2O}')).toBe('H₂O');
    expect(latexToText('x^2')).toBe('x²');
    expect(latexToText('\\sqrt{2}')).toBe('√(2)');
  });

  it('removes Markdown syntax but keeps the words and list bullets', () => {
    expect(markdownToText('## عنوان\n- **أول**\n- [رابط](https://x.y)')).toBe('عنوان\n• أول\n• رابط');
  });

  it('keeps the spaces around a formula in a Markdown line', () => {
    expect(richToPlainText('المساحة **هي** $x^2$ فقط')).toBe('المساحة هي x² فقط');
  });
});
