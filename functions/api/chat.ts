// Legacy endpoint retired in Phase 1. The supported API is the Hono Worker at
// /api/v1/chat/stream. Keeping this route disabled also removes the old Gemini
// fallback, which is not approved for this product.
export const onRequest = async (_context?: unknown) =>
  new Response(JSON.stringify({ error: { code: 'legacy_endpoint_removed', message: 'Use /api/v1/chat/stream.' } }), {
    status: 410,
    headers: { 'content-type': 'application/json' },
  });
