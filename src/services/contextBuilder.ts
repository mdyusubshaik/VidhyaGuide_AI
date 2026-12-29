import type { StudentRecord } from '../db/students.ts';
import type { ExtractedResumeData, ResumeAnalysisData } from '../shared/constants.ts';

interface ContextBundle {
  latestResume: {
    fileName: string;
    targetRole: string;
    score: number | null;
    extractedJson: Record<string, unknown> | null;
    analysisJson: Record<string, unknown> | null;
  } | null;
  recentAssessments: Array<{
    targetRole: string;
    difficulty: string;
    score: number | null;
    resultsJson: Record<string, unknown> | null;
  }>;
  activeRoadmap: {
    targetRole: string;
    durationWeeks: number;
  } | null;
  roadmapTasks: Array<{
    week: number;
    topic: string;
    milestone: string;
    status: string;
  }>;
  completedInterviews: Array<{
    targetRole: string;
    interviewType: string;
    overallScore: number | null;
  }>;
}

export function buildStudentContextSummary(student: StudentRecord, ctx: ContextBundle): string {
  const lines: string[] = [
    `Student Profile:`,
    `- Name: ${student.name || 'Not provided'}`,
    `- College: ${student.college || 'Not provided'}`,
    `- Degree/Branch: ${[student.degree, student.branch].filter(Boolean).join(' - ') || 'Not provided'}`,
    `- Academic Year: ${student.academicYear || 'Not provided'} (Graduation: ${student.graduationYear || 'Not provided'})`,
    `- Preferred Domain: ${student.preferredDomain || 'Not provided'}`,
    `- Target Role: ${student.targetRole || 'Not specified'}`,
    `- Learning Preference: ${student.learningPreferences || 'Not specified'}`,
    `- Self-reported Technical Skills (NOT verified by assessment unless noted below): ${
      student.technicalSkills?.length ? student.technicalSkills.join(', ') : 'None listed'
    }`,
    `- Interests: ${student.interests?.length ? student.interests.join(', ') : 'None listed'}`,
  ];

  if (ctx.latestResume) {
    lines.push('', `Latest Resume (${ctx.latestResume.fileName}):`);
    if (ctx.latestResume.score !== null && ctx.latestResume.analysisJson) {
      const analysis = ctx.latestResume.analysisJson as unknown as Partial<ResumeAnalysisData>;
      lines.push(`- Analyzed for role: ${ctx.latestResume.targetRole} (Score: ${ctx.latestResume.score}/100)`);
      if (analysis.matched_skills?.length) {
        lines.push(`- Matched Skills: ${analysis.matched_skills.join(', ')}`);
      }
      if (analysis.missing_skills?.length) {
        lines.push(`- Missing Skills: ${analysis.missing_skills.join(', ')}`);
      }
      if (analysis.unverified_skills?.length) {
        lines.push(`- Skills Needing Verification: ${analysis.unverified_skills.join(', ')}`);
      }
      if (analysis.readiness_indicator) {
        lines.push(`- Readiness Indicator: ${analysis.readiness_indicator}`);
      }
    } else {
      lines.push(`- Uploaded but not yet analyzed.`);
    }

    if (ctx.latestResume.extractedJson) {
      const ext = ctx.latestResume.extractedJson as unknown as Partial<ExtractedResumeData>;
      if (ext.projects?.length) {
        lines.push(
          `- Resume Projects: ${ext.projects
            .map((p) => `${p.name} (${p.technologies?.join(', ') || 'tech not listed'})`)
            .join('; ')}`,
        );
      }
      if (ext.internships?.length) {
        lines.push(
          `- Internships: ${ext.internships.map((i) => `${i.role} at ${i.organization}`).join('; ')}`,
        );
      }
      if (ext.certifications?.length) {
        lines.push(`- Certifications: ${ext.certifications.join(', ')}`);
      }
    }
  } else {
    lines.push('', `Resume: No resume uploaded yet.`);
  }

  if (ctx.recentAssessments.length > 0) {
    lines.push('', `Verified Skill Assessments:`);
    for (const a of ctx.recentAssessments) {
      const results = a.resultsJson as {
        strong_skills?: string[];
        weak_skills?: string[];
      } | null;
      lines.push(
        `- ${a.targetRole} (${a.difficulty}): ${a.score ?? 0}% | Strong: ${
          results?.strong_skills?.join(', ') || 'None identified'
        } | Weak: ${results?.weak_skills?.join(', ') || 'None identified'}`,
      );
    }
  } else {
    lines.push('', `Skill Assessments: No completed assessments yet.`);
  }

  if (ctx.activeRoadmap) {
    const completed = ctx.roadmapTasks.filter((t) => t.status === 'completed').length;
    const total = ctx.roadmapTasks.length;
    const nextPending = ctx.roadmapTasks
      .filter((t) => t.status !== 'completed')
      .sort((a, b) => a.week - b.week)
      .slice(0, 3);
    lines.push(
      '',
      `Active Learning Roadmap: ${ctx.activeRoadmap.targetRole} (${ctx.activeRoadmap.durationWeeks} weeks, ${completed}/${total} weeks completed)`,
    );
    if (nextPending.length > 0) {
      lines.push(
        `- Upcoming Weeks: ${nextPending.map((t) => `Week ${t.week}: ${t.topic}`).join('; ')}`,
      );
    }
  }

  if (ctx.completedInterviews.length > 0) {
    lines.push('', `Completed Written Mock Interviews:`);
    for (const i of ctx.completedInterviews) {
      lines.push(`- ${i.targetRole} (${i.interviewType}): ${i.overallScore ?? 0}/100`);
    }
  }

  return lines.join('\n');
}
