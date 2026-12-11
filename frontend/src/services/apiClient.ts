import { UI_COPY } from '@/constants/uiConstants';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  AskQuestionRequest,
  AuthCredentialsRequest,
  ChatMessageDto,
  DocumentSummaryDto,
  DocumentVersionDto,
  UserDto,
} from '@/types/api';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

function isErrorEnvelope(payload: unknown): payload is ApiErrorResponse {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof (payload as { error?: unknown }).error === 'object' &&
    (payload as { error?: unknown }).error !== null
  );
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      credentials: 'include',
    });
  } catch {
    throw new ApiClientError(0, 'NETWORK_ERROR', UI_COPY.ERRORS.NETWORK);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = await parseJsonSafe(response);

  if (!response.ok) {
    if (isErrorEnvelope(payload)) {
      const code =
        typeof payload.error.code === 'string' ? payload.error.code : 'REQUEST_FAILED';
      const message =
        typeof payload.error.message === 'string'
          ? payload.error.message
          : UI_COPY.ERRORS.GENERIC;
      throw new ApiClientError(response.status, code, message);
    }
    throw new ApiClientError(
      response.status,
      'REQUEST_FAILED',
      `${UI_COPY.ERRORS.GENERIC} (HTTP ${response.status})`,
    );
  }

  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('data' in payload)
  ) {
    throw new ApiClientError(
      response.status,
      'INVALID_RESPONSE',
      UI_COPY.ERRORS.GENERIC,
    );
  }

  return (payload as ApiSuccessResponse<T>).data;
}

export const apiClient = {
  register(credentials: AuthCredentialsRequest): Promise<UserDto> {
    return request<UserDto>('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
  },

  login(credentials: AuthCredentialsRequest): Promise<UserDto> {
    return request<UserDto>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
  },

  logout(): Promise<void> {
    return request<void>('/auth/logout', {
      method: 'POST',
    });
  },

  getCurrentUser(): Promise<UserDto> {
    return request<UserDto>('/auth/me', {
      method: 'GET',
      cache: 'no-store',
    });
  },

  listDocuments(): Promise<DocumentSummaryDto[]> {
    return request<DocumentSummaryDto[]>('/documents', {
      method: 'GET',
      cache: 'no-store',
    });
  },

  uploadDocument(file: File): Promise<DocumentSummaryDto> {
    const formData = new FormData();
    formData.append('file', file);
    return request<DocumentSummaryDto>('/documents', {
      method: 'POST',
      body: formData,
    });
  },

  uploadDocumentVersion(documentId: string, file: File): Promise<DocumentSummaryDto> {
    const formData = new FormData();
    formData.append('file', file);
    return request<DocumentSummaryDto>(`/documents/${encodeURIComponent(documentId)}/versions`, {
      method: 'POST',
      body: formData,
    });
  },

  listDocumentVersions(documentId: string): Promise<DocumentVersionDto[]> {
    return request<DocumentVersionDto[]>(
      `/documents/${encodeURIComponent(documentId)}/versions`,
      {
        method: 'GET',
        cache: 'no-store',
      },
    );
  },

  deleteDocument(documentId: string): Promise<void> {
    return request<void>(`/documents/${encodeURIComponent(documentId)}`, {
      method: 'DELETE',
    });
  },

  listChatMessages(): Promise<ChatMessageDto[]> {
    return request<ChatMessageDto[]>('/chat/messages', {
      method: 'GET',
      cache: 'no-store',
    });
  },

  askQuestion(payload: AskQuestionRequest): Promise<ChatMessageDto> {
    return request<ChatMessageDto>('/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  clearChatMessages(): Promise<void> {
    return request<void>('/chat/messages', {
      method: 'DELETE',
    });
  },
};
