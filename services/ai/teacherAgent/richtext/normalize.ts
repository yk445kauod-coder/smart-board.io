/**
 * Fixes the escaping mistakes a model makes when it writes LaTeX or Markdown inside a JSON string.
 * A string that went through JSON twice has doubled backslashes and escaped dollar signs.
 */
export function normalizeRichSource(value: unknown): string {
  return String(value ?? '')
    .replace(/\\\\\(/g, () => '\\(')
    .replace(/\\\\\)/g, () => '\\)')
    .replace(/\\\$\\\$/g, () => '$$')
    .replace(/\\\\(?=[a-zA-Z]{2,})/g, () => '\\')
    .trim();
}
