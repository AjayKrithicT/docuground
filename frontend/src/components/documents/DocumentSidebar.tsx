'use client';

import { FileText, Loader2, Search, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  FILE_UPLOAD_CONSTRAINTS,
  INGESTION_STAGES,
  UI_COPY,
} from '@/constants/uiConstants';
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
  onUploadNewDocument,
  onUploadNewVersion,
  onDeleteDocument,
  onToggleDocumentScope,
  onClearScopeSelection,
}: DocumentSidebarProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isUploading) {
      setStageIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setStageIndex((prev) => (prev + 1) % INGESTION_STAGES.length);
    }, 1100);
    return () => clearInterval(timer);
  }, [isUploading]);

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

  const activeStage = INGESTION_STAGES[stageIndex] ?? INGESTION_STAGES[0];

  return (
    <aside className="flex h-full flex-col border-b border-slate-800/80 bg-slate-900/40 lg:w-96 lg:shrink-0 lg:border-b-0 lg:border-r">
      <div className="border-b border-slate-800/80 px-4 py-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-emerald-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              {UI_COPY.DOCUMENTS.SIDEBAR_TITLE}
            </h2>
          </div>
          <span className="rounded-full border border-slate-700/70 bg-slate-800/80 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-300">
            {documents.length}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <Search className="h-3 w-3 text-slate-500" />
            <span>
              {selectedDocumentIds.length === 0
                ? UI_COPY.DOCUMENTS.SCOPE_ALL_BADGE
                : `Scoped to ${selectedDocumentIds.length} ${
                    selectedDocumentIds.length === 1 ? 'document' : 'documents'
                  }`}
            </span>
          </span>
          {selectedDocumentIds.length > 0 && (
            <button
              type="button"
              onClick={onClearScopeSelection}
              className="inline-flex items-center gap-1 font-medium text-emerald-400 transition hover:text-emerald-300"
            >
              <X className="h-3 w-3" />
              <span>{UI_COPY.DOCUMENTS.CLEAR_SCOPE}</span>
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
          onClick={() => {
            if (!isUploading) {
              fileInputRef.current?.click();
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`group cursor-pointer rounded-xl border border-dashed p-4 text-center transition-all duration-200 ${
            isDragOver
              ? 'scale-[1.01] border-emerald-400 bg-emerald-500/15 shadow-[0_0_24px_rgba(16,185,129,0.18)]'
              : 'border-slate-700/90 bg-slate-950/60 hover:border-emerald-500/50 hover:bg-slate-950/90'
          }`}
        >
          <div className="mx-auto mb-2.5 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-emerald-400 transition group-hover:border-emerald-500/30 group-hover:bg-emerald-500/10">
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
          </div>

          <p className="text-xs font-semibold text-slate-100">
            {isUploading
              ? UI_COPY.DOCUMENTS.UPLOADING_BUTTON
              : isDragOver
                ? UI_COPY.DOCUMENTS.DROPZONE_ACTIVE
                : UI_COPY.DOCUMENTS.UPLOAD_BUTTON}
          </p>

          {isUploading ? (
            <div className="mt-2.5 space-y-1.5">
              <p className="text-[11px] font-medium text-emerald-300">{activeStage}...</p>
              <div className="flex justify-center gap-1.5">
                {INGESTION_STAGES.map((stage, idx) => (
                  <span
                    key={stage}
                    className={`h-1 w-8 rounded-full transition-all duration-300 ${
                      idx === stageIndex ? 'bg-emerald-400' : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-1 text-[11px] text-slate-400">{UI_COPY.DOCUMENTS.DROPZONE_HINT}</p>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto px-4 pb-4">
        {isLoading ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="rounded-xl border border-slate-800/70 bg-slate-900/40 p-3.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="skeleton-shimmer h-4 w-40 rounded" />
                  <div className="skeleton-shimmer h-4 w-10 rounded-full" />
                </div>
                <div className="skeleton-shimmer mt-2.5 h-3 w-32 rounded" />
                <div className="mt-3 flex gap-2">
                  <div className="skeleton-shimmer h-6 w-24 rounded-lg" />
                  <div className="skeleton-shimmer h-6 w-16 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/45 p-6 text-center animate-fade-in">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-400">
              <FileText className="h-5 w-5" />
            </div>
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
