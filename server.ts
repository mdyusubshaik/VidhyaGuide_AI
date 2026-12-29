import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { eq, and, desc, asc } from 'drizzle-orm';

import { db } from './src/db/index.ts';
import {
  students,
  resumes,
  assessments,
  careerRecommendations,
  roadmaps,
  roadmapTasks,
  mentorConversations,
  interviewSessions,
} from './src/db/schema.ts';
import { getOrCreateStudent, getStudentContext } from './src/db/students.ts';
import { requireAuth, optionalVerifiedAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  MAX_RESUME_BYTES,
  validateResumeFile,
  extractResumeText,
} from './src/services/resumeParser.ts';
import { buildStudentContextSummary } from './src/services/contextBuilder.ts';
import {
  analyzeResumeWithGemini,
  generateAssessmentWithGemini,
  generateCareerRecommendationsWithGemini,
  generateRoadmapWithGemini,
  chatWithMentor,
  generateInterviewQuestionsWithGemini,
  evaluateInterviewAnswerWithGemini,
  generateInterviewReportWithGemini,
} from './src/services/gemini.ts';
import { SAMPLE_RESUME_TEXT, VG_ROLES, type VgRole } from './src/shared/vgTypes.ts';
import {
  evaluateJobMatchInCode,
  evaluateResumeInCode,
  verifyLineRewriteInCode,
} from './src/services/vgScoring.ts';
import {
  extractResumeAndGuidance,
  extractJobDescriptionSkills,
  generateVgQuiz,
  generateAdaptiveQuizQuestion,
  generateVgPlan,
  runVgMentorChat,
  generateVgInterviewQuestions,
  evaluateVgInterviewAnswer,
  rewriteResumeLineWithGemini,
} from './src/services/vgGemini.ts';
import {
  getFallbackQuestion,
  normalizeQuestionText,
  validateAndNormalizeQuestion,
} from './src/services/vgQuizBank.ts';
import { matchTrustedResources } from './src/services/vgResources.ts';
import {
  buildDeterministicEvaluation,
  classifyPrecheckAnswer,
  computeInterviewRubricInCode,
  normalizeInterviewQuestions,
  verifyQuotedWordsInAnswer,
} from './src/services/vgInterview.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] ?? 3000);

app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment and try again.' },
});

// Tighter rate limits for Gemini-backed generation endpoints (per visitor IP via trust proxy = 1)
function sendRateLimitResponse(res: Response, windowMs: number, message: string) {
  const retryAfterHeader = res.getHeader('Retry-After');
  const parsed = typeof retryAfterHeader === 'string' || typeof retryAfterHeader === 'number'
    ? Number(retryAfterHeader)
    : NaN;
  const retryAfterSeconds = Number.isFinite(parsed) && parsed > 0
    ? Math.ceil(parsed)
    : Math.max(1, Math.round(windowMs / 1000));
  res.status(429).json({
    error: message,
    rateLimited: true,
    retryAfterSeconds,
  });
}

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    sendRateLimitResponse(
      res,
      60 * 1000,
      'You are making requests a little quickly — please wait a moment and try again.',
    ),
});

const aiHourlyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) =>
    sendRateLimitResponse(
      res,
      60 * 60 * 1000,
      'You have reached the hourly AI limit — please wait a little while and try again.',
    ),
});

// Input payload byte limit middleware for AI routes (returns 413 before calling Gemini)
function aiPayloadLimit(maxBytes: number) {
  return (req: Request, res: Response, next: express.NextFunction) => {
    const sizeBytes = Buffer.byteLength(JSON.stringify(req.body ?? {}), 'utf8');
    if (sizeBytes > maxBytes) {
      res.status(413).json({
        error: `Request input is too large (max ${Math.round(maxBytes / 1024)} KB). Please shorten your text and try again.`,
      });
      return;
    }
    next();
  };
}

const aiGuard = [aiLimiter, aiHourlyLimiter, aiPayloadLimit(48 * 1024)];
const aiLargeInputGuard = [aiLimiter, aiHourlyLimiter, aiPayloadLimit(120 * 1024)];

app.use('/api', apiLimiter);

// Multer in-memory upload (never writes untrusted files to disk or executes them)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES },
});

// Helper to handle errors safely without exposing internal DB or SDK details
function sendError(res: Response, err: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, err);
  const rawMsg = err instanceof Error ? err.message : fallbackMessage;
  const lower = rawMsg.toLowerCase();

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    res.status(429).json({
      error: 'The AI service is busy right now. Please wait a moment and try again.',
      rateLimited: true,
      retryAfterSeconds: 30,
    });
    return;
  }

  if (
    lower.includes('gemini_api_key') ||
    lower.includes('not configured') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied')
  ) {
    res.status(503).json({
      error: 'AI service is unavailable. Please verify GEMINI_API_KEY in the Secrets panel.',
    });
    return;
  }

  if (
    lower.includes('econnrefused') ||
    lower.includes('unable to access student profile') ||
    lower.includes('unable to load student career context') ||
    lower.includes('relation "') ||
    lower.includes('database')
  ) {
    res.status(503).json({
      error: 'Database service is not connected right now. The main VidyaGuide workspace remains available.',
    });
    return;
  }

  const isSafeUserMsg =
    rawMsg.startsWith('AI ') ||
    rawMsg.startsWith('The AI ') ||
    rawMsg.startsWith('Please ') ||
    rawMsg.startsWith('Mentor ');
  res.status(500).json({ error: isSafeUserMsg ? rawMsg : fallbackMessage });
}

// Health endpoint (does not probe DB at boot or expose secrets)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'VidyaGuide AI',
    aiConfigured: Boolean(process.env['GEMINI_API_KEY']),
  });
});

// ==========================================
// Authentication & Student Profile Routes
// ==========================================

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const student = await getOrCreateStudent(uid, email, name);
    res.json({ student, aiConfigured: Boolean(process.env['GEMINI_API_KEY']) });
  } catch (err) {
    sendError(res, err, 'Failed to load authenticated student profile.');
  }
});

app.get('/api/students/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : undefined,
    );
    res.json({ profile: student });
  } catch (err) {
    sendError(res, err, 'Failed to fetch student profile.');
  }
});

const ProfileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  college: z.string().trim().max(180).optional(),
  degree: z.string().trim().max(120).optional(),
  branch: z.string().trim().max(120).optional(),
  academicYear: z.string().trim().max(60).optional(),
  graduationYear: z.string().trim().max(10).optional(),
  technicalSkills: z.array(z.string().trim().min(1).max(60)).max(60).optional(),
  interests: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
  preferredDomain: z.string().trim().max(120).optional(),
  targetRole: z.string().trim().min(2).max(100).optional(),
  learningPreferences: z.string().trim().max(100).optional(),
});

app.put('/api/students/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = ProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check your profile fields and try again.', details: parsed.error.issues });
      return;
    }
    const student = await getOrCreateStudent(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : undefined,
    );

    const [updated] = await db
      .update(students)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(students.id, student.id))
      .returning();

    res.json({ profile: updated, message: 'Profile updated successfully.' });
  } catch (err) {
    sendError(res, err, 'Failed to update student profile.');
  }
});

