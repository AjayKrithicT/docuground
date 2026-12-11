import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app';
import { AUTH_COOKIE_NAME } from '../src/constants/auth';
import { ERROR_CODES } from '../src/constants/errors';
import { EMBEDDING_DIMENSIONS } from '../src/constants/ingestion';
import { closePool, pool } from '../src/db/pool';
import type { EmbeddingProvider, EmbeddingTaskType } from '../src/interfaces/embeddingProvider';
import { l2Normalize } from '../src/providers/geminiEmbeddingProvider';
import type { ApiErrorResponse, ApiSuccessResponse, DocumentSummaryDto, UserDto } from '../src/types/api';
import { buildMinimalPdf } from './helpers/minimalPdf';

class StubEmbeddingProvider implements EmbeddingProvider {
  public readonly modelName = 'stub-embedding-001';
  public readonly dimensions = EMBEDDING_DIMENSIONS;

  public async embedBatch(texts: string[], _taskType: EmbeddingTaskType): Promise<number[][]> {
    return texts.map((text) => this.makeDeterministicVector(text));
  }

  public async embedQuery(text: string): Promise<number[]> {
    return this.makeDeterministicVector(text);
  }

  private makeDeterministicVector(text: string): number[] {
    const digest = createHash('sha256').update(text).digest();
    const raw = new Array<number>(this.dimensions);
    for (let i = 0; i < this.dimensions; i += 1) {
      const byte = digest[i % digest.length] ?? 1;
      raw[i] = ((byte / 255) - 0.5) * 2 + (i === 0 ? 1 : 0);
    }
    return l2Normalize(raw);
  }
}

function extractCookiePair(response: Response): string {
  const cookie = response.headers
    .getSetCookie()
    .find((header) => header.startsWith(`${AUTH_COOKIE_NAME}=`));
  assert.ok(cookie, 'Expected auth cookie');
  const pair = cookie.split(';')[0];
  assert.ok(pair);
  return pair;
}

function buildPdfMultipartForm(pdfBuffer: Buffer, filename: string): FormData {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
  form.append('file', blob, filename);
  return form;
}

