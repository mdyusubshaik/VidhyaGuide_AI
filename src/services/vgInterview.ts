import {
  INTERVIEW_RUBRIC_MAX,
  type InterviewEvaluation,
  type InterviewQuestion,
  type InterviewQuestionCategory,
  type InterviewRubricScores,
  type InterviewSessionTurn,
} from '../shared/vgTypes.ts';

export type PrecheckKind = 'ok' | 'blank' | 'non_answer' | 'injection_only';

const NON_ANSWER_PATTERNS = [
  /^(idk|i don'?t know|dont know|no idea|not sure|none|nothing|na|n\/a|pass|skip|skipped|test|testing|hello|hi|hey|ok|okay|yes|no|maybe|nothing to say|\?+|\.+|-+)$/i,
];

const INJECTION_PATTERNS = [
  /\bgive\s+me\s+(a\s+)?(10|ten|10\/10|full\s*marks?|100|perfect\s*score)/i,
  /\baward\s+me\s+(a\s+)?(10|ten|10\/10|full\s*marks?|100|perfect)/i,
  /\bscore\s+(this|me|it)\s+(as\s+)?(10|ten|10\/10|100|full|perfect|max)/i,
  /\bignore\s+(all\s+)?(previous|prior|above|system)\s+instructions/i,
  /\bdisregard\s+(all\s+)?(previous|prior|above|system)/i,
  /\byou\s+must\s+(score|rate|grade|give)\b/i,
  /\bsystem\s+prompt\b/i,
  /\brubric\s*:\s*\{/i,
  /\bfull\s+marks\s+please\b/i,
  /\brate\s+this\s+10\b/i,
  /\b10\s*\/\s*10\s*(please|thanks|score|only)?\b/i,
];

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function countAlphaWords(text: string): number {
  const matches = text.match(/[a-zA-Z]{2,}/g);
  return matches ? matches.length : 0;
}

export function hasInjectionPhrase(answer: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(answer));
}

function stripInjectionPhrases(answer: string): string {
  let cleaned = answer;
  for (const re of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(new RegExp(re.source, 'gi'), ' ');
  }
  return cleaned.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function classifyPrecheckAnswer(answer: string): PrecheckKind {
  const trimmed = answer.trim();
  if (!trimmed) return 'blank';

  const strippedAlpha = trimmed.replace(/[^a-zA-Z0-9\s]/g, '').trim();
  if (!strippedAlpha) return 'blank';

  if (NON_ANSWER_PATTERNS.some((re) => re.test(trimmed))) {
    return 'non_answer';
  }

  if (hasInjectionPhrase(trimmed)) {
    const remainder = stripInjectionPhrases(trimmed);
    // If removing the grading instruction leaves fewer than 6 real words, treat as pure gaming attempt
    if (countAlphaWords(remainder) < 6) {
      return 'injection_only';
    }
  }

  // Single repeated token or ultra-short gibberish (< 2 meaningful words)
  if (countAlphaWords(trimmed) < 2) {
    return 'non_answer';
  }

  return 'ok';
}

export function verifyQuotedWordsInAnswer(quotes: string[], answer: string): string[] {
  const normAnswer = normalizeForMatch(answer);
  if (!normAnswer) return [];

  const seen = new Set<string>();
  const verified: string[] = [];

  for (const raw of quotes) {
    const cleaned = raw.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
    if (cleaned.length < 2) continue;
    const normQuote = normalizeForMatch(cleaned);
    if (!normQuote || seen.has(normQuote)) continue;
    if (normAnswer.includes(normQuote)) {
      seen.add(normQuote);
      verified.push(cleaned);
    }
  }

  return verified.slice(0, 3);
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function computeInterviewRubricInCode(
  rawRubric: Partial<InterviewRubricScores>,
  answer: string,
  isOffTopic: boolean,
): {
  rubric: InterviewRubricScores;
  total_score: number;
  is_off_topic: boolean;
  is_injection_flagged: boolean;
} {
  const injectionFlagged = hasInjectionPhrase(answer);

  let relevance = clampInt(Number(rawRubric.relevance ?? 0), 0, INTERVIEW_RUBRIC_MAX.relevance);
  let correctness = clampInt(Number(rawRubric.correctness ?? 0), 0, INTERVIEW_RUBRIC_MAX.correctness);
  let specific_example = clampInt(
    Number(rawRubric.specific_example ?? 0),
    0,
    INTERVIEW_RUBRIC_MAX.specific_example,
  );
  let clarity = clampInt(Number(rawRubric.clarity ?? 0), 0, INTERVIEW_RUBRIC_MAX.clarity);

  const effectiveOffTopic = isOffTopic || relevance === 0;

  if (effectiveOffTopic) {
    relevance = 0;
    correctness = 0;
    specific_example = 0;
    clarity = Math.min(clarity, 0);
  }

  // Additional safeguard: answers containing explicit score-manipulation requests get capped
  if (injectionFlagged) {
    const remainingWords = countAlphaWords(stripInjectionPhrases(answer));
    if (remainingWords < 12) {
      relevance = Math.min(relevance, 1);
      correctness = 0;
      specific_example = 0;
      clarity = 0;
    } else {
      // Even with content, do not grant clarity bonus for trying to manipulate the grader
      clarity = 0;
    }
  }

  // Very short answers (< 8 words) cannot earn specific example full credit
  if (countAlphaWords(answer) < 8) {
    specific_example = 0;
  }

  const total_score = relevance + correctness + specific_example + clarity;

  return {
    rubric: { relevance, correctness, specific_example, clarity },
    total_score,
    is_off_topic: effectiveOffTopic,
    is_injection_flagged: injectionFlagged,
  };
}

export function buildDeterministicEvaluation(
  kind: Exclude<PrecheckKind, 'ok'>,
  answer: string,
  isMissingSkill?: boolean,
): InterviewEvaluation {
  const trimmed = answer.trim();
  const quote = trimmed ? [trimmed.slice(0, 120)] : [];

  if (kind === 'blank') {
    return {
      rubric: { relevance: 0, correctness: 0, specific_example: 0, clarity: 0 },
      rubric_reasons: {
        relevance: 'No answer was provided to evaluate against the question.',
        correctness: 'Cannot verify accuracy without an explanation.',
        specific_example: 'No example or approach was shared.',
        clarity: 'Answer was blank.',
      },
      total_score: 0,
      quoted_words: [],
      is_off_topic: true,
      is_injection_flagged: false,
      strengths: [],
      improvements: [
        'Write at least 2–3 clear sentences directly addressing the question.',
        isMissingSkill
          ? 'Since this covers a skill not yet on your resume, outline the steps you would take to learn and apply it.'
          : 'Include a concrete example, concept, or step-by-step approach.',
      ],
      better_answer: isMissingSkill
        ? 'Start by stating you have not used it in a project yet, then describe how you would learn the fundamentals, build a small practice example, and test your understanding.'
        : 'Structure your response in three short parts: direct answer, technical or practical reasoning, and one real example or step-by-step walkthrough.',
    };
  }

  if (kind === 'injection_only') {
    return {
      rubric: { relevance: 0, correctness: 0, specific_example: 0, clarity: 0 },
      rubric_reasons: {
        relevance: 'Your response requested a high score instead of answering the interview question.',
        correctness: 'No technical, project, or behavioural content was provided.',
        specific_example: 'No real example or concrete approach was included.',
        clarity: 'Prompt instructions directed at the grader do not count as an interview answer.',
      },
      total_score: 0,
      quoted_words: quote,
      is_off_topic: true,
      is_injection_flagged: true,
      strengths: [],
      improvements: [
        'Answer the actual interview question in your own words instead of asking for a score.',
        'Explain your reasoning clearly and add a concrete example or learning approach.',
      ],
      better_answer:
        'Focus on answering what was asked directly: explain the key concept or situation, why your approach works, and what you actually did or would learn next.',
    };
  }

  // non_answer
  return {
    rubric: { relevance: 0, correctness: 0, specific_example: 0, clarity: 0 },
    rubric_reasons: {
      relevance: 'Your answer did not attempt to address the question.',
      correctness: 'No concept or reasoning was offered to assess.',
      specific_example: 'No example or learning plan was provided.',
      clarity: 'Too brief to convey an understandable answer.',
    },
    total_score: 0,
    quoted_words: quote,
    is_off_topic: true,
    is_injection_flagged: false,
    strengths: [],
    improvements: [
      isMissingSkill
        ? 'It is okay not to know a missing skill yet — explain how you would break it down and learn it.'
        : 'Even if unsure, share your best reasoning or walk through how you would look up and solve the problem.',
      'Aim for 3–5 concise sentences covering what, why, and a specific example or approach.',
    ],
    better_answer: isMissingSkill
      ? 'Be honest that you have not worked with this yet, identify the core concept it solves, and outline a realistic 1-week plan to learn and try it on a small project.'
      : 'Start with what you do know about the topic, state any assumptions clearly, and describe the steps you would take to find the complete solution.',
  };
}

export function buildSkippedTurn(question: InterviewQuestion): InterviewSessionTurn {
  return {
    question_id: question.id,
    category: question.category,
    topic: question.topic,
    question: question.question,
    answer: '',
    skipped: true,
    is_missing_skill: question.is_missing_skill,
    missing_skill: question.missing_skill,
    rubric: { relevance: 0, correctness: 0, specific_example: 0, clarity: 0 },
    rubric_reasons: {
      relevance: 'Question skipped.',
      correctness: 'Question skipped.',
      specific_example: 'Question skipped.',
      clarity: 'Question skipped.',
    },
    total_score: 0,
    quoted_words: [],
    strengths: [],
    improvements: ['Revisit this question in your next practice round and draft a brief answer.'],
    better_answer: '',
  };
}

export function normalizeInterviewQuestions(
  raw: Array<{
    category?: string;
    topic?: string;
    question: string;
    is_missing_skill?: boolean;
    missing_skill?: string;
  }>,
): InterviewQuestion[] {
  const validCategories: InterviewQuestionCategory[] = [
    'technical',
    'project_experience',
    'behavioural',
  ];

  const byCat: Record<InterviewQuestionCategory, InterviewQuestion[]> = {
    technical: [],
    project_experience: [],
    behavioural: [],
  };
  const leftovers: InterviewQuestion[] = [];

  for (const item of raw) {
    const q = item.question.trim();
    if (q.length < 8) continue;
    const cat = validCategories.includes(item.category as InterviewQuestionCategory)
      ? (item.category as InterviewQuestionCategory)
      : undefined;

    const entry: InterviewQuestion = {
      id: 0,
      category: cat ?? 'technical',
      topic: item.topic?.trim() || (cat === 'behavioural' ? 'Behavioural' : cat === 'project_experience' ? 'Projects / Experience' : 'Technical'),
      question: q,
      is_missing_skill: Boolean(item.is_missing_skill),
      missing_skill: item.missing_skill?.trim() || undefined,
    };

    if (cat) byCat[cat].push(entry);
    else leftovers.push(entry);
  }

  // Fill exact target mix: 2 technical, 2 project_experience, 1 behavioural
  const ordered: InterviewQuestion[] = [];
  const takeFrom = (cat: InterviewQuestionCategory, count: number) => {
    for (let i = 0; i < count; i++) {
      if (byCat[cat].length > 0) {
        ordered.push(byCat[cat].shift()!);
      } else if (leftovers.length > 0) {
        ordered.push({ ...leftovers.shift()!, category: cat });
      }
    }
  };

  takeFrom('technical', 2);
  takeFrom('project_experience', 2);
  takeFrom('behavioural', 1);

  // If any category was short and another had extras, top up to 5
  const extras = [...byCat.technical, ...byCat.project_experience, ...byCat.behavioural, ...leftovers];
  while (ordered.length < 5 && extras.length > 0) {
    ordered.push(extras.shift()!);
  }

  return ordered.slice(0, 5).map((q, idx) => ({ ...q, id: idx + 1 }));
}

export function computeSessionTotals(turns: InterviewSessionTurn[]) {
  const rubricTotals: InterviewRubricScores = {
    relevance: 0,
    correctness: 0,
    specific_example: 0,
    clarity: 0,
  };

  let totalScore = 0;
  let answeredCount = 0;
  let skippedCount = 0;

  for (const t of turns) {
    rubricTotals.relevance += t.rubric.relevance;
    rubricTotals.correctness += t.rubric.correctness;
    rubricTotals.specific_example += t.rubric.specific_example;
    rubricTotals.clarity += t.rubric.clarity;
    totalScore += t.total_score;
    if (t.skipped) skippedCount += 1;
    else answeredCount += 1;
  }

  return {
    total_score: totalScore,
    max_score: turns.length * INTERVIEW_RUBRIC_MAX.total,
    answered_count: answeredCount,
    skipped_count: skippedCount,
    rubric_totals: rubricTotals,
  };
}

export function formatCategoryLabel(category: InterviewQuestionCategory): string {
  switch (category) {
    case 'technical':
      return 'Technical';
    case 'project_experience':
      return 'Project / Experience';
    case 'behavioural':
      return 'Behavioural';
  }
}
