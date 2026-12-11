import { definePDFJSModule, extractTextItems, getDocumentProxy } from 'unpdf';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errors';
import { MIN_AVG_CHARS_PER_PDF_PAGE } from '../constants/ingestion';
import { AppError } from '../errors/AppError';
import type { ExtractedPageBlock, ParsedDocument, PositionedTextItem } from '../types/document';

interface TextSegment {
  text: string;
  xStart: number;
  xEnd: number;
  fontSize: number;
}

interface VisualRow {
  y: number;
  fontSize: number;
  segments: TextSegment[];
}

interface ColumnBand {
  minX: number;
  maxX: number;
}

let pdfjsConfigured = false;

function ensurePdfJsConfigured(): void {
  if (!pdfjsConfigured) {
    definePDFJSModule(() => import('pdfjs-dist/legacy/build/pdf.mjs'));
    pdfjsConfigured = true;
  }
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function escapeMarkdownCell(value: string): string {
  return normalizeWhitespace(value).replace(/\|/g, '\\|');
}

function computeMedian(values: number[], fallback: number): number {
  if (values.length === 0) {
    return fallback;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted[mid] ?? fallback;
}

function clusterItemsIntoRows(items: PositionedTextItem[], medianFontSize: number): VisualRow[] {
  const nonEmpty = items
    .filter((item) => item.str.trim().length > 0)
    .sort((a, b) => {
      const yDiff = b.y - a.y;
      if (Math.abs(yDiff) > 0.5) {
        return yDiff;
      }
      return a.x - b.x;
    });

  if (nonEmpty.length === 0) {
    return [];
  }

  const yTolerance = Math.max(2.5, medianFontSize * 0.42);
  const rawRows: { y: number; items: PositionedTextItem[] }[] = [];

  for (const item of nonEmpty) {
    const currentRow = rawRows[rawRows.length - 1];
    if (currentRow && Math.abs(currentRow.y - item.y) <= yTolerance) {
      currentRow.items.push(item);
    } else {
      rawRows.push({ y: item.y, items: [item] });
    }
  }

  return rawRows.map((rawRow) => {
    const sortedItems = [...rawRow.items].sort((a, b) => a.x - b.x);
    const segments: TextSegment[] = [];
    const rowFontSizes: number[] = [];

    for (const item of sortedItems) {
      const text = item.str;
      const fontSize = item.fontSize > 0 ? item.fontSize : medianFontSize;
      rowFontSizes.push(fontSize);
      const itemEnd = item.x + Math.max(item.width, text.length * fontSize * 0.4);
      const prev = segments[segments.length - 1];

      if (!prev) {
        segments.push({
          text: text.trimStart(),
          xStart: item.x,
          xEnd: itemEnd,
          fontSize,
        });
        continue;
      }

      const gap = item.x - prev.xEnd;
      const sameCellThreshold = Math.max(prev.fontSize * 1.15, 10);

      if (gap <= sameCellThreshold) {
        const needsSpace =
          gap > prev.fontSize * 0.16 &&
          !prev.text.endsWith(' ') &&
          !text.startsWith(' ');
        prev.text = `${prev.text}${needsSpace ? ' ' : ''}${text}`;
        prev.xEnd = Math.max(prev.xEnd, itemEnd);
        prev.fontSize = Math.max(prev.fontSize, fontSize);
      } else {
        segments.push({
          text: text.trimStart(),
          xStart: item.x,
          xEnd: itemEnd,
          fontSize,
        });
      }
    }

    const cleanedSegments = segments
      .map((seg) => ({
        ...seg,
        text: normalizeWhitespace(seg.text),
      }))
      .filter((seg) => seg.text.length > 0);

    return {
      y: rawRow.y,
      fontSize: computeMedian(rowFontSizes, medianFontSize),
      segments: cleanedSegments,
    };
  }).filter((row) => row.segments.length > 0);
}

function buildColumnBands(rows: VisualRow[]): ColumnBand[] {
  const intervals = rows
    .flatMap((row) => row.segments)
    .map((seg) => ({ minX: seg.xStart, maxX: seg.xEnd }))
    .sort((a, b) => a.minX - b.minX);

  const bands: ColumnBand[] = [];
  const mergeGap = 4;

  for (const interval of intervals) {
    const last = bands[bands.length - 1];
    if (!last || interval.minX > last.maxX + mergeGap) {
      bands.push({ minX: interval.minX, maxX: interval.maxX });
    } else {
      last.maxX = Math.max(last.maxX, interval.maxX);
    }
  }

  return bands;
}

function assignSegmentToBand(segment: TextSegment, bands: ColumnBand[]): number {
  const segCenter = (segment.xStart + segment.xEnd) / 2;
  let bestIdx = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < bands.length; i += 1) {
    const band = bands[i];
    if (!band) {
      continue;
    }
    if (segment.xStart <= band.maxX && segment.xEnd >= band.minX) {
      return i;
    }
    const bandCenter = (band.minX + band.maxX) / 2;
    const distance = Math.abs(segCenter - bandCenter);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIdx = i;
    }
  }

  return bestIdx;
}

