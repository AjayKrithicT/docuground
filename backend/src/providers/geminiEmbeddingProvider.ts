import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { ERROR_CODES } from '../constants/errors';
import {
  EMBEDDING_BASE_BACKOFF_MS,
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MAX_RETRIES,
} from '../constants/ingestion';
import { AppError } from '../errors/AppError';
import type { EmbeddingProvider, EmbeddingTaskType } from '../interfaces/embeddingProvider';
import { withRetry } from '../utils/retry';

export function l2Normalize(vector: number[]): number[] {
  let sumSquares = 0;
  for (const value of vector) {
    sumSquares += value * value;
  }
  const norm = Math.sqrt(sumSquares);
  const divisor = norm + 1e-12;
  return vector.map((value) => value / divisor);
}

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  public readonly modelName: string;
  public readonly dimensions: number;
  private client: GoogleGenAI | null = null;

  constructor(
    modelName: string = env.GEMINI_EMBEDDING_MODEL,
    dimensions: number = EMBEDDING_DIMENSIONS,
  ) {
    this.modelName = modelName;
    this.dimensions = dimensions;
  }

  private getClient(): GoogleGenAI {
    if (!this.client) {
      if (!env.GEMINI_API_KEY) {
        throw new AppError(
          500,
          ERROR_CODES.INTERNAL_ERROR,
          'GEMINI_API_KEY is not configured for embedding generation.',
        );
      }
      this.client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    }
    return this.client;
  }

  public async embedBatch(texts: string[], taskType: EmbeddingTaskType): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const ai = this.getClient();
    const normalizedVectors: number[][] = [];

    for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
      const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
      const response = await withRetry(
        () =>
          ai.models.embedContent({
            model: this.modelName,
            contents: batch,
            config: {
              taskType,
              outputDimensionality: this.dimensions,
            },
          }),
        {
          maxRetries: EMBEDDING_MAX_RETRIES,
          baseDelayMs: EMBEDDING_BASE_BACKOFF_MS,
        },
      );

      const embeddings = response.embeddings ?? [];
      if (embeddings.length !== batch.length) {
        throw new Error(
          `Expected ${batch.length} embeddings from ${this.modelName}, received ${embeddings.length}.`,
        );
      }

      for (const item of embeddings) {
        const values = item.values;
        if (!values || values.length !== this.dimensions) {
          throw new Error(
            `Expected ${this.dimensions}-dimensional embedding, received ${values?.length ?? 0}.`,
          );
        }
        normalizedVectors.push(l2Normalize(values));
      }
    }

    return normalizedVectors;
  }

  public async embedQuery(text: string): Promise<number[]> {
    const vectors = await this.embedBatch([text], 'RETRIEVAL_QUERY');
    const first = vectors[0];
    if (!first) {
      throw new Error('Failed to generate query embedding.');
    }
    return first;
  }
}
