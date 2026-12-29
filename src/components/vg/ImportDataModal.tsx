import { AlertTriangle, Loader2, Upload } from 'lucide-react';
import type { GuestDataSnapshot } from '../../services/vgStorage.ts';

interface ImportDataModalProps {
  open: boolean;
  snapshot: GuestDataSnapshot | null;
  importing: boolean;
  error: string | null;
  onImport: () => Promise<void>;
  onSkip: () => void;
}

export function ImportDataModal({
  open,
  snapshot,
  importing,
  error,
  onImport,
  onSkip,
}: ImportDataModalProps) {
  if (!open || !snapshot) return null;

  const resumeCount = snapshot.resumes.length;
  const roadmapCount = snapshot.roadmaps.length;
  const mentorCount = snapshot.mentorMessages.length;
  const interviewCount = snapshot.interviewSessions.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vg-import-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
    >
      <div className="vg-card !rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h2
              id="vg-import-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Import into my account?
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            This browser already has saved VidyaGuide data. <strong>It may belong to someone else
            who used this browser.</strong> Only import it if it is yours.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
          {snapshot.student && (
            <p>
              <strong>Saved name:</strong> {snapshot.student.name} ({snapshot.student.target_role})
            </p>
          )}
          <p>
            <strong>Items found:</strong> {resumeCount} resume{resumeCount === 1 ? '' : 's'},{' '}
            {roadmapCount} plan week{roadmapCount === 1 ? '' : 's'}, {mentorCount} mentor message
            {mentorCount === 1 ? '' : 's'}, {interviewCount} interview
            {interviewCount === 1 ? '' : 's'}
          </p>
          <p className="text-slate-500 dark:text-slate-400 pt-1">
            Nothing is imported or deleted unless you confirm. If you skip, this browser data stays
            separate and untouched.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-500/15 p-3 text-xs text-rose-900 dark:text-rose-200 leading-relaxed"
          >
            <strong>Import did not finish.</strong> {error} The browser copy was kept safely so you
            can retry without losing or duplicating data.
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            disabled={importing}
            onClick={onImport}
            className="vg-btn-primary flex-1 min-h-[42px]"
          >
            {importing ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Upload className="w-4 h-4 shrink-0" />
            )}
            <span>{importing ? 'Importing...' : error ? 'Retry import' : 'Import into my account'}</span>
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={onSkip}
            className="vg-btn-secondary flex-1 min-h-[42px]"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