app.delete('/api/students/data', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    await Promise.all([
      db.delete(resumes).where(eq(resumes.studentId, student.id)),
      db.delete(assessments).where(eq(assessments.studentId, student.id)),
      db.delete(careerRecommendations).where(eq(careerRecommendations.studentId, student.id)),
      db.delete(roadmaps).where(eq(roadmaps.studentId, student.id)),
      db.delete(mentorConversations).where(eq(mentorConversations.studentId, student.id)),
      db.delete(interviewSessions).where(eq(interviewSessions.studentId, student.id)),
    ]);
    res.json({ message: 'All saved career records have been deleted.' });
  } catch (err) {
    sendError(res, err, 'Failed to delete personal data.');
  }
});

// ==========================================
// Resume Upload, Extraction & Analysis Routes
// ==========================================

app.post(
  '/api/resume/upload',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('resume')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'Resume file must be 5 MB or smaller.' });
          return;
        }
        res.status(400).json({ error: 'Unable to process uploaded file.' });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a PDF or DOCX resume file to upload.' });
        return;
      }

      const validation = validateResumeFile(file.originalname, file.mimetype, file.buffer);
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      let rawText = '';
      try {
        rawText = await extractResumeText(file.buffer, validation.kind);
      } catch (parseErr) {
        console.error('Resume extraction error:', parseErr);
        res.status(400).json({
          error: 'Could not extract readable text from this file. Please ensure it is not password-protected or scanned as an image.',
        });
        return;
      }

      if (rawText.length < 40) {
        res.status(400).json({
          error: 'The uploaded document contains very little readable text. Please upload a text-based PDF or DOCX resume.',
        });
        return;
      }

      const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
      const targetRole =
        typeof req.body?.targetRole === 'string' && req.body.targetRole.trim()
          ? req.body.targetRole.trim().slice(0, 100)
          : student.targetRole;

      // Mark previous resumes inactive so score history remains intact while replacing active resume
      await db
        .update(resumes)
        .set({ isActive: false })
        .where(and(eq(resumes.studentId, student.id), eq(resumes.isActive, true)));

      const safeFileName = file.originalname.replace(/[^\w.\- ()]/g, '_').slice(0, 180);

      const [saved] = await db
        .insert(resumes)
        .values({
          studentId: student.id,
          fileName: safeFileName,
          mimeType: file.mimetype,
          fileSize: file.size,
          rawText,
          targetRole,
          isActive: true,
        })
        .returning();

      res.status(201).json({
        resume: saved,
        message: 'Resume uploaded and text extracted successfully.',
      });
    } catch (err) {
      sendError(res, err, 'Failed to upload resume.');
    }
  },
);

app.get('/api/resume', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const [activeResume] = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.studentId, student.id), eq(resumes.isActive, true)))
      .orderBy(desc(resumes.uploadedAt))
      .limit(1);

    const history = await db
      .select({
        id: resumes.id,
        fileName: resumes.fileName,
        targetRole: resumes.targetRole,
        score: resumes.score,
        isActive: resumes.isActive,
        uploadedAt: resumes.uploadedAt,
        analyzedAt: resumes.analyzedAt,
      })
      .from(resumes)
      .where(eq(resumes.studentId, student.id))
      .orderBy(desc(resumes.uploadedAt))
      .limit(12);

    res.json({ resume: activeResume ?? null, history });
  } catch (err) {
    sendError(res, err, 'Failed to load resume.');
  }
});

const AnalyzeResumeSchema = z.object({
  targetRole: z.string().trim().min(2).max(100),
});

app.post('/api/resume/analyze', requireAuth, ...aiGuard, async (req: AuthRequest, res) => {
  try {
    const parsed = AnalyzeResumeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please select a target job role.' });
      return;
    }

    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const [activeResume] = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.studentId, student.id), eq(resumes.isActive, true)))
      .orderBy(desc(resumes.uploadedAt))
      .limit(1);

    if (!activeResume) {
      res.status(404).json({ error: 'Please upload a PDF or DOCX resume before running analysis.' });
      return;
    }

    const result = await analyzeResumeWithGemini(activeResume.rawText, parsed.data.targetRole);

    const [updated] = await db
      .update(resumes)
      .set({
        targetRole: parsed.data.targetRole,
        extractedJson: result.extracted as unknown as Record<string, unknown>,
        analysisJson: result.analysis as unknown as Record<string, unknown>,
        score: result.analysis.resume_score,
        analyzedAt: new Date(),
      })
      .where(and(eq(resumes.id, activeResume.id), eq(resumes.studentId, student.id)))
      .returning();

    // Update student targetRole to match their chosen target role
    await db
      .update(students)
      .set({ targetRole: parsed.data.targetRole, updatedAt: new Date() })
      .where(eq(students.id, student.id));

    res.json({
      resume: updated,
      extracted: result.extracted,
      analysis: result.analysis,
    });
  } catch (err) {
    sendError(res, err, 'Failed to analyze resume.');
  }
});

app.get('/api/resume/analysis', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const [activeResume] = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.studentId, student.id), eq(resumes.isActive, true)))
      .orderBy(desc(resumes.uploadedAt))
      .limit(1);

    if (!activeResume || !activeResume.analysisJson) {
      res.json({ analysis: null, extracted: null, resume: activeResume ?? null });
      return;
    }

    res.json({
      resume: activeResume,
      extracted: activeResume.extractedJson,
      analysis: activeResume.analysisJson,
    });
  } catch (err) {
    sendError(res, err, 'Failed to fetch resume analysis.');
  }
});

app.delete('/api/resume', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    await db
      .delete(resumes)
      .where(and(eq(resumes.studentId, student.id), eq(resumes.isActive, true)));
    res.json({ message: 'Active resume and extracted text deleted.' });
  } catch (err) {
    sendError(res, err, 'Failed to delete resume.');
  }
});

// ==========================================
// Skill Assessment Routes
// ==========================================

const GenerateAssessmentSchema = z.object({
  targetRole: z.string().trim().min(2).max(100),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']).default('Intermediate'),
  questionCount: z.number().int().min(5).max(15).default(8),
});

app.post('/api/assessment/generate', requireAuth, ...aiGuard, async (req: AuthRequest, res) => {
  try {
    const parsed = GenerateAssessmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assessment settings. Choose 5 to 15 questions.' });
      return;
    }

    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const questions = await generateAssessmentWithGemini(
      parsed.data.targetRole,
      parsed.data.difficulty,
      parsed.data.questionCount,
      student.technicalSkills ?? [],
    );

    const [created] = await db
      .insert(assessments)
      .values({
        studentId: student.id,
        targetRole: parsed.data.targetRole,
        difficulty: parsed.data.difficulty,
        questionCount: questions.length,
        questionsJson: questions as unknown as Array<Record<string, unknown>>,
        status: 'in_progress',
      })
      .returning();

    // Strip correct_index and explanation before sending active quiz to client
    const clientQuestions = questions.map(({ id, category, difficulty, question, options, skill_tag }) => ({
      id,
      category,
      difficulty,
      question,
      options,
      skill_tag,
    }));

    res.status(201).json({
      assessmentId: created.id,
      targetRole: created.targetRole,
      difficulty: created.difficulty,
      questions: clientQuestions,
    });
  } catch (err) {
    sendError(res, err, 'Failed to generate skill assessment.');
  }
});

