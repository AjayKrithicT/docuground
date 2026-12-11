'use client';

import { UI_COPY } from '@/constants/uiConstants';
import type { CitationDto } from '@/types/api';
import { MarkdownContent } from './MarkdownContent';

interface CitationInspectorProps {
  citation: CitationDto | null;
  onClose: () => void;
}

export function CitationInspector({ citation, onClose }: CitationInspectorProps) {
  if (!citation) {
    return null;
  }

  return (
    <aside
      aria-label={UI_COPY.CITATION_INSPECTOR.TITLE}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-800 bg-slate-900 shadow-2xl lg:static lg:z-auto lg:w-96 lg:shrink-0"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-emerald-300">
          {UI_COPY.CITATION_INSPECTOR.TITLE}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          {UI_COPY.CITATION_INSPECTOR.CLOSE}
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <dl className="space-y-3 text-xs">
            <div>
              <dt className="text-slate-400">{UI_COPY.CITATION_INSPECTOR.DOCUMENT_LABEL}</dt>
              <dd className="mt-0.5 font-medium text-white">{citation.documentTitle}</dd>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <dt className="text-slate-400">{UI_COPY.CITATION_INSPECTOR.VERSION_LABEL}</dt>
                <dd className="mt-0.5 font-semibold text-emerald-300">v{citation.versionNumber}</dd>
              </div>
              <div>
                <dt className="text-slate-400">{UI_COPY.CITATION_INSPECTOR.PAGE_LABEL}</dt>
                <dd className="mt-0.5 font-semibold text-white">Page {citation.pageNumber}</dd>
              </div>
              <div>
                <dt className="text-slate-400">{UI_COPY.CITATION_INSPECTOR.CHUNK_TYPE_LABEL}</dt>
                <dd className="mt-0.5 font-medium text-slate-200">{citation.chunkType}</dd>
              </div>
            </div>

            {citation.sectionHeading && (
              <div>
                <dt className="text-slate-400">{UI_COPY.CITATION_INSPECTOR.SECTION_LABEL}</dt>
                <dd className="mt-0.5 text-slate-200">{citation.sectionHeading}</dd>
              </div>
            )}

            <div>
              <dt className="text-slate-400">{UI_COPY.CITATION_INSPECTOR.CHUNK_ID_LABEL}</dt>
              <dd className="mt-1 break-all rounded bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-300">
                {citation.chunkId}
              </dd>
            </div>
          </dl>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            {UI_COPY.CITATION_INSPECTOR.QUOTE_LABEL}
          </p>
          <div className="rounded-xl border border-emerald-500/20 bg-slate-950/80 p-4">
            <MarkdownContent content={citation.quote} />
          </div>
        </div>
      </div>
    </aside>
  );
}
