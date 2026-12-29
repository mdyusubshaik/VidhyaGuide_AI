import { useMemo, useState } from 'react';
import {
  PenLine,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Loader2,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import type {
  LineHelpAnswers,
  LineHelpEntry,
  ResumeRow,
  WeakResumeLine,
} from '../../shared/vgTypes.ts';
import { findWeakProjectLines } from '../../services/vgScoring.ts';
import { isRateLimitError, vgApi } from '../../services/vgApi.ts';
import { RewriteSkeleton } from '../ui/Skeleton.tsx';

interface LineByLineHelpPanelProps {
  resume: ResumeRow;
  onSaveLineHelp: (lineId: string, entry: LineHelpEntry) => void;
}

const EMPTY_ANSWERS: LineHelpAnswers = { tools: '', part: '', result: '' };

export function LineByLineHelpPanel({ resume, onSaveLineHelp }: LineByLineHelpPanelProps) {
  const weakLines = useMemo<WeakResumeLine[]>(
    () => findWeakProjectLines(resume.raw_text, resume.extracted_json),
    [resume.raw_text, resume.extracted_json],
  );

  const [drafts, setDrafts] = useState<Record<string, LineHelpAnswers>>(() => {
    const initial: Record<string, LineHelpAnswers> = {};
    for (const [id, entry] of Object.entries(resume.line_help ?? {})) {
      initial[id] = entry.answers;
    }
    return initial;
  });
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rateLimitedIds, setRateLimitedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyErrors, setCopyErrors] = useState<Record<string, string>>({});

  const getDraft = (id: string): LineHelpAnswers =>
    drafts[id] ?? resume.line_help?.[id]?.answers ?? EMPTY_ANSWERS;

  const updateField = (id: string, field: keyof LineHelpAnswers, value: string) => {
    const current = getDraft(id);
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...current, [field]: value },
    }));
  };

  const handleRewrite = async (item: WeakResumeLine) => {
    const answers = getDraft(item.id);
    setErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    setRateLimitedIds((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    setLoadingId(item.id);
    try {
      const res = await vgApi.rewriteResumeLine({
        originalLine: item.line,
        answers,
      });
      onSaveLineHelp(item.id, {
        answers,
        rewrite: res.verified ? res.rewrite : undefined,
        verified: res.verified,
        rejected_reason: res.rejected_reason,
        violations: res.violations,
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      if (isRateLimitError(err)) {
        setRateLimitedIds((prev) => ({ ...prev, [item.id]: true }));
      }
      setErrors((prev) => ({
        ...prev,
        [item.id]: err instanceof Error ? err.message : 'Unable to generate rewrite.',
      }));
    } finally {
      setLoadingId(null);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    setCopyErrors((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable.');
      }
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      setCopiedId((prev) => (prev === id ? null : prev));
      setCopyErrors((prev) => ({
        ...prev,
        [id]: 'Could not copy to the clipboard. Your browser or embed may block clipboard access — select the suggested rewrite text and press Ctrl+C / Cmd+C.',
      }));
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
      <div>
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <PenLine className="w-4 h-4 text-[var(--vg-primary-text)] shrink-0" />
          <span>Resume help</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed max-w-[68ch]">
          Answer only what is true for each line below. Suggested rewrites keep only the numbers,
          tools, and claims you share, and your resume score ({resume.breakdown.total}/100) only
          updates when you upload a new version.
        </p>
      </div>

      {weakLines.length === 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>All detected project and experience lines already include tools, clear ownership, and measurable outcomes.</span>
        </div>
      ) : (
        <div className="space-y-4">
          {weakLines.map((item) => {
            const answers = getDraft(item.id);
            const saved = resume.line_help?.[item.id];
            const isLoading = loadingId === item.id;
            const err = errors[item.id];

            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-[#F8F9FC]/60 p-4 sm:p-5 space-y-4"
              >
                {/* Original Line & Why Weak */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#6D28D9]">
                      {item.section === 'project' ? 'Project line' : 'Experience line'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Leave any question blank if it does not apply
                    </span>
                  </div>
                  <p className="text-sm font-mono text-[#0F1B3D] bg-white rounded-lg px-3.5 py-2.5 border border-slate-200/80 leading-relaxed">
                    "{item.line}"
                  </p>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Why it is weak:</span>
                    </p>
                    <ul className="list-disc list-inside text-xs text-slate-600 space-y-0.5 pl-1">
                      {item.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* 3 Short Questions */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor={`lh-tools-${item.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Which tools did you use?
                    </label>
                    <input
                      id={`lh-tools-${item.id}`}
                      type="text"
                      maxLength={300}
                      value={answers.tools}
                      onChange={(e) => updateField(item.id, 'tools', e.target.value)}
                      placeholder="e.g., Node.js, PostgreSQL"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30 focus:border-[#6D28D9]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`lh-part-${item.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      What was your part?
                    </label>
                    <input
                      id={`lh-part-${item.id}`}
                      type="text"
                      maxLength={300}
                      value={answers.part}
                      onChange={(e) => updateField(item.id, 'part', e.target.value)}
                      placeholder="e.g., Built the API routes"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30 focus:border-[#6D28D9]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`lh-result-${item.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      What was the result?
                    </label>
                    <input
                      id={`lh-result-${item.id}`}
                      type="text"
                      maxLength={300}
                      value={answers.result}
                      onChange={(e) => updateField(item.id, 'result', e.target.value)}
                      placeholder="Leave blank if no metric"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30 focus:border-[#6D28D9]"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleRewrite(item)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F1B3D] text-white text-xs font-semibold hover:bg-[#1A2B5C] disabled:opacity-60 transition-colors"
                  >
                    {isLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PenLine className="w-3.5 h-3.5" />
                    )}
                    <span>{isLoading ? 'Checking rewrite...' : 'Suggest Rewrite'}</span>
                  </button>
                </div>

                {err && (
                  <div
                    role="alert"
                    className={`flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg px-3 py-2.5 border ${
                      rateLimitedIds[item.id]
                        ? 'text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-400/30'
                        : 'text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-400/30'
                    }`}
                  >
                    <span className="min-w-0 break-words">{err}</span>
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => handleRewrite(item)}
                      className="vg-btn-primary !py-1 !px-2.5 !text-xs min-h-[30px]"
                    >
                      <RotateCcw className="w-3 h-3 shrink-0" />
                      <span>Retry</span>
                    </button>
                  </div>
                )}

                {isLoading && <RewriteSkeleton />}

                {saved && saved.verified && saved.rewrite && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>Automatically checked for numbers and skills. Please confirm every claim is true.</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, saved.rewrite!)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-300 bg-white text-xs font-medium text-emerald-900 hover:bg-emerald-50 transition-colors"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === item.id ? 'Copied' : 'Copy rewrite'}</span>
                      </button>
                    </div>
                    {copyErrors[item.id] && (
                      <p
                        role="alert"
                        className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
                      >
                        {copyErrors[item.id]}
                      </p>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-lg bg-white px-3 py-2.5 border border-slate-200/80 space-y-1">
                        <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                          Original
                        </p>
                        <p className="text-xs font-mono text-slate-700 leading-relaxed">
                          {item.line}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white px-3 py-2.5 border border-emerald-200 space-y-1">
                        <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wide">
                          Suggested rewrite
                        </p>
                        <p className="text-sm text-[#0F1B3D] leading-relaxed">
                          {saved.rewrite}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {!isLoading && saved && !saved.verified && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-400/30 bg-rose-50 dark:bg-rose-500/15 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>Rewrite skipped — please double-check details</span>
                    </p>
                    <p className="text-xs text-rose-800 dark:text-rose-200/90">
                      {saved.rejected_reason ||
                        'The draft included a number, skill, or claim not found in your original line or answers.'}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