const SubmitAssessmentSchema = z.object({
  assessmentId: z.number().int().positive(),
  answers: z.record(z.string(), z.number().int().min(0).max(3)),
});

app.post('/api/assessment/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = SubmitAssessmentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assessment submission format.' });
      return;
    }

    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const [assessment] = await db
      .select()
      .from(assessments)
      .where(and(eq(assessments.id, parsed.data.assessmentId), eq(assessments.studentId, student.id)))
      .limit(1);

    if (!assessment) {
      res.status(404).json({ error: 'Assessment not found.' });
      return;
    }

    type StoredQuestion = {
      id: number;
      category: string;
      difficulty: string;
      question: string;
      options: string[];
      correct_index: number;
      explanation: string;
      skill_tag: string;
    };

    const questions = assessment.questionsJson as unknown as StoredQuestion[];
    let correctCount = 0;
    const topicMap = new Map<string, { correct: number; total: number }>();
    const skillMap = new Map<string, { correct: number; total: number }>();

    const evaluated = questions.map((q) => {
      const selected = parsed.data.answers[String(q.id)];
      const isCorrect = typeof selected === 'number' && selected === q.correct_index;
      if (isCorrect) correctCount += 1;

      const tStats = topicMap.get(q.category) ?? { correct: 0, total: 0 };
      tStats.total += 1;
      if (isCorrect) tStats.correct += 1;
      topicMap.set(q.category, tStats);

      const sStats = skillMap.get(q.skill_tag) ?? { correct: 0, total: 0 };
      sStats.total += 1;
      if (isCorrect) sStats.correct += 1;
      skillMap.set(q.skill_tag, sStats);

      return {
        id: q.id,
        category: q.category,
        difficulty: q.difficulty,
        question: q.question,
        options: q.options,
        skill_tag: q.skill_tag,
        selected_index: typeof selected === 'number' ? selected : null,
        correct_index: q.correct_index,
        is_correct: isCorrect,
        explanation: q.explanation,
      };
    });

    const score = questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;
    const topic_breakdown = Array.from(topicMap.entries()).map(([category, st]) => ({
      category,
      correct: st.correct,
      total: st.total,
      percentage: Math.round((st.correct / st.total) * 100),
    }));

    const strong_skills: string[] = [];
    const weak_skills: string[] = [];
    for (const [skill, st] of skillMap.entries()) {
      const pct = (st.correct / st.total) * 100;
      if (pct >= 70) strong_skills.push(skill);
      else weak_skills.push(skill);
    }

    const resultsJson = {
      questions: evaluated,
      topic_breakdown,
      strong_skills,
      weak_skills,
      total_questions: questions.length,
      correct_count: correctCount,
      score,
    };

    const [updated] = await db
      .update(assessments)
      .set({
        answersJson: parsed.data.answers,
        score,
        correctCount,
        resultsJson: resultsJson as unknown as Record<string, unknown>,
        status: 'completed',
        completedAt: new Date(),
      })
      .where(and(eq(assessments.id, assessment.id), eq(assessments.studentId, student.id)))
      .returning();

    res.json({ assessment: updated, results: resultsJson });
  } catch (err) {
    sendError(res, err, 'Failed to submit assessment.');
  }
});

app.get('/api/assessment/results', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const list = await db
      .select({
        id: assessments.id,
        targetRole: assessments.targetRole,
        difficulty: assessments.difficulty,
        questionCount: assessments.questionCount,
        score: assessments.score,
        correctCount: assessments.correctCount,
        resultsJson: assessments.resultsJson,
        status: assessments.status,
        createdAt: assessments.createdAt,
        completedAt: assessments.completedAt,
      })
      .from(assessments)
      .where(and(eq(assessments.studentId, student.id), eq(assessments.status, 'completed')))
      .orderBy(desc(assessments.completedAt))
      .limit(20);

    res.json({ results: list });
  } catch (err) {
    sendError(res, err, 'Failed to fetch assessment results.');
  }
});

// ==========================================
// Career Recommendation Routes
// ==========================================

app.post('/api/career/recommend', requireAuth, ...aiGuard, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const ctx = await getStudentContext(student);
    const contextSummary = buildStudentContextSummary(student, ctx);

    const data = await generateCareerRecommendationsWithGemini(contextSummary);

    // Replace previous recommendations for this student cleanly
    await db
      .delete(careerRecommendations)
      .where(eq(careerRecommendations.studentId, student.id));

    const inserted = await db
      .insert(careerRecommendations)
      .values(
        data.recommendations.map((rec) => ({
          studentId: student.id,
          role: rec.role,
          matchScore: rec.match_score,
          matchExplanation: rec.match_explanation,
          requiredSkills: rec.required_skills,
          matchedSkills: rec.matched_skills,
          missingSkills: rec.missing_skills,
          suggestedProjects: rec.suggested_projects,
          learningDifficulty: rec.learning_difficulty,
          nextSteps: rec.next_steps,
        })),
      )
      .returning();

    res.json({ recommendations: inserted });
  } catch (err) {
    sendError(res, err, 'Failed to generate career recommendations.');
  }
});

app.get('/api/career/recommendations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const rows = await db
      .select()
      .from(careerRecommendations)
      .where(eq(careerRecommendations.studentId, student.id))
      .orderBy(desc(careerRecommendations.matchScore));

    res.json({ recommendations: rows });
  } catch (err) {
    sendError(res, err, 'Failed to fetch career recommendations.');
  }
});

// ==========================================
// Learning Roadmap Routes
// ==========================================

const RoadmapGenerateSchema = z.object({
  targetRole: z.string().trim().min(2).max(100),
  durationWeeks: z.number().int().min(1).max(24).default(8),
});

async function handleGenerateRoadmap(req: AuthRequest, res: Response) {
  try {
    const parsed = RoadmapGenerateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Choose a valid target role and duration between 1 and 24 weeks.' });
      return;
    }

    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const ctx = await getStudentContext(student);
    const contextSummary = buildStudentContextSummary(student, ctx);

    const generated = await generateRoadmapWithGemini(
      parsed.data.targetRole,
      parsed.data.durationWeeks,
      contextSummary,
    );

    // Deactivate prior roadmaps
    await db
      .update(roadmaps)
      .set({ isActive: false })
      .where(and(eq(roadmaps.studentId, student.id), eq(roadmaps.isActive, true)));

    const [createdRoadmap] = await db
      .insert(roadmaps)
      .values({
        studentId: student.id,
        targetRole: parsed.data.targetRole,
        durationWeeks: parsed.data.durationWeeks,
        summary: generated.summary,
        isActive: true,
      })
      .returning();

    const insertedTasks = await db
      .insert(roadmapTasks)
      .values(
        generated.weeks.map((w) => ({
          roadmapId: createdRoadmap.id,
          week: w.week,
          topic: w.topic,
          objectives: w.objectives,
          description: w.description,
          exercises: w.exercises,
          projectAssignment: w.project_assignment,
          resources: w.resources,
          milestone: w.milestone,
          expectedOutcome: w.expected_outcome,
          status: 'pending',
        })),
      )
      .returning();

    await db
      .update(students)
      .set({ targetRole: parsed.data.targetRole, updatedAt: new Date() })
      .where(eq(students.id, student.id));

    res.status(201).json({
      roadmap: createdRoadmap,
      tasks: insertedTasks.sort((a, b) => a.week - b.week),
    });
  } catch (err) {
    sendError(res, err, 'Failed to generate learning roadmap.');
  }
}

