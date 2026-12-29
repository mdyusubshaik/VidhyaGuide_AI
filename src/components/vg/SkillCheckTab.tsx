import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Play,
  ArrowRight,
  Flag,
  HelpCircle,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import {
  ROLE_RUBRICS,
  type QuizDifficulty,
  type QuizQuestion,
  type QuizResult,
  type ResumeRow,
  type SkillLevelSummary,
} from '../../shared/vgTypes.ts';
import { isRateLimitError, vgApi } from '../../services/vgApi.ts';
import {
  getFallbackQuestion,
  normalizeQuestionText,
} from '../../services/vgQuizBank.ts';
import { NoticeBanner, type NoticeState } from '../ui/NoticeBanner.tsx';

interface SkillCheckTabProps {
  resume: ResumeRow;
  onQuizComplete: (result: QuizResult) => void;
  onToggleReportQuestion: (questionKey: string) => void;
  onUpdatePlanFromQuiz: () => Promise<void>;
  updatingPlan: boolean;
}

const TOTAL_QUESTIONS = 10;
const IDK_ANSWER = -1;

const LEVEL_ORDER: QuizDifficulty[] = ['easy', 'medium', 'hard'];

function stepUp(level: QuizDifficulty): QuizDifficulty {
  const idx = LEVEL_ORDER.indexOf(level);
  return LEVEL_ORDER[Math.min(LEVEL_ORDER.length - 1, idx + 1)];
}

function stepDown(level: QuizDifficulty): QuizDifficulty {
  const idx = LEVEL_ORDER.indexOf(level);
  return LEVEL_ORDER[Math.max(0, idx - 1)];
}

function levelBadgeStyle(level: QuizDifficulty): string {
  if (level === 'hard') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (level === 'medium') return 'bg-violet-50 text-violet-800 border-violet-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function levelLabel(level: QuizDifficulty): string {
  return level.charAt(0).toUpperCase() + level.slice(1);
}

function questionReportKey(q: QuizQuestion): string {
  return normalizeQuestionText(q.question).slice(0, 80) || `q_${q.id}`;
}

