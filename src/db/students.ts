import { eq, desc, and } from 'drizzle-orm';
import { db } from './index.ts';
import {
  students,
  resumes,
  assessments,
  careerRecommendations,
  roadmaps,
  roadmapTasks,
  mentorConversations,
  interviewSessions,
} from './schema.ts';

export type StudentRecord = typeof students.$inferSelect;

export async function getOrCreateStudent(
  uid: string,
  email: string,
  displayName?: string,
): Promise<StudentRecord> {
  try {
    const existing = await db
      .select()
      .from(students)
      .where(eq(students.uid, uid))
      .limit(1);

    if (existing[0]) {
      return existing[0];
    }

    const inserted = await db
      .insert(students)
      .values({
        uid,
        email,
        name: displayName || email.split('@')[0] || 'Student',
      })
      .onConflictDoUpdate({
        target: students.uid,
        set: { email },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database student upsert failed:', error);
    throw new Error('Unable to access student profile right now. Please try again.', {
      cause: error,
    });
  }
}

export async function getStudentContext(student: StudentRecord) {
  try {
    const [latestResume] = await db
      .select()
      .from(resumes)
      .where(and(eq(resumes.studentId, student.id), eq(resumes.isActive, true)))
      .orderBy(desc(resumes.uploadedAt))
      .limit(1);

    const recentAssessments = await db
      .select({
        id: assessments.id,
        targetRole: assessments.targetRole,
        difficulty: assessments.difficulty,
        score: assessments.score,
        resultsJson: assessments.resultsJson,
        completedAt: assessments.completedAt,
      })
      .from(assessments)
      .where(and(eq(assessments.studentId, student.id), eq(assessments.status, 'completed')))
      .orderBy(desc(assessments.completedAt))
      .limit(5);

    const [activeRoadmap] = await db
      .select()
      .from(roadmaps)
      .where(and(eq(roadmaps.studentId, student.id), eq(roadmaps.isActive, true)))
      .orderBy(desc(roadmaps.createdAt))
      .limit(1);

    const tasks = activeRoadmap
      ? await db
          .select()
          .from(roadmapTasks)
          .where(eq(roadmapTasks.roadmapId, activeRoadmap.id))
      : [];

    const recentConversations = await db
      .select()
      .from(mentorConversations)
      .where(eq(mentorConversations.studentId, student.id))
      .orderBy(desc(mentorConversations.createdAt))
      .limit(6);

    const recommendations = await db
      .select()
      .from(careerRecommendations)
      .where(eq(careerRecommendations.studentId, student.id))
      .orderBy(desc(careerRecommendations.createdAt))
      .limit(6);

    const completedInterviews = await db
      .select({
        id: interviewSessions.id,
        targetRole: interviewSessions.targetRole,
        interviewType: interviewSessions.interviewType,
        overallScore: interviewSessions.overallScore,
        completedAt: interviewSessions.completedAt,
      })
      .from(interviewSessions)
      .where(and(eq(interviewSessions.studentId, student.id), eq(interviewSessions.status, 'completed')))
      .orderBy(desc(interviewSessions.completedAt))
      .limit(5);

    return {
      latestResume: latestResume ?? null,
      recentAssessments,
      activeRoadmap: activeRoadmap ?? null,
      roadmapTasks: tasks,
      recentConversations: recentConversations.reverse(),
      recommendations,
      completedInterviews,
    };
  } catch (error) {
    console.error('Database student context query failed:', error);
    throw new Error('Unable to load student career context.', { cause: error });
  }
}
