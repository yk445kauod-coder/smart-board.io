import { describe, expect, it } from 'vitest';
import { emptyDoc } from '../../shared/board/model';
import { parseLessonScript, opsToCommands, isSafeInteractiveHtml } from '../../shared/ai/protocol';
import { interactiveDocument } from '../../shared/board/interactive';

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

  it('wraps content in a no-network CSP and injects into a full document', () => {
    const wrapped = interactiveDocument(html);
    expect(wrapped).toContain("connect-src 'none'");
    expect(wrapped).toContain('<body>');
    const full = interactiveDocument(`<!doctype html><html><head><title>x</title></head><body>${html}</body></html>`);
    expect(full.match(/Content-Security-Policy/g)).toHaveLength(1);
    expect(full).toContain('<title>x</title>');
  });
});