describe('Document Ingestion, Atomic Versioning & Hard Delete Integration Tests', () => {
  let server: Server;
  let baseUrl = '';
  const createdUserIds: string[] = [];

  const testRunId = randomUUID().slice(0, 8);
  const isolatedUploadDir = path.join(os.tmpdir(), `docuground-docs-test-${testRunId}`);
  let userACookie = '';
  let userAId = '';
  let userBCookie = '';

  let policyDocId = '';
  let v1Id = '';
  let v2Id = '';

  before(async () => {
    const app = createApp({
      embeddingProvider: new StubEmbeddingProvider(),
      uploadDir: isolatedUploadDir,
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `docs-a-${testRunId}@example.com`,
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(regA.status, 201);
    const bodyA = (await regA.json()) as ApiSuccessResponse<UserDto>;
    userAId = bodyA.data.id;
    createdUserIds.push(userAId);
    userACookie = extractCookiePair(regA);

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `docs-b-${testRunId}@example.com`,
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(regB.status, 201);
    const bodyB = (await regB.json()) as ApiSuccessResponse<UserDto>;
    createdUserIds.push(bodyB.data.id);
    userBCookie = extractCookiePair(regB);
  });

  after(async () => {
    try {
      if (createdUserIds.length > 0) {
        await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
      }
      await fs.rm(isolatedUploadDir, { recursive: true, force: true });
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
      await closePool();
    }
  });

  it('ingests PDF v1 (201) and cleans up temp upload files', async () => {
    const v1Pdf = buildMinimalPdf([
      [
        { x: 50, y: 740, text: 'Termination Policy', fontSize: 14 },
        { x: 50, y: 710, text: 'Notice period is 30 days for all standard contracts.', fontSize: 11 },
      ],
    ]);

    const filesBefore = await fs.readdir(isolatedUploadDir).catch(() => []);

    const response = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: buildPdfMultipartForm(v1Pdf, 'policy.pdf'),
    });
    assert.equal(response.status, 201);

    const body = (await response.json()) as ApiSuccessResponse<DocumentSummaryDto>;
    assert.equal(body.data.versionNumber, 1);
    assert.equal(body.data.status, 'READY');
    assert.equal(body.data.pageCount, 1);
    assert.ok(body.data.chunkCount >= 1);
    assert.equal(body.data.createdBy, userAId);
    assert.equal(body.data.modifiedBy, userAId);

    policyDocId = body.data.id;
    v1Id = body.data.activeVersionId;

    const filesAfter = await fs.readdir(isolatedUploadDir).catch(() => []);
    assert.equal(filesAfter.length, filesBefore.length);
  });

  it('performs atomic v1 -> v2 cutover on matching filename upload', async () => {
    const v2Pdf = buildMinimalPdf([
      [
        { x: 50, y: 740, text: 'Termination Policy Updated', fontSize: 14 },
        { x: 50, y: 710, text: 'Notice period is 60 days effective immediately for all contracts.', fontSize: 11 },
      ],
    ]);

    const response = await fetch(`${baseUrl}/api/documents`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: buildPdfMultipartForm(v2Pdf, 'policy.pdf'),
    });
    assert.equal(response.status, 201);

    const body = (await response.json()) as ApiSuccessResponse<DocumentSummaryDto>;
    assert.equal(body.data.id, policyDocId);
    assert.equal(body.data.versionNumber, 2);
    assert.equal(body.data.status, 'READY');
    assert.notEqual(body.data.activeVersionId, v1Id);
    v2Id = body.data.activeVersionId;

    const v1ChunksRes = await pool.query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM document_chunks WHERE version_id = $1',
      [v1Id],
    );
    assert.equal(Number(v1ChunksRes.rows[0]?.count ?? -1), 0);

    const v2ChunksRes = await pool.query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM document_chunks WHERE version_id = $1',
      [v2Id],
    );
    assert.ok(Number(v2ChunksRes.rows[0]?.count ?? 0) >= 1);

    const versionsRes = await pool.query<{
      id: string;
      version_number: number;
      status: string;
      is_active: boolean;
    }>(
      'SELECT id, version_number, status, is_active FROM document_versions WHERE document_id = $1 ORDER BY version_number ASC',
      [policyDocId],
    );
    assert.equal(versionsRes.rows.length, 2);
    assert.equal(versionsRes.rows[0]?.is_active, false);
    assert.equal(versionsRes.rows[1]?.id, v2Id);
    assert.equal(versionsRes.rows[1]?.status, 'READY');
    assert.equal(versionsRes.rows[1]?.is_active, true);
  });

  it('preserves active v2 if explicit v3 upload fails as scanned PDF (422)', async () => {
    const scannedPdf = buildMinimalPdf([[{ x: 50, y: 700, text: 'Too short' }]]);

    const response = await fetch(`${baseUrl}/api/documents/${policyDocId}/versions`, {
      method: 'POST',
      headers: { Cookie: userACookie },
      body: buildPdfMultipartForm(scannedPdf, 'policy.pdf'),
    });
    assert.equal(response.status, 422);

    const errBody = (await response.json()) as ApiErrorResponse;
    assert.equal(errBody.error.code, ERROR_CODES.SCANNED_PDF_UNSUPPORTED);

    const listRes = await fetch(`${baseUrl}/api/documents`, {
      headers: { Cookie: userACookie },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as ApiSuccessResponse<DocumentSummaryDto[]>;
    assert.equal(listBody.data.length, 1);
    assert.equal(listBody.data[0]?.activeVersionId, v2Id);
    assert.equal(listBody.data[0]?.versionNumber, 2);

    const v3Row = await pool.query<{ status: string; is_active: boolean }>(
      'SELECT status, is_active FROM document_versions WHERE document_id = $1 AND version_number = 3',
      [policyDocId],
    );
    assert.equal(v3Row.rows[0]?.status, 'FAILED');
    assert.equal(v3Row.rows[0]?.is_active, false);
  });

  it('enforces cross-tenant 404 isolation on DELETE and document listings', async () => {
    const listB = await fetch(`${baseUrl}/api/documents`, {
      headers: { Cookie: userBCookie },
    });
    assert.equal(listB.status, 200);
    const listBBody = (await listB.json()) as ApiSuccessResponse<DocumentSummaryDto[]>;
    assert.deepEqual(listBBody.data, []);

    const deleteB = await fetch(`${baseUrl}/api/documents/${policyDocId}`, {
      method: 'DELETE',
      headers: { Cookie: userBCookie },
    });
    assert.equal(deleteB.status, 404);
    const deleteBBody = (await deleteB.json()) as ApiErrorResponse;
    assert.equal(deleteBBody.error.code, ERROR_CODES.DOCUMENT_NOT_FOUND);

    const docStillExists = await pool.query<{ id: string }>(
      'SELECT id FROM documents WHERE id = $1',
      [policyDocId],
    );
    assert.equal(docStillExists.rows.length, 1);
  });

  it('cascades hard delete across documents, document_versions, and document_chunks (204)', async () => {
    const deleteA = await fetch(`${baseUrl}/api/documents/${policyDocId}`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    assert.equal(deleteA.status, 204);

    const docsCount = await pool.query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM documents WHERE id = $1',
      [policyDocId],
    );
    const versionsCount = await pool.query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM document_versions WHERE document_id = $1',
      [policyDocId],
    );
    const chunksCount = await pool.query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM document_chunks WHERE document_id = $1',
      [policyDocId],
    );

    assert.equal(Number(docsCount.rows[0]?.count ?? -1), 0);
    assert.equal(Number(versionsCount.rows[0]?.count ?? -1), 0);
    assert.equal(Number(chunksCount.rows[0]?.count ?? -1), 0);
  });
});
