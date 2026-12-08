import { readLegacyBody, streamLegacyChat } from '../../../api/ai/legacy';

const buckets = new Map<string, { count: number; reset: number }>();
const MAX_BODY = 64 * 1024;

function allow(ip: string): boolean {
  const now = Date.now();
  const entry = buckets.get(ip);
  if (!entry || entry.reset < now) {
    buckets.set(ip, { count: 1, reset: now + 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= 20;
}

export const onRequestPost = async (context: any): Promise<Response> => {
  const ip = context.request.headers.get('cf-connecting-ip') ?? 'local';
  if (!allow(ip)) {
    return Response.json({ error: 'rate_limited' }, { status: 429 });
  }
  const declared = Number(context.request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY) {
    return Response.json({ error: 'payload_too_large' }, { status: 413 });
  }

  let body;
  try {
    body = readLegacyBody(await context.request.json());
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'invalid_request' }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const send = (event: string, data: unknown) =>
    writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));

  context.waitUntil((async () => {
    try {
      const result = await streamLegacyChat(
        context.env,
        body,
        (text) => void send('delta', { text }),
        context.request.signal,
      );
      await send('done', result);
    } catch (error) {
      await send('error', { message: error instanceof Error ? error.message : 'ai_unavailable' });
    } finally {
      await writer.close().catch(() => undefined);
    }
  })());

  return new Response(readable, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    },
  });
};
