'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { UI_COPY } from '@/constants/uiConstants';
import { ApiClientError, apiClient } from '@/services/apiClient';
import type { UserDto } from '@/types/api';

export interface AuthViewModel {
  user: UserDto | null;
  isCheckingSession: boolean;
  isSubmitting: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<boolean>;
  register: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  clearError: () => void;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return UI_COPY.ERRORS.GENERIC;
}

export function useAuthViewModel(): AuthViewModel {
  const [user, setUser] = useState<UserDto | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function checkSession(): Promise<void> {
      try {
        const currentUser = await apiClient.getCurrentUser();
        if (!cancelled) {
          setUser(currentUser);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          if (err instanceof ApiClientError && err.status === 401) {
            setUser(null);
          } else {
            setUser(null);
          }
        }
      } finally {
        if (!cancelled) {
          setIsCheckingSession(false);
        }
      }
    }

    void checkSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<boolean> => {
    setIsSubmitting(true);
    setError(null);
    try {
      const authenticated = await apiClient.login({ email, password });
      setUser(authenticated);
      toast.success(UI_COPY.TOASTS.SIGNED_IN);
      return true;
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      setError(message);
      toast.error(message);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const register = useCallback(async (email: string, password: string): Promise<boolean> => {
    setIsSubmitting(true);
    setError(null);
    try {
      const created = await apiClient.register({ email, password });
      setUser(created);
      toast.success(UI_COPY.TOASTS.ACCOUNT_CREATED);
      return true;
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      setError(message);
      toast.error(message);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    setError(null);
    try {
      await apiClient.logout();
      toast.info(UI_COPY.TOASTS.SIGNED_OUT);
    } finally {
      setUser(null);
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    user,
    isCheckingSession,
    isSubmitting,
    error,
    login,
    register,
    logout,
    clearError,
  };
}
