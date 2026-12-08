import { completeLegacyChat, readLegacyBody } from '../../api/ai/legacy';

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
    return Response.json({ error: 'rate_limited' }, { status: 429, headers: { 'cache-control': 'no-store' } });
  }
  const declared = Number(context.request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY) {
    return Response.json({ error: 'payload_too_large' }, { status: 413 });
  }
  try {
    const raw = await context.request.json();
    const body = readLegacyBody(raw);
    const result = await completeLegacyChat(context.env, body, context.request.signal);
    return Response.json(result, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'invalid_request';
    const status = /required|too long|must be/.test(message) ? 400 : 503;
    return Response.json({ error: message }, { status, headers: { 'cache-control': 'no-store' } });
  }
};


export const onRequest = onRequestPost;
