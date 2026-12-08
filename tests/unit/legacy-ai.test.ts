import { describe, expect, it } from 'vitest';
import { completeLegacyChat, readLegacyBody, streamLegacyChat } from '../../api/ai/legacy';
import { textToBoardCommands } from '../../services/ai/omnirouter/providers';

const body = readLegacyBody({
  req: {
    mode: 'full-lesson',
    prompt: 'دورة الماء',
    language: 'ar',
    subject: 'Science',
    detail: 'brief',
  },
  system: 'system',
  user: 'user',
});

describe('legacy AI endpoint', () => {
  it('rejects malformed bodies', () => {
    expect(() => readLegacyBody(null)).toThrow();
    expect(() => readLegacyBody({ req: {}, system: 's', user: 'u' })).toThrow();
  });

  it('falls back to a deterministic offline lesson when providers are unavailable', async () => {
    const result = await completeLegacyChat({ ENVIRONMENT: 'test', AI_MOCK: '1' }, body);
    expect(result.provider).toBe('offline');
    expect(result.fallback).toBe(true);
    expect(textToBoardCommands(result.text).length).toBeGreaterThan(0);
  });

  it('streams the offline fallback as a complete result', async () => {
    const chunks: string[] = [];
    const result = await streamLegacyChat({ ENVIRONMENT: 'test', AI_MOCK: '1' }, body, (text) => chunks.push(text));
    expect(result.provider).toBe('offline');
    expect(textToBoardCommands(result.text).length).toBeGreaterThan(0);
  });
});
