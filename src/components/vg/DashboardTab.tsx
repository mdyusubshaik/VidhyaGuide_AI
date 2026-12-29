import {
  ArrowRight,
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Map as MapIcon,
  Mic,
  Target,
} from 'lucide-react';
import type {
  InterviewSessionRecord,
  ResumeRow,
  RoadmapRow,
  StudentRow,
} from '../../shared/vgTypes.ts';

export type WorkspaceTabKey = 'home' | 'report' | 'quiz' | 'plan' | 'mentor' | 'interview';

interface DashboardTabProps {
  student: StudentRow;
  resume: ResumeRow;
  roadmap: RoadmapRow[];
  interviewSessions: InterviewSessionRecord[];
  onNavigate: (tab: WorkspaceTabKey) => void;
}

interface NextStepDecision {
  label: string;
  reason: string;
  targetTab: WorkspaceTabKey;
}

export function computeNextStep(
  resume: ResumeRow,
  roadmap: RoadmapRow[],
  interviewSessions: InterviewSessionRecord[],
): NextStepDecision {
  if (!resume.quiz_result) {
    return {
      label: 'Take Skill Check',
      reason:
        'You have not taken the adaptive skill quiz yet. Results tailor your plan without changing your resume score.',
      targetTab: 'quiz',
    };
  }

  const nextPendingWeek = [...roadmap]
    .sort((a, b) => a.week - b.week)
    .find((w) => w.status !== 'done');
  if (nextPendingWeek) {
    return {
      label: `Continue Week ${nextPendingWeek.week}`,
      reason: `Next unfinished topic in your plan: ${nextPendingWeek.topic}.`,
      targetTab: 'plan',
    };
  }

  if (interviewSessions.length === 0) {
    return {
      label: 'Start Mock Interview',
      reason:
        'You have not completed a mock interview yet. Practice 5 role-specific questions with feedback.',
      targetTab: 'interview',
    };
  }

  if (!resume.job_match) {
    return {
      label: 'Match a Job Post',
      reason:
        'Paste a target job description on the Report tab to see which skills your resume already proves.',
      targetTab: 'report',
    };
  }

  return {
    label: 'Review Full Report',
    reason:
      'You have completed a quiz, plan, interview, and job match. Check your progress trends or upload an updated resume.',
    targetTab: 'report',
  };
}

