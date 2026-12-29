import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const MODEL = 'gemini-3.5-flash-lite';
const FAST_CONFIG = { thinking_level: 'minimal' as const };

function getClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error(
      'AI service is not configured. Please ensure GEMINI_API_KEY is set in your environment secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseJsonResponse<T>(raw: string | undefined, schema: z.ZodType<T>, label: string): T {
  if (!raw || !raw.trim()) {
    throw new Error(`The AI service returned an empty response for ${label}. Please try again.`);
  }
  let parsed: unknown;
  try {
    const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    parsed = JSON.parse(cleaned);
  } catch (err) {
    console.error(`Failed to parse JSON for ${label}:`, raw.slice(0, 500));
    throw new Error(`The AI service returned invalid structured data for ${label}.`, { cause: err });
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    console.error(`Schema validation failed for ${label}:`, result.error.issues);
    throw new Error(`The AI response for ${label} did not match the expected structure.`);
  }
  return result.data;
}

// ==========================================
// 1. Resume Extraction & Role Analysis
// ==========================================

export const ExtractedResumeSchema = z.object({
  personal_info: z.object({
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    location: z.string(),
    links: z.array(z.string()),
  }),
  education: z.array(
    z.object({
      institution: z.string(),
      degree: z.string(),
      field: z.string(),
      year: z.string(),
      grade: z.string(),
    }),
  ),
  technical_skills: z.array(z.string()),
  programming_languages: z.array(z.string()),
  frameworks: z.array(z.string()),
  tools: z.array(z.string()),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      technologies: z.array(z.string()),
      outcomes: z.string(),
    }),
  ),
  internships: z.array(
    z.object({
      role: z.string(),
      organization: z.string(),
      duration: z.string(),
      details: z.string(),
    }),
  ),
  certifications: z.array(z.string()),
  work_experience: z.array(
    z.object({
      role: z.string(),
      organization: z.string(),
      duration: z.string(),
      details: z.string(),
    }),
  ),
  achievements: z.array(z.string()),
});

export const ResumeAnalysisSchema = z.object({
  target_role: z.string(),
  resume_score: z.number().min(0).max(100),
  scoring_breakdown: z.object({
    requiredSkills: z.object({ score: z.number().min(0).max(30), max: z.literal(30), explanation: z.string() }),
    projects: z.object({ score: z.number().min(0).max(25), max: z.literal(25), explanation: z.string() }),
    education: z.object({ score: z.number().min(0).max(15), max: z.literal(15), explanation: z.string() }),
    experience: z.object({ score: z.number().min(0).max(15), max: z.literal(15), explanation: z.string() }),
    resumeQuality: z.object({ score: z.number().min(0).max(15), max: z.literal(15), explanation: z.string() }),
  }),
  matched_skills: z.array(z.string()),
  missing_skills: z.array(z.string()),
  unverified_skills: z.array(z.string()),
  project_analysis: z.string(),
  education_analysis: z.string(),
  suggestions: z.array(
    z.object({
      section: z.string(),
      recommendation: z.string(),
      priority: z.enum(['High', 'Medium', 'Low']),
    }),
  ),
  readiness_indicator: z.enum(['Foundational', 'Developing', 'Competitive', 'Interview Ready']),
  readiness_summary: z.string(),
  follow_up_questions: z.array(z.string()),
  roadmap: z.array(
    z.object({
      week: z.number(),
      topic: z.string(),
      milestone: z.string(),
    }),
  ),
});

