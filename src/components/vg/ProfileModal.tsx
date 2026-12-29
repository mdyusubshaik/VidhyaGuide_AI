import { useState } from 'react';
import type { User } from 'firebase/auth';
import { X, LogOut, Trash2, AlertTriangle, Loader2, ShieldCheck } from 'lucide-react';
import type { StudentRow } from '../../shared/vgTypes.ts';

interface ProfileModalProps {
  open: boolean;
  user: User;
  student: StudentRow | null;
  resumeCount: number;
  onClose: () => void;
  onSignOut: () => Promise<void>;
  onDeleteAllData: () => Promise<void>;
}

export function ProfileModal({
  open,
  user,
  student,
  resumeCount,
  onClose,
  onSignOut,
  onDeleteAllData,
}: ProfileModalProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      await onDeleteAllData();
      setConfirmingDelete(false);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not delete all of your saved data. Please try again.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    setSigningOut(true);
    try {
      await onSignOut();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign out right now.');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vg-profile-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
    >
      <div className="vg-card !rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account avatar'}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full border border-slate-200 dark:border-slate-700 object-cover shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[var(--vg-primary-soft)] text-[var(--vg-primary-text)] font-display font-bold text-base flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h2
                id="vg-profile-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                {user.displayName || student?.name || 'Profile'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting || signingOut}
            aria-label="Close profile dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Target role</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {student?.target_role || 'Not set yet'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Branch / year</span>
            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
              {student?.branch ? `${student.branch} · ${student.year}` : 'Not set yet'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Saved resumes</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {resumeCount}
            </span>
          </div>
          <div className="flex items-center gap-2 pt-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Your account data is stored privately under your account only.</span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-500/15 p-3 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            disabled={signingOut || deleting}
            onClick={handleSignOut}
            className="vg-btn-secondary w-full min-h-[42px]"
          >
            {signingOut ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <LogOut className="w-4 h-4 shrink-0" />
            )}
            <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
          </button>

          {!confirmingDelete ? (
            <button
              type="button"
              disabled={deleting || signingOut}
              onClick={() => {
                setError(null);
                setConfirmingDelete(true);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-rose-200 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-sm font-medium hover:bg-rose-100 dark:hover:bg-rose-500/25 transition-colors min-h-[42px]"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Delete my data</span>
            </button>
          ) : (
            <div className="rounded-xl border border-rose-200 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-500/15 p-4 space-y-3">
              <p className="text-xs text-rose-950 dark:text-rose-100 leading-relaxed">
                <strong>Are you sure?</strong> This permanently deletes your profile, all resumes,
                scores, job matches, rewrites, quiz results, reported questions, learning plan,
                mentor chat, and interviews from your account.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
                >
                  {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{deleting ? 'Deleting...' : 'Yes, delete everything'}</span>
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmingDelete(false)}
                  className="vg-btn-secondary !py-2 !px-3 !text-xs"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
