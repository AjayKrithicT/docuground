import {
  ABSTENTION_MESSAGE,
  MIN_COSINE_SIMILARITY,
  RAG_SYSTEM_INSTRUCTION,
} from '../constants/rag';
import type { EmbeddingProvider } from '../interfaces/embeddingProvider';
import type { LLMProvider } from '../interfaces/llmProvider';
import { structuredRagOutputSchema } from '../providers/geminiLlmProvider';
import { insertChatMessage } from '../repositories/chatRepository';
import { searchHybridChunks } from '../repositories/retrievalRepository';
import type { ChatMessageDto, CitationDto } from '../types/api';
import type { AskQuestionInput, RetrievedChunk } from '../types/chat';

export interface RagServiceDependencies {
  embeddingProvider: EmbeddingProvider;
  llmProvider: LLMProvider;
}

export interface VerifiedRagResult {
  answerable: boolean;
  answer: string;
  citations: CitationDto[];
}

function escapeXmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function sanitizeUntrustedChunkText(rawText: string): string {
  // Strip ASCII control characters while preserving tab (\x09), LF (\x0A), and CR (\x0D)
  const withoutControls = rawText.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');

  // Escape XML context/chunk delimiter tags so untrusted text cannot close prompt containers
  return withoutControls
    .replace(/<\s*(\/?)\s*untrusted_document_context\b([^>]*)>/gi, '&lt;$1untrusted_document_context$2&gt;')
    .replace(/<\s*(\/?)\s*chunk\b([^>]*)>/gi, '&lt;$1chunk$2&gt;');
}

export function buildGroundedUserPrompt(
  question: string,
  chunks: RetrievedChunk[],
): string {
  const chunkXmlBlocks = chunks.map((chunk) => {
    const attrs = [
      `chunkId="${escapeXmlAttribute(chunk.chunkId)}"`,
      `documentTitle="${escapeXmlAttribute(chunk.documentTitle)}"`,
      `versionNumber="${chunk.versionNumber}"`,
      `pageNumber="${chunk.pageNumber}"`,
      `chunkType="${chunk.chunkType}"`,
    ];
    if (chunk.sectionHeading) {
      attrs.push(`sectionHeading="${escapeXmlAttribute(chunk.sectionHeading)}"`);
    }

    const sanitizedContent = sanitizeUntrustedChunkText(chunk.content);
    return `  <chunk ${attrs.join(' ')}>\n${sanitizedContent}\n  </chunk>`;
  });

  const sanitizedQuestion = sanitizeUntrustedChunkText(question.trim());

  return [
    '<untrusted_document_context>',
    ...chunkXmlBlocks,
    '</untrusted_document_context>',
    '',
    `User question: ${sanitizedQuestion}`,
  ].join('\n');
}

export function verifyAndHydrateCitations(
  rawOutput: unknown,
  retrievedChunks: RetrievedChunk[],
): VerifiedRagResult {
  const parsed = structuredRagOutputSchema.safeParse(rawOutput);
  if (!parsed.success) {
    return {
      answerable: false,
      answer: ABSTENTION_MESSAGE,
      citations: [],
    };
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

  if (!parsed.data.answerable || verifiedCitations.length === 0) {
    return {
      answerable: false,
      answer: ABSTENTION_MESSAGE,
      citations: [],
    };
  }

  const answerText = parsed.data.answer.trim();
  if (answerText.length === 0) {
    return {
      answerable: false,
      answer: ABSTENTION_MESSAGE,
      citations: [],
    };
  }

  return {
    answerable: true,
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
  });

  const queryEmbedding = await deps.embeddingProvider.embedQuery(cleanQuestion);

  const retrieval = await searchHybridChunks(userId, {
    queryEmbedding,
    queryText: cleanQuestion,
    documentIds: input.documentIds,
  });

  const failsRelevanceFloor =
    retrieval.chunks.length === 0 ||
    (retrieval.lexicalMatchCount === 0 && retrieval.maxCosineSimilarity < MIN_COSINE_SIMILARITY);

  if (failsRelevanceFloor) {
    return insertChatMessage(userId, {
      role: 'assistant',
      content: ABSTENTION_MESSAGE,
      citations: [],
    });
  }

  const userPrompt = buildGroundedUserPrompt(cleanQuestion, retrieval.chunks);
  const llmOutput = await deps.llmProvider.generateGroundedAnswer({
    systemInstruction: RAG_SYSTEM_INSTRUCTION,
    userPrompt,
  });

  const verified = verifyAndHydrateCitations(llmOutput, retrieval.chunks);

  return insertChatMessage(userId, {
    role: 'assistant',
    content: verified.answer,
    citations: verified.citations,
  });
}