function ProgressBar({
  value,
  max,
  label,
  colorClass = 'bg-[var(--vg-primary)]',
}: {
  value: number;
  max: number;
  label: string;
  colorClass?: string;
}) {
  const safeMax = max > 0 ? max : 1;
  const pct = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function DashboardTab({
  student,
  resume,
  roadmap,
  interviewSessions,
  onNavigate,
}: DashboardTabProps) {
  const b = resume.breakdown;
  const missingTop3 = resume.analysis_json.missing_skills.slice(0, 3);
  const totalWeeks = roadmap.length;
  const doneWeeks = roadmap.filter((w) => w.status === 'done').length;
  const planPct = totalWeeks > 0 ? Math.round((doneWeeks / totalWeeks) * 100) : 0;

  const lastQuiz = resume.quiz_result ?? null;
  const lastInterview = interviewSessions[0] ?? null;
  const lastInterviewAvg =
    lastInterview && lastInterview.max_score > 0
      ? ((lastInterview.total_score / lastInterview.max_score) * 10).toFixed(1)
      : null;

  const nextStep = computeNextStep(resume, roadmap, interviewSessions);

  const scoreParts = [
    { label: 'Role skills', score: b.role_skills.score, max: b.role_skills.max },
    {
      label: 'Projects & experience',
      score: b.projects_and_experience.score,
      max: b.projects_and_experience.max,
    },
    { label: 'Education', score: b.education.score, max: b.education.max },
    { label: 'Contact email', score: b.contact_email.score, max: b.contact_email.max },
    {
      label: 'GitHub / LinkedIn link',
      score: b.profile_link.score,
      max: b.profile_link.max,
    },
  ];

  return (
    <div className="space-y-6 min-w-0">
      {/* Hero Summary + Single Next Step CTA (lowercase hex avoids legacy override in index.css) */}
      <section className="rounded-2xl bg-[#0f1b3d] dark:bg-slate-900 border border-[#0f1b3d] dark:border-slate-700 text-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-indigo-200">
              <Target className="w-3.5 h-3.5 shrink-0" />
              <span className="font-medium">{resume.analysis_json.target_role}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-300 truncate">{student.branch}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
              Welcome back, {student.name}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-[60ch] leading-relaxed">
              {nextStep.reason}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-3 shrink-0">
            <div className="flex items-baseline gap-1.5 md:justify-end">
              <span className="font-display text-4xl sm:text-5xl font-bold tabular-nums">
                {resume.score}
              </span>
              <span className="text-sm text-slate-300 tabular-nums">/ 100</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(nextStep.targetTab)}
              className="vg-btn-primary !py-2.5 !px-5 min-h-[42px]"
            >
              <span>Next step: {nextStep.label}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Latest resume score from saved data</span>
            <span className="font-mono font-semibold text-white tabular-nums">{resume.score}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Latest resume score"
            aria-valuenow={resume.score}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full rounded-full bg-white/15 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-indigo-400 transition-all duration-300"
              style={{ width: `${Math.max(0, Math.min(100, resume.score))}%` }}
            />
          </div>
        </div>
      </section>

      {/* Key Metrics Grid (saved data only) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Plan Progress */}
        <article className="vg-card !rounded-2xl p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Plan progress
            </span>
            <MapIcon className="w-4 h-4 text-[var(--vg-primary-text)] shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {doneWeeks}/{totalWeeks}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              weeks ({planPct}%)
            </span>
          </div>
          <ProgressBar
            value={doneWeeks}
            max={totalWeeks || 1}
            label="Learning plan weeks completed"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {totalWeeks === 0
              ? 'No weeks saved yet.'
              : doneWeeks === totalWeeks
                ? 'All saved weeks marked done.'
                : `${totalWeeks - doneWeeks} week${totalWeeks - doneWeeks === 1 ? '' : 's'} remaining.`}
          </p>
        </article>

        {/* Last Quiz Result */}
        <article className="vg-card !rounded-2xl p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Last quiz result
            </span>
            <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          {lastQuiz ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {lastQuiz.score_pct}%
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  ({lastQuiz.correct_count}/{lastQuiz.total})
                </span>
              </div>
              <ProgressBar
                value={lastQuiz.score_pct}
                max={100}
                label="Last quiz score"
                colorClass="bg-emerald-600 dark:bg-emerald-400"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lastQuiz.weak_topics.length > 0
                  ? `Focus area: ${lastQuiz.weak_topics[0]}`
                  : 'All tested skills scored solidly.'}
              </p>
            </>
          ) : (
            <div className="space-y-1 pt-1">
              <p className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Not taken
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Complete a 10-question adaptive check in Skill Check.
              </p>
            </div>
          )}
        </article>

        {/* Last Interview Score */}
        <article className="vg-card !rounded-2xl p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Last interview
            </span>
            <Mic className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          </div>
          {lastInterview ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {lastInterview.total_score}/{lastInterview.max_score}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  ({lastInterviewAvg}/10 avg)
                </span>
              </div>
              <ProgressBar
                value={lastInterview.total_score}
                max={lastInterview.max_score || 50}
                label="Last mock interview score"
                colorClass="bg-indigo-600 dark:bg-indigo-400"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {lastInterview.answered_count} answered · {lastInterview.skipped_count} skipped
              </p>
            </>
          ) : (
            <div className="space-y-1 pt-1">
              <p className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Not taken
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Practice 5 questions with clear feedback in Interview.
              </p>
            </div>
          )}
        </article>

        {/* Target Role */}
        <article className="vg-card !rounded-2xl p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Target role
            </span>
            <Award className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <p className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 leading-snug">
            {resume.analysis_json.target_role}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {student.year} · {resume.verified_matches.length} skill
            {resume.verified_matches.length === 1 ? '' : 's'} verified
          </p>
        </article>
      </section>

      {/* Score Breakdown Bars & Top 3 Missing Skills */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 vg-card !rounded-2xl p-5 sm:p-6 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Resume Score Parts
            </h3>
            <span className="font-mono text-xs font-semibold text-[var(--vg-primary-text)] tabular-nums">
              {b.total} / 100
            </span>
          </div>
          <div className="space-y-3.5">
            {scoreParts.map((part) => (
              <div key={part.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {part.label}
                  </span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                    {part.score} / {part.max}
                  </span>
                </div>
                <ProgressBar
                  value={part.score}
                  max={part.max}
                  label={`${part.label} score`}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 vg-card !rounded-2xl p-5 sm:p-6 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Top 3 Missing Skills
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {resume.analysis_json.missing_skills.length} total
            </span>
          </div>
          {missingTop3.length === 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 dark:border-emerald-400/30 bg-emerald-50 dark:bg-emerald-500/15 p-4 text-xs text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                All core skills for {resume.analysis_json.target_role} are found in your saved
                resume.
              </span>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {missingTop3.map((skill, idx) => (
                <li
                  key={skill}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100"
                >
                  <span className="w-6 h-6 rounded-full bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 text-rose-700 dark:text-rose-300 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="font-medium truncate flex-1 min-w-0">{skill}</span>
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            Dashboard values load from saved browser data with no extra AI calls. Downloaded PDFs
            always stay in light colours.
          </p>
        </div>
      </section>
    </div>
  );
}
