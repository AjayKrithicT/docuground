import type { PoolClient } from 'pg';
import { pool } from '../db/pool';
import type { DocumentStatus, DocumentSummaryDto, DocumentVersionDto } from '../types/api';
import type { AuditRow } from '../types/db';
import type { EmbeddedChunkInput } from '../types/document';

interface DocumentSummaryRow extends AuditRow {
  id: string;
  title: string;
  logical_key: string;
  active_version_id: string;
  version_number: number;
  original_filename: string;
  mime_type: string;
  file_size_bytes: string | number;
  page_count: number;
  chunk_count: string | number;
  status: DocumentStatus;
}

interface DocumentVersionRow extends AuditRow {
  id: string;
  document_id: string;
  version_number: number;
  original_filename: string;
  status: DocumentStatus;
  error_message: string | null;
  page_count: number | null;
  processed_at: Date | string | null;
}

export interface BeginVersionUploadInput {
  documentId?: string;
  logicalKey: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  contentSha256: string;
}

export interface PendingDocumentVersion {
  documentId: string;
  versionId: string;
  versionNumber: number;
}

export interface CommitVersionReadyInput {
  documentId: string;
  versionId: string;
  pageCount: number;
  chunks: EmbeddedChunkInput[];
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapSummaryRowToDto(row: DocumentSummaryRow): DocumentSummaryDto {
  return {
    id: row.id,
    title: row.title,
    logicalKey: row.logical_key,
    activeVersionId: row.active_version_id,
    versionNumber: Number(row.version_number),
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileSizeBytes: Number(row.file_size_bytes),
    pageCount: Number(row.page_count),
    chunkCount: Number(row.chunk_count),
    status: row.status,
    createdBy: row.created_by,
    createdAt: toIsoString(row.created_at),
    modifiedBy: row.modified_by,
    modifiedAt: toIsoString(row.modified_at),
    isActive: row.is_active,
  };
}

function mapVersionRowToDto(row: DocumentVersionRow): DocumentVersionDto {
  return {
    id: row.id,
    documentId: row.document_id,
    versionNumber: Number(row.version_number),
    originalFilename: row.original_filename,
    status: row.status,
    errorMessage: row.error_message,
    pageCount: row.page_count !== null ? Number(row.page_count) : null,
    processedAt: row.processed_at !== null ? toIsoString(row.processed_at) : null,
    createdBy: row.created_by,
    createdAt: toIsoString(row.created_at),
    modifiedBy: row.modified_by,
    modifiedAt: toIsoString(row.modified_at),
    isActive: row.is_active,
  };
}

const SUMMARY_SELECT_SQL = `
  SELECT
    d.id,
    d.title,
    d.logical_key,
    d.active_version_id,
    dv.version_number,
    dv.original_filename,
    dv.mime_type,
    dv.file_size_bytes,
    COALESCE(dv.page_count, 0) AS page_count,
    COUNT(dc.id) AS chunk_count,
    dv.status,
    d.created_by,
    d.created_at,
    d.modified_by,
    d.modified_at,
    d.is_active
  FROM documents d
  INNER JOIN document_versions dv
    ON dv.id = d.active_version_id
    AND dv.user_id = $1
    AND dv.is_active = TRUE
  LEFT JOIN document_chunks dc
    ON dc.version_id = dv.id
    AND dc.user_id = $1
    AND dc.is_active = TRUE
`;

export async function listActiveDocuments(userId: string): Promise<DocumentSummaryDto[]> {
  const result = await pool.query<DocumentSummaryRow>(
    `${SUMMARY_SELECT_SQL}
     WHERE d.user_id = $1
       AND d.is_active = TRUE
     GROUP BY
       d.id,
       dv.version_number,
       dv.original_filename,
       dv.mime_type,
       dv.file_size_bytes,
       dv.page_count,
       dv.status
     ORDER BY d.modified_at DESC`,
    [userId],
  );

  return result.rows.map(mapSummaryRowToDto);
}

export async function getDocumentSummary(
  userId: string,
  documentId: string,
): Promise<DocumentSummaryDto | null> {
  const result = await pool.query<DocumentSummaryRow>(
    `${SUMMARY_SELECT_SQL}
     WHERE d.user_id = $1
       AND d.id = $2
       AND d.is_active = TRUE
     GROUP BY
       d.id,
       dv.version_number,
       dv.original_filename,
       dv.mime_type,
       dv.file_size_bytes,
       dv.page_count,
       dv.status
     LIMIT 1`,
    [userId, documentId],
  );

  const row = result.rows[0];
  return row ? mapSummaryRowToDto(row) : null;
}

export async function listDocumentVersions(
  userId: string,
  documentId: string,
): Promise<DocumentVersionDto[] | null> {
  const docCheck = await pool.query<{ id: string }>(
    `SELECT id
     FROM documents
     WHERE user_id = $1 AND id = $2 AND is_active = TRUE
     LIMIT 1`,
    [userId, documentId],
  );

  if (docCheck.rows.length === 0) {
    return null;
  }

  const result = await pool.query<DocumentVersionRow>(
    `SELECT
       id,
       document_id,
       version_number,
       original_filename,
       status,
       error_message,
       page_count,
       processed_at,
       created_by,
       created_at,
       modified_by,
       modified_at,
       is_active
     FROM document_versions
     WHERE user_id = $1 AND document_id = $2
     ORDER BY version_number DESC`,
    [userId, documentId],
  );

  return result.rows.map(mapVersionRowToDto);
}

export async function beginDocumentVersionUpload(
  userId: string,
  input: BeginVersionUploadInput,
): Promise<PendingDocumentVersion | null> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    let documentId: string;

