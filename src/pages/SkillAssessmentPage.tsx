import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { api } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { TARGET_ROLES, DIFFICULTY_LEVELS } from '../shared/constants.ts';
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';

interface ActiveQuestion {
  id: number;
  category: string;
  difficulty: string;
  question: string;
  options: string[];
  skill_tag: string;
}

interface EvaluatedResults {
  score: number;
  correct_count: number;
  total_questions: number;
  strong_skills: string[];
  weak_skills: string[];
  topic_breakdown: Array<{ category: string; correct: number; total: number; percentage: number }>;
  questions: Array<{
    id: number;
    category: string;
    question: string;
    options: string[];
    selected_index: number | null;
    correct_index: number;
    is_correct: boolean;
    explanation: string;
    skill_tag: string;
  }>;
}

interface HistoryItem {
  id: number;
  targetRole: string;
  difficulty: string;
  questionCount: number;
  score: number;
  correctCount: number;
  resultsJson: EvaluatedResults;
  completedAt: string;
}

export function SkillAssessmentPage() {
  const { student } = useAuth();
  const [targetRole, setTargetRole] = useState<string>(student?.targetRole || 'Full Stack Developer');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [questionCount, setQuestionCount] = useState<number>(8);

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [assessmentId, setAssessmentId] = useState<number | null>(null);
  const [questions, setQuestions] = useState<ActiveQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [results, setResults] = useState<EvaluatedResults | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const loadHistory = async () => {
    try {
      const res = await api.getAssessmentResults();
      setHistory(res.results as unknown as HistoryItem[]);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleStart = async () => {
    setNotice(null);
    setGenerating(true);
    setResults(null);
    setAnswers({});
    try {
      const res = await api.generateAssessment({ targetRole, difficulty, questionCount });
      setAssessmentId(res.assessmentId);
      setQuestions(res.questions);
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to generate assessment.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async () => {
    if (!assessmentId) return;
    if (Object.keys(answers).length < questions.length) {
      setNotice({
        type: 'error',
        message: `Please answer all ${questions.length} questions before submitting.`,
      });
      return;
    }
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await api.submitAssessment(assessmentId, answers);
      setResults(res.results as unknown as EvaluatedResults);
      setQuestions([]);
      setAssessmentId(null);
      await loadHistory();
      setNotice({ type: 'success', message: 'Assessment evaluated and saved to your profile.' });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to submit assessment.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const answeredCount = Object.keys(answers).length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#0F1B3D]">Skill Assessment</h2>
        <p className="text-sm text-slate-600 mt-1">
          Verify your knowledge across programming fundamentals, concepts, frameworks, and databases.
        </p>
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Generator Setup */}
      {questions.length === 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="quiz-role" className="block text-xs font-semibold text-slate-600">
                Target Career Role
              </label>
              <select
                id="quiz-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30"
              >
                {TARGET_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="quiz-difficulty" className="block text-xs font-semibold text-slate-600">
                Difficulty Level
              </label>
              <select
                id="quiz-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30"
              >
                {DIFFICULTY_LEVELS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="quiz-count" className="block text-xs font-semibold text-slate-600">
                Number of Questions (5–15)
              </label>
              <input
                id="quiz-count"
                type="number"
                min={5}
                max={15}
                value={questionCount}
                onChange={(e) => setQuestionCount(Math.max(5, Math.min(15, Number(e.target.value) || 5)))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              Verified quiz scores directly inform Career Explorer matches and your AI Mentor.
            </p>
            <button
              type="button"
              onClick={handleStart}
              disabled={generating}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 transition-colors"
            >
              <Play className="w-4 h-4" />
              <span>{generating ? 'Generating quiz...' : 'Start Assessment'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Active Quiz */}
      {questions.length > 0 && (
        <section className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#0F1B3D]">
              {targetRole} · {difficulty}
            </p>
            <p className="text-xs font-mono text-slate-600 tabular-nums">
              Answered {answeredCount} / {questions.length}
            </p>
          </div>

          <div className="space-y-4">
            {questions.map((q, idx) => (
              <div key={q.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-500">
                    Question {idx + 1} · {q.category} · {q.skill_tag}
                  </p>
                  <h3 className="font-display text-base font-semibold text-[#0F1B3D] leading-snug">
                    {q.question}
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[String(q.id)] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [String(q.id)]: optIdx }))}
                        className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors ${
                          selected
                            ? 'border-[#6D28D9] bg-[#6D28D9]/8 text-[#0F1B3D] font-medium'
                            : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="font-mono text-xs mr-2.5 opacity-70">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                setQuestions([]);
                setAssessmentId(null);
              }}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50"
            >
              Cancel Quiz
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="px-6 py-2.5 rounded-lg bg-[#0F1B3D] text-white text-sm font-semibold hover:bg-[#1E2E5C] disabled:opacity-60"
            >
              {submitting ? 'Evaluating...' : 'Submit Assessment'}
            </button>
          </div>
        </section>
      )}

      {/* Results View */}
      {results && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-[#0F1B3D] text-white rounded-2xl p-6 space-y-4">
              <p className="text-xs text-violet-300 font-medium">Assessment Result</p>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-5xl font-bold tabular-nums">{results.score}%</span>
              </div>
              <p className="text-sm text-slate-300 tabular-nums">
                {results.correct_count} of {results.total_questions} questions correct
              </p>
              <div className="pt-3 border-t border-white/15 space-y-2 text-xs">
                <p>
                  <strong className="text-emerald-300">Verified strengths:</strong>{' '}
                  {results.strong_skills.join(', ') || 'None above 70% yet'}
                </p>
                <p>
                  <strong className="text-rose-300">Focus areas:</strong>{' '}
                  {results.weak_skills.join(', ') || 'None flagged'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResults(null)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-200 hover:text-white pt-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Take another assessment</span>
              </button>
            </div>

            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
                Topic-Wise Performance
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={results.topic_breakdown} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(val) => [`${val ?? 0}%`, 'Accuracy']} />
                    <Bar dataKey="percentage" fill="#6D28D9" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Answer Explanations</h3>
            <div className="divide-y divide-slate-100">
              {results.questions.map((q, idx) => (
                <div key={q.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-start gap-2.5">
                    {q.is_correct ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-1 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 mt-1 shrink-0" />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-[#0F1B3D]">
                        {idx + 1}. {q.question}
                      </p>
                      <p className="text-xs text-slate-600">
                        Your answer:{' '}
                        <strong className={q.is_correct ? 'text-emerald-700' : 'text-rose-700'}>
                          {q.selected_index !== null ? q.options[q.selected_index] : 'Skipped'}
                        </strong>
                        {!q.is_correct && (
                          <>
                            {' '}· Correct: <strong className="text-emerald-700">{q.options[q.correct_index]}</strong>
                          </>
                        )}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">{q.explanation}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Assessment History */}
      {history.length > 0 && questions.length === 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Completed Assessment History</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 pr-4 font-medium">Role</th>
                  <th className="py-2 pr-4 font-medium">Difficulty</th>
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 pr-4 font-medium text-right">Score</th>
                  <th className="py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 pr-4 font-medium text-slate-800">{item.targetRole}</td>
                    <td className="py-3 pr-4 text-slate-600">{item.difficulty}</td>
                    <td className="py-3 pr-4 text-slate-500 tabular-nums">
                      {new Date(item.completedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-semibold text-[#0F1B3D] tabular-nums">
                      {item.score}% ({item.correctCount}/{item.questionCount})
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setResults(item.resultsJson)}
                        className="text-xs font-medium text-[#6D28D9] hover:underline"
                      >
                        Review
                      </button>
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
