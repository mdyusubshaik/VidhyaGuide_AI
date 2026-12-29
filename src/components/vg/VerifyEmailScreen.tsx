import { useEffect, useState } from 'react';
import { MailCheck, RefreshCw, LogOut, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';

interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  verified?: boolean;
}

interface VerifyEmailScreenProps {
  email: string | null;
  onResend: () => Promise<AuthActionResult>;
  onCheckVerified: () => Promise<AuthActionResult>;
  onSignOut: () => Promise<void>;
}

const RESEND_COOLDOWN_SECONDS = 30;

export function VerifyEmailScreen({
  email,
  onResend,
  onCheckVerified,
  onSignOut,
}: VerifyEmailScreenProps) {
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleResend = async () => {
    setNotice(null);
    setResending(true);
    try {
      const res = await onResend();
      if (res.ok) {
        setNotice({
          type: 'success',
          text: res.message || 'Verification email sent. Please check your inbox and spam folder.',
        });
        setCooldown(RESEND_COOLDOWN_SECONDS);
      } else {
        setNotice({
          type: 'error',
          text: res.error || 'Unable to resend verification email right now.',
        });
      }
    } finally {
      setResending(false);
    }
  };

  const handleCheck = async () => {
    setNotice(null);
    setChecking(true);
    try {
      const res = await onCheckVerified();
      if (!res.ok) {
        setNotice({
          type: 'error',
          text: res.error || 'Could not check your verification status. Please try again.',
        });
      } else if (!res.verified) {
        setNotice({
          type: 'error',
          text:
            res.message ||
            'Your email is not verified yet. Click the link in your inbox (or spam folder) and try again.',
        });
      }
    } finally {
      setChecking(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="vg-card !rounded-2xl p-6 sm:p-8 space-y-6 text-center">
        <div className="w-12 h-12 rounded-xl bg-[var(--vg-primary-soft)] text-[var(--vg-primary-text)] flex items-center justify-center mx-auto">
          <MailCheck className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Verify your email
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            We sent a verification link to{' '}
            <strong className="text-slate-900 dark:text-slate-100 break-all">
              {email || 'your email address'}
            </strong>
            . Click the link in that email, then select <strong>I have verified</strong> to continue.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Do not see it? Check your spam or promotions folder.
          </p>
        </div>

        {notice && (
          <div
            role={notice.type === 'error' ? 'alert' : 'status'}
            className={`rounded-lg border p-3 text-xs text-left flex items-start gap-2 ${
              notice.type === 'success'
                ? 'border-emerald-200 dark:border-emerald-400/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                : 'border-rose-200 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-500/15 text-rose-900 dark:text-rose-200'
            }`}
          >
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{notice.text}</span>
          </div>
        )}

        <div className="space-y-3 pt-1">
          <button
            type="button"
            disabled={checking || resending || signingOut}
            onClick={handleCheck}
            className="vg-btn-primary w-full min-h-[44px]"
          >
            {checking ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{checking ? 'Checking...' : 'I have verified'}</span>
          </button>

          <button
            type="button"
            disabled={resending || checking || signingOut || cooldown > 0}
            onClick={handleResend}
            className="vg-btn-secondary w-full min-h-[42px]"
          >
            {resending ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <RefreshCw className="w-4 h-4 shrink-0" />
            )}
            <span>
              {resending
                ? 'Sending...'
                : cooldown > 0
                  ? `Resend (${cooldown}s)`
                  : 'Resend'}
            </span>
          </button>

          <button
            type="button"
            disabled={signingOut || checking || resending}
            onClick={handleSignOut}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 pt-2 transition-colors"
          >
            {signingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <LogOut className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{signingOut ? 'Signing out...' : 'Sign out and use another email'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
