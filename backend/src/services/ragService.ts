import { ABSTENTION_MESSAGE, MIN_COSINE_SIMILARITY } from '../constants/rag';
import type { EmbeddingProvider } from '../interfaces/embeddingProvider';
import type { LLMProvider } from '../interfaces/llmProvider';
import { structuredRagOutputSchema } from '../providers/geminiLlmProvider';
import { insertChatMessage } from '../repositories/chatRepository';
import { searchHybridChunks } from '../repositories/retrievalRepository';
import type { ChatMessageDto, CitationDto } from '../types/api';
import type { AskQuestionInput, RagResponseMode, RetrievedChunk } from '../types/chat';
import { buildGroundedUserPrompt, sanitizeUntrustedChunkText } from '../utils/promptSanitizer';

export { buildGroundedUserPrompt, sanitizeUntrustedChunkText };

export interface RagServiceDependencies {
  embeddingProvider: EmbeddingProvider;
  llmProvider: LLMProvider;
}

export interface VerifiedRagResult {
  mode: RagResponseMode;
  abstained: boolean;
  answer: string;
  citations: CitationDto[];
}

function buildAbstentionResult(): VerifiedRagResult {
  return {
    mode: 'abstain',
    abstained: true,
    answer: ABSTENTION_MESSAGE,
    citations: [],
  };
}

export function verifyAndHydrateCitations(
  rawOutput: unknown,
  retrievedChunks: RetrievedChunk[],
): VerifiedRagResult {
  const parsed = structuredRagOutputSchema.safeParse(rawOutput);
  if (!parsed.success) {
    return buildAbstentionResult();
  }

  const answerText = parsed.data.answer.trim();

  if (parsed.data.mode === 'conversational') {
    if (answerText.length === 0) {
      return buildAbstentionResult();
    }
    return {
      mode: 'conversational',
      abstained: false,
      answer: answerText,
      citations: [],
    };
  }

  if (parsed.data.mode !== 'grounded_answer' || retrievedChunks.length === 0) {
    return buildAbstentionResult();
  }

  const chunkMap = new Map<string, RetrievedChunk>();
  for (const chunk of retrievedChunks) {
    chunkMap.set(chunk.chunkId, chunk);
  }

  const verifiedCitations: CitationDto[] = [];
  const seenKeys = new Set<string>();

  for (const rawCitation of parsed.data.citations) {
    const matchedChunk = chunkMap.get(rawCitation.chunkId);
    const trimmedQuote = rawCitation.quote.trim();
    if (!matchedChunk || trimmedQuote.length === 0) {
      continue;
    }

    const dedupeKey = `${matchedChunk.chunkId}::${trimmedQuote}`;
    if (seenKeys.has(dedupeKey)) {
      continue;
    }
    seenKeys.add(dedupeKey);

    verifiedCitations.push({
      chunkId: matchedChunk.chunkId,
      documentId: matchedChunk.documentId,
      documentTitle: matchedChunk.documentTitle,
      versionNumber: matchedChunk.versionNumber,
      pageNumber: matchedChunk.pageNumber,
      sectionHeading: matchedChunk.sectionHeading,
      chunkType: matchedChunk.chunkType,
      quote: trimmedQuote,
    });
  }

  if (verifiedCitations.length === 0 || answerText.length === 0) {
    return buildAbstentionResult();
  }

  return {
    mode: 'grounded_answer',
    abstained: false,
    answer: answerText,
    citations: verifiedCitations,
  };
}

export async function askGroundedQuestion(
  userId: string,
  input: AskQuestionInput,
  deps: RagServiceDependencies,
): Promise<ChatMessageDto> {
  const cleanQuestion = input.question.trim();

  await insertChatMessage(userId, {
    role: 'user',
    content: cleanQuestion,
    citations: [],
    abstained: false,
  });

  const queryEmbedding = await deps.embeddingProvider.embedQuery(cleanQuestion);

  const retrieval = await searchHybridChunks(userId, {
    queryEmbedding,
    queryText: cleanQuestion,
    documentIds: input.documentIds,
  });

  const belowRelevanceFloor =
    retrieval.chunks.length === 0 ||
    (retrieval.lexicalMatchCount === 0 && retrieval.maxCosineSimilarity < MIN_COSINE_SIMILARITY);

  const contextChunks = belowRelevanceFloor ? [] : retrieval.chunks;
  const llmResult = await deps.llmProvider.generateRagResponse(cleanQuestion, contextChunks);
  const verified = verifyAndHydrateCitations(llmResult, contextChunks);

  return insertChatMessage(userId, {
    role: 'assistant',
    content: verified.answer,
    citations: verified.citations,
    abstained: verified.abstained,
  });
}
