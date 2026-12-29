import { useEffect, useState } from 'react';
import {
  RefreshCw,
  CheckSquare,
  Square,
  ExternalLink,
  Search,
  CalendarClock,
  FolderGit2,
  Info,
  Clock,
} from 'lucide-react';
import type { ResumeRow, RoadmapRow } from '../../shared/vgTypes.ts';
import { matchTrustedResources } from '../../services/vgResources.ts';
import { PlanListSkeleton } from '../ui/Skeleton.tsx';

interface PlanTabProps {
  resume: ResumeRow;
  roadmap: RoadmapRow[];
  onToggleDone: (roadmapId: string) => void;
  onRegenerate: (weeksCount: number, weeklyHours: number) => Promise<void>;
  onReschedule: (currentWeek: number) => void;
  updating: boolean;
}

export function PlanTab({
  resume,
  roadmap,
  onToggleDone,
  onRegenerate,
  onReschedule,
  updating,
}: PlanTabProps) {
  const [weeksCount, setWeeksCount] = useState(Math.max(4, Math.min(12, roadmap.length || 6)));
  const [weeklyHours, setWeeklyHours] = useState(resume.weekly_study_hours || 8);

  const maxWeek = roadmap.reduce((m, r) => Math.max(m, r.week), roadmap.length || 1);
  const firstPendingWeek =
    [...roadmap].sort((a, b) => a.week - b.week).find((r) => r.status !== 'done')?.week ?? 1;
  const planWeekSignature = roadmap.map((r) => `${r.week}:${r.status}`).join('|');
  const [currentWeekChoice, setCurrentWeekChoice] = useState<number>(Math.max(1, firstPendingWeek));

  useEffect(() => {
    setCurrentWeekChoice(Math.max(1, firstPendingWeek));
  }, [planWeekSignature, firstPendingWeek]);

  const doneCount = roadmap.filter((r) => r.status === 'done').length;
  const pendingCount = roadmap.length - doneCount;
  const pct = roadmap.length > 0 ? Math.round((doneCount / roadmap.length) * 100) : 0;

  const safeHours = Math.max(1, Math.min(60, Number(weeklyHours) || 8));

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-[#0F1B3D]">
              Week-by-Week Learning Plan · {resume.analysis_json.target_role}
            </h2>
            <p className="text-xs text-slate-600 tabular-nums">
              Paced for ~{resume.weekly_study_hours || 8} hrs/week · {doneCount} of {roadmap.length} weeks marked done ({pct}%)
              {resume.quiz_result && resume.quiz_result.weak_topics.length > 0
                ? ` · Prioritizes tested focus areas: ${resume.quiz_result.weak_topics.join(', ')}`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-[#F8F9FC] border border-slate-200 rounded-lg px-2.5 py-1.5">
              <Clock className="w-3.5 h-3.5 text-[#6D28D9]" />
              <input
                aria-label="Weekly study hours"
                type="number"
                min={1}
                max={60}
                value={weeklyHours}
                onChange={(e) => setWeeklyHours(Number(e.target.value))}
                className="w-12 bg-transparent text-sm font-mono font-semibold text-[#0F1B3D] tabular-nums focus:outline-none text-center"
              />
              <span className="text-slate-500">hrs/wk</span>
            </label>

            <select
              aria-label="Roadmap weeks"
              value={weeksCount}
              onChange={(e) => setWeeksCount(Number(e.target.value))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums bg-white"
            >
              <option value={4}>4 weeks</option>
              <option value={6}>6 weeks</option>
              <option value={8}>8 weeks</option>
              <option value={12}>12 weeks</option>
            </select>

            <button
              type="button"
              disabled={updating}
              onClick={() => onRegenerate(weeksCount, safeHours)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${updating ? 'animate-spin' : ''}`} />
              <span>
                {updating
                  ? 'Building plan...'
                  : doneCount > 0
                    ? 'Rebuild Pending Weeks'
                    : 'Regenerate Plan'}
              </span>
            </button>
          </div>
        </div>

        {/* Reschedule Missed Weeks */}
        {pendingCount > 0 && (
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-slate-600">
              <CalendarClock className="w-4 h-4 text-[#0F1B3D] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0F1B3D]">Reschedule missed weeks</p>
                <p className="text-slate-500">
                  Pick the week you are on now. Unfinished weeks move forward and completed weeks stay unchanged.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="reschedule-week-select" className="text-xs text-slate-600 whitespace-nowrap">
                I am on:
              </label>
              <select
                id="reschedule-week-select"
                value={currentWeekChoice}
                onChange={(e) => setCurrentWeekChoice(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium tabular-nums"
              >
                {Array.from({ length: maxWeek + 3 }, (_, i) => i + 1).map((w) => (
                  <option key={w} value={w}>
                    Week {w}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={updating}
                onClick={() => onReschedule(currentWeekChoice)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0F1B3D] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Reschedule</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Progress Bar */}
      <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
        <div className="h-full bg-[#6D28D9] transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>

      {/* Week Cards / Loading Skeleton / Empty State */}
      {updating ? (
        <PlanListSkeleton count={Math.min(4, roadmap.length || 3)} />
      ) : roadmap.length === 0 ? (
        <section className="vg-card p-8 text-center space-y-3">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No study plan created yet
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-[46ch] mx-auto">
            Pick your weekly study hours and number of weeks above, then build your personalized
            week-by-week plan.
          </p>
          <button
            type="button"
            disabled={updating}
            onClick={() => onRegenerate(weeksCount, safeHours)}
            className="vg-btn-primary min-h-[40px]"
          >
            Create study plan
          </button>
        </section>
      ) : (
      <div className="space-y-4">
        {roadmap.map((row) => {
          const isDone = row.status === 'done';
          // Resolve trusted resources strictly from the fixed allowlist in code (works for older saved plans too)
          const resolvedResources =
            row.resources !== undefined || row.search_phrase !== undefined
              ? { resources: row.resources ?? [], search_phrase: row.search_phrase }
              : matchTrustedResources(row.topic, 2);

          return (
            <article
              key={row.id}
              className={`bg-white rounded-2xl border p-5 sm:p-6 transition-colors ${
                isDone ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onToggleDone(row.id)}
                    aria-label={isDone ? `Mark week ${row.week} pending` : `Mark week ${row.week} done`}
                    className="mt-0.5 text-[#0F1B3D] hover:text-[#6D28D9] shrink-0"
                  >
                    {isDone ? (
                      <CheckSquare className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400" />
                    )}
                  </button>

                  <div className="space-y-3 min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="font-mono text-xs font-semibold text-[#6D28D9]">
                        Week {row.week}
                      </span>
                      <h3
                        className={`font-display text-base font-semibold ${
                          isDone ? 'text-slate-500 line-through' : 'text-[#0F1B3D]'
                        }`}
                      >
                        {row.topic}
                      </h3>
                      <span className="text-xs text-slate-500 tabular-nums">
                        ~{row.estimated_hours} hrs
                      </span>
                    </div>

                    {/* Why this week is included */}
                    {row.why_included && (
                      <p className="text-xs text-slate-600 flex items-start gap-1.5 leading-relaxed">
                        <Info className="w-3.5 h-3.5 text-[#6D28D9] shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-[#0F1B3D]">Why included:</strong> {row.why_included}
                        </span>
                      </p>
                    )}

                    {/* Tasks */}
                    {row.tasks.length > 0 && (
                      <ul className="list-disc pl-4 space-y-1 text-sm text-slate-700">
                        {row.tasks.map((t, idx) => (
                          <li key={idx}>{t}</li>
                        ))}
                      </ul>
                    )}

                    {/* Mini Project & Milestone */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-xl bg-[#F8F9FC] border border-slate-100 p-3 space-y-1">
                        <p className="text-[11px] font-semibold text-[#6D28D9] uppercase tracking-wide flex items-center gap-1.5">
                          <FolderGit2 className="w-3.5 h-3.5" />
                          <span>Mini project</span>
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {row.mini_project || `Build a small practice demo focused on ${row.topic}.`}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#F8F9FC] border border-slate-100 p-3 space-y-1">
                        <p className="text-[11px] font-semibold text-[#0F1B3D] uppercase tracking-wide">
                          Milestone
                        </p>
                        <p className="text-xs text-slate-700 leading-relaxed">{row.milestone}</p>
                      </div>
                    </div>

                    {/* Trusted Free Resources OR Search Phrase */}
                    <div className="pt-1 space-y-1.5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Free learning resources
                      </p>
                      {resolvedResources.resources.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {resolvedResources.resources
                            .filter((res) => /^https?:\/\//i.test(res.url.trim()))
                            .map((res) => (
                            <a
                              key={res.url}
                              href={res.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#6D28D9] hover:text-[#6D28D9] text-xs font-medium text-[#0F1B3D] transition-colors"
                            >
                              <span>{res.title}</span>
                              <span className="text-slate-400 font-normal">· {res.provider}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <p className="inline-flex items-center gap-1.5 text-xs text-slate-600 bg-[#F8F9FC] rounded-lg px-3 py-1.5 border border-slate-200/80">
                          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>
                            Search phrase:{' '}
                            <strong className="font-mono text-[#0F1B3D]">
                              {resolvedResources.search_phrase || `${row.topic} official free documentation`}
                            </strong>
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <span
                  className={`text-xs font-medium shrink-0 ${
                    isDone ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {isDone ? 'Done' : 'Pending'}
                </span>
              </div>
            </article>
          );
        })}
      </div>
      )}
    </div>
  );
}
