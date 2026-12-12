'use client';

import { BookOpen, Check, Copy, FileText, Hash, Layers, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { UI_COPY } from '@/constants/uiConstants';
import type { CitationDto } from '@/types/api';
import { MarkdownContent } from './MarkdownContent';

interface CitationInspectorProps {
  citation: CitationDto | null;
  onClose: () => void;
}

export function CitationInspector({ citation, onClose }: CitationInspectorProps) {
  const [copied, setCopied] = useState(false);

  if (!citation) {
    return null;
  }

  const handleCopyExcerpt = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(citation.quote);
      setCopied(true);
      toast.success(UI_COPY.TOASTS.EXCERPT_COPIED);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(UI_COPY.TOASTS.COPY_FAILED);
    }
  };

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-sm lg:hidden"
      />
      <aside
        aria-label={UI_COPY.CITATION_INSPECTOR.TITLE}
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-800/90 bg-slate-900/95 shadow-2xl backdrop-blur-xl animate-slide-in-right lg:static lg:z-auto lg:w-96 lg:shrink-0"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-emerald-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              {UI_COPY.CITATION_INSPECTOR.TITLE}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={UI_COPY.CITATION_INSPECTOR.CLOSE}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span>{UI_COPY.CITATION_INSPECTOR.CLOSE}</span>
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/70 p-4">
            <div className="flex items-start gap-2.5">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                  {UI_COPY.CITATION_INSPECTOR.DOCUMENT_LABEL}
                </p>
                <p className="mt-0.5 break-words text-sm font-semibold text-white">
                  {citation.documentTitle}
                </p>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                v{citation.versionNumber}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-200">
                Page {citation.pageNumber}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
                <Layers className="h-3 w-3 text-slate-400" />
                <span>{citation.chunkType}</span>
              </span>
            </div>

            {citation.sectionHeading && (
              <div className="mt-3 border-t border-slate-800/80 pt-3">
                <p className="text-[11px] text-slate-400">
                  {UI_COPY.CITATION_INSPECTOR.SECTION_LABEL}
                </p>
                <p className="mt-0.5 text-xs font-medium text-slate-200">
                  {citation.sectionHeading}
                </p>
              </div>
            )}

            <div className="mt-3 border-t border-slate-800/80 pt-3">
              <p className="flex items-center gap-1 text-[11px] text-slate-400">
                <Hash className="h-3 w-3" />
                <span>{UI_COPY.CITATION_INSPECTOR.CHUNK_ID_LABEL}</span>
              </p>
              <p className="mt-1 break-all rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 font-mono text-[11px] text-slate-300">
                {citation.chunkId}
              </p>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {UI_COPY.CITATION_INSPECTOR.QUOTE_LABEL}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyExcerpt()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                {copied ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>
                  {copied
                    ? UI_COPY.CITATION_INSPECTOR.COPIED_QUOTE
                    : UI_COPY.CITATION_INSPECTOR.COPY_QUOTE}
                </span>
              </button>
            </div>
            <div className="rounded-xl border border-emerald-500/25 bg-slate-950/85 p-4 shadow-inner">
              <MarkdownContent content={citation.quote} />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
