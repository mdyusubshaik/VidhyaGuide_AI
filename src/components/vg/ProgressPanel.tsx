import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
} from 'lucide-react';
import type { ResumeRow, VgRole } from '../../shared/vgTypes.ts';

interface ProgressPanelProps {
  history: ResumeRow[];
  activeResumeId: string;
  onDeleteResume: (resumeId: string) => void;
  onClearHistory: () => void;
  isDark?: boolean;
}

const ROLE_COLORS: Record<VgRole, string> = {
  Frontend: '#2563EB',
  Backend: '#0F766E',
  'Full Stack': '#6D28D9',
  'Data Analyst': '#D97706',
  'ML Engineer': '#E11D48',
};

const ROLE_COLORS_DARK: Record<VgRole, string> = {
  Frontend: '#60A5FA',
  Backend: '#2DD4BF',
  'Full Stack': '#A78BFA',
  'Data Analyst': '#FBBF24',
  'ML Engineer': '#FB7185',
};

function formatDateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Saved';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown date';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function DeltaBadge({ delta }: { delta: number }) {
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-xs font-semibold text-emerald-700 tabular-nums">
        <ArrowUpRight className="w-3.5 h-3.5" />+{delta}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-xs font-semibold text-rose-700 tabular-nums">
        <ArrowDownRight className="w-3.5 h-3.5" />
        {delta}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 font-mono text-xs text-slate-500 tabular-nums">
      <Minus className="w-3 h-3" />0
    </span>
  );
}

