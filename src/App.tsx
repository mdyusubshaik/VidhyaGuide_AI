import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  Home,
  FileText,
  ClipboardCheck,
  Map as MapIcon,
  MessageSquareText,
  Mic,
  GraduationCap,
  Upload,
  Sun,
  Moon,
  RotateCcw,
  LogIn,
  LogOut,
  User as UserIcon,
  Loader2,
} from 'lucide-react';
import {
  ROLE_RUBRICS,
  SAMPLE_RESUME_TEXT,
  type InterviewSessionRecord,
  type InterviewTurn,
  type JobMatchResult,
  type LineHelpEntry,
  type MentorMessageRow,
  type QuizResult,
  type ResumeRow,
  type RoadmapRow,
  type StudentRow,
  type VgRole,
} from './shared/vgTypes.ts';
import { vgStorage, type GuestDataSnapshot } from './services/vgStorage.ts';
import { vgFirestore } from './services/vgFirestore.ts';
import { isRateLimitError, vgApi } from './services/vgApi.ts';
import { matchTrustedResources } from './services/vgResources.ts';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { IntakeView } from './components/vg/IntakeView.tsx';
import { DashboardTab, type WorkspaceTabKey } from './components/vg/DashboardTab.tsx';
import { DownloadPdfMenu } from './components/vg/DownloadPdfMenu.tsx';

const ReportTab = lazy(() =>
  import('./components/vg/ReportTab.tsx').then((m) => ({ default: m.ReportTab })),
);
const SkillCheckTab = lazy(() =>
  import('./components/vg/SkillCheckTab.tsx').then((m) => ({ default: m.SkillCheckTab })),
);
const PlanTab = lazy(() =>
  import('./components/vg/PlanTab.tsx').then((m) => ({ default: m.PlanTab })),
);
const MentorTab = lazy(() =>
  import('./components/vg/MentorTab.tsx').then((m) => ({ default: m.MentorTab })),
);
const InterviewTab = lazy(() =>
  import('./components/vg/InterviewTab.tsx').then((m) => ({ default: m.InterviewTab })),
);
import { ProfileModal } from './components/vg/ProfileModal.tsx';
import { ImportDataModal } from './components/vg/ImportDataModal.tsx';
import { EmailAuthModal, type EmailAuthMode } from './components/vg/EmailAuthModal.tsx';
import { VerifyEmailScreen } from './components/vg/VerifyEmailScreen.tsx';
import { NoticeBanner, type NoticeState } from './components/ui/NoticeBanner.tsx';

type TabKey = WorkspaceTabKey;

const THEME_STORAGE_KEY = 'vidyaguide_theme';

const TABS: Array<{ id: TabKey; label: string; shortLabel: string; icon: typeof FileText }> = [
  { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
  { id: 'report', label: 'Report', shortLabel: 'Report', icon: FileText },
  { id: 'quiz', label: 'Skill Check', shortLabel: 'Quiz', icon: ClipboardCheck },
  { id: 'plan', label: 'Plan', shortLabel: 'Plan', icon: MapIcon },
  { id: 'mentor', label: 'Mentor', shortLabel: 'Mentor', icon: MessageSquareText },
  { id: 'interview', label: 'Interview', shortLabel: 'Interview', icon: Mic },
];

function extractFriendlyFirestoreError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'Permission denied while accessing your account data. Please sign in again and retry.';
      }
      if (parsed.error.toLowerCase().includes('quota')) {
        return 'Database daily quota reached. Please try again after quota resets.';
      }
      return parsed.error;
    }
  } catch {
    // not JSON
  }
  return err.message || fallback;
}

