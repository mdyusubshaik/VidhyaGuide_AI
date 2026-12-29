import { useEffect, useState } from 'react';
import { RefreshCw, CheckCircle2, Clock, Circle } from 'lucide-react';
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
import { TARGET_ROLES } from '../shared/constants.ts';
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';

interface RoadmapTask {
  id: number;
  week: number;
  topic: string;
  objectives: string[];
  description: string;
  exercises: string[];
  projectAssignment: string;
  resources: Array<{ title: string; type: string; description?: string }>;
  milestone: string;
  expectedOutcome: string;
  status: 'pending' | 'in_progress' | 'completed';
}

interface RoadmapRecord {
  id: number;
  targetRole: string;
  durationWeeks: number;
  summary: string;
  createdAt: string;
}

export function RoadmapPage() {
  const { student } = useAuth();
  const [targetRole, setTargetRole] = useState<string>(student?.targetRole || 'Full Stack Developer');
  const [durationPreset, setDurationPreset] = useState<string>('8');
  const [customWeeks, setCustomWeeks] = useState<number>(6);

  const [roadmap, setRoadmap] = useState<RoadmapRecord | null>(null);
  const [tasks, setTasks] = useState<RoadmapTask[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'in_progress' | 'completed'>('all');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  useEffect(() => {
    api
      .getRoadmap()
      .then((res) => {
        setRoadmap(res.roadmap);
        setTasks(res.tasks as unknown as RoadmapTask[]);
        if (res.roadmap?.targetRole) setTargetRole(res.roadmap.targetRole);
      })
      .catch((err) =>
        setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Unable to load roadmap.' }),
      )
      .finally(() => setLoading(false));
  }, []);

  const selectedWeeks =
    durationPreset === 'custom'
      ? Math.max(1, Math.min(24, customWeeks || 6))
      : Number(durationPreset);

  const handleGenerate = async () => {
    setNotice(null);
    setGenerating(true);
    try {
      const res = await api.generateRoadmap(targetRole, selectedWeeks);
      setRoadmap(res.roadmap);
      setTasks(res.tasks as unknown as RoadmapTask[]);
      setNotice({
        type: 'success',
        message: `Generated a ${selectedWeeks}-week learning roadmap for ${targetRole}.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to generate roadmap.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleUpdateStatus = async (taskId: number, status: 'pending' | 'in_progress' | 'completed') => {
    const prevTasks = tasks;
    setTasks((cur) => cur.map((t) => (t.id === taskId ? { ...t, status } : t)));
    try {
      await api.updateRoadmapTask(taskId, status);
    } catch (err) {
      setTasks(prevTasks);
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not save task status.',
      });
    }
  };

  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const inProgressCount = tasks.filter((t) => t.status === 'in_progress').length;
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const filteredTasks = filter === 'all' ? tasks : tasks.filter((t) => t.status === filter);
  const chartData = tasks.map((t) => ({
    week: `W${t.week}`,
    progress: t.status === 'completed' ? 100 : t.status === 'in_progress' ? 50 : 0,
  }));

  if (loading) {
    return <div className="h-64 rounded-2xl bg-slate-200/60 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#0F1B3D]">Learning Roadmap</h2>
        <p className="text-sm text-slate-600 mt-1">
          Generate a tailored weekly study plan prioritizing missing resume skills and weak assessment areas.
        </p>
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Generator Panel */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5 space-y-1.5">
            <label htmlFor="roadmap-role" className="block text-xs font-semibold text-slate-600">
              Target Role
            </label>
            <select
              id="roadmap-role"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30"
            >
              {TARGET_ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="roadmap-duration" className="block text-xs font-semibold text-slate-600">
              Duration
            </label>
            <select
              id="roadmap-duration"
              value={durationPreset}
              onChange={(e) => setDurationPreset(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30"
            >
              <option value="4">4 weeks</option>
              <option value="8">8 weeks</option>
              <option value="12">12 weeks</option>
              <option value="custom">Custom weeks</option>
            </select>
          </div>

          {durationPreset === 'custom' && (
            <div className="md:col-span-2 space-y-1.5">
              <label htmlFor="roadmap-custom" className="block text-xs font-semibold text-slate-600">
                Weeks (1–24)
              </label>
              <input
                id="roadmap-custom"
                type="number"
                min={1}
                max={24}
                value={customWeeks}
                onChange={(e) => setCustomWeeks(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm tabular-nums"
              />
            </div>
          )}

          <div className={durationPreset === 'custom' ? 'md:col-span-2' : 'md:col-span-4'}>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
              <span>{generating ? 'Building...' : roadmap ? 'Regenerate' : 'Generate Roadmap'}</span>
            </button>
          </div>
        </div>
      </section>

      {roadmap && tasks.length > 0 && (
        <>
          {/* Progress Overview */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-[#0F1B3D] text-white rounded-2xl p-6 space-y-4">
              <div>
                <p className="text-xs text-violet-300 font-medium">
                  {roadmap.targetRole} · {roadmap.durationWeeks} weeks
                </p>
                <p className="font-display text-4xl font-bold tabular-nums mt-2">{pct}% complete</p>
                <p className="text-xs text-slate-300 mt-1 tabular-nums">
                  {completedCount} completed · {inProgressCount} in progress · {tasks.length - completedCount - inProgressCount} pending
                </p>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full bg-violet-400 transition-all duration-300" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{roadmap.summary}</p>
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Weekly Completion Tracker</h3>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(val) => [`${val ?? 0}%`, 'Status']} />
                    <Bar dataKey="progress" fill="#4F46E5" radius={[5, 5, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Interactive Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
            {([
              { id: 'all', label: `All (${tasks.length})` },
              { id: 'pending', label: 'Pending' },
              { id: 'in_progress', label: 'In Progress' },
              { id: 'completed', label: 'Completed' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id ? 'bg-white text-[#0F1B3D] shadow-sm' : 'text-slate-600 hover:text-[#0F1B3D]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Weekly Cards */}
          <div className="space-y-4">
            {filteredTasks.map((task) => (
              <article key={task.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono text-xs text-[#6D28D9] font-medium">Week {task.week}</p>
                    <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">{task.topic}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">{task.description}</p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {([
                      { value: 'pending', label: 'Pending', icon: Circle },
                      { value: 'in_progress', label: 'Active', icon: Clock },
                      { value: 'completed', label: 'Done', icon: CheckCircle2 },
                    ] as const).map(({ value, label, icon: Icon }) => {
                      const active = task.status === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => handleUpdateStatus(task.id, value)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                            active
                              ? value === 'completed'
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : value === 'in_progress'
                                  ? 'bg-[#6D28D9] text-white border-[#6D28D9]'
                                  : 'bg-[#0F1B3D] text-white border-[#0F1B3D]'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pt-4 border-t border-slate-100 text-sm">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500">Learning Objectives</p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 text-xs leading-relaxed">
                      {task.objectives.map((o, i) => <li key={i}>{o}</li>)}
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500">Practical Exercises</p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 text-xs leading-relaxed">
                      {task.exercises.map((ex, i) => <li key={i}>{ex}</li>)}
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500">Weekly Project & Milestone</p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      <strong>Project:</strong> {task.projectAssignment}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      <strong>Milestone:</strong> {task.milestone}
                    </p>
                  </div>
                </div>

                {task.resources.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-500 mb-2">Recommended Resources</p>
                    <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-slate-700">
                      {task.resources.map((r, i) => (
                        <span key={i}>
                          <strong className="text-[#0F1B3D]">{r.title}</strong> ({r.type})
                          {r.description ? ` — ${r.description}` : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
