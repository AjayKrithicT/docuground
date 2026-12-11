export const EMBEDDING_BATCH_SIZE = 16;
export const EMBEDDING_DIMENSIONS = 768;
export const EMBEDDING_MAX_RETRIES = 3;
export const EMBEDDING_BASE_BACKOFF_MS = 500;

export const MIN_AVG_CHARS_PER_PDF_PAGE = 30;
export const MAX_UPLOAD_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export const MAX_TEXT_CHUNK_CHARS = 1600;
export const TEXT_CHUNK_OVERLAP_CHARS = 200;
export const MAX_TABLE_CHUNK_CHARS = 1800;

export const ALLOWED_EXTENSIONS = new Set(['.pdf', '.md', '.txt']);

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/markdown',
  'text/x-markdown',
  'text/plain',
  'application/octet-stream',
]);
