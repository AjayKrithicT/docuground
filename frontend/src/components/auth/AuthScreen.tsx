'use client';

import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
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
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isRegister = mode === 'register';
  const displayedError = validationError ?? serverError;

  const handleSwitchMode = (nextMode?: AuthMode): void => {
    setMode((prev) => nextMode ?? (prev === 'login' ? 'register' : 'login'));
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
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-slate-950 px-4 py-12">
      {/* Ambient radial backdrop */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(15,23,42,0.9),transparent_65%)]" />
      <div className="pointer-events-none absolute -top-32 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="relative w-full max-w-md animate-slide-up rounded-2xl border border-slate-800/80 bg-slate-900/65 p-8 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.75)] backdrop-blur-xl">
        <div className="mb-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>{UI_COPY.APP_NAME}</span>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
            {isRegister ? UI_COPY.AUTH.SIGN_UP_TITLE : UI_COPY.AUTH.SIGN_IN_TITLE}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
            {isRegister ? UI_COPY.AUTH.SIGN_UP_SUBTITLE : UI_COPY.AUTH.SIGN_IN_SUBTITLE}
          </p>
        </div>

        {/* Animated segmented mode switcher */}
        <div className="relative mb-6 grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950/75 p-1">
          <div
            aria-hidden="true"
            className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-slate-800/95 shadow-sm transition-transform duration-200 ease-out ${
              isRegister ? 'translate-x-full' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            onClick={() => handleSwitchMode('login')}
            className={`relative z-10 rounded-lg py-2 text-xs font-semibold transition-colors duration-200 ${
              !isRegister ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {UI_COPY.AUTH.SIGN_IN_CTA}
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('register')}
            className={`relative z-10 rounded-lg py-2 text-xs font-semibold transition-colors duration-200 ${
              isRegister ? 'text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {UI_COPY.AUTH.SIGN_UP_CTA}
          </button>
        </div>

        {displayedError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 animate-fade-in"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span className="leading-relaxed">{displayedError}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
              {UI_COPY.AUTH.EMAIL_LABEL}
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={UI_COPY.AUTH.EMAIL_PLACEHOLDER}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-slate-500 transition focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
              {UI_COPY.AUTH.PASSWORD_LABEL}
            </label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={UI_COPY.AUTH.PASSWORD_PLACEHOLDER}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 py-2.5 pl-10 pr-10 text-sm text-white placeholder-slate-500 transition focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <button
                type="button"
                aria-label={
                  showPassword ? UI_COPY.AUTH.HIDE_PASSWORD : UI_COPY.AUTH.SHOW_PASSWORD
                }
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{UI_COPY.AUTH.SUBMITTING}</span>
              </>
            ) : (
              <>
                <span>
                  {isRegister ? UI_COPY.AUTH.SIGN_UP_CTA : UI_COPY.AUTH.SIGN_IN_CTA}
                </span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={() => handleSwitchMode()}
            className="text-xs font-medium text-emerald-400 transition hover:text-emerald-300"
          >
            {isRegister ? UI_COPY.AUTH.SWITCH_TO_SIGN_IN : UI_COPY.AUTH.SWITCH_TO_SIGN_UP}
          </button>
        </div>
      </div>
    </div>
  );
}
