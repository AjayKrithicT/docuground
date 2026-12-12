'use client';

import { BookOpen, ShieldAlert, Sparkles, User } from 'lucide-react';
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
      <div className="flex justify-end animate-slide-up">
        <div className="max-w-2xl rounded-2xl rounded-br-sm border border-emerald-500/30 bg-emerald-600/15 px-4 py-3 text-sm text-slate-100 shadow-sm">
          <div className="mb-1 flex items-center justify-end gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            <span>{UI_COPY.CHAT.USER_ROLE_LABEL}</span>
            <User className="h-3 w-3" />
          </div>
          <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start animate-slide-up">
      <div className="w-full max-w-3xl rounded-2xl rounded-bl-sm border border-slate-800/90 bg-slate-900/85 px-4 py-3.5 shadow-md">
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span>{UI_COPY.CHAT.ASSISTANT_ROLE_LABEL}</span>
          </span>

          {message.abstained && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
              <ShieldAlert className="h-3 w-3" />
              <span>{UI_COPY.CHAT.ABSTAINED_BADGE}</span>
            </span>
          )}
        </div>

        {message.abstained ? (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-950/25 px-4 py-3 text-sm text-amber-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p className="leading-relaxed">{message.content}</p>
          </div>
        ) : (
          <MarkdownContent content={message.content} />
        )}

        {message.citations.length > 0 && (
          <div className="mt-3.5 border-t border-slate-800/80 pt-3">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <BookOpen className="h-3 w-3 text-emerald-400" />
              <span>{UI_COPY.CHAT.CITATIONS_LABEL}</span>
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
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                        : 'border-slate-700/80 bg-slate-950/80 text-slate-300 hover:border-emerald-500/50 hover:text-emerald-200'
                    }`}
                  >
                    <span className="font-mono font-semibold text-emerald-400">
                      [{index + 1}]
                    </span>
                    <span className="max-w-[160px] truncate font-medium">
                      {citation.documentTitle}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      · p.{citation.pageNumber}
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
