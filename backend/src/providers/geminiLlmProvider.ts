import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { env } from '../config/env';
import { ERROR_CODES } from '../constants/errors';
import {
  LLM_BASE_BACKOFF_MS,
  LLM_MAX_RETRIES,
  LLM_TEMPERATURE,
  RAG_SYSTEM_INSTRUCTION,
} from '../constants/rag';
import { AppError } from '../errors/AppError';
import type { LLMProvider } from '../interfaces/llmProvider';
import type { RetrievedChunk, StructuredRagOutput } from '../types/chat';
import { buildGroundedUserPrompt } from '../utils/promptSanitizer';
import { extractHttpStatusCode, withRetry } from '../utils/retry';

export const structuredRagOutputSchema = z.object({
  mode: z.enum(['grounded_answer', 'conversational', 'abstain']),
  answer: z.string(),
  citations: z.array(
    z.object({
      chunkId: z.string(),
      quote: z.string(),
    }),
  ),
});

const RAG_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['mode', 'answer', 'citations'],
  properties: {
    mode: {
      type: Type.STRING,
      enum: ['grounded_answer', 'conversational', 'abstain'],
    },
    answer: { type: Type.STRING },
    citations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['chunkId', 'quote'],
        properties: {
          chunkId: { type: Type.STRING },
          quote: { type: Type.STRING },
        },
      },
    },
  },
};

function isRateLimitOrUnavailable(err: unknown): boolean {
  if (err instanceof AppError) {
    return err.statusCode === 429 || err.statusCode === 503;
  }
  const status = extractHttpStatusCode(err);
  return status === 429 || status === 503;
}

export class GeminiLlmProvider implements LLMProvider {
  public readonly primaryModel: string;
  public readonly fallbackModel: string;
  private client: GoogleGenAI | null = null;

  constructor(
    primaryModel: string = env.GEMINI_CHAT_MODEL,
    fallbackModel: string = env.GEMINI_FALLBACK_MODEL,
  ) {
    this.primaryModel = primaryModel;
    this.fallbackModel = fallbackModel;
  }

  private getClient(): GoogleGenAI {
    if (!this.client) {
      if (!env.GEMINI_API_KEY) {
        throw new AppError(
          500,
          ERROR_CODES.INTERNAL_ERROR,
          'GEMINI_API_KEY is not configured for answer generation.',
        );
      }
      this.client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    }
    return this.client;
  }

  private async callModel(
    model: string,
    userPrompt: string,
  ): Promise<StructuredRagOutput> {
    const ai = this.getClient();

    const response = await withRetry(
      () =>
        ai.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            systemInstruction: RAG_SYSTEM_INSTRUCTION,
            temperature: LLM_TEMPERATURE,
            tools: undefined,
            responseMimeType: 'application/json',
            responseSchema: RAG_RESPONSE_SCHEMA,
          },
        }),
      {
        maxRetries: LLM_MAX_RETRIES,
        baseDelayMs: LLM_BASE_BACKOFF_MS,
      },
    );

    const rawText = response.text;
    if (!rawText) {
      throw new Error(`Model ${model} returned an empty response body.`);
    }

    const parsedJson: unknown = JSON.parse(rawText);
    const validated = structuredRagOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new Error(`Model ${model} returned JSON failing StructuredRagOutput validation.`);
    }

    return validated.data;
  }

  public async generateRagResponse(
    question: string,
    chunks: RetrievedChunk[],
  ): Promise<StructuredRagOutput> {
    const userPrompt = buildGroundedUserPrompt(question, chunks);

    try {
      return await this.callModel(this.primaryModel, userPrompt);
    } catch (err: unknown) {
      if (!isRateLimitOrUnavailable(err) || this.fallbackModel === this.primaryModel) {
        throw err;
      }
      return this.callModel(this.fallbackModel, userPrompt);
    }
  }
}
