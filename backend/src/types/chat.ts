import type { ChatMessageDto, ChatRole, ChunkType, CitationDto } from './api';

export type { ChatMessageDto, ChatRole, ChunkType, CitationDto };

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  versionNumber: number;
  pageNumber: number;
  sectionHeading: string | null;
  chunkType: ChunkType;
  content: string;
  cosineSimilarity: number;
  lexicalScore: number;
  rrfScore: number;
}

export interface HybridRetrievalResult {
  chunks: RetrievedChunk[];
  maxCosineSimilarity: number;
  lexicalMatchCount: number;
}

export interface StructuredRagCitation {
  chunkId: string;
  quote: string;
}

export type RagResponseMode = 'grounded_answer' | 'conversational' | 'abstain';

export interface StructuredRagOutput {
  mode: RagResponseMode;
  answer: string;
  citations: StructuredRagCitation[];
}

export interface AskQuestionInput {
  question: string;
  documentIds?: string[];
}