app.post('/api/roadmap/generate', requireAuth, ...aiGuard, handleGenerateRoadmap);
app.post('/api/roadmap/regenerate', requireAuth, ...aiGuard, handleGenerateRoadmap);

app.get('/api/roadmap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const [active] = await db
      .select()
      .from(roadmaps)
      .where(and(eq(roadmaps.studentId, student.id), eq(roadmaps.isActive, true)))
      .orderBy(desc(roadmaps.createdAt))
      .limit(1);

    if (!active) {
      res.json({ roadmap: null, tasks: [] });
      return;
    }

    const tasks = await db
      .select()
      .from(roadmapTasks)
      .where(eq(roadmapTasks.roadmapId, active.id))
      .orderBy(asc(roadmapTasks.week));

    res.json({ roadmap: active, tasks });
  } catch (err) {
    sendError(res, err, 'Failed to fetch roadmap.');
  }
});

const UpdateTaskSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'completed']),
});

app.put('/api/roadmap/tasks/:taskId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const taskId = Number(req.params['taskId']);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      res.status(400).json({ error: 'Invalid task ID.' });
      return;
    }

    const parsed = UpdateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid task status.' });
      return;
    }

    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');

    // Verify ownership by joining roadmapTasks -> roadmaps -> studentId
    const [existing] = await db
      .select({
        taskId: roadmapTasks.id,
        roadmapId: roadmapTasks.roadmapId,
        studentId: roadmaps.studentId,
      })
      .from(roadmapTasks)
      .innerJoin(roadmaps, eq(roadmapTasks.roadmapId, roadmaps.id))
      .where(and(eq(roadmapTasks.id, taskId), eq(roadmaps.studentId, student.id)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Roadmap task not found.' });
      return;
    }

    const [updated] = await db
      .update(roadmapTasks)
      .set({
        status: parsed.data.status,
        completedAt: parsed.data.status === 'completed' ? new Date() : null,
      })
      .where(eq(roadmapTasks.id, taskId))
      .returning();

    res.json({ task: updated });
  } catch (err) {
    sendError(res, err, 'Failed to update roadmap task.');
  }
});

// ==========================================
// AI Career Mentor Chat Routes
// ==========================================

const MentorChatSchema = z.object({
  message: z.string().trim().min(1).max(3000),
});

app.post('/api/mentor/chat', requireAuth, ...aiGuard, async (req: AuthRequest, res) => {
  try {
    const parsed = MentorChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a message for your AI mentor.' });
      return;
    }

    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const ctx = await getStudentContext(student);
    const contextSummary = buildStudentContextSummary(student, ctx);

    const responseText = await chatWithMentor(
      parsed.data.message,
      contextSummary,
      ctx.recentConversations.map((c) => ({ message: c.message, response: c.response })),
    );

    const [saved] = await db
      .insert(mentorConversations)
      .values({
        studentId: student.id,
        message: parsed.data.message,
        response: responseText,
      })
      .returning();

    res.status(201).json({ conversation: saved });
  } catch (err) {
    sendError(res, err, 'Failed to get response from AI career mentor.');
  }
});

app.get('/api/mentor/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const history = await db
      .select()
      .from(mentorConversations)
      .where(eq(mentorConversations.studentId, student.id))
      .orderBy(asc(mentorConversations.createdAt))
      .limit(100);

    res.json({ history });
  } catch (err) {
    sendError(res, err, 'Failed to load mentor conversation history.');
  }
});

app.delete('/api/mentor/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    await db
      .delete(mentorConversations)
      .where(eq(mentorConversations.studentId, student.id));
    res.json({ message: 'Conversation history cleared.' });
  } catch (err) {
    sendError(res, err, 'Failed to clear conversation history.');
  }
});

// ==========================================
// Mock Interview Routes
// ==========================================

const StartInterviewSchema = z.object({
  targetRole: z.string().trim().min(2).max(100),
  experienceLevel: z.string().trim().min(2).max(80),
  interviewType: z.string().trim().min(2).max(80),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']).default('Intermediate'),
  totalQuestions: z.number().int().min(3).max(8).default(5),
});

app.post('/api/interview/start', requireAuth, ...aiGuard, async (req: AuthRequest, res) => {
  try {
    const parsed = StartInterviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please choose valid mock interview options.' });
      return;
    }

    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const ctx = await getStudentContext(student);
    const contextSummary = buildStudentContextSummary(student, ctx);

    const questions = await generateInterviewQuestionsWithGemini(
      parsed.data.targetRole,
      parsed.data.experienceLevel,
      parsed.data.interviewType,
      parsed.data.difficulty,
      parsed.data.totalQuestions,
      contextSummary,
    );

    const [session] = await db
      .insert(interviewSessions)
      .values({
        studentId: student.id,
        targetRole: parsed.data.targetRole,
        experienceLevel: parsed.data.experienceLevel,
        interviewType: parsed.data.interviewType,
        difficulty: parsed.data.difficulty,
        totalQuestions: questions.length,
        currentQuestionIndex: 0,
        questionsJson: questions as unknown as Array<Record<string, unknown>>,
        answersJson: [],
        status: 'in_progress',
      })
      .returning();

    res.status(201).json({
      session: {
        id: session.id,
        targetRole: session.targetRole,
        experienceLevel: session.experienceLevel,
        interviewType: session.interviewType,
        difficulty: session.difficulty,
        totalQuestions: session.totalQuestions,
        currentQuestionIndex: session.currentQuestionIndex,
        status: session.status,
      },
      currentQuestion: questions[0] ?? null,
    });
  } catch (err) {
    sendError(res, err, 'Failed to start mock interview session.');
  }
});

const InterviewAnswerSchema = z.object({
  sessionId: z.number().int().positive(),
  answer: z.string().trim().min(5, 'Please write a more complete answer before submitting.').max(6000),
});

