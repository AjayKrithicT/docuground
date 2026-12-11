'use client';

import { useState, type FormEvent } from 'react';
import { UI_COPY } from '@/constants/uiConstants';

interface AuthScreenProps {
  isSubmitting: boolean;
  serverError: string | null;
  onLogin: (email: string, password: string) => Promise<boolean>;
  onRegister: (email: string, password: string) => Promise<boolean>;
  onClearServerError: () => void;
}

type AuthMode = 'login' | 'register';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthScreen({
  isSubmitting,
  serverError,
  onLogin,
  onRegister,
  onClearServerError,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const isRegister = mode === 'register';
  const displayedError = validationError ?? serverError;

  const handleSwitchMode = (): void => {
    setMode((prev) => (prev === 'login' ? 'register' : 'login'));
    setValidationError(null);
    onClearServerError();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setValidationError(null);
    onClearServerError();

    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setValidationError(UI_COPY.AUTH.INVALID_EMAIL);
      return;
    }

    if (isRegister && password.length < 8) {
      setValidationError(UI_COPY.AUTH.PASSWORD_TOO_SHORT);
      return;
    }

    if (!isRegister && password.length === 0) {
      setValidationError(UI_COPY.AUTH.PASSWORD_TOO_SHORT);
      return;
    }

    if (password.length > 128) {
      setValidationError(UI_COPY.AUTH.PASSWORD_TOO_LONG);
      return;
    }

    if (isRegister) {
      await onRegister(trimmedEmail, password);
    } else {
      await onLogin(trimmedEmail, password);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl">
        <div className="mb-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            {UI_COPY.APP_NAME}
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
            {isRegister ? UI_COPY.AUTH.SIGN_UP_TITLE : UI_COPY.AUTH.SIGN_IN_TITLE}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {isRegister ? UI_COPY.AUTH.SIGN_UP_SUBTITLE : UI_COPY.AUTH.SIGN_IN_SUBTITLE}
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-lg border border-slate-800 bg-slate-950/60 p-1">
          <button
            type="button"
            onClick={() => {
              if (mode !== 'login') handleSwitchMode();
            }}
            className={`rounded-md py-2 text-sm font-medium transition ${
              !isRegister
                ? 'bg-slate-800 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {UI_COPY.AUTH.SIGN_IN_CTA}
          </button>
          <button
            type="button"
            onClick={() => {
              if (mode !== 'register') handleSwitchMode();
            }}
            className={`rounded-md py-2 text-sm font-medium transition ${
              isRegister
                ? 'bg-slate-800 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {UI_COPY.AUTH.SIGN_UP_CTA}
          </button>
        </div>

        {displayedError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200"
          >
            {displayedError}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
              {UI_COPY.AUTH.EMAIL_LABEL}
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={UI_COPY.AUTH.EMAIL_PLACEHOLDER}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
              {UI_COPY.AUTH.PASSWORD_LABEL}
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={UI_COPY.AUTH.PASSWORD_PLACEHOLDER}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting
              ? UI_COPY.AUTH.SUBMITTING
              : isRegister
                ? UI_COPY.AUTH.SIGN_UP_CTA
                : UI_COPY.AUTH.SIGN_IN_CTA}
          </button>
        </form>

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={handleSwitchMode}
            className="text-xs font-medium text-emerald-400 transition hover:text-emerald-300"
          >
            {isRegister ? UI_COPY.AUTH.SWITCH_TO_SIGN_IN : UI_COPY.AUTH.SWITCH_TO_SIGN_UP}
          </button>
        </div>
      </div>
    </div>
  );
}
