import type { Pool } from 'pg'

export interface KnowledgePassage {
  documentId: string
  documentVersion: number
  documentHash: string
  chunkId: string
  chunkVersion: number
  chunkHash: string
  section: string | null
  excerpt: string
}

export async function workflowKnowledge(pool: Pool, workflowId: string, title: string): Promise<KnowledgePassage[]> {
  const tokens = [...new Set(title.toLowerCase().match(/[\p{L}]{4,}/gu) ?? [])].slice(0, 12)
  const found = tokens.length ? (await pool.query<{
    document_id: string; document_version: number; document_hash: string; chunk_id: string
    chunk_version: number; chunk_hash: string; section: string | null; content: string
  }>(`SELECT d.id document_id,d.version document_version,d.hash document_hash,c.id chunk_id,
    c.version chunk_version,c.hash chunk_hash,c.page_or_section section,c.content
    FROM editorial.knowledge_chunks c JOIN editorial.knowledge_documents d ON d.id=c.document_id
    CROSS JOIN LATERAL (SELECT to_tsquery('portuguese', $1) q) search
    WHERE d.status='indexed' AND to_tsvector('portuguese',c.normalized_content) @@ search.q
    ORDER BY ts_rank(to_tsvector('portuguese',c.normalized_content),search.q) DESC,c.id LIMIT 3`,
  [tokens.join(' | ')])).rows.map(r => ({ documentId: r.document_id, documentVersion: r.document_version,
    documentHash: r.document_hash, chunkId: r.chunk_id, chunkVersion: r.chunk_version, chunkHash: r.chunk_hash,
    section: r.section, excerpt: r.content.slice(0, 700) })) : []
  const saved = (await pool.query<{ knowledge_context: KnowledgePassage[] }>(
    `UPDATE editorial.finding_workflows SET knowledge_context=COALESCE(knowledge_context,$2::jsonb),updated_at=now()
      WHERE id=$1 RETURNING knowledge_context`, [workflowId,JSON.stringify(found)])).rows[0]
  return saved?.knowledge_context ?? []
}
