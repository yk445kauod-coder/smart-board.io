const CSP = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "script-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const SHELL_STYLE = 'html,body{margin:0;min-height:100%;font-family:system-ui,Tahoma,sans-serif;background:#fff;color:#0f172a}body{padding:12px;box-sizing:border-box}*{box-sizing:border-box}';

export interface InteractiveRuntime {
  p5?: string;
  matter?: string;
}

function runtimeScripts(runtime: InteractiveRuntime | undefined): string {
  if (!runtime) return '';
  const sources: Array<[string, string | undefined]> = [
    ['p5', runtime.p5],
    ['matter', runtime.matter],
  ];
  return sources
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([name, source]) => `<script data-smartboard-runtime="${name}">${source}</script>`)
    .join('');
}

/**
 * The model writes a self-contained HTML fragment. It is always wrapped with a
 * no-network CSP and rendered only inside a sandboxed iframe. Trusted p5/Matter
 * sources are injected before the generated scripts so simulations can draw
 * and simulate physics without a CDN.
 */
export function interactiveDocument(html: string, runtime?: InteractiveRuntime): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="referrer" content="no-referrer">`;
  const libs = runtimeScripts(runtime);
  if (/<head[\s>]/i.test(html)) {
    return html.replace(/<head([^>]*)>/i, `<head$1>${meta}<style>${SHELL_STYLE}</style>${libs}`);
  }
  if (/<html[\s>]/i.test(html)) {
    return html.replace(/<html([^>]*)>/i, `<html$1><head>${meta}<style>${SHELL_STYLE}</style>${libs}</head>`);
  }
  return `<!doctype html><html dir="rtl"><head>${meta}<style>${SHELL_STYLE}</style>${libs}</head><body>${html}</body></html>`;
}
