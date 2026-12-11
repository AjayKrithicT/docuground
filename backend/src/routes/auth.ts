import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import {
  AUTH_COOKIE_NAME,
  BCRYPT_SALT_ROUNDS,
  JWT_EXPIRES_IN,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
} from '../constants/auth';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errors';
import { requireAuth } from '../middleware/requireAuth';
import { validateRequest } from '../middleware/validate';
import { createUser, findUserByEmail, findUserById } from '../repositories/userRepository';
import type { ApiErrorResponse, ApiSuccessResponse, UserDto } from '../types/api';

const registerBodySchema = z.object({
  email: z.string().trim().email('Valid email is required').max(255).transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
});

const loginBodySchema = z.object({
  email: z.string().trim().email('Valid email is required').max(255).transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required').max(128),
});

type RegisterBody = z.infer<typeof registerBodySchema>;
type LoginBody = z.infer<typeof loginBodySchema>;

function signUserToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: JWT_EXPIRES_IN,
  });
}

function isPgUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === '23505'
  );
}

export const authRouter = Router();

authRouter.post(
  '/register',
  validateRequest({ body: registerBodySchema }),
  async (
    req: Request,
    res: Response<ApiSuccessResponse<UserDto> | ApiErrorResponse>,
    next: NextFunction,
  ) => {
    try {
      const { email, password } = req.body as RegisterBody;

      const existing = await findUserByEmail(email);
      if (existing) {
        res.status(409).json({
          error: {
            code: ERROR_CODES.EMAIL_ALREADY_EXISTS,
            message: ERROR_MESSAGES.EMAIL_ALREADY_EXISTS,
          },
        });
        return;
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
      const user = await createUser(email, passwordHash);
      const token = signUserToken(user.id);

      res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
      res.status(201).json({ data: user });
    } catch (err: unknown) {
      if (isPgUniqueViolation(err)) {
        res.status(409).json({
          error: {
            code: ERROR_CODES.EMAIL_ALREADY_EXISTS,
            message: ERROR_MESSAGES.EMAIL_ALREADY_EXISTS,
          },
        });
        return;
      }
      next(err);
    }
  },
);

authRouter.post(
  '/login',
  validateRequest({ body: loginBodySchema }),
  async (
    req: Request,
    res: Response<ApiSuccessResponse<UserDto> | ApiErrorResponse>,
    next: NextFunction,
  ) => {
    try {
      const { email, password } = req.body as LoginBody;

      const record = await findUserByEmail(email);
      if (!record) {
        res.status(401).json({
          error: {
            code: ERROR_CODES.INVALID_CREDENTIALS,
            message: ERROR_MESSAGES.INVALID_CREDENTIALS,
          },
        });
        return;
      }

      const passwordMatches = await bcrypt.compare(password, record.passwordHash);
      if (!passwordMatches) {
        res.status(401).json({
          error: {
            code: ERROR_CODES.INVALID_CREDENTIALS,
            message: ERROR_MESSAGES.INVALID_CREDENTIALS,
          },
        });
        return;
      }

      const token = signUserToken(record.user.id);
      res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
      res.status(200).json({ data: record.user });
    } catch (err: unknown) {
      next(err);
    }
  },
);

authRouter.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions());
  res.status(204).send();
});

authRouter.get(
  '/me',
  requireAuth,
  async (
    req: Request,
    res: Response<ApiSuccessResponse<UserDto> | ApiErrorResponse>,
    next: NextFunction,
  ) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({
          error: {
            code: ERROR_CODES.UNAUTHORIZED,
            message: ERROR_MESSAGES.UNAUTHORIZED,
          },
        });
        return;
      }

      const user = await findUserById(userId);
      if (!user) {
        res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions());
        res.status(401).json({
          error: {
            code: ERROR_CODES.UNAUTHORIZED,
            message: ERROR_MESSAGES.UNAUTHORIZED,
          },
        });
        return;
      }

      res.status(200).json({ data: user });
    } catch (err: unknown) {
      next(err);
    }
  },
);
