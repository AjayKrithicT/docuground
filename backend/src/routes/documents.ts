import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errors';
import { MAX_UPLOAD_FILE_SIZE_BYTES } from '../constants/ingestion';
import { AppError } from '../errors/AppError';
import type { EmbeddingProvider } from '../interfaces/embeddingProvider';
import { requireAuth } from '../middleware/requireAuth';
import { validateRequest } from '../middleware/validate';
import { GeminiEmbeddingProvider } from '../providers/geminiEmbeddingProvider';
import {
  hardDeleteDocument,
  listActiveDocuments,
  listDocumentVersions,
} from '../repositories/documentRepository';
import { ingestUploadedDocument } from '../services/ingestionService';
import type { ApiErrorResponse, ApiSuccessResponse, DocumentSummaryDto, DocumentVersionDto } from '../types/api';

const documentIdParamsSchema = z.object({
  documentId: z.string().uuid('Invalid documentId UUID'),
});

type DocumentIdParams = z.infer<typeof documentIdParamsSchema>;

function createUploadMiddleware(uploadDir: string): multer.Multer {
  fs.mkdirSync(uploadDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(uploadDir, { recursive: true });
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${randomUUID()}${ext}`);
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: MAX_UPLOAD_FILE_SIZE_BYTES,
      files: 1,
    },
  });
}

function getAuthenticatedUserId(req: Request): string {
  if (!req.userId) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, ERROR_MESSAGES.UNAUTHORIZED);
  }
  return req.userId;
}

export function createDocumentsRouter(
  embeddingProvider: EmbeddingProvider = new GeminiEmbeddingProvider(),
  uploadDir: string = env.UPLOAD_DIR,
): Router {
  const router = Router();
  const upload = createUploadMiddleware(uploadDir);

  router.use(requireAuth);

  router.get(
    '/',
    async (
      req: Request,
      res: Response<ApiSuccessResponse<DocumentSummaryDto[]> | ApiErrorResponse>,
      next: NextFunction,
    ) => {
      try {
        const userId = getAuthenticatedUserId(req);
        const documents = await listActiveDocuments(userId);
        res.status(200).json({ data: documents });
      } catch (err: unknown) {
        next(err);
      }
    },
  );

  router.post(
    '/',
    upload.single('file'),
    async (
      req: Request,
      res: Response<ApiSuccessResponse<DocumentSummaryDto> | ApiErrorResponse>,
      next: NextFunction,
    ) => {
      try {
        const userId = getAuthenticatedUserId(req);
        if (!req.file) {
          throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, ERROR_MESSAGES.FILE_REQUIRED);
        }

        const document = await ingestUploadedDocument(
          {
            userId,
            tempFilePath: req.file.path,
            originalFilename: req.file.originalname,
            mimeType: req.file.mimetype,
            fileSizeBytes: req.file.size,
          },
          embeddingProvider,
        );

        res.status(201).json({ data: document });
      } catch (err: unknown) {
        next(err);
      }
    },
  );

  router.get(
    '/:documentId/versions',
    validateRequest({ params: documentIdParamsSchema }),
    async (
      req: Request,
      res: Response<ApiSuccessResponse<DocumentVersionDto[]> | ApiErrorResponse>,
      next: NextFunction,
    ) => {
      try {
        const userId = getAuthenticatedUserId(req);
        const { documentId } = req.params as DocumentIdParams;
        const versions = await listDocumentVersions(userId, documentId);
        if (!versions) {
          throw new AppError(404, ERROR_CODES.DOCUMENT_NOT_FOUND, ERROR_MESSAGES.DOCUMENT_NOT_FOUND);
        }
        res.status(200).json({ data: versions });
      } catch (err: unknown) {
        next(err);
      }
    },
  );

  router.post(
    '/:documentId/versions',
    validateRequest({ params: documentIdParamsSchema }),
    upload.single('file'),
    async (
      req: Request,
      res: Response<ApiSuccessResponse<DocumentSummaryDto> | ApiErrorResponse>,
      next: NextFunction,
    ) => {
      try {
        const userId = getAuthenticatedUserId(req);
        const { documentId } = req.params as DocumentIdParams;

        if (!req.file) {
          throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, ERROR_MESSAGES.FILE_REQUIRED);
        }

        const document = await ingestUploadedDocument(
          {
            userId,
            documentId,
            tempFilePath: req.file.path,
            originalFilename: req.file.originalname,
            mimeType: req.file.mimetype,
            fileSizeBytes: req.file.size,
          },
          embeddingProvider,
        );

        res.status(201).json({ data: document });
      } catch (err: unknown) {
        next(err);
      }
    },
  );

  router.delete(
    '/:documentId',
    validateRequest({ params: documentIdParamsSchema }),
    async (req: Request, res: Response<ApiErrorResponse>, next: NextFunction) => {
      try {
        const userId = getAuthenticatedUserId(req);
        const { documentId } = req.params as DocumentIdParams;
        const deleted = await hardDeleteDocument(userId, documentId);
        if (!deleted) {
          throw new AppError(404, ERROR_CODES.DOCUMENT_NOT_FOUND, ERROR_MESSAGES.DOCUMENT_NOT_FOUND);
        }
        res.status(204).send();
      } catch (err: unknown) {
        next(err);
      }
    },
  );

  return router;
}
