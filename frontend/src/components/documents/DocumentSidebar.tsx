'use client';

import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { FILE_UPLOAD_CONSTRAINTS, UI_COPY } from '@/constants/uiConstants';
import type { DocumentSummaryDto } from '@/types/api';
import { DocumentItem } from './DocumentItem';

interface DocumentSidebarProps {
  documents: DocumentSummaryDto[];
  isLoading: boolean;
  isUploading: boolean;
  uploadingVersionDocId: string | null;
  deletingDocId: string | null;
  selectedDocumentIds: string[];
  error: string | null;
  statusNotice: string | null;
  onUploadNewDocument: (file: File) => Promise<void>;
  onUploadNewVersion: (documentId: string, file: File) => Promise<void>;
  onDeleteDocument: (documentId: string) => Promise<void>;
  onToggleDocumentScope: (documentId: string) => void;
  onClearScopeSelection: () => void;
  onClearFeedback: () => void;
}

export function DocumentSidebar({
  documents,
  isLoading,
  isUploading,
  uploadingVersionDocId,
  deletingDocId,
  selectedDocumentIds,
  error,
  statusNotice,
  onUploadNewDocument,
  onUploadNewVersion,
  onDeleteDocument,
  onToggleDocumentScope,
  onClearScopeSelection,
  onClearFeedback,
}: DocumentSidebarProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    await onUploadNewDocument(file);
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>): Promise<void> => {
    event.preventDefault();
    setIsDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (!file || isUploading) {
      return;
    }
    await onUploadNewDocument(file);
  };

  return (
    <aside className="flex h-full flex-col border-b border-slate-800 bg-slate-900/40 lg:w-96 lg:shrink-0 lg:border-b-0 lg:border-r">
      <div className="border-b border-slate-800 px-4 py-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
            {UI_COPY.DOCUMENTS.SIDEBAR_TITLE}
          </h2>
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300">
            {documents.length}
          </span>
        </div>

        <div className="mt-2 flex items-center justify-between text-xs">
          <span className="text-slate-400">
            {selectedDocumentIds.length === 0
              ? UI_COPY.DOCUMENTS.SCOPE_ALL_BADGE
              : `Scoped to ${selectedDocumentIds.length} ${
                  selectedDocumentIds.length === 1 ? 'document' : 'documents'
                }`}
          </span>
          {selectedDocumentIds.length > 0 && (
            <button
              type="button"
              onClick={onClearScopeSelection}
              className="font-medium text-emerald-400 transition hover:text-emerald-300"
            >
              {UI_COPY.DOCUMENTS.CLEAR_SCOPE}
            </button>
          )}
        </div>
      </div>

      <div className="p-4">
        <input
          ref={fileInputRef}
          type="file"
          accept={FILE_UPLOAD_CONSTRAINTS.ACCEPT_ATTRIBUTE}
          onChange={(e) => void handleFileSelected(e)}
          className="hidden"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => void handleDrop(e)}
          className={`rounded-xl border border-dashed p-4 text-center transition ${
            isDragOver
              ? 'border-emerald-400 bg-emerald-500/10'
              : 'border-slate-700 bg-slate-950/50 hover:border-slate-600'
          }`}
        >
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isUploading
              ? UI_COPY.DOCUMENTS.UPLOADING_BUTTON
              : UI_COPY.DOCUMENTS.UPLOAD_BUTTON}
          </button>
          <p className="mt-2 text-[11px] text-slate-400">{UI_COPY.DOCUMENTS.DROPZONE_HINT}</p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-start justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={onClearFeedback}
              className="shrink-0 text-rose-300 hover:text-white"
            >
              ×
            </button>
          </div>
        )}

        {statusNotice && !error && (
          <div className="mt-3 flex items-start justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={onClearFeedback}
              className="shrink-0 text-emerald-300 hover:text-white"
            >
              ×
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto px-4 pb-4">
        {isLoading ? (
          <div className="space-y-2.5">
            <div className="h-24 animate-pulse rounded-xl bg-slate-800/60" />
            <div className="h-24 animate-pulse rounded-xl bg-slate-800/60" />
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-5 text-center">
            <p className="text-sm font-medium text-slate-200">{UI_COPY.DOCUMENTS.EMPTY_TITLE}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {UI_COPY.DOCUMENTS.EMPTY_DESCRIPTION}
            </p>
          </div>
        ) : (
          documents.map((doc) => (
            <DocumentItem
              key={doc.id}
              document={doc}
              isSelected={selectedDocumentIds.includes(doc.id)}
              isUpdatingVersion={uploadingVersionDocId === doc.id}
              isDeleting={deletingDocId === doc.id}
              onToggleScope={onToggleDocumentScope}
              onUploadNewVersion={onUploadNewVersion}
              onDelete={onDeleteDocument}
            />
          ))
        )}
      </div>
    </aside>
  );
}
