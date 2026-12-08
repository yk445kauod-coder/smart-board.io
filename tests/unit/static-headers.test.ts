import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('static security headers', () => {
  it('allows the same-origin studio iframe without allowing third-party framing', () => {
    const headers = readFileSync('public/_headers', 'utf8');
    expect(headers).toContain('X-Frame-Options: SAMEORIGIN');
    expect(headers).not.toContain('X-Frame-Options: DENY');
  });
});
