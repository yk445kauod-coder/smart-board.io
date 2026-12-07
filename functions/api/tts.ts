const buckets = new Map<string, { count: number; reset: number }>();
const MAX_BODY = 8 * 1024;

function allow(ip: string): boolean {
  const now = Date.now();
  const entry = buckets.get(ip);
  if (!entry || entry.reset < now) {
    buckets.set(ip, { count: 1, reset: now + 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= 30;
}

export const onRequestPost = async (context: any): Promise<Response> => {
  const ip = context.request.headers.get('cf-connecting-ip') ?? 'local';
  if (!allow(ip)) return Response.json({ error: 'rate_limited' }, { status: 429 });
  const declared = Number(context.request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY) return Response.json({ error: 'payload_too_large' }, { status: 413 });

  let body: { text?: string; language?: string };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: 'invalid_json' }, { status: 400 });
  }
  const text = String(body.text ?? '').trim();
  if (!text || text.length > 800) return Response.json({ error: 'text_required' }, { status: 400 });

  const key = context.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'tts_not_configured' }, { status: 503 });
  const model = context.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
  const language = String(body.language ?? 'ar').toLowerCase();
  const voiceName = language.startsWith('ar') ? 'Zephyr' : 'Puck';

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          },
        }),
        signal: context.request.signal,
      },
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return Response.json({ error: 'tts_unavailable' }, { status: 502 });
    }
    const inline = data?.candidates?.[0]?.content?.parts?.find((part: any) => part?.inlineData?.data)?.inlineData;
    if (!inline?.data) return Response.json({ error: 'tts_empty' }, { status: 502 });
    return Response.json(
      { audioData: inline.data, mimeType: inline.mimeType || 'audio/L16;rate=24000' },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch {
    return Response.json({ error: 'tts_unavailable' }, { status: 502 });
  }
};

