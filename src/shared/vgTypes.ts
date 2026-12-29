export const VG_ROLES = [
  'Frontend',
  'Backend',
  'Full Stack',
  'Data Analyst',
  'ML Engineer',
] as const;

export type VgRole = (typeof VG_ROLES)[number];

export const VG_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year / Final Year',
  'Recent Graduate',
] as const;

export interface RoleSkillDef {
  name: string;
  tier: 'core' | 'supporting';
  aliases: string[];
}

// Single source of truth for deterministic role-skill scoring (core weight = 2, supporting weight = 1)
export const ROLE_RUBRICS: Record<VgRole, RoleSkillDef[]> = {
  Frontend: [
    { name: 'HTML', tier: 'core', aliases: ['html', 'html5'] },
    { name: 'CSS', tier: 'core', aliases: ['css', 'css3', 'tailwind', 'sass', 'scss'] },
    { name: 'JavaScript', tier: 'core', aliases: ['javascript', 'js', 'es6'] },
    { name: 'React', tier: 'core', aliases: ['react', 'reactjs', 'react.js', 'next.js', 'nextjs'] },
    { name: 'TypeScript', tier: 'core', aliases: ['typescript', 'ts'] },
    { name: 'Git', tier: 'supporting', aliases: ['git', 'github', 'gitlab'] },
    { name: 'REST APIs', tier: 'supporting', aliases: ['rest api', 'rest apis', 'restful', 'fetch api', 'axios'] },
    { name: 'Responsive Design', tier: 'supporting', aliases: ['responsive', 'mobile-first', 'flexbox', 'css grid'] },
    { name: 'Testing', tier: 'supporting', aliases: ['jest', 'vitest', 'cypress', 'playwright', 'testing library'] },
  ],
  Backend: [
    { name: 'Python / Node.js / Java', tier: 'core', aliases: ['python', 'node.js', 'nodejs', 'node', 'java', 'go', 'golang'] },
    { name: 'SQL', tier: 'core', aliases: ['sql', 'postgresql', 'postgres', 'mysql', 'sqlite'] },
    { name: 'REST APIs', tier: 'core', aliases: ['rest api', 'rest apis', 'restful', 'express', 'fastapi', 'django', 'spring boot', 'flask'] },
    { name: 'Authentication & Security', tier: 'core', aliases: ['jwt', 'oauth', 'authentication', 'bcrypt', 'security'] },
    { name: 'Database Design', tier: 'core', aliases: ['schema', 'indexing', 'orm', 'prisma', 'drizzle', 'sqlalchemy', 'mongodb', 'database'] },
    { name: 'Git', tier: 'supporting', aliases: ['git', 'github', 'gitlab'] },
    { name: 'Docker', tier: 'supporting', aliases: ['docker', 'container', 'containers'] },
    { name: 'Testing', tier: 'supporting', aliases: ['pytest', 'jest', 'junit', 'unit test', 'integration test'] },
    { name: 'Caching / Queues', tier: 'supporting', aliases: ['redis', 'kafka', 'rabbitmq', 'celery', 'caching'] },
  ],
  'Full Stack': [
    { name: 'JavaScript / TypeScript', tier: 'core', aliases: ['javascript', 'typescript', 'js', 'ts'] },
    { name: 'React / Frontend Framework', tier: 'core', aliases: ['react', 'next.js', 'nextjs', 'vue', 'angular'] },
    { name: 'Node.js / Backend Framework', tier: 'core', aliases: ['node.js', 'nodejs', 'express', 'fastapi', 'django', 'spring boot', 'flask'] },
    { name: 'SQL / Databases', tier: 'core', aliases: ['sql', 'postgresql', 'postgres', 'mysql', 'mongodb', 'sqlite'] },
    { name: 'HTML & CSS', tier: 'core', aliases: ['html', 'css', 'tailwind'] },
    { name: 'REST APIs', tier: 'supporting', aliases: ['rest api', 'rest apis', 'restful', 'graphql'] },
    { name: 'Git', tier: 'supporting', aliases: ['git', 'github', 'gitlab'] },
    { name: 'Authentication', tier: 'supporting', aliases: ['jwt', 'oauth', 'auth', 'firebase auth'] },
    { name: 'Deployment / Docker', tier: 'supporting', aliases: ['docker', 'vercel', 'render', 'aws', 'ci/cd', 'linux'] },
  ],
  'Data Analyst': [
    { name: 'SQL', tier: 'core', aliases: ['sql', 'postgresql', 'mysql', 'bigquery', 'snowflake', 'sqlite'] },
    { name: 'Python', tier: 'core', aliases: ['python', 'pandas', 'numpy'] },
    { name: 'Excel / Spreadsheets', tier: 'core', aliases: ['excel', 'spreadsheet', 'google sheets', 'vlookup', 'pivot table'] },
    { name: 'Data Visualization', tier: 'core', aliases: ['tableau', 'power bi', 'powerbi', 'matplotlib', 'seaborn', 'plotly', 'looker'] },
    { name: 'Statistics', tier: 'core', aliases: ['statistics', 'statistical', 'hypothesis', 'regression', 'probability', 'a/b test'] },
    { name: 'Data Cleaning', tier: 'supporting', aliases: ['data cleaning', 'etl', 'wrangling', 'preprocessing'] },
    { name: 'Jupyter / Notebooks', tier: 'supporting', aliases: ['jupyter', 'colab', 'notebook'] },
    { name: 'Git', tier: 'supporting', aliases: ['git', 'github'] },
    { name: 'Reporting / Storytelling', tier: 'supporting', aliases: ['dashboard', 'dashboards', 'reporting', 'kpi'] },
  ],
  'ML Engineer': [
    { name: 'Python', tier: 'core', aliases: ['python'] },
    { name: 'Machine Learning', tier: 'core', aliases: ['machine learning', 'scikit-learn', 'sklearn', 'xgboost', 'random forest', 'classification', 'regression'] },
    { name: 'Deep Learning', tier: 'core', aliases: ['pytorch', 'tensorflow', 'keras', 'deep learning', 'neural network', 'transformer'] },
    { name: 'Data Processing', tier: 'core', aliases: ['pandas', 'numpy', 'feature engineering', 'preprocessing'] },
    { name: 'Mathematics & Statistics', tier: 'core', aliases: ['statistics', 'linear algebra', 'probability', 'calculus', 'evaluation metrics', 'f1'] },
    { name: 'SQL', tier: 'supporting', aliases: ['sql', 'postgresql', 'mysql'] },
    { name: 'Model Deployment / MLOps', tier: 'supporting', aliases: ['fastapi', 'flask', 'docker', 'mlops', 'mlflow', 'onnx', 'api'] },
    { name: 'NLP / Computer Vision', tier: 'supporting', aliases: ['nlp', 'natural language', 'opencv', 'computer vision', 'llm', 'hugging face'] },
    { name: 'Git', tier: 'supporting', aliases: ['git', 'github'] },
  ],
};

