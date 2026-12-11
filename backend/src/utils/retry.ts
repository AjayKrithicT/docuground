import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errors';
import { AppError } from '../errors/AppError';

export interface RetryOptions {
  maxRetries: number;
  baseDelayMs: number;
  jitterMs?: number;
}

export function extractHttpStatusCode(err: unknown): number | null {
  if (typeof err !== 'object' || err === null) {
    return null;
  }

  const record = err as { status?: unknown; statusCode?: unknown; message?: unknown };
  if (typeof record.status === 'number') {
    return record.status;
  }
  if (typeof record.statusCode === 'number') {
    return record.statusCode;
  }
  if (typeof record.message === 'string') {
    if (record.message.includes('429') || record.message.includes('RESOURCE_EXHAUSTED')) {
      return 429;
    }
    if (record.message.includes('503') || record.message.includes('UNAVAILABLE')) {
      return 503;
    }
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const jitterMs = options.jitterMs ?? 150;
  let attempt = 0;

  while (true) {
    try {
      return await operation();
    } catch (err: unknown) {
      const status = extractHttpStatusCode(err);
      const isRetryable = status === 429 || status === 503;

      if (!isRetryable || attempt >= options.maxRetries) {
        if (status === 429) {
          throw new AppError(429, ERROR_CODES.RATE_LIMIT_EXCEEDED, ERROR_MESSAGES.RATE_LIMIT_EXCEEDED);
        }
        if (status === 503) {
          throw new AppError(503, ERROR_CODES.SERVICE_UNAVAILABLE, ERROR_MESSAGES.SERVICE_UNAVAILABLE);
        }
        throw err;
      }

      const backoff = options.baseDelayMs * Math.pow(2, attempt);
      const jitter = Math.floor(Math.random() * jitterMs);
      attempt += 1;
      await sleep(backoff + jitter);
    }
  }
}
