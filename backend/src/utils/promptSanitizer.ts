import type { RetrievedChunk } from '../types/chat';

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
    .replace(
      /<\s*(\/?)\s*untrusted_document_context\b([^>]*)>/gi,
      '&lt;$1untrusted_document_context$2&gt;',
    )
    .replace(/<\s*(\/?)\s*chunk\b([^>]*)>/gi, '&lt;$1chunk$2&gt;');
}

export function buildGroundedUserPrompt(
  question: string,
  chunks: RetrievedChunk[],
): string {
  const contextBody =
    chunks.length === 0
      ? ['(No matching document chunks retrieved)']
      : chunks.map((chunk) => {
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
    ...contextBody,
    '</untrusted_document_context>',
    '',
    `User question: ${sanitizedQuestion}`,
  ].join('\n');
}