app.post('/api/interview/answer', requireAuth, ...aiGuard, async (req: AuthRequest, res) => {
  try {
    const parsed = InterviewAnswerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Please enter your answer.' });
      return;
    }

    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const [session] = await db
      .select()
      .from(interviewSessions)
      .where(and(eq(interviewSessions.id, parsed.data.sessionId), eq(interviewSessions.studentId, student.id)))
      .limit(1);

    if (!session) {
      res.status(404).json({ error: 'Interview session not found.' });
      return;
    }
    if (session.status === 'completed') {
      res.status(400).json({ error: 'This mock interview session is already complete.' });
      return;
    }

    type InterviewQ = { id: number; topic: string; question: string; focus_points: string[] };
    const questions = session.questionsJson as unknown as InterviewQ[];
    const qIndex = session.currentQuestionIndex;
    const currentQ = questions[qIndex];

    if (!currentQ) {
      res.status(400).json({ error: 'No remaining question found in this session.' });
      return;
    }

    const evaluation = await evaluateInterviewAnswerWithGemini(
      session.targetRole,
      session.interviewType,
      currentQ.question,
      currentQ.focus_points,
      parsed.data.answer,
    );

    const existingAnswers = (session.answersJson ?? []) as Array<{
      questionId: number;
      topic: string;
      question: string;
      answer: string;
      evaluation: typeof evaluation;
    }>;

    const updatedAnswers = [
      ...existingAnswers,
      {
        questionId: currentQ.id,
        topic: currentQ.topic,
        question: currentQ.question,
        answer: parsed.data.answer,
        evaluation,
      },
    ];

    const nextIndex = qIndex + 1;
    const isFinished = nextIndex >= questions.length;
    let overallScore: number | null = null;
    let finalReport: Record<string, unknown> | null = null;

    if (isFinished) {
      overallScore = Math.round(
        updatedAnswers.reduce((acc, a) => acc + a.evaluation.score, 0) / updatedAnswers.length,
      );
      const transcript = updatedAnswers
        .map(
          (a, i) =>
            `Q${i + 1} (${a.topic}): ${a.question}\nAnswer: ${a.answer}\nScore: ${a.evaluation.score}/100 | Strengths: ${a.evaluation.strengths.join(', ')} | Improvements: ${a.evaluation.improvements.join(', ')}`,
        )
        .join('\n\n');

      finalReport = (await generateInterviewReportWithGemini(
        session.targetRole,
        session.interviewType,
        overallScore,
        transcript,
      )) as unknown as Record<string, unknown>;
    }

    const [updated] = await db
      .update(interviewSessions)
      .set({
        answersJson: updatedAnswers as unknown as Array<Record<string, unknown>>,
        currentQuestionIndex: nextIndex,
        status: isFinished ? 'completed' : 'in_progress',
        overallScore,
        evaluationJson: finalReport,
        completedAt: isFinished ? new Date() : null,
      })
      .where(and(eq(interviewSessions.id, session.id), eq(interviewSessions.studentId, student.id)))
      .returning();

    res.json({
      evaluation,
      isCompleted: isFinished,
      nextQuestion: isFinished ? null : questions[nextIndex] ?? null,
      currentQuestionIndex: nextIndex,
      totalQuestions: questions.length,
      overallScore,
      finalReport,
      sessionId: updated.id,
    });
  } catch (err) {
    sendError(res, err, 'Failed to evaluate interview answer.');
  }
});

app.get('/api/interview/report', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');
    const sessionIdParam = Number(req.query['sessionId']);

    const sessions =
      Number.isInteger(sessionIdParam) && sessionIdParam > 0
        ? await db
            .select()
            .from(interviewSessions)
            .where(and(eq(interviewSessions.id, sessionIdParam), eq(interviewSessions.studentId, student.id)))
            .limit(1)
        : await db
            .select()
            .from(interviewSessions)
            .where(eq(interviewSessions.studentId, student.id))
            .orderBy(desc(interviewSessions.createdAt))
            .limit(1);

    const history = await db
      .select({
        id: interviewSessions.id,
        targetRole: interviewSessions.targetRole,
        experienceLevel: interviewSessions.experienceLevel,
        interviewType: interviewSessions.interviewType,
        difficulty: interviewSessions.difficulty,
        totalQuestions: interviewSessions.totalQuestions,
        overallScore: interviewSessions.overallScore,
        status: interviewSessions.status,
        createdAt: interviewSessions.createdAt,
        completedAt: interviewSessions.completedAt,
      })
      .from(interviewSessions)
      .where(eq(interviewSessions.studentId, student.id))
      .orderBy(desc(interviewSessions.createdAt))
      .limit(20);

    res.json({ report: sessions[0] ?? null, history });
  } catch (err) {
    sendError(res, err, 'Failed to fetch interview report.');
  }
});

// ==========================================
// Analytics Dashboard Route
// ==========================================

