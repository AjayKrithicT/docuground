'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { UI_COPY } from '@/constants/uiConstants';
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
  error,
  onSendQuestion,
  onClearHistory,
  onSelectCitation,
  onClearError,
}: ChatWorkspaceProps) {
  const [question, setQuestion] = useState('');
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  const scopedDocs = documents.filter((doc) => selectedDocumentIds.includes(doc.id));
  const scopeLabel =
    scopedDocs.length === 0
      ? UI_COPY.DOCUMENTS.SCOPE_ALL_BADGE
      : `Scoped: ${scopedDocs.map((doc) => doc.title).join(', ')}`;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!question.trim() || isSending) {
      return;
    }
    const pendingQuestion = question;
    setQuestion('');
    const sent = await onSendQuestion(pendingQuestion, selectedDocumentIds);
    if (!sent) {
      setQuestion(pendingQuestion);
    }
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-slate-950">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
            {UI_COPY.CHAT.HEADER_TITLE}
          </h2>
          <span
            title={scopeLabel}
            className={`max-w-xs truncate rounded-full border px-2.5 py-0.5 text-xs font-medium ${
              scopedDocs.length === 0
                ? 'border-slate-700 bg-slate-900 text-slate-300'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {scopeLabel}
          </span>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            disabled={isClearing || isSending}
            onClick={() => void onClearHistory()}
            className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-900 hover:text-white disabled:opacity-50"
          >
            {isClearing ? UI_COPY.CHAT.CLEARING_HISTORY : UI_COPY.CHAT.CLEAR_HISTORY}
          </button>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-6">
        {isLoadingHistory ? (
          <div className="space-y-3">
            <div className="ml-auto h-16 w-2/3 animate-pulse rounded-2xl bg-slate-900" />
            <div className="h-24 w-3/4 animate-pulse rounded-2xl bg-slate-900" />
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center text-center">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
              <p className="text-base font-medium text-white">{UI_COPY.CHAT.EMPTY_TITLE}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {UI_COPY.CHAT.EMPTY_DESCRIPTION}
              </p>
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
          <div className="flex justify-start">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-xs text-slate-400">
              {UI_COPY.CHAT.SENDING_BUTTON}
            </div>
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      <div className="border-t border-slate-800 bg-slate-900/40 p-4">
        {error && (
          <div
            role="alert"
            className="mb-3 flex items-start justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={onClearError}
              className="shrink-0 text-rose-300 hover:text-white"
            >
              ×
            </button>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2.5">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={UI_COPY.CHAT.INPUT_PLACEHOLDER}
            maxLength={2000}
            disabled={isSending}
            className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isSending || question.trim().length === 0}
            className="shrink-0 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSending ? UI_COPY.CHAT.SENDING_BUTTON : UI_COPY.CHAT.SEND_BUTTON}
          </button>
        </form>
      </div>
    </section>
  );
}