function formatRowsAsGfmTable(rows: VisualRow[], bands: ColumnBand[]): string | null {
  if (bands.length < 2 || rows.length < 2) {
    return null;
  }

  const matrix: string[][] = rows.map((row) => {
    const cells = new Array<string>(bands.length).fill('');
    for (const seg of row.segments) {
      const colIdx = assignSegmentToBand(seg, bands);
      const existing = cells[colIdx] ?? '';
      const escaped = escapeMarkdownCell(seg.text);
      cells[colIdx] = existing ? `${existing} ${escaped}` : escaped;
    }
    return cells;
  });

  const nonEmptyColumnIndices: number[] = [];
  for (let col = 0; col < bands.length; col += 1) {
    const hasContent = matrix.some((row) => (row[col] ?? '').trim().length > 0);
    if (hasContent) {
      nonEmptyColumnIndices.push(col);
    }
  }

  if (nonEmptyColumnIndices.length < 2) {
    return null;
  }

  const populatedRowCount = matrix.filter(
    (row) => nonEmptyColumnIndices.filter((col) => (row[col] ?? '').length > 0).length >= 2,
  ).length;

  if (populatedRowCount / matrix.length < 0.6) {
    return null;
  }

  const headerRow = matrix[0];
  if (!headerRow) {
    return null;
  }

  const formatLine = (cells: string[]): string =>
    `| ${nonEmptyColumnIndices.map((col) => cells[col] || ' ').join(' | ')} |`;

  const separatorLine = `| ${nonEmptyColumnIndices.map(() => '---').join(' | ')} |`;
  const dataLines = matrix.slice(1).map((row) => formatLine(row));

  return [formatLine(headerRow), separatorLine, ...dataLines].join('\n');
}

