export interface AuditMetadata {
  createdBy: string | null;
  createdAt: string;
  modifiedBy: string | null;
  modifiedAt: string;
  isActive: boolean;
}

export interface ApiSuccessResponse<T> {
  data: T;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
}

export interface ApiErrorResponse {
  error: ApiErrorDetail;
}

export interface AuthCredentialsRequest {
  email: string;
  password: string;
}

export interface UserDto extends AuditMetadata {
  id: string;
  email: string;
}

export type DocumentStatus = 'PROCESSING' | 'READY' | 'FAILED';

export interface DocumentSummaryDto extends AuditMetadata {
  id: string;
  title: string;
  logicalKey: string;
  activeVersionId: string;
  versionNumber: number;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  pageCount: number;
  chunkCount: number;
  status: DocumentStatus;
}

export type DocumentDto = DocumentSummaryDto;

export interface DocumentVersionDto extends AuditMetadata {
  id: string;
  documentId: string;
  versionNumber: number;
  originalFilename: string;
  status: DocumentStatus;
  errorMessage: string | null;
  pageCount: number | null;
  processedAt: string | null;
}

export type ChunkType = 'TEXT' | 'TABLE';

export interface CitationDto {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  versionNumber: number;
  pageNumber: number;
  sectionHeading: string | null;
  chunkType: ChunkType;
  quote: string;
}

export type ChatRole = 'user' | 'assistant';

export interface ChatMessageDto extends AuditMetadata {
  id: string;
  role: ChatRole;
  content: string;
  citations: CitationDto[];
  abstained: boolean;
}

export interface AskQuestionRequest {
  question: string;
  documentIds?: string[];
}