// Required relational browser-storage table shapes
export interface StudentRow {
  id: string;
  name: string;
  branch: string;
  year: string;
  target_role: VgRole;
}

export interface VerifiedSkillMatch {
  skill: string;
  tier: 'core' | 'supporting';
  quote: string;
  evidence_type: 'project_or_experience' | 'listed_only';
  credit_pct: 100 | 70;
}

export interface DroppedSkillClaim {
  skill: string;
  quote: string;
  reason: 'quote_not_found' | 'negated_or_aspirational';
}

export interface ScoreBreakdown {
  role_skills: {
    score: number;
    max: 60;
    earned_weight: number;
    total_weight: number;
    details: string;
  };
  projects_and_experience: {
    score: number;
    max: 20;
    described: { score: number; max: 8; note: string };
    measurable_result: { score: number; max: 7; note: string };
    link: { score: number; max: 5; note: string };
  };
  education: {
    score: number;
    max: 10;
    note: string;
  };
  contact_email: {
    score: number;
    max: 5;
    value: string | null;
  };
  profile_link: {
    score: number;
    max: 5;
    value: string | null;
  };
  total: number;
}

export interface ExtractedResume {
  skills: Array<{ name: string; quote: string; source: 'project' | 'experience' | 'skills_section' | 'other' }>;
  projects: Array<{ name: string; description: string; quote: string; link: string }>;
  experience: Array<{ role: string; organization: string; duration: string; description: string; quote: string; link: string }>;
  education: Array<{ degree: string; institution: string; year: string; quote: string }>;
  email: string;
  profile_links: string[];
}

