import { Router, type Request, type Response } from 'express';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errors';
import { checkDatabaseHealth } from '../db/pool';
import type { ApiErrorResponse, ApiSuccessResponse, HealthStatusDto } from '../types/api';

export const healthRouter = Router();

healthRouter.get('/', async (_req: Request, res: Response<ApiSuccessResponse<HealthStatusDto> | ApiErrorResponse>) => {
  try {
    await checkDatabaseHealth();
    res.status(200).json({
      data: {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : 'Unknown database error';
    console.error('Health check database query failed:', detail);
    res.status(503).json({
      error: {
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: ERROR_MESSAGES.DATABASE_UNAVAILABLE,
      },
    });
  }
});