function VidyaGuideWorkspace() {
  const {
    user,
    emailVerified,
    authReady,
    signingIn,
    authError,
    signIn,
    signInEmail,
    createAccount,
    sendResetEmail,
    resendVerification,
    refreshEmailVerification,
    signOut,
    clearError,
  } = useAuth();

  const [student, setStudent] = useState<StudentRow | null>(null);
  const [resume, setResume] = useState<ResumeRow | null>(null);
  const [resumeHistory, setResumeHistory] = useState<ResumeRow[]>([]);
  const [roadmap, setRoadmap] = useState<RoadmapRow[]>([]);
  const [mentorMessages, setMentorMessages] = useState<MentorMessageRow[]>([]);
  const [interviewTurns, setInterviewTurns] = useState<InterviewTurn[]>([]);
  const [interviewSessions, setInterviewSessions] = useState<InterviewSessionRecord[]>([]);

  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [editingIntake, setEditingIntake] = useState(false);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [updatingPlan, setUpdatingPlan] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [rateLimitBanner, setRateLimitBanner] = useState<{
    message: string;
    retry: () => void;
  } | null>(null);

  const [profileOpen, setProfileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<EmailAuthMode>('signin');
  const [importOpen, setImportOpen] = useState(false);
  const [importSnapshot, setImportSnapshot] = useState<GuestDataSnapshot | null>(null);
  const [importingData, setImportingData] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const dismissedImportForUidRef = useRef<string | null>(null);

  const openAuthModal = (mode: EmailAuthMode) => {
    clearError();
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    vgApi
      .checkHealth()
      .then((h) => setAiConfigured(h.aiConfigured))
      .catch(() => {});
  }, []);

  const resetWorkspaceState = () => {
    setStudent(null);
    setResume(null);
    setResumeHistory([]);
    setRoadmap([]);
    setMentorMessages([]);
    setInterviewTurns([]);
    setInterviewSessions([]);
    setActiveTab('home');
    setEditingIntake(false);
    setRateLimitBanner(null);
    setProfileOpen(false);
    setImportOpen(false);
    setImportSnapshot(null);
    setImportError(null);
  };

  // Load strictly isolated workspace data whenever auth state settles or changes
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    // Immediately clear previous user's data from screen so nothing leaks across accounts
    resetWorkspaceState();
    setNotice(null);

    if (user && !emailVerified) {
      // Unverified email/password user: hold on Verify your email screen.
      // Do NOT read/write Firestore or delete guest data until verified.
      setLoadingAccount(false);
      return;
    }

    if (user && emailVerified) {
      setLoadingAccount(true);
      vgFirestore
        .loadUserWorkspace(user.uid)
        .then((loaded) => {
          if (cancelled) return;
          setStudent(loaded.student);
          setResumeHistory(loaded.resumes);
          setResume(loaded.resumes.length ? loaded.resumes[loaded.resumes.length - 1] : null);
          setRoadmap(loaded.roadmaps);
          setMentorMessages(loaded.mentorMessages);
          setInterviewTurns(loaded.interviewTurns);
          setInterviewSessions(loaded.interviewSessions);
          if (loaded.resumes.length > 0) {
            setEditingIntake(false);
            setActiveTab('home');
          } else {
            setEditingIntake(true);
          }

          // Check for unimported guest data in this browser — never auto-import or auto-delete
          if (
            dismissedImportForUidRef.current !== user.uid &&
            vgStorage.hasGuestData()
          ) {
            setImportSnapshot(vgStorage.exportGuestSnapshot());
            setImportError(null);
            setImportOpen(true);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setNotice({
            type: 'error',
            message: extractFriendlyFirestoreError(err, 'Unable to load your saved account data.'),
          });
        })
        .finally(() => {
          if (!cancelled) setLoadingAccount(false);
        });
    } else {
      // Signed out / guest demo mode: clear any signed-in session keys,
      // while NEVER deleting unimported guest browser data.
      vgStorage.clearSignedInSessionData();
      const savedGuest = vgStorage.getActiveStudent();
      if (savedGuest) {
        setStudent(savedGuest);
        const history = vgStorage.getResumeHistory(savedGuest.id);
        setResumeHistory(history);
        setResume(history.length ? history[history.length - 1] : null);
        setRoadmap(vgStorage.getRoadmaps(savedGuest.id));
        setMentorMessages(vgStorage.getMentorMessages(savedGuest.id));
        setInterviewTurns(
          vgStorage.getInterviewTurns(savedGuest.id).map(({ student_id: _, ...rest }) => rest),
        );
        setInterviewSessions(vgStorage.getInterviewSessions(savedGuest.id));
      }
      setLoadingAccount(false);
    }

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, emailVerified]);

  useEffect(() => {
    if (authError) {
      setNotice({ type: 'error', message: authError });
    }
  }, [authError]);

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIndex = (index + 1) % TABS.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex !== null) {
      e.preventDefault();
      const targetTab = TABS[nextIndex];
      setActiveTab(targetTab.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  const handleSignOut = async () => {
    // Wipe signed-in app state & session keys immediately; never touch unimported guest data
    resetWorkspaceState();
    setNotice(null);
    dismissedImportForUidRef.current = null;
    vgStorage.clearSignedInSessionData();
    await signOut();
  };

  const handleDeleteAllData = async () => {
    if (!user) return;
    await vgFirestore.deleteAllUserData(user.uid);
    resetWorkspaceState();
    vgStorage.clearSignedInSessionData();
    setNotice({
      type: 'success',
      message: 'All of your account data has been permanently deleted.',
    });
  };

  const handleConfirmImport = async () => {
    if (!user || !importSnapshot) return;
    setImportError(null);
    setImportingData(true);
    try {
      await vgFirestore.importGuestDataIntoAccount(user.uid, user, importSnapshot);
      // Clear browser guest copy ONLY after every single item is confirmed saved in Firestore
      vgStorage.clearGuestData();
      const loaded = await vgFirestore.loadUserWorkspace(user.uid);
      setStudent(loaded.student);
      setResumeHistory(loaded.resumes);
      setResume(loaded.resumes.length ? loaded.resumes[loaded.resumes.length - 1] : null);
      setRoadmap(loaded.roadmaps);
      setMentorMessages(loaded.mentorMessages);
      setInterviewTurns(loaded.interviewTurns);
      setInterviewSessions(loaded.interviewSessions);
      if (loaded.resumes.length > 0) {
        setEditingIntake(false);
        setActiveTab('home');
      } else {
        setEditingIntake(true);
      }
      setImportOpen(false);
      setImportSnapshot(null);
      setNotice({
        type: 'success',
        message: 'Saved browser data was imported into your account and cleared from this browser.',
      });
    } catch (err) {
      setImportError(
        extractFriendlyFirestoreError(err, 'Could not save every item to your account.'),
      );
    } finally {
      setImportingData(false);
    }
  };

  const handleSkipImport = () => {
    if (user) {
      dismissedImportForUidRef.current = user.uid;
    }
    setImportOpen(false);
    setImportSnapshot(null);
    setImportError(null);
  };

  const persistResumeLocalOrRemote = async (updatedResume: ResumeRow) => {
    setResume(updatedResume);
    setResumeHistory((prev) =>
      prev.map((r) => (r.id === updatedResume.id ? updatedResume : r)),
    );
    if (user) {
      await vgFirestore.updateResumeFollowUps(
        user.uid,
        updatedResume.id,
        updatedResume.follow_up_answers,
        updatedResume.weekly_study_hours,
      );
    } else {
      vgStorage.saveResume(updatedResume);
    }
  };

  const handleAnalyze = async (payload: {
    student: { name: string; branch: string; year: string; target_role: VgRole };
    fileName: string;
    resumeText: string;
  }) => {
    setNotice(null);
    setRateLimitBanner(null);
    if (
      !user &&
      payload.resumeText.replace(/\r\n/g, '\n').trim() !==
        SAMPLE_RESUME_TEXT.replace(/\r\n/g, '\n').trim()
    ) {
      setNotice({
        type: 'error',
        message: 'Please sign in with Google to analyze your own resume.',
      });
      return;
    }
    setAnalyzing(true);
    try {
      const res = await vgApi.analyzeResume({
        resumeText: payload.resumeText,
        targetRole: payload.student.target_role,
        student: {
          name: payload.student.name,
          branch: payload.student.branch,
          year: payload.student.year,
        },
      });

      const studentId = student?.id || `stu_${Date.now()}`;
      const resumeId = `res_${Date.now()}`;
      let savedStudent: StudentRow = {
        id: studentId,
        ...payload.student,
      };

      const resumeRow: ResumeRow = {
        id: resumeId,
        student_id: studentId,
        file_name: payload.fileName,
        raw_text: payload.resumeText,
        extracted_json: res.extracted_json,
        score: res.score,
        analysis_json: res.analysis_json,
        breakdown: res.breakdown,
        verified_matches: res.verified_matches,
        dropped_claims: res.dropped_claims,
        detailed_suggestions: res.detailed_suggestions,
        follow_up_questions: res.follow_up_questions,
        follow_up_answers: { weekly_study_hours: '8' },
        weekly_study_hours: 8,
        career_recommendations: res.career_recommendations,
        analyzed_at: new Date().toISOString(),
      };

      const initialWeeks: RoadmapRow[] = res.analysis_json.roadmap.map((w) => {
        const resMatch = matchTrustedResources(w.topic, 2);
        const isMissing = res.analysis_json.missing_skills.some(
          (ms) =>
            w.topic.toLowerCase().includes(ms.toLowerCase()) ||
            ms.toLowerCase().includes(w.topic.toLowerCase()),
        );
        return {
          id: `rm_${studentId}_w${w.week}_${Date.now()}`,
          student_id: studentId,
          week: w.week,
          topic: w.topic,
          why_included: isMissing
            ? `Covers a missing ${savedStudent.target_role} role skill from your resume report.`
            : `Builds core readiness for the ${savedStudent.target_role} target role.`,
          mini_project: `Build a small practice demo applying ${w.topic} and push it to GitHub.`,
          milestone: `Complete practical exercise covering ${w.topic}`,
          tasks: [`Study core concepts of ${w.topic}`, `Build a small demo applying ${w.topic}`],
          estimated_hours: 8,
          status: 'pending',
          resources: resMatch.resources,
          search_phrase: resMatch.search_phrase,
        };
      });

      if (user) {
        savedStudent = await vgFirestore.saveUserProfile(user.uid, user, savedStudent, resumeId);
        resumeRow.student_id = savedStudent.id;
        await vgFirestore.saveResume(user.uid, resumeRow);
        const syncedWeeks = initialWeeks.map((w) => ({ ...w, student_id: savedStudent.id }));
        await vgFirestore.replaceRoadmaps(user.uid, syncedWeeks);
        setResumeHistory((prev) => [...prev, resumeRow]);
        setRoadmap(syncedWeeks);
      } else {
        savedStudent = vgStorage.saveStudent(savedStudent);
        resumeRow.student_id = savedStudent.id;
        vgStorage.saveResume(resumeRow);
        setResumeHistory(vgStorage.getResumeHistory(savedStudent.id));
        const syncedWeeks = initialWeeks.map((w) => ({ ...w, student_id: savedStudent.id }));
        vgStorage.replaceRoadmaps(savedStudent.id, syncedWeeks);
        setRoadmap(syncedWeeks);
      }

      setStudent(savedStudent);
      setResume(resumeRow);
      setEditingIntake(false);
      setActiveTab('home');
      setNotice({
        type: 'success',
        message: `Resume verified and scored (${res.score}/100) for ${savedStudent.target_role}.`,
      });
    } catch (err) {
      if (isRateLimitError(err)) {
        setRateLimitBanner({
          message: err.message,
          retry: () => handleAnalyze(payload),
        });
        return;
      }
      setNotice({
        type: 'error',
        message: extractFriendlyFirestoreError(err, 'Unable to analyze resume.'),
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const regeneratePlan = async (
    currentResume: ResumeRow,
    currentStudent: StudentRow,
    weeksCount: number,
    overrideWeeklyHours?: number,
  ) => {
    setNotice(null);
    setRateLimitBanner(null);
    setUpdatingPlan(true);
    try {
      const effectiveHours = overrideWeeklyHours
        ? Math.max(1, Math.min(60, overrideWeeklyHours))
        : currentResume.weekly_study_hours || 8;

      let resumeToUse = currentResume;
      if (effectiveHours !== currentResume.weekly_study_hours) {
        resumeToUse = {
          ...currentResume,
          weekly_study_hours: effectiveHours,
          follow_up_answers: {
            ...currentResume.follow_up_answers,
            weekly_study_hours: String(effectiveHours),
          },
        };
        await persistResumeLocalOrRemote(resumeToUse);
      }

      const doneWeeks = roadmap
        .filter((w) => w.status === 'done')
        .sort((a, b) => a.week - b.week);
      const pendingTarget = Math.max(2, weeksCount - doneWeeks.length);

      const testedSet = new Set([
        ...(resumeToUse.quiz_result?.weak_topics ?? []),
        ...(resumeToUse.quiz_result?.strong_topics ?? []),
        ...Object.keys(resumeToUse.quiz_result?.skill_levels ?? {}),
      ]);
      const untestedSkills = (ROLE_RUBRICS[currentStudent.target_role] ?? [])
        .map((s) => s.name)
        .filter((name) => !testedSet.has(name));

      const res = await vgApi.generatePlan({
        targetRole: currentStudent.target_role,
        weeklyHours: effectiveHours,
        matchedSkills: resumeToUse.analysis_json.matched_skills,
        missingSkills: resumeToUse.analysis_json.missing_skills,
        followUpAnswers: resumeToUse.follow_up_answers,
        weakQuizTopics: resumeToUse.quiz_result?.weak_topics ?? [],
        strongQuizTopics: resumeToUse.quiz_result?.strong_topics ?? [],
        untestedQuizTopics: resumeToUse.quiz_result ? untestedSkills : [],
        completedTopics: doneWeeks.map((w) => w.topic),
        weeksCount: Math.max(4, pendingTarget),
      });

      const usedWeekNumbers = new Set(doneWeeks.map((w) => w.week));
      const newPending: RoadmapRow[] = [];
      let candidateWeek = 1;
      for (const w of res.weeks.slice(0, pendingTarget)) {
        while (usedWeekNumbers.has(candidateWeek)) {
          candidateWeek += 1;
        }
        usedWeekNumbers.add(candidateWeek);
        newPending.push({
          id: `rm_${currentStudent.id}_w${candidateWeek}_${Date.now()}`,
          student_id: currentStudent.id,
          week: candidateWeek,
          topic: w.topic,
          why_included: w.why_included,
          mini_project: w.mini_project,
          milestone: w.milestone,
          tasks: w.tasks,
          estimated_hours: w.estimated_hours,
          status: 'pending',
          resources: w.resources,
          search_phrase: w.search_phrase,
        });
      }

      const mergedRows = [...doneWeeks, ...newPending].sort((a, b) => a.week - b.week);
      if (user) {
        await vgFirestore.replaceRoadmaps(user.uid, mergedRows);
      } else {
        vgStorage.replaceRoadmaps(currentStudent.id, mergedRows);
      }
      setRoadmap(mergedRows);
      setActiveTab('plan');
      setNotice({
        type: 'success',
        message:
          doneWeeks.length > 0
            ? `Rebuilt pending weeks for ~${effectiveHours} hrs/week while keeping ${doneWeeks.length} completed week${doneWeeks.length === 1 ? '' : 's'}. Your resume score is unchanged.`
            : `Learning plan updated for ~${effectiveHours} hrs/week. Your resume score is unchanged.`,
      });
    } catch (err) {
      if (isRateLimitError(err)) {
        setRateLimitBanner({
          message: err.message,
          retry: () => regeneratePlan(currentResume, currentStudent, weeksCount, overrideWeeklyHours),
        });
        return;
      }
      setNotice({
        type: 'error',
        message: extractFriendlyFirestoreError(err, 'Failed to update learning plan.'),
      });
    } finally {
      setUpdatingPlan(false);
    }
  };

  const handleReschedulePlan = (currentWeek: number) => {
    if (!student) return;
    const startWeek = Math.max(1, Math.floor(currentWeek));
    const doneWeeks = roadmap
      .filter((w) => w.status === 'done')
      .sort((a, b) => a.week - b.week);
    const pendingWeeks = roadmap
      .filter((w) => w.status !== 'done')
      .sort((a, b) => a.week - b.week);

    if (pendingWeeks.length === 0) return;

    const occupied = new Set(doneWeeks.map((w) => w.week));
    let cursor = startWeek;
    const movedPending: RoadmapRow[] = pendingWeeks.map((w) => {
      while (occupied.has(cursor)) cursor += 1;
      occupied.add(cursor);
      const next = { ...w, week: cursor };
      cursor += 1;
      return next;
    });

    const merged = [...doneWeeks, ...movedPending].sort((a, b) => a.week - b.week);
    setRoadmap(merged);
    if (user) {
      void vgFirestore.replaceRoadmaps(user.uid, merged).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to save rescheduled plan.'),
        });
      });
    } else {
      vgStorage.replaceRoadmaps(student.id, merged);
    }
    setNotice({
      type: 'success',
      message: `Moved ${movedPending.length} unfinished week${movedPending.length === 1 ? '' : 's'} forward starting at Week ${movedPending[0]?.week}. Completed weeks stayed unchanged.`,
    });
  };

  const handleSaveFollowUps = async (answers: Record<string, string>, weeklyHours: number) => {
    if (!resume || !student) return;
    const updatedResume: ResumeRow = {
      ...resume,
      follow_up_answers: answers,
      weekly_study_hours: weeklyHours,
    };
    try {
      await persistResumeLocalOrRemote(updatedResume);
      await regeneratePlan(updatedResume, student, Math.max(4, Math.min(12, roadmap.length || 6)));
    } catch (err) {
      setNotice({
        type: 'error',
        message: extractFriendlyFirestoreError(err, 'Failed to save follow-up answers.'),
      });
    }
  };

  const handleQuizComplete = (result: QuizResult) => {
    if (!resume) return;
    const updated = { ...resume, quiz_result: result };
    setResume(updated);
    setResumeHistory((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    if (user) {
      void vgFirestore.saveQuizResult(user.uid, resume.id, result).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to save quiz result.'),
        });
      });
    } else {
      vgStorage.saveResume(updated);
    }
  };

  const handleToggleReportQuestion = (questionKey: string) => {
    if (!resume?.quiz_result) return;
    const current = new Set(resume.quiz_result.reported_question_ids ?? []);
    if (current.has(questionKey)) current.delete(questionKey);
    else current.add(questionKey);
    const reportedIds = Array.from(current);
    const updated: ResumeRow = {
      ...resume,
      quiz_result: {
        ...resume.quiz_result,
        reported_question_ids: reportedIds,
      },
    };
    setResume(updated);
    setResumeHistory((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    if (user) {
      void vgFirestore
        .updateQuizReportedQuestions(user.uid, resume.id, resume.quiz_result, reportedIds)
        .catch((err) => {
          setNotice({
            type: 'error',
            message: extractFriendlyFirestoreError(err, 'Failed to update reported question.'),
          });
        });
    } else {
      vgStorage.saveResume(updated);
    }
  };

  const handleSaveJobMatch = (result: JobMatchResult | undefined) => {
    if (!resume) return;
    const updated = { ...resume, job_match: result };
    setResume(updated);
    setResumeHistory((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    if (user) {
      const op = result
        ? vgFirestore.saveJobMatch(user.uid, resume.id, result)
        : vgFirestore.deleteJobMatches(user.uid, resume.id);
      void op.catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to save job match.'),
        });
      });
    } else {
      vgStorage.saveResume(updated);
    }
  };

  const handleSaveLineHelp = (lineId: string, entry: LineHelpEntry) => {
    if (!resume) return;
    const updated: ResumeRow = {
      ...resume,
      line_help: {
        ...(resume.line_help ?? {}),
        [lineId]: entry,
      },
    };
    setResume(updated);
    setResumeHistory((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    if (user) {
      void vgFirestore.saveLineHelp(user.uid, resume.id, lineId, entry).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to save resume rewrite.'),
        });
      });
    } else {
      vgStorage.saveResume(updated);
    }
  };

  const handleDeleteResume = (resumeId: string) => {
    if (!student) return;
    if (user) {
      void vgFirestore
        .deleteResumeAndSubcollections(user.uid, resumeId)
        .then(() => {
          const remaining = resumeHistory.filter((r) => r.id !== resumeId);
          setResumeHistory(remaining);
          if (resume?.id === resumeId) {
            const next = remaining.length ? remaining[remaining.length - 1] : null;
            setResume(next);
            if (!next) setEditingIntake(true);
          }
          setNotice({ type: 'success', message: 'Removed saved resume upload from history.' });
        })
        .catch((err) => {
          setNotice({
            type: 'error',
            message: extractFriendlyFirestoreError(err, 'Failed to delete resume.'),
          });
        });
    } else {
      const remaining = vgStorage.deleteResume(student.id, resumeId);
      setResumeHistory(remaining);
      if (resume?.id === resumeId) {
        const next = remaining.length ? remaining[remaining.length - 1] : null;
        setResume(next);
        if (!next) setEditingIntake(true);
      }
      setNotice({ type: 'success', message: 'Removed saved resume upload from history.' });
    }
  };

  const handleClearHistory = () => {
    if (!student) return;
    if (user) {
      void Promise.all(
        resumeHistory.map((r) => vgFirestore.deleteResumeAndSubcollections(user.uid, r.id)),
      )
        .then(() => {
          setResumeHistory([]);
          setResume(null);
          setEditingIntake(true);
          setNotice({ type: 'success', message: 'Cleared all saved resume upload history.' });
        })
        .catch((err) => {
          setNotice({
            type: 'error',
            message: extractFriendlyFirestoreError(err, 'Failed to clear resume history.'),
          });
        });
    } else {
      vgStorage.clearResumeHistory(student.id);
      setResumeHistory([]);
      setResume(null);
      setEditingIntake(true);
      setNotice({ type: 'success', message: 'Cleared all saved resume upload history.' });
    }
  };

  const handleToggleDone = (roadmapId: string) => {
    const target = roadmap.find((r) => r.id === roadmapId);
    if (!target) return;
    const nextStatus: 'pending' | 'done' = target.status === 'done' ? 'pending' : 'done';
    const updated = roadmap.map((r) => (r.id === roadmapId ? { ...r, status: nextStatus } : r));
    setRoadmap(updated);
    if (user) {
      void vgFirestore.toggleRoadmapStatus(user.uid, roadmapId, nextStatus).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to update week status.'),
        });
      });
    } else {
      setRoadmap(vgStorage.toggleRoadmapStatus(roadmapId));
    }
  };

  const handleAppendMentor = (msg: MentorMessageRow) => {
    setMentorMessages((prev) => [...prev, msg]);
    if (user) {
      void vgFirestore.appendMentorMessage(user.uid, msg).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to save mentor message.'),
        });
      });
    } else {
      setMentorMessages(vgStorage.appendMentorMessage(msg));
    }
  };

  const handleClearMentor = () => {
    if (!student) return;
    setMentorMessages([]);
    if (user) {
      void vgFirestore.clearMentorMessages(user.uid).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to clear mentor chat.'),
        });
      });
    } else {
      vgStorage.clearMentorMessages(student.id);
    }
  };

  const handleSaveInterviewTurns = (turns: InterviewTurn[]) => {
    if (!student) return;
    setInterviewTurns(turns);
    if (user) {
      void vgFirestore.saveInterviewTurns(user.uid, student.id, turns).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to save interview progress.'),
        });
      });
    } else {
      vgStorage.saveInterviewTurns(student.id, turns);
    }
  };

  const handleSaveInterviewSession = (session: InterviewSessionRecord) => {
    setInterviewSessions((prev) => {
      const idx = prev.findIndex((s) => s.id === session.id);
      const next = idx >= 0 ? prev.map((s) => (s.id === session.id ? session : s)) : [session, ...prev];
      return next.sort((a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0));
    });
    if (user) {
      void vgFirestore.saveInterviewSession(user.uid, session).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to save interview session.'),
        });
      });
    } else {
      setInterviewSessions(vgStorage.saveInterviewSession(session));
    }
  };

  const handleDeleteInterviewSession = (sessionId: string) => {
    if (!student) return;
    setInterviewSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (user) {
      void vgFirestore.deleteInterviewSession(user.uid, sessionId).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to delete interview session.'),
        });
      });
    } else {
      setInterviewSessions(vgStorage.deleteInterviewSession(student.id, sessionId));
    }
  };

  const handleClearInterviewSessions = () => {
    if (!student) return;
    setInterviewSessions([]);
    if (user) {
      void vgFirestore.clearInterviewSessions(user.uid).catch((err) => {
        setNotice({
          type: 'error',
          message: extractFriendlyFirestoreError(err, 'Failed to clear interview history.'),
        });
      });
    } else {
      vgStorage.clearInterviewSessions(student.id);
    }
  };

  const handleGoHome = () => {
    if (user) {
      if (resume) {
        setEditingIntake(false);
        setActiveTab('home');
      }
    } else {
      setEditingIntake(true);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const sessionKey = user?.uid ?? 'guest';
  const showWorkspace = Boolean(student && resume && !editingIntake);
  const currentTabLabel = TABS.find((t) => t.id === activeTab)?.label ?? 'Home';

  if (!authReady || loadingAccount) {
    return (
      <div className="min-h-screen bg-[var(--vg-bg)] text-[var(--vg-ink)] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--vg-primary-text)]" />
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {user ? 'Loading your account...' : 'Loading VidyaGuide...'}
        </p>
      </div>
    );
  }

  if (user && !emailVerified) {
    return (
      <div className="min-h-screen bg-[var(--vg-bg)] text-[var(--vg-ink)] flex flex-col overflow-x-hidden">
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <span className="w-8 h-8 rounded-lg bg-[var(--vg-primary)] text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" />
              </span>
              <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
                VidyaGuide
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-pressed={isDark}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center">
          <VerifyEmailScreen
            email={user.email}
            onResend={resendVerification}
            onCheckVerified={refreshEmailVerification}
            onSignOut={handleSignOut}
          />
        </main>
      </div>
    );
  }

  if (!showWorkspace) {
    return (
      <div className="min-h-screen bg-[var(--vg-bg)] text-[var(--vg-ink)] flex flex-col overflow-x-hidden">
        {/* Single-row top bar for landing & resume upload */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (student && resume) setEditingIntake(false);
              }}
              className="flex items-center gap-2 min-w-0 rounded-lg shrink-0"
              aria-label="VidyaGuide home"
            >
              <span className="w-8 h-8 rounded-lg bg-[var(--vg-primary)] text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" />
              </span>
              <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
                VidyaGuide
              </span>
            </button>

            <nav className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={handleGoHome}
                aria-label={user ? 'Go to Home dashboard' : 'Go to home page'}
                title={user ? 'Home dashboard' : 'Home'}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
              </button>
              {!student || !resume ? (
                <a
                  href="#how-it-works"
                  className="hidden sm:inline text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                >
                  How it works
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingIntake(false)}
                  className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                >
                  Back to workspace
                </button>
              )}

              {user ? (
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className="vg-btn-secondary !py-1.5 !px-3 !text-xs min-h-[36px]"
                >
                  <UserIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Profile</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => openAuthModal('signin')}
                  className="vg-btn-primary !py-1.5 !px-3 !text-xs min-h-[36px]"
                >
                  {signingIn ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Sign in</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsDark((prev) => !prev)}
                aria-pressed={isDark}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </nav>
          </div>
        </header>

        {!aiConfigured && (
          <div className="bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-400/30 px-4 py-2 text-center text-xs text-amber-900 dark:text-amber-200">
            AI features are currently unavailable because the server key is not configured.
          </div>
        )}

        <main className="flex-1">
          {rateLimitBanner && (
            <div className="max-w-[1160px] mx-auto px-4 sm:px-6 pt-6">
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/15 px-4 py-3 text-xs text-amber-950 dark:text-amber-200"
              >
                <span className="leading-relaxed">
                  <strong>Please wait a moment.</strong> {rateLimitBanner.message} Your details were kept.
                </span>
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={rateLimitBanner.retry}
                  className="vg-btn-primary !py-1.5 !px-3 !text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          )}
          {notice && (
            <div className="max-w-[1160px] mx-auto px-4 sm:px-6 pt-6">
              <NoticeBanner
                notice={notice}
                onDismiss={() => {
                  setNotice(null);
                  clearError();
                }}
              />
            </div>
          )}
          <IntakeView
            key={sessionKey}
            initialStudent={student}
            analyzing={analyzing}
            onAnalyze={handleAnalyze}
            onCancel={student && resume ? () => setEditingIntake(false) : undefined}
            onSignIn={!user ? () => openAuthModal('signin') : undefined}
            onCreateAccount={!user ? () => openAuthModal('signup') : undefined}
            onGoogleSignIn={!user ? () => { clearError(); void signIn(); } : undefined}
            signingIn={signingIn}
            isSignedIn={Boolean(user)}
            scrollToForm={Boolean(user && resumeHistory.length === 0)}
          />
        </main>

        {user && (
          <ProfileModal
            open={profileOpen}
            user={user}
            student={student}
            resumeCount={resumeHistory.length}
            onClose={() => setProfileOpen(false)}
            onSignOut={handleSignOut}
            onDeleteAllData={handleDeleteAllData}
          />
        )}

        <EmailAuthModal
          open={authModalOpen && !user}
          initialMode={authModalMode}
          busy={signingIn}
          onClose={() => setAuthModalOpen(false)}
          onSignInEmail={signInEmail}
          onCreateAccount={createAccount}
          onSendResetEmail={sendResetEmail}
          onContinueWithGoogle={async () => {
            await signIn();
            setAuthModalOpen(false);
          }}
        />

        <ImportDataModal
          open={importOpen}
          snapshot={importSnapshot}
          importing={importingData}
          error={importError}
          onImport={handleConfirmImport}
          onSkip={handleSkipImport}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--vg-bg)] text-[var(--vg-ink)] flex overflow-x-hidden">
      {/* Desktop Sidebar Navigation */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800"
      >
        <div className="h-14 px-5 flex items-center border-b border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 rounded-lg min-w-0"
            aria-label="VidyaGuide home"
          >
            <span className="w-8 h-8 rounded-lg bg-[var(--vg-primary)] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </span>
            <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              VidyaGuide
            </span>
          </button>
        </div>

        <nav
          role="tablist"
          aria-orientation="vertical"
          aria-label="Workspace sections"
          className="flex-1 p-3 space-y-1 overflow-y-auto"
        >
          {TABS.map(({ id, label, icon: Icon }, idx) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--vg-primary-soft)] text-[var(--vg-primary-text)]'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar footer: student summary + profile/auth + workspace actions */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
          {student && (
            <div className="px-2 space-y-0.5 min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user ? user.displayName || student.name : student.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user ? user.email : `Guest demo · ${student.target_role}`}
              </p>
            </div>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="vg-btn-secondary flex-1 !py-2 !px-3 !text-xs min-h-[36px]"
              >
                <UserIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Profile</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => openAuthModal('signin')}
              className="vg-btn-primary w-full !py-2 !px-3 !text-xs min-h-[36px]"
            >
              {signingIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <LogIn className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Sign in</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (user) {
                  setEditingIntake(true);
                } else {
                  openAuthModal('signin');
                }
              }}
              className="vg-btn-secondary flex-1 !py-2 !px-3 !text-xs min-h-[36px]"
            >
              {user ? (
                <Upload className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <LogIn className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{user ? 'New resume' : 'Sign in to upload'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-pressed={isDark}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main workspace column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact sticky top bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleGoHome}
              aria-label={user ? 'Go to Home dashboard' : 'Go to home page'}
              title={user ? 'Home dashboard' : 'Home'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleGoHome}
              className="lg:hidden flex items-center gap-2 shrink-0 rounded-lg"
              aria-label={user ? 'VidyaGuide Home dashboard' : 'VidyaGuide home page'}
            >
              <span className="w-7 h-7 rounded-md bg-[var(--vg-primary)] text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
                VidyaGuide
              </span>
            </button>
            <h1 className="hidden lg:block font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {currentTabLabel}
            </h1>
            {student && (
              <span className="hidden lg:inline text-xs text-slate-500 dark:text-slate-400 truncate">
                · {student.target_role}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  aria-label="Open profile"
                  title="Profile"
                  className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
                >
                  <UserIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => openAuthModal('signin')}
                className="lg:hidden vg-btn-primary !py-1.5 !px-2.5 !text-xs min-h-[36px]"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span className="sr-only sm:not-sr-only">Sign in</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-pressed={isDark}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (user) {
                  setEditingIntake(true);
                } else {
                  openAuthModal('signin');
                }
              }}
              aria-label={user ? 'Upload new resume' : 'Sign in to upload'}
              title={user ? 'Upload new resume' : 'Sign in to upload'}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
            >
              {user ? <Upload className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            </button>

            {student && resume && (
              <DownloadPdfMenu
                student={student}
                resume={resume}
                roadmap={roadmap}
                onNotice={setNotice}
              />
            )}
          </div>
        </header>

        {!aiConfigured && (
          <div className="bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-400/30 px-4 py-2 text-center text-xs text-amber-900 dark:text-amber-200">
            AI features are currently unavailable because the server key is not configured.
          </div>
        )}

        <main className="flex-1 max-w-[1080px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 lg:pb-10 space-y-5 min-w-0">
          {rateLimitBanner && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-500/15 px-4 py-3 text-xs text-amber-950 dark:text-amber-200"
            >
              <span className="leading-relaxed">
                <strong>Please wait a moment.</strong> {rateLimitBanner.message}
              </span>
              <button
                type="button"
                disabled={updatingPlan || analyzing}
                onClick={rateLimitBanner.retry}
                className="vg-btn-primary !py-1.5 !px-3 !text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Retry</span>
              </button>
            </div>
          )}

          <NoticeBanner
            notice={notice}
            onDismiss={() => {
              setNotice(null);
              clearError();
            }}
          />

          {student && resume && activeTab === 'home' && (
            <DashboardTab
              key={`${sessionKey}_${resume.id}`}
              student={student}
              resume={resume}
              roadmap={roadmap}
              interviewSessions={interviewSessions}
              onNavigate={setActiveTab}
            />
          )}

          <Suspense
            fallback={
              <div className="vg-card p-10 flex items-center justify-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--vg-primary-text)]" />
                <span>Loading section...</span>
              </div>
            }
          >
            {student && resume && activeTab === 'report' && (
              <ReportTab
                key={`${sessionKey}_${resume.id}`}
                resume={resume}
                roadmap={roadmap}
                resumeHistory={resumeHistory}
                onSaveFollowUps={handleSaveFollowUps}
                onSaveJobMatch={handleSaveJobMatch}
                onSaveLineHelp={handleSaveLineHelp}
                onDeleteResume={handleDeleteResume}
                onClearHistory={handleClearHistory}
                updatingPlan={updatingPlan}
                onGoToQuiz={() => setActiveTab('quiz')}
                isDark={isDark}
              />
            )}

            {student && resume && activeTab === 'quiz' && (
              <SkillCheckTab
                key={`${sessionKey}_${resume.id}`}
                resume={resume}
                onQuizComplete={handleQuizComplete}
                onToggleReportQuestion={handleToggleReportQuestion}
                onUpdatePlanFromQuiz={() =>
                  regeneratePlan(resume, student, Math.max(4, Math.min(12, roadmap.length || 6)))
                }
                updatingPlan={updatingPlan}
              />
            )}

            {student && resume && activeTab === 'plan' && (
              <PlanTab
                key={`${sessionKey}_${resume.id}`}
                resume={resume}
                roadmap={roadmap}
                onToggleDone={handleToggleDone}
                onRegenerate={(weeks, hours) => regeneratePlan(resume, student, weeks, hours)}
                onReschedule={handleReschedulePlan}
                updating={updatingPlan}
              />
            )}

            {student && resume && activeTab === 'mentor' && (
              <MentorTab
                key={`${sessionKey}_${resume.id}`}
                student={student}
                resume={resume}
                roadmap={roadmap}
                messages={mentorMessages}
                onAppend={handleAppendMentor}
                onClear={handleClearMentor}
              />
            )}

            {student && resume && activeTab === 'interview' && (
              <InterviewTab
                key={`${sessionKey}_${resume.id}`}
                studentId={student.id}
                resume={resume}
                sessions={interviewSessions}
                onSaveSession={handleSaveInterviewSession}
                onDeleteSession={handleDeleteInterviewSession}
                onClearSessions={handleClearInterviewSessions}
                turns={interviewTurns}
                onSaveTurns={handleSaveInterviewTurns}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Mobile / Tablet Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-6">
          {TABS.map(({ id, label, shortLabel, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={label}
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[54px] px-0.5 text-[10px] font-medium transition-colors min-w-0 ${
                  active
                    ? 'text-[var(--vg-primary-text)]'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate max-w-full leading-tight">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {user && (
        <ProfileModal
          open={profileOpen}
          user={user}
          student={student}
          resumeCount={resumeHistory.length}
          onClose={() => setProfileOpen(false)}
          onSignOut={handleSignOut}
          onDeleteAllData={handleDeleteAllData}
        />
      )}

      <EmailAuthModal
        open={authModalOpen && !user}
        initialMode={authModalMode}
        busy={signingIn}
        onClose={() => setAuthModalOpen(false)}
        onSignInEmail={signInEmail}
        onCreateAccount={createAccount}
        onSendResetEmail={sendResetEmail}
        onContinueWithGoogle={async () => {
          await signIn();
          setAuthModalOpen(false);
        }}
      />

      <ImportDataModal
        open={importOpen}
        snapshot={importSnapshot}
        importing={importingData}
        error={importError}
        onImport={handleConfirmImport}
        onSkip={handleSkipImport}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <VidyaGuideWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
