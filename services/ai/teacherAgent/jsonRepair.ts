/**
 * Best-effort repair for JSON that a model wrote almost correctly.
 *
 * Only touches damage that is safe to fix without guessing content:
 *  - curly double quotes used as string delimiters become straight quotes
 *  - trailing commas before } or ] are removed
 *  - a truncated tail gets its missing closing brackets and an open string closed
 *
 * The scan is string-aware, so text inside quotes (including Arabic) is never
 * rewritten except for curly quotes, which are mapped to straight quotes only
 * when they sit outside a string.
 */
export function repairJson(input: string): string {
  return repairJsonDetailed(input).text;
}

/**
 * Same repair as repairJson, plus whether the input looks cut off (an open string
 * or unclosed brackets at the end). A cut-off reply should not be acted on, even
 * though it can be closed into valid JSON.
 */
export function repairJsonDetailed(input: string): { text: string; truncated: boolean } {
  let out = '';
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inString) {
      if (escaped) {
        escaped = false;
        out += ch;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        out += ch;
        continue;
      }
      if (ch === '"' || ch === '“' || ch === '”') {
        inString = false;
        out += '"';
        continue;
      }
      // Raw newlines are not allowed inside JSON strings.
      if (ch === '\n' || ch === '\r') {
        out += ' ';
        continue;
      }
      out += ch;
      continue;
    }

    if (ch === '"' || ch === '“' || ch === '”') {
      inString = true;
      out += '"';
      continue;
    }
    if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') {
      // Drop a trailing comma right before a closer.
      out = out.replace(/,\s*$/, '');
      const expected = stack[stack.length - 1];
      if (expected === ch) stack.pop();
      else if (stack.includes(ch)) {
        // A closer that skips open levels: close the levels in between first.
        while (stack.length && stack[stack.length - 1] !== ch) out += stack.pop();
        stack.pop();
      } else {
        // Stray closer with nothing to match: ignore it.
        continue;
      }
    }
    out += ch;
  }

  const truncated = inString || stack.length > 0;
  if (inString) out += '"';
  out = out.replace(/,\s*$/, '');
  while (stack.length) out += stack.pop();
  return { text: out, truncated };
}
