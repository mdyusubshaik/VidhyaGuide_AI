import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type {
  InterviewSessionRecord,
  InterviewTurn,
  JobMatchResult,
  LineHelpEntry,
  MentorMessageRow,
  QuizResult,
  ResumeRow,
  RoadmapRow,
  StudentRow,
  VgRole,
} from '../shared/vgTypes.ts';
import type { GuestDataSnapshot } from './vgStorage.ts';

function sanitizeId(raw: string | undefined, fallbackPrefix = 'doc'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  if (cleaned.length >= 1) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

// Deterministic ID from ISO timestamp string so repeated imports are strictly idempotent
function idFromTimestamp(prefix: string, iso: string | undefined, fallback: string): string {
  if (!iso) return sanitizeId(fallback, prefix);
  return sanitizeId(`${prefix}_${iso}`, prefix);
}

// Recursively remove undefined fields (Firestore rejects undefined values)
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object' && value.constructor === Object) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

const VALID_ROLES = new Set<VgRole>([
  'Frontend',
  'Backend',
  'Full Stack',
  'Data Analyst',
  'ML Engineer',
]);

function normalizeRole(role: string | undefined): VgRole {
  return VALID_ROLES.has(role as VgRole) ? (role as VgRole) : 'Full Stack';
}

function tsValue(iso: unknown): number {
  if (typeof iso !== 'string') return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface LoadedWorkspace {
  student: StudentRow | null;
  resumes: ResumeRow[];
  roadmaps: RoadmapRow[];
  mentorMessages: MentorMessageRow[];
  interviewTurns: InterviewTurn[];
  interviewSessions: InterviewSessionRecord[];
}

export interface ImportSummary {
  profileSaved: boolean;
  resumesSaved: number;
  jobMatchesSaved: number;
  lineHelpsSaved: number;
  quizResultsSaved: number;
  roadmapsSaved: number;
  mentorMessagesSaved: number;
  interviewTurnsSaved: number;
  interviewSessionsSaved: number;
}

async function deleteCollectionPaginated(colPath: string, uid: string): Promise<number> {
  let totalDeleted = 0;
  while (true) {
    let snap;
    try {
      snap = await getDocs(
        query(collection(db, colPath), where('ownerId', '==', uid), limit(100)),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
    if (snap.empty) break;
    for (const d of snap.docs) {
      const docPath = `${colPath}/${d.id}`;
      try {
        await deleteDoc(d.ref);
        totalDeleted += 1;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    }
    if (snap.size < 100) break;
  }
  return totalDeleted;
}

function buildCompactResumePayload(uid: string, resume: ResumeRow, safeId: string, safeStudentId: string) {
  return stripUndefined({
    ownerId: uid,
    id: safeId,
    student_id: safeStudentId,
    file_name: (resume.file_name || 'resume.txt').slice(0, 200),
    raw_text: (resume.raw_text || ' ').slice(0, 30000),
    score: Math.max(0, Math.min(100, Number(resume.score) || 0)),
    extracted_json: resume.extracted_json || {
      skills: [],
      projects: [],
      experience: [],
      education: [],
      email: '',
      profile_links: [],
    },
    analysis_json: resume.analysis_json || {
      target_role: 'Full Stack',
      resume_score: 0,
      matched_skills: [],
      missing_skills: [],
      suggestions: [],
      roadmap: [],
    },
    breakdown: resume.breakdown || { total: 0 },
    verified_matches: (resume.verified_matches || []).slice(0, 40),
    dropped_claims: (resume.dropped_claims || []).slice(0, 40),
    detailed_suggestions: (resume.detailed_suggestions || []).slice(0, 40),
    follow_up_questions: (resume.follow_up_questions || []).slice(0, 20),
    follow_up_answers: resume.follow_up_answers || {},
    weekly_study_hours: Math.max(1, Math.min(60, Number(resume.weekly_study_hours) || 8)),
    career_recommendations: (resume.career_recommendations || []).slice(0, 10),
    analyzed_at: (resume.analyzed_at || new Date().toISOString()).slice(0, 64),
  });
}

export const vgFirestore = {
  async saveUserProfile(
    uid: string,
    user: User,
    student: StudentRow,
    activeResumeId?: string,
  ): Promise<StudentRow> {
    const safeStudentId = sanitizeId(student.id, `stu_${uid.slice(0, 8)}`);
    const ref = doc(db, 'users', uid);
    const path = `users/${uid}`;
    const baseData = stripUndefined({
      ownerId: uid,
      student_id: safeStudentId,
      name: (student.name || user.displayName || 'Student').trim().slice(0, 120),
      branch: (student.branch || '').trim().slice(0, 120),
      year: (student.year || '3rd Year').trim().slice(0, 60),
      target_role: normalizeRole(student.target_role),
      email: (user.email || '').slice(0, 200),
      displayName: (user.displayName || '').slice(0, 120),
      photoURL: (user.photoURL || '').slice(0, 500),
      ...(activeResumeId !== undefined
        ? { active_resume_id: activeResumeId ? sanitizeId(activeResumeId, 'res') : '' }
        : {}),
    });

    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, {
          ...baseData,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...baseData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }

    return {
      id: safeStudentId,
      name: baseData.name,
      branch: baseData.branch,
      year: baseData.year,
      target_role: baseData.target_role,
    };
  },

  async loadUserWorkspace(uid: string): Promise<LoadedWorkspace> {
    const userPath = `users/${uid}`;
    const resumesPath = `users/${uid}/resumes`;
    const roadmapsPath = `users/${uid}/roadmaps`;
    const mentorPath = `users/${uid}/mentorMessages`;
    const turnsPath = `users/${uid}/interviewTurns`;
    const sessionsPath = `users/${uid}/interviewSessions`;

    // All list queries explicitly filter ownerId == uid to satisfy Firestore security rules
    // statically, and sort client-side so zero composite indexes are required.
    // Run all 6 independent reads in parallel to cut sign-in load time.
    const [student, rawResumes, roadmaps, mentorMessages, interviewTurns, interviewSessions] =
      await Promise.all([
        (async (): Promise<StudentRow | null> => {
          try {
            const profileSnap = await getDoc(doc(db, 'users', uid));
            if (profileSnap.exists()) {
              const d = profileSnap.data();
              return {
                id: String(d.student_id || sanitizeId(`stu_${uid.slice(0, 8)}`, 'stu')),
                name: String(d.name || 'Student'),
                branch: String(d.branch || ''),
                year: String(d.year || '3rd Year'),
                target_role: normalizeRole(
                  typeof d.target_role === 'string' ? d.target_role : undefined,
                ),
              };
            }
            return null;
          } catch (err) {
            handleFirestoreError(err, OperationType.GET, userPath);
            return null;
          }
        })(),
        (async (): Promise<ResumeRow[]> => {
          try {
            const snap = await getDocs(
              query(collection(db, resumesPath), where('ownerId', '==', uid), limit(50)),
            );
            const loaded = await Promise.all(
              snap.docs.map(async (d) => {
                const data = d.data();
                const resumeId = d.id;
                const [jmSnap, lhSnap, qrSnap] = await Promise.all([
                  getDocs(
                    query(
                      collection(db, resumesPath, resumeId, 'jobMatches'),
                      where('ownerId', '==', uid),
                      limit(25),
                    ),
                  ).catch((e) =>
                    handleFirestoreError(
                      e,
                      OperationType.LIST,
                      `${resumesPath}/${resumeId}/jobMatches`,
                    ),
                  ),
                  getDocs(
                    query(
                      collection(db, resumesPath, resumeId, 'lineHelps'),
                      where('ownerId', '==', uid),
                      limit(100),
                    ),
                  ).catch((e) =>
                    handleFirestoreError(
                      e,
                      OperationType.LIST,
                      `${resumesPath}/${resumeId}/lineHelps`,
                    ),
                  ),
                  getDocs(
                    query(
                      collection(db, resumesPath, resumeId, 'quizResults'),
                      where('ownerId', '==', uid),
                      limit(25),
                    ),
                  ).catch((e) =>
                    handleFirestoreError(
                      e,
                      OperationType.LIST,
                      `${resumesPath}/${resumeId}/quizResults`,
                    ),
                  ),
                ]);

                const sortedJobMatches = [...jmSnap.docs].sort(
                  (a, b) => tsValue(b.data().analyzed_at) - tsValue(a.data().analyzed_at),
                );
                const latestJobMatch = sortedJobMatches[0]
                  ? ({
                      job_title: sortedJobMatches[0].data().job_title,
                      job_description: sortedJobMatches[0].data().job_description,
                      match_score: sortedJobMatches[0].data().match_score,
                      proven_count: sortedJobMatches[0].data().proven_count,
                      total_skills: sortedJobMatches[0].data().total_skills,
                      required_proven: sortedJobMatches[0].data().required_proven,
                      required_total: sortedJobMatches[0].data().required_total,
                      proven_skills: sortedJobMatches[0].data().proven_skills,
                      missing_skills: sortedJobMatches[0].data().missing_skills,
                      dropped_jd_claims: sortedJobMatches[0].data().dropped_jd_claims,
                      analyzed_at: sortedJobMatches[0].data().analyzed_at,
                    } as JobMatchResult)
                  : undefined;

                const lineHelp: Record<string, LineHelpEntry> = {};
                for (const lhDoc of lhSnap.docs) {
                  const lh = lhDoc.data();
                  const key = typeof lh.line_id === 'string' && lh.line_id ? lh.line_id : lhDoc.id;
                  lineHelp[key] = {
                    answers: lh.answers,
                    rewrite: lh.rewrite,
                    verified: Boolean(lh.verified),
                    rejected_reason: lh.rejected_reason,
                    violations: lh.violations,
                    updated_at: lh.updated_at,
                  };
                }

                const sortedQuizzes = [...qrSnap.docs].sort(
                  (a, b) => tsValue(b.data().completed_at) - tsValue(a.data().completed_at),
                );
                const latestQuiz = sortedQuizzes[0]
                  ? ({
                      score_pct: sortedQuizzes[0].data().score_pct,
                      correct_count: sortedQuizzes[0].data().correct_count,
                      total: sortedQuizzes[0].data().total,
                      weak_topics: sortedQuizzes[0].data().weak_topics,
                      strong_topics: sortedQuizzes[0].data().strong_topics,
                      answers: sortedQuizzes[0].data().answers,
                      questions: sortedQuizzes[0].data().questions,
                      skill_levels: sortedQuizzes[0].data().skill_levels,
                      reported_question_ids: sortedQuizzes[0].data().reported_question_ids,
                      used_fallback_count: sortedQuizzes[0].data().used_fallback_count,
                      completed_at: sortedQuizzes[0].data().completed_at,
                    } as QuizResult)
                  : undefined;

                return {
                  id: resumeId,
                  student_id: String(data.student_id || ''),
                  file_name: String(data.file_name || 'resume.txt'),
                  raw_text: String(data.raw_text || ''),
                  extracted_json: data.extracted_json,
                  score: Number(data.score) || 0,
                  analysis_json: data.analysis_json,
                  breakdown: data.breakdown,
                  verified_matches: Array.isArray(data.verified_matches) ? data.verified_matches : [],
                  dropped_claims: Array.isArray(data.dropped_claims) ? data.dropped_claims : [],
                  detailed_suggestions: Array.isArray(data.detailed_suggestions)
                    ? data.detailed_suggestions
                    : [],
                  follow_up_questions: Array.isArray(data.follow_up_questions)
                    ? data.follow_up_questions
                    : [],
                  follow_up_answers: data.follow_up_answers || {},
                  weekly_study_hours: Number(data.weekly_study_hours) || 8,
                  career_recommendations: Array.isArray(data.career_recommendations)
                    ? data.career_recommendations
                    : [],
                  analyzed_at: String(data.analyzed_at || ''),
                  ...(latestJobMatch ? { job_match: latestJobMatch } : {}),
                  ...(Object.keys(lineHelp).length > 0 ? { line_help: lineHelp } : {}),
                  ...(latestQuiz ? { quiz_result: latestQuiz } : {}),
                } as ResumeRow;
              }),
            );
            return loaded.sort((a, b) => tsValue(a.analyzed_at) - tsValue(b.analyzed_at));
          } catch (err) {
            handleFirestoreError(err, OperationType.LIST, resumesPath);
            return [];
          }
        })(),
        (async (): Promise<RoadmapRow[]> => {
          try {
            const snap = await getDocs(
              query(collection(db, roadmapsPath), where('ownerId', '==', uid), limit(100)),
            );
            return snap.docs
              .map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  student_id: String(x.student_id || ''),
                  week: Number(x.week) || 1,
                  topic: String(x.topic || ''),
                  milestone: String(x.milestone || ''),
                  tasks: Array.isArray(x.tasks) ? x.tasks : [],
                  estimated_hours: Number(x.estimated_hours) || 8,
                  status: (x.status === 'done' ? 'done' : 'pending') as 'pending' | 'done',
                  why_included: x.why_included,
                  mini_project: x.mini_project,
                  resources: x.resources,
                  search_phrase: x.search_phrase,
                };
              })
              .sort((a, b) => a.week - b.week);
          } catch (err) {
            handleFirestoreError(err, OperationType.LIST, roadmapsPath);
            return [];
          }
        })(),
        (async (): Promise<MentorMessageRow[]> => {
          try {
            const snap = await getDocs(
              query(collection(db, mentorPath), where('ownerId', '==', uid), limit(200)),
            );
            return snap.docs
              .map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  student_id: String(x.student_id || ''),
                  role: (x.role === 'mentor' ? 'mentor' : 'student') as 'student' | 'mentor',
                  content: String(x.content || ''),
                  created_at: String(x.created_at || ''),
                };
              })
              .sort((a, b) => tsValue(a.created_at) - tsValue(b.created_at));
          } catch (err) {
            handleFirestoreError(err, OperationType.LIST, mentorPath);
            return [];
          }
        })(),
        (async (): Promise<InterviewTurn[]> => {
          try {
            const snap = await getDocs(
              query(collection(db, turnsPath), where('ownerId', '==', uid), limit(30)),
            );
            return snap.docs
              .map((d) => ({
                turn_index: Number(d.data().turn_index) || 0,
                question: String(d.data().question || ''),
                topic: String(d.data().topic || ''),
                answer: String(d.data().answer || ''),
                score: Number(d.data().score) || 0,
                strengths: Array.isArray(d.data().strengths) ? d.data().strengths : [],
                improvements: Array.isArray(d.data().improvements) ? d.data().improvements : [],
                better_answer: String(d.data().better_answer || ''),
              }))
              .sort((a, b) => a.turn_index - b.turn_index)
              .map(({ turn_index: _, ...turn }) => turn);
          } catch (err) {
            handleFirestoreError(err, OperationType.LIST, turnsPath);
            return [];
          }
        })(),
        (async (): Promise<InterviewSessionRecord[]> => {
          try {
            const snap = await getDocs(
              query(collection(db, sessionsPath), where('ownerId', '==', uid), limit(50)),
            );
            return snap.docs
              .map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  student_id: String(x.student_id || ''),
                  target_role: normalizeRole(
                    typeof x.target_role === 'string' ? x.target_role : undefined,
                  ),
                  created_at: String(x.created_at || ''),
                  total_score: Number(x.total_score) || 0,
                  max_score: Number(x.max_score) || 50,
                  answered_count: Number(x.answered_count) || 0,
                  skipped_count: Number(x.skipped_count) || 0,
                  rubric_totals: x.rubric_totals,
                  turns: Array.isArray(x.turns) ? x.turns : [],
                };
              })
              .sort((a, b) => tsValue(b.created_at) - tsValue(a.created_at));
          } catch (err) {
            handleFirestoreError(err, OperationType.LIST, sessionsPath);
            return [];
          }
        })(),
      ]);

    const resumes = rawResumes.map((r) =>
      r.student_id || !student?.id ? r : { ...r, student_id: student.id },
    );

    return {
      student,
      resumes,
      roadmaps,
      mentorMessages,
      interviewTurns,
      interviewSessions,
    };
  },

  async saveResume(uid: string, resume: ResumeRow): Promise<string> {
    const safeId = sanitizeId(resume.id, 'res');
    const safeStudentId = sanitizeId(resume.student_id, `stu_${uid.slice(0, 8)}`);
    const path = `users/${uid}/resumes/${safeId}`;
    const ref = doc(db, 'users', uid, 'resumes', safeId);
    const payload = buildCompactResumePayload(uid, resume, safeId, safeStudentId);

    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          follow_up_answers: payload.follow_up_answers,
          weekly_study_hours: payload.weekly_study_hours,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    return safeId;
  },

  async updateResumeFollowUps(
    uid: string,
    resumeId: string,
    followUpAnswers: Record<string, string>,
    weeklyHours: number,
  ): Promise<void> {
    const safeId = sanitizeId(resumeId, 'res');
    const path = `users/${uid}/resumes/${safeId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'resumes', safeId), {
        follow_up_answers: stripUndefined(followUpAnswers || {}),
        weekly_study_hours: Math.max(1, Math.min(60, Number(weeklyHours) || 8)),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async saveJobMatch(uid: string, resumeId: string, jobMatch: JobMatchResult): Promise<string> {
    const safeResumeId = sanitizeId(resumeId, 'res');
    const matchId = idFromTimestamp('jm', jobMatch.analyzed_at, `jm_${Date.now()}`);
    const path = `users/${uid}/resumes/${safeResumeId}/jobMatches/${matchId}`;
    const ref = doc(db, 'users', uid, 'resumes', safeResumeId, 'jobMatches', matchId);
    const payload = stripUndefined({
      ownerId: uid,
      resume_id: safeResumeId,
      job_title: (jobMatch.job_title || 'Untitled Role').slice(0, 200),
      job_description: (jobMatch.job_description || '').slice(0, 16000),
      match_score: Math.max(0, Math.min(100, Number(jobMatch.match_score) || 0)),
      proven_count: Math.max(0, Math.min(200, Number(jobMatch.proven_count) || 0)),
      total_skills: Math.max(0, Math.min(200, Number(jobMatch.total_skills) || 0)),
      required_proven: Math.max(0, Math.min(200, Number(jobMatch.required_proven) || 0)),
      required_total: Math.max(0, Math.min(200, Number(jobMatch.required_total) || 0)),
      proven_skills: (jobMatch.proven_skills || []).slice(0, 80),
      missing_skills: (jobMatch.missing_skills || []).slice(0, 80),
      dropped_jd_claims: (jobMatch.dropped_jd_claims || []).slice(0, 40),
      analyzed_at: (jobMatch.analyzed_at || new Date().toISOString()).slice(0, 64),
    });

    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          ...payload,
          ownerId: existing.data().ownerId,
          resume_id: existing.data().resume_id,
          createdAt: existing.data().createdAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    return matchId;
  },

  async deleteJobMatches(uid: string, resumeId: string): Promise<void> {
    const safeResumeId = sanitizeId(resumeId, 'res');
    await deleteCollectionPaginated(`users/${uid}/resumes/${safeResumeId}/jobMatches`, uid);
  },

  async saveLineHelp(
    uid: string,
    resumeId: string,
    lineId: string,
    entry: LineHelpEntry,
  ): Promise<string> {
    const safeResumeId = sanitizeId(resumeId, 'res');
    const safeLineId = sanitizeId(lineId, 'line');
    const path = `users/${uid}/resumes/${safeResumeId}/lineHelps/${safeLineId}`;
    const ref = doc(db, 'users', uid, 'resumes', safeResumeId, 'lineHelps', safeLineId);
    const payload = stripUndefined({
      ownerId: uid,
      resume_id: safeResumeId,
      line_id: lineId.slice(0, 128),
      answers: entry.answers || { tools: '', part: '', result: '' },
      ...(entry.rewrite !== undefined ? { rewrite: entry.rewrite.slice(0, 2000) } : {}),
      verified: Boolean(entry.verified),
      ...(entry.rejected_reason !== undefined
        ? { rejected_reason: entry.rejected_reason.slice(0, 1000) }
        : {}),
      ...(entry.violations !== undefined ? { violations: entry.violations.slice(0, 30) } : {}),
      updated_at: (entry.updated_at || new Date().toISOString()).slice(0, 64),
    });

    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        const updatePayload: Record<string, unknown> = {
          answers: payload.answers,
          verified: payload.verified,
          updated_at: payload.updated_at,
          updatedAt: serverTimestamp(),
        };
        if (payload.rewrite !== undefined) updatePayload.rewrite = payload.rewrite;
        if (payload.rejected_reason !== undefined) updatePayload.rejected_reason = payload.rejected_reason;
        if (payload.violations !== undefined) updatePayload.violations = payload.violations;
        await updateDoc(ref, updatePayload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    return safeLineId;
  },

  async saveQuizResult(uid: string, resumeId: string, quiz: QuizResult): Promise<string> {
    const safeResumeId = sanitizeId(resumeId, 'res');
    const quizId = idFromTimestamp('quiz', quiz.completed_at, `quiz_${Date.now()}`);
    const path = `users/${uid}/resumes/${safeResumeId}/quizResults/${quizId}`;
    const ref = doc(db, 'users', uid, 'resumes', safeResumeId, 'quizResults', quizId);
    const payload = stripUndefined({
      ownerId: uid,
      resume_id: safeResumeId,
      score_pct: Math.max(0, Math.min(100, Number(quiz.score_pct) || 0)),
      correct_count: Math.max(0, Math.min(50, Number(quiz.correct_count) || 0)),
      total: Math.max(0, Math.min(50, Number(quiz.total) || 0)),
      weak_topics: (quiz.weak_topics || []).slice(0, 30),
      strong_topics: (quiz.strong_topics || []).slice(0, 30),
      answers: quiz.answers || {},
      questions: (quiz.questions || []).slice(0, 25),
      ...(quiz.skill_levels ? { skill_levels: quiz.skill_levels } : {}),
      ...(quiz.reported_question_ids
        ? { reported_question_ids: quiz.reported_question_ids.slice(0, 50) }
        : {}),
      ...(quiz.used_fallback_count !== undefined
        ? { used_fallback_count: Number(quiz.used_fallback_count) || 0 }
        : {}),
      completed_at: (quiz.completed_at || new Date().toISOString()).slice(0, 64),
    });

    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        if (payload.reported_question_ids !== undefined) {
          await updateDoc(ref, {
            reported_question_ids: payload.reported_question_ids,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    return quizId;
  },

  async updateQuizReportedQuestions(
    uid: string,
    resumeId: string,
    quiz: QuizResult,
    reportedIds: string[],
  ): Promise<void> {
    const safeResumeId = sanitizeId(resumeId, 'res');
    const quizId = idFromTimestamp('quiz', quiz.completed_at, 'quiz_latest');
    const path = `users/${uid}/resumes/${safeResumeId}/quizResults/${quizId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'resumes', safeResumeId, 'quizResults', quizId), {
        reported_question_ids: reportedIds.slice(0, 50),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async deleteResumeAndSubcollections(uid: string, resumeId: string): Promise<void> {
    const safeResumeId = sanitizeId(resumeId, 'res');
    const base = `users/${uid}/resumes/${safeResumeId}`;
    await deleteCollectionPaginated(`${base}/jobMatches`, uid);
    await deleteCollectionPaginated(`${base}/lineHelps`, uid);
    await deleteCollectionPaginated(`${base}/quizResults`, uid);
    try {
      await deleteDoc(doc(db, 'users', uid, 'resumes', safeResumeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, base);
    }
  },

  async replaceRoadmaps(uid: string, rows: RoadmapRow[]): Promise<void> {
    const colPath = `users/${uid}/roadmaps`;
    const newIds = new Set(rows.map((r) => sanitizeId(r.id, 'rm')));

    let existingSnap;
    try {
      existingSnap = await getDocs(
        query(collection(db, colPath), where('ownerId', '==', uid), limit(100)),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }

    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    await Promise.all(
      existingSnap.docs
        .filter((d) => !newIds.has(d.id))
        .map(async (d) => {
          try {
            await deleteDoc(d.ref);
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `${colPath}/${d.id}`);
          }
        }),
    );

    await Promise.all(
      rows.map(async (row) => {
        const safeId = sanitizeId(row.id, `rm_w${row.week}`);
        const safeStudentId = sanitizeId(row.student_id, `stu_${uid.slice(0, 8)}`);
        const ref = doc(db, 'users', uid, 'roadmaps', safeId);
        const docPath = `${colPath}/${safeId}`;
        const payload = stripUndefined({
          ownerId: uid,
          id: safeId,
          student_id: safeStudentId,
          week: Math.max(1, Math.min(52, Number(row.week) || 1)),
          topic: (row.topic || 'Study topic').slice(0, 240),
          milestone: (row.milestone || '').slice(0, 600),
          tasks: (row.tasks || []).slice(0, 20),
          estimated_hours: Math.max(0, Math.min(100, Number(row.estimated_hours) || 8)),
          status: row.status === 'done' ? 'done' : 'pending',
          ...(row.why_included !== undefined ? { why_included: row.why_included.slice(0, 600) } : {}),
          ...(row.mini_project !== undefined ? { mini_project: row.mini_project.slice(0, 600) } : {}),
          ...(row.resources !== undefined ? { resources: row.resources.slice(0, 10) } : {}),
          ...(row.search_phrase !== undefined ? { search_phrase: row.search_phrase.slice(0, 200) } : {}),
        });

        try {
          if (existingIds.has(safeId)) {
            await updateDoc(ref, {
              status: payload.status,
              week: payload.week,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ...payload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, docPath);
        }
      }),
    );
  },

  async toggleRoadmapStatus(uid: string, roadmapId: string, nextStatus: 'pending' | 'done'): Promise<void> {
    const safeId = sanitizeId(roadmapId, 'rm');
    const path = `users/${uid}/roadmaps/${safeId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'roadmaps', safeId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  async appendMentorMessage(uid: string, msg: MentorMessageRow): Promise<void> {
    const safeId = sanitizeId(msg.id, 'msg');
    const safeStudentId = sanitizeId(msg.student_id, `stu_${uid.slice(0, 8)}`);
    const path = `users/${uid}/mentorMessages/${safeId}`;
    const ref = doc(db, 'users', uid, 'mentorMessages', safeId);
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) return;
      await setDoc(ref, {
        ownerId: uid,
        id: safeId,
        student_id: safeStudentId,
        role: msg.role === 'mentor' ? 'mentor' : 'student',
        content: (msg.content || ' ').slice(0, 10000),
        created_at: (msg.created_at || new Date().toISOString()).slice(0, 64),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  async clearMentorMessages(uid: string): Promise<void> {
    await deleteCollectionPaginated(`users/${uid}/mentorMessages`, uid);
  },

  async saveInterviewTurns(uid: string, studentId: string, turns: InterviewTurn[]): Promise<void> {
    const colPath = `users/${uid}/interviewTurns`;
    const safeStudentId = sanitizeId(studentId, `stu_${uid.slice(0, 8)}`);

    let existingSnap;
    try {
      existingSnap = await getDocs(
        query(collection(db, colPath), where('ownerId', '==', uid), limit(50)),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const keepIds = new Set(turns.map((_, idx) => `turn_${idx}`));

    for (const d of existingSnap.docs) {
      if (!keepIds.has(d.id)) {
        try {
          await deleteDoc(d.ref);
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `${colPath}/${d.id}`);
        }
      }
    }

    for (let i = 0; i < turns.length; i += 1) {
      const t = turns[i];
      const turnId = `turn_${i}`;
      const docPath = `${colPath}/${turnId}`;
      const ref = doc(db, 'users', uid, 'interviewTurns', turnId);
      const payload = stripUndefined({
        ownerId: uid,
        student_id: safeStudentId,
        turn_index: i,
        question: (t.question || '').slice(0, 1200),
        topic: (t.topic || '').slice(0, 200),
        answer: (t.answer || '').slice(0, 5000),
        score: Math.max(0, Math.min(10, Number(t.score) || 0)),
        strengths: (t.strengths || []).slice(0, 15),
        improvements: (t.improvements || []).slice(0, 15),
        better_answer: (t.better_answer || '').slice(0, 3000),
      });
      try {
        if (existingIds.has(turnId)) {
          await updateDoc(ref, {
            question: payload.question,
            topic: payload.topic,
            answer: payload.answer,
            score: payload.score,
            strengths: payload.strengths,
            improvements: payload.improvements,
            better_answer: payload.better_answer,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, docPath);
      }
    }
  },

  async saveInterviewSession(uid: string, session: InterviewSessionRecord): Promise<void> {
    const safeId = sanitizeId(session.id, 'is');
    const safeStudentId = sanitizeId(session.student_id, `stu_${uid.slice(0, 8)}`);
    const path = `users/${uid}/interviewSessions/${safeId}`;
    const ref = doc(db, 'users', uid, 'interviewSessions', safeId);
    try {
      const existing = await getDoc(ref);
      if (existing.exists()) return;
      await setDoc(
        ref,
        stripUndefined({
          ownerId: uid,
          id: safeId,
          student_id: safeStudentId,
          target_role: normalizeRole(session.target_role),
          created_at: (session.created_at || new Date().toISOString()).slice(0, 64),
          total_score: Math.max(0, Math.min(100, Number(session.total_score) || 0)),
          max_score: Math.max(1, Math.min(100, Number(session.max_score) || 50)),
          answered_count: Math.max(0, Math.min(20, Number(session.answered_count) || 0)),
          skipped_count: Math.max(0, Math.min(20, Number(session.skipped_count) || 0)),
          rubric_totals: session.rubric_totals || {
            relevance: 0,
            correctness: 0,
            specific_example: 0,
            clarity: 0,
          },
          turns: (session.turns || []).slice(0, 15),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  async deleteInterviewSession(uid: string, sessionId: string): Promise<void> {
    const safeId = sanitizeId(sessionId, 'is');
    const path = `users/${uid}/interviewSessions/${safeId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'interviewSessions', safeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  async clearInterviewSessions(uid: string): Promise<void> {
    await deleteCollectionPaginated(`users/${uid}/interviewSessions`, uid);
  },

  // Idempotent import of guest browser data. Throws if ANY write fails so caller keeps guest copy intact.
  async importGuestDataIntoAccount(
    uid: string,
    user: User,
    guest: GuestDataSnapshot,
  ): Promise<ImportSummary> {
    const summary: ImportSummary = {
      profileSaved: false,
      resumesSaved: 0,
      jobMatchesSaved: 0,
      lineHelpsSaved: 0,
      quizResultsSaved: 0,
      roadmapsSaved: 0,
      mentorMessagesSaved: 0,
      interviewTurnsSaved: 0,
      interviewSessionsSaved: 0,
    };

    const studentToSave: StudentRow = guest.student || {
      id: sanitizeId(`stu_${uid.slice(0, 8)}`, 'stu'),
      name: user.displayName || 'Student',
      branch: '',
      year: '3rd Year',
      target_role: 'Full Stack',
    };

    const latestResumeId = guest.resumes.length
      ? guest.resumes[guest.resumes.length - 1].id
      : undefined;

    await this.saveUserProfile(uid, user, studentToSave, latestResumeId);
    summary.profileSaved = true;

    for (const resume of guest.resumes) {
      const savedResumeId = await this.saveResume(uid, resume);
      summary.resumesSaved += 1;

      if (resume.job_match) {
        await this.saveJobMatch(uid, savedResumeId, resume.job_match);
        summary.jobMatchesSaved += 1;
      }

      if (resume.line_help) {
        for (const [lineId, entry] of Object.entries(resume.line_help)) {
          await this.saveLineHelp(uid, savedResumeId, lineId, entry);
          summary.lineHelpsSaved += 1;
        }
      }

      if (resume.quiz_result) {
        await this.saveQuizResult(uid, savedResumeId, resume.quiz_result);
        summary.quizResultsSaved += 1;
      }
    }

    if (guest.roadmaps.length > 0) {
      await this.replaceRoadmaps(uid, guest.roadmaps);
      summary.roadmapsSaved = guest.roadmaps.length;
    }

    for (const msg of guest.mentorMessages) {
      await this.appendMentorMessage(uid, msg);
      summary.mentorMessagesSaved += 1;
    }

    if (guest.interviewTurns.length > 0) {
      await this.saveInterviewTurns(uid, studentToSave.id, guest.interviewTurns);
      summary.interviewTurnsSaved = guest.interviewTurns.length;
    }

    for (const session of guest.interviewSessions) {
      await this.saveInterviewSession(uid, session);
      summary.interviewSessionsSaved += 1;
    }

    return summary;
  },

  // Deletes ALL subcollections bottom-up, then the top-level /users/{uid} document.
  // Fails loudly with details if ANY part cannot be deleted.
  async deleteAllUserData(uid: string): Promise<void> {
    const failures: string[] = [];

    // 1. Delete all resume subcollections first, then resumes
    try {
      const resumesSnap = await getDocs(
        query(collection(db, `users/${uid}/resumes`), where('ownerId', '==', uid), limit(200)),
      );
      for (const rDoc of resumesSnap.docs) {
        for (const sub of ['jobMatches', 'lineHelps', 'quizResults']) {
          try {
            await deleteCollectionPaginated(`users/${uid}/resumes/${rDoc.id}/${sub}`, uid);
          } catch (err) {
            failures.push(`resume ${rDoc.id}/${sub}: ${err instanceof Error ? err.message : 'delete failed'}`);
          }
        }
        try {
          await deleteDoc(rDoc.ref);
        } catch (err) {
          failures.push(`resume ${rDoc.id}: ${err instanceof Error ? err.message : 'delete failed'}`);
        }
      }
    } catch (err) {
      failures.push(`resumes: ${err instanceof Error ? err.message : 'delete failed'}`);
    }

    // 2. Delete all other top-level subcollections under /users/{uid}
    for (const colName of ['roadmaps', 'mentorMessages', 'interviewTurns', 'interviewSessions']) {
      try {
        await deleteCollectionPaginated(`users/${uid}/${colName}`, uid);
      } catch (err) {
        failures.push(`${colName}: ${err instanceof Error ? err.message : 'delete failed'}`);
      }
    }

    if (failures.length > 0) {
      throw new Error(
        `Some saved data could not be deleted (${failures.length} step${failures.length === 1 ? '' : 's'} failed). Please try again.`,
      );
    }

    // 3. Delete top-level profile document only after every subcollection succeeded
    try {
      await deleteDoc(doc(db, 'users', uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  },
};
