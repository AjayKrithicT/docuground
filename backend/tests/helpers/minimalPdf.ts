export interface PdfTextOp {
  x: number;
  y: number;
  text: string;
  fontSize?: number;
}

function escapePdfString(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Generates a valid single- or multi-page PDF 1.4 buffer with explicit Tm text positioning
 * operators so pdfjs-dist extracts exact X/Y coordinates without external binary fixtures.
 */
export function buildMinimalPdf(pages: PdfTextOp[][]): Buffer {
  const objects: string[] = [];

  // 1: Catalog, 2: Pages, 3: Helvetica Font
  const pageObjStartId = 4;
  const pageIds: number[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    pageIds.push(pageObjStartId + i * 2);
  }

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`,
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  );

  for (let i = 0; i < pages.length; i += 1) {
    const pageOps = pages[i] ?? [];
    const pageId = pageObjStartId + i * 2;
    const contentId = pageId + 1;

    const streamLines = pageOps.map((op) => {
      const fontSize = op.fontSize ?? 11;
      return `BT /F1 ${fontSize} Tf 1 0 0 1 ${op.x} ${op.y} Tm (${escapePdfString(op.text)}) Tj ET`;
    });
    const streamBody = streamLines.join('\n');
    const streamLength = Buffer.byteLength(streamBody, 'latin1');

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    );
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  const totalObjects = objects.length + 1;

  pdf += `xref\n0 ${totalObjects}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    const offset = offsets[i] ?? 0;
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
