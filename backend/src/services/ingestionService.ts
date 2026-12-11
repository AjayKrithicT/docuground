import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errors';
import { ALLOWED_EXTENSIONS, ALLOWED_MIME_TYPES } from '../constants/ingestion';
import { AppError } from '../errors/AppError';
import type { EmbeddingProvider } from '../interfaces/embeddingProvider';
import {
  beginDocumentVersionUpload,
  commitDocumentVersionReady,
  markDocumentVersionFailed,
} from '../repositories/documentRepository';
import { chunkDocumentBlocks } from './documentChunker';
import { parsePdfBuffer, parseTextOrMarkdownBuffer } from './pdfTableExtractor';
import type { DocumentSummaryDto } from '../types/api';
import type { EmbeddedChunkInput } from '../types/document';

export interface IngestUploadedFileInput {
  userId: string;
  tempFilePath: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  documentId?: string;
}

export function normalizeLogicalKey(filename: string): string {
  const base = path.basename(filename).trim().toLowerCase();
  return base.replace(/\s+/g, '_');
}

function resolveCanonicalMimeType(ext: string, reportedMimeType: string): string {
  if (ext === '.pdf') {
    return 'application/pdf';
  }
  if (ext === '.md') {
    return 'text/markdown';
  }
  if (ext === '.txt') {
    return 'text/plain';
  }
  return reportedMimeType;
}

export async function ingestUploadedDocument(
  input: IngestUploadedFileInput,
  embeddingProvider: EmbeddingProvider,
): Promise<DocumentSummaryDto> {
  const ext = path.extname(input.originalFilename).toLowerCase();

  try {
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new AppError(
        400,
        ERROR_CODES.UNSUPPORTED_FILE_TYPE,
        ERROR_MESSAGES.UNSUPPORTED_FILE_TYPE,
      );
    }

    if (input.mimeType && !ALLOWED_MIME_TYPES.has(input.mimeType.toLowerCase())) {
      throw new AppError(
        400,
        ERROR_CODES.UNSUPPORTED_FILE_TYPE,
        ERROR_MESSAGES.UNSUPPORTED_FILE_TYPE,
      );
    }

    const fileBuffer = await fs.readFile(input.tempFilePath);
    if (fileBuffer.length === 0) {
      throw new AppError(
        422,
        ERROR_CODES.SCANNED_PDF_UNSUPPORTED,
        'Uploaded file is empty.',
      );
    }

    if (ext === '.pdf') {
      const pdfHeader = fileBuffer.subarray(0, 5).toString('ascii');
      if (pdfHeader !== '%PDF-') {
        throw new AppError(
          400,
          ERROR_CODES.UNSUPPORTED_FILE_TYPE,
          'Invalid PDF file signature.',
        );
      }
    }

    const contentSha256 = createHash('sha256').update(fileBuffer).digest('hex');
    const baseFilename = path.basename(input.originalFilename);
    const logicalKey = normalizeLogicalKey(baseFilename);
    const canonicalMimeType = resolveCanonicalMimeType(ext, input.mimeType);

    const pending = await beginDocumentVersionUpload(input.userId, {
      documentId: input.documentId,
      logicalKey,
      title: baseFilename,
      originalFilename: baseFilename,
      mimeType: canonicalMimeType,
      fileSizeBytes: input.fileSizeBytes,
      contentSha256,
    });

    if (!pending) {
      throw new AppError(404, ERROR_CODES.DOCUMENT_NOT_FOUND, ERROR_MESSAGES.DOCUMENT_NOT_FOUND);
    }

    try {
      const parsed =
        ext === '.pdf'
          ? await parsePdfBuffer(fileBuffer)
          : parseTextOrMarkdownBuffer(fileBuffer);

      const chunks = chunkDocumentBlocks(parsed.blocks);
      if (chunks.length === 0) {
        throw new AppError(
          422,
          ERROR_CODES.SCANNED_PDF_UNSUPPORTED,
          ERROR_MESSAGES.SCANNED_PDF_UNSUPPORTED,
        );
      }

      const embeddings = await embeddingProvider.embedBatch(
        chunks.map((chunk) => chunk.content),
        'RETRIEVAL_DOCUMENT',
      );

      const embeddedChunks: EmbeddedChunkInput[] = chunks.map((chunk, idx) => {
        const vector = embeddings[idx];
        if (!vector) {
          throw new Error(`Missing embedding for chunk index ${idx}.`);
        }
        return {
          ...chunk,
          embedding: vector,
        };
      });

      return await commitDocumentVersionReady(input.userId, {
        documentId: pending.documentId,
        versionId: pending.versionId,
        pageCount: parsed.pageCount,
        chunks: embeddedChunks,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Document ingestion failed.';
      await markDocumentVersionFailed(
        input.userId,
        pending.documentId,
        pending.versionId,
        message,
      ).catch(() => undefined);
      throw err;
    }
  } finally {
    await fs.unlink(input.tempFilePath).catch(() => undefined);
  }
}
