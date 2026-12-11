import type { ChunkType } from './api';

export interface ExtractedPageBlock {
  pageNumber: number;
  sectionHeading: string | null;
  blockType: ChunkType;
  content: string;
}

export interface ParsedDocument {
  pageCount: number;
  nonWhitespaceChars: number;
  blocks: ExtractedPageBlock[];
}

export interface DocumentChunkInput {
  chunkIndex: number;
  pageNumber: number;
  sectionHeading: string | null;
  chunkType: ChunkType;
  content: string;
  tokenCount: number;
}

export interface EmbeddedChunkInput extends DocumentChunkInput {
  embedding: number[];
}

export interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}
