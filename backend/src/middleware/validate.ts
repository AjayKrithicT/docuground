import type { NextFunction, Request, Response } from 'express';
import type { ZodError, ZodTypeAny } from 'zod';
import { ERROR_CODES } from '../constants/errors';
import type { ApiErrorResponse } from '../types/api';

export interface RequestValidationSchemas {
  body?: ZodTypeAny;
  params?: ZodTypeAny;
  query?: ZodTypeAny;
}

function formatZodError(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join('; ');
}

export function validateRequest(schemas: RequestValidationSchemas) {
  return (req: Request, res: Response<ApiErrorResponse>, next: NextFunction): void => {
    if (schemas.params) {
      const parsedParams = schemas.params.safeParse(req.params);
      if (!parsedParams.success) {
        res.status(400).json({
          error: {
            code: ERROR_CODES.VALIDATION_ERROR,
            message: formatZodError(parsedParams.error),
          },
        });
        return;
      }
      req.params = parsedParams.data as Request['params'];
    }

    if (schemas.query) {
      const parsedQuery = schemas.query.safeParse(req.query);
      if (!parsedQuery.success) {
        res.status(400).json({
          error: {
            code: ERROR_CODES.VALIDATION_ERROR,
            message: formatZodError(parsedQuery.error),
          },
        });
        return;
      }
      req.query = parsedQuery.data as Request['query'];
    }

    if (schemas.body) {
      const parsedBody = schemas.body.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({
          error: {
            code: ERROR_CODES.VALIDATION_ERROR,
            message: formatZodError(parsedBody.error),
          },
        });
        return;
      }
      req.body = parsedBody.data;
    }

    next();
  };
}
