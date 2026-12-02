import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamLesson } from '../../src/ai/stream';

function sse(body: string): Response {
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

describe('lesson stream client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('dispatches step and done events', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sse([
      'event: step',
      'data: {"index":0,"step":{"title":"مقدمة","say":"مرحبا","ops":[]},"commands":[]}',
      '',
      'event: done',
      'data: {"script":{"title":"الدرس","steps":[]},"provider":"mock","model":"m","latencyMs":12}',
      '',
    ].join('\n'))));
    const steps: number[] = [];
    const done = vi.fn();
    await streamLesson({
      orgId: 'org-1', token: 't', body: {}, signal: new AbortController().signal,
      onStep: (_step, _commands, index) => steps.push(index),
      onDone: done,
    });
    expect(steps).toEqual([0]);
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ provider: 'mock' }));
  });

  it('surfaces a coded server error event', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sse('event: error\ndata: {"code":"ai_unavailable","message":"ai_unavailable"}\n\n')));
    await expect(streamLesson({
      orgId: 'org-1', token: 't', body: {}, signal: new AbortController().signal,
      onStep: () => undefined,
      onDone: () => undefined,
    })).rejects.toMatchObject({ code: 'ai_unavailable', status: 502 });
  });

  it('rejects a stream that ends without done', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => sse('event: step\ndata: {"index":0,"step":{"title":"x","say":"y","ops":[]},"commands":[]}\n\n')));
    await expect(streamLesson({
      orgId: 'org-1', token: 't', body: {}, signal: new AbortController().signal,
      onStep: () => undefined,
      onDone: () => undefined,
    })).rejects.toMatchObject({ code: 'stream_interrupted' });
  });
});
