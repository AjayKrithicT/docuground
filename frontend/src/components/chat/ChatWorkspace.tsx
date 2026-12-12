'use client';

import {
  ArrowUpRight,
  Layers,
  Loader2,
  MessageSquareText,
  SendHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { CHAT_SAMPLE_PROMPTS, UI_COPY } from '@/constants/uiConstants';
import type { ChatMessageDto, CitationDto, DocumentSummaryDto } from '@/types/api';
import { MessageBubble } from './MessageBubble';

interface ChatWorkspaceProps {
  messages: ChatMessageDto[];
  documents: DocumentSummaryDto[];
  selectedDocumentIds: string[];
  selectedCitation: CitationDto | null;
  isLoadingHistory: boolean;
  isSending: boolean;
  isClearing: boolean;
  error: string | null;
  onSendQuestion: (question: string, scopedDocumentIds: string[]) => Promise<boolean>;
  onClearHistory: () => Promise<void>;
  onSelectCitation: (citation: CitationDto) => void;
  onClearError: () => void;
}

export function ChatWorkspace({
  messages,
  documents,
  selectedDocumentIds,
  selectedCitation,
  isLoadingHistory,
  isSending,
  isClearing,
  onSendQuestion,
  onClearHistory,
  onSelectCitation,
}: ChatWorkspaceProps) {
  const [question, setQuestion] = useState('');
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.style.height = 'auto';
    const nextHeight = Math.min(textarea.scrollHeight, 160);
    textarea.style.height = `${Math.max(nextHeight, 44)}px`;
  }, [question]);

  const scopedDocs = documents.filter((doc) => selectedDocumentIds.includes(doc.id));
  const scopeLabel =
    scopedDocs.length === 0
      ? UI_COPY.DOCUMENTS.SCOPE_ALL_BADGE
      : `${scopedDocs.length} scoped: ${scopedDocs.map((doc) => doc.title).join(', ')}`;

  const submitQuestion = async (rawPrompt: string): Promise<void> => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || isSending) {
      return;
    }
    setQuestion('');
    const sent = await onSendQuestion(trimmed, selectedDocumentIds);
    if (!sent) {
      setQuestion(trimmed);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    await submitQuestion(question);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitQuestion(question);
    }
  };

  const handleSamplePromptClick = (promptText: string): void => {
    if (documents.length > 0 && !isSending) {
      void submitQuestion(promptText);
      return;
    }
    setQuestion(promptText);
    textareaRef.current?.focus();
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/35 px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <MessageSquareText className="h-4 w-4 shrink-0 text-emerald-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            {UI_COPY.CHAT.HEADER_TITLE}
          </h2>
          <span
            title={scopeLabel}
            className={`inline-flex max-w-xs items-center gap-1.5 truncate rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              scopedDocs.length === 0
                ? 'border-slate-700/80 bg-slate-900 text-slate-300'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            <Layers className="h-3 w-3 shrink-0" />
            <span className="truncate">{scopeLabel}</span>
          </span>
          <span className="hidden rounded-full border border-slate-800 bg-slate-900/70 px-2 py-0.5 font-mono text-[11px] text-slate-400 sm:inline-block">
            {documents.length} {documents.length === 1 ? 'doc' : 'docs'}
          </span>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            disabled={isClearing || isSending}
            onClick={() => void onClearHistory()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/60 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white disabled:opacity-50"
          >
            {isClearing ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Trash2 className="h-3 w-3 text-slate-400" />
            )}
            <span>
              {isClearing ? UI_COPY.CHAT.CLEARING_HISTORY : UI_COPY.CHAT.CLEAR_HISTORY}
            </span>
          </button>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-6">
        {isLoadingHistory ? (
          <div className="space-y-4">
            <div className="ml-auto h-16 w-2/3 rounded-2xl skeleton-shimmer" />
            <div className="h-28 w-3/4 rounded-2xl skeleton-shimmer" />
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center animate-fade-in">
            <div className="w-full rounded-2xl border border-slate-800/80 bg-slate-900/45 p-7 shadow-lg">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <p className="text-base font-semibold text-white">{UI_COPY.CHAT.EMPTY_TITLE}</p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                {UI_COPY.CHAT.EMPTY_DESCRIPTION}
              </p>

              <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-3">
                {CHAT_SAMPLE_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    disabled={isSending}
                    onClick={() => handleSamplePromptClick(item.prompt)}
                    className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 transition hover:border-emerald-500/40 hover:bg-slate-900/90 disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-200 group-hover:text-emerald-300">
                        {item.title}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-400" />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              selectedCitation={selectedCitation}
              onSelectCitation={onSelectCitation}
            />
          ))
        )}

        {isSending && (
          <div className="flex justify-start animate-fade-in">
            <div className="flex items-center gap-3 rounded-2xl rounded-bl-sm border border-slate-800/90 bg-slate-900/85 px-4 py-3 text-xs text-slate-300 shadow-sm">
              <div className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400 [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400" />
              </div>
              <span>{UI_COPY.CHAT.SENDING_BUTTON}</span>
            </div>
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      <div className="border-t border-slate-800/80 bg-slate-900/45 px-5 py-3.5">
        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-end gap-2.5">
          <textarea
            ref={textareaRef}
            rows={1}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={UI_COPY.CHAT.INPUT_PLACEHOLDER}
            maxLength={2000}
            disabled={isSending}
            className="max-h-40 min-h-[44px] min-w-0 flex-1 resize-none rounded-xl border border-slate-700/80 bg-slate-950/90 px-4 py-2.5 text-sm leading-relaxed text-white placeholder-slate-500 transition focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isSending || question.trim().length === 0}
            className="inline-flex h-[44px] shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/15 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <SendHorizontal className="h-4 w-4" />
            )}
            <span>{UI_COPY.CHAT.SEND_BUTTON}</span>
          </button>
        </form>
        <p className="mt-1.5 text-[11px] text-slate-500">{UI_COPY.CHAT.INPUT_HINT}</p>
      </div>
    </section>
  );
}
