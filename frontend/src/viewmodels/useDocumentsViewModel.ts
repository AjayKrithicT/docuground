'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FILE_UPLOAD_CONSTRAINTS, UI_COPY } from '@/constants/uiConstants';
import { ApiClientError, apiClient } from '@/services/apiClient';
import type { DocumentSummaryDto } from '@/types/api';

export interface DocumentsViewModel {
  documents: DocumentSummaryDto[];
  isLoading: boolean;
  isUploading: boolean;
  uploadingVersionDocId: string | null;
  deletingDocId: string | null;
  selectedDocumentIds: string[];
  error: string | null;
  statusNotice: string | null;
  refreshDocuments: () => Promise<void>;
  uploadNewDocument: (file: File) => Promise<void>;
  uploadNewVersion: (documentId: string, file: File) => Promise<void>;
  deleteDocument: (documentId: string) => Promise<void>;
  toggleDocumentScope: (documentId: string) => void;
  clearScopeSelection: () => void;
  clearFeedback: () => void;
}

function validateUploadFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  const hasAllowedExtension = FILE_UPLOAD_CONSTRAINTS.ALLOWED_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext),
  );
  if (!hasAllowedExtension) {
    return UI_COPY.DOCUMENTS.UNSUPPORTED_EXTENSION;
  }
  if (file.size > FILE_UPLOAD_CONSTRAINTS.MAX_SIZE_BYTES) {
    return UI_COPY.DOCUMENTS.FILE_TOO_LARGE;
  }
  return null;
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return UI_COPY.ERRORS.GENERIC;
}

export function useDocumentsViewModel(isAuthenticated: boolean): DocumentsViewModel {
  const [documents, setDocuments] = useState<DocumentSummaryDto[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadingVersionDocId, setUploadingVersionDocId] = useState<string | null>(null);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const refreshDocuments = useCallback(async (): Promise<void> => {
    if (!isAuthenticated) {
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const items = await apiClient.listDocuments();
      setDocuments(items);
      const activeIds = new Set(items.map((doc) => doc.id));
      setSelectedDocumentIds((prev) => prev.filter((id) => activeIds.has(id)));
    } catch (err: unknown) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setDocuments([]);
      setSelectedDocumentIds([]);
      setError(null);
      setStatusNotice(null);
      return;
    }
    void refreshDocuments();
  }, [isAuthenticated, refreshDocuments]);

  const uploadNewDocument = useCallback(async (file: File): Promise<void> => {
    const validationError = validateUploadFile(file);
    if (validationError) {
      setError(validationError);
      setStatusNotice(null);
      toast.error(validationError);
      return;
    }

    setIsUploading(true);
    setError(null);
    setStatusNotice(null);
    try {
      const saved = await apiClient.uploadDocument(file);
      setDocuments((prev) => {
        const withoutExisting = prev.filter((doc) => doc.id !== saved.id);
        return [saved, ...withoutExisting];
      });
      const successMsg = `Indexed "${saved.title}" (v${saved.versionNumber}, ${saved.chunkCount} chunks).`;
      setStatusNotice(successMsg);
      toast.success(successMsg);
    } catch (err: unknown) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setIsUploading(false);
    }
  }, []);

  const uploadNewVersion = useCallback(async (documentId: string, file: File): Promise<void> => {
    const validationError = validateUploadFile(file);
    if (validationError) {
      setError(validationError);
      setStatusNotice(null);
      toast.error(validationError);
      return;
    }

    setUploadingVersionDocId(documentId);
    setError(null);
    setStatusNotice(null);
    try {
      const updated = await apiClient.uploadDocumentVersion(documentId, file);
      setDocuments((prev) => {
        const withoutOld = prev.filter((doc) => doc.id !== updated.id);
        return [updated, ...withoutOld];
      });
      const successMsg = `Promoted "${updated.title}" to v${updated.versionNumber} (${updated.chunkCount} chunks).`;
      setStatusNotice(successMsg);
      toast.success(successMsg);
    } catch (err: unknown) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setUploadingVersionDocId(null);
    }
  }, []);

  const deleteDocument = useCallback(async (documentId: string): Promise<void> => {
    setDeletingDocId(documentId);
    setError(null);
    setStatusNotice(null);
    try {
      await apiClient.deleteDocument(documentId);
      setDocuments((prev) => prev.filter((doc) => doc.id !== documentId));
      setSelectedDocumentIds((prev) => prev.filter((id) => id !== documentId));
      setStatusNotice(UI_COPY.TOASTS.DOCUMENT_DELETED);
      toast.success(UI_COPY.TOASTS.DOCUMENT_DELETED);
    } catch (err: unknown) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setDeletingDocId(null);
    }
  }, []);

  const toggleDocumentScope = useCallback((documentId: string) => {
    setSelectedDocumentIds((prev) =>
      prev.includes(documentId)
        ? prev.filter((id) => id !== documentId)
        : [...prev, documentId],
    );
  }, []);

  const clearScopeSelection = useCallback(() => {
    setSelectedDocumentIds([]);
  }, []);

  const clearFeedback = useCallback(() => {
    setError(null);
    setStatusNotice(null);
  }, []);

  return {
    documents,
    isLoading,
    isUploading,
    uploadingVersionDocId,
    deletingDocId,
    selectedDocumentIds,
    error,
    statusNotice,
    refreshDocuments,
    uploadNewDocument,
    uploadNewVersion,
    deleteDocument,
    toggleDocumentScope,
    clearScopeSelection,
    clearFeedback,
  };
}
