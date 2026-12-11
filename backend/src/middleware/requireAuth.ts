import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import { AUTH_COOKIE_NAME } from '../constants/auth';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errors';
import type { ApiErrorResponse } from '../types/api';

const jwtPayloadSchema = z.object({
  sub: z.string().uuid(),
});

function sendUnauthorized(res: Response<ApiErrorResponse>): void {
  res.status(401).json({
    error: {
      code: ERROR_CODES.UNAUTHORIZED,
      message: ERROR_MESSAGES.UNAUTHORIZED,
    },
  });
}

export function requireAuth(
  req: Request,
  res: Response<ApiErrorResponse>,
  next: NextFunction,
): void {
  const rawToken: unknown = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof rawToken !== 'string' || rawToken.length === 0) {
    sendUnauthorized(res);
    return;
  }

  try {
    const decoded: unknown = jwt.verify(rawToken, env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
    const parsed = jwtPayloadSchema.safeParse(decoded);
    if (!parsed.success) {
      sendUnauthorized(res);
      return;
    }

    req.userId = parsed.data.sub;
    next();
  } catch {
    sendUnauthorized(res);
  }
}
