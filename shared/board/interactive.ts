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

/**
 * The model writes a self-contained HTML fragment. It is always wrapped with a
 * no-network CSP and rendered only inside a sandboxed iframe.
 */
export function interactiveDocument(html: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="referrer" content="no-referrer">`;
  if (/<head[\s>]/i.test(html)) {
    return html.replace(/<head([^>]*)>/i, `<head$1>${meta}<style>${SHELL_STYLE}</style>`);
  }
  if (/<html[\s>]/i.test(html)) {
    return html.replace(/<html([^>]*)>/i, `<html$1><head>${meta}<style>${SHELL_STYLE}</style></head>`);
  }
  return `<!doctype html><html dir="rtl"><head>${meta}<style>${SHELL_STYLE}</style></head><body>${html}</body></html>`;
}
