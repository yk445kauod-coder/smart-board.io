import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('TAB brand', () => {
  it('uses TAB in the document title and app shell', () => {
    expect(readFileSync('index.html', 'utf8')).toContain('TAB — The AI Board');
    expect(readFileSync('src/app/components/Shell.tsx', 'utf8')).toContain('TAB');
  });

  it('publishes a large social card and canonical URL', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain('property="og:image" content="https://smartboard-eg.pages.dev/og-tab.png"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('rel="canonical" href="https://smartboard-eg.pages.dev/"');
  });
});
