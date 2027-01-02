import { describe, expect, it } from 'vitest';
import { completeLegacyChat, readLegacyBody, streamLegacyChat } from '../../api/ai/legacy';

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

  it('never draws an offline lesson: no answer means no_ai_available', async () => {
    const env = { ENVIRONMENT: 'production', POLLINATIONS_ENABLED: '0' };
    await expect(completeLegacyChat(env, body)).rejects.toThrow('no_ai_available');
  });

  it('stream path also reports no_ai_available instead of a fake lesson', async () => {
    const chunks: string[] = [];
    const env = { ENVIRONMENT: 'production', POLLINATIONS_ENABLED: '0' };
    await expect(streamLegacyChat(env, body, (text) => chunks.push(text))).rejects.toThrow('no_ai_available');
    expect(chunks).toHaveLength(0);
  });
});
