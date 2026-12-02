import { describe, expect, it } from 'vitest';
import { DEFAULT_AI_LIMITS, parseAiLimits } from '../../shared/ai/quota';
import { isPlatformAdmin } from '../../shared/auth/platform';

describe('AI quota limits', () => {
  it('uses documented defaults when env values are absent', () => {
    expect(parseAiLimits({})).toEqual(DEFAULT_AI_LIMITS);
  });

  it('accepts positive integer overrides', () => {
    expect(parseAiLimits({
      AI_DAILY_PLATFORM_LIMIT: '12',
      AI_DAILY_ORG_LIMIT: '5',
      AI_DAILY_USER_LIMIT: '2',
    })).toEqual({ platform: 12, org: 5, user: 2 });
  });

  it('rejects zero, negative, fractional and non-numeric limits', () => {
    expect(parseAiLimits({
      AI_DAILY_PLATFORM_LIMIT: '0',
      AI_DAILY_ORG_LIMIT: '-3',
      AI_DAILY_USER_LIMIT: '1.5',
    })).toEqual(DEFAULT_AI_LIMITS);
  });
});

describe('platform admin allow-list', () => {
  const user = { id: 'user-1', email: 'Owner@Example.test' };

  it('matches emails case-insensitively and user ids exactly', () => {
    expect(isPlatformAdmin(user, { PLATFORM_ADMIN_EMAILS: 'other@example.test, owner@example.test' })).toBe(true);
    expect(isPlatformAdmin(user, { PLATFORM_ADMIN_USER_IDS: 'user-1' })).toBe(true);
  });

  it('denies everyone when the allow-list is empty or missing', () => {
    expect(isPlatformAdmin(user, {})).toBe(false);
    expect(isPlatformAdmin(user, { PLATFORM_ADMIN_EMAILS: 'someone@example.test' })).toBe(false);
  });
});
