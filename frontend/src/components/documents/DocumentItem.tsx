'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { FILE_UPLOAD_CONSTRAINTS, UI_COPY } from '@/constants/uiConstants';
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

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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
  const versionInputRef = useRef<HTMLInputElement | null>(null);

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

  return (
    <div
      className={`rounded-xl border p-3.5 transition ${
        isSelected
          ? 'border-emerald-500/60 bg-emerald-950/20'
          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <input
          type="checkbox"
          aria-label={`Scope chat to ${document.title}`}
          checked={isSelected}
          onChange={() => onToggleScope(document.id)}
          className="mt-1 h-4 w-4 cursor-pointer rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-medium text-slate-100" title={document.title}>
              {document.title}
            </p>
            <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
              v{document.versionNumber}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
            <span>{document.chunkCount} chunks</span>
            <span aria-hidden="true">·</span>
            <span>{document.pageCount} {document.pageCount === 1 ? 'page' : 'pages'}</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimestamp(document.modifiedAt)}</span>
          </div>

          <input
            ref={versionInputRef}
            type="file"
            accept={FILE_UPLOAD_CONSTRAINTS.ACCEPT_ATTRIBUTE}
            onChange={(e) => void handleVersionFileChange(e)}
            className="hidden"
          />

          {confirmingDelete ? (
            <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/30 p-2.5">
              <p className="text-xs text-rose-200">{UI_COPY.DOCUMENTS.DELETE_CONFIRM_PROMPT}</p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete()}
                  className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-rose-500 disabled:opacity-60"
                >
                  {isDeleting ? UI_COPY.DOCUMENTS.DELETING : UI_COPY.DOCUMENTS.DELETE_CONFIRM_YES}
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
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
                className="rounded-md border border-slate-700 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isUpdatingVersion
                  ? UI_COPY.DOCUMENTS.UPLOADING_VERSION
                  : UI_COPY.DOCUMENTS.UPLOAD_NEW_VERSION}
              </button>
              <button
                type="button"
                disabled={isUpdatingVersion || isDeleting}
                onClick={() => setConfirmingDelete(true)}
                className="rounded-md border border-slate-800 px-2.5 py-1 text-xs font-medium text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {UI_COPY.DOCUMENTS.DELETE_BUTTON}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