export interface StrictAnalysisJson {
  target_role: VgRole;
  resume_score: number;
  matched_skills: string[];
  missing_skills: string[];
  suggestions: string[];
  roadmap: Array<{ week: number; topic: string }>;
}

export interface DetailedSuggestion {
  target: string; // e.g., missing skill name or "Resume line"
  quote?: string;
  recommendation: string;
}

export interface FollowUpQuestion {
  id: string;
  question: string;
  placeholder: string;
  kind: 'hours' | 'text';
}

export interface CareerRecommendation {
  role: string;
  fit_reason: string;
  key_strengths: string[];
  key_gaps: string[];
}

export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export interface QuizQuestion {
  id: number;
  topic: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
  difficulty?: QuizDifficulty;
  source?: 'ai' | 'fallback';
}

export interface SkillLevelSummary {
  level: QuizDifficulty;
  correct: number;
  total: number;
}

export interface QuizResult {
  score_pct: number;
  correct_count: number;
  total: number;
  weak_topics: string[];
  strong_topics: string[];
  answers: Record<string, number>;
  questions: QuizQuestion[];
  skill_levels?: Record<string, SkillLevelSummary>;
  reported_question_ids?: string[];
  used_fallback_count?: number;
  completed_at: string;
}

export interface JobMatchSkill {
  skill: string;
  importance: 'required' | 'preferred';
  jd_quote: string;
  status: 'proven' | 'missing';
  resume_quote?: string;
  evidence_type?: 'project_or_experience' | 'listed_only';
  negated_note?: string;
}

export interface JobMatchResult {
  job_title: string;
  job_description: string;
  match_score: number;
  proven_count: number;
  total_skills: number;
  required_proven: number;
  required_total: number;
  proven_skills: JobMatchSkill[];
  missing_skills: JobMatchSkill[];
  dropped_jd_claims: Array<{ skill: string; quote: string }>;
  analyzed_at: string;
}

export interface WeakResumeLine {
  id: string;
  section: 'project' | 'experience';
  line: string;
  reasons: string[];
}

export interface LineHelpAnswers {
  tools: string;
  part: string;
  result: string;
}

export interface LineRewriteViolation {
  type: 'number' | 'skill' | 'claim';
  token: string;
}

export interface LineHelpEntry {
  answers: LineHelpAnswers;
  rewrite?: string;
  verified: boolean;
  rejected_reason?: string;
  violations?: LineRewriteViolation[];
  updated_at: string;
}

export interface ResumeRow {
  id: string;
  student_id: string;
  file_name: string;
  raw_text: string;
  extracted_json: ExtractedResume;
  score: number;
  analysis_json: StrictAnalysisJson;
  breakdown: ScoreBreakdown;
  verified_matches: VerifiedSkillMatch[];
  dropped_claims: DroppedSkillClaim[];
  detailed_suggestions: DetailedSuggestion[];
  follow_up_questions: FollowUpQuestion[];
  follow_up_answers: Record<string, string>;
  weekly_study_hours: number;
  career_recommendations: CareerRecommendation[];
  quiz_result?: QuizResult;
  job_match?: JobMatchResult;
  line_help?: Record<string, LineHelpEntry>;
  analyzed_at: string;
}

export interface TrustedResource {
  title: string;
  url: string;
  provider: string;
}

export interface RoadmapRow {
  id: string;
  student_id: string;
  week: number;
  topic: string;
  milestone: string;
  tasks: string[];
  estimated_hours: number;
  status: 'pending' | 'done';
  why_included?: string;
  mini_project?: string;
  resources?: TrustedResource[];
  search_phrase?: string;
}

export interface MentorMessageRow {
  id: string;
  student_id: string;
  role: 'student' | 'mentor';
  content: string;
  created_at: string;
}

