import {
  MAX_TABLE_CHUNK_CHARS,
  MAX_TEXT_CHUNK_CHARS,
  TEXT_CHUNK_OVERLAP_CHARS,
} from '../constants/ingestion';
import type { DocumentChunkInput, ExtractedPageBlock } from '../types/document';

export interface ChunkerOptions {
  maxTextChars?: number;
  textOverlapChars?: number;
  maxTableChars?: number;
}

export function estimateTokenCount(content: string): number {
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    return 0;
  }
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

function splitLongText(
  text: string,
  maxChars: number,
  overlapChars: number,
): string[] {
  const normalized = text.trim();
  if (normalized.length <= maxChars) {
    return normalized.length > 0 ? [normalized] : [];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    const remaining = normalized.length - start;
    if (remaining <= maxChars) {
      chunks.push(normalized.slice(start).trim());
      break;
    }

    const windowEnd = start + maxChars;
    let splitAt = normalized.lastIndexOf('\n\n', windowEnd);
    if (splitAt <= start + Math.floor(maxChars * 0.4)) {
      splitAt = normalized.lastIndexOf('\n', windowEnd);
    }
    if (splitAt <= start + Math.floor(maxChars * 0.4)) {
      splitAt = normalized.lastIndexOf(' ', windowEnd);
    }
    if (splitAt <= start) {
      splitAt = windowEnd;
    }

    const piece = normalized.slice(start, splitAt).trim();
    if (piece.length > 0) {
      chunks.push(piece);
    }

    const nextStart = Math.max(start + 1, splitAt - overlapChars);
    const spaceAfterOverlap = normalized.indexOf(' ', nextStart);
    start =
      spaceAfterOverlap !== -1 && spaceAfterOverlap < splitAt
        ? spaceAfterOverlap + 1
        : nextStart;
  }

  return chunks;
}

export function splitTableBlockWithRepeatedHeader(
  tableContent: string,
  maxTableChars: number = MAX_TABLE_CHUNK_CHARS,
): string[] {
  const lines = tableContent
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length <= 2 || tableContent.trim().length <= maxTableChars) {
    return lines.length > 0 ? [lines.join('\n')] : [];
  }

  const headerLine = lines[0];
  const separatorLine = lines[1];
  if (!headerLine || !separatorLine) {
    return [lines.join('\n')];
  }

  const dataRows = lines.slice(2);
  const headerBlock = `${headerLine}\n${separatorLine}`;
  const chunks: string[] = [];
  let currentRows: string[] = [];
  let currentLength = headerBlock.length;

  for (const row of dataRows) {
    const addedLength = 1 + row.length;
    if (currentRows.length > 0 && currentLength + addedLength > maxTableChars) {
      chunks.push([headerLine, separatorLine, ...currentRows].join('\n'));
      currentRows = [row];
      currentLength = headerBlock.length + addedLength;
    } else {
      currentRows.push(row);
      currentLength += addedLength;
    }
  }

  if (currentRows.length > 0) {
    chunks.push([headerLine, separatorLine, ...currentRows].join('\n'));
  }

  return chunks;
}

export function chunkDocumentBlocks(
  blocks: ExtractedPageBlock[],
  options: ChunkerOptions = {},
): DocumentChunkInput[] {
  const maxTextChars = options.maxTextChars ?? MAX_TEXT_CHUNK_CHARS;
  const textOverlapChars = options.textOverlapChars ?? TEXT_CHUNK_OVERLAP_CHARS;
  const maxTableChars = options.maxTableChars ?? MAX_TABLE_CHUNK_CHARS;

  const chunks: DocumentChunkInput[] = [];
  let pendingTextBlock: ExtractedPageBlock | null = null;

  const flushPendingText = (target: ExtractedPageBlock | null): null => {
    if (!target) {
      return null;
    }
    const parts = splitLongText(target.content, maxTextChars, textOverlapChars);
    for (const part of parts) {
      chunks.push({
        chunkIndex: chunks.length,
        pageNumber: target.pageNumber,
        sectionHeading: target.sectionHeading,
        chunkType: 'TEXT',
        content: part,
        tokenCount: estimateTokenCount(part),
      });
    }
    return null;
  };

  for (const block of blocks) {
    const trimmedContent = block.content.trim();
    if (trimmedContent.length === 0) {
      continue;
    }

    if (block.blockType === 'TABLE') {
      pendingTextBlock = flushPendingText(pendingTextBlock);
      const tableParts = splitTableBlockWithRepeatedHeader(trimmedContent, maxTableChars);
      for (const tablePart of tableParts) {
        chunks.push({
          chunkIndex: chunks.length,
          pageNumber: block.pageNumber,
          sectionHeading: block.sectionHeading,
          chunkType: 'TABLE',
          content: tablePart,
          tokenCount: estimateTokenCount(tablePart),
        });
      }
      continue;
    }

    if (
      pendingTextBlock &&
      pendingTextBlock.pageNumber === block.pageNumber &&
      pendingTextBlock.sectionHeading === block.sectionHeading &&
      pendingTextBlock.content.length + 2 + trimmedContent.length <= maxTextChars
    ) {
      pendingTextBlock = {
        pageNumber: pendingTextBlock.pageNumber,
        sectionHeading: pendingTextBlock.sectionHeading,
        blockType: pendingTextBlock.blockType,
        content: `${pendingTextBlock.content}\n\n${trimmedContent}`,
      };
    } else {
      pendingTextBlock = flushPendingText(pendingTextBlock);
      pendingTextBlock = {
        pageNumber: block.pageNumber,
        sectionHeading: block.sectionHeading,
        blockType: block.blockType,
        content: trimmedContent,
      };
    }
  }

  flushPendingText(pendingTextBlock);
  return chunks;
}
