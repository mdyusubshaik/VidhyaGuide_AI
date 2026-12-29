export const TARGET_ROLES = [
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Python Developer',
  'AI/ML Engineer',
  'Data Analyst',
  'Data Scientist',
  'Java Developer',
  'Cybersecurity Analyst',
  'Cloud Engineer',
] as const;

export const INTERVIEW_TYPES = [
  'Technical interview',
  'HR interview',
  'Project-based interview',
  'Programming interview',
] as const;

export const EXPERIENCE_LEVELS = [
  'Fresher / Student',
  'Internship Applicant',
  'Junior / Entry-Level (0-1 yr)',
] as const;

export const DIFFICULTY_LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;

export const ACADEMIC_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year / Final Year',
  'Postgraduate',
] as const;

export const LEARNING_PREFERENCES = [
  'Project-based',
  'Structured Documentation',
  'Video & Guided Courses',
  'Practice & Problem Solving',
] as const;

export interface StudentProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  college: string;
  degree: string;
  branch: string;
  academicYear: string;
  graduationYear: string;
  technicalSkills: string[];
  interests: string[];
  preferredDomain: string;
  targetRole: string;
  learningPreferences: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeScoreBreakdown {
  requiredSkills: { score: number; max: 30; explanation: string };
  projects: { score: number; max: 25; explanation: string };
  education: { score: number; max: 15; explanation: string };
  experience: { score: number; max: 15; explanation: string };
  resumeQuality: { score: number; max: 15; explanation: string };
}

export interface ResumeAnalysisData {
  target_role: string;
  resume_score: number;
  scoring_breakdown: ResumeScoreBreakdown;
  matched_skills: string[];
  missing_skills: string[];
  unverified_skills: string[];
  project_analysis: string;
  education_analysis: string;
  suggestions: Array<{ section: string; recommendation: string; priority: 'High' | 'Medium' | 'Low' }>;
  readiness_indicator: 'Foundational' | 'Developing' | 'Competitive' | 'Interview Ready';
  readiness_summary: string;
  follow_up_questions: string[];
  roadmap: Array<{ week: number; topic: string; milestone: string }>;
}

export interface ExtractedResumeData {
  personal_info: { name: string; email: string; phone: string; location: string; links: string[] };
  education: Array<{ institution: string; degree: string; field: string; year: string; grade: string }>;
  technical_skills: string[];
  programming_languages: string[];
  frameworks: string[];
  tools: string[];
  projects: Array<{ name: string; description: string; technologies: string[]; outcomes: string }>;
  internships: Array<{ role: string; organization: string; duration: string; details: string }>;
  certifications: string[];
  work_experience: Array<{ role: string; organization: string; duration: string; details: string }>;
  achievements: string[];
}