export interface InterviewTurn {
  question: string;
  topic: string;
  answer: string;
  score: number;
  strengths: string[];
  improvements: string[];
  better_answer: string;
}

export type InterviewQuestionCategory = 'technical' | 'project_experience' | 'behavioural';

export const INTERVIEW_RUBRIC_MAX = {
  relevance: 4,
  correctness: 3,
  specific_example: 2,
  clarity: 1,
  total: 10,
} as const;

export interface InterviewRubricScores {
  relevance: number;
  correctness: number;
  specific_example: number;
  clarity: number;
}

export interface InterviewRubricReasons {
  relevance: string;
  correctness: string;
  specific_example: string;
  clarity: string;
}

export interface InterviewQuestion {
  id: number;
  category: InterviewQuestionCategory;
  topic: string;
  question: string;
  is_missing_skill?: boolean;
  missing_skill?: string;
}

export interface InterviewEvaluation {
  rubric: InterviewRubricScores;
  rubric_reasons: InterviewRubricReasons;
  total_score: number;
  quoted_words: string[];
  is_off_topic?: boolean;
  is_injection_flagged?: boolean;
  strengths: string[];
  improvements: string[];
  better_answer: string;
}

export interface InterviewSessionTurn extends InterviewEvaluation {
  question_id: number;
  category: InterviewQuestionCategory;
  topic: string;
  question: string;
  answer: string;
  skipped: boolean;
  is_missing_skill?: boolean;
  missing_skill?: string;
}

export interface InterviewSessionRecord {
  id: string;
  student_id: string;
  target_role: VgRole;
  created_at: string;
  total_score: number;
  max_score: number;
  answered_count: number;
  skipped_count: number;
  rubric_totals: InterviewRubricScores;
  turns: InterviewSessionTurn[];
}

export const SAMPLE_STUDENT = {
  name: 'Ananya Rao',
  branch: 'Computer Science',
  year: '3rd Year',
  target_role: 'Full Stack' as VgRole,
};

// Includes realistic projects, metrics, email, GitHub/LinkedIn, plus deliberate negated/aspirational lines to demonstrate strict verification!
export const SAMPLE_RESUME_TEXT = `Ananya Rao
Email: ananya.rao@campus.edu
GitHub: https://github.com/ananyarao-dev
LinkedIn: https://linkedin.com/in/ananyarao-cs

EDUCATION
B.Tech in Computer Science and Engineering, National Institute of Technology Warangal (2024 - 2028)
CGPA: 8.6/10 | Relevant Coursework: Data Structures, DBMS, Operating Systems, Web Development

SKILLS
Languages: JavaScript, HTML, CSS, Python, SQL
Frameworks & Libraries: Express, Node.js
Tools: Git, PostgreSQL, VS Code
Notes: Want to learn React next semester. No experience in Docker yet.

PROJECTS
Campus Event Tracker (https://github.com/ananyarao-dev/campus-events)
Built a REST API backend using Node.js, Express, and PostgreSQL with HTML/CSS/JavaScript frontend pages.
Reduced manual student registration time by 45% across 180+ participants during the annual tech fest.

Personal Finance CSV Analyzer
Created a Python script that parses bank statements into SQL tables and generates monthly spending summaries for 1200+ rows in under 2 seconds.

EXPERIENCE
Web Development Club Coordinator (Aug 2025 - Present)
Maintained club website using HTML, CSS, and JavaScript and reviewed student pull requests on Git.
Organized 3 workshops attended by 90 students.`;

export const SAMPLE_JOB_DESCRIPTION = `Junior Full Stack Developer Intern

About the role:
Help build internal student portal features across frontend pages, backend REST APIs, and PostgreSQL.

Required skills:
- Strong fundamentals in JavaScript, HTML, and CSS
- Experience building REST APIs with Node.js and Express
- Proficiency with SQL and PostgreSQL
- Hands-on experience with React for building reusable UI components
- Version control using Git and pull request workflows

Preferred / Nice to have:
- Familiarity with TypeScript
- Basic knowledge of Docker for local development
- Experience writing automated tests with Jest or Vitest`;