export async function analyzeResumeWithGemini(rawText: string, targetRole: string) {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: FAST_CONFIG,
    system_instruction: `You are VidyaGuide AI, an evidence-based career and resume mentor for college students.
Strictly follow these honesty rules:
1. Extract ONLY facts explicitly present in the resume text. NEVER invent skills, experience, projects, degrees, grades, or certifications. If a section is absent, return an empty array or empty string.
2. Score strictly using this 100-point rubric and make sure resume_score equals the exact sum of the five category scores:
   - Required skills (0-30 points)
   - Projects (0-25 points)
   - Education (0-15 points)
   - Experience & Internships (0-15 points)
   - Resume quality, clarity & measurable impact (0-15 points)
3. Explain every category score and how it was calculated relative to the target role.
4. Every suggestion must reference a specific resume section or missing role requirement.
5. List skills mentioned in the resume without supporting project/experience evidence under unverified_skills.
6. If information is missing or unclear, include practical follow_up_questions for the student.
7. Never guarantee employment or invent job-market statistics.`,
    input: `Target Job Role: ${targetRole}

Resume Text:
"""
${rawText.slice(0, 18000)}
"""

Extract structured resume details AND perform a complete role comparison analysis against "${targetRole}".`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          extracted: {
            type: 'object',
            properties: {
              personal_info: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  email: { type: 'string' },
                  phone: { type: 'string' },
                  location: { type: 'string' },
                  links: { type: 'array', items: { type: 'string' } },
                },
                required: ['name', 'email', 'phone', 'location', 'links'],
              },
              education: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    institution: { type: 'string' },
                    degree: { type: 'string' },
                    field: { type: 'string' },
                    year: { type: 'string' },
                    grade: { type: 'string' },
                  },
                  required: ['institution', 'degree', 'field', 'year', 'grade'],
                },
              },
              technical_skills: { type: 'array', items: { type: 'string' } },
              programming_languages: { type: 'array', items: { type: 'string' } },
              frameworks: { type: 'array', items: { type: 'string' } },
              tools: { type: 'array', items: { type: 'string' } },
              projects: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    description: { type: 'string' },
                    technologies: { type: 'array', items: { type: 'string' } },
                    outcomes: { type: 'string' },
                  },
                  required: ['name', 'description', 'technologies', 'outcomes'],
                },
              },
              internships: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    role: { type: 'string' },
                    organization: { type: 'string' },
                    duration: { type: 'string' },
                    details: { type: 'string' },
                  },
                  required: ['role', 'organization', 'duration', 'details'],
                },
              },
              certifications: { type: 'array', items: { type: 'string' } },
              work_experience: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    role: { type: 'string' },
                    organization: { type: 'string' },
                    duration: { type: 'string' },
                    details: { type: 'string' },
                  },
                  required: ['role', 'organization', 'duration', 'details'],
                },
              },
              achievements: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'personal_info',
              'education',
              'technical_skills',
              'programming_languages',
              'frameworks',
              'tools',
              'projects',
              'internships',
              'certifications',
              'work_experience',
              'achievements',
            ],
          },
          analysis: {
            type: 'object',
            properties: {
              target_role: { type: 'string' },
              resume_score: { type: 'integer' },
              scoring_breakdown: {
                type: 'object',
                properties: {
                  requiredSkills: {
                    type: 'object',
                    properties: { score: { type: 'integer' }, max: { type: 'integer' }, explanation: { type: 'string' } },
                    required: ['score', 'max', 'explanation'],
                  },
                  projects: {
                    type: 'object',
                    properties: { score: { type: 'integer' }, max: { type: 'integer' }, explanation: { type: 'string' } },
                    required: ['score', 'max', 'explanation'],
                  },
                  education: {
                    type: 'object',
                    properties: { score: { type: 'integer' }, max: { type: 'integer' }, explanation: { type: 'string' } },
                    required: ['score', 'max', 'explanation'],
                  },
                  experience: {
                    type: 'object',
                    properties: { score: { type: 'integer' }, max: { type: 'integer' }, explanation: { type: 'string' } },
                    required: ['score', 'max', 'explanation'],
                  },
                  resumeQuality: {
                    type: 'object',
                    properties: { score: { type: 'integer' }, max: { type: 'integer' }, explanation: { type: 'string' } },
                    required: ['score', 'max', 'explanation'],
                  },
                },
                required: ['requiredSkills', 'projects', 'education', 'experience', 'resumeQuality'],
              },
              matched_skills: { type: 'array', items: { type: 'string' } },
              missing_skills: { type: 'array', items: { type: 'string' } },
              unverified_skills: { type: 'array', items: { type: 'string' } },
              project_analysis: { type: 'string' },
              education_analysis: { type: 'string' },
              suggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    section: { type: 'string' },
                    recommendation: { type: 'string' },
                    priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                  },
                  required: ['section', 'recommendation', 'priority'],
                },
              },
              readiness_indicator: {
                type: 'string',
                enum: ['Foundational', 'Developing', 'Competitive', 'Interview Ready'],
              },
              readiness_summary: { type: 'string' },
              follow_up_questions: { type: 'array', items: { type: 'string' } },
              roadmap: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    week: { type: 'integer' },
                    topic: { type: 'string' },
                    milestone: { type: 'string' },
                  },
                  required: ['week', 'topic', 'milestone'],
                },
              },
            },
            required: [
              'target_role',
              'resume_score',
              'scoring_breakdown',
              'matched_skills',
              'missing_skills',
              'unverified_skills',
              'project_analysis',
              'education_analysis',
              'suggestions',
              'readiness_indicator',
              'readiness_summary',
              'follow_up_questions',
              'roadmap',
            ],
          },
        },
        required: ['extracted', 'analysis'],
      },
    },
  });

  const combined = parseJsonResponse(
    interaction.output_text,
    z.object({ extracted: ExtractedResumeSchema, analysis: ResumeAnalysisSchema }),
    'resume analysis',
  );

  // Enforce exact arithmetic consistency on the 100-point rubric.
  const b = combined.analysis.scoring_breakdown;
  combined.analysis.scoring_breakdown.requiredSkills.max = 30;
  combined.analysis.scoring_breakdown.projects.max = 25;
  combined.analysis.scoring_breakdown.education.max = 15;
  combined.analysis.scoring_breakdown.experience.max = 15;
  combined.analysis.scoring_breakdown.resumeQuality.max = 15;
  combined.analysis.resume_score = Math.min(
    100,
    Math.max(
      0,
      b.requiredSkills.score + b.projects.score + b.education.score + b.experience.score + b.resumeQuality.score,
    ),
  );
  combined.analysis.target_role = targetRole;

  return combined;
}

