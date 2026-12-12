'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { UI_COPY } from '@/constants/uiConstants';
import { ApiClientError, apiClient } from '@/services/apiClient';
import type { ChatMessageDto, CitationDto } from '@/types/api';

export interface ChatViewModel {
  messages: ChatMessageDto[];
  isLoadingHistory: boolean;
  isSending: boolean;
  isClearing: boolean;
  error: string | null;
  selectedCitation: CitationDto | null;
  sendQuestion: (question: string, scopedDocumentIds: string[]) => Promise<boolean>;
  clearHistory: () => Promise<void>;
  selectCitation: (citation: CitationDto | null) => void;
  clearError: () => void;
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return UI_COPY.ERRORS.GENERIC;
}

export function useChatViewModel(isAuthenticated: boolean): ChatViewModel {
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCitation, setSelectedCitation] = useState<CitationDto | null>(null);

  const loadHistory = useCallback(async (): Promise<void> => {
    if (!isAuthenticated) {
      return;
    }
    setIsLoadingHistory(true);
    setError(null);
    try {
      const history = await apiClient.listChatMessages();
      setMessages(history);
    } catch (err: unknown) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setIsLoadingHistory(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setMessages([]);
      setSelectedCitation(null);
      setError(null);
      return;
    }
    void loadHistory();
  }, [isAuthenticated, loadHistory]);

  const sendQuestion = useCallback(
    async (question: string, scopedDocumentIds: string[]): Promise<boolean> => {
      const trimmed = question.trim();
      if (!trimmed) {
        return false;
      }

      const now = new Date().toISOString();
      const optimisticId = `optimistic-${Date.now()}`;
      const optimisticUserMessage: ChatMessageDto = {
        id: optimisticId,
        role: 'user',
        content: trimmed,
        citations: [],
        abstained: false,
        createdBy: null,
        createdAt: now,
        modifiedBy: null,
        modifiedAt: now,
        isActive: true,
      };

      setMessages((prev) => [...prev, optimisticUserMessage]);
      setIsSending(true);
      setError(null);

      try {
        const assistantReply = await apiClient.askQuestion({
          question: trimmed,
          documentIds: scopedDocumentIds.length > 0 ? scopedDocumentIds : undefined,
        });
        try {
          const refreshed = await apiClient.listChatMessages();
          setMessages(refreshed);
        } catch {
          setMessages((prev) => [...prev, assistantReply]);
        }
        return true;
      } catch (err: unknown) {
        const message = extractErrorMessage(err);
        setMessages((prev) => prev.filter((msg) => msg.id !== optimisticId));
        setError(message);
        toast.error(message);
        return false;
      } finally {
        setIsSending(false);
      }
    },
    [],
  );

  const clearHistory = useCallback(async (): Promise<void> => {
    setIsClearing(true);
    setError(null);
    try {
      await apiClient.clearChatMessages();
      setMessages([]);
      setSelectedCitation(null);
      toast.success(UI_COPY.TOASTS.CHAT_CLEARED);
    } catch (err: unknown) {
      const message = extractErrorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setIsClearing(false);
    }
  }, []);

  const selectCitation = useCallback((citation: CitationDto | null) => {
    setSelectedCitation(citation);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    messages,
    isLoadingHistory,
    isSending,
    isClearing,
    error,
    selectedCitation,
    sendQuestion,
    clearHistory,
    selectCitation,
    clearError,
  };
}
