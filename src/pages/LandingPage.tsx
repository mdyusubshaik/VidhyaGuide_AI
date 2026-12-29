import { Link } from 'react-router-dom';
import {
  ArrowRight,
  FileText,
  ClipboardCheck,
  Compass,
  Map as MapIcon,
  MessageSquareText,
  Mic,
  Check,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { FallbackImage } from '../components/ui/FallbackImage.tsx';

const HERO_IMG = '/src/assets/images/hero_student_workspace_1798449563683.jpg';
const RESUME_IMG = '/src/assets/images/feature_resume_review_1798449563618.jpg';
const INTERVIEW_IMG = '/src/assets/images/feature_mock_interview_1798449565819.jpg';
const CAMPUS_IMG = '/src/assets/images/campus_career_roadmap_1798449565340.jpg';

const RUBRIC = [
  { index: '01', name: 'Required Role Skills', points: '30 pts', detail: 'Compares extracted languages, frameworks, and tools against your selected job role without inventing skills.' },
  { index: '02', name: 'Project Depth & Evidence', points: '25 pts', detail: 'Evaluates technical complexity, clarity of architecture, and measurable outcomes across academic and personal projects.' },
  { index: '03', name: 'Academic Foundation', points: '15 pts', detail: 'Reviews degree, branch, graduation timeline, and relevant coursework present on your document.' },
  { index: '04', name: 'Experience & Internships', points: '15 pts', detail: 'Assesses internships, research roles, open-source contributions, or hands-on work history.' },
  { index: '05', name: 'Resume Quality & Clarity', points: '15 pts', detail: 'Checks structure, readability, specificity of bullet points, and presence of links or verifiable details.' },
];

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F172A]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-[#0F1B3D] whitespace-nowrap shrink-0"
          >
            VidyaGuide AI
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-[#0F1B3D] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#rubric" className="hover:text-[#0F1B3D] transition-colors whitespace-nowrap shrink-0">
              Scoring Rubric
            </a>
            <a href="#workflow" className="hover:text-[#0F1B3D] transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#principles" className="hover:text-[#0F1B3D] transition-colors whitespace-nowrap shrink-0">
              Principles
            </a>
          </nav>

          <Link
            to={user ? '/dashboard' : '/login'}
            className="px-4 py-2 rounded-lg bg-[#0F1B3D] text-white text-sm font-medium hover:bg-[#1E2E5C] transition-colors whitespace-nowrap shrink-0"
          >
            {user ? 'Open Dashboard' : 'Get Started'}
          </Link>
        </div>
      </header>

      {/* Hero Split */}
      <section className="max-w-[1200px] mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-[#6D28D9] tracking-tight">
              AI career guidance for college students
            </p>
            <h1
              className="font-display font-bold tracking-tight text-[#0F1B3D] leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.6rem)', textWrap: 'balance' }}
            >
              Your Skills. Your Future. Your AI Career Guide.
            </h1>
            <p className="text-[16.5px] leading-relaxed text-slate-600 max-w-[54ch]">
              VidyaGuide AI analyzes your actual resume, verifies your knowledge through role-specific quizzes, builds week-by-week learning roadmaps, and prepares you with written mock interviews—grounded strictly in your real evidence.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to={user ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#6D28D9] text-white text-sm font-semibold hover:bg-[#5B21B6] transition-colors whitespace-nowrap"
              >
                <span>{user ? 'Go to Workspace' : 'Start Career Assessment'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#workflow"
                className="px-4 py-3 text-sm font-medium text-slate-700 hover:text-[#0F1B3D] underline underline-offset-4 decoration-slate-300 hover:decoration-[#0F1B3D] transition-colors whitespace-nowrap"
              >
                See how it works
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
              <FallbackImage
                src={HERO_IMG}
                alt="University engineering student working on career planning at a bright campus library desk"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width factual 4-column strip below hero split */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-12 mt-12 border-t border-slate-200">
          <div>
            <p className="font-display font-semibold text-[#0F1B3D] text-base">PDF & DOCX parsing</p>
            <p className="text-sm text-slate-600 mt-1">Real document text extraction with safe validation.</p>
          </div>
          <div>
            <p className="font-display font-semibold text-[#0F1B3D] text-base">100-point rubric</p>
            <p className="text-sm text-slate-600 mt-1">Every resume score explained category by category.</p>
          </div>
          <div>
            <p className="font-display font-semibold text-[#0F1B3D] text-base">10 target job roles</p>
            <p className="text-sm text-slate-600 mt-1">Frontend, Backend, AI/ML, Data, Java, Cloud, and more.</p>
          </div>
          <div>
            <p className="font-display font-semibold text-[#0F1B3D] text-base">Private student data</p>
            <p className="text-sm text-slate-600 mt-1">Each student accesses only their saved PostgreSQL records.</p>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento */}
      <section id="capabilities" className="bg-[#F8F9FC] border-y border-slate-200 py-20">
        <div className="max-w-[1200px] mx-auto px-6 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-sm font-medium text-[#6D28D9]">Core Capabilities</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F1B3D]">
              One workspace from resume review to interview day.
            </h2>
            <p className="text-slate-600 leading-relaxed">
              Every module reads from your real profile, resume extraction, and assessment results so recommendations evolve as you learn.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Marquee Card 1 */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
              <div className="h-56 overflow-hidden bg-slate-100 border-b border-slate-100">
                <FallbackImage
                  src={RESUME_IMG}
                  alt="Overhead studio view of a formatted resume review workspace"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-7 space-y-3 flex-1">
                <div className="flex items-center gap-2 text-[#0F1B3D]">
                  <FileText className="w-5 h-5 text-[#6D28D9]" />
                  <h3 className="font-display text-xl font-semibold">AI Resume Analyzer</h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Upload PDF or DOCX resumes, compare against any of 10 engineering and data roles, review matched vs. missing vs. unverified skills, inspect section-level suggestions, and download a formatted PDF analysis report.
                </p>
              </div>
            </div>

            {/* Marquee Card 2 */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
              <div className="h-56 overflow-hidden bg-slate-100 border-b border-slate-100">
                <FallbackImage
                  src={INTERVIEW_IMG}
                  alt="Student practicing a technical mock interview on a laptop"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="p-7 space-y-3 flex-1">
                <div className="flex items-center gap-2 text-[#0F1B3D]">
                  <Mic className="w-5 h-5 text-[#6D28D9]" />
                  <h3 className="font-display text-xl font-semibold">Mock Interview Mode</h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Answer one written question at a time across technical, HR, project-based, or programming interviews. Receive scoring on technical correctness, relevance, completeness, and clarity of explanation.
                </p>
              </div>
            </div>

            {/* Secondary Capability Tiles */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-7 space-y-3">
              <ClipboardCheck className="w-5 h-5 text-[#6D28D9]" />
              <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">Skill Assessment Quizzes</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Generate 5 to 15 multiple-choice questions calibrated to your target role and difficulty. Verified quiz performance guides your career matches rather than self-reported checklists.
              </p>
            </div>

            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-7 space-y-3">
              <Compass className="w-5 h-5 text-[#6D28D9]" />
              <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">Career Explorer</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Compare recommended paths side by side with clear explanations, matching skills, missing skills, suggested student projects, and learning difficulty—without fabricated job guarantees.
              </p>
            </div>

            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-7 space-y-3">
              <MapIcon className="w-5 h-5 text-[#6D28D9]" />
              <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">Weekly Learning Roadmap</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Choose a 4, 8, or 12-week plan (or custom duration). Track topics, exercises, project assignments, and weekly milestones while updating progress automatically.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-7 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-2xl">
              <div className="w-10 h-10 rounded-xl bg-[#6D28D9]/10 text-[#6D28D9] flex items-center justify-center shrink-0">
                <MessageSquareText className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-semibold text-[#0F1B3D]">
                  Contextual AI Career Mentor
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Ask how to improve your resume, understand Python fundamentals step by step, or decide what to study this week. Every reply uses your saved profile, analysis, assessments, and roadmap history.
                </p>
              </div>
            </div>
            <Link
              to={user ? '/mentor' : '/login'}
              className="px-5 py-2.5 rounded-lg border border-slate-300 text-sm font-medium text-[#0F1B3D] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 self-start md:self-center"
            >
              Ask the Mentor
            </Link>
          </div>
        </div>
      </section>

      {/* Transparent 100-Point Rubric */}
      <section id="rubric" className="max-w-[1200px] mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-sm font-medium text-[#6D28D9]">Transparent Evaluation</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0F1B3D]">
              How your 100-point resume score is calculated.
            </h2>
            <p className="text-slate-600 leading-relaxed">
              No opaque ratings. Every score is computed as the exact sum of five weighted dimensions, with a written explanation referencing specific sections of your uploaded resume.
            </p>
          </div>

          <div className="lg:col-span-7 divide-y divide-slate-200 border-y border-slate-200">
            {RUBRIC.map((item) => (
              <div key={item.index} className="py-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1 max-w-lg">
                  <h3 className="font-display font-semibold text-[#0F1B3D]">
                    {item.index}. {item.name}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.detail}</p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#6D28D9] tabular-nums shrink-0">
                  {item.points}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Workflow & Campus Visual */}
      <section id="workflow" className="bg-[#0F1B3D] text-white py-20">
        <div className="max-w-[1200px] mx-auto px-6 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-sm font-medium text-violet-300">Guided Workflow</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                A structured path from first upload to interview readiness.
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-sm text-slate-300 leading-relaxed">
                Each stage builds on verified data saved in your account so you always know what to prioritize next.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 border-t border-white/15 pt-10">
            {[
              { step: '01', title: 'Upload & Benchmark', desc: 'Upload a PDF or DOCX resume and compare it against your target role rubric.' },
              { step: '02', title: 'Verify Skills', desc: 'Complete role-focused quizzes to identify genuine strengths and knowledge gaps.' },
              { step: '03', title: 'Follow Weekly Plans', desc: 'Generate a personalized 4–12 week roadmap with projects and milestones.' },
              { step: '04', title: 'Practice Interviews', desc: 'Work through written mock interviews and review structured rubric feedback.' },
            ].map((item) => (
              <div key={item.step} className="space-y-2.5">
                <p className="font-mono text-xs text-violet-300 tracking-wide">{item.step}</p>
                <h3 className="font-display text-lg font-semibold text-white">{item.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl overflow-hidden border border-white/10 h-64 sm:h-80">
            <FallbackImage
              src={CAMPUS_IMG}
              alt="College engineering students collaborating in a modern innovation commons"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Honest AI Principles */}
      <section id="principles" className="max-w-[1200px] mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-3">
            <p className="text-sm font-medium text-[#6D28D9]">Built on Evidence</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0F1B3D]">
              Practical guidance without fabricated claims.
            </h2>
          </div>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {[
              'Never invents skills, degrees, internships, or certifications absent from your resume.',
              'Never marks a self-selected skill as mastered until verified through assessment results.',
              'Never guarantees employment or fabricates salary and job-market percentages.',
              'Evaluates written interview answers only—never claims to grade spoken delivery.',
            ].map((rule, i) => (
              <div key={i} className="flex items-start gap-3">
                <Check className="w-4 h-4 text-[#6D28D9] mt-1 shrink-0" />
                <p className="text-sm text-slate-700 leading-relaxed">{rule}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-16 rounded-2xl bg-gradient-to-br from-[#0F1B3D] to-[#2E1A5E] text-white p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Ready to build your personalized career plan?
            </h3>
            <p className="text-sm text-slate-200 leading-relaxed">
              Sign in with Google to analyze your resume, track assessments, and save your progress in your private student workspace.
            </p>
          </div>
          <Link
            to={user ? '/dashboard' : '/login'}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-white text-[#0F1B3D] text-sm font-semibold hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 self-start md:self-center"
          >
            <span>{user ? 'Open Dashboard' : 'Start Now'}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-[#F8F9FC]">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <p className="font-display font-semibold text-[#0F1B3D]">VidyaGuide AI</p>
          <p className="text-xs text-slate-500">
            Your Skills. Your Future. Your AI Career Guide.
          </p>
          <div className="flex items-center gap-5 text-xs">
            <Link to="/login" className="hover:text-[#0F1B3D]">Sign In</Link>
            <a href="#rubric" className="hover:text-[#0F1B3D]">Rubric</a>
            <a href="#principles" className="hover:text-[#0F1B3D]">Principles</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
