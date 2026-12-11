import {
  CANDIDATE_POOL_LIMIT,
  FINAL_CONTEXT_CHUNKS,
  RRF_K,
} from '../constants/rag';
import { pool } from '../db/pool';
import type { ChunkType } from '../types/api';
import type { HybridRetrievalResult, RetrievedChunk } from '../types/chat';

interface HybridSearchRow {
  chunk_id: string;
  document_id: string;
  document_title: string;
  version_number: number;
  page_number: number;
  section_heading: string | null;
  chunk_type: ChunkType;
  content: string;
  cosine_similarity: number;
  lexical_score: number;
  rrf_score: number;
  max_cosine_similarity: number;
  lexical_match_count: number;
}

export interface HybridSearchParams {
  queryEmbedding: number[];
  queryText: string;
  documentIds?: string[];
}

export async function searchHybridChunks(
  userId: string,
  params: HybridSearchParams,
): Promise<HybridRetrievalResult> {
  const vectorLiteral = `[${params.queryEmbedding.join(',')}]`;
  const scopedDocIds =
    params.documentIds && params.documentIds.length > 0 ? params.documentIds : null;

  const queryParams: unknown[] = [
    userId,
    vectorLiteral,
    params.queryText,
    CANDIDATE_POOL_LIMIT,
    RRF_K,
    FINAL_CONTEXT_CHUNKS,
  ];

  let docScopeClause = '';
  if (scopedDocIds) {
    queryParams.push(scopedDocIds);
    docScopeClause = `AND d.id = ANY($${queryParams.length}::uuid[])`;
  }

  const sql = `
    WITH
    vector_candidates AS (
      SELECT
        c.id AS chunk_id,
        c.document_id,
        d.title AS document_title,
        dv.version_number,
        c.page_number,
        c.section_heading,
        c.chunk_type,
        c.content,
        (1.0 - (c.embedding <=> $2::vector))::float8 AS cosine_similarity,
        ROW_NUMBER() OVER (ORDER BY (c.embedding <=> $2::vector) ASC, c.id ASC) AS vector_rank
      FROM document_chunks c
      INNER JOIN documents d
        ON d.active_version_id = c.version_id
        AND d.id = c.document_id
      INNER JOIN document_versions dv
        ON dv.id = d.active_version_id
      WHERE c.user_id = $1
        AND d.user_id = $1
        AND dv.user_id = $1
        AND d.is_active = TRUE
        AND dv.is_active = TRUE
        AND c.is_active = TRUE
        ${docScopeClause}
      ORDER BY (c.embedding <=> $2::vector) ASC, c.id ASC
      LIMIT $4
    ),
    lexical_candidates AS (
      SELECT
        c.id AS chunk_id,
        c.document_id,
        d.title AS document_title,
        dv.version_number,
        c.page_number,
        c.section_heading,
        c.chunk_type,
        c.content,
        (1.0 - (c.embedding <=> $2::vector))::float8 AS cosine_similarity,
        ts_rank_cd(c.search_tsv, plainto_tsquery('english', $3))::float8 AS lexical_score,
        ROW_NUMBER() OVER (
          ORDER BY ts_rank_cd(c.search_tsv, plainto_tsquery('english', $3)) DESC, c.id ASC
        ) AS lexical_rank
      FROM document_chunks c
      INNER JOIN documents d
        ON d.active_version_id = c.version_id
        AND d.id = c.document_id
      INNER JOIN document_versions dv
        ON dv.id = d.active_version_id
      WHERE c.user_id = $1
        AND d.user_id = $1
        AND dv.user_id = $1
        AND d.is_active = TRUE
        AND dv.is_active = TRUE
        AND c.is_active = TRUE
        AND c.search_tsv @@ plainto_tsquery('english', $3)
        ${docScopeClause}
      ORDER BY lexical_score DESC, c.id ASC
      LIMIT $4
    ),
    merged AS (
      SELECT
        COALESCE(v.chunk_id, l.chunk_id) AS chunk_id,
        COALESCE(v.document_id, l.document_id) AS document_id,
        COALESCE(v.document_title, l.document_title) AS document_title,
        COALESCE(v.version_number, l.version_number) AS version_number,
        COALESCE(v.page_number, l.page_number) AS page_number,
        COALESCE(v.section_heading, l.section_heading) AS section_heading,
        COALESCE(v.chunk_type, l.chunk_type) AS chunk_type,
        COALESCE(v.content, l.content) AS content,
        COALESCE(v.cosine_similarity, l.cosine_similarity, 0.0)::float8 AS cosine_similarity,
        COALESCE(l.lexical_score, 0.0)::float8 AS lexical_score,
        (
          COALESCE(1.0 / ($5::float8 + v.vector_rank), 0.0) +
          COALESCE(1.0 / ($5::float8 + l.lexical_rank), 0.0)
        )::float8 AS rrf_score
      FROM vector_candidates v
      FULL OUTER JOIN lexical_candidates l
        ON v.chunk_id = l.chunk_id
    ),
    stats AS (
      SELECT
        COALESCE((SELECT MAX(cosine_similarity) FROM vector_candidates), 0.0)::float8 AS max_cosine_similarity,
        (SELECT COUNT(*)::int FROM lexical_candidates) AS lexical_match_count
    )
    SELECT
      m.chunk_id,
      m.document_id,
      m.document_title,
      m.version_number,
      m.page_number,
      m.section_heading,
      m.chunk_type,
      m.content,
      m.cosine_similarity,
      m.lexical_score,
      m.rrf_score,
      s.max_cosine_similarity,
      s.lexical_match_count
    FROM merged m
    CROSS JOIN stats s
    ORDER BY m.rrf_score DESC, m.cosine_similarity DESC, m.chunk_id ASC
    LIMIT $6
  `;

  const result = await pool.query<HybridSearchRow>(sql, queryParams);
  const firstRow = result.rows[0];

  if (!firstRow) {
    return {
      chunks: [],
      maxCosineSimilarity: 0,
      lexicalMatchCount: 0,
    };
  }

  const chunks: RetrievedChunk[] = result.rows.map((row) => ({
    chunkId: row.chunk_id,
    documentId: row.document_id,
    documentTitle: row.document_title,
    versionNumber: Number(row.version_number),
    pageNumber: Number(row.page_number),
    sectionHeading: row.section_heading,
    chunkType: row.chunk_type,
    content: row.content,
    cosineSimilarity: Number(row.cosine_similarity),
    lexicalScore: Number(row.lexical_score),
    rrfScore: Number(row.rrf_score),
  }));

  return {
    chunks,
    maxCosineSimilarity: Number(firstRow.max_cosine_similarity),
    lexicalMatchCount: Number(firstRow.lexical_match_count),
  };
}
