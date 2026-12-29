import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const students = pgTable(
  'students',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    name: text('name').notNull().default(''),
    college: text('college').notNull().default(''),
    degree: text('degree').notNull().default(''),
    branch: text('branch').notNull().default(''),
    academicYear: text('academic_year').notNull().default(''),
    graduationYear: text('graduation_year').notNull().default(''),
    technicalSkills: jsonb('technical_skills').$type<string[]>().notNull().default([]),
    interests: jsonb('interests').$type<string[]>().notNull().default([]),
    preferredDomain: text('preferred_domain').notNull().default(''),
    targetRole: text('target_role').notNull().default('Full Stack Developer'),
    learningPreferences: text('learning_preferences').notNull().default('Project-based'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_students_uid').on(table.uid)],
);

export const resumes = pgTable(
  'resumes',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSize: integer('file_size').notNull(),
    rawText: text('raw_text').notNull(),
    extractedJson: jsonb('extracted_json').$type<Record<string, unknown> | null>(),
    targetRole: text('target_role').notNull().default(''),
    score: integer('score'),
    analysisJson: jsonb('analysis_json').$type<Record<string, unknown> | null>(),
    isActive: boolean('is_active').notNull().default(true),
    uploadedAt: timestamp('uploaded_at').defaultNow().notNull(),
    analyzedAt: timestamp('analyzed_at'),
  },
  (table) => [index('idx_resumes_student').on(table.studentId)],
);

export const assessments = pgTable(
  'assessments',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    targetRole: text('target_role').notNull(),
    difficulty: text('difficulty').notNull().default('Intermediate'),
    questionCount: integer('question_count').notNull(),
    questionsJson: jsonb('questions_json').$type<Array<Record<string, unknown>>>().notNull(),
    answersJson: jsonb('answers_json').$type<Record<string, number> | null>(),
    score: integer('score'),
    correctCount: integer('correct_count'),
    resultsJson: jsonb('results_json').$type<Record<string, unknown> | null>(),
    status: text('status').notNull().default('in_progress'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('idx_assessments_student').on(table.studentId)],
);

export const careerRecommendations = pgTable(
  'career_recommendations',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(),
    matchScore: integer('match_score').notNull().default(0),
    matchExplanation: text('match_explanation').notNull(),
    requiredSkills: jsonb('required_skills').$type<string[]>().notNull().default([]),
    matchedSkills: jsonb('matched_skills').$type<string[]>().notNull().default([]),
    missingSkills: jsonb('missing_skills').$type<string[]>().notNull().default([]),
    suggestedProjects: jsonb('suggested_projects').$type<string[]>().notNull().default([]),
    learningDifficulty: text('learning_difficulty').notNull().default('Intermediate'),
    nextSteps: jsonb('next_steps').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_career_recs_student').on(table.studentId)],
);

export const roadmaps = pgTable(
  'roadmaps',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    targetRole: text('target_role').notNull(),
    durationWeeks: integer('duration_weeks').notNull(),
    summary: text('summary').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_roadmaps_student').on(table.studentId)],
);

export const roadmapTasks = pgTable(
  'roadmap_tasks',
  {
    id: serial('id').primaryKey(),
    roadmapId: integer('roadmap_id')
      .references(() => roadmaps.id, { onDelete: 'cascade' })
      .notNull(),
    week: integer('week').notNull(),
    topic: text('topic').notNull(),
    objectives: jsonb('objectives').$type<string[]>().notNull().default([]),
    description: text('description').notNull(),
    exercises: jsonb('exercises').$type<string[]>().notNull().default([]),
    projectAssignment: text('project_assignment').notNull().default(''),
    resources: jsonb('resources')
      .$type<Array<{ title: string; type: string; description?: string }>>()
      .notNull()
      .default([]),
    milestone: text('milestone').notNull(),
    expectedOutcome: text('expected_outcome').notNull().default(''),
    status: text('status').notNull().default('pending'),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('idx_roadmap_tasks_roadmap').on(table.roadmapId)],
);

export const mentorConversations = pgTable(
  'mentor_conversations',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    message: text('message').notNull(),
    response: text('response').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_mentor_conv_student').on(table.studentId)],
);

export const interviewSessions = pgTable(
  'interview_sessions',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    targetRole: text('target_role').notNull(),
    experienceLevel: text('experience_level').notNull(),
    interviewType: text('interview_type').notNull(),
    difficulty: text('difficulty').notNull(),
    totalQuestions: integer('total_questions').notNull().default(5),
    currentQuestionIndex: integer('current_question_index').notNull().default(0),
    questionsJson: jsonb('questions_json').$type<Array<Record<string, unknown>>>().notNull(),
    answersJson: jsonb('answers_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    evaluationJson: jsonb('evaluation_json').$type<Record<string, unknown> | null>(),
    overallScore: integer('overall_score'),
    status: text('status').notNull().default('in_progress'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('idx_interviews_student').on(table.studentId)],
);