export function ProgressPanel({
  history,
  activeResumeId,
  onDeleteResume,
  onClearHistory,
  isDark = false,
}: ProgressPanelProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const rolePalette = isDark ? ROLE_COLORS_DARK : ROLE_COLORS;

  const sortedHistory = useMemo(() => {
    return [...history].sort((a, b) => {
      const ta = Date.parse(a.analyzed_at || '') || 0;
      const tb = Date.parse(b.analyzed_at || '') || 0;
      return ta - tb;
    });
  }, [history]);

  // Distinct target roles present in history
  const rolesInHistory = useMemo(() => {
    const set = new Set<VgRole>();
    for (const r of sortedHistory) {
      if (r.analysis_json?.target_role) {
        set.add(r.analysis_json.target_role);
      }
    }
    return Array.from(set);
  }, [sortedHistory]);

  // Roles with at least 2 uploads (eligible for side-by-side comparison)
  const comparableRoles = useMemo(() => {
    const counts = new Map<VgRole, number>();
    for (const r of sortedHistory) {
      const role = r.analysis_json?.target_role;
      if (!role) continue;
      counts.set(role, (counts.get(role) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([, count]) => count >= 2)
      .map(([role]) => role);
  }, [sortedHistory]);

  const [selectedRole, setSelectedRole] = useState<VgRole | null>(null);
  const activeCompareRole: VgRole | null = useMemo(() => {
    if (selectedRole && comparableRoles.includes(selectedRole)) return selectedRole;
    const latestRole = sortedHistory[sortedHistory.length - 1]?.analysis_json?.target_role;
    if (latestRole && comparableRoles.includes(latestRole)) return latestRole;
    return comparableRoles[0] ?? null;
  }, [selectedRole, comparableRoles, sortedHistory]);

  // Build chart data points (one point per upload, separate key per target role)
  const chartData = useMemo(() => {
    return sortedHistory.map((item, idx) => {
      const role = item.analysis_json?.target_role;
      const point: Record<string, string | number> = {
        label: `#${idx + 1} · ${formatDateLabel(item.analyzed_at)}`,
        file: item.file_name || 'Resume',
        dateFull: formatDateTime(item.analyzed_at),
      };
      if (role) {
        point[role] = item.score;
      }
      return point;
    });
  }, [sortedHistory]);

  // Latest two uploads for the selected target role
  const comparison = useMemo(() => {
    if (!activeCompareRole) return null;
    const roleUploads = sortedHistory.filter(
      (r) => r.analysis_json?.target_role === activeCompareRole,
    );
    if (roleUploads.length < 2) return null;
    const prev = roleUploads[roleUploads.length - 2];
    const curr = roleUploads[roleUploads.length - 1];

    const prevSkills = new Set(prev.analysis_json?.matched_skills ?? []);
    const currSkills = new Set(curr.analysis_json?.matched_skills ?? []);
    const gained = (curr.analysis_json?.matched_skills ?? []).filter((s) => !prevSkills.has(s));
    const removed = (prev.analysis_json?.matched_skills ?? []).filter((s) => !currSkills.has(s));

    const pb = prev.breakdown;
    const cb = curr.breakdown;

    const rows = [
      {
        label: 'Total score',
        prev: pb?.total ?? prev.score,
        curr: cb?.total ?? curr.score,
        max: 100,
      },
      {
        label: 'Role skills',
        prev: pb?.role_skills?.score ?? 0,
        curr: cb?.role_skills?.score ?? 0,
        max: 60,
      },
      {
        label: 'Projects & experience',
        prev: pb?.projects_and_experience?.score ?? 0,
        curr: cb?.projects_and_experience?.score ?? 0,
        max: 20,
      },
      {
        label: 'Education',
        prev: pb?.education?.score ?? 0,
        curr: cb?.education?.score ?? 0,
        max: 10,
      },
      {
        label: 'Contact email',
        prev: pb?.contact_email?.score ?? 0,
        curr: cb?.contact_email?.score ?? 0,
        max: 5,
      },
      {
        label: 'GitHub / LinkedIn link',
        prev: pb?.profile_link?.score ?? 0,
        curr: cb?.profile_link?.score ?? 0,
        max: 5,
      },
    ];

    return { prev, curr, gained, removed, rows };
  }, [activeCompareRole, sortedHistory]);

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#0F1B3D] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#6D28D9]" />
            <span>Progress Tracking ({sortedHistory.length} saved upload{sortedHistory.length === 1 ? '' : 's'})</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Every resume upload is saved in this browser with its date, target role, score, and
            breakdown.
          </p>
        </div>

        {sortedHistory.length > 0 && (
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <>
                <span className="text-xs text-rose-800 font-medium">Clear all history?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    setConfirmDeleteId(null);
                    onClearHistory();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:text-rose-700 hover:border-rose-300 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear all history</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Score Over Time Chart (separate line per target role) */}
      <div className="rounded-xl border border-slate-200 bg-[#F8F9FC]/60 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#0F1B3D]">Score over time by target role</p>
          {sortedHistory.length < 2 && (
            <span className="text-[11px] text-slate-500">
              Upload another resume to see trends and a role comparison
            </span>
          )}
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#334155' : '#E2E8F0'} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: isDark ? '#CBD5E1' : '#475569' }}
                axisLine={{ stroke: isDark ? '#475569' : '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: isDark ? '#CBD5E1' : '#475569' }}
                axisLine={{ stroke: isDark ? '#475569' : '#CBD5E1' }}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                  borderColor: isDark ? '#475569' : '#CBD5E1',
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  borderRadius: '0.75rem',
                  fontSize: '12px',
                }}
                itemStyle={{ color: isDark ? '#F1F5F9' : '#0F172A' }}
                labelStyle={{ color: isDark ? '#CBD5E1' : '#334155', fontWeight: 600 }}
                formatter={(val, name) => [`${val ?? 0} / 100`, String(name)]}
              />
              <Legend wrapperStyle={{ fontSize: '12px', color: isDark ? '#CBD5E1' : '#334155' }} />
              {rolesInHistory.map((role) => (
                <Line
                  key={role}
                  type="monotone"
                  dataKey={role}
                  name={role}
                  stroke={rolePalette[role] || (isDark ? '#A78BFA' : '#6D28D9')}
                  strokeWidth={2.5}
                  dot={{ r: 5, strokeWidth: 2, fill: isDark ? '#0F172A' : '#FFFFFF' }}
                  activeDot={{ r: 6 }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Latest Two Uploads Comparison (same target role) */}
      {comparison && activeCompareRole && (
        <div className="rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-display text-sm font-semibold text-[#0F1B3D]">
                Latest Comparison · {activeCompareRole}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {formatDateTime(comparison.prev.analyzed_at)} ({comparison.prev.score}/100) →{' '}
                {formatDateTime(comparison.curr.analyzed_at)} ({comparison.curr.score}/100)
              </p>
            </div>
            {comparableRoles.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {comparableRoles.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setSelectedRole(role)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                      role === activeCompareRole
                        ? 'bg-[#0F1B3D] text-white border-[#0F1B3D]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Breakdown point changes */}
            <div className="lg:col-span-7 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="py-2 font-medium">Score part</th>
                    <th className="py-2 font-medium text-right">Previous</th>
                    <th className="py-2 font-medium text-right">Latest</th>
                    <th className="py-2 font-medium text-right">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comparison.rows.map((row) => (
                    <tr
                      key={row.label}
                      className={row.label === 'Total score' ? 'font-semibold text-[#0F1B3D]' : 'text-slate-700'}
                    >
                      <td className="py-2">
                        {row.label} <span className="text-slate-400 font-normal">(/{row.max})</span>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">{row.prev}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{row.curr}</td>
                      <td className="py-2 text-right">
                        <DeltaBadge delta={row.curr - row.prev} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Skills gained / removed */}
            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 text-xs">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 space-y-1.5">
                <p className="font-semibold text-emerald-900">
                  Skills gained ({comparison.gained.length})
                </p>
                {comparison.gained.length === 0 ? (
                  <p className="text-emerald-800/80">No newly verified skills in the latest upload.</p>
                ) : (
                  <ul className="space-y-0.5 text-emerald-900">
                    {comparison.gained.map((s) => (
                      <li key={s}>+ {s}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3 space-y-1.5">
                <p className="font-semibold text-rose-900">
                  Skills removed ({comparison.removed.length})
                </p>
                {comparison.removed.length === 0 ? (
                  <p className="text-rose-800/80">No previously verified skills were removed.</p>
                ) : (
                  <ul className="space-y-0.5 text-rose-900">
                    {comparison.removed.map((s) => (
                      <li key={s}>− {s}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload History List */}
      <div className="space-y-2.5">
        <p className="text-xs font-semibold text-[#0F1B3D]">Saved Uploads</p>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-xs">
            <thead className="bg-[#F8F9FC] text-slate-600">
              <tr className="border-b border-slate-200 text-left">
                <th className="py-2.5 px-3 font-medium">Date</th>
                <th className="py-2.5 px-3 font-medium">File</th>
                <th className="py-2.5 px-3 font-medium">Target Role</th>
                <th className="py-2.5 px-3 font-medium text-right">Score</th>
                <th className="py-2.5 px-3 font-medium hidden md:table-cell">Breakdown (S / P / E / M / L)</th>
                <th className="py-2.5 px-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...sortedHistory].reverse().map((entry) => {
                const role = entry.analysis_json?.target_role;
                const b = entry.breakdown;
                const isActive = entry.id === activeResumeId;
                return (
                  <tr key={entry.id} className={isActive ? 'bg-violet-50/40' : 'bg-white'}>
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                      {formatDateTime(entry.analyzed_at)}
                    </td>
                    <td className="py-2.5 px-3 text-[#0F1B3D] font-medium max-w-[180px] truncate">
                      {entry.file_name || 'Resume'}
                      {isActive && (
                        <span className="ml-1.5 text-[10px] font-semibold text-[#6D28D9]">(current)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className="font-medium"
                        style={{
                          color: role
                            ? rolePalette[role] || (isDark ? '#F1F5F9' : '#0F172A')
                            : isDark
                              ? '#F1F5F9'
                              : '#0F172A',
                        }}
                      >
                        {role || '—'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0F1B3D] tabular-nums">
                      {entry.score}/100
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 tabular-nums hidden md:table-cell whitespace-nowrap">
                      {b
                        ? `${b.role_skills?.score ?? 0} / ${b.projects_and_experience?.score ?? 0} / ${b.education?.score ?? 0} / ${b.contact_email?.score ?? 0} / ${b.profile_link?.score ?? 0}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {confirmDeleteId === entry.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteResume(entry.id);
                            }}
                            className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded border border-slate-300 text-slate-600 text-[11px] hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-700 transition-colors"
                          aria-label={`Delete upload from ${formatDateTime(entry.analyzed_at)}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-400">
          Breakdown key: S = Role skills (/60), P = Projects &amp; experience (/20), E = Education (/10), M = Email (/5), L = GitHub/LinkedIn (/5).
        </p>
      </div>
    </section>
  );
}
