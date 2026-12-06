export const KNOWLEDGE_KINDS = ['pdf', 'docx', 'txt', 'text'] as const;
export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number];

export const RAG_EMBEDDING_MODEL = '@cf/baai/bge-m3';
export const RAG_DIMENSIONS = 1024;
export const RAG_CHUNK_CHARS = 1200;
export const RAG_CHUNK_OVERLAP = 150;
export const RAG_MAX_CHUNKS_PER_DOC = 120;
export const RAG_TOP_K = 6;
export const RAG_MAX_CONTEXT_CHARS = 9000;

export interface KnowledgeDocumentSummary {
  id: string;
  title: string;
  kind: KnowledgeKind;
  sourceName: string;
  pages: number | null;
  chunks: number;
  createdAt: string;
}

export interface KnowledgeHit {
  title: string;
  text: string;
  chunkIndex: number;
  pages: number | null;
  score: number;
}