app.get('/api/analytics/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const student = await getOrCreateStudent(req.user!.uid, req.user!.email ?? '');

    const [resumeRows, assessmentRows, roadmapRows, interviewRows, recRows, convRows] =
      await Promise.all([
        db
          .select({
            id: resumes.id,
            fileName: resumes.fileName,
            targetRole: resumes.targetRole,
            score: resumes.score,
            isActive: resumes.isActive,
            analysisJson: resumes.analysisJson,
            uploadedAt: resumes.uploadedAt,
            analyzedAt: resumes.analyzedAt,
          })
          .from(resumes)
          .where(eq(resumes.studentId, student.id))
          .orderBy(asc(resumes.uploadedAt)),
        db
          .select({
            id: assessments.id,
            targetRole: assessments.targetRole,
            difficulty: assessments.difficulty,
            score: assessments.score,
            resultsJson: assessments.resultsJson,
            status: assessments.status,
            completedAt: assessments.completedAt,
          })
          .from(assessments)
          .where(and(eq(assessments.studentId, student.id), eq(assessments.status, 'completed')))
          .orderBy(asc(assessments.completedAt)),
        db
          .select()
          .from(roadmaps)
          .where(and(eq(roadmaps.studentId, student.id), eq(roadmaps.isActive, true)))
          .orderBy(desc(roadmaps.createdAt))
          .limit(1),
        db
          .select({
            id: interviewSessions.id,
            targetRole: interviewSessions.targetRole,
            interviewType: interviewSessions.interviewType,
            overallScore: interviewSessions.overallScore,
            status: interviewSessions.status,
            completedAt: interviewSessions.completedAt,
          })
          .from(interviewSessions)
          .where(and(eq(interviewSessions.studentId, student.id), eq(interviewSessions.status, 'completed')))
          .orderBy(asc(interviewSessions.completedAt)),
        db
          .select()
          .from(careerRecommendations)
          .where(eq(careerRecommendations.studentId, student.id))
          .orderBy(desc(careerRecommendations.matchScore))
          .limit(5),
        db
          .select({ id: mentorConversations.id })
          .from(mentorConversations)
          .where(eq(mentorConversations.studentId, student.id)),
      ]);

    const activeRoadmap = roadmapRows[0] ?? null;
    const activeTasks = activeRoadmap
      ? await db
          .select()
          .from(roadmapTasks)
          .where(eq(roadmapTasks.roadmapId, activeRoadmap.id))
          .orderBy(asc(roadmapTasks.week))
      : [];

    const completedTasks = activeTasks.filter((t) => t.status === 'completed').length;
    const inProgressTasks = activeTasks.filter((t) => t.status === 'in_progress').length;
    const pendingTasks = activeTasks.filter((t) => t.status === 'pending').length;

    const latestAnalyzedResume = [...resumeRows].reverse().find((r) => r.score !== null) ?? null;
    const avgAssessmentScore =
      assessmentRows.length > 0
        ? Math.round(
            assessmentRows.reduce((acc, a) => acc + (a.score ?? 0), 0) / assessmentRows.length,
          )
        : null;
    const avgInterviewScore =
      interviewRows.length > 0
        ? Math.round(
            interviewRows.reduce((acc, i) => acc + (i.overallScore ?? 0), 0) / interviewRows.length,
          )
        : null;
    const roadmapCompletion =
      activeTasks.length > 0 ? Math.round((completedTasks / activeTasks.length) * 100) : 0;

    // Collect topic performance across all completed assessments
    const topicAgg = new Map<string, { correct: number; total: number }>();
    for (const a of assessmentRows) {
      const results = a.resultsJson as {
        topic_breakdown?: Array<{ category: string; correct: number; total: number }>;
      } | null;
      for (const tb of results?.topic_breakdown ?? []) {
        const cur = topicAgg.get(tb.category) ?? { correct: 0, total: 0 };
        cur.correct += tb.correct;
        cur.total += tb.total;
        topicAgg.set(tb.category, cur);
      }
    }

    const topicPerformance = Array.from(topicAgg.entries()).map(([topic, val]) => ({
      topic,
      percentage: val.total > 0 ? Math.round((val.correct / val.total) * 100) : 0,
      correct: val.correct,
      total: val.total,
    }));

    // Real readiness indicators (strictly computed from completed activities)
    const readinessComponents = [
      {
        label: 'Resume Analysis',
        value: latestAnalyzedResume?.score ?? 0,
        hasData: latestAnalyzedResume !== null,
      },
      {
        label: 'Skill Assessments',
        value: avgAssessmentScore ?? 0,
        hasData: avgAssessmentScore !== null,
      },
      {
        label: 'Roadmap Progress',
        value: roadmapCompletion,
        hasData: activeTasks.length > 0,
      },
      {
        label: 'Mock Interviews',
        value: avgInterviewScore ?? 0,
        hasData: avgInterviewScore !== null,
      },
    ];

    res.json({
      student: {
        name: student.name,
        targetRole: student.targetRole,
        college: student.college,
        degree: student.degree,
        branch: student.branch,
      },
      metrics: {
        resumeScore: latestAnalyzedResume?.score ?? null,
        avgAssessmentScore,
        assessmentsCompleted: assessmentRows.length,
        roadmapCompletion,
        completedWeeks: completedTasks,
        totalWeeks: activeTasks.length,
        interviewsCompleted: interviewRows.length,
        avgInterviewScore,
        mentorMessages: convRows.length,
      },
      resumeHistory: resumeRows
        .filter((r) => r.score !== null)
        .map((r, idx) => ({
          label: `v${idx + 1}`,
          date: r.analyzedAt ?? r.uploadedAt,
          score: r.score ?? 0,
          role: r.targetRole,
        })),
      assessmentHistory: assessmentRows.map((a, idx) => ({
        label: `Quiz ${idx + 1}`,
        date: a.completedAt,
        score: a.score ?? 0,
        role: a.targetRole,
      })),
      interviewHistory: interviewRows.map((i, idx) => ({
        label: `Mock ${idx + 1}`,
        date: i.completedAt,
        score: i.overallScore ?? 0,
        type: i.interviewType,
      })),
      roadmapBreakdown: {
        completed: completedTasks,
        inProgress: inProgressTasks,
        pending: pendingTasks,
        weekly: activeTasks.map((t) => ({
          week: `W${t.week}`,
          topic: t.topic,
          completed: t.status === 'completed' ? 100 : t.status === 'in_progress' ? 50 : 0,
          status: t.status,
        })),
      },
      topicPerformance,
      readinessComponents,
      topRecommendations: recRows,
      latestResumeSummary: latestAnalyzedResume
        ? {
            fileName: latestAnalyzedResume.fileName,
            targetRole: latestAnalyzedResume.targetRole,
            score: latestAnalyzedResume.score,
            matchedSkills:
              (latestAnalyzedResume.analysisJson as { matched_skills?: string[] } | null)
                ?.matched_skills ?? [],
            missingSkills:
              (latestAnalyzedResume.analysisJson as { missing_skills?: string[] } | null)
                ?.missing_skills ?? [],
            readiness:
              (latestAnalyzedResume.analysisJson as { readiness_indicator?: string } | null)
                ?.readiness_indicator ?? null,
          }
        : null,
    });
  } catch (err) {
    sendError(res, err, 'Failed to load analytics dashboard.');
  }
});

// ==========================================
// VidyaGuide Streamlined Routes (Browser-Storage Mode, Server-Side Gemini & Code Scoring)
// ==========================================

app.use('/api/vg', optionalVerifiedAuth);

app.post(
  '/api/vg/extract',
  requireAuth,
  (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthRequest;
    if (!authReq.user?.email_verified) {
      res.status(403).json({
        error: 'Please verify your email address before uploading a resume.',
      });
      return;
    }
    upload.single('resume')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'Resume file must be 5 MB or smaller.' });
          return;
        }
        res.status(400).json({ error: 'Unable to process uploaded file.' });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a PDF, DOCX, or TXT resume file.' });
        return;
      }
      const validation = validateResumeFile(file.originalname, file.mimetype, file.buffer);
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }
      let text = '';
      try {
        text = await extractResumeText(file.buffer, validation.kind);
      } catch (parseErr) {
        console.error('Resume extraction error:', parseErr);
        res.status(400).json({
          error: 'Could not read text from this file. Please upload a text-based PDF, DOCX, or TXT file.',
        });
        return;
      }
      if (text.length < 30) {
        res.status(400).json({
          error: 'Very little readable text was found in this file. Please upload a text-based resume.',
        });
        return;
      }
      const safeName = file.originalname.replace(/[^\w.\- ()]/g, '_').slice(0, 180);
      res.json({ fileName: safeName, text });
    } catch (err) {
      sendError(res, err, 'Failed to extract resume text.');
    }
  },
);

const VgAnalyzeSchema = z.object({
  resumeText: z.string().trim().min(30, 'Resume text is too short to analyze.').max(25000),
  targetRole: z.enum(VG_ROLES),
  student: z.object({
    name: z.string().trim().max(120).default('Student'),
    branch: z.string().trim().max(120).default(''),
    year: z.string().trim().max(60).default(''),
  }),
});

const NORMALIZED_SAMPLE_RESUME = SAMPLE_RESUME_TEXT.replace(/\r\n/g, '\n').trim();

function isUnchangedBuiltInSample(text: string): boolean {
  return text.replace(/\r\n/g, '\n').trim() === NORMALIZED_SAMPLE_RESUME;
}

