import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  ClipboardCheck,
  Map as MapIcon,
  Mic,
  ArrowRight,
  Compass,
  MessageSquareText,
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
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';

interface DashboardData {
  student: { name: string; targetRole: string; college: string; degree: string; branch: string };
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
  readinessComponents: Array<{ label: string; value: number; hasData: boolean }>;
  topicPerformance: Array<{ topic: string; percentage: number; correct: number; total: number }>;
  latestResumeSummary: {
    fileName: string;
    targetRole: string;
    score: number;
    matchedSkills: string[];
    missingSkills: string[];
    readiness: string | null;
  } | null;
  topRecommendations: Array<{
    id: number;
    role: string;
    matchScore: number;
    learningDifficulty: string;
  }>;
}

export function DashboardPage() {
  const { student } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getDashboard()
      .then((res) => {
        if (active) setData(res as unknown as DashboardData);
      })
      .catch((err) => {
        if (active)
          setNotice({
            type: 'error',
            message: err instanceof Error ? err.message : 'Unable to load dashboard summary.',
          });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 rounded-2xl bg-slate-200/60 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200/60 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-slate-200/60 animate-pulse" />
      </div>
    );
  }

  const m = data?.metrics;
  const firstName = (student?.name || data?.student.name || 'Student').split(' ')[0];
  const hasAnyChartData = data?.readinessComponents.some((c) => c.hasData);

  const checklist = [
    {
      label: 'Complete your student profile',
      done: Boolean(student?.college && student?.degree && student?.targetRole),
      to: '/profile',
      action: 'Update Profile',
    },
    {
      label: 'Upload & analyze your resume',
      done: m?.resumeScore !== null && m?.resumeScore !== undefined,
      to: '/resume',
      action: 'Analyze Resume',
    },
    {
      label: 'Complete a role skill assessment',
      done: (m?.assessmentsCompleted ?? 0) > 0,
      to: '/assessments',
      action: 'Take Quiz',
    },
    {
      label: 'Generate a weekly learning roadmap',
      done: (m?.totalWeeks ?? 0) > 0,
      to: '/roadmap',
      action: 'Build Roadmap',
    },
  ];

  return (
    <div className="space-y-6">
      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Welcome Banner */}
      <section className="rounded-2xl bg-[#0F1B3D] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-300">Student Career Overview</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Welcome back, {firstName}.
          </h2>
          <p className="text-sm text-slate-300 max-w-xl">
            {student?.targetRole
              ? `Preparing for ${student.targetRole}. Track your verified resume analysis, assessments, roadmap tasks, and interview readiness below.`
              : 'Set your target role in My Profile to unlock personalized resume checks, quizzes, and weekly plans.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/resume"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-medium hover:bg-[#5B21B6] transition-colors whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>Analyze Resume</span>
          </Link>
          <Link
            to="/mentor"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/15 transition-colors whitespace-nowrap"
          >
            <MessageSquareText className="w-4 h-4" />
            <span>Ask Mentor</span>
          </Link>
        </div>
      </section>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Resume Score</span>
            <FileText className="w-4 h-4 text-[#6D28D9]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#0F1B3D] tabular-nums">
            {m?.resumeScore !== null && m?.resumeScore !== undefined ? `${m.resumeScore} / 100` : 'Not analyzed'}
          </p>
          <p className="text-xs text-slate-500">
            {data?.latestResumeSummary?.readiness || 'Upload PDF or DOCX to evaluate'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Assessment Average</span>
            <ClipboardCheck className="w-4 h-4 text-[#6D28D9]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#0F1B3D] tabular-nums">
            {m?.avgAssessmentScore !== null && m?.avgAssessmentScore !== undefined
              ? `${m.avgAssessmentScore}%`
              : 'No quizzes yet'}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {m?.assessmentsCompleted ?? 0} completed assessments
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Roadmap Progress</span>
            <MapIcon className="w-4 h-4 text-[#6D28D9]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#0F1B3D] tabular-nums">
            {m?.totalWeeks ? `${m.roadmapCompletion}%` : 'No roadmap'}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {m?.totalWeeks ? `${m.completedWeeks} of ${m.totalWeeks} weeks completed` : 'Generate a 4–12 week plan'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Mock Interviews</span>
            <Mic className="w-4 h-4 text-[#6D28D9]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#0F1B3D] tabular-nums">
            {m?.avgInterviewScore !== null && m?.avgInterviewScore !== undefined
              ? `${m.avgInterviewScore} / 100`
              : 'No sessions'}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {m?.interviewsCompleted ?? 0} completed written sessions
          </p>
        </div>
      </section>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Readiness Chart */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">
                Career Readiness Breakdown
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Calculated strictly from your completed activities (0–100 scale).
              </p>
            </div>
            <Link to="/analytics" className="text-xs font-medium text-[#6D28D9] hover:underline whitespace-nowrap">
              Full analytics
            </Link>
          </div>

          {hasAnyChartData ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.readinessComponents ?? []} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val) => [`${val ?? 0} / 100`, 'Score']}
                    contentStyle={{ borderRadius: 10, borderColor: '#E2E8F0', fontSize: 12 }}
                  />
                  <Bar dataKey="value" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={52} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 rounded-xl bg-[#F8F9FC] border border-dashed border-slate-300 flex flex-col items-center justify-center text-center p-6 space-y-3">
              <p className="text-sm font-medium text-[#0F1B3D]">No recorded progress yet</p>
              <p className="text-xs text-slate-500 max-w-sm">
                Upload and analyze your resume or complete your first skill assessment to populate real readiness metrics.
              </p>
              <Link
                to="/resume"
                className="px-4 py-2 rounded-lg bg-[#0F1B3D] text-white text-xs font-medium hover:bg-[#1E2E5C]"
              >
                Upload First Resume
              </Link>
            </div>
          )}
        </section>

        {/* Next Recommended Actions */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">Action Checklist</h3>
            <p className="text-xs text-slate-500 mt-0.5">Recommended steps to build your profile.</p>
          </div>
          <div className="divide-y divide-slate-100">
            {checklist.map((item) => (
              <div key={item.label} className="py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-sm font-medium ${item.done ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                    {item.label}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">{item.done ? 'Completed' : 'Pending'}</p>
                </div>
                <Link
                  to={item.to}
                  className={`text-xs font-medium px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    item.done
                      ? 'text-slate-500 hover:bg-slate-100'
                      : 'text-[#6D28D9] bg-[#6D28D9]/8 hover:bg-[#6D28D9]/15'
                  }`}
                >
                  {item.done ? 'Review' : item.action}
                </Link>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom Summary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
              Latest Resume Gap Summary
            </h3>
            <Link to="/resume" className="text-xs font-medium text-[#6D28D9] hover:underline inline-flex items-center gap-1">
              <span>View report</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {data?.latestResumeSummary ? (
            <div className="space-y-3 text-sm">
              <p className="text-slate-600 text-xs">
                {data.latestResumeSummary.fileName} · {data.latestResumeSummary.targetRole} ·{' '}
                <strong className="text-[#0F1B3D] tabular-nums">{data.latestResumeSummary.score}/100</strong>
              </p>
              <div>
                <p className="text-xs font-medium text-emerald-700 mb-1">Matched skills</p>
                <p className="text-slate-700">
                  {data.latestResumeSummary.matchedSkills.length
                    ? data.latestResumeSummary.matchedSkills.join(' · ')
                    : 'None identified yet'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-rose-700 mb-1">Missing skills to prioritize</p>
                <p className="text-slate-700">
                  {data.latestResumeSummary.missingSkills.length
                    ? data.latestResumeSummary.missingSkills.join(' · ')
                    : 'No major gaps flagged'}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              No analyzed resume yet. Upload a PDF or DOCX resume to identify matched and missing role skills.
            </p>
          )}
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
              Top Recommended Roles
            </h3>
            <Link to="/careers" className="text-xs font-medium text-[#6D28D9] hover:underline inline-flex items-center gap-1">
              <Compass className="w-3.5 h-3.5" />
              <span>Explore roles</span>
            </Link>
          </div>
          {data?.topRecommendations && data.topRecommendations.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {data.topRecommendations.slice(0, 4).map((rec) => (
                <div key={rec.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{rec.role}</p>
                    <p className="text-xs text-slate-500">{rec.learningDifficulty}</p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#0F1B3D] tabular-nums">
                    {rec.matchScore}% match
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Generate career recommendations in Career Explorer once your profile, resume, or quiz results are saved.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
