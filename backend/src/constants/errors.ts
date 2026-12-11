export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_ALREADY_EXISTS: 'EMAIL_ALREADY_EXISTS',
  DOCUMENT_NOT_FOUND: 'DOCUMENT_NOT_FOUND',
  UNSUPPORTED_FILE_TYPE: 'UNSUPPORTED_FILE_TYPE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  SCANNED_PDF_UNSUPPORTED: 'SCANNED_PDF_UNSUPPORTED',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  DATABASE_UNAVAILABLE: 'DATABASE_UNAVAILABLE',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  NOT_FOUND: 'NOT_FOUND',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const ERROR_MESSAGES = {
  DATABASE_UNAVAILABLE: 'Database connection check failed.',
  ROUTE_NOT_FOUND: 'Requested API route does not exist.',
  INTERNAL_ERROR: 'An unexpected internal error occurred.',
  INVALID_JSON: 'Malformed JSON request body.',
  UNAUTHORIZED: 'Authentication required.',
  INVALID_CREDENTIALS: 'Invalid email or password.',
  EMAIL_ALREADY_EXISTS: 'An account with this email already exists.',
  DOCUMENT_NOT_FOUND: 'Document not found.',
  FILE_REQUIRED: 'A document file must be uploaded in the "file" field.',
  UNSUPPORTED_FILE_TYPE: 'Only PDF (.pdf), Markdown (.md), and plain text (.txt) files are supported.',
  FILE_TOO_LARGE: 'Uploaded file exceeds the 25 MB maximum size limit.',
  SCANNED_PDF_UNSUPPORTED: 'No selectable text layer found; scanned image PDFs require OCR.',
  RATE_LIMIT_EXCEEDED: 'Upstream AI API rate limit exceeded. Please retry shortly.',
  SERVICE_UNAVAILABLE: 'Upstream AI service is temporarily unavailable.',
} as const;