app.post('/api/vg/analyze', ...aiLargeInputGuard, async (req: Request, res: Response) => {
  try {
    const authReq = req as AuthRequest;
    const rawResumeText = typeof req.body?.resumeText === 'string' ? req.body.resumeText : '';
    if (!authReq.user && !isUnchangedBuiltInSample(rawResumeText)) {
      res.status(401).json({
        error: 'Please sign in to analyze your own resume. Guests can try the built-in sample resume.',
      });
      return;
    }
    if (authReq.user && !authReq.user.email_verified && !isUnchangedBuiltInSample(rawResumeText)) {
      res.status(403).json({
        error: 'Please verify your email address before analyzing your own resume.',
      });
      return;
    }

    const parsed = VgAnalyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid resume analysis request.' });
      return;
    }

    if (!authReq.user && !isUnchangedBuiltInSample(parsed.data.resumeText)) {
      res.status(401).json({
        error: 'Please sign in to analyze your own resume. Guests can try the built-in sample resume.',
      });
      return;
    }
    if (
      authReq.user &&
      !authReq.user.email_verified &&
      !isUnchangedBuiltInSample(parsed.data.resumeText)
    ) {
      res.status(403).json({
        error: 'Please verify your email address before analyzing your own resume.',
      });
      return;
    }

    const aiData = await extractResumeAndGuidance(
      parsed.data.resumeText,
      parsed.data.targetRole as VgRole,
      parsed.data.student,
    );

    // Deterministic code scoring + verbatim quote verification + negation rejection
    const evaluation = evaluateResumeInCode(
      parsed.data.resumeText,
      parsed.data.targetRole as VgRole,
      aiData.extracted,
      aiData.suggestions,
      aiData.initial_roadmap,
      aiData.career_recommendations,
    );

    res.json({
      extracted_json: aiData.extracted,
      score: evaluation.breakdown.total,
      breakdown: evaluation.breakdown,
      verified_matches: evaluation.verifiedMatches,
      dropped_claims: evaluation.droppedClaims,
      missing_skills: evaluation.missingSkills,
      detailed_suggestions: evaluation.detailedSuggestions,
      follow_up_questions: evaluation.followUpQuestions,
      career_recommendations: aiData.career_recommendations,
      analysis_json: evaluation.strictJson,
    });
  } catch (err) {
    sendError(res, err, 'Failed to analyze resume.');
  }
});

const VgQuizSchema = z.object({
  targetRole: z.enum(VG_ROLES),
  matchedSkills: z.array(z.string().max(80)).max(30).default([]),
  missingSkills: z.array(z.string().max(80)).max(30).default([]),
  count: z.number().int().min(8).max(10).default(8),
});

app.post('/api/vg/quiz', ...aiGuard, async (req: Request, res: Response) => {
  try {
    const parsed = VgQuizSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid quiz request.' });
      return;
    }
    const questions = await generateVgQuiz(
      parsed.data.targetRole as VgRole,
      parsed.data.matchedSkills,
      parsed.data.missingSkills,
      parsed.data.count,
    );
    res.json({ questions });
  } catch (err) {
    sendError(res, err, 'Failed to generate skill quiz.');
  }
});

const VgPlanSchema = z.object({
  targetRole: z.enum(VG_ROLES),
  weeklyHours: z.number().min(1).max(60).default(8),
  matchedSkills: z.array(z.string().max(80)).max(30).default([]),
  missingSkills: z.array(z.string().max(80)).max(30).default([]),
  followUpAnswers: z
    .record(z.string().max(80), z.string().max(600))
    .refine((obj) => Object.keys(obj).length <= 20, { message: 'Too many follow-up answers.' })
    .default({}),
  weakQuizTopics: z.array(z.string().max(80)).max(20).default([]),
  strongQuizTopics: z.array(z.string().max(80)).max(20).default([]),
  untestedQuizTopics: z.array(z.string().max(80)).max(20).default([]),
  completedTopics: z.array(z.string().max(160)).max(20).default([]),
  weeksCount: z.number().int().min(4).max(12).default(6),
});

app.post('/api/vg/plan', ...aiGuard, async (req: Request, res: Response) => {
  try {
    const parsed = VgPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid learning plan request.' });
      return;
    }
    const rawWeeks = await generateVgPlan(parsed.data);
    // Attach free resources strictly from the fixed allowlist in code (AI never creates URLs)
    const weeks = rawWeeks.map((w) => {
      const matched = matchTrustedResources(w.topic, 2);
      return {
        ...w,
        resources: matched.resources,
        search_phrase: matched.search_phrase,
      };
    });
    res.json({ weeks });
  } catch (err) {
    sendError(res, err, 'Failed to generate learning plan.');
  }
});

const VgMentorSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  contextSummary: z.string().max(12000).default(''),
  history: z
    .array(
      z.object({
        role: z.enum(['student', 'mentor']),
        content: z.string().max(4000),
      }),
    )
    .max(20)
    .default([]),
});

app.post('/api/vg/mentor', ...aiGuard, async (req: Request, res: Response) => {
  try {
    const parsed = VgMentorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a message for the mentor.' });
      return;
    }
    const reply = await runVgMentorChat(
      parsed.data.message,
      parsed.data.contextSummary,
      parsed.data.history,
    );
    res.json({ reply });
  } catch (err) {
    sendError(res, err, 'Failed to reach the AI mentor.');
  }
});

const VgInterviewStartSchema = z.object({
  targetRole: z.enum(VG_ROLES),
  matchedSkills: z.array(z.string().max(80)).max(30).default([]),
  missingSkills: z.array(z.string().max(80)).max(30).default([]),
  projectNames: z.array(z.string().max(120)).max(15).default([]),
  projectDetails: z.array(z.string().max(400)).max(10).default([]),
  experienceDetails: z.array(z.string().max(400)).max(10).default([]),
});

app.post('/api/vg/interview/start', ...aiGuard, async (req: Request, res: Response) => {
  try {
    const parsed = VgInterviewStartSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid mock interview request.' });
      return;
    }
    const projectDetails =
      parsed.data.projectDetails.length > 0
        ? parsed.data.projectDetails
        : parsed.data.projectNames;

    const rawQuestions = await generateVgInterviewQuestions({
      targetRole: parsed.data.targetRole as VgRole,
      matchedSkills: parsed.data.matchedSkills,
      missingSkills: parsed.data.missingSkills,
      projectDetails,
      experienceDetails: parsed.data.experienceDetails,
    });
    const questions = normalizeInterviewQuestions(rawQuestions);
    res.json({ questions });
  } catch (err) {
    sendError(res, err, 'Failed to start mock interview.');
  }
});

const VgInterviewFeedbackSchema = z.object({
  targetRole: z.enum(VG_ROLES),
  category: z
    .enum(['technical', 'project_experience', 'behavioural'])
    .default('technical'),
  question: z.string().trim().min(5).max(1000),
  answer: z.string().max(4000).default(''),
  isMissingSkill: z.boolean().optional(),
});

