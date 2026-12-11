'use client';

import { UI_COPY } from '@/constants/uiConstants';
import type { ChatMessageDto, CitationDto } from '@/types/api';
import { MarkdownContent } from './MarkdownContent';

interface MessageBubbleProps {
  message: ChatMessageDto;
  selectedCitation: CitationDto | null;
  onSelectCitation: (citation: CitationDto) => void;
}

export function MessageBubble({
  message,
  selectedCitation,
  onSelectCitation,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-2xl rounded-2xl rounded-br-sm border border-emerald-500/30 bg-emerald-600/20 px-4 py-3 text-sm text-slate-100">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            {UI_COPY.CHAT.USER_ROLE_LABEL}
          </p>
          <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-3xl rounded-2xl rounded-bl-sm border border-slate-800 bg-slate-900/90 px-4 py-3.5 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {UI_COPY.CHAT.ASSISTANT_ROLE_LABEL}
          </span>

          {message.abstained && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
              {UI_COPY.CHAT.ABSTAINED_BADGE}
            </span>
          )}
        </div>

        {message.abstained ? (
          <div className="rounded-lg border border-amber-500/25 bg-amber-950/20 px-3.5 py-2.5 text-sm text-amber-100">
            {message.content}
          </div>
        ) : (
          <MarkdownContent content={message.content} />
        )}

        {message.citations.length > 0 && (
          <div className="mt-3 border-t border-slate-800 pt-2.5">
            <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {UI_COPY.CHAT.CITATIONS_LABEL}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {message.citations.map((citation, index) => {
                const isSelected =
                  selectedCitation?.chunkId === citation.chunkId &&
                  selectedCitation?.quote === citation.quote;

                return (
                  <button
                    key={`${citation.chunkId}-${index}`}
                    type="button"
                    onClick={() => onSelectCitation(citation)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-200'
                    }`}
                  >
                    <span className="font-semibold text-emerald-400">[{index + 1}]</span>
                    <span className="max-w-[160px] truncate">{citation.documentTitle}</span>
                    <span className="text-slate-400">
                      v{citation.versionNumber} · p.{citation.pageNumber}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