// ==========================================
// 2. Skill Assessment Generator
// ==========================================

export const AssessmentQuestionsSchema = z.object({
  questions: z.array(
    z.object({
      id: z.number(),
      category: z.string(),
      difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
      question: z.string(),
      options: z.array(z.string()).length(4),
      correct_index: z.number().int().min(0).max(3),
      explanation: z.string(),
      skill_tag: z.string(),
    }),
  ),
});

export async function generateAssessmentWithGemini(
  targetRole: string,
  difficulty: string,
  count: number,
  knownSkills: string[],
) {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: FAST_CONFIG,
    system_instruction: `You are a technical assessment author creating practical multiple-choice quizzes for college students preparing for software and data careers.
Cover a balanced mix of: Programming fundamentals, Technical concepts, Problem solving, Frameworks, Database knowledge, and Practical development.
Each question must have exactly 4 plausible, distinct options, one unambiguous correct_index (0-3), a concise explanation, and a short skill_tag.`,
    input: `Generate exactly ${count} multiple-choice questions for the role "${targetRole}" at "${difficulty}" difficulty.
Student's listed skills (use to test verification rather than assume mastery): ${knownSkills.join(', ') || 'None specified yet'}.`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'integer' },
                category: { type: 'string' },
                difficulty: { type: 'string', enum: ['Beginner', 'Intermediate', 'Advanced'] },
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correct_index: { type: 'integer' },
                explanation: { type: 'string' },
                skill_tag: { type: 'string' },
              },
              required: ['id', 'category', 'difficulty', 'question', 'options', 'correct_index', 'explanation', 'skill_tag'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const data = parseJsonResponse(interaction.output_text, AssessmentQuestionsSchema, 'skill assessment');
  return data.questions.slice(0, count).map((q, idx) => ({ ...q, id: idx + 1 }));
}

// ==========================================
// 3. Career Recommendations Engine
// ==========================================

export const CareerRecommendationsSchema = z.object({
  recommendations: z.array(
    z.object({
      role: z.string(),
      match_score: z.number().min(0).max(100),
      match_explanation: z.string(),
      required_skills: z.array(z.string()),
      matched_skills: z.array(z.string()),
      missing_skills: z.array(z.string()),
      suggested_projects: z.array(z.string()),
      learning_difficulty: z.enum(['Beginner-Friendly', 'Intermediate', 'Advanced']),
      next_steps: z.array(z.string()),
    }),
  ),
});

