import { useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import {
  SAMPLE_JOB_DESCRIPTION,
  type JobMatchResult,
  type ResumeRow,
} from '../../shared/vgTypes.ts';
import { isRateLimitError, vgApi } from '../../services/vgApi.ts';
import { JobMatchSkeleton } from '../ui/Skeleton.tsx';

interface JobMatchPanelProps {
  resume: ResumeRow;
  onSaveJobMatch: (result: JobMatchResult | undefined) => void;
}

export function JobMatchPanel({ resume, onSaveJobMatch }: JobMatchPanelProps) {
  const saved = resume.job_match;
  const [jdText, setJdText] = useState(saved?.job_description ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);

  const handleMatch = async () => {
    const trimmed = jdText.trim();
    if (trimmed.length < 20) {
      setError('Paste a full job description (at least 20 characters) before matching.');
      setRateLimited(false);
      return;
    }
    setError(null);
    setRateLimited(false);
    setLoading(true);
    try {
      const { match } = await vgApi.matchJobDescription({
        jobDescription: trimmed,
        resumeText: resume.raw_text,
        extractedResume: resume.extracted_json,
      });
      onSaveJobMatch(match);
    } catch (err) {
      setRateLimited(isRateLimitError(err));
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to match this job description. Your text was kept below — try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setJdText('');
    setError(null);
    setRateLimited(false);
    onSaveJobMatch(undefined);
  };

  return (
    <section className="vg-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[var(--vg-primary-text)] shrink-0" />
            <span>Job match</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed max-w-[66ch]">
            Paste a job description to see which skills your resume already proves and which are
            missing. This does not change your resume score ({resume.breakdown.total}/100).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setJdText(SAMPLE_JOB_DESCRIPTION);
            setError(null);
            setRateLimited(false);
          }}
          className="vg-btn-secondary !py-1.5 !px-3 !text-xs min-h-[36px]"
        >
          Try sample job post
        </button>
      </div>

      <div className="space-y-2.5">
        <label htmlFor="jd-textarea" className="sr-only">
          Job description text
        </label>
        <textarea
          id="jd-textarea"
          rows={5}
          value={jdText}
          onChange={(e) => setJdText(e.target.value)}
          placeholder="Paste the job title, required skills, and preferred qualifications here..."
          className="vg-input leading-relaxed"
        />
        {error && (
          <div
            role="alert"
            className={`flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg px-3 py-2.5 border ${
              rateLimited
                ? 'text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/30'
                : 'text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-400/30'
            }`}
          >
            <span className="min-w-0 break-words">{error}</span>
            <button
              type="button"
              disabled={loading}
              onClick={handleMatch}
              className="vg-btn-primary !py-1 !px-2.5 !text-xs min-h-[30px]"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Retry</span>
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Required skills count twice as much as preferred skills.
          </span>
          <div className="flex items-center gap-2">
            {(jdText || saved) && (
              <button
                type="button"
                disabled={loading}
                onClick={handleClear}
                className="vg-btn-secondary !py-2 !px-3 !text-xs min-h-[38px]"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Clear</span>
              </button>
            )}
            <button
              type="button"
              disabled={loading || jdText.trim().length < 20}
              onClick={handleMatch}
              className="vg-btn-primary !py-2 !px-4 !text-xs min-h-[38px]"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Briefcase className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{loading ? 'Matching skills...' : 'Match resume to job'}</span>
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <JobMatchSkeleton />
      ) : !saved ? (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-center py-6 space-y-1">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No job post matched yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[46ch] mx-auto">
            Paste a job description above or load the sample post to see your match score, matched
            skills, and gaps side by side.
          </p>
        </div>
      ) : (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
          {/* Score Summary Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 border border-slate-200 dark:border-slate-800">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-medium text-[var(--vg-primary-text)]">Match result for</p>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                {saved.job_title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                {saved.proven_count} of {saved.total_skills} job skills matched · Required:{' '}
                {saved.required_proven}/{saved.required_total}
              </p>
            </div>
            <div className="flex items-baseline gap-1 shrink-0">
              <span className="font-display text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {saved.match_score}%
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">match</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Proven Skills */}
            <div className="space-y-3 min-w-0">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Matched on your resume ({saved.proven_skills.length})</span>
              </h4>
              {saved.proven_skills.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No skills from this job description were confirmed on your resume.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                  {saved.proven_skills.map((item) => (
                    <div key={item.skill} className="pt-3 first:pt-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.skill}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {item.importance === 'required' ? 'Required' : 'Preferred'} ·{' '}
                          <strong
                            className={
                              item.evidence_type === 'project_or_experience'
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-amber-700 dark:text-amber-300'
                            }
                          >
                            {item.evidence_type === 'project_or_experience'
                              ? 'shown in project/work'
                              : 'listed only'}
                          </strong>
                        </span>
                      </div>
                      {item.resume_quote && (
                        <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-lg px-2.5 py-1.5 break-words">
                          Resume: &ldquo;{item.resume_quote}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Missing Skills */}
            <div className="space-y-3 min-w-0">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>Missing or not confirmed ({saved.missing_skills.length})</span>
              </h4>
              {saved.missing_skills.length === 0 ? (
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Every skill from this job post was found on your resume.
                </p>
              ) : (
                <div className="divide-y divide-rose-200/70 dark:divide-rose-400/20 rounded-xl border border-rose-200 dark:border-rose-400/30 bg-rose-50/40 dark:bg-rose-500/10 p-3.5 space-y-3">
                  {saved.missing_skills.map((item) => (
                    <div key={item.skill} className="pt-3 first:pt-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-rose-950 dark:text-rose-100">
                          {item.skill}
                        </span>
                        <span className="text-rose-800/80 dark:text-rose-300">
                          {item.importance === 'required' ? 'Required' : 'Preferred'}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900/70 rounded-lg px-2.5 py-1.5 break-words">
                        Job post: &ldquo;{item.jd_quote}&rdquo;
                      </p>
                      {item.negated_note && (
                        <p className="text-[11px] text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 rounded-lg px-2.5 py-1.5 border border-amber-200 dark:border-amber-400/30">
                          {item.negated_note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {saved.dropped_jd_claims.length > 0 && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {saved.dropped_jd_claims.length} unclear mention(s) were skipped because they could
              not be confirmed in the pasted job post.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
