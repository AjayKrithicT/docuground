'use client';

import {
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  FILE_UPLOAD_CONSTRAINTS,
  INGESTION_STAGES,
  UI_COPY,
} from '@/constants/uiConstants';
import type { DocumentSummaryDto } from '@/types/api';

interface DocumentItemProps {
  document: DocumentSummaryDto;
  isSelected: boolean;
  isUpdatingVersion: boolean;
  isDeleting: boolean;
  onToggleScope: (documentId: string) => void;
  onUploadNewVersion: (documentId: string, file: File) => Promise<void>;
  onDelete: (documentId: string) => Promise<void>;
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) {
    return 'Just now';
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function DocumentItem({
  document,
  isSelected,
  isUpdatingVersion,
  isDeleting,
  onToggleScope,
  onUploadNewVersion,
  onDelete,
}: DocumentItemProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);
  const versionInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isUpdatingVersion) {
      setStageIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setStageIndex((prev) => (prev + 1) % INGESTION_STAGES.length);
    }, 1100);
    return () => clearInterval(timer);
  }, [isUpdatingVersion]);

  const handleVersionFileChange = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    await onUploadNewVersion(document.id, file);
  };

  const handleConfirmDelete = async (): Promise<void> => {
    await onDelete(document.id);
    setConfirmingDelete(false);
  };

  const activeStage = INGESTION_STAGES[stageIndex] ?? INGESTION_STAGES[0];

  return (
    <div
      className={`group rounded-xl border p-3.5 transition-all duration-200 animate-fade-in ${
        isSelected
          ? 'border-emerald-500/60 bg-emerald-950/20 shadow-[0_0_0_1px_rgba(16,185,129,0.2)]'
          : 'border-slate-800/90 bg-slate-900/55 hover:border-slate-700/90 hover:bg-slate-900/80'
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Custom styled scope checkbox */}
        <label className="relative mt-0.5 flex cursor-pointer items-center">
          <input
            type="checkbox"
            aria-label={`Scope chat to ${document.title}`}
            checked={isSelected}
            onChange={() => onToggleScope(document.id)}
            className="peer sr-only"
          />
          <span
            className={`flex h-4 w-4 items-center justify-center rounded border transition ${
              isSelected
                ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                : 'border-slate-600 bg-slate-950 text-transparent group-hover:border-slate-500'
            }`}
          >
            <Check className="h-3 w-3 stroke-[3]" />
          </span>
        </label>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <p className="truncate text-sm font-medium text-slate-100" title={document.title}>
                {document.title}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-2.5 w-2.5 text-emerald-400" />v{document.versionNumber}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
            <span className="font-mono text-slate-300">{document.chunkCount} chunks</span>
            <span aria-hidden="true">·</span>
            <span>
              {document.pageCount} {document.pageCount === 1 ? 'page' : 'pages'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeTime(document.modifiedAt)}</span>
          </div>

          <input
            ref={versionInputRef}
            type="file"
            accept={FILE_UPLOAD_CONSTRAINTS.ACCEPT_ATTRIBUTE}
            onChange={(e) => void handleVersionFileChange(e)}
            className="hidden"
          />

          {isUpdatingVersion && (
            <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 animate-fade-in">
              <Loader2 className="h-3 w-3 animate-spin text-emerald-400" />
              <span>{activeStage}...</span>
            </div>
          )}

          {confirmingDelete ? (
            <div className="mt-3 rounded-lg border border-rose-500/35 bg-rose-950/30 p-2.5 animate-fade-in">
              <p className="text-[11px] font-medium text-rose-200">
                {UI_COPY.DOCUMENTS.DELETE_CONFIRM_PROMPT}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60"
                >
                  {isDeleting && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>
                    {isDeleting
                      ? UI_COPY.DOCUMENTS.DELETING
                      : UI_COPY.DOCUMENTS.DELETE_CONFIRM_YES}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800"
                >
                  {UI_COPY.DOCUMENTS.DELETE_CONFIRM_CANCEL}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                disabled={isUpdatingVersion || isDeleting}
                onClick={() => versionInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${isUpdatingVersion ? 'animate-spin' : ''}`} />
                <span>
                  {isUpdatingVersion
                    ? UI_COPY.DOCUMENTS.UPLOADING_VERSION
                    : UI_COPY.DOCUMENTS.UPLOAD_NEW_VERSION}
                </span>
              </button>
              <button
                type="button"
                disabled={isUpdatingVersion || isDeleting}
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" />
                <span>{UI_COPY.DOCUMENTS.DELETE_BUTTON}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
