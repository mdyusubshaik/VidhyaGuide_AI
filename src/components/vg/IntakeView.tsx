import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  FileText,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Loader2,
  LogIn,
  UserPlus,
} from 'lucide-react';
import {
  SAMPLE_RESUME_TEXT,
  SAMPLE_STUDENT,
  VG_ROLES,
  VG_YEARS,
  type VgRole,
} from '../../shared/vgTypes.ts';
import { vgApi } from '../../services/vgApi.ts';
import { NoticeBanner, type NoticeState } from '../ui/NoticeBanner.tsx';
import { FallbackImage } from '../ui/FallbackImage.tsx';

interface IntakeViewProps {
  initialStudent?: { name: string; branch: string; year: string; target_role: VgRole } | null;
  analyzing: boolean;
  onAnalyze: (payload: {
    student: { name: string; branch: string; year: string; target_role: VgRole };
    fileName: string;
    resumeText: string;
  }) => void;
  onCancel?: () => void;
  onSignIn?: () => void;
  onCreateAccount?: () => void;
  onGoogleSignIn?: () => void;
  signingIn?: boolean;
  isSignedIn: boolean;
  scrollToForm?: boolean;
}

const THREE_STEPS = [
  {
    number: '01',
    title: 'Upload your resume',
    description:
      'Add a PDF, DOCX, or TXT file, paste your text, or click Try sample resume to explore immediately.',
  },
  {
    number: '02',
    title: 'Review your score and gaps',
    description:
      'See which skills match your target role word-for-word, what is missing, and how to improve weak bullets.',
  },
  {
    number: '03',
    title: 'Follow your study plan',
    description:
      'Work through weekly tasks, skill checks, mentor help, and mock interview practice saved in your browser.',
  },
];

