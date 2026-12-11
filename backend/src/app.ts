import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { MulterError } from 'multer';
import { env } from './config/env';
import { ERROR_CODES, ERROR_MESSAGES } from './constants/errors';
import { AppError } from './errors/AppError';
import type { EmbeddingProvider } from './interfaces/embeddingProvider';
import type { LLMProvider } from './interfaces/llmProvider';
import { authRouter } from './routes/auth';
import { createChatRouter } from './routes/chat';
import { createDocumentsRouter } from './routes/documents';
import { healthRouter } from './routes/health';
import type { ApiErrorResponse } from './types/api';

export interface AppDependencies {
  embeddingProvider?: EmbeddingProvider;
  llmProvider?: LLMProvider;
  uploadDir?: string;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  app.use(
    cors({
      origin: env.CORS_ORIGIN ?? 'http://localhost:3000',
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/documents', createDocumentsRouter(deps.embeddingProvider, deps.uploadDir));
  app.use(
    '/api/chat',
    createChatRouter({
      embeddingProvider: deps.embeddingProvider,
      llmProvider: deps.llmProvider,
    }),
  );

  app.use((_req: Request, res: Response<ApiErrorResponse>) => {
    res.status(404).json({
      error: {
        code: ERROR_CODES.NOT_FOUND,
        message: ERROR_MESSAGES.ROUTE_NOT_FOUND,
      },
    });
  });

  app.use((err: unknown, _req: Request, res: Response<ApiErrorResponse>, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
        },
      });
      return;
    }

    if (err instanceof MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error: {
            code: ERROR_CODES.FILE_TOO_LARGE,
            message: ERROR_MESSAGES.FILE_TOO_LARGE,
          },
        });
        return;
      }
      res.status(400).json({
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: err.message,
        },
      });
      return;
    }

    if (err instanceof SyntaxError && 'status' in err && (err as { status?: unknown }).status === 400) {
      res.status(400).json({
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: ERROR_MESSAGES.INVALID_JSON,
        },
      });
      return;
    }

    const message = err instanceof Error ? err.message : 'Unhandled error';
    console.error('Unhandled Express error:', message);
    res.status(500).json({
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: ERROR_MESSAGES.INTERNAL_ERROR,
      },
    });
  });

  return app;
}