    if (input.documentId) {
      const existingDoc = await client.query<{ id: string }>(
        `SELECT id
         FROM documents
         WHERE user_id = $1 AND id = $2 AND is_active = TRUE
         FOR UPDATE`,
        [userId, input.documentId],
      );
      const found = existingDoc.rows[0];
      if (!found) {
        await client.query('ROLLBACK');
        return null;
      }
      documentId = found.id;
    } else {
      const existingByKey = await client.query<{ id: string }>(
        `SELECT id
         FROM documents
         WHERE user_id = $1 AND logical_key = $2 AND is_active = TRUE
         FOR UPDATE`,
        [userId, input.logicalKey],
      );
      const found = existingByKey.rows[0];
      if (found) {
        documentId = found.id;
      } else {
        const insertedDoc = await client.query<{ id: string }>(
          `INSERT INTO documents (user_id, title, logical_key, active_version_id, created_by, modified_by)
           VALUES ($1, $2, $3, NULL, $1, $1)
           RETURNING id`,
          [userId, input.title, input.logicalKey],
        );
        const createdDoc = insertedDoc.rows[0];
        if (!createdDoc) {
          throw new Error('Failed to create logical document record.');
        }
        documentId = createdDoc.id;
      }
    }

    const versionSeq = await client.query<{ next_version: number }>(
      `SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
       FROM document_versions
       WHERE user_id = $1 AND document_id = $2`,
      [userId, documentId],
    );
    const versionNumber = Number(versionSeq.rows[0]?.next_version ?? 1);

    const insertedVersion = await client.query<{ id: string }>(
      `INSERT INTO document_versions (
         document_id,
         user_id,
         version_number,
         original_filename,
         mime_type,
         file_size_bytes,
         content_sha256,
         status,
         created_by,
         modified_by
       )
       VALUES ($2, $1, $3, $4, $5, $6, $7, 'PROCESSING', $1, $1)
       RETURNING id`,
      [
        userId,
        documentId,
        versionNumber,
        input.originalFilename,
        input.mimeType,
        input.fileSizeBytes,
        input.contentSha256,
      ],
    );

