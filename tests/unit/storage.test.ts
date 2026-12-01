import { describe, expect, it } from 'vitest';
import { MemoryStorage, STORAGE_CACHE_CONTROL, assertSafeKey } from '../../api/storage';

const bytes = (text: string) => new TextEncoder().encode(text).buffer;

describe('storage keys', () => {
  it('accepts org-scoped UUID keys', () => {
    expect(() => assertSafeKey('6845198e-4361-43bc-ba44-a9493d20a9ae/7663f42d-3263-4a97-90bf-c92a45cb5549.png')).not.toThrow();
  });

  it.each([
    '',
    '../secret',
    'org/../secret',
    'org//file.png',
    '/absolute.png',
    'org/file.png?x=1',
    'org\\file.png',
    `${'a'.repeat(302)}.png`,
  ])('rejects unsafe key %s', (key) => {
    expect(() => assertSafeKey(key)).toThrow('unsafe storage key');
  });
});

describe('MemoryStorage', () => {
  it('puts, lists, reads and deletes objects', async () => {
    const storage = new MemoryStorage();
    await storage.put('org-a/a.png', bytes('png'), 'image/png');
    await storage.put('org-a/b.pdf', bytes('pdf'), 'application/pdf');
    await storage.put('org-b/c.png', bytes('other'), 'image/png');

    const files = await storage.list('org-a/');
    expect(files.map((file) => file.key)).toEqual(['org-a/a.png', 'org-a/b.pdf']);
    expect(files[0]?.size).toBe(3);

    const result = await storage.get('org-a/a.png');
    expect(result.notModified).toBe(false);
    expect(result.object?.contentType).toBe('image/png');
    expect(result.object?.cacheControl).toBe(STORAGE_CACHE_CONTROL);
    expect(new TextDecoder().decode(result.object?.body)).toBe('png');
    expect((await storage.head('org-a/a.png'))?.size).toBe(3);
    expect(await storage.head('org-a/missing.png')).toBeNull();

    await storage.delete('org-a/a.png');
    expect((await storage.get('org-a/a.png')).object).toBeNull();
  });

  it('returns 304 when the etag matches and keeps immutable cache metadata', async () => {
    const storage = new MemoryStorage();
    await storage.put('org-a/a.png', bytes('png'), 'image/png');
    const first = await storage.get('org-a/a.png');
    const etag = first.object?.etag ?? '';
    expect(etag).toMatch(/^"memory-\d+"$/);
    expect(STORAGE_CACHE_CONTROL).toBe('private, max-age=31536000, immutable');
    const second = await storage.get('org-a/a.png', etag);
    expect(second.notModified).toBe(true);
    expect(second.object).toBeNull();
  });
});
