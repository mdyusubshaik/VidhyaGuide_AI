import type {
  CareerRecommendation,
  DetailedSuggestion,
  DroppedSkillClaim,
  ExtractedResume,
  FollowUpQuestion,
  InterviewEvaluation,
  InterviewQuestion,
  InterviewQuestionCategory,
  JobMatchResult,
  LineHelpAnswers,
  LineRewriteViolation,
  QuizDifficulty,
  QuizQuestion,
  ScoreBreakdown,
  StrictAnalysisJson,
  TrustedResource,
  VerifiedSkillMatch,
  VgRole,
} from '../shared/vgTypes.ts';
import { getOptionalIdToken } from '../lib/firebase.ts';

async function buildAuthHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const token = await getOptionalIdToken();
  if (token) {
    return { ...extra, Authorization: `Bearer ${token}` };
  }
  return extra;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 48_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('The request took too long and timed out. Please try again.', { cause: err });
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export class RateLimitError extends Error {
  readonly status = 429;
  readonly retryAfterSeconds?: number;

  constructor(message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'RateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function isRateLimitError(err: unknown): err is RateLimitError {
  return err instanceof RateLimitError;
}

function formatWaitHint(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) {
    return 'Please wait a moment and click Retry.';
  }
  if (seconds < 120) {
    return `Please wait about ${seconds} second${seconds === 1 ? '' : 's'} and click Retry.`;
  }
  const mins = Math.ceil(seconds / 60);
  return `Please wait about ${mins} minute${mins === 1 ? '' : 's'} and click Retry.`;
}

async function postJson<T>(url: string, body: unknown, timeoutMs = 48_000): Promise<T> {
  const headers = await buildAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    },
    timeoutMs,
  );
  let payload: Record<string, unknown> = {};
  try {
    payload = await res.json();
  } catch {
    // ignore non-json
  }
  if (!res.ok) {
    if (res.status === 429) {
      const headerVal = Number(res.headers.get('Retry-After'));
      const bodyVal = typeof payload.retryAfterSeconds === 'number' ? payload.retryAfterSeconds : NaN;
      const retryAfterSeconds = Number.isFinite(headerVal) && headerVal > 0
        ? Math.ceil(headerVal)
        : Number.isFinite(bodyVal) && bodyVal > 0
          ? Math.ceil(bodyVal)
          : undefined;
      const baseMsg =
        typeof payload.error === 'string' && payload.error.trim()
          ? payload.error.trim()
          : 'Too many requests right now.';
      throw new RateLimitError(`${baseMsg} ${formatWaitHint(retryAfterSeconds)}`, retryAfterSeconds);
    }
    throw new Error(
      typeof payload.error === 'string' ? payload.error : `Request failed (${res.status})`,
    );
  }
  return payload as T;
}

export const vgApi = {
  async checkHealth(): Promise<{ aiConfigured: boolean }> {
    const res = await fetchWithTimeout('/api/health', {}, 8_000);
    if (!res.ok) return { aiConfigured: true };
    const data = await res.json();
    return { aiConfigured: Boolean(data.aiConfigured) };
  },

  async extractFile(file: File): Promise<{ fileName: string; text: string }> {
    const form = new FormData();
    form.append('resume', file);
    const headers = await buildAuthHeaders();
    const res = await fetchWithTimeout('/api/vg/extract', { method: 'POST', headers, body: form }, 20_000);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(typeof data.error === 'string' ? data.error : 'Unable to extract text from file.');
    }
    return data as { fileName: string; text: string };
  },

  analyzeResume: (payload: {
    resumeText: string;
    targetRole: VgRole;
    student: { name: string; branch: string; year: string };
  }) =>
    postJson<{
      extracted_json: ExtractedResume;
      score: number;
      breakdown: ScoreBreakdown;
      verified_matches: VerifiedSkillMatch[];
      dropped_claims: DroppedSkillClaim[];
      missing_skills: string[];
      detailed_suggestions: DetailedSuggestion[];
      follow_up_questions: FollowUpQuestion[];
      career_recommendations: CareerRecommendation[];
      analysis_json: StrictAnalysisJson;
    }>('/api/vg/analyze', payload),

  generateQuiz: (payload: {
    targetRole: VgRole;
    matchedSkills: string[];
    missingSkills: string[];
    count: number;
  }) => postJson<{ questions: QuizQuestion[] }>('/api/vg/quiz', payload),

  generatePlan: (payload: {
    targetRole: VgRole;
    weeklyHours: number;
    matchedSkills: string[];
    missingSkills: string[];
    followUpAnswers: Record<string, string>;
    weakQuizTopics: string[];
    strongQuizTopics: string[];
    untestedQuizTopics?: string[];
    completedTopics?: string[];
    weeksCount: number;
  }) =>
    postJson<{
      weeks: Array<{
        week: number;
        topic: string;
        why_included?: string;
        mini_project?: string;
        milestone: string;
        tasks: string[];
        estimated_hours: number;
        resources?: TrustedResource[];
        search_phrase?: string;
      }>;
    }>('/api/vg/plan', payload),

  mentorChat: (payload: {
    message: string;
    contextSummary: string;
    history: Array<{ role: 'student' | 'mentor'; content: string }>;
  }) => postJson<{ reply: string }>('/api/vg/mentor', payload),

  startInterview: (payload: {
    targetRole: VgRole;
    matchedSkills: string[];
    missingSkills: string[];
    projectDetails: string[];
    experienceDetails: string[];
  }) => postJson<{ questions: InterviewQuestion[] }>('/api/vg/interview/start', payload),

  interviewFeedback: (payload: {
    targetRole: VgRole;
    category: InterviewQuestionCategory;
    question: string;
    answer: string;
    isMissingSkill?: boolean;
  }) => postJson<{ feedback: InterviewEvaluation }>('/api/vg/interview/feedback', payload),

  matchJobDescription: (payload: {
    jobDescription: string;
    resumeText: string;
    extractedResume?: ExtractedResume;
  }) => postJson<{ match: JobMatchResult }>('/api/vg/job-match', payload),

  rewriteResumeLine: (payload: { originalLine: string; answers: LineHelpAnswers }) =>
    postJson<{
      verified: boolean;
      rewrite?: string;
      rejected_reason?: string;
      violations?: LineRewriteViolation[];
    }>('/api/vg/rewrite-line', payload),

  nextAdaptiveQuestion: (payload: {
    targetRole: VgRole;
    skill: string;
    difficulty: QuizDifficulty;
    questionNumber: number;
    askedQuestions: string[];
  }) => postJson<{ question: QuizQuestion; source: 'ai' | 'fallback' }>('/api/vg/quiz/next', payload, 48_000),
};
