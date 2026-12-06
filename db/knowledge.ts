import { sql } from 'drizzle-orm';
import type { Pool } from '@neondatabase/serverless';
import { withOrg, type OrgContext } from './scoped';
import type { KnowledgeDocumentSummary, KnowledgeHit, KnowledgeKind } from '../shared/knowledge/model';

interface CreateInput {
  title: string;
  kind: KnowledgeKind;
  sourceName: string;
  pages: number | null;
  text: string;
  chunks: string[];
  vectors: number[][];
  model: string;
}

function vectorLiteral(values: number[]): string {
  return `[${values.map((value) => Number.isFinite(value) ? value.toFixed(7) : '0').join(',')}]`;
}

export async function createKnowledgeDocument(
  pool: Pool,
  ctx: OrgContext,
  input: CreateInput,
): Promise<KnowledgeDocumentSummary> {
  if (input.chunks.length !== input.vectors.length) throw new Error('chunk/vector mismatch');
  return withOrg(pool, ctx, async (db) => {
    const inserted = await db.execute<{ id: string; created_at: Date | string }>(sql`
      insert into knowledge_documents (org_id, title, kind, source_name, pages, text, created_by)
      values (${ctx.orgId}::uuid, ${input.title}, ${input.kind}, ${input.sourceName}, ${input.pages}, ${input.text}, ${ctx.userId})
      returning id, created_at
    `);
    const row = inserted.rows[0];
    if (!row) throw new Error('knowledge document insert returned no row');
    const values = input.chunks.map((chunk, index) => sql`(
      ${ctx.orgId}::uuid,
      ${row.id}::uuid,
      ${index},
      ${chunk},
      ${vectorLiteral(input.vectors[index]!)}::vector,
      ${input.model}
    )`);
    await db.execute(sql`
      insert into knowledge_chunks (org_id, document_id, chunk_index, text, embedding, model)
      values ${sql.join(values, sql`, `)}
    `);
    return {
      id: row.id,
      title: input.title,
      kind: input.kind,
      sourceName: input.sourceName,
      pages: input.pages,
      chunks: input.chunks.length,
      createdAt: new Date(row.created_at).toISOString(),
    };
  });
}

export async function listKnowledgeDocuments(pool: Pool, ctx: OrgContext): Promise<KnowledgeDocumentSummary[]> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{
      id: string;
      title: string;
      kind: KnowledgeKind;
      source_name: string;
      pages: number | null;
      chunks: number | string;
      created_at: Date | string;
    }>(sql`
      select d.id, d.title, d.kind, d.source_name, d.pages,
             count(c.id)::int as chunks, d.created_at
      from knowledge_documents d
      left join knowledge_chunks c on c.document_id = d.id
      where d.org_id = ${ctx.orgId}::uuid
      group by d.id
      order by d.created_at desc
    `);
    return result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      sourceName: row.source_name,
      pages: row.pages,
      chunks: Number(row.chunks),
      createdAt: new Date(row.created_at).toISOString(),
    }));
  });
}

export async function deleteKnowledgeDocument(pool: Pool, ctx: OrgContext, id: string): Promise<boolean> {
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{ id: string }>(sql`
      delete from knowledge_documents
      where id = ${id}::uuid and org_id = ${ctx.orgId}::uuid
      returning id
    `);
    return result.rows.length > 0;
  });
}

export async function searchKnowledge(
  pool: Pool,
  ctx: OrgContext,
  embedding: number[],
  limit: number,
): Promise<KnowledgeHit[]> {
  const vector = vectorLiteral(embedding);
  return withOrg(pool, ctx, async (db) => {
    const result = await db.execute<{
      title: string;
      text: string;
      chunk_index: number;
      pages: number | null;
      score: number | string;
    }>(sql`
      select d.title, c.text, c.chunk_index, d.pages,
             1 - (c.embedding <=> ${vector}::vector) as score
      from knowledge_chunks c
      join knowledge_documents d on d.id = c.document_id
      where c.org_id = ${ctx.orgId}::uuid
      order by c.embedding <=> ${vector}::vector
      limit ${Math.max(1, Math.min(20, Math.floor(limit)))}
    `);
    return result.rows.map((row) => ({
      title: row.title,
      text: row.text,
      chunkIndex: row.chunk_index,
      pages: row.pages,
      score: Number(row.score),
    }));
  });
}
