import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('TAB brand', () => {
  it('uses TAB in the document title and app shell', () => {
    expect(readFileSync('index.html', 'utf8')).toContain('TAB — The AI Board');
    expect(readFileSync('src/app/components/Shell.tsx', 'utf8')).toContain('TAB');
  });
});
