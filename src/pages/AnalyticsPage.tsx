import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { api } from '../services/api.ts';
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';

interface AnalyticsPayload {
  metrics: {
    resumeScore: number | null;
    avgAssessmentScore: number | null;
    assessmentsCompleted: number;
    roadmapCompletion: number;
    completedWeeks: number;
    totalWeeks: number;
    interviewsCompleted: number;
    avgInterviewScore: number | null;
    mentorMessages: number;
  };
  resumeHistory: Array<{ label: string; score: number; role: string }>;
  assessmentHistory: Array<{ label: string; score: number; role: string }>;
  interviewHistory: Array<{ label: string; score: number; type: string }>;
  topicPerformance: Array<{ topic: string; percentage: number; correct: number; total: number }>;
  roadmapBreakdown: {
    completed: number;
    inProgress: number;
    pending: number;
  };
  readinessComponents: Array<{ label: string; value: number; hasData: boolean }>;
}

const PIE_COLORS = ['#16A34A', '#6D28D9', '#CBD5E1'];

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  useEffect(() => {
    api
      .getDashboard()
      .then((res) => setData(res as unknown as AnalyticsPayload))
      .catch((err) =>
        setNotice({
          type: 'error',
          message: err instanceof Error ? err.message : 'Unable to load analytics data.',
        }),
      )
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-20 rounded-xl bg-slate-200/60 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-72 rounded-2xl bg-slate-200/60 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const m = data?.metrics;
  const roadmapPie = data
    ? [
        { name: 'Completed', value: data.roadmapBreakdown.completed },
        { name: 'In Progress', value: data.roadmapBreakdown.inProgress },
        { name: 'Pending', value: data.roadmapBreakdown.pending },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#0F1B3D]">Progress Analytics</h2>
        <p className="text-sm text-slate-600 mt-1">
          Every chart reflects real data recorded from your resume analyses, quizzes, roadmap tasks, and mock interviews.
        </p>
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Summary Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Latest Resume Score</p>
          <p className="font-display text-2xl font-bold text-[#0F1B3D] tabular-nums mt-1">
            {m?.resumeScore !== null && m?.resumeScore !== undefined ? `${m.resumeScore}/100` : '—'}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Quizzes Completed</p>
          <p className="font-display text-2xl font-bold text-[#0F1B3D] tabular-nums mt-1">
            {m?.assessmentsCompleted ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Roadmap Weeks Done</p>
          <p className="font-display text-2xl font-bold text-[#0F1B3D] tabular-nums mt-1">
            {m?.completedWeeks ?? 0} / {m?.totalWeeks ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Mentor Messages</p>
          <p className="font-display text-2xl font-bold text-[#0F1B3D] tabular-nums mt-1">
            {m?.mentorMessages ?? 0}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Resume Score History */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Resume Score History</h3>
          {data && data.resumeHistory.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.resumeHistory} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => [`${val ?? 0}/100`, 'Score']} />
                  <Line type="monotone" dataKey="score" stroke="#6D28D9" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-14 text-center">
              Analyze at least one resume to plot score progression.
            </p>
          )}
        </section>

        {/* Assessment Score History */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Assessment Performance Trend</h3>
          {data && data.assessmentHistory.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.assessmentHistory} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => [`${val ?? 0}%`, 'Quiz Score']} />
                  <Line type="monotone" dataKey="score" stroke="#0F1B3D" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-14 text-center">
              Complete a skill assessment to view score trends.
            </p>
          )}
        </section>

        {/* Topic Performance */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Skill Accuracy by Topic</h3>
          {data && data.topicPerformance.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.topicPerformance} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="topic" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip formatter={(val) => [`${val ?? 0}%`, 'Accuracy']} />
                  <Bar dataKey="percentage" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-14 text-center">
              Topic accuracy will populate after your first completed quiz.
            </p>
          )}
        </section>

        {/* Roadmap Completion */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Roadmap Completion</h3>
          {roadmapPie.length > 0 ? (
            <div className="h-64 w-full flex flex-col sm:flex-row items-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={roadmapPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={3}
                  >
                    {roadmapPie.map((_entry, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 text-xs text-slate-700 shrink-0 pr-4">
                {roadmapPie.map((item, i) => (
                  <div key={item.name} className="flex items-center gap-2 whitespace-nowrap">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                    />
                    <span>{item.name}:</span>
                    <strong className="font-mono tabular-nums">{item.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-14 text-center">
              Generate a learning roadmap to track weekly task completion.
            </p>
          )}
        </section>
      </div>

      {/* Mock Interview Trend */}
      {data && data.interviewHistory.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Mock Interview Scores</h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.interviewHistory} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip formatter={(val) => [`${val ?? 0}/100`, 'Interview Score']} />
                <Bar dataKey="score" fill="#6D28D9" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  );
}
