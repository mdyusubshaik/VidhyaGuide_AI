import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Code2,
  Copy,
  Check,
  Download,
  ChevronDown,
} from 'lucide-react';
import type {
  JobMatchResult,
  LineHelpEntry,
  ResumeRow,
  RoadmapRow,
  StrictAnalysisJson,
} from '../../shared/vgTypes.ts';
import { JobMatchPanel } from './JobMatchPanel.tsx';
import { LineByLineHelpPanel } from './LineByLineHelpPanel.tsx';
import { ProgressPanel } from './ProgressPanel.tsx';

export type ReportSectionKey =
  | 'overview'
  | 'skills'
  | 'suggestions'
  | 'job-match'
  | 'resume-help'
  | 'progress';

const SECTIONS: Array<{ id: ReportSectionKey; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'skills', label: 'Skills' },
  { id: 'suggestions', label: 'Suggestions' },
  { id: 'job-match', label: 'Job Match' },
  { id: 'resume-help', label: 'Resume Help' },
  { id: 'progress', label: 'Progress' },
];

interface ReportTabProps {
  resume: ResumeRow;
  roadmap: RoadmapRow[];
  resumeHistory: ResumeRow[];
  onSaveFollowUps: (answers: Record<string, string>, weeklyHours: number) => Promise<void>;
  onSaveJobMatch: (result: JobMatchResult | undefined) => void;
  onSaveLineHelp: (lineId: string, entry: LineHelpEntry) => void;
  onDeleteResume: (resumeId: string) => void;
  onClearHistory: () => void;
  updatingPlan: boolean;
  onGoToQuiz: () => void;
  isDark?: boolean;
}

function ScoreBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-2"
    >
      <div
        className="h-full rounded-full bg-[var(--vg-primary)] transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function ReportTab({
  resume,
  roadmap,
  resumeHistory,
  onSaveFollowUps,
  onSaveJobMatch,
  onSaveLineHelp,
  onDeleteResume,
  onClearHistory,
  updatingPlan,
  onGoToQuiz,
  isDark = false,
}: ReportTabProps) {
  const [section, setSection] = useState<ReportSectionKey>('overview');
  const [answers, setAnswers] = useState<Record<string, string>>(resume.follow_up_answers || {});
  const [jsonOpen, setJsonOpen] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const b = resume.breakdown;
  const weeklyHours = Math.max(
    1,
    Math.min(60, Number(answers['weekly_study_hours'] || resume.weekly_study_hours || 8) || 8),
  );

  // Build strict JSON output dynamically from the saved resume report and current saved roadmap
  const structuredOutput: StrictAnalysisJson & {
    career_recommendations: Array<{ role: string; reason: string }>;
  } = useMemo(() => {
    const savedPlan = [...roadmap]
      .sort((a, bRow) => a.week - bRow.week)
      .map((row) => ({ week: row.week, topic: row.topic }));

    const careerRecommendations = (resume.career_recommendations ?? []).map((rec) => ({
      role: rec.role,
      reason: rec.fit_reason,
    }));

    return {
      target_role: resume.analysis_json.target_role,
      resume_score: resume.score,
      matched_skills: resume.analysis_json.matched_skills,
      missing_skills: resume.analysis_json.missing_skills,
      suggestions: resume.analysis_json.suggestions,
      career_recommendations: careerRecommendations,
      roadmap: savedPlan,
    };
  }, [resume, roadmap]);

  const structuredJsonText = useMemo(
    () => JSON.stringify(structuredOutput, null, 2),
    [structuredOutput],
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(structuredJsonText);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      setCopiedJson(false);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([structuredJsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const roleSlug = structuredOutput.target_role.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `vidyaguide-${roleSlug}-analysis.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSectionKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % SECTIONS.length;
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + SECTIONS.length) % SECTIONS.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = SECTIONS.length - 1;
    if (nextIndex !== null) {
      e.preventDefault();
      setSection(SECTIONS[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  // Every section stays mounted (hidden via CSS when inactive) so unsaved typed
  // text in Follow-Up Questions, Job Match, and Resume Help is never lost.
  return (
    <div className="space-y-5 min-w-0">
      {/* Horizontal scrollable section tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800 -mx-3 px-3 sm:mx-0 sm:px-0">
        <div
          role="tablist"
          aria-label="Report sections"
          className="flex items-center gap-1 overflow-x-auto pb-px"
        >
          {SECTIONS.map(({ id, label }, idx) => {
            const active = section === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`report-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`report-panel-${id}`}
                tabIndex={active ? 0 : -1}
                onKeyDown={(e) => handleSectionKeyDown(e, idx)}
                onClick={() => setSection(id)}
                className={`px-3.5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors min-h-[42px] ${
                  active
                    ? 'border-[var(--vg-primary)] text-[var(--vg-primary-text)]'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. Overview */}
      <div
        id="report-panel-overview"
        role="tabpanel"
        aria-labelledby="report-tab-overview"
        hidden={section !== 'overview'}
        className="space-y-5"
      >
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 vg-card p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--vg-primary-text)]">
                {resume.analysis_json.target_role}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-5xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {b.total}
                </span>
                <span className="text-lg text-slate-500 dark:text-slate-400 tabular-nums">
                  / 100
                </span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Your score reflects only the skills and details found in your resume. Quizzes and
                follow-up answers tailor your study plan without changing this score.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onGoToQuiz}
                className="vg-btn-primary w-full min-h-[42px]"
              >
                <span>Take Skill Check</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 vg-card p-5 sm:p-6 space-y-4 min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Score breakdown
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              <div className="py-3 first:pt-0 space-y-1">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      Role skills (core skills count twice as much)
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {b.role_skills.details}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                    {b.role_skills.score} / 60
                  </span>
                </div>
                <ScoreBar value={b.role_skills.score} max={60} label="Role skills score" />
              </div>

              <div className="py-3 space-y-2.5">
                <div className="flex items-start justify-between gap-4">
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    Projects and experience
                  </p>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                    {b.projects_and_experience.score} / 20
                  </span>
                </div>
                <ScoreBar
                  value={b.projects_and_experience.score}
                  max={20}
                  label="Projects and experience score"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
                    <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      Details: {b.projects_and_experience.described.score}/8
                    </p>
                    <ScoreBar
                      value={b.projects_and_experience.described.score}
                      max={8}
                      label="Project details score"
                    />
                    <p className="text-slate-600 dark:text-slate-400 pt-1">
                      {b.projects_and_experience.described.note}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
                    <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      Results: {b.projects_and_experience.measurable_result.score}/7
                    </p>
                    <ScoreBar
                      value={b.projects_and_experience.measurable_result.score}
                      max={7}
                      label="Measurable results score"
                    />
                    <p className="text-slate-600 dark:text-slate-400 pt-1">
                      {b.projects_and_experience.measurable_result.note}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
                    <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      Link: {b.projects_and_experience.link.score}/5
                    </p>
                    <ScoreBar
                      value={b.projects_and_experience.link.score}
                      max={5}
                      label="Project link score"
                    />
                    <p className="text-slate-600 dark:text-slate-400 pt-1 break-all">
                      {b.projects_and_experience.link.note}
                    </p>
                  </div>
                </div>
              </div>

              <div className="py-3 space-y-1">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100">Education</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {b.education.note}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                    {b.education.score} / 10
                  </span>
                </div>
                <ScoreBar value={b.education.score} max={10} label="Education score" />
              </div>

              <div className="py-3 space-y-1">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100">Contact email</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 break-all">
                      {b.contact_email.value ? `Found: ${b.contact_email.value}` : 'No email address found.'}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                    {b.contact_email.score} / 5
                  </span>
                </div>
                <ScoreBar value={b.contact_email.score} max={5} label="Contact email score" />
              </div>

              <div className="py-3 last:pb-0 space-y-1">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      GitHub or LinkedIn link
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 break-all">
                      {b.profile_link.value
                        ? `Found: ${b.profile_link.value}`
                        : 'No GitHub or LinkedIn profile link found.'}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                    {b.profile_link.score} / 5
                  </span>
                </div>
                <ScoreBar value={b.profile_link.score} max={5} label="Profile link score" />
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                How this score is calculated
              </p>
              <p className="tabular-nums leading-relaxed">
                Role skills: ({b.role_skills.earned_weight} &divide; {b.role_skills.total_weight}) &times; 60 ={' '}
                <strong className="text-slate-900 dark:text-slate-100">{b.role_skills.score}</strong>{' '}
                <span className="text-slate-500 dark:text-slate-400">
                  (core weight = 2, supporting = 1; 100% credit in project/work, 70% listed only)
                </span>
              </p>
              <p className="font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200">
                Total: {b.role_skills.score} (skills) + {b.projects_and_experience.score} (projects) +{' '}
                {b.education.score} (education) + {b.contact_email.score} (email) +{' '}
                {b.profile_link.score} (link) = <strong>{b.total}/100</strong>
              </p>
            </div>
          </div>
        </section>

        {/* Recommended Career Roles */}
        <section className="vg-card p-5 sm:p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Matching career roles
          </h3>
          {resume.career_recommendations.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No career role matches were saved for this resume yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5 gap-y-6">
              {resume.career_recommendations.map((rec, idx) => (
                <article
                  key={idx}
                  className={`space-y-2 border-slate-200 dark:border-slate-800 min-w-0 ${
                    idx === 0 ? 'pt-0' : 'border-t pt-4'
                  } ${
                    idx >= 3 ? 'md:border-t md:pt-5' : 'md:border-t-0 md:pt-0'
                  } ${
                    idx % 3 === 0 ? 'md:border-l-0 md:pl-0' : 'md:border-l md:pl-5'
                  }`}
                >
                  <p className="font-mono text-xs text-[var(--vg-primary-text)] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </p>
                  <h4 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {rec.role}
                  </h4>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {rec.fit_reason}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                    <strong className="text-emerald-700 dark:text-emerald-300">Strengths:</strong>{' '}
                    {rec.key_strengths.join(', ') || 'None listed'} ·{' '}
                    <strong className="text-rose-700 dark:text-rose-300">Gaps:</strong>{' '}
                    {rec.key_gaps.join(', ') || 'None listed'}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Structured JSON output filled from the saved report and current saved learning plan */}
        <section className="vg-card p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              aria-expanded={jsonOpen}
              aria-controls="structured-json-panel"
              onClick={() => setJsonOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 text-left group min-w-0"
            >
              <Code2 className="w-4 h-4 text-[var(--vg-primary-text)] shrink-0" />
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[var(--vg-primary-text)] transition-colors">
                  Structured JSON output
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Filled live from your saved analysis and current learning plan ({structuredOutput.roadmap.length} weeks).
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${jsonOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyJson()}
                aria-label="Copy JSON output"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {copiedJson ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                aria-label="Download JSON output"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download JSON</span>
              </button>
            </div>
          </div>

          {jsonOpen && (
            <pre
              id="structured-json-panel"
              className="mt-2 rounded-xl bg-slate-950 text-slate-100 p-4 text-xs font-mono leading-relaxed overflow-x-auto max-h-96 overflow-y-auto border border-slate-800"
            >
              <code>{structuredJsonText}</code>
            </pre>
          )}
        </section>
      </div>

      {/* 2. Skills */}
      <div
        id="report-panel-skills"
        role="tabpanel"
        aria-labelledby="report-tab-skills"
        hidden={section !== 'skills'}
        className="space-y-5"
      >
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 vg-card p-5 sm:p-6 space-y-4 min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Matched skills ({resume.verified_matches.length})
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Confirmed from lines in your resume
              </span>
            </div>

            {resume.verified_matches.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                No target-role skills were confirmed in this resume yet. Try adding skills to your
                projects or uploading a newer version.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {resume.verified_matches.map((m) => (
                  <div key={m.skill} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{m.skill}</span>
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {m.tier === 'core' ? 'Core skill' : 'Supporting skill'} ·{' '}
                        <strong
                          className={
                            m.credit_pct === 100
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }
                        >
                          {m.credit_pct}% credit (
                          {m.evidence_type === 'project_or_experience'
                            ? 'shown in project/work'
                            : 'listed only'}
                          )
                        </strong>
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-lg break-words">
                      &ldquo;{m.quote}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-5 min-w-0">
            <div className="vg-card p-5 sm:p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Missing skills ({resume.analysis_json.missing_skills.length})
              </h3>
              {resume.analysis_json.missing_skills.length === 0 ? (
                <p className="text-sm text-emerald-700 dark:text-emerald-300">
                  Every skill for {resume.analysis_json.target_role} was found in your resume.
                </p>
              ) : (
                <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  {resume.analysis_json.missing_skills.map((s) => (
                    <li key={s} className="flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {resume.dropped_claims.length > 0 && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-400/30 bg-amber-50/70 dark:bg-amber-500/10 p-5 space-y-2.5">
                <h3 className="font-display text-sm font-semibold text-amber-950 dark:text-amber-200">
                  Mentions not counted ({resume.dropped_claims.length})
                </h3>
                <p className="text-xs text-amber-900/90 dark:text-amber-200/80 leading-relaxed">
                  These lines were skipped because they described future goals, lacked proof, or
                  could not be confirmed word-for-word.
                </p>
                <ul className="space-y-2 text-xs text-amber-950 dark:text-amber-100">
                  {resume.dropped_claims.map((d, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg bg-white/80 dark:bg-slate-900/60 p-2.5 border border-amber-200/70 dark:border-amber-400/20"
                    >
                      <p className="font-semibold">
                        {d.skill}{' '}
                        <span className="font-normal text-amber-800 dark:text-amber-300">
                          (
                          {d.reason === 'negated_or_aspirational'
                            ? 'goal or not yet used'
                            : 'quote not confirmed'}
                          )
                        </span>
                      </p>
                      <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 break-words">
                        &ldquo;{d.quote}&rdquo;
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 3. Suggestions (plus follow-up questions; stays mounted so typed text persists) */}
      <div
        id="report-panel-suggestions"
        role="tabpanel"
        aria-labelledby="report-tab-suggestions"
        hidden={section !== 'suggestions'}
        className="space-y-5"
      >
        <section className="vg-card p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Ways to improve your resume
          </h2>
          {resume.detailed_suggestions.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No specific suggestions were saved for this upload.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {resume.detailed_suggestions.map((s, idx) => (
                <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                  <p className="text-xs font-semibold text-[var(--vg-primary-text)]">{s.target}</p>
                  {s.quote && (
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 break-words">
                      &ldquo;{s.quote}&rdquo;
                    </p>
                  )}
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {s.recommendation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="vg-card p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Personalize your study plan
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              Your answers adjust weekly topics and pace. Unsaved text stays here when you switch
              sections, and your resume score ({b.total}/100) stays unchanged.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {resume.follow_up_questions.map((fq) => (
              <div key={fq.id} className="space-y-1.5 min-w-0">
                <label
                  htmlFor={`fq-${fq.id}`}
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {fq.question}
                </label>
                {fq.kind === 'hours' ? (
                  <input
                    id={`fq-${fq.id}`}
                    type="number"
                    min={1}
                    max={60}
                    value={answers[fq.id] ?? String(resume.weekly_study_hours || 8)}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [fq.id]: e.target.value }))}
                    className="vg-input !w-32 tabular-nums"
                  />
                ) : (
                  <input
                    id={`fq-${fq.id}`}
                    type="text"
                    value={answers[fq.id] ?? ''}
                    placeholder={fq.placeholder}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [fq.id]: e.target.value }))}
                    className="vg-input"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={updatingPlan}
              onClick={() => onSaveFollowUps(answers, weeklyHours)}
              className="vg-btn-primary min-h-[42px]"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${updatingPlan ? 'animate-spin' : ''}`} />
              <span>{updatingPlan ? 'Updating plan...' : 'Save answers & update plan'}</span>
            </button>
          </div>
        </section>
      </div>

      {/* 4. Job Match (kept mounted to preserve unsaved JD text & Retry state) */}
      <div
        id="report-panel-job-match"
        role="tabpanel"
        aria-labelledby="report-tab-job-match"
        hidden={section !== 'job-match'}
      >
        <JobMatchPanel key={resume.id} resume={resume} onSaveJobMatch={onSaveJobMatch} />
      </div>

      {/* 5. Resume Help (kept mounted to preserve unsaved drafts & Retry state) */}
      <div
        id="report-panel-resume-help"
        role="tabpanel"
        aria-labelledby="report-tab-resume-help"
        hidden={section !== 'resume-help'}
      >
        <LineByLineHelpPanel key={resume.id} resume={resume} onSaveLineHelp={onSaveLineHelp} />
      </div>

      {/* 6. Progress */}
      <div
        id="report-panel-progress"
        role="tabpanel"
        aria-labelledby="report-tab-progress"
        hidden={section !== 'progress'}
      >
        <ProgressPanel
          history={resumeHistory}
          activeResumeId={resume.id}
          onDeleteResume={onDeleteResume}
          onClearHistory={onClearHistory}
          isDark={isDark}
        />
      </div>
    </div>
  );
}
