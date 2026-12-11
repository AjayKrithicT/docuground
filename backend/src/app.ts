import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { env } from './config/env';
import { ERROR_CODES, ERROR_MESSAGES } from './constants/errors';
import { healthRouter } from './routes/health';
import type { ApiErrorResponse } from './types/api';

export function createApp(): Express {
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

  app.use((_req: Request, res: Response<ApiErrorResponse>) => {
    res.status(404).json({
      error: {
        code: ERROR_CODES.NOT_FOUND,
        message: ERROR_MESSAGES.ROUTE_NOT_FOUND,
      },
    });
  });

  app.use((err: unknown, _req: Request, res: Response<ApiErrorResponse>, _next: NextFunction) => {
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