export function SkillCheckTab({
  resume,
  onQuizComplete,
  onToggleReportQuestion,
  onUpdatePlanFromQuiz,
  updatingPlan,
}: SkillCheckTabProps) {
  const targetRole = resume.analysis_json.target_role;

  // Test 3 core-prioritized skills per 10-question quiz so every tested skill gets at least 3 questions (4, 3, 3)
  const allRoleSkills = useMemo(
    () => (ROLE_RUBRICS[targetRole] ?? []).map((s) => s.name),
    [targetRole],
  );

  const quizSkills = useMemo(() => {
    const rubric = ROLE_RUBRICS[targetRole] ?? [];
    const prioritized = [...rubric].sort(
      (a, b) => (a.tier === 'core' ? 0 : 1) - (b.tier === 'core' ? 0 : 1),
    );
    return prioritized.slice(0, 3).map((s) => s.name);
  }, [targetRole]);

  const [inProgress, setInProgress] = useState(false);
  const [loadingNext, setLoadingNext] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState<QuizQuestion | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [history, setHistory] = useState<Array<{ question: QuizQuestion; answer: number }>>([]);
  const [skillState, setSkillState] = useState<Record<string, SkillLevelSummary>>({});
  const [lastTransition, setLastTransition] = useState<{
    skill: string;
    from: QuizDifficulty;
    to: QuizDifficulty;
    outcome: 'correct' | 'wrong' | 'idk';
  } | null>(null);
  const [sessionReported, setSessionReported] = useState<Set<string>>(new Set());
  const [showAllReview, setShowAllReview] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [rateLimitWait, setRateLimitWait] = useState<{
    message: string;
    qNumber: number;
    askedSoFar: QuizQuestion[];
    skillMap: Record<string, SkillLevelSummary>;
  } | null>(null);

  const existing = resume.quiz_result ?? null;
  const savedReportedSet = useMemo(
    () => new Set(existing?.reported_question_ids ?? []),
    [existing?.reported_question_ids],
  );

  const pickSkillForIndex = (qIndex: number): string => {
    if (!quizSkills.length) return targetRole;
    return quizSkills[qIndex % quizSkills.length];
  };

  const fetchNextQuestion = async (
    qNumber: number,
    askedSoFar: QuizQuestion[],
    currentSkillMap: Record<string, SkillLevelSummary>,
  ) => {
    setLoadingNext(true);
    setSelectedChoice(null);
    setLastTransition(null);
    setRateLimitWait(null);

    const skill = pickSkillForIndex(qNumber - 1);
    const difficulty: QuizDifficulty = currentSkillMap[skill]?.level ?? 'easy';
    const askedTexts = askedSoFar.map((q) => q.question);
    const askedNorm = new Set(askedTexts.map(normalizeQuestionText));

    try {
      const res = await vgApi.nextAdaptiveQuestion({
        targetRole,
        skill,
        difficulty,
        questionNumber: qNumber,
        askedQuestions: askedTexts,
      });
      setCurrentQuestion({ ...res.question, id: qNumber, source: res.source });
    } catch (err) {
      if (isRateLimitError(err)) {
        // Never count a rate limit as wrong/zero — pause and let the student retry
        setCurrentQuestion(null);
        setRateLimitWait({
          message: err.message,
          qNumber,
          askedSoFar,
          skillMap: currentSkillMap,
        });
        return;
      }
      // Seamless local fallback if request/network fails
      const fb = getFallbackQuestion(targetRole, skill, difficulty, askedNorm, qNumber);
      setCurrentQuestion(fb);
    } finally {
      setLoadingNext(false);
    }
  };

  const startAdaptiveQuiz = async () => {
    setNotice(null);
    setHistory([]);
    setSessionReported(new Set());
    setShowAllReview(false);
    const initialMap: Record<string, SkillLevelSummary> = {};
    for (const s of quizSkills) {
      initialMap[s] = { level: 'easy', correct: 0, total: 0 };
    }
    setSkillState(initialMap);
    setInProgress(true);
    await fetchNextQuestion(1, [], initialMap);
  };

  const handleChoose = (choice: number) => {
    if (!currentQuestion || selectedChoice !== null) return;
    setSelectedChoice(choice);

    const skill = currentQuestion.topic in skillState
      ? currentQuestion.topic
      : pickSkillForIndex(history.length);
    const prevSummary: SkillLevelSummary = skillState[skill] ?? {
      level: 'easy',
      correct: 0,
      total: 0,
    };

    const isIdk = choice === IDK_ANSWER;
    const isCorrect = !isIdk && choice === currentQuestion.correct_index;
    const nextLevel = isCorrect ? stepUp(prevSummary.level) : stepDown(prevSummary.level);

    const updatedMap: Record<string, SkillLevelSummary> = {
      ...skillState,
      [skill]: {
        level: nextLevel,
        correct: prevSummary.correct + (isCorrect ? 1 : 0),
        total: prevSummary.total + 1,
      },
    };

    setSkillState(updatedMap);
    setHistory((prev) => [...prev, { question: currentQuestion, answer: choice }]);
    setLastTransition({
      skill,
      from: prevSummary.level,
      to: nextLevel,
      outcome: isIdk ? 'idk' : isCorrect ? 'correct' : 'wrong',
    });
  };

  const handleAdvance = async () => {
    if (history.length >= TOTAL_QUESTIONS) {
      // Finish quiz & persist result (never altering resume score)
      const correctCount = history.filter(
        (h) => h.answer === h.question.correct_index,
      ).length;

      const strong: string[] = [];
      const weak: string[] = [];
      const testedOnly: Record<string, SkillLevelSummary> = {};
      for (const [skill, stats] of Object.entries(skillState)) {
        if (stats.total === 0) continue; // Never classify untested skills as weak or strong
        testedOnly[skill] = stats;
        if (stats.level === 'hard' || (stats.level === 'medium' && stats.correct / stats.total >= 0.7)) {
          strong.push(skill);
        } else {
          weak.push(skill);
        }
      }

      const answersMap: Record<string, number> = {};
      for (const h of history) {
        answersMap[String(h.question.id)] = h.answer;
      }

      const usedFallbackCount = history.filter((h) => h.question.source === 'fallback').length;
      const result: QuizResult = {
        score_pct: Math.round((correctCount / history.length) * 100),
        correct_count: correctCount,
        total: history.length,
        strong_topics: strong,
        weak_topics: weak,
        answers: answersMap,
        questions: history.map((h) => h.question),
        skill_levels: testedOnly,
        reported_question_ids: Array.from(sessionReported),
        used_fallback_count: usedFallbackCount,
        completed_at: new Date().toISOString(),
      };

      onQuizComplete(result);
      setInProgress(false);
      setCurrentQuestion(null);
      setSelectedChoice(null);
      setLastTransition(null);
      setNotice({
        type: 'success',
        message: 'Adaptive quiz complete and saved. Your resume score is unchanged; click Update Learning Plan to apply weak areas while keeping completed weeks.',
      });
      return;
    }

    await fetchNextQuestion(
      history.length + 1,
      history.map((h) => h.question),
      skillState,
    );
  };

  const handleReportInSession = (q: QuizQuestion) => {
    const key = questionReportKey(q);
    setSessionReported((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const wrongItems = useMemo(() => {
    if (!existing) return [];
    return existing.questions
      .map((q, idx) => ({ q, idx, chosen: existing.answers[String(q.id)] }))
      .filter(({ q, chosen }) => chosen !== q.correct_index);
  }, [existing]);

  const progressNumber = inProgress
    ? Math.min(TOTAL_QUESTIONS, history.length + (selectedChoice === null ? 1 : 0))
    : 0;

  return (
    <div className="space-y-6">
      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Start / Retake Header */}
      {!inProgress && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-[#0F1B3D]">
              Adaptive Skill Check ({targetRole})
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-xl">
              10 questions asked one at a time across 3 core skills: <strong>{quizSkills.join(', ')}</strong> (at least 3 questions per skill). Each starts at <strong>Easy</strong>, moves up after a correct answer, and moves down after a wrong answer or <strong>"I don't know"</strong>. Untested skills are marked <strong>Not tested</strong> and never change your resume score ({resume.score}/100).
            </p>
          </div>
          <button
            type="button"
            onClick={startAdaptiveQuiz}
            disabled={loadingNext}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {existing ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{existing ? 'Retake Adaptive Quiz' : 'Start Adaptive Quiz'}</span>
          </button>
        </section>
      )}

      {/* Active One-at-a-Time Quiz */}
      {inProgress && (
        <section className="space-y-4">
          {/* Progress header */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#0F1B3D] tabular-nums">
                Question {progressNumber} of {TOTAL_QUESTIONS}
              </span>
              <div className="flex items-center gap-2">
                {currentQuestion?.difficulty && (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${levelBadgeStyle(
                      currentQuestion.difficulty,
                    )}`}
                  >
                    {levelLabel(currentQuestion.difficulty)}
                  </span>
                )}
                {currentQuestion?.source === 'fallback' && (
                  <span className="text-[11px] text-slate-500">Built-in bank</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setInProgress(false);
                    setCurrentQuestion(null);
                    setSelectedChoice(null);
                    setLastTransition(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 ml-2"
                >
                  Exit
                </button>
              </div>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#6D28D9] transition-all duration-300"
                style={{ width: `${(history.length / TOTAL_QUESTIONS) * 100}%` }}
              />
            </div>
          </div>

          {/* Question Card */}
          {loadingNext ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-[#6D28D9]" />
              <p className="text-sm font-medium">Loading next adaptive question...</p>
            </div>
          ) : rateLimitWait ? (
            <div
              role="alert"
              className="bg-amber-50 rounded-2xl border border-amber-200 p-6 sm:p-8 flex flex-col items-center text-center gap-3"
            >
              <p className="text-sm font-semibold text-amber-950">Please wait a moment</p>
              <p className="text-xs text-amber-900 max-w-md leading-relaxed">
                {rateLimitWait.message} Your progress is saved and this does not count as a wrong answer.
              </p>
              <button
                type="button"
                onClick={() =>
                  fetchNextQuestion(
                    rateLimitWait.qNumber,
                    rateLimitWait.askedSoFar,
                    rateLimitWait.skillMap,
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#6D28D9] text-white text-xs font-semibold hover:bg-[#5B21B6] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : !currentQuestion ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-[#6D28D9]" />
              <p className="text-sm font-medium">Loading next adaptive question...</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#6D28D9]">{currentQuestion.topic}</p>
                <button
                  type="button"
                  onClick={() => handleReportInSession(currentQuestion)}
                  className={`inline-flex items-center gap-1 text-xs transition-colors ${
                    sessionReported.has(questionReportKey(currentQuestion))
                      ? 'text-amber-700 font-semibold'
                      : 'text-slate-400 hover:text-amber-700'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>
                    {sessionReported.has(questionReportKey(currentQuestion))
                      ? 'Reported'
                      : 'Report this question'}
                  </span>
                </button>
              </div>

              <h3 className="font-display text-base sm:text-lg font-semibold text-[#0F1B3D] leading-snug">
                {currentQuestion.question}
              </h3>

              <div className="grid grid-cols-1 gap-2.5">
                {currentQuestion.options.map((opt, optIdx) => {
                  const answered = selectedChoice !== null;
                  const isChosen = selectedChoice === optIdx;
                  const isRight = optIdx === currentQuestion.correct_index;

                  let cls = 'border-slate-200 hover:bg-slate-50 text-slate-700';
                  if (answered) {
                    if (isRight) {
                      cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-medium';
                    } else if (isChosen && !isRight) {
                      cls = 'border-rose-400 bg-rose-50 text-rose-950';
                    } else {
                      cls = 'border-slate-100 bg-slate-50/60 text-slate-400';
                    }
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={answered}
                      onClick={() => handleChoose(optIdx)}
                      className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors flex items-start gap-2.5 ${cls}`}
                    >
                      <span className="font-mono text-xs mt-0.5 opacity-70 shrink-0">
                        {String.fromCharCode(65 + optIdx)}.
                      </span>
                      <span className="flex-1">{opt}</span>
                      {answered && isRight && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      )}
                      {answered && isChosen && !isRight && (
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}

                {/* Explicit "I don't know" option */}
                <button
                  type="button"
                  disabled={selectedChoice !== null}
                  onClick={() => handleChoose(IDK_ANSWER)}
                  className={`text-left px-4 py-3 rounded-xl border border-dashed text-sm transition-colors flex items-center gap-2.5 ${
                    selectedChoice === IDK_ANSWER
                      ? 'border-amber-400 bg-amber-50 text-amber-950 font-medium'
                      : selectedChoice !== null
                        ? 'border-slate-200 text-slate-400'
                        : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>I don't know</span>
                </button>
              </div>

              {/* Instant Feedback & Adaptive Step */}
              {selectedChoice !== null && lastTransition && (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div
                    className={`rounded-xl p-3.5 text-xs space-y-1 border ${
                      lastTransition.outcome === 'correct'
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                        : lastTransition.outcome === 'idk'
                          ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                          : 'bg-rose-50/70 border-rose-200 text-rose-950'
                    }`}
                  >
                    <p className="font-semibold">
                      {lastTransition.outcome === 'correct'
                        ? 'Correct!'
                        : lastTransition.outcome === 'idk'
                          ? "Marked as I don't know — here is the explanation."
                          : 'Not quite.'}{' '}
                      <span className="font-normal">
                        ({lastTransition.skill}: {levelLabel(lastTransition.from)} →{' '}
                        <strong>{levelLabel(lastTransition.to)}</strong>)
                      </span>
                    </p>
                    <p className="leading-relaxed">{currentQuestion.explanation}</p>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAdvance}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1B3D] text-white text-sm font-semibold hover:bg-[#1E2E5C] transition-colors"
                    >
                      <span>
                        {history.length >= TOTAL_QUESTIONS ? 'Finish & View Summary' : 'Next Question'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Results Summary */}
      {existing && !inProgress && (
        <section className="space-y-5">
          <div className="bg-[#0F1B3D] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-violet-300 font-medium">
                Latest Adaptive Quiz Result
                {(existing.used_fallback_count ?? 0) > 0
                  ? ` · ${existing.used_fallback_count} from built-in bank`
                  : ''}
              </p>
              <p className="font-display text-4xl font-bold tabular-nums">
                {existing.score_pct}%{' '}
                <span className="text-base font-normal text-slate-300">
                  ({existing.correct_count}/{existing.total} correct)
                </span>
              </p>
              <p className="text-xs text-slate-300 pt-1">
                <strong className="text-emerald-300">Strong:</strong>{' '}
                {existing.strong_topics.join(', ') || '—'} ·{' '}
                <strong className="text-rose-300">Focus next:</strong>{' '}
                {existing.weak_topics.join(', ') || 'None'}
              </p>
            </div>
            <button
              type="button"
              disabled={updatingPlan}
              onClick={onUpdatePlanFromQuiz}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <span>{updatingPlan ? 'Updating Plan...' : 'Update Learning Plan'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Level Reached for Each Role Skill (Untested shown as "Not tested") */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
                Skill Levels ({targetRole})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Only tested skills are classified as strong or focus areas in your learning plan. Untested skills are shown as "Not tested".
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {allRoleSkills.map((skill) => {
                const stats = existing.skill_levels?.[skill];
                const isTested = Boolean(stats && stats.total > 0);
                return (
                  <div
                    key={skill}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-2 ${
                      isTested ? 'border-slate-200 bg-[#F8F9FC]/70' : 'border-dashed border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold truncate ${isTested ? 'text-[#0F1B3D]' : 'text-slate-500'}`}>
                        {skill}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {isTested && stats ? `${stats.correct} / ${stats.total} correct` : 'Not in this quiz'}
                      </p>
                    </div>
                    {isTested && stats ? (
                      <span
                        className={`px-2.5 py-1 rounded-md border text-xs font-semibold shrink-0 ${levelBadgeStyle(
                          stats.level,
                        )}`}
                      >
                        {levelLabel(stats.level)}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-500 shrink-0">
                        Not tested
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Wrong & "I don't know" Answers Review */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
                {showAllReview
                  ? `Full Answer Review (${existing.questions.length})`
                  : `Wrong & Skipped Answers (${wrongItems.length})`}
              </h3>
              <button
                type="button"
                onClick={() => setShowAllReview((p) => !p)}
                className="text-xs font-medium text-[#6D28D9] hover:underline"
              >
                {showAllReview ? 'Show wrong answers only' : 'Show all questions'}
              </button>
            </div>

            {!showAllReview && wrongItems.length === 0 ? (
              <p className="text-sm text-emerald-700">
                Perfect run — no wrong or skipped answers to review.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {(showAllReview
                  ? existing.questions.map((q, idx) => ({ q, idx, chosen: existing.answers[String(q.id)] }))
                  : wrongItems
                ).map(({ q, idx, chosen }) => {
                  const isRight = chosen === q.correct_index;
                  const isIdk = chosen === IDK_ANSWER;
                  const rKey = questionReportKey(q);
                  const reported = savedReportedSet.has(rKey);
                  return (
                    <div key={`${q.id}-${idx}`} className="py-4 first:pt-0 last:pb-0 flex items-start gap-2.5">
                      {isRight ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-1 shrink-0" />
                      ) : isIdk ? (
                        <HelpCircle className="w-4 h-4 text-amber-600 mt-1 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-600 mt-1 shrink-0" />
                      )}
                      <div className="flex-1 space-y-1.5 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="font-medium text-[#0F1B3D]">
                            {idx + 1}. {q.question}
                          </p>
                          <button
                            type="button"
                            onClick={() => onToggleReportQuestion(rKey)}
                            className={`inline-flex items-center gap-1 text-xs shrink-0 transition-colors ${
                              reported ? 'text-amber-700 font-semibold' : 'text-slate-400 hover:text-amber-700'
                            }`}
                          >
                            <Flag className="w-3.5 h-3.5" />
                            <span>{reported ? 'Reported' : 'Report this question'}</span>
                          </button>
                        </div>
                        <p className="text-xs text-slate-500">
                          {q.topic}
                          {q.difficulty ? ` · ${levelLabel(q.difficulty)}` : ''}
                          {q.source === 'fallback' ? ' · Built-in bank' : ''}
                        </p>
                        <p className="text-xs text-slate-600">
                          Your choice:{' '}
                          <strong
                            className={
                              isRight
                                ? 'text-emerald-700'
                                : isIdk
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                            }
                          >
                            {isIdk ? "I don't know" : (q.options[chosen] ?? 'Skipped')}
                          </strong>
                          {!isRight && (
                            <>
                              {' '}· Correct:{' '}
                              <strong className="text-emerald-700">{q.options[q.correct_index]}</strong>
                            </>
                          )}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">{q.explanation}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
