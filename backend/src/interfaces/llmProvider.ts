import type { StructuredRagOutput } from '../types/chat';

export interface GenerateGroundedAnswerParams {
  systemInstruction: string;
  userPrompt: string;
}

export interface LLMProvider {
  readonly primaryModel: string;
  readonly fallbackModel: string;
  generateGroundedAnswer(params: GenerateGroundedAnswerParams): Promise<StructuredRagOutput>;
}
