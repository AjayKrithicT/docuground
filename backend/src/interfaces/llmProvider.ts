import type { RetrievedChunk, StructuredRagOutput } from '../types/chat';

export interface LLMProvider {
  readonly primaryModel: string;
  readonly fallbackModel: string;
  generateRagResponse(question: string, chunks: RetrievedChunk[]): Promise<StructuredRagOutput>;
}
