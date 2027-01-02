import { describe, expect, it } from 'vitest';
import { ByteLru, ENGINE_VERSION, pruneOrder, sequenceKey } from '../../services/ai/teacherAgent/model3d/cache';

describe('cache keys', () => {
  it('builds a stable key from engine, model, clip and tier', () => {
    expect(sequenceKey('cube', null, 'mid')).toBe(`${ENGINE_VERSION}|cube|turn|mid`);
    expect(sequenceKey('dna', 'twist', 'low')).toBe(`${ENGINE_VERSION}|dna|twist|low`);
  });

  it('gives different keys for different tiers and clips', () => {
    expect(sequenceKey('cube', null, 'low')).not.toBe(sequenceKey('cube', null, 'high'));
    expect(sequenceKey('cube', null, 'mid')).not.toBe(sequenceKey('cube', 'explode', 'mid'));
  });
});

describe('ByteLru', () => {
  it('evicts the least recently used entries to stay within budget', () => {
    const lru = new ByteLru<string>(100);
    lru.put('a', 'A', 40);
    lru.put('b', 'B', 40);
    expect(lru.get('a')).toBe('A');
    const evicted = lru.put('c', 'C', 40);
    expect(evicted).toEqual(['b']);
    expect(lru.has('b')).toBe(false);
    expect(lru.has('a')).toBe(true);
    expect(lru.has('c')).toBe(true);
    expect(lru.bytesUsed).toBeLessThanOrEqual(100);
  });

  it('does not evict when the new entry fits', () => {
    const lru = new ByteLru<number>(100);
    expect(lru.put('x', 1, 30)).toEqual([]);
    expect(lru.put('y', 2, 30)).toEqual([]);
    expect(lru.size).toBe(2);
  });

  it('shrinks when the budget is lowered', () => {
    const lru = new ByteLru<number>(200);
    lru.put('x', 1, 80);
    lru.put('y', 2, 80);
    lru.setBudget(100);
    lru.put('z', 3, 10);
    expect(lru.bytesUsed).toBeLessThanOrEqual(100);
  });
});

describe('pruneOrder', () => {
  it('lists oldest keys first until the total fits', () => {
    const out = pruneOrder(
      [
        { key: 'new', bytes: 50, lastUsed: 30 },
        { key: 'old', bytes: 50, lastUsed: 10 },
        { key: 'mid', bytes: 50, lastUsed: 20 },
      ],
      100,
    );
    expect(out).toEqual(['old']);
  });

  it('returns nothing when already under budget', () => {
    expect(pruneOrder([{ key: 'a', bytes: 10, lastUsed: 1 }], 100)).toEqual([]);
  });
});