function looksLikeHeading(line: string, fontSize: number, medianFontSize: number): boolean {
  if (line.length === 0 || line.length > 120) {
    return false;
  }
  if (fontSize >= medianFontSize * 1.15) {
    return true;
  }
  return /^(?:#{1,6}\s+|\d+(?:\.\d+)*\.?\s+[A-Z])/.test(line);
}

export function reconstructPageBlocksFromItems(
  items: PositionedTextItem[],
  pageNumber: number,
  initialHeading: string | null = null,
): { blocks: ExtractedPageBlock[]; lastHeading: string | null } {
  const fontSizes = items
    .filter((item) => item.str.trim().length > 0 && item.fontSize > 0)
    .map((item) => item.fontSize);
  const medianFontSize = computeMedian(fontSizes, 11);

  const rows = clusterItemsIntoRows(items, medianFontSize);
  if (rows.length === 0) {
    return { blocks: [], lastHeading: initialHeading };
  }

  const blocks: ExtractedPageBlock[] = [];
  let currentHeading = initialHeading;
  let textBuffer: string[] = [];
  let prevTextRowY: number | null = null;

  const flushTextBuffer = (): void => {
    const joined = textBuffer.join('\n').trim();
    if (joined.length > 0) {
      blocks.push({
        pageNumber,
        sectionHeading: currentHeading,
        blockType: 'TEXT',
        content: joined,
      });
    }
    textBuffer = [];
    prevTextRowY = null;
  };

  let idx = 0;
  while (idx < rows.length) {
    const row = rows[idx];
    if (!row) {
      break;
    }

    if (row.segments.length >= 2) {
      let runEnd = idx + 1;
      while (runEnd < rows.length) {
        const candidate = rows[runEnd];
        const prevRow = rows[runEnd - 1];
        if (!candidate || !prevRow || candidate.segments.length < 2) {
          break;
        }
        const verticalStep = Math.abs(prevRow.y - candidate.y);
        if (verticalStep > medianFontSize * 3.5) {
          break;
        }
        runEnd += 1;
      }

      const candidateRows = rows.slice(idx, runEnd);
      if (candidateRows.length >= 2) {
        const bands = buildColumnBands(candidateRows);
        const gfmTable = formatRowsAsGfmTable(candidateRows, bands);
        if (gfmTable) {
          flushTextBuffer();
          blocks.push({
            pageNumber,
            sectionHeading: currentHeading,
            blockType: 'TABLE',
            content: gfmTable,
          });
          idx = runEnd;
          continue;
        }
      }
    }

    const lineText = normalizeWhitespace(row.segments.map((seg) => seg.text).join(' '));
    if (lineText.length > 0) {
      if (looksLikeHeading(lineText, row.fontSize, medianFontSize)) {
        flushTextBuffer();
        currentHeading = lineText.replace(/^#{1,6}\s+/, '');
        textBuffer.push(lineText);
        prevTextRowY = row.y;
      } else {
        if (prevTextRowY !== null && Math.abs(prevTextRowY - row.y) > medianFontSize * 1.7) {
          textBuffer.push('');
        }
        textBuffer.push(lineText);
        prevTextRowY = row.y;
      }
    }

    idx += 1;
  }

  flushTextBuffer();
  return { blocks, lastHeading: currentHeading };
}

export async function parsePdfBuffer(buffer: Buffer): Promise<ParsedDocument> {
  ensurePdfJsConfigured();

  const data = new Uint8Array(buffer);
  const proxy = await getDocumentProxy(data);

  try {
    const { totalPages, items } = await extractTextItems(proxy);

    let nonWhitespaceChars = 0;
    const allBlocks: ExtractedPageBlock[] = [];
    let activeHeading: string | null = null;

    for (let pageIdx = 0; pageIdx < items.length; pageIdx += 1) {
      const pageItems = items[pageIdx] ?? [];
      for (const item of pageItems) {
        nonWhitespaceChars += item.str.replace(/\s+/g, '').length;
      }

      const positioned: PositionedTextItem[] = pageItems.map((item) => ({
        str: item.str,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        fontSize: item.fontSize,
      }));

      const { blocks, lastHeading } = reconstructPageBlocksFromItems(
        positioned,
        pageIdx + 1,
        activeHeading,
      );
      allBlocks.push(...blocks);
      activeHeading = lastHeading;
    }

    const pageCount = Math.max(totalPages, items.length);
    const avgCharsPerPage = pageCount > 0 ? nonWhitespaceChars / pageCount : 0;

    if (pageCount === 0 || avgCharsPerPage < MIN_AVG_CHARS_PER_PDF_PAGE) {
      throw new AppError(
        422,
        ERROR_CODES.SCANNED_PDF_UNSUPPORTED,
        ERROR_MESSAGES.SCANNED_PDF_UNSUPPORTED,
      );
    }

    return {
      pageCount,
      nonWhitespaceChars,
      blocks: allBlocks,
    };
  } finally {
    await proxy.cleanup();
    if ('destroy' in proxy && typeof proxy.destroy === 'function') {
      await (proxy.destroy as () => Promise<void>)();
    }
  }
}

const GFM_TABLE_SEPARATOR_REGEX = /^\|(?:\s*:?-{3,}:?\s*\|)+$/;

function isGfmTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length >= 3;
}

export function parseTextOrMarkdownBuffer(buffer: Buffer): ParsedDocument {
  if (buffer.includes(0)) {
    throw new AppError(
      400,
      ERROR_CODES.UNSUPPORTED_FILE_TYPE,
      'Uploaded text document contains invalid binary bytes.',
    );
  }

  const rawText = buffer.toString('utf8').replace(/\r\n/g, '\n');
  const nonWhitespaceChars = rawText.replace(/\s+/g, '').length;

  if (nonWhitespaceChars === 0) {
    throw new AppError(
      422,
      ERROR_CODES.SCANNED_PDF_UNSUPPORTED,
      'Uploaded document contains no extractable text content.',
    );
  }

  const lines = rawText.split('\n');
  const blocks: ExtractedPageBlock[] = [];
  let currentHeading: string | null = null;
  let textLines: string[] = [];

  const flushText = (): void => {
    const content = textLines.join('\n').trim();
    if (content.length > 0) {
      blocks.push({
        pageNumber: 1,
        sectionHeading: currentHeading,
        blockType: 'TEXT',
        content,
      });
    }
    textLines = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();
    const nextLine = lines[i + 1]?.trim() ?? '';

    if (isGfmTableRow(trimmed) && GFM_TABLE_SEPARATOR_REGEX.test(nextLine)) {
      flushText();
      const tableLines: string[] = [trimmed, nextLine];
      i += 2;
      while (i < lines.length) {
        const rowLine = (lines[i] ?? '').trim();
        if (!isGfmTableRow(rowLine)) {
          break;
        }
        tableLines.push(rowLine);
        i += 1;
      }
      blocks.push({
        pageNumber: 1,
        sectionHeading: currentHeading,
        blockType: 'TABLE',
        content: tableLines.join('\n'),
      });
      continue;
    }

    const headingMatch = /^#{1,6}\s+(.+)$/.exec(trimmed);
    if (headingMatch && headingMatch[1]) {
      flushText();
      currentHeading = headingMatch[1].trim();
      textLines.push(trimmed);
    } else {
      textLines.push(line);
    }
    i += 1;
  }

  flushText();

  return {
    pageCount: 1,
    nonWhitespaceChars,
    blocks,
  };
}
