// Legacy server-side TTS used Gemini and is retired. Browser speech synthesis
// is the approved zero-cost path; a Workers AI TTS adapter can replace this
// route after its licence and quotas are verified.
export const onRequest = async (_context?: unknown) =>
  new Response(JSON.stringify({ error: { code: 'legacy_endpoint_removed', message: 'Use browser speech synthesis.' } }), {
    status: 410,
    headers: { 'content-type': 'application/json' },
  });
