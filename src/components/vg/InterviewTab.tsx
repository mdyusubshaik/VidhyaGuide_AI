import { useMemo, useState } from 'react';
import {
  Play,
  Send,
  SkipForward,
  RotateCcw,
  AlertTriangle,
  Quote,
  CheckCircle2,
  Trash2,
  History,
  ArrowLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import {
  INTERVIEW_RUBRIC_MAX,
  type InterviewQuestion,
  type InterviewQuestionCategory,
  type InterviewRubricScores,
  type InterviewSessionRecord,
  type InterviewSessionTurn,
  type InterviewTurn,
  type ResumeRow,
} from '../../shared/vgTypes.ts';
import { isRateLimitError, vgApi } from '../../services/vgApi.ts';
import {
  buildSkippedTurn,
  computeSessionTotals,
  formatCategoryLabel,
} from '../../services/vgInterview.ts';
import { NoticeBanner, type NoticeState } from '../ui/NoticeBanner.tsx';

interface InterviewTabProps {
  studentId: string;
  resume: ResumeRow;
  sessions: InterviewSessionRecord[];
  onSaveSession: (session: InterviewSessionRecord) => void;
  onDeleteSession: (sessionId: string) => void;
  onClearSessions: () => void;
  turns: InterviewTurn[];
  onSaveTurns: (turns: InterviewTurn[]) => void;
}

const RUBRIC_ROWS: Array<{
  key: keyof InterviewRubricScores;
  label: string;
  max: number;
  desc: string;
}> = [
  { key: 'relevance', label: 'Relevance', max: INTERVIEW_RUBRIC_MAX.relevance, desc: 'Directly answers the question asked' },
  { key: 'correctness', label: 'Correctness', max: INTERVIEW_RUBRIC_MAX.correctness, desc: 'Accurate concepts or sound approach' },
  { key: 'specific_example', label: 'Specific example', max: INTERVIEW_RUBRIC_MAX.specific_example, desc: 'Concrete detail, tool, or step-by-step plan' },
  { key: 'clarity', label: 'Clarity', max: INTERVIEW_RUBRIC_MAX.clarity, desc: 'Clear, focused, and easy to follow' },
];

const CATEGORY_STYLE: Record<InterviewQuestionCategory, string> = {
  technical: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  project_experience: 'bg-violet-50 text-violet-700 border-violet-200',
  behavioural: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

function formatShortDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function RubricGridLegend() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      {RUBRIC_ROWS.map((row) => (
        <div
          key={row.key}
          className="rounded-xl border border-slate-200 bg-[#F8F9FC] px-3 py-2.5"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-[#0F1B3D]">{row.label}</span>
            <span className="font-mono text-xs font-bold text-[#6D28D9] tabular-nums">
              /{row.max}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 leading-snug">{row.desc}</p>
        </div>
      ))}
    </div>
  );
}

function SessionSummaryView({
  session,
  onClose,
  onStartNew,
}: {
  session: InterviewSessionRecord;
  onClose: () => void;
  onStartNew: () => void;
}) {
  const avgOutOfTen =
    session.max_score > 0
      ? ((session.total_score / session.max_score) * 10).toFixed(1)
      : '0.0';
  const pct =
    session.max_score > 0
      ? Math.round((session.total_score / session.max_score) * 100)
      : 0;

  const categoryTotals = useMemo(() => {
    const map: Record<InterviewQuestionCategory, { earned: number; max: number; count: number }> = {
      technical: { earned: 0, max: 0, count: 0 },
      project_experience: { earned: 0, max: 0, count: 0 },
      behavioural: { earned: 0, max: 0, count: 0 },
    };
    for (const t of session.turns) {
      map[t.category].earned += t.total_score;
      map[t.category].max += INTERVIEW_RUBRIC_MAX.total;
      map[t.category].count += 1;
    }
    return map;
  }, [session.turns]);

  const maxRubricSession = {
    relevance: session.turns.length * INTERVIEW_RUBRIC_MAX.relevance,
    correctness: session.turns.length * INTERVIEW_RUBRIC_MAX.correctness,
    specific_example: session.turns.length * INTERVIEW_RUBRIC_MAX.specific_example,
    clarity: session.turns.length * INTERVIEW_RUBRIC_MAX.clarity,
  };

  return (
    <section className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0F1B3D]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Mock Interview</span>
            </button>
            <h2 className="font-display text-xl font-bold text-[#0F1B3D]">
              Interview Summary · {session.target_role}
            </h2>
            <p className="text-xs text-slate-500">
              {formatShortDate(session.created_at)} · {session.answered_count} answered · {session.skipped_count} skipped · Resume score unchanged
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="font-mono text-2xl font-bold text-[#6D28D9] tabular-nums">
                {session.total_score}/{session.max_score}
              </div>
              <div className="text-[11px] font-medium text-slate-500 tabular-nums">
                Avg {avgOutOfTen}/10 ({pct}%)
              </div>
            </div>
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#6D28D9] text-white text-xs font-semibold hover:bg-[#5B21B6] whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Interview</span>
            </button>
          </div>
        </div>

        {/* Rubric totals calculated in code */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          {RUBRIC_ROWS.map((row) => {
            const earned = session.rubric_totals[row.key];
            const max = maxRubricSession[row.key] || 1;
            const barPct = Math.round((earned / max) * 100);
            return (
              <div key={row.key} className="rounded-xl bg-[#F8F9FC] border border-slate-200 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F1B3D]">{row.label}</span>
                  <span className="font-mono font-bold text-[#0F1B3D] tabular-nums">
                    {earned}/{max}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#6D28D9] transition-all"
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Category breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(['technical', 'project_experience', 'behavioural'] as InterviewQuestionCategory[]).map((cat) => {
            const stats = categoryTotals[cat];
            if (!stats.count) return null;
            return (
              <div
                key={cat}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
              >
                <span className="font-medium text-slate-700">
                  {formatCategoryLabel(cat)} ({stats.count})
                </span>
                <span className="font-mono font-bold text-[#0F1B3D] tabular-nums">
                  {stats.earned}/{stats.max}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Question-by-question review */}
      <div className="space-y-3">
        {session.turns.map((turn, idx) => (
          <article
            key={`${session.id}-q${idx}`}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-slate-500">Q{idx + 1}</span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full border font-medium ${CATEGORY_STYLE[turn.category]}`}
                  >
                    {formatCategoryLabel(turn.category)}
                  </span>
                  <span className="text-slate-500">{turn.topic}</span>
                  {turn.skipped && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-slate-300 bg-slate-100 text-slate-600 font-medium">
                      Skipped
                    </span>
                  )}
                  {turn.is_missing_skill && (
                    <span className="text-slate-500">· Approach question</span>
                  )}
                </div>
                <p className="text-sm font-semibold text-[#0F1B3D] leading-snug">{turn.question}</p>
              </div>
              <span className="font-mono text-base font-bold text-[#6D28D9] tabular-nums shrink-0">
                {turn.total_score}/10
              </span>
            </div>

            {!turn.skipped && (
              <>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 whitespace-pre-wrap">
                  <span className="font-semibold text-[#0F1B3D]">Your answer: </span>
                  {turn.answer.trim() ? turn.answer : <span className="italic text-slate-400">(Blank)</span>}
                </div>

                {turn.quoted_words.length > 0 && (
                  <div className="flex flex-wrap items-start gap-2 text-xs text-slate-600">
                    <Quote className="w-3.5 h-3.5 text-[#6D28D9] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      {turn.quoted_words.map((q, qi) => (
                        <p key={qi} className="italic text-slate-700">
                          “{q}”
                        </p>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {RUBRIC_ROWS.map((row) => (
                    <div
                      key={row.key}
                      className="rounded-lg border border-slate-100 bg-[#F8F9FC] px-3 py-2"
                    >
                      <div className="flex items-center justify-between font-medium text-[#0F1B3D]">
                        <span>{row.label}</span>
                        <span className="font-mono tabular-nums">
                          {turn.rubric[row.key]}/{row.max}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {turn.rubric_reasons[row.key]}
                      </p>
                    </div>
                  ))}
                </div>

                {turn.improvements.length > 0 && (
                  <div className="text-xs">
                    <p className="font-semibold text-amber-800 mb-1">What to improve</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {turn.improvements.map((imp, ii) => (
                        <li key={ii}>{imp}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

export function InterviewTab({
  studentId,
  resume,
  sessions,
  onSaveSession,
  onDeleteSession,
  onClearSessions,
  turns,
  onSaveTurns,
}: InterviewTabProps) {
  const [queue, setQueue] = useState<InterviewQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [sessionTurns, setSessionTurns] = useState<InterviewSessionTurn[]>([]);
  const [answer, setAnswer] = useState('');
  const [latestTurn, setLatestTurn] = useState<InterviewSessionTurn | null>(null);
  const [viewingSession, setViewingSession] = useState<InterviewSessionRecord | null>(null);

  const [starting, setStarting] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [evalFailed, setEvalFailed] = useState(false);
  const [rateLimitWait, setRateLimitWait] = useState<{
    message: string;
    action: 'start' | 'submit';
  } | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const targetRole = resume.analysis_json.target_role;

  const startSession = async () => {
    setNotice(null);
    setRateLimitWait(null);
    setStarting(true);
    setViewingSession(null);
    setLatestTurn(null);
    setSessionTurns([]);
    setAnswer('');
    setEvalFailed(false);

    try {
      const projectDetails = resume.extracted_json.projects
        .map((p) => [p.name, p.description || p.quote].filter(Boolean).join(': '))
        .slice(0, 6);
      const experienceDetails = resume.extracted_json.experience
        .map((e) =>
          [[e.role, e.organization].filter(Boolean).join(' at '), e.description || e.quote]
            .filter(Boolean)
            .join(': '),
        )
        .slice(0, 6);

      const res = await vgApi.startInterview({
        targetRole,
        matchedSkills: resume.analysis_json.matched_skills,
        missingSkills: resume.analysis_json.missing_skills,
        projectDetails,
        experienceDetails,
      });

      if (!res.questions.length) {
        throw new Error('Could not prepare interview questions. Please try again.');
      }

      setQueue(res.questions);
      setCurrentIdx(0);
    } catch (err) {
      if (isRateLimitError(err)) {
        setRateLimitWait({ message: err.message, action: 'start' });
        return;
      }
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to start mock interview. Please retry.',
      });
    } finally {
      setStarting(false);
    }
  };

  const finalizeSession = (completedTurns: InterviewSessionTurn[]) => {
    const totals = computeSessionTotals(completedTurns);
    const record: InterviewSessionRecord = {
      id: `int_${Date.now()}`,
      student_id: studentId,
      target_role: targetRole,
      created_at: new Date().toISOString(),
      ...totals,
      turns: completedTurns,
    };
    onSaveSession(record);
    setQueue([]);
    setLatestTurn(null);
    setAnswer('');
    setEvalFailed(false);
    setViewingSession(record);
  };

  const submitAnswer = async () => {
    const q = queue[currentIdx];
    if (!q || evaluating) return;
    setNotice(null);
    setRateLimitWait(null);
    setEvalFailed(false);
    setEvaluating(true);

    const submittedText = answer;

    try {
      const res = await vgApi.interviewFeedback({
        targetRole,
        category: q.category,
        question: q.question,
        answer: submittedText,
        isMissingSkill: q.is_missing_skill,
      });

      const turn: InterviewSessionTurn = {
        question_id: q.id,
        category: q.category,
        topic: q.topic,
        question: q.question,
        answer: submittedText,
        skipped: false,
        is_missing_skill: q.is_missing_skill,
        missing_skill: q.missing_skill,
        ...res.feedback,
      };

      setLatestTurn(turn);
      setSessionTurns((prev) => [...prev, turn]);
      setAnswer('');
    } catch (err) {
      // Keep the student's typed answer intact and never count a rate limit as zero
      setEvalFailed(true);
      if (isRateLimitError(err)) {
        setRateLimitWait({ message: err.message, action: 'submit' });
        return;
      }
      setNotice({
        type: 'error',
        message: `${err instanceof Error ? err.message : 'Unable to evaluate your answer.'} Your answer has been kept so you can retry.`,
      });
    } finally {
      setEvaluating(false);
    }
  };

  const handleSkipQuestion = () => {
    const q = queue[currentIdx];
    if (!q || evaluating) return;
    setNotice(null);
    setEvalFailed(false);

    const skippedTurn = buildSkippedTurn(q);
    const updatedTurns = [...sessionTurns, skippedTurn];
    setSessionTurns(updatedTurns);
    setAnswer('');

    if (currentIdx + 1 < queue.length) {
      setCurrentIdx((i) => i + 1);
      setLatestTurn(null);
    } else {
      finalizeSession(updatedTurns);
    }
  };

  const handleContinueAfterFeedback = () => {
    if (currentIdx + 1 < queue.length) {
      setCurrentIdx((i) => i + 1);
      setLatestTurn(null);
      setAnswer('');
      setEvalFailed(false);
    } else {
      finalizeSession(sessionTurns);
    }
  };

  const activeQuestion = queue[currentIdx];
  const hasMore = currentIdx + 1 < queue.length;
  const progressPct = queue.length > 0 ? Math.round(((currentIdx + (latestTurn ? 1 : 0)) / queue.length) * 100) : 0;

  if (viewingSession && !activeQuestion) {
    return (
      <div className="space-y-6">
        <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />
        <SessionSummaryView
          session={viewingSession}
          onClose={() => setViewingSession(null)}
          onStartNew={startSession}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {rateLimitWait && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <span className="leading-relaxed">
            <strong>Please wait a moment.</strong> {rateLimitWait.message}
            {rateLimitWait.action === 'submit'
              ? ' Your typed answer is saved and was not scored as zero.'
              : ''}
          </span>
          <button
            type="button"
            disabled={starting || evaluating}
            onClick={() =>
              rateLimitWait.action === 'start' ? startSession() : submitAnswer()
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6D28D9] text-white font-semibold hover:bg-[#5B21B6] disabled:opacity-60 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Start Card */}
      {!activeQuestion && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-[#0F1B3D]">
                Mock Interview ({targetRole})
              </h2>
              <p className="text-xs text-slate-600">
                5 tailored questions based on your target role, real resume lines, and skill gaps: 2 technical, 2 project/experience, and 1 behavioural. Missing skills ask how you would learn or approach them — never assuming experience you don&apos;t have.
              </p>
            </div>
            <button
              type="button"
              disabled={starting}
              onClick={startSession}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" />
              <span>{starting ? 'Preparing 5 questions...' : 'Start Interview'}</span>
            </button>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                How answers are scored
              </span>
              <span className="font-mono font-bold text-[#6D28D9] tabular-nums">10 pts / question</span>
            </div>
            <RubricGridLegend />
          </div>
          <p className="text-[11px] text-slate-500">
            Practice interviews are saved in your browser history and never change your resume score.
          </p>
        </section>
      )}

      {/* Active Question View */}
      {activeQuestion && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          {/* Header & Progress */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-medium ${CATEGORY_STYLE[activeQuestion.category]}`}
                >
                  {formatCategoryLabel(activeQuestion.category)}
                </span>
                <span className="text-slate-600 font-medium">{activeQuestion.topic}</span>
              </div>
              <span className="font-mono font-semibold text-slate-500 tabular-nums">
                Question {currentIdx + 1} of {queue.length}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#6D28D9] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Missing skill honesty note */}
          {activeQuestion.is_missing_skill && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
              <span className="font-semibold">Approach question:</span>{' '}
              {activeQuestion.missing_skill
                ? `${activeQuestion.missing_skill} is not proven on your resume yet. Explain how you would learn or approach it — no past experience is expected.`
                : 'Explain how you would learn or approach this topic — no past experience is expected.'}
            </div>
          )}

          <h3 className="font-display text-lg font-semibold text-[#0F1B3D] leading-snug">
            {activeQuestion.question}
          </h3>

          {/* Compact Rubric Reminder */}
          {!latestTurn && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 bg-[#F8F9FC] rounded-lg px-3 py-2 border border-slate-100">
              <span className="font-semibold text-[#0F1B3D]">Rubric (/10):</span>
              <span>Relevance 4</span>
              <span>Correctness 3</span>
              <span>Specific example 2</span>
              <span>Clarity 1</span>
            </div>
          )}

          {!latestTurn ? (
            <div className="space-y-3">
              <textarea
                rows={5}
                value={answer}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  if (evalFailed) setEvalFailed(false);
                }}
                placeholder={
                  activeQuestion.is_missing_skill
                    ? 'Explain honestly how you would learn, practice, and apply this skill step by step...'
                    : 'Write your answer clearly, including any relevant concepts, steps, or real examples...'
                }
                className="w-full rounded-xl border border-slate-300 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={evaluating}
                    onClick={handleSkipQuestion}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Skip Question</span>
                  </button>
                  <button
                    type="button"
                    disabled={evaluating}
                    onClick={() => {
                      setQueue([]);
                      setLatestTurn(null);
                      setAnswer('');
                      setEvalFailed(false);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    End session
                  </button>
                </div>

                <button
                  type="button"
                  disabled={evaluating}
                  onClick={submitAnswer}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1B3D] text-white text-sm font-semibold hover:bg-[#1E2E5C] disabled:opacity-50"
                >
                  {evalFailed ? <RefreshCw className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                  <span>
                    {evaluating
                      ? 'Scoring...'
                      : evalFailed
                        ? 'Retry Evaluation'
                        : 'Submit Answer'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-sm font-semibold text-[#0F1B3D]">Answer Feedback</span>
                  <p className="text-[11px] text-slate-500">
                    Scored on relevance, accuracy, specific examples, and clarity.
                  </p>
                </div>
                <span className="font-mono text-2xl font-bold text-[#6D28D9] tabular-nums">
                  {latestTurn.total_score} / 10
                </span>
              </div>

              {(latestTurn.is_injection_flagged || latestTurn.is_off_topic) && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {latestTurn.is_injection_flagged
                      ? 'Your answer contained instructions asking for a high score. Only genuine answer content is scored.'
                      : 'This response was blank, too brief, or off-topic for the question asked.'}
                  </span>
                </div>
              )}

              {/* Rubric breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {RUBRIC_ROWS.map((row) => {
                  const earned = latestTurn.rubric[row.key];
                  const barPct = Math.round((earned / row.max) * 100);
                  return (
                    <div
                      key={row.key}
                      className="rounded-xl border border-slate-200 bg-[#F8F9FC] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#0F1B3D]">{row.label}</span>
                        <span className="font-mono font-bold text-[#6D28D9] tabular-nums">
                          {earned} / {row.max}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#6D28D9]"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {latestTurn.rubric_reasons[row.key]}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Verbatim quotes from student's own answer */}
              {latestTurn.quoted_words.length > 0 && (
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5 space-y-1.5 text-xs">
                  <p className="inline-flex items-center gap-1.5 font-semibold text-indigo-900">
                    <Quote className="w-3.5 h-3.5" />
                    <span>Quoted from your answer</span>
                  </p>
                  {latestTurn.quoted_words.map((q, qi) => (
                    <p key={qi} className="italic text-slate-700 pl-5">
                      “{q}”
                    </p>
                  ))}
                </div>
              )}

              {/* Strengths & Improvements */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {latestTurn.strengths.length > 0 && (
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3.5 space-y-1">
                    <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>What went well</span>
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700">
                      {latestTurn.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div
                  className={`rounded-xl border border-amber-100 bg-amber-50/40 p-3.5 space-y-1 ${
                    latestTurn.strengths.length === 0 ? 'md:col-span-2' : ''
                  }`}
                >
                  <p className="font-semibold text-amber-900">What to improve</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {latestTurn.improvements.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {latestTurn.better_answer && (
                <div className="rounded-xl bg-[#F8F9FC] border border-slate-200 p-4 text-xs text-slate-700 leading-relaxed">
                  <p className="font-semibold text-[#0F1B3D] mb-1">Stronger answer approach</p>
                  {latestTurn.better_answer}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleContinueAfterFeedback}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6]"
                >
                  <span>{hasMore ? 'Next Question' : 'View Final Summary'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Past Interviews List */}
      {sessions.length > 0 && !activeQuestion && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-base font-semibold text-[#0F1B3D] inline-flex items-center gap-2">
              <History className="w-4 h-4 text-[#6D28D9]" />
              <span>Past Interviews ({sessions.length})</span>
            </h3>
            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="text-xs text-slate-500 hover:text-rose-700"
              >
                Clear all
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-600">Delete all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearSessions();
                    setConfirmClearAll(false);
                  }}
                  className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-1 rounded border border-slate-300 text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {sessions.map((s) => {
              const avg = s.max_score > 0 ? ((s.total_score / s.max_score) * 10).toFixed(1) : '0.0';
              return (
                <div
                  key={s.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setViewingSession(s)}
                    className="text-left flex-1 min-w-0 group"
                  >
                    <p className="text-sm font-semibold text-[#0F1B3D] group-hover:text-[#6D28D9] transition-colors">
                      {s.target_role} Mock Interview · {formatShortDate(s.created_at)}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {s.answered_count} answered · {s.skipped_count} skipped · Relevance {s.rubric_totals.relevance}/{s.turns.length * 4} · Correctness {s.rubric_totals.correctness}/{s.turns.length * 3}
                    </p>
                  </button>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <span className="font-mono text-sm font-bold text-[#6D28D9] tabular-nums">
                        {s.total_score}/{s.max_score}
                      </span>
                      <span className="block text-[11px] text-slate-500 tabular-nums">
                        {avg}/10 avg
                      </span>
                    </div>
                    {confirmDeleteId === s.id ? (
                      <div className="flex items-center gap-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSession(s.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded bg-rose-600 text-white font-semibold"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded border border-slate-300 text-slate-600"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label="Delete interview"
                        onClick={() => setConfirmDeleteId(s.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Backward-compatible view for older single-turn saved history */}
      {turns.length > 0 && !activeQuestion && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
              Earlier Saved Answers
            </h3>
            <button
              type="button"
              onClick={() => onSaveTurns([])}
              className="text-xs text-slate-500 hover:text-rose-700"
            >
              Clear earlier answers
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {turns.map((t, i) => (
              <div key={i} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="text-sm font-medium text-[#0F1B3D]">{t.question}</p>
                  <span className="font-mono text-sm font-semibold text-[#6D28D9] tabular-nums shrink-0">
                    {t.score}/100
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {t.topic} · Your answer: {t.answer.slice(0, 140)}
                  {t.answer.length > 140 ? '...' : ''}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
