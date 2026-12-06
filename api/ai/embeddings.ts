import type { Env } from '../env';
import { RAG_DIMENSIONS, RAG_EMBEDDING_MODEL } from '../../shared/knowledge/model';

const BATCH_SIZE = 16;

function vectorsFrom(payload: unknown): number[][] {
  const record = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
  const result = record.result && typeof record.result === 'object' ? record.result as Record<string, unknown> : record;
  const data = result.data;
  if (!Array.isArray(data) || !data.every((item) => Array.isArray(item) && item.every((value) => typeof value === 'number'))) {
    throw new Error('embedding_response_invalid');
  }
  return data as number[][];
}

async function embedBatch(env: Env, texts: string[]): Promise<number[][]> {
  if (env.AI) {
    const payload = await env.AI.run(RAG_EMBEDDING_MODEL, { text: texts });
    return vectorsFrom(payload);
  }
  if (!env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_API_TOKEN) {
    throw new Error('embeddings_unavailable');
  }
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID)}/ai/run/${RAG_EMBEDDING_MODEL}`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ text: texts }),
    },
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`embedding_http_${response.status}`);
  return vectorsFrom(payload);
}

/** Embeds multilingual text with Workers AI's BGE-M3 model in bounded batches. */
export async function embedTexts(env: Env, texts: string[]): Promise<number[][]> {
  const clean = texts.map((text) => text.trim()).filter(Boolean);
  if (clean.length === 0) return [];
  const vectors: number[][] = [];
  for (let index = 0; index < clean.length; index += BATCH_SIZE) {
    const batch = clean.slice(index, index + BATCH_SIZE);
    const batchVectors = await embedBatch(env, batch);
    if (batchVectors.length !== batch.length) throw new Error('embedding_count_mismatch');
    for (const vector of batchVectors) {
      if (vector.length !== RAG_DIMENSIONS) throw new Error('embedding_dimension_mismatch');
      vectors.push(vector);
    }
  }
  return vectors;
}
