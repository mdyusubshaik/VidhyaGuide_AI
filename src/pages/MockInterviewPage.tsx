import { useEffect, useState } from 'react';
import { Play, Send, RotateCcw } from 'lucide-react';
import { api } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  TARGET_ROLES,
  INTERVIEW_TYPES,
  EXPERIENCE_LEVELS,
  DIFFICULTY_LEVELS,
} from '../shared/constants.ts';
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';

interface InterviewQuestion {
  id: number;
  topic: string;
  question: string;
  focus_points: string[];
}

interface AnswerEval {
  score: number;
  technical_correctness: number;
  relevance: number;
  completeness: number;
  clarity: number;
  strengths: string[];
  improvements: string[];
  suggested_better_answer: string;
}

interface FinalReport {
  summary: string;
  overall_strengths: string[];
  priority_improvements: string[];
  recommended_next_steps: string[];
}

interface HistoryRow {
  id: number;
  targetRole: string;
  interviewType: string;
  difficulty: string;
  overallScore: number | null;
  status: string;
  createdAt: string;
}

export function MockInterviewPage() {
  const { student } = useAuth();
  const [targetRole, setTargetRole] = useState<string>(student?.targetRole || 'Full Stack Developer');
  const [experienceLevel, setExperienceLevel] = useState<string>(EXPERIENCE_LEVELS[0]);
  const [interviewType, setInterviewType] = useState<string>(INTERVIEW_TYPES[0]);
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [totalQuestions, setTotalQuestions] = useState<number>(5);

  const [sessionId, setSessionId] = useState<number | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<InterviewQuestion | null>(null);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [activeTotal, setActiveTotal] = useState(5);
  const [answer, setAnswer] = useState('');
  const [lastEval, setLastEval] = useState<AnswerEval | null>(null);
  const [pendingNext, setPendingNext] = useState<InterviewQuestion | null>(null);
  const [completedReport, setCompletedReport] = useState<{
    overallScore: number;
    report: FinalReport;
    targetRole: string;
    interviewType: string;
  } | null>(null);

  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [starting, setStarting] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const loadHistory = async () => {
    try {
      const res = await api.getInterviewReport();
      setHistory(res.history as unknown as HistoryRow[]);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleStart = async () => {
    setNotice(null);
    setStarting(true);
    setLastEval(null);
    setPendingNext(null);
    setCompletedReport(null);
    setAnswer('');
    try {
      const res = await api.startInterview({
        targetRole,
        experienceLevel,
        interviewType,
        difficulty,
        totalQuestions,
      });
      setSessionId(res.session.id);
      setCurrentQuestion(res.currentQuestion);
      setQuestionIdx(0);
      setActiveTotal(res.session.totalQuestions);
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to start mock interview.',
      });
    } finally {
      setStarting(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!sessionId || !answer.trim()) return;
    setNotice(null);
    setEvaluating(true);
    try {
      const res = await api.submitInterviewAnswer(sessionId, answer);
      setLastEval(res.evaluation);
      setAnswer('');
      if (res.isCompleted && res.finalReport) {
        setCompletedReport({
          overallScore: res.overallScore ?? res.evaluation.score,
          report: res.finalReport,
          targetRole,
          interviewType,
        });
        setCurrentQuestion(null);
        setPendingNext(null);
        setSessionId(null);
        await loadHistory();
      } else {
        setPendingNext(res.nextQuestion);
        setQuestionIdx(res.currentQuestionIndex);
      }
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to evaluate your answer.',
      });
    } finally {
      setEvaluating(false);
    }
  };

  const handleAdvance = () => {
    setCurrentQuestion(pendingNext);
    setPendingNext(null);
    setLastEval(null);
  };

  const viewPastSession = async (id: number) => {
    setNotice(null);
    try {
      const res = await api.getInterviewReport(id);
      const rep = res.report as unknown as {
        overallScore: number | null;
        evaluationJson: FinalReport | null;
        targetRole: string;
        interviewType: string;
      } | null;
      if (rep && rep.evaluationJson) {
        setCompletedReport({
          overallScore: rep.overallScore ?? 0,
          report: rep.evaluationJson,
          targetRole: rep.targetRole,
          interviewType: rep.interviewType,
        });
        setSessionId(null);
        setCurrentQuestion(null);
      }
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to load interview report.',
      });
    }
  };

  const inSession = Boolean(sessionId && currentQuestion);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#0F1B3D]">Mock Interview</h2>
        <p className="text-sm text-slate-600 mt-1">
          Practice structured written interviews one question at a time. Evaluations grade technical correctness, relevance, completeness, and written clarity (no voice/audio evaluation).
        </p>
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Session Setup */}
      {!inSession && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="space-y-1.5 lg:col-span-2">
              <label htmlFor="int-role" className="block text-xs font-semibold text-slate-600">
                Job Role
              </label>
              <select
                id="int-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                {TARGET_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="int-exp" className="block text-xs font-semibold text-slate-600">
                Experience
              </label>
              <select
                id="int-exp"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                {EXPERIENCE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="int-type" className="block text-xs font-semibold text-slate-600">
                Interview Type
              </label>
              <select
                id="int-type"
                value={interviewType}
                onChange={(e) => setInterviewType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                {INTERVIEW_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="int-diff" className="block text-xs font-semibold text-slate-600">
                Difficulty
              </label>
              <select
                id="int-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              >
                {DIFFICULTY_LEVELS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-3 text-sm text-slate-600">
              <label htmlFor="int-count" className="text-xs font-semibold">Questions:</label>
              <input
                id="int-count"
                type="number"
                min={3}
                max={8}
                value={totalQuestions}
                onChange={(e) => setTotalQuestions(Math.max(3, Math.min(8, Number(e.target.value) || 5)))}
                className="w-16 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
              />
            </div>

            <button
              type="button"
              onClick={handleStart}
              disabled={starting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>{starting ? 'Preparing questions...' : 'Start Mock Interview'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Active Question */}
      {inSession && currentQuestion && (
        <section className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{interviewType} · {currentQuestion.topic}</span>
              <span className="font-mono tabular-nums">
                Question {Math.min(activeTotal, pendingNext ? questionIdx : questionIdx + 1)} of {activeTotal}
              </span>
            </div>
            <h3 className="font-display text-xl font-semibold text-[#0F1B3D] leading-snug">
              {currentQuestion.question}
            </h3>

            {!lastEval ? (
              <div className="space-y-3 pt-2">
                <textarea
                  rows={6}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Write a clear, structured answer explaining your reasoning and examples..."
                  className="w-full rounded-xl border border-slate-300 p-4 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30 focus:border-[#6D28D9]"
                />
                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSessionId(null);
                      setCurrentQuestion(null);
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    Exit Session
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitAnswer}
                    disabled={answer.trim().length < 5 || evaluating}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1B3D] text-white text-sm font-semibold hover:bg-[#1E2E5C] disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{evaluating ? 'Evaluating...' : 'Submit Answer'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5 pt-4 border-t border-slate-100">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="rounded-xl bg-[#0F1B3D] text-white p-3.5 text-center">
                    <p className="text-[11px] text-violet-200">Total</p>
                    <p className="font-mono text-xl font-bold tabular-nums">{lastEval.score}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F9FC] border border-slate-200 p-3.5 text-center">
                    <p className="text-[11px] text-slate-500">Technical</p>
                    <p className="font-mono text-lg font-semibold text-[#0F1B3D] tabular-nums">{lastEval.technical_correctness}/25</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F9FC] border border-slate-200 p-3.5 text-center">
                    <p className="text-[11px] text-slate-500">Relevance</p>
                    <p className="font-mono text-lg font-semibold text-[#0F1B3D] tabular-nums">{lastEval.relevance}/25</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F9FC] border border-slate-200 p-3.5 text-center">
                    <p className="text-[11px] text-slate-500">Completeness</p>
                    <p className="font-mono text-lg font-semibold text-[#0F1B3D] tabular-nums">{lastEval.completeness}/25</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F9FC] border border-slate-200 p-3.5 text-center">
                    <p className="text-[11px] text-slate-500">Clarity</p>
                    <p className="font-mono text-lg font-semibold text-[#0F1B3D] tabular-nums">{lastEval.clarity}/25</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700 mb-1">Strengths</p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 text-xs">
                      {lastEval.strengths.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-amber-700 mb-1">Improvements</p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 text-xs">
                      {lastEval.improvements.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                </div>

                <div className="rounded-xl bg-[#F8F9FC] border border-slate-200 p-4 space-y-1">
                  <p className="text-xs font-semibold text-slate-500">Stronger Example Answer</p>
                  <p className="text-sm text-slate-700 leading-relaxed">{lastEval.suggested_better_answer}</p>
                </div>

                {pendingNext && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAdvance}
                      className="px-5 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6]"
                    >
                      Next Question
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Final Report */}
      {completedReport && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <p className="text-xs font-medium text-[#6D28D9]">Final Written Interview Report</p>
              <h3 className="font-display text-xl font-bold text-[#0F1B3D] mt-1">
                {completedReport.targetRole} · {completedReport.interviewType}
              </h3>
            </div>
            <div className="text-right">
              <p className="font-display text-3xl font-bold text-[#0F1B3D] tabular-nums">
                {completedReport.overallScore} / 100
              </p>
              <button
                type="button"
                onClick={() => setCompletedReport(null)}
                className="inline-flex items-center gap-1 text-xs text-[#6D28D9] hover:underline mt-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Close report</span>
              </button>
            </div>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">{completedReport.report.summary}</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm">
            <div>
              <p className="text-xs font-semibold text-emerald-700 mb-1.5">Overall Strengths</p>
              <ul className="list-disc pl-4 space-y-1 text-slate-700 text-xs">
                {completedReport.report.overall_strengths.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold text-amber-700 mb-1.5">Priority Improvements</p>
              <ul className="list-disc pl-4 space-y-1 text-slate-700 text-xs">
                {completedReport.report.priority_improvements.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#0F1B3D] mb-1.5">Recommended Next Steps</p>
              <ul className="list-disc pl-4 space-y-1 text-slate-700 text-xs">
                {completedReport.report.recommended_next_steps.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* History */}
      {history.length > 0 && !inSession && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Interview Session History</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 pr-4 font-medium">Role</th>
                  <th className="py-2 pr-4 font-medium">Type</th>
                  <th className="py-2 pr-4 font-medium">Difficulty</th>
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 pr-4 font-medium text-right">Score</th>
                  <th className="py-2 font-medium text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 pr-4 font-medium text-slate-800">{h.targetRole}</td>
                    <td className="py-3 pr-4 text-slate-600">{h.interviewType}</td>
                    <td className="py-3 pr-4 text-slate-600">{h.difficulty}</td>
                    <td className="py-3 pr-4 text-slate-500 tabular-nums">
                      {new Date(h.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-semibold text-[#0F1B3D] tabular-nums">
                      {h.overallScore !== null ? `${h.overallScore}/100` : 'In progress'}
                    </td>
                    <td className="py-3 text-right">
                      {h.status === 'completed' ? (
                        <button
                          type="button"
                          onClick={() => viewPastSession(h.id)}
                          className="text-xs font-medium text-[#6D28D9] hover:underline"
                        >
                          View
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
