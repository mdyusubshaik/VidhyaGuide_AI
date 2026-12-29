import { authFetch } from '../lib/firebase.ts';
import type { StudentProfile } from '../shared/constants.ts';

async function parseJson<T>(res: Response): Promise<T> {
  let payload: Record<string, unknown> = {};
  try {
    payload = await res.json();
  } catch {
    // Non-JSON response fallback
  }
  if (!res.ok) {
    const message = typeof payload.error === 'string' ? payload.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export const api = {
  // Profile
  getProfile: async () => parseJson<{ profile: StudentProfile }>(await authFetch('/api/students/profile')),
  updateProfile: async (data: Partial<StudentProfile>) =>
    parseJson<{ profile: StudentProfile; message: string }>(
      await authFetch('/api/students/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    ),
  deleteAllStudentData: async () =>
    parseJson<{ message: string }>(await authFetch('/api/students/data', { method: 'DELETE' })),

  // Resume
  getResume: async () =>
    parseJson<{
      resume: Record<string, unknown> | null;
      history: Array<{
        id: number;
        fileName: string;
        targetRole: string;
        score: number | null;
        isActive: boolean;
        uploadedAt: string;
        analyzedAt: string | null;
      }>;
    }>(await authFetch('/api/resume')),
  uploadResume: async (file: File, targetRole: string) => {
    const formData = new FormData();
    formData.append('resume', file);
    formData.append('targetRole', targetRole);
    return parseJson<{ resume: Record<string, unknown>; message: string }>(
      await authFetch('/api/resume/upload', { method: 'POST', body: formData }),
    );
  },
  analyzeResume: async (targetRole: string) =>
    parseJson<{
      resume: Record<string, unknown>;
      extracted: Record<string, unknown>;
      analysis: Record<string, unknown>;
    }>(
      await authFetch('/api/resume/analyze', {
        method: 'POST',
        body: JSON.stringify({ targetRole }),
      }),
    ),
  deleteResume: async () =>
    parseJson<{ message: string }>(await authFetch('/api/resume', { method: 'DELETE' })),

  // Assessment
  generateAssessment: async (payload: {
    targetRole: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    questionCount: number;
  }) =>
    parseJson<{
      assessmentId: number;
      targetRole: string;
      difficulty: string;
      questions: Array<{
        id: number;
        category: string;
        difficulty: string;
        question: string;
        options: string[];
        skill_tag: string;
      }>;
    }>(
      await authFetch('/api/assessment/generate', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    ),
  submitAssessment: async (assessmentId: number, answers: Record<string, number>) =>
    parseJson<{ assessment: Record<string, unknown>; results: Record<string, unknown> }>(
      await authFetch('/api/assessment/submit', {
        method: 'POST',
        body: JSON.stringify({ assessmentId, answers }),
      }),
    ),
  getAssessmentResults: async () =>
    parseJson<{ results: Array<Record<string, unknown>> }>(
      await authFetch('/api/assessment/results'),
    ),

  // Career Recommendations
  generateRecommendations: async () =>
    parseJson<{ recommendations: Array<Record<string, unknown>> }>(
      await authFetch('/api/career/recommend', { method: 'POST' }),
    ),
  getRecommendations: async () =>
    parseJson<{ recommendations: Array<Record<string, unknown>> }>(
      await authFetch('/api/career/recommendations'),
    ),

  // Roadmap
  getRoadmap: async () =>
    parseJson<{
      roadmap: { id: number; targetRole: string; durationWeeks: number; summary: string; createdAt: string } | null;
      tasks: Array<Record<string, unknown>>;
    }>(await authFetch('/api/roadmap')),
  generateRoadmap: async (targetRole: string, durationWeeks: number) =>
    parseJson<{
      roadmap: { id: number; targetRole: string; durationWeeks: number; summary: string; createdAt: string };
      tasks: Array<Record<string, unknown>>;
    }>(
      await authFetch('/api/roadmap/generate', {
        method: 'POST',
        body: JSON.stringify({ targetRole, durationWeeks }),
      }),
    ),
  updateRoadmapTask: async (taskId: number, status: 'pending' | 'in_progress' | 'completed') =>
    parseJson<{ task: Record<string, unknown> }>(
      await authFetch(`/api/roadmap/tasks/${taskId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }),
    ),

  // Mentor Chat
  getMentorHistory: async () =>
    parseJson<{
      history: Array<{ id: number; message: string; response: string; createdAt: string }>;
    }>(await authFetch('/api/mentor/history')),
  sendMentorMessage: async (message: string) =>
    parseJson<{
      conversation: { id: number; message: string; response: string; createdAt: string };
    }>(
      await authFetch('/api/mentor/chat', {
        method: 'POST',
        body: JSON.stringify({ message }),
      }),
    ),
  clearMentorHistory: async () =>
    parseJson<{ message: string }>(await authFetch('/api/mentor/history', { method: 'DELETE' })),

  // Mock Interview
  startInterview: async (payload: {
    targetRole: string;
    experienceLevel: string;
    interviewType: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    totalQuestions: number;
  }) =>
    parseJson<{
      session: {
        id: number;
        targetRole: string;
        experienceLevel: string;
        interviewType: string;
        difficulty: string;
        totalQuestions: number;
        currentQuestionIndex: number;
        status: string;
      };
      currentQuestion: { id: number; topic: string; question: string; focus_points: string[] };
    }>(
      await authFetch('/api/interview/start', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    ),
  submitInterviewAnswer: async (sessionId: number, answer: string) =>
    parseJson<{
      evaluation: {
        score: number;
        technical_correctness: number;
        relevance: number;
        completeness: number;
        clarity: number;
        strengths: string[];
        improvements: string[];
        suggested_better_answer: string;
      };
      isCompleted: boolean;
      nextQuestion: { id: number; topic: string; question: string; focus_points: string[] } | null;
      currentQuestionIndex: number;
      totalQuestions: number;
      overallScore: number | null;
      finalReport: {
        summary: string;
        overall_strengths: string[];
        priority_improvements: string[];
        recommended_next_steps: string[];
      } | null;
      sessionId: number;
    }>(
      await authFetch('/api/interview/answer', {
        method: 'POST',
        body: JSON.stringify({ sessionId, answer }),
      }),
    ),
  getInterviewReport: async (sessionId?: number) => {
    const query = sessionId ? `?sessionId=${encodeURIComponent(String(sessionId))}` : '';
    return parseJson<{
      report: Record<string, unknown> | null;
      history: Array<Record<string, unknown>>;
    }>(await authFetch(`/api/interview/report${query}`));
  },

  // Analytics
  getDashboard: async () => parseJson<Record<string, unknown>>(await authFetch('/api/analytics/dashboard')),
};
