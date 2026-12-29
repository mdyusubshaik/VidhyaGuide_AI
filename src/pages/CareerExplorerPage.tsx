import { useEffect, useState } from 'react';
import { RefreshCw, Check, Plus } from 'lucide-react';
import { api } from '../services/api.ts';
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';

interface CareerRec {
  id: number;
  role: string;
  matchScore: number;
  matchExplanation: string;
  requiredSkills: string[];
  matchedSkills: string[];
  missingSkills: string[];
  suggestedProjects: string[];
  learningDifficulty: string;
  nextSteps: string[];
}

export function CareerExplorerPage() {
  const [recs, setRecs] = useState<CareerRec[]>([]);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  useEffect(() => {
    api
      .getRecommendations()
      .then((res) => setRecs(res.recommendations as unknown as CareerRec[]))
      .catch((err) =>
        setNotice({ type: 'error', message: err instanceof Error ? err.message : 'Unable to load recommendations.' }),
      )
      .finally(() => setLoading(false));
  }, []);

  const handleGenerate = async () => {
    setNotice(null);
    setGenerating(true);
    try {
      const res = await api.generateRecommendations();
      setRecs(res.recommendations as unknown as CareerRec[]);
      setCompareIds([]);
      setNotice({ type: 'success', message: 'Career recommendations updated using your latest profile, resume, and quiz evidence.' });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to generate career recommendations.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const toggleCompare = (id: number) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev,
    );
  };

  const compared = recs.filter((r) => compareIds.includes(r.id));

  if (loading) {
    return <div className="h-64 rounded-2xl bg-slate-200/60 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F1B3D]">Career Explorer</h2>
          <p className="text-sm text-slate-600 mt-1">
            Evidence-based role recommendations grounded in your education, resume, and verified assessments.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
          <span>{generating ? 'Evaluating profile...' : recs.length ? 'Refresh Recommendations' : 'Generate Recommendations'}</span>
        </button>
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Side-by-Side Comparison */}
      {compared.length >= 2 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
              Role Comparison ({compared.length} selected)
            </h3>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Clear selection
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 pr-4 font-medium w-40">Criterion</th>
                  {compared.map((c) => (
                    <th key={c.id} className="py-2 pr-4 font-semibold text-[#0F1B3D] min-w-[220px]">
                      {c.role}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 align-top">
                <tr>
                  <td className="py-3 pr-4 text-xs font-medium text-slate-500">Match Score</td>
                  {compared.map((c) => (
                    <td key={c.id} className="py-3 pr-4 font-mono font-semibold text-[#6D28D9] tabular-nums">
                      {c.matchScore}%
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-medium text-slate-500">Difficulty</td>
                  {compared.map((c) => (
                    <td key={c.id} className="py-3 pr-4 text-slate-700">{c.learningDifficulty}</td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-medium text-slate-500">Matched Skills</td>
                  {compared.map((c) => (
                    <td key={c.id} className="py-3 pr-4 text-slate-700">
                      {c.matchedSkills.join(', ') || 'None verified yet'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs font-medium text-slate-500">Missing Skills</td>
                  {compared.map((c) => (
                    <td key={c.id} className="py-3 pr-4 text-slate-700">
                      {c.missingSkills.join(', ') || 'None'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {recs.length === 0 ? (
        <section className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">No recommendations generated yet</h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Click Generate Recommendations to analyze your saved profile, uploaded resume analysis, and completed assessment scores.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {recs.map((rec) => {
            const selected = compareIds.includes(rec.id);
            return (
              <article
                key={rec.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h3 className="font-display text-xl font-bold text-[#0F1B3D]">{rec.role}</h3>
                      <span className="text-xs text-slate-500">
                        {rec.learningDifficulty} · <span className="font-mono font-semibold text-[#6D28D9] tabular-nums">{rec.matchScore}% match</span>
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{rec.matchExplanation}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCompare(rec.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-[#0F1B3D] text-white border-[#0F1B3D]'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {selected ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{selected ? 'Comparing' : 'Compare'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-slate-100 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700 mb-1">Matched Skills</p>
                    <p className="text-slate-700">{rec.matchedSkills.join(', ') || 'None confirmed yet'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-rose-700 mb-1">Missing Skills</p>
                    <p className="text-slate-700">{rec.missingSkills.join(', ') || 'None'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-1">Core Required Skills</p>
                    <p className="text-slate-700">{rec.requiredSkills.join(', ')}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-slate-100 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-1.5">Suggested Portfolio Projects</p>
                    <ul className="list-disc pl-5 space-y-1 text-slate-700">
                      {rec.suggestedProjects.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-1.5">Recommended Next Steps</p>
                    <ul className="list-disc pl-5 space-y-1 text-slate-700">
                      {rec.nextSteps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