export async function generateCareerRecommendationsWithGemini(contextSummary: string) {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: FAST_CONFIG,
    system_instruction: `You are an objective career advisor for university students.
Recommend 4 to 5 well-matched career roles grounded STRICTLY in the student's actual profile, extracted resume evidence, and verified quiz scores.
Rules:
- Never claim a skill is mastered solely because the student typed it in their profile; distinguish quiz-verified strengths from self-reported skills.
- Never guarantee employment or invent salary/job-market statistics.
- Explain clearly why each role fits or what gaps exist.
- Suggest concrete, resume-worthy student projects.`,
    input: `Analyze this student's career data and generate 5 role recommendations ranked by suitability:

${contextSummary}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          recommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                role: { type: 'string' },
                match_score: { type: 'integer' },
                match_explanation: { type: 'string' },
                required_skills: { type: 'array', items: { type: 'string' } },
                matched_skills: { type: 'array', items: { type: 'string' } },
                missing_skills: { type: 'array', items: { type: 'string' } },
                suggested_projects: { type: 'array', items: { type: 'string' } },
                learning_difficulty: {
                  type: 'string',
                  enum: ['Beginner-Friendly', 'Intermediate', 'Advanced'],
                },
                next_steps: { type: 'array', items: { type: 'string' } },
              },
              required: [
                'role',
                'match_score',
                'match_explanation',
                'required_skills',
                'matched_skills',
                'missing_skills',
                'suggested_projects',
                'learning_difficulty',
                'next_steps',
              ],
            },
          },
        },
        required: ['recommendations'],
      },
    },
  });

  return parseJsonResponse(interaction.output_text, CareerRecommendationsSchema, 'career recommendations');
}

// ==========================================
// 4. Personalized Learning Roadmap Generator
// ==========================================

export const RoadmapSchema = z.object({
  summary: z.string(),
  weeks: z.array(
    z.object({
      week: z.number().int().min(1),
      topic: z.string(),
      objectives: z.array(z.string()),
      description: z.string(),
      exercises: z.array(z.string()),
      project_assignment: z.string(),
      resources: z.array(
        z.object({
          title: z.string(),
          type: z.string(),
          description: z.string(),
        }),
      ),
      milestone: z.string(),
      expected_outcome: z.string(),
    }),
  ),
});

export async function generateRoadmapWithGemini(
  targetRole: string,
  durationWeeks: number,
  contextSummary: string,
) {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: FAST_CONFIG,
    system_instruction: `You are a curriculum designer building realistic, sequential weekly career roadmaps for college students.
Produce exactly ${durationWeeks} weekly modules. Prioritize missing skills from the student's resume analysis and weak topics from skill assessments.
Do not invent fake URLs—recommend well-known books, official documentation names, or topic keywords with clear descriptions.`,
    input: `Create a ${durationWeeks}-week personalized learning roadmap for target role: "${targetRole}".

Student Context:
${contextSummary}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          weeks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                week: { type: 'integer' },
                topic: { type: 'string' },
                objectives: { type: 'array', items: { type: 'string' } },
                description: { type: 'string' },
                exercises: { type: 'array', items: { type: 'string' } },
                project_assignment: { type: 'string' },
                resources: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      type: { type: 'string' },
                      description: { type: 'string' },
                    },
                    required: ['title', 'type', 'description'],
                  },
                },
                milestone: { type: 'string' },
                expected_outcome: { type: 'string' },
              },
              required: [
                'week',
                'topic',
                'objectives',
                'description',
                'exercises',
                'project_assignment',
                'resources',
                'milestone',
                'expected_outcome',
              ],
            },
          },
        },
        required: ['summary', 'weeks'],
      },
    },
  });

  return parseJsonResponse(interaction.output_text, RoadmapSchema, 'learning roadmap');
}

// ==========================================
// 5. AI Career Mentor Chatbot
// ==========================================

export async function chatWithMentor(
  message: string,
  contextSummary: string,
  history: Array<{ message: string; response: string }>,
): Promise<string> {
  const ai = getClient();
  const formattedHistory = history
    .map((h) => `Student: ${h.message}\nMentor: ${h.response}`)
    .join('\n\n');

  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: FAST_CONFIG,
    system_instruction: `You are VidyaGuide AI, an encouraging, practical, and honest career mentor for college students.
Guidelines:
- Ground advice in the student's actual profile, resume analysis, skill assessment results, missing skills, and active learning roadmap below.
- Never fabricate student achievements, skills, internships, or certifications.
- Explain technical concepts step by step with plain, understandable language.
- Avoid generic filler when specific student context is available.
- Ask helpful follow-up questions when the student's goal or background needs clarification.
- Keep formatting clean using clear headings, concise paragraphs, and short bullet lists (no raw JSON).

Student Context:
${contextSummary}`,
    input: `${formattedHistory ? `Recent Conversation History:\n${formattedHistory}\n\n` : ''}Student Question: ${message}`,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The AI mentor returned an empty response. Please try asking again.');
  }
  return text;
}

// ==========================================
// 6. Mock Interview Engine
// ==========================================

export const InterviewQuestionsSchema = z.object({
  questions: z.array(
    z.object({
      id: z.number(),
      topic: z.string(),
      question: z.string(),
      focus_points: z.array(z.string()),
    }),
  ),
});

