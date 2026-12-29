import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  X,
} from 'lucide-react';

export type EmailAuthMode = 'signin' | 'signup' | 'forgot';

interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

interface EmailAuthModalProps {
  open: boolean;
  initialMode: EmailAuthMode;
  busy: boolean;
  onClose: () => void;
  onSignInEmail: (email: string, password: string) => Promise<AuthActionResult>;
  onCreateAccount: (name: string, email: string, password: string) => Promise<AuthActionResult>;
  onSendResetEmail: (email: string) => Promise<AuthActionResult>;
  onContinueWithGoogle: () => Promise<void>;
}

const MIN_PASSWORD_LENGTH = 8;

export function EmailAuthModal({
  open,
  initialMode,
  busy,
  onClose,
  onSignInEmail,
  onCreateAccount,
  onSendResetEmail,
  onContinueWithGoogle,
}: EmailAuthModalProps) {
  const [mode, setMode] = useState<EmailAuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setError(null);
      setInfoMessage(null);
    }
  }, [open, initialMode]);

  if (!open) return null;

  const isBusy = busy || submitting;

  const switchMode = (nextMode: EmailAuthMode) => {
    setMode(nextMode);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
    setInfoMessage(null);
  };

  const handleClose = () => {
    if (isBusy) return;
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setInfoMessage(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      try {
        const res = await onSendResetEmail(trimmedEmail);
        if (res.ok) {
          setInfoMessage(
            res.message ||
              'If an account exists for that email, a password reset link has been sent.',
          );
        } else {
          setError(res.error || 'Unable to send a reset email right now.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setError('Please enter your name.');
        return;
      }
      if (password.length < MIN_PASSWORD_LENGTH) {
        setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await onCreateAccount(name.trim(), trimmedEmail, password);
        // Clear passwords from memory immediately after submission
        setPassword('');
        setConfirmPassword('');
        if (res.ok) {
          onClose();
        } else {
          setError(
            res.error ||
              'Unable to create an account with these details. If you already have an account, try signing in or resetting your password.',
          );
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSignInEmail(trimmedEmail, password);
      setPassword('');
      if (res.ok) {
        onClose();
      } else {
        setError(res.error || 'Invalid email or password. Please check your details and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === 'signup'
      ? 'Create account'
      : mode === 'forgot'
        ? 'Reset password'
        : 'Sign in';

  const subtitle =
    mode === 'signup'
      ? 'Save your resume report, skill checks, plan, and interview practice privately.'
      : mode === 'forgot'
        ? 'Enter your email and we will send a link to reset your password.'
        : 'Sign in to access your saved resumes and study plan.';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vg-email-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
    >
      <div className="vg-card !rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="min-w-0">
            <h2
              id="vg-email-auth-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isBusy}
            aria-label="Close sign-in dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-500/15 p-3 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 dark:border-emerald-400/30 bg-emerald-50 dark:bg-emerald-500/15 p-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{infoMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label
                htmlFor="vg-auth-name"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Full name
              </label>
              <input
                id="vg-auth-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Ananya Rao"
                className="vg-input"
                disabled={isBusy}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="vg-auth-email"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Email address
            </label>
            <input
              id="vg-auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="vg-input"
              disabled={isBusy}
            />
          </div>

          {mode !== 'forgot' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="vg-auth-password"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Password
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-medium text-[var(--vg-primary-text)] hover:underline underline-offset-4"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="vg-auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'signup'
                      ? `At least ${MIN_PASSWORD_LENGTH} characters`
                      : 'Enter your password'
                  }
                  className="vg-input pr-10"
                  disabled={isBusy}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label
                htmlFor="vg-auth-confirm-password"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Confirm password
              </label>
              <input
                id="vg-auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="vg-input"
                disabled={isBusy}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="vg-btn-primary w-full min-h-[42px]"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : mode === 'forgot' ? (
              <Mail className="w-4 h-4 shrink-0" />
            ) : null}
            <span>
              {mode === 'signup'
                ? submitting
                  ? 'Creating account...'
                  : 'Create account'
                : mode === 'forgot'
                  ? submitting
                    ? 'Sending link...'
                    : 'Send reset link'
                  : submitting
                    ? 'Signing in...'
                    : 'Sign in'}
            </span>
          </button>
        </form>

        {mode !== 'forgot' && (
          <>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span>or</span>
              <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={async () => {
                setError(null);
                setPassword('');
                setConfirmPassword('');
                await onContinueWithGoogle();
              }}
              className="vg-btn-secondary w-full min-h-[42px]"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
              <span>{busy ? 'Opening Google sign-in...' : 'Continue with Google'}</span>
            </button>
          </>
        )}

        <div className="text-center text-xs text-slate-500 dark:text-slate-400 pt-1">
          {mode === 'signin' && (
            <>
              New to VidyaGuide?{' '}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => switchMode('signup')}
                className="font-semibold text-[var(--vg-primary-text)] hover:underline underline-offset-4"
              >
                Create account
              </button>
            </>
          )}
          {mode === 'signup' && (
            <>
              Already have an account?{' '}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => switchMode('signin')}
                className="font-semibold text-[var(--vg-primary-text)] hover:underline underline-offset-4"
              >
                Sign in
              </button>
            </>
          )}
          {mode === 'forgot' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => switchMode('signin')}
              className="font-semibold text-[var(--vg-primary-text)] hover:underline underline-offset-4"
            >
              Back to Sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
