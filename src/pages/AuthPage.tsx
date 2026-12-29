import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GraduationCap, ArrowLeft, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { FallbackImage } from '../components/ui/FallbackImage.tsx';
import { NoticeBanner } from '../components/ui/NoticeBanner.tsx';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, loading, signIn, authError, clearError } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/dashboard';

  if (!loading && user) {
    return <Navigate to={from} replace />;
  }

  const handleGoogleAuth = async () => {
    setSubmitting(true);
    try {
      await signIn();
      navigate(from, { replace: true });
    } catch {
      // AuthContext stores error message for display
    } finally {
      setSubmitting(false);
    }
  };

  const isRegister = mode === 'register';

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Visual Side Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#0F1B3D] text-white flex-col justify-between p-12 overflow-hidden">
        <FallbackImage
          src="/src/assets/images/campus_career_roadmap_1798449565340.jpg"
          alt="University students collaborating on career planning"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F1B3D] via-[#0F1B3D]/70 to-[#0F1B3D]/50" />

        <div className="relative z-10 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#6D28D9] to-[#4F46E5] flex items-center justify-center">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <span className="font-display font-bold text-lg tracking-tight">VidyaGuide AI</span>
        </div>

        <div className="relative z-10 space-y-4 max-w-md">
          <h2 className="font-display text-3xl font-bold leading-tight">
            Your Skills. Your Future. Your AI Career Guide.
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed">
            Analyze your resume against 10 real engineering and data roles, verify skills through targeted assessments, follow weekly roadmaps, and practice written mock interviews in your private workspace.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-300">
          <ShieldCheck className="w-4 h-4 text-violet-300 shrink-0" />
          <span>Every student account is isolated so only you can view your saved records.</span>
        </div>
      </div>

      {/* Form Panel */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-[#F8F9FC]">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0F1B3D] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to home</span>
          </Link>
          <span className="font-display font-bold text-[#0F1B3D] lg:hidden">VidyaGuide AI</span>
        </div>

        <div className="w-full max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-8 space-y-6 my-10">
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F1B3D]">
              {isRegister ? 'Create your student account' : 'Welcome back'}
            </h1>
            <p className="text-sm text-slate-600">
              {isRegister
                ? 'Continue with Google to initialize your private VidyaGuide AI career profile.'
                : 'Sign in with Google to access your resumes, assessments, roadmaps, and mentor history.'}
            </p>
          </div>

          {authError && (
            <NoticeBanner notice={{ type: 'error', message: authError }} onDismiss={clearError} />
          )}

          <button
            type="button"
            onClick={handleGoogleAuth}
            disabled={submitting || loading}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-[#0F1B3D] text-white text-sm font-semibold hover:bg-[#1E2E5C] disabled:opacity-60 transition-colors"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>
              {submitting
                ? 'Opening sign-in...'
                : isRegister
                  ? 'Register with Google'
                  : 'Sign in with Google'}
            </span>
          </button>

          <p className="text-xs text-slate-500 leading-relaxed border-t border-slate-100 pt-4">
            Google sign-in is enabled for secure, passwordless authentication via Firebase. Once signed in, you can complete your college, branch, academic year, and target job role inside My Profile.
          </p>

          <div className="text-sm text-center text-slate-600">
            {isRegister ? (
              <>
                Already have an account?{' '}
                <Link to="/login" className="font-semibold text-[#6D28D9] hover:underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New to VidyaGuide AI?{' '}
                <Link to="/register" className="font-semibold text-[#6D28D9] hover:underline">
                  Create an account
                </Link>
              </>
            )}
          </div>
        </div>

        <p className="text-xs text-center text-slate-500">
          Your resume files and personal profile remain private and can be deleted anytime from Settings.
        </p>
      </div>
    </div>
  );
}