    const versionRow = insertedVersion.rows[0];
    if (!versionRow) {
      throw new Error('Failed to create document version record.');
    }

    await client.query('COMMIT');
    return {
      documentId,
      versionId: versionRow.id,
      versionNumber,
    };
  } catch (err: unknown) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function insertChunksInBatches(
  client: PoolClient,
  userId: string,
  documentId: string,
  versionId: string,
  chunks: EmbeddedChunkInput[],
): Promise<void> {
  const chunkBatchSize = 50;

  for (let start = 0; start < chunks.length; start += chunkBatchSize) {
    const batch = chunks.slice(start, start + chunkBatchSize);
    const values: unknown[] = [userId, documentId, versionId];
    const placeholders: string[] = [];

    for (const chunk of batch) {
      const baseIdx = values.length + 1;
      values.push(
        chunk.chunkIndex,
        chunk.pageNumber,
        chunk.sectionHeading,
        chunk.chunkType,
        chunk.content,
        chunk.tokenCount,
        `[${chunk.embedding.join(',')}]`,
      );
      placeholders.push(
        `($2, $3, $1, $${baseIdx}, $${baseIdx + 1}, $${baseIdx + 2}, $${baseIdx + 3}, $${baseIdx + 4}, $${baseIdx + 5}, $${baseIdx + 6}::vector, $1, $1)`,
      );
    }

    await client.query(
      `INSERT INTO document_chunks (
         document_id,
         version_id,
         user_id,
         chunk_index,
         page_number,
         section_heading,
         chunk_type,
         content,
         token_count,
         embedding,
         created_by,
         modified_by
       )
       VALUES ${placeholders.join(', ')}`,
      values,
    );
  }
}

export async function commitDocumentVersionReady(
  userId: string,
  input: CommitVersionReadyInput,
): Promise<DocumentSummaryDto> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await insertChunksInBatches(
      client,
      userId,
      input.documentId,
      input.versionId,
      input.chunks,
    );

    await client.query(
      `UPDATE document_versions
       SET status = 'READY',
           page_count = $4,
           processed_at = NOW(),
           modified_by = $1
       WHERE user_id = $1 AND document_id = $2 AND id = $3`,
      [userId, input.documentId, input.versionId, input.pageCount],
    );

    await client.query(
      `UPDATE document_versions
       SET is_active = FALSE,
           modified_by = $1
       WHERE user_id = $1 AND document_id = $2 AND id != $3`,
      [userId, input.documentId, input.versionId],
    );

    await client.query(
      `UPDATE documents
       SET active_version_id = $3,
           modified_by = $1
       WHERE user_id = $1 AND id = $2`,
      [userId, input.documentId, input.versionId],
    );

    await client.query(
      `DELETE FROM document_chunks
       WHERE user_id = $1 AND document_id = $2 AND version_id != $3`,
      [userId, input.documentId, input.versionId],
    );

    await client.query('COMMIT');
  } catch (err: unknown) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  const summary = await getDocumentSummary(userId, input.documentId);
  if (!summary) {
    throw new Error('Committed document summary could not be loaded.');
  }
  return summary;
}

export async function markDocumentVersionFailed(
  userId: string,
  documentId: string,
  versionId: string,
  errorMessage: string,
): Promise<void> {
  await pool.query(
    `UPDATE document_versions
     SET status = 'FAILED',
         is_active = FALSE,
         error_message = $4,
         modified_by = $1
     WHERE user_id = $1 AND document_id = $2 AND id = $3`,
    [userId, documentId, versionId, errorMessage.slice(0, 1000)],
  );
}

export async function hardDeleteDocument(
  userId: string,
  documentId: string,
): Promise<boolean> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await client.query<{ id: string }>(
      `DELETE FROM documents
       WHERE user_id = $1 AND id = $2
       RETURNING id`,
      [userId, documentId],
    );
    await client.query('COMMIT');
    return (result.rowCount ?? 0) > 0;
  } catch (err: unknown) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
