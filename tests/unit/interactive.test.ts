import { describe, expect, it } from 'vitest';
import { emptyDoc } from '../../shared/board/model';
import { parseLessonScript, opsToCommands, isSafeInteractiveHtml } from '../../shared/ai/protocol';
import { interactiveDocument } from '../../shared/board/interactive';
import { SIMULATION_PRESETS } from '../../src/board/simulationPresets';

const html = '<canvas id="c" width="320" height="200"></canvas><button id="b">تشغيل</button><script>document.getElementById("b").onclick=()=>{};</script>';

describe('interactive board content', () => {
  it('accepts a self-contained canvas/script fragment and produces an element', () => {
    const script = parseLessonScript({
      steps: [{ title: 'تجربة', say: 'جرّب', ops: [{ op: 'interactive', title: 'دورة الماء', html }] }],
    }, { requireVisual: true });
    const elements = opsToCommands(script, emptyDoc())
      .flatMap((command) => (command.type === 'element.add' ? [command.element] : []));
    expect(elements).toHaveLength(1);
    expect(elements[0]?.kind).toBe('interactive');
  });

  it('rejects network, parent access, and external scripts', () => {
    expect(isSafeInteractiveHtml('<script src="https://example.com/x.js"></script>')).toBe(false);
    expect(isSafeInteractiveHtml('<script>fetch("/api")</script>')).toBe(false);
    expect(isSafeInteractiveHtml('<script>window.parent.document.body.innerHTML=""</script>')).toBe(false);
    expect(isSafeInteractiveHtml('<iframe src="https://example.com"></iframe>')).toBe(false);
  });

  it('injects trusted p5/Matter before generated scripts', () => {
    const wrapped = interactiveDocument(html, { p5: 'window.__p5=1;', matter: 'window.__matter=1;' });
    expect(wrapped).toContain('data-smartboard-runtime="p5"');
    expect(wrapped).toContain('data-smartboard-runtime="matter"');
    expect(wrapped.indexOf('window.__p5=1')).toBeLessThan(wrapped.indexOf(html));
    expect(interactiveDocument(html)).not.toContain('data-smartboard-runtime');
  });

  it('ships safe professional presets under the element limit', () => {
    expect(SIMULATION_PRESETS.length).toBeGreaterThanOrEqual(6);
    for (const preset of SIMULATION_PRESETS) {
      expect(preset.html.length).toBeLessThan(120_000);
      expect(isSafeInteractiveHtml(preset.html)).toBe(true);
      expect(preset.html).toContain('p5(');
    }
    expect(SIMULATION_PRESETS.some((preset) => preset.id === 'water-cycle')).toBe(true);
    expect(SIMULATION_PRESETS.some((preset) => preset.id === 'periodic-table')).toBe(true);
  });

  it('wraps content in a no-network CSP and injects into a full document', () => {
    const wrapped = interactiveDocument(html);
    expect(wrapped).toContain("connect-src 'none'");
    expect(wrapped).toContain('<body>');
    const full = interactiveDocument(`<!doctype html><html><head><title>x</title></head><body>${html}</body></html>`);
    expect(full.match(/Content-Security-Policy/g)).toHaveLength(1);
    expect(full).toContain('<title>x</title>');
  });
});