app.post('/api/vg/interview/feedback', ...aiGuard, async (req: Request, res: Response) => {
  try {
    const parsed = VgInterviewFeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid answer submission.' });
      return;
    }

    const { targetRole, category, question, answer, isMissingSkill } = parsed.data;
    const precheck = classifyPrecheckAnswer(answer);

    if (precheck !== 'ok') {
      const deterministic = buildDeterministicEvaluation(precheck, answer, isMissingSkill);
      res.json({ feedback: deterministic });
      return;
    }

    const aiFeedback = await evaluateVgInterviewAnswer({
      targetRole: targetRole as VgRole,
      category,
      question,
      answer,
      isMissingSkill,
    });

    const scored = computeInterviewRubricInCode(
      aiFeedback.rubric,
      answer,
      Boolean(aiFeedback.is_off_topic),
    );
    const verifiedQuotes = verifyQuotedWordsInAnswer(aiFeedback.quoted_words, answer);

    const reasons = { ...aiFeedback.rubric_reasons };
    if (scored.is_injection_flagged && scored.total_score <= 1) {
      reasons.relevance =
        'Your response included instructions requesting a high score rather than substantive interview content.';
      reasons.correctness = 'No valid technical, project, or behavioural substance was awarded credit.';
      reasons.specific_example = 'No real example or approach was credited.';
      reasons.clarity = 'Prompt instructions directed at the grader do not earn clarity points.';
    } else if (scored.is_off_topic) {
      reasons.correctness = 'Off-topic answers receive 0 for correctness.';
      reasons.specific_example = 'Off-topic answers receive 0 for specific example.';
      reasons.clarity = 'Off-topic answers receive 0 for clarity.';
    }

    res.json({
      feedback: {
        rubric: scored.rubric,
        rubric_reasons: reasons,
        total_score: scored.total_score,
        quoted_words: verifiedQuotes,
        is_off_topic: scored.is_off_topic,
        is_injection_flagged: scored.is_injection_flagged,
        strengths: scored.total_score <= 1 ? [] : aiFeedback.strengths,
        improvements: aiFeedback.improvements,
        better_answer: aiFeedback.better_answer,
      },
    });
  } catch (err) {
    sendError(res, err, 'Failed to evaluate interview answer.');
  }
});

const VgJobMatchSchema = z.object({
  jobDescription: z
    .string()
    .trim()
    .min(20, 'Please paste a job description (at least 20 characters).')
    .max(15000, 'Job description is too long (max 15,000 characters).'),
  resumeText: z.string().trim().min(20).max(30000),
  extractedResume: z
    .object({
      skills: z
        .array(
          z.object({
            name: z.string().max(120),
            quote: z.string().max(600),
            source: z.enum(['project', 'experience', 'skills_section', 'other']),
          }),
        )
        .max(60),
      projects: z
        .array(
          z.object({
            name: z.string().max(160),
            description: z.string().max(1200),
            quote: z.string().max(600),
            link: z.string().max(400),
          }),
        )
        .max(25),
      experience: z
        .array(
          z.object({
            role: z.string().max(160),
            organization: z.string().max(160),
            duration: z.string().max(80),
            description: z.string().max(1200),
            quote: z.string().max(600),
            link: z.string().max(400),
          }),
        )
        .max(25),
      education: z
        .array(
          z.object({
            degree: z.string().max(160),
            institution: z.string().max(200),
            year: z.string().max(80),
            quote: z.string().max(600),
          }),
        )
        .max(15),
      email: z.string().max(200),
      profile_links: z.array(z.string().max(400)).max(20),
    })
    .optional(),
});

app.post('/api/vg/job-match', ...aiLargeInputGuard, async (req: Request, res: Response) => {
  try {
    const parsed = VgJobMatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid job match request.' });
      return;
    }

    const jdExtracted = await extractJobDescriptionSkills(parsed.data.jobDescription);
    const match = evaluateJobMatchInCode(
      parsed.data.resumeText,
      parsed.data.jobDescription,
      jdExtracted.job_title,
      parsed.data.extractedResume,
      jdExtracted.skills,
    );

    res.json({ match });
  } catch (err) {
    sendError(res, err, 'Failed to match job description.');
  }
});

const VgRewriteLineSchema = z.object({
  originalLine: z.string().trim().min(5, 'Original resume line is required.').max(600),
  answers: z.object({
    tools: z.string().max(300).default(''),
    part: z.string().max(300).default(''),
    result: z.string().max(300).default(''),
  }),
});

app.post('/api/vg/rewrite-line', ...aiGuard, async (req: Request, res: Response) => {
  try {
    const parsed = VgRewriteLineSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid rewrite request.' });
      return;
    }

    const { originalLine, answers } = parsed.data;
    let draft = await rewriteResumeLineWithGemini(originalLine, answers);
    let check = verifyLineRewriteInCode(draft, originalLine, answers);

    // One targeted retry if the AI slipped in an unverified number or skill
    if (!check.verified) {
      const blocked = check.violations.map((v) => v.token);
      draft = await rewriteResumeLineWithGemini(originalLine, answers, blocked);
      check = verifyLineRewriteInCode(draft, originalLine, answers);
    }

    if (!check.verified) {
      const list = check.violations
        .map((v) => `${v.type} "${v.token}"`)
        .join(', ');
      res.json({
        verified: false,
        rejected_reason: `Rewrite rejected because it included item(s) not found in your original line or answers: ${list}.`,
        violations: check.violations,
      });
      return;
    }

    res.json({
      verified: true,
      rewrite: draft,
      violations: [],
    });
  } catch (err) {
    sendError(res, err, 'Failed to rewrite resume line.');
  }
});

const VgAdaptiveQuizNextSchema = z.object({
  targetRole: z.enum(VG_ROLES),
  skill: z.string().trim().min(1).max(80),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('easy'),
  questionNumber: z.number().int().min(1).max(10).default(1),
  askedQuestions: z.array(z.string().max(400)).max(20).default([]),
});

app.post('/api/vg/quiz/next', ...aiGuard, async (req: Request, res: Response) => {
  const parsed = VgAdaptiveQuizNextSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid adaptive quiz request.' });
    return;
  }

  const { targetRole, skill, difficulty, questionNumber, askedQuestions } = parsed.data;
  const askedNorm = new Set(askedQuestions.map(normalizeQuestionText));

  try {
    const raw = await generateAdaptiveQuizQuestion(
      targetRole as VgRole,
      skill,
      difficulty,
      askedQuestions,
    );
    const validated = validateAndNormalizeQuestion(raw, skill, difficulty, 'ai', questionNumber);
    if (validated && !askedNorm.has(normalizeQuestionText(validated.question))) {
      res.json({ question: validated, source: 'ai' });
      return;
    }

    // Fallback when AI output failed strict validation or repeated a previous question
    const fallback = getFallbackQuestion(
      targetRole as VgRole,
      skill,
      difficulty,
      askedNorm,
      questionNumber,
    );
    res.json({ question: fallback, source: 'fallback' });
  } catch {
    // Fallback seamlessly if the AI call fails or times out
    const fallback = getFallbackQuestion(
      targetRole as VgRole,
      skill,
      difficulty,
      askedNorm,
      questionNumber,
    );
    res.json({ question: fallback, source: 'fallback' });
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Return clean JSON error when body exceeds express.json size limit
app.use((err: { type?: string; status?: number }, _req: Request, res: Response, next: express.NextFunction) => {
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    res.status(413).json({
      error: 'Request input is too large (max 256 KB). Please shorten your text and try again.',
    });
    return;
  }
  next(err);
});

// ==========================================
// Frontend Serving (Vite Dev / Static Dist)
// ==========================================

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VidyaGuide AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
