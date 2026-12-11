import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errors';
import { AppError } from '../errors/AppError';
import type { EmbeddingProvider } from '../interfaces/embeddingProvider';
import type { LLMProvider } from '../interfaces/llmProvider';
import { requireAuth } from '../middleware/requireAuth';
import { validateRequest } from '../middleware/validate';
import { GeminiEmbeddingProvider } from '../providers/geminiEmbeddingProvider';
import { GeminiLlmProvider } from '../providers/geminiLlmProvider';
import { clearChatMessages, listChatMessages } from '../repositories/chatRepository';
import { askGroundedQuestion } from '../services/ragService';
import type { ApiErrorResponse, ApiSuccessResponse, ChatMessageDto } from '../types/api';

const askQuestionBodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, 'Question must not be empty')
    .max(2000, 'Question must be at most 2000 characters'),
  documentIds: z.array(z.string().uuid('Invalid document UUID in documentIds')).optional(),
});

type AskQuestionBody = z.infer<typeof askQuestionBodySchema>;

function getAuthenticatedUserId(req: Request): string {
  if (!req.userId) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, ERROR_MESSAGES.UNAUTHORIZED);
  }
  return req.userId;
}

export interface ChatRouterDependencies {
  embeddingProvider?: EmbeddingProvider;
  llmProvider?: LLMProvider;
}

export function createChatRouter(deps: ChatRouterDependencies = {}): Router {
  const router = Router();
  const embeddingProvider = deps.embeddingProvider ?? new GeminiEmbeddingProvider();
  const llmProvider = deps.llmProvider ?? new GeminiLlmProvider();

  router.use(requireAuth);

  router.get(
    '/messages',
    async (
      req: Request,
      res: Response<ApiSuccessResponse<ChatMessageDto[]> | ApiErrorResponse>,
      next: NextFunction,
    ) => {
      try {
        const userId = getAuthenticatedUserId(req);
        const messages = await listChatMessages(userId);
        res.status(200).json({ data: messages });
      } catch (err: unknown) {
        next(err);
      }
    },
  );

  router.post(
    '/messages',
    validateRequest({ body: askQuestionBodySchema }),
    async (
      req: Request,
      res: Response<ApiSuccessResponse<ChatMessageDto> | ApiErrorResponse>,
      next: NextFunction,
    ) => {
      try {
        const userId = getAuthenticatedUserId(req);
        const body = req.body as AskQuestionBody;
        const message = await askGroundedQuestion(
          userId,
          {
            question: body.question,
            documentIds: body.documentIds,
          },
          {
            embeddingProvider,
            llmProvider,
          },
        );
        res.status(200).json({ data: message });
      } catch (err: unknown) {
        next(err);
      }
    },
  );

  router.delete(
    '/messages',
    async (req: Request, res: Response<ApiErrorResponse>, next: NextFunction) => {
      try {
        const userId = getAuthenticatedUserId(req);
        await clearChatMessages(userId);
        res.status(204).send();
      } catch (err: unknown) {
        next(err);
      }
    },
  );

  return router;
}