export function IntakeView({
  initialStudent,
  analyzing,
  onAnalyze,
  onCancel,
  onSignIn,
  onCreateAccount,
  onGoogleSignIn,
  signingIn = false,
  isSignedIn,
  scrollToForm = false,
}: IntakeViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(initialStudent?.name || '');
  const [branch, setBranch] = useState(initialStudent?.branch || '');
  const [year, setYear] = useState(initialStudent?.year || '3rd Year');
  const [targetRole, setTargetRole] = useState<VgRole>(initialStudent?.target_role || 'Full Stack');
  const [fileName, setFileName] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  useEffect(() => {
    if (isSignedIn && scrollToForm && formRef.current) {
      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [isSignedIn, scrollToForm]);

  const handleFileSelect = async (file: File | undefined) => {
    if (!file) return;
    setNotice(null);
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['pdf', 'docx', 'txt'].includes(ext)) {
      setNotice({
        type: 'error',
        message: 'Please upload a PDF (.pdf), Word (.docx), or text (.txt) file.',
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setNotice({ type: 'error', message: 'File size must be 5 MB or smaller.' });
      return;
    }

    setExtracting(true);
    try {
      const res = await vgApi.extractFile(file);
      setFileName(res.fileName);
      setResumeText(res.text);
      setNotice({
        type: 'success',
        message: `Extracted text from ${res.fileName}. Click Analyze Resume to continue.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to extract text from that file.',
      });
    } finally {
      setExtracting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSample = () => {
    if (!isSignedIn) {
      onAnalyze({
        student: { ...SAMPLE_STUDENT },
        fileName: 'ananya_rao_sample_resume.txt',
        resumeText: SAMPLE_RESUME_TEXT,
      });
      return;
    }
    setName(SAMPLE_STUDENT.name);
    setBranch(SAMPLE_STUDENT.branch);
    setYear(SAMPLE_STUDENT.year);
    setTargetRole(SAMPLE_STUDENT.target_role);
    setFileName('ananya_rao_sample_resume.txt');
    setResumeText(SAMPLE_RESUME_TEXT);
    setNotice({
      type: 'success',
      message:
        'Sample resume loaded. Review the details below and click Analyze Resume to explore the dashboard.',
    });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) return;
    setNotice(null);
    if (!name.trim()) {
      setNotice({ type: 'error', message: 'Please enter your name.' });
      return;
    }
    if (!branch.trim()) {
      setNotice({ type: 'error', message: 'Please enter your branch or major.' });
      return;
    }
    if (resumeText.trim().length < 30) {
      setNotice({
        type: 'error',
        message: 'Please upload a resume (PDF, DOCX, or TXT), paste text, or click Try sample resume.',
      });
      return;
    }
    onAnalyze({
      student: { name: name.trim(), branch: branch.trim(), year, target_role: targetRole },
      fileName: fileName || 'pasted_resume.txt',
      resumeText: resumeText.trim(),
    });
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 min-w-0">
      {/* Shared hidden file input (signed-in users only) */}
      {isSignedIn && (
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          className="hidden"
          aria-label="Upload resume file"
          onChange={(e) => handleFileSelect(e.target.files?.[0])}
        />
      )}

      {/* Compact Hero Split — Try sample resume is always visible */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-4 min-w-0">
          <p className="text-sm font-medium text-[var(--vg-primary-text)]">
            {onCancel ? 'Upload an updated resume' : 'Welcome to VidyaGuide'}
          </p>
          <h1
            className="font-display font-bold tracking-tight text-[#0F1B3D] dark:text-slate-100 leading-[1.08]"
            style={{ fontSize: 'clamp(1.75rem, 3.8vw, 3.1rem)', textWrap: 'balance' }}
          >
            {onCancel
              ? 'Re-score your updated resume and track your progress.'
              : 'Honest resume scoring and a study plan built from your actual work.'}
          </h1>
          <p className="text-sm sm:text-[15.5px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-[56ch]">
            {onCancel
              ? 'Your previous uploads stay saved for comparison. Every matched skill is re-checked word-for-word against your new resume — or click Try sample resume to test right away.'
              : isSignedIn
                ? 'No resume analyzed yet. Upload your PDF, DOCX, or TXT resume below — or click Try sample resume to fill everything in one click and explore the dashboard.'
                : 'No resume analyzed yet. Click Try sample resume to explore the dashboard right away — or sign in to upload and save your own resume.'}
          </p>
          {!isSignedIn ? (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={analyzing || signingIn}
                  onClick={handleSample}
                  aria-label="Try sample resume"
                  className="vg-btn-primary !py-2.5 !px-4 min-h-[42px]"
                >
                  {analyzing ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{analyzing ? 'Loading sample...' : 'Try sample resume'}</span>
                </button>
                <button
                  type="button"
                  disabled={signingIn || analyzing}
                  onClick={onCreateAccount}
                  className="vg-btn-secondary !py-2.5 !px-4 min-h-[42px]"
                >
                  <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Create account</span>
                </button>
                <button
                  type="button"
                  disabled={signingIn || analyzing}
                  onClick={onSignIn}
                  className="vg-btn-secondary !py-2.5 !px-4 min-h-[42px]"
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Sign in</span>
                </button>
                <button
                  type="button"
                  disabled={signingIn || analyzing}
                  onClick={onGoogleSignIn}
                  className="vg-btn-secondary !py-2.5 !px-4 min-h-[42px]"
                >
                  {signingIn && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
                  <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                <span>Guest demo uses the built-in sample only · Sign in to save privately</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={analyzing || signingIn}
                onClick={handleSample}
                className="vg-btn-primary !py-2.5 !px-4 min-h-[42px]"
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Try sample resume</span>
              </button>
              <button
                type="button"
                disabled={extracting || analyzing}
                onClick={() => fileRef.current?.click()}
                className="vg-btn-secondary !py-2.5 !px-4 min-h-[42px]"
              >
                {extracting ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{extracting ? 'Reading file...' : 'Upload resume'}</span>
              </button>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                <span>Resume text treated strictly as passive data · Saved privately to your account</span>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 hidden sm:block min-w-0">
          <div className="h-full min-h-[240px] max-h-[300px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
            <FallbackImage
              src="/src/assets/images/hero_student_workspace_1798449563683.jpg"
              alt="College student planning their software career on a laptop"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Intake Form (signed-in users only) */}
      {isSignedIn && (
      <form
        ref={formRef}
        id="intake-form"
        onSubmit={handleSubmit}
        className="vg-card !rounded-2xl p-6 sm:p-8 space-y-6 scroll-mt-20 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Student Details &amp; Resume
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Step 1 of 5 · Generates Report, Skill Check, Plan, Mentor, and Interview tabs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <button
              type="button"
              disabled={analyzing}
              onClick={handleSample}
              className="text-xs font-medium text-[var(--vg-primary-text)] hover:underline underline-offset-4 whitespace-nowrap"
            >
              Fill with sample data
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 whitespace-nowrap"
              >
                Back to current report
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5 min-w-0">
            <label htmlFor="vg-name" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Full Name
            </label>
            <input
              id="vg-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Ananya Rao"
              className="vg-input"
            />
          </div>

          <div className="space-y-1.5 min-w-0">
            <label htmlFor="vg-branch" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Branch / Major
            </label>
            <input
              id="vg-branch"
              type="text"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="e.g., Computer Science"
              className="vg-input"
            />
          </div>

          <div className="space-y-1.5 min-w-0">
            <label htmlFor="vg-year" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Year
            </label>
            <select
              id="vg-year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="vg-input"
            >
              {VG_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 min-w-0">
            <label htmlFor="vg-role" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Target Role
            </label>
            <select
              id="vg-role"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as VgRole)}
              className="vg-input"
            >
              {VG_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFileSelect(e.dataTransfer.files?.[0]);
          }}
          className={`rounded-xl border border-dashed p-6 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${
            dragging
              ? 'border-[var(--vg-primary)] bg-[var(--vg-primary-soft)]'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-[var(--vg-primary)]'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
              {fileName ? (
                <FileText className="w-5 h-5 text-[var(--vg-primary-text)]" />
              ) : (
                <Upload className="w-5 h-5 text-slate-700 dark:text-slate-300" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {fileName || 'Upload resume (PDF, DOCX, or TXT)'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Max 5 MB · Extracted text appears below so you can verify accuracy before analysis.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={extracting}
            onClick={() => fileRef.current?.click()}
            className="vg-btn-secondary !py-2 !px-4 !text-xs min-h-[40px] self-start sm:self-center"
          >
            {extracting ? 'Reading file...' : fileName ? 'Replace file' : 'Choose file'}
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="vg-text" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Resume Text Preview (optional edit / paste)
          </label>
          <textarea
            id="vg-text"
            rows={7}
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            placeholder="Upload a PDF, DOCX, or TXT resume above, click 'Try sample resume', or paste your plain-text resume here..."
            className="vg-input font-mono text-xs leading-relaxed"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-[60ch]">
            Score weights: Role skills (60) + Projects &amp; Experience (20) + Education (10) + Email (5) + GitHub/LinkedIn (5).
          </p>
          <button
            type="submit"
            disabled={analyzing || extracting}
            className="vg-btn-primary !py-2.5 !px-6 min-h-[44px] w-full sm:w-auto"
          >
            {analyzing && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
            <span>{analyzing ? 'Analyzing resume...' : 'Analyze Resume'}</span>
            {!analyzing && <ArrowRight className="w-4 h-4 shrink-0" />}
          </button>
        </div>
      </form>
      )}

      {/* Three simple steps (anchor target for header "How it works" link) */}
      {!onCancel && (
        <section
          id="how-it-works"
          aria-labelledby="how-it-works-heading"
          className="border-t border-slate-200 dark:border-slate-800 pt-8"
        >
          <h2
            id="how-it-works-heading"
            className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mb-5"
          >
            How it works
          </h2>
          <ol className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {THREE_STEPS.map((step) => (
              <li key={step.number} className="space-y-1.5 min-w-0">
                <p className="font-mono text-xs font-medium text-[var(--vg-primary-text)] tabular-nums">
                  {step.number}
                </p>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
