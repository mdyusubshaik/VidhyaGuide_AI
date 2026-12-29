import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  FileText,
  Trash2,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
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
import {
  TARGET_ROLES,
  type ExtractedResumeData,
  type ResumeAnalysisData,
} from '../shared/constants.ts';
import { NoticeBanner, type NoticeState } from '../components/ui/NoticeBanner.tsx';
import { downloadResumeAnalysisPdf } from '../utils/pdfReport.ts';

interface StoredResume {
  id: number;
  fileName: string;
  fileSize: number;
  rawText: string;
  targetRole: string;
  score: number | null;
  extractedJson: ExtractedResumeData | null;
  analysisJson: ResumeAnalysisData | null;
  uploadedAt: string;
  analyzedAt: string | null;
}

export function ResumeAnalyzerPage() {
  const { student, refreshProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [resume, setResume] = useState<StoredResume | null>(null);
  const [history, setHistory] = useState<Array<{ id: number; fileName: string; targetRole: string; score: number | null; uploadedAt: string }>>([]);
  const [targetRole, setTargetRole] = useState<string>(student?.targetRole || 'Full Stack Developer');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [showRawText, setShowRawText] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const loadResume = async () => {
    try {
      const res = await api.getResume();
      const active = res.resume as unknown as StoredResume | null;
      setResume(active);
      setHistory(res.history);
      if (active?.targetRole) setTargetRole(active.targetRole);
      else if (student?.targetRole) setTargetRole(student.targetRole);
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to load your saved resume.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResume();
  }, []);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setNotice(null);
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf' && ext !== 'docx') {
      setNotice({ type: 'error', message: 'Please upload a PDF (.pdf) or Word (.docx) file.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice({ type: 'error', message: 'File size must be 5 MB or smaller.' });
      return;
    }

    setUploading(true);
    try {
      const res = await api.uploadResume(file, targetRole);
      setResume(res.resume as unknown as StoredResume);
      setNotice({ type: 'success', message: res.message });
      await loadResume();
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to upload resume.',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAnalyze = async () => {
    if (!resume) {
      setNotice({ type: 'error', message: 'Please upload a resume first.' });
      return;
    }
    setNotice(null);
    setAnalyzing(true);
    try {
      const res = await api.analyzeResume(targetRole);
      setResume(res.resume as unknown as StoredResume);
      await refreshProfile();
      await loadResume();
      setNotice({ type: 'success', message: `Resume analyzed for ${targetRole}.` });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Resume analysis failed.',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async () => {
    if (!resume) return;
    setNotice(null);
    try {
      await api.deleteResume();
      setResume(null);
      await loadResume();
      setNotice({ type: 'success', message: 'Resume removed from your account.' });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete resume.',
      });
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    handleFileChange(dropped);
  };

  const analysis = resume?.analysisJson ?? null;
  const extracted = resume?.extractedJson ?? null;

  const rubricChartData = analysis
    ? [
        { category: 'Skills', pct: Math.round((analysis.scoring_breakdown.requiredSkills.score / 30) * 100), raw: `${analysis.scoring_breakdown.requiredSkills.score}/30` },
        { category: 'Projects', pct: Math.round((analysis.scoring_breakdown.projects.score / 25) * 100), raw: `${analysis.scoring_breakdown.projects.score}/25` },
        { category: 'Education', pct: Math.round((analysis.scoring_breakdown.education.score / 15) * 100), raw: `${analysis.scoring_breakdown.education.score}/15` },
        { category: 'Experience', pct: Math.round((analysis.scoring_breakdown.experience.score / 15) * 100), raw: `${analysis.scoring_breakdown.experience.score}/15` },
        { category: 'Quality', pct: Math.round((analysis.scoring_breakdown.resumeQuality.score / 15) * 100), raw: `${analysis.scoring_breakdown.resumeQuality.score}/15` },
      ]
    : [];

  if (loading) {
    return <div className="h-64 rounded-2xl bg-slate-200/60 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F1B3D]">AI Resume Analyzer</h2>
          <p className="text-sm text-slate-600 mt-1">
            Upload your PDF or DOCX resume to benchmark it against a 100-point role-specific rubric.
          </p>
        </div>
        {analysis && resume && (
          <button
            type="button"
            onClick={() => downloadResumeAnalysisPdf(student?.name || 'Student', resume.fileName, analysis)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-[#0F1B3D] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF Report</span>
          </button>
        )}
      </div>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Upload & Role Controls */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className="lg:col-span-7 bg-white rounded-2xl border border-dashed border-slate-300 hover:border-[#6D28D9] transition-colors p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-4"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0])}
          />
          <div className="w-12 h-12 rounded-xl bg-[#0F1B3D]/6 text-[#0F1B3D] flex items-center justify-center">
            <Upload className="w-5 h-5" />
          </div>
          {resume ? (
            <div className="space-y-1">
              <p className="font-medium text-[#0F1B3D] flex items-center justify-center gap-2">
                <FileText className="w-4 h-4 text-[#6D28D9]" />
                <span className="truncate max-w-xs">{resume.fileName}</span>
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                {(resume.fileSize / 1024).toFixed(1)} KB · Uploaded {new Date(resume.uploadedAt).toLocaleDateString()}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="font-medium text-[#0F1B3D]">Drag and drop your resume here</p>
              <p className="text-xs text-slate-500">Supports text-based PDF and DOCX files up to 5 MB</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-lg bg-[#0F1B3D] text-white text-sm font-medium hover:bg-[#1E2E5C] disabled:opacity-60 transition-colors"
            >
              {uploading ? 'Extracting text...' : resume ? 'Replace Resume' : 'Choose PDF or DOCX'}
            </button>
            {resume && (
              <>
                <button
                  type="button"
                  onClick={() => setShowRawText((p) => !p)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {showRawText ? 'Hide Preview' : 'Preview Extracted Text'}
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-rose-700 hover:bg-rose-50 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <label htmlFor="resume-target-role" className="block text-sm font-semibold text-[#0F1B3D]">
              Target Job Role Comparison
            </label>
            <select
              id="resume-target-role"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30 focus:border-[#6D28D9]"
            >
              {TARGET_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 leading-relaxed">
              Scores are grounded strictly in text extracted from your uploaded document. Missing skills and unverified claims are clearly separated.
            </p>
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!resume || analyzing}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${analyzing ? 'animate-spin' : ''}`} />
            <span>{analyzing ? 'Analyzing with Gemini...' : analysis ? 'Re-analyze Resume' : 'Analyze Resume'}</span>
          </button>
        </div>
      </section>

      {showRawText && resume && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Extracted Resume Text Preview</h3>
          <pre className="whitespace-pre-wrap font-mono text-xs text-slate-700 bg-[#F8F9FC] p-4 rounded-xl border border-slate-200 max-h-72 overflow-y-auto leading-relaxed">
            {resume.rawText}
          </pre>
        </section>
      )}

      {/* Analysis Results */}
      {analysis && (
        <div className="space-y-6">
          {/* Score Overview + Chart */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-[#0F1B3D] text-white rounded-2xl p-6 flex flex-col justify-between space-y-4">
              <div>
                <p className="text-xs text-violet-300 font-medium">Target Role: {analysis.target_role}</p>
                <div className="flex items-baseline gap-2 mt-3">
                  <span className="font-display text-5xl font-bold tabular-nums">{analysis.resume_score}</span>
                  <span className="text-slate-400 text-lg tabular-nums">/ 100</span>
                </div>
                <p className="text-sm font-medium text-violet-200 mt-2">
                  Readiness: {analysis.readiness_indicator}
                </p>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{analysis.readiness_summary}</p>
            </div>

            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
                Category Attainment (% of max rubric points)
              </h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rubricChartData} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val, _name, item) => [
                        `${val ?? 0}% (${(item?.payload as { raw?: string } | undefined)?.raw ?? ''})`,
                        'Score',
                      ]}
                      contentStyle={{ borderRadius: 10, borderColor: '#E2E8F0', fontSize: 12 }}
                    />
                    <Bar dataKey="pct" fill="#6D28D9" radius={[6, 6, 0, 0]} maxBarSize={48} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Rubric Details */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">
              Scoring Model Explanation
            </h3>
            <div className="divide-y divide-slate-100">
              {[
                { label: 'Required Skills', data: analysis.scoring_breakdown.requiredSkills },
                { label: 'Projects', data: analysis.scoring_breakdown.projects },
                { label: 'Education', data: analysis.scoring_breakdown.education },
                { label: 'Experience & Internships', data: analysis.scoring_breakdown.experience },
                { label: 'Resume Quality', data: analysis.scoring_breakdown.resumeQuality },
              ].map((row) => (
                <div key={row.label} className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 max-w-3xl">
                    <h4 className="font-semibold text-sm text-[#0F1B3D]">{row.label}</h4>
                    <p className="text-sm text-slate-600 leading-relaxed">{row.data.explanation}</p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#0F1B3D] tabular-nums shrink-0">
                    {row.data.score} / {row.data.max}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Skills Alignment */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <div className="flex items-center gap-2 text-emerald-800">
                <CheckCircle2 className="w-4 h-4" />
                <h3 className="font-display text-sm font-semibold">Matched Skills</h3>
              </div>
              {analysis.matched_skills.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {analysis.matched_skills.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No direct required skills matched yet.</p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <div className="flex items-center gap-2 text-rose-800">
                <AlertTriangle className="w-4 h-4" />
                <h3 className="font-display text-sm font-semibold">Missing Skills</h3>
              </div>
              {analysis.missing_skills.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {analysis.missing_skills.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No core missing skills flagged.</p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <div className="flex items-center gap-2 text-amber-800">
                <HelpCircle className="w-4 h-4" />
                <h3 className="font-display text-sm font-semibold">Skills Needing Verification</h3>
              </div>
              {analysis.unverified_skills.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {analysis.unverified_skills.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">Listed skills are supported by resume context.</p>
              )}
            </div>
          </section>

          {/* Project & Education Analysis + Improvement Suggestions */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Project & Education Review</h3>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">Projects</p>
                <p className="text-sm text-slate-700 leading-relaxed">{analysis.project_analysis}</p>
              </div>
              <div className="space-y-2 pt-3 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500">Education</p>
                <p className="text-sm text-slate-700 leading-relaxed">{analysis.education_analysis}</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Specific Improvement Suggestions</h3>
              <div className="divide-y divide-slate-100">
                {analysis.suggestions.map((s, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <p className="text-xs font-medium text-slate-500">
                      {s.section} · <span className={s.priority === 'High' ? 'text-rose-700' : s.priority === 'Medium' ? 'text-amber-700' : 'text-slate-600'}>{s.priority} priority</span>
                    </p>
                    <p className="text-sm text-slate-700 leading-relaxed">{s.recommendation}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Follow-up questions & Mini Roadmap */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {analysis.follow_up_questions.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
                  Follow-up Questions to Strengthen Your Resume
                </h3>
                <ul className="list-disc pl-5 space-y-2 text-sm text-slate-700">
                  {analysis.follow_up_questions.map((q, i) => (
                    <li key={i} className="leading-relaxed">{q}</li>
                  ))}
                </ul>
              </div>
            )}

            {analysis.roadmap.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                <h3 className="font-display text-base font-semibold text-[#0F1B3D]">
                  Quick Action Roadmap
                </h3>
                <div className="divide-y divide-slate-100">
                  {analysis.roadmap.map((r) => (
                    <div key={r.week} className="py-2.5 flex items-start justify-between gap-4 text-sm">
                      <div>
                        <p className="font-medium text-[#0F1B3D]">Week {r.week}: {r.topic}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{r.milestone}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Extracted Resume Structured Sections */}
          {extracted && (
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">
                Extracted Resume Information
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500">Programming Languages</p>
                  <p className="text-slate-700">{extracted.programming_languages.join(', ') || 'None detected'}</p>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500">Frameworks & Libraries</p>
                  <p className="text-slate-700">{extracted.frameworks.join(', ') || 'None detected'}</p>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500">Tools & Platforms</p>
                  <p className="text-slate-700">{extracted.tools.join(', ') || 'None detected'}</p>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500">Certifications</p>
                  <p className="text-slate-700">{extracted.certifications.join(', ') || 'None detected'}</p>
                </div>
              </div>

              {extracted.projects.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <p className="text-xs font-semibold text-slate-500">Projects Found</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {extracted.projects.map((p, i) => (
                      <div key={i} className="rounded-xl bg-[#F8F9FC] p-4 space-y-1.5">
                        <p className="font-semibold text-[#0F1B3D]">{p.name}</p>
                        <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>
                        {p.technologies.length > 0 && (
                          <p className="text-xs text-slate-500">Tech: {p.technologies.join(', ')}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Upload History */}
      {history.length > 1 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F1B3D]">Analysis History</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 pr-4 font-medium">File</th>
                  <th className="py-2 pr-4 font-medium">Target Role</th>
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 font-medium text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2.5 pr-4 text-slate-800">{h.fileName}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{h.targetRole || '—'}</td>
                    <td className="py-2.5 pr-4 text-slate-500 tabular-nums">
                      {new Date(h.uploadedAt).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-[#0F1B3D] tabular-nums">
                      {h.score !== null ? `${h.score}/100` : 'Pending'}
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