export async function generateInterviewQuestionsWithGemini(
  targetRole: string,
  experienceLevel: string,
  interviewType: string,
  difficulty: string,
  totalQuestions: number,
  studentContextSummary: string,
) {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: FAST_CONFIG,
    system_instruction: `You are conducting a structured written mock interview for a college student.
Create ${totalQuestions} distinct, progressive interview questions suited to the selected role, interview type, experience level, and difficulty.
If the interview type is Project-based interview, reference the student's actual listed projects ONLY if present in context; otherwise ask about a representative academic project they've built.
Never claim to evaluate spoken communication or voice delivery—this is a written text interview.`,
    input: `Role: ${targetRole}
Experience Level: ${experienceLevel}
Interview Type: ${interviewType}
Difficulty: ${difficulty}

Student Context:
${studentContextSummary}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'integer' },
                topic: { type: 'string' },
                question: { type: 'string' },
                focus_points: { type: 'array', items: { type: 'string' } },
              },
              required: ['id', 'topic', 'question', 'focus_points'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const data = parseJsonResponse(interaction.output_text, InterviewQuestionsSchema, 'interview questions');
  return data.questions.slice(0, totalQuestions).map((q, idx) => ({ ...q, id: idx + 1 }));
}

export const AnswerEvaluationSchema = z.object({
  score: z.number().min(0).max(100),
  technical_correctness: z.number().min(0).max(25),
  relevance: z.number().min(0).max(25),
  completeness: z.number().min(0).max(25),
  clarity: z.number().min(0).max(25),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  suggested_better_answer: z.string(),
});

export async function evaluateInterviewAnswerWithGemini(
  targetRole: string,
  interviewType: string,
  question: string,
  focusPoints: string[],
  studentAnswer: string,
) {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: FAST_CONFIG,
    system_instruction: `You are evaluating a student's WRITTEN answer in a mock interview.
Score strictly on four dimensions (0-25 each; score = exact sum 0-100):
- technical_correctness (0-25)
- relevance (0-25)
- completeness (0-25)
- clarity (0-25) (clarity of written explanation)
Do NOT comment on spoken communication, voice, tone, or body language.
Be constructive, specific, and honest. Point out what was missing or inaccurate.`,
    input: `Role: ${targetRole}
Interview Type: ${interviewType}
Question: ${question}
Key Focus Points: ${focusPoints.join('; ')}

Student's Written Answer:
"""
${studentAnswer.slice(0, 6000)}
"""`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          score: { type: 'integer' },
          technical_correctness: { type: 'integer' },
          relevance: { type: 'integer' },
          completeness: { type: 'integer' },
          clarity: { type: 'integer' },
          strengths: { type: 'array', items: { type: 'string' } },
          improvements: { type: 'array', items: { type: 'string' } },
          suggested_better_answer: { type: 'string' },
        },
        required: [
          'score',
          'technical_correctness',
          'relevance',
          'completeness',
          'clarity',
          'strengths',
          'improvements',
          'suggested_better_answer',
        ],
      },
    },
  });

  const data = parseJsonResponse(interaction.output_text, AnswerEvaluationSchema, 'answer evaluation');
  data.score = Math.min(
    100,
    Math.max(0, data.technical_correctness + data.relevance + data.completeness + data.clarity),
  );
  return data;
}

export const FinalInterviewReportSchema = z.object({
  summary: z.string(),
  overall_strengths: z.array(z.string()),
  priority_improvements: z.array(z.string()),
  recommended_next_steps: z.array(z.string()),
});

export async function generateInterviewReportWithGemini(
  targetRole: string,
  interviewType: string,
  overallScore: number,
  transcriptSummary: string,
) {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: FAST_CONFIG,
    system_instruction: `Summarize a completed written mock interview session for a college student. Do not claim to have evaluated spoken delivery or voice. Keep feedback concrete and encouraging.`,
    input: `Role: ${targetRole}
Interview Type: ${interviewType}
Average Score: ${overallScore}/100

Session Transcript & Evaluations:
${transcriptSummary}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          overall_strengths: { type: 'array', items: { type: 'string' } },
          priority_improvements: { type: 'array', items: { type: 'string' } },
          recommended_next_steps: { type: 'array', items: { type: 'string' } },
        },
        required: ['summary', 'overall_strengths', 'priority_improvements', 'recommended_next_steps'],
      },
    },
  });

  return parseJsonResponse(interaction.output_text, FinalInterviewReportSchema, 'interview report');
}
