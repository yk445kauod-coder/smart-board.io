import { describe, expect, it } from 'vitest';
import { saveRetryDelay, shouldRetrySave } from '../../src/app/savePolicy';

describe('board save policy', () => {
  it('retries transient failures but stops on permanent ones', () => {
    for (const status of [0, 429, 500, 502, 503, 504]) expect(shouldRetrySave(status)).toBe(true);
    for (const status of [400, 401, 403, 404, 409, 413, 415, 422]) expect(shouldRetrySave(status)).toBe(false);
  });

  it('backs off from 2s to a 30s ceiling', () => {
    expect(saveRetryDelay(0)).toBe(2_000);
    expect(saveRetryDelay(1)).toBe(4_000);
    expect(saveRetryDelay(2)).toBe(8_000);
    expect(saveRetryDelay(3)).toBe(16_000);
    expect(saveRetryDelay(4)).toBe(30_000);
    expect(saveRetryDelay(99)).toBe(30_000);
  });
});
