import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ERROR_CODES } from '../src/constants/errors';
import { AppError } from '../src/errors/AppError';
import { l2Normalize } from '../src/providers/geminiEmbeddingProvider';
import {
  chunkDocumentBlocks,
  splitTableBlockWithRepeatedHeader,
} from '../src/services/documentChunker';
import {
  parsePdfBuffer,
  reconstructPageBlocksFromItems,
} from '../src/services/pdfTableExtractor';
import type { ExtractedPageBlock, PositionedTextItem } from '../src/types/document';
import { buildMinimalPdf } from './helpers/minimalPdf';

describe('PDF Table Extractor, Chunker & L2 Normalization Unit Tests', () => {
  it('reconstructs tabular coordinates into GFM Markdown tables with exact page numbers', () => {
    const items: PositionedTextItem[] = [
      { str: '1. Service Level Agreement', x: 50, y: 740, width: 160, height: 14, fontSize: 14 },
      { str: 'Tier', x: 50, y: 690, width: 25, height: 11, fontSize: 11 },
      { str: 'Uptime', x: 180, y: 690, width: 40, height: 11, fontSize: 11 },
      { str: 'Price', x: 310, y: 690, width: 30, height: 11, fontSize: 11 },
      { str: 'Starter', x: 50, y: 670, width: 38, height: 11, fontSize: 11 },
      { str: '99.5%', x: 180, y: 670, width: 35, height: 11, fontSize: 11 },
      { str: '$29', x: 310, y: 670, width: 20, height: 11, fontSize: 11 },
      { str: 'Enterprise', x: 50, y: 650, width: 52, height: 11, fontSize: 11 },
      { str: '99.99%', x: 180, y: 650, width: 42, height: 11, fontSize: 11 },
      { str: '$299', x: 310, y: 650, width: 28, height: 11, fontSize: 11 },
    ];

    const { blocks } = reconstructPageBlocksFromItems(items, 3);
    assert.equal(blocks.length, 2);

    const textBlock = blocks[0];
    const tableBlock = blocks[1];
    assert.ok(textBlock);
    assert.ok(tableBlock);

    assert.equal(textBlock.blockType, 'TEXT');
    assert.equal(textBlock.pageNumber, 3);
    assert.equal(tableBlock.blockType, 'TABLE');
    assert.equal(tableBlock.pageNumber, 3);
    assert.equal(tableBlock.sectionHeading, '1. Service Level Agreement');
    assert.equal(
      tableBlock.content,
      [
        '| Tier | Uptime | Price |',
        '| --- | --- | --- |',
        '| Starter | 99.5% | $29 |',
        '| Enterprise | 99.99% | $299 |',
      ].join('\n'),
    );
  });

  it('extracts multi-page PDF tables and narrative text via unpdf/pdfjs-dist', async () => {
    const pdfBuffer = buildMinimalPdf([
      [
        { x: 50, y: 740, text: 'Company Policy Overview', fontSize: 14 },
        { x: 50, y: 710, text: 'All employees must complete annual compliance review.', fontSize: 11 },
      ],
      [
        { x: 50, y: 740, text: 'Pricing Schedule', fontSize: 14 },
        { x: 50, y: 700, text: 'Plan', fontSize: 11 },
        { x: 200, y: 700, text: 'SLA', fontSize: 11 },
        { x: 340, y: 700, text: 'Rate', fontSize: 11 },
        { x: 50, y: 680, text: 'Tier 1', fontSize: 11 },
        { x: 200, y: 680, text: '99.9%', fontSize: 11 },
        { x: 340, y: 680, text: '$49', fontSize: 11 },
        { x: 50, y: 660, text: 'Tier 2', fontSize: 11 },
        { x: 200, y: 660, text: '99.99%', fontSize: 11 },
        { x: 340, y: 660, text: '$199', fontSize: 11 },
      ],
    ]);

    const parsed = await parsePdfBuffer(pdfBuffer);
    assert.equal(parsed.pageCount, 2);

    const page2Table = parsed.blocks.find(
      (block) => block.pageNumber === 2 && block.blockType === 'TABLE',
    );
    assert.ok(page2Table, 'Expected a reconstructed TABLE block on page 2');
    assert.match(page2Table.content, /\| Plan \| SLA \| Rate \|/);
    assert.match(page2Table.content, /\| Tier 2 \| 99\.99% \| \$199 \|/);
  });

  it('rejects scanned/low-text PDFs with HTTP 422 SCANNED_PDF_UNSUPPORTED', async () => {
    const scannedPdf = buildMinimalPdf([
      [{ x: 50, y: 700, text: 'Scan 1' }],
    ]);

    await assert.rejects(
      async () => parsePdfBuffer(scannedPdf),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 422);
        assert.equal(err.code, ERROR_CODES.SCANNED_PDF_UNSUPPORTED);
        return true;
      },
    );
  });

  it('splits oversized GFM tables on row boundaries and repeats header + separator', () => {
    const header = '| ID | Region | Revenue | Status |';
    const separator = '| --- | --- | --- | --- |';
    const rows = Array.from({ length: 12 }, (_, idx) =>
      `| R-${String(idx + 1).padStart(2, '0')} | North America | $${(idx + 1) * 1000} | Active |`,
    );
    const fullTable = [header, separator, ...rows].join('\n');

    const tableParts = splitTableBlockWithRepeatedHeader(fullTable, 220);
    assert.ok(tableParts.length > 2, 'Expected oversized table to split into multiple chunks');

    for (const part of tableParts) {
      const lines = part.split('\n');
      assert.equal(lines[0], header);
      assert.equal(lines[1], separator);
      assert.ok(lines.length >= 3, 'Every continuation chunk must contain at least 1 data row');
      assert.ok(part.length <= 220, `Expected chunk length <= 220, got ${part.length}`);
    }

    const reconstructedRows = tableParts.flatMap((part) => part.split('\n').slice(2));
    assert.deepEqual(reconstructedRows, rows);

    const blocks: ExtractedPageBlock[] = [
      {
        pageNumber: 4,
        sectionHeading: 'Quarterly Revenue',
        blockType: 'TABLE',
        content: fullTable,
      },
    ];
    const chunks = chunkDocumentBlocks(blocks, { maxTableChars: 220 });
    assert.equal(chunks.length, tableParts.length);
    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      assert.ok(chunk);
      assert.equal(chunk.chunkIndex, i);
      assert.equal(chunk.pageNumber, 4);
      assert.equal(chunk.chunkType, 'TABLE');
      assert.ok(chunk.content.startsWith(`${header}\n${separator}\n`));
    }
  });

  it('L2-normalizes embedding vectors cleanly without NaN on zero vectors', () => {
    const normalized = l2Normalize([3, 4, 0, 0]);
    const norm = Math.sqrt(normalized.reduce((acc, v) => acc + v * v, 0));
    assert.ok(Math.abs(norm - 1) < 1e-9, `Expected unit L2 norm, got ${norm}`);
    assert.ok(Math.abs((normalized[0] ?? 0) - 0.6) < 1e-9);
    assert.ok(Math.abs((normalized[1] ?? 0) - 0.8) < 1e-9);

    const zeroNormalized = l2Normalize([0, 0, 0]);
    assert.deepEqual(zeroNormalized, [0, 0, 0]);
  });
});
