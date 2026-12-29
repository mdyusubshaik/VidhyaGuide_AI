import { jsPDF } from 'jspdf';
import type { ResumeAnalysisData } from '../shared/constants.ts';

export function downloadResumeAnalysisPdf(
  studentName: string,
  fileName: string,
  analysis: ResumeAnalysisData,
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const writeWrapped = (text: string, size = 10, color: [number, number, number] = [30, 41, 59], bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, maxWidth);
    for (const line of lines) {
      ensureSpace(size * 1.45);
      doc.text(line, margin, y);
      y += size * 1.42;
    }
  };

  const sectionHeading = (title: string) => {
    ensureSpace(34);
    y += 10;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 18;
    writeWrapped(title, 12, [15, 27, 61], true);
    y += 4;
  };

  // Header band
  doc.setFillColor(15, 27, 61);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('VidyaGuide AI — Resume Analysis Report', margin, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Student: ${studentName || 'Student'}  |  Target Role: ${analysis.target_role}  |  File: ${fileName}`,
    margin,
    64,
  );
  y = 114;

  // Overall score
  writeWrapped(`Overall Resume Score: ${analysis.resume_score} / 100`, 16, [109, 40, 217], true);
  writeWrapped(`Readiness Indicator: ${analysis.readiness_indicator}`, 11, [15, 27, 61], true);
  y += 2;
  writeWrapped(analysis.readiness_summary, 10, [51, 65, 85]);

  sectionHeading('Category Scoring Breakdown (100-Point Rubric)');
  const rows = [
    ['Required Skills', analysis.scoring_breakdown.requiredSkills],
    ['Projects', analysis.scoring_breakdown.projects],
    ['Education', analysis.scoring_breakdown.education],
    ['Experience & Internships', analysis.scoring_breakdown.experience],
    ['Resume Quality', analysis.scoring_breakdown.resumeQuality],
  ] as const;

  for (const [label, item] of rows) {
    ensureSpace(30);
    writeWrapped(`${label}: ${item.score} / ${item.max}`, 10, [15, 27, 61], true);
    writeWrapped(item.explanation, 9.5, [71, 85, 105]);
    y += 4;
  }

  sectionHeading('Skills Alignment');
  writeWrapped(
    `Matched Skills: ${analysis.matched_skills.length ? analysis.matched_skills.join(', ') : 'None identified'}`,
    10,
    [22, 101, 52],
  );
  y += 2;
  writeWrapped(
    `Missing Skills: ${analysis.missing_skills.length ? analysis.missing_skills.join(', ') : 'None identified'}`,
    10,
    [153, 27, 27],
  );
  y += 2;
  writeWrapped(
    `Needs Verification: ${analysis.unverified_skills.length ? analysis.unverified_skills.join(', ') : 'None flagged'}`,
    10,
    [146, 64, 14],
  );

  sectionHeading('Project & Education Evaluation');
  writeWrapped('Projects:', 10, [15, 27, 61], true);
  writeWrapped(analysis.project_analysis, 9.5, [51, 65, 85]);
  y += 4;
  writeWrapped('Education:', 10, [15, 27, 61], true);
  writeWrapped(analysis.education_analysis, 9.5, [51, 65, 85]);

  sectionHeading('Actionable Resume Improvement Suggestions');
  for (const s of analysis.suggestions) {
    ensureSpace(24);
    writeWrapped(`[${s.priority}] ${s.section}`, 10, [15, 27, 61], true);
    writeWrapped(s.recommendation, 9.5, [51, 65, 85]);
    y += 3;
  }

  if (analysis.follow_up_questions.length > 0) {
    sectionHeading('Follow-up Questions to Strengthen Your Resume');
    for (const q of analysis.follow_up_questions) {
      writeWrapped(`- ${q}`, 9.5, [51, 65, 85]);
    }
  }

  const safeRole = analysis.target_role.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`vidyaguide-resume-analysis-${safeRole}.pdf`);
}
