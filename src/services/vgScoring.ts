import {
  ROLE_RUBRICS,
  type CareerRecommendation,
  type DetailedSuggestion,
  type DroppedSkillClaim,
  type ExtractedResume,
  type FollowUpQuestion,
  type JobMatchResult,
  type JobMatchSkill,
  type LineRewriteViolation,
  type ScoreBreakdown,
  type StrictAnalysisJson,
  type VerifiedSkillMatch,
  type VgRole,
  type WeakResumeLine,
} from '../shared/vgTypes.ts';

function normalizeWhitespace(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

const NEGATION_PATTERNS: RegExp[] = [
  /\bwant to learn\b/i,
  /\bhoping to learn\b/i,
  /\bplanning to learn\b/i,
  /\bplan to learn\b/i,
  /\beager to learn\b/i,
  /\binterested in learning\b/i,
  /\blooking to learn\b/i,
  /\bwish to learn\b/i,
  /\byet to learn\b/i,
  /\bwill learn\b/i,
  /\bno experience\b/i,
  /\bno prior experience\b/i,
  /\bno knowledge\b/i,
  /\bwithout experience\b/i,
  /\blimited to no\b/i,
  /\bdon'?t know\b/i,
  /\bdo not know\b/i,
  /\bnot familiar\b/i,
  /\bunfamiliar with\b/i,
  /\bzero experience\b/i,
  /\bnone in\b/i,
];

export function quoteExistsInResume(rawResume: string, quote: string): boolean {
  const qNorm = normalizeWhitespace(quote);
  if (!qNorm || qNorm.length < 2) return false;
  const rNorm = normalizeWhitespace(rawResume);
  if (rNorm.includes(qNorm)) return true;

  // Allow slight punctuation stripping for PDF line-break artifacts
  const stripPunct = (s: string) => s.replace(/[^a-z0-9+#./ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const rClean = stripPunct(rNorm);
  const qClean = stripPunct(qNorm);
  return qClean.length >= 3 && rClean.includes(qClean);
}

export function isNegatedOrAspirational(line: string): boolean {
  return NEGATION_PATTERNS.some((re) => re.test(line));
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function aliasAppearsInText(text: string, alias: string): boolean {
  const escaped = escapeRegExp(alias.toLowerCase());
  const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
  return re.test(text);
}

function lineContainsMeasurableMetric(text: string): boolean {
  // Explicit numeric outcome patterns (percentage, multiplier, latency, scale/count, currency, ranking)
  return (
    /\b\d+(\.\d+)?\s*%/.test(text) ||
    /\b\d+(\.\d+)?\s*x\b/i.test(text) ||
    /\$\s*\d+/.test(text) ||
    /\b\d+(\.\d+)?\s*(ms|sec|secs|seconds|minutes|min|hours|hrs|days|users|participants|students|clients|rows|records|downloads|stars|requests|req\/s|endpoints|apis|workshops|projects|teams|pages|fps|gb|mb|kb|tb)\b/i.test(
      text,
    ) ||
    /\b(reduced|increased|improved|cut|boosted|saved|grew|served|handled|processed|automated|built|organized)\b.{0,40}\b\d+/i.test(
      text,
    )
  );
}

function extractEmail(rawResume: string): string | null {
  const match = rawResume.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0] : null;
}

function extractProfileLink(rawResume: string): string | null {
  const match = rawResume.match(
    /(?:https?:\/\/)?(?:www\.)?(?:github\.com\/[a-zA-Z0-9_-]+|linkedin\.com\/in\/[a-zA-Z0-9_-]+)/i,
  );
  return match ? match[0] : null;
}

function extractProjectOrExpLink(rawResume: string, itemLink: string, itemQuote: string): string | null {
  const candidates = [itemLink, itemQuote].filter(Boolean);
  for (const cand of candidates) {
    const m = cand.match(/https?:\/\/[^\s),;>]+/i);
    if (m && quoteExistsInResume(rawResume, m[0])) {
      return m[0];
    }
  }
  return null;
}

export interface DeterministicEvaluation {
  breakdown: ScoreBreakdown;
  verifiedMatches: VerifiedSkillMatch[];
  droppedClaims: DroppedSkillClaim[];
  missingSkills: string[];
  detailedSuggestions: DetailedSuggestion[];
  followUpQuestions: FollowUpQuestion[];
  strictJson: StrictAnalysisJson;
}

export function evaluateResumeInCode(
  rawResume: string,
  targetRole: VgRole,
  extracted: ExtractedResume,
  aiSuggestions: Array<{ target: string; quote?: string; recommendation: string }>,
  aiRoadmap: Array<{ week: number; topic: string }>,
  _careerRecommendations: CareerRecommendation[],
): DeterministicEvaluation {
  const resumeLines = rawResume
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Verify every AI-extracted skill claim against verbatim resume text & negation rules
  const verifiedSkillClaims: Array<{
    name: string;
    quote: string;
    source: 'project' | 'experience' | 'skills_section' | 'other';
  }> = [];
  const droppedClaims: DroppedSkillClaim[] = [];

  for (const item of extracted.skills) {
    if (!quoteExistsInResume(rawResume, item.quote)) {
      droppedClaims.push({
        skill: item.name,
        quote: item.quote,
        reason: 'quote_not_found',
      });
      continue;
    }
    if (isNegatedOrAspirational(item.quote)) {
      droppedClaims.push({
        skill: item.name,
        quote: item.quote,
        reason: 'negated_or_aspirational',
      });
      continue;
    }
    verifiedSkillClaims.push(item);
  }

  // Filter verified projects & experience (quote must actually exist in resume)
  const verifiedProjects = extracted.projects.filter(
    (p) => quoteExistsInResume(rawResume, p.quote) || (p.name && quoteExistsInResume(rawResume, p.name)),
  );
  const verifiedExperience = extracted.experience.filter(
    (e) => quoteExistsInResume(rawResume, e.quote) || (e.role && quoteExistsInResume(rawResume, e.role)),
  );
  const verifiedEducation = extracted.education.filter(
    (ed) => quoteExistsInResume(rawResume, ed.quote) || (ed.institution && quoteExistsInResume(rawResume, ed.institution)),
  );

  // Build project/experience text blobs (excluding negated clauses) for deterministic 100% credit check
  const projectAndExpLines = [
    ...verifiedProjects.map((p) => `${p.name} ${p.description} ${p.quote}`),
    ...verifiedExperience.map((e) => `${e.role} ${e.description} ${e.quote}`),
  ].filter((line) => !isNegatedOrAspirational(line));

  // 2. Role Skills Scoring (max 60; core weight = 2, supporting weight = 1; 100% if project/exp, 70% if listed only)
  const rubric = ROLE_RUBRICS[targetRole];
  const totalWeight = rubric.reduce((acc, s) => acc + (s.tier === 'core' ? 2 : 1), 0);
  let earnedWeight = 0;

  const verifiedMatches: VerifiedSkillMatch[] = [];
  const missingSkills: string[] = [];

  for (const def of rubric) {
    // Prefer a verified project/experience line proving the skill for full credit
    const projExpLine = projectAndExpLines.find((line) =>
      def.aliases.some((alias) => aliasAppearsInText(line, alias)),
    );

    const claimMatch = verifiedSkillClaims.find((c) =>
      def.aliases.some(
        (alias) =>
          aliasAppearsInText(c.name, alias) || aliasAppearsInText(c.quote, alias),
      ),
    );

    // Fallback: direct non-negated raw resume line match
    const directProjExp =
      !projExpLine &&
      claimMatch &&
      (claimMatch.source === 'project' || claimMatch.source === 'experience')
        ? claimMatch.quote
        : null;

    if (projExpLine || directProjExp) {
      // Find the cleanest exact verbatim line from the resume that matches
      const exactLine =
        resumeLines.find(
          (line) =>
            !isNegatedOrAspirational(line) &&
            def.aliases.some((alias) => aliasAppearsInText(line, alias)) &&
            projectAndExpLines.some((pe) =>
              quoteExistsInResume(pe, line.slice(0, Math.min(40, line.length))),
            ),
        ) ||
        claimMatch?.quote ||
        resumeLines.find(
          (line) =>
            !isNegatedOrAspirational(line) &&
            def.aliases.some((alias) => aliasAppearsInText(line, alias)),
        ) ||
        '';

      if (exactLine && quoteExistsInResume(rawResume, exactLine)) {
        const w = def.tier === 'core' ? 2 : 1;
        earnedWeight += w * 1.0;
        verifiedMatches.push({
          skill: def.name,
          tier: def.tier,
          quote: exactLine,
          evidence_type: 'project_or_experience',
          credit_pct: 100,
        });
        continue;
      }
    }

    if (claimMatch) {
      const w = def.tier === 'core' ? 2 : 1;
      earnedWeight += w * 0.7;
      verifiedMatches.push({
        skill: def.name,
        tier: def.tier,
        quote: claimMatch.quote,
        evidence_type: 'listed_only',
        credit_pct: 70,
      });
      continue;
    }

    // Check raw non-negated line in case AI missed an alias
    const rawFallbackLine = resumeLines.find(
      (line) =>
        !isNegatedOrAspirational(line) &&
        def.aliases.some((alias) => aliasAppearsInText(line, alias)),
    );

    if (rawFallbackLine) {
      const w = def.tier === 'core' ? 2 : 1;
      earnedWeight += w * 0.7;
      verifiedMatches.push({
        skill: def.name,
        tier: def.tier,
        quote: rawFallbackLine,
        evidence_type: 'listed_only',
        credit_pct: 70,
      });
    } else {
      missingSkills.push(def.name);
    }
  }

  const roleSkillsScore = Math.min(60, Math.round((earnedWeight / totalWeight) * 60));

  // 3. Projects & Experience Scoring (max 20: described 8, measurable result 7, link 5)
  const hasDescribed =
    verifiedProjects.some((p) => p.description.trim().length >= 25) ||
    verifiedExperience.some((e) => e.description.trim().length >= 25);
  const describedScore = hasDescribed ? 8 : 0;

  const hasMeasurable =
    verifiedProjects.some(
      (p) => lineContainsMeasurableMetric(p.quote) || (quoteExistsInResume(rawResume, p.description) && lineContainsMeasurableMetric(p.description)),
    ) ||
    verifiedExperience.some(
      (e) => lineContainsMeasurableMetric(e.quote) || (quoteExistsInResume(rawResume, e.description) && lineContainsMeasurableMetric(e.description)),
    ) ||
    resumeLines.some(
      (l) => !/cgpa|gpa|20\d{2}|19\d{2}|phone|\+\d/i.test(l) && lineContainsMeasurableMetric(l),
    );
  const measurableScore = hasMeasurable ? 7 : 0;

  const verifiedProjectLink =
    verifiedProjects
      .map((p) => extractProjectOrExpLink(rawResume, p.link, p.quote))
      .find(Boolean) ||
    verifiedExperience
      .map((e) => extractProjectOrExpLink(rawResume, e.link, e.quote))
      .find(Boolean) ||
    rawResume.match(/https?:\/\/(?:github\.com\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+|[^\s)]+\.(?:vercel\.app|netlify\.app|onrender\.com|github\.io))/i)?.[0] ||
    null;
  const linkScore = verifiedProjectLink ? 5 : 0;

  const projectsExpScore = describedScore + measurableScore + linkScore;

  // 4. Education (max 10)
  let educationScore = 0;
  let educationNote = 'No education details found on the resume.';
  if (verifiedEducation.length > 0) {
    const ed = verifiedEducation[0];
    const hasDegreeOrInst = Boolean(ed.degree.trim() && ed.institution.trim());
    educationScore = hasDegreeOrInst ? 10 : 6;
    educationNote = hasDegreeOrInst
      ? `Verified degree and institution: ${ed.degree} at ${ed.institution}${ed.year ? ` (${ed.year})` : ''}.`
      : `Partial education information verified: ${ed.quote}`;
  } else if (/\b(b\.?tech|b\.?e\.?|b\.?sc|m\.?tech|mca|bca|bachelor|master|university|college|institute)\b/i.test(rawResume)) {
    educationScore = 6;
    educationNote = 'Education mentioned on the resume, but degree/institution or graduation year could be clearer.';
  }

  // 5. Contact Email (5) & GitHub/LinkedIn Profile Link (5)
  const foundEmail = extractEmail(rawResume);
  const emailScore = foundEmail ? 5 : 0;

  const foundProfileLink = extractProfileLink(rawResume);
  const profileLinkScore = foundProfileLink ? 5 : 0;

  const totalScore = roleSkillsScore + projectsExpScore + educationScore + emailScore + profileLinkScore;

  const breakdown: ScoreBreakdown = {
    role_skills: {
      score: roleSkillsScore,
      max: 60,
      earned_weight: Number(earnedWeight.toFixed(1)),
      total_weight: totalWeight,
      details: `${verifiedMatches.length} of ${rubric.length} ${targetRole} rubric skills verified (${verifiedMatches.filter((m) => m.credit_pct === 100).length} at 100% from projects/experience, ${verifiedMatches.filter((m) => m.credit_pct === 70).length} at 70% listed only).`,
    },
    projects_and_experience: {
      score: projectsExpScore,
      max: 20,
      described: {
        score: describedScore,
        max: 8,
        note: hasDescribed ? 'Projects or experience include clear descriptions.' : 'No sufficiently described project or experience found.',
      },
      measurable_result: {
        score: measurableScore,
        max: 7,
        note: hasMeasurable
          ? 'At least one project or experience reports a measurable number/outcome.'
          : 'No measurable outcome (e.g., %, time saved, user count, rows processed) detected.',
      },
      link: {
        score: linkScore,
        max: 5,
        note: verifiedProjectLink
          ? `Project/experience link verified: ${verifiedProjectLink}`
          : 'No repository or live demo link found for projects.',
      },
    },
    education: {
      score: educationScore,
      max: 10,
      note: educationNote,
    },
    contact_email: {
      score: emailScore,
      max: 5,
      value: foundEmail,
    },
    profile_link: {
      score: profileLinkScore,
      max: 5,
      value: foundProfileLink,
    },
    total: totalScore,
  };

  // 6. Keep ONLY suggestions anchored to either a real resume line OR a named missing skill
  const detailedSuggestions: DetailedSuggestion[] = [];
  for (const s of aiSuggestions) {
    const mentionsMissing = missingSkills.some(
      (ms) =>
        s.target.toLowerCase().includes(ms.toLowerCase()) ||
        s.recommendation.toLowerCase().includes(ms.toLowerCase()),
    );
    const quoteVerified = Boolean(s.quote && quoteExistsInResume(rawResume, s.quote));
    if (quoteVerified || mentionsMissing) {
      detailedSuggestions.push({
        target: quoteVerified ? s.target || 'Resume line' : s.target,
        quote: quoteVerified ? s.quote : undefined,
        recommendation: s.recommendation,
      });
    }
  }

  // Ensure key deterministic gap suggestions are always included when missing
  if (!foundEmail) {
    detailedSuggestions.unshift({
      target: 'Missing contact email',
      recommendation: 'Add a professional email address at the top of your resume (+5 points).',
    });
  }
  if (!foundProfileLink) {
    detailedSuggestions.unshift({
      target: 'Missing GitHub / LinkedIn link',
      recommendation: 'Add your GitHub or LinkedIn profile URL in the header (+5 points).',
    });
  }
  if (!hasMeasurable) {
    const firstProj = verifiedProjects[0]?.quote;
    detailedSuggestions.push({
      target: firstProj ? 'Project description' : 'Projects section',
      quote: firstProj && quoteExistsInResume(rawResume, firstProj) ? firstProj : undefined,
      recommendation: 'Add one truthful measurable result (such as latency, records processed, users, or time saved) to a project bullet (+7 points).',
    });
  }
  if (!verifiedProjectLink) {
    detailedSuggestions.push({
      target: 'Missing project link',
      recommendation: 'Include a GitHub repository or live demo URL next to a project (+5 points).',
    });
  }

  // 7. Follow-up questions (ALWAYS includes weekly study hours)
  const followUpQuestions: FollowUpQuestion[] = [
    {
      id: 'weekly_study_hours',
      question: 'How many hours per week can you realistically study?',
      placeholder: 'e.g., 8',
      kind: 'hours',
    },
  ];

  if (!hasMeasurable) {
    followUpQuestions.push({
      id: 'project_metrics',
      question: 'What measurable outcome did your strongest project achieve (users, records processed, speed, accuracy, or time saved)?',
      placeholder: 'e.g., Tested with 30 classmates; cut setup time by half',
      kind: 'text',
    });
  }
  if (missingSkills.length > 0) {
    followUpQuestions.push({
      id: 'missing_skills_familiarity',
      question: `Your resume does not prove ${missingSkills.slice(0, 3).join(', ')}. Have you used any of these in coursework or outside your resume?`,
      placeholder: 'e.g., Basic class exposure to SQL joins, new to Docker',
      kind: 'text',
    });
  }
  const listedOnly = verifiedMatches.filter((m) => m.credit_pct === 70).map((m) => m.skill);
  if (listedOnly.length > 0) {
    followUpQuestions.push({
      id: 'listed_skills_depth',
      question: `Which project or assignment actually used ${listedOnly.slice(0, 3).join(', ')}?`,
      placeholder: 'Briefly note what you built with them',
      kind: 'text',
    });
  }
  if (educationScore < 10) {
    followUpQuestions.push({
      id: 'education_details',
      question: 'What is your full degree, branch, and expected graduation year?',
      placeholder: 'e.g., B.Tech Computer Science, 2027',
      kind: 'text',
    });
  }

  const strictJson: StrictAnalysisJson = {
    target_role: targetRole,
    resume_score: totalScore,
    matched_skills: verifiedMatches.map((m) => m.skill),
    missing_skills: missingSkills,
    suggestions: detailedSuggestions.map((s) =>
      s.quote ? `[Line: "${s.quote.slice(0, 80)}${s.quote.length > 80 ? '...' : ''}"] ${s.recommendation}` : `[${s.target}] ${s.recommendation}`,
    ),
    roadmap: aiRoadmap.slice(0, 8).map((w, i) => ({
      week: Number.isInteger(w.week) && w.week > 0 ? w.week : i + 1,
      topic: w.topic,
    })),
  };

  return {
    breakdown,
    verifiedMatches,
    droppedClaims,
    missingSkills,
    detailedSuggestions,
    followUpQuestions,
    strictJson,
  };
}

export interface ExtractedJdSkillInput {
  skill: string;
  importance: 'required' | 'preferred';
  jd_quote: string;
  aliases?: string[];
}

export function evaluateJobMatchInCode(
  rawResume: string,
  jobDescription: string,
  jobTitle: string,
  extractedResume: ExtractedResume | null | undefined,
  jdSkills: ExtractedJdSkillInput[],
): JobMatchResult {
  const resumeLines = rawResume
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const projectAndExpLines = [
    ...(extractedResume?.projects ?? []).map((p) => `${p.name} ${p.description} ${p.quote}`),
    ...(extractedResume?.experience ?? []).map((e) => `${e.role} ${e.description} ${e.quote}`),
  ].filter((line) => !isNegatedOrAspirational(line));

  const seenSkills = new Set<string>();
  const provenSkills: JobMatchSkill[] = [];
  const missingSkills: JobMatchSkill[] = [];
  const droppedJdClaims: Array<{ skill: string; quote: string }> = [];

  for (const item of jdSkills) {
    const cleanName = item.skill.trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (seenSkills.has(key)) continue;

    // 1. Verify the requirement actually exists verbatim in the pasted job description
    if (!item.jd_quote || !quoteExistsInResume(jobDescription, item.jd_quote)) {
      droppedJdClaims.push({ skill: cleanName, quote: item.jd_quote || '' });
      continue;
    }

    seenSkills.add(key);
    const aliases = Array.from(
      new Set([
        cleanName.toLowerCase(),
        ...(item.aliases ?? []).map((a) => a.trim().toLowerCase()).filter((a) => a.length >= 2),
      ]),
    );

    // 2. Check non-negated resume lines (preferring project/experience evidence)
    const matchingLines = resumeLines.filter((line) =>
      aliases.some((alias) => aliasAppearsInText(line, alias)),
    );

    const positiveLines = matchingLines.filter((line) => !isNegatedOrAspirational(line));
    const negatedLine = matchingLines.find((line) => isNegatedOrAspirational(line));

    // Also inspect lines where a positive claim might appear on the same line after a non-negated section
    let provenLine: string | undefined;
    let evidenceType: 'project_or_experience' | 'listed_only' = 'listed_only';

    const projExpLine = positiveLines.find((line) =>
      projectAndExpLines.some((pe) =>
        quoteExistsInResume(pe, line.slice(0, Math.min(40, line.length))),
      ),
    );

    if (projExpLine) {
      provenLine = projExpLine;
      evidenceType = 'project_or_experience';
    } else if (positiveLines.length > 0) {
      provenLine = positiveLines[0];
      evidenceType = 'listed_only';
    } else {
      // Check verified AI-extracted resume skills only if quote actually exists and is not negated
      const claimMatch = (extractedResume?.skills ?? []).find(
        (s) =>
          quoteExistsInResume(rawResume, s.quote) &&
          !isNegatedOrAspirational(s.quote) &&
          aliases.some(
            (alias) => aliasAppearsInText(s.name, alias) || aliasAppearsInText(s.quote, alias),
          ),
      );
      if (claimMatch) {
        provenLine = claimMatch.quote;
        evidenceType =
          claimMatch.source === 'project' || claimMatch.source === 'experience'
            ? 'project_or_experience'
            : 'listed_only';
      }
    }

    if (provenLine && quoteExistsInResume(rawResume, provenLine)) {
      provenSkills.push({
        skill: cleanName,
        importance: item.importance,
        jd_quote: item.jd_quote,
        status: 'proven',
        resume_quote: provenLine,
        evidence_type: evidenceType,
      });
    } else {
      missingSkills.push({
        skill: cleanName,
        importance: item.importance,
        jd_quote: item.jd_quote,
        status: 'missing',
        negated_note: negatedLine
          ? `Found negated/aspirational line (not counted): "${negatedLine}"`
          : undefined,
      });
    }
  }

  // Deterministic weighted score in code: required = 2x, preferred = 1x
  const all = [...provenSkills, ...missingSkills];
  const totalWeight = all.reduce((acc, s) => acc + (s.importance === 'required' ? 2 : 1), 0);
  const earnedWeight = provenSkills.reduce(
    (acc, s) => acc + (s.importance === 'required' ? 2 : 1),
    0,
  );
  const matchScore = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  return {
    job_title: jobTitle.trim() || 'Target Job Post',
    job_description: jobDescription,
    match_score: matchScore,
    proven_count: provenSkills.length,
    total_skills: all.length,
    required_proven: provenSkills.filter((s) => s.importance === 'required').length,
    required_total: all.filter((s) => s.importance === 'required').length,
    proven_skills: provenSkills,
    missing_skills: missingSkills,
    dropped_jd_claims: droppedJdClaims,
    analyzed_at: new Date().toISOString(),
  };
}

// ==========================================
// Line-by-Line Resume Help (Deterministic)
// ==========================================

const EXTRA_TECH_SKILLS: string[] = [
  'react', 'reactjs', 'react.js', 'next.js', 'nextjs', 'vue', 'angular', 'svelte',
  'node.js', 'nodejs', 'express', 'fastapi', 'flask', 'django', 'spring boot', 'nestjs',
  'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'golang', 'rust', 'php', 'ruby', 'kotlin', 'swift',
  'html', 'html5', 'css', 'css3', 'tailwind', 'tailwindcss', 'sass', 'scss', 'bootstrap',
  'sql', 'postgresql', 'postgres', 'mysql', 'sqlite', 'mongodb', 'redis', 'firebase', 'supabase', 'bigquery', 'snowflake',
  'prisma', 'drizzle', 'sqlalchemy', 'graphql', 'rest api', 'rest apis', 'restful', 'axios', 'websocket', 'websockets',
  'jwt', 'oauth', 'bcrypt', 'docker', 'kubernetes', 'k8s', 'aws', 'azure', 'gcp', 'linux', 'nginx', 'ci/cd',
  'git', 'github', 'gitlab', 'jenkins', 'vercel', 'netlify', 'render', 'heroku', 'postman', 'figma', 'vs code',
  'pandas', 'numpy', 'scikit-learn', 'sklearn', 'xgboost', 'tensorflow', 'pytorch', 'keras', 'opencv',
  'matplotlib', 'seaborn', 'plotly', 'tableau', 'power bi', 'looker', 'excel', 'google sheets', 'jupyter', 'colab',
  'jest', 'vitest', 'cypress', 'playwright', 'pytest', 'junit', 'testing library',
  'kafka', 'rabbitmq', 'celery', 'elasticsearch', 'mlflow', 'onnx', 'hugging face', 'langchain', 'llm', 'nlp',
  'stripe', 'twilio', 'webpack', 'vite', 'json', 'csv', 'xml', 'etl', 'oop', 'dsa',
];

const TECH_SKILL_SET: string[] = Array.from(
  new Set([
    ...Object.values(ROLE_RUBRICS).flatMap((defs) => defs.flatMap((d) => d.aliases.map((a) => a.toLowerCase()))),
    ...EXTRA_TECH_SKILLS,
  ]),
).filter((s) => s.length >= 2);

const SKILL_EQUIVALENCE_GROUPS: string[][] = [
  ['js', 'javascript', 'es6'],
  ['ts', 'typescript'],
  ['react', 'reactjs', 'react.js'],
  ['next.js', 'nextjs'],
  ['node', 'node.js', 'nodejs'],
  ['postgres', 'postgresql'],
  ['html', 'html5'],
  ['css', 'css3'],
  ['tailwind', 'tailwindcss'],
  ['rest api', 'rest apis', 'restful'],
  ['sklearn', 'scikit-learn'],
  ['power bi', 'powerbi'],
  ['kubernetes', 'k8s'],
  ['go', 'golang'],
  ['websocket', 'websockets'],
  ['container', 'containers', 'docker'],
];

const OWNERSHIP_VERB_RE =
  /\b(built|created|developed|designed|implemented|engineered|coded|programmed|maintained|reviewed|managed|led|co-led|spearheaded|automated|deployed|migrated|refactored|optimized|analyzed|trained|evaluated|integrated|tested|debugged|fixed|resolved|wrote|authored|configured|architected|launched|shipped|parsed|processed)\b/i;

function isLikelyHeaderOrMetaLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 18) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^(email|github|linkedin|phone|skills|education|projects|experience|languages|frameworks|tools|notes|cgpa|gpa)\s*[:|]/i.test(trimmed)) return true;
  // Pure title + date range like "Web Development Club Coordinator (Aug 2025 - Present)"
  if (/\((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|20\d{2}|19\d{2}).*?(present|20\d{2}|19\d{2})\)\s*$/i.test(trimmed)) return true;
  // Pure project title + URL like "Campus Event Tracker (https://github.com/...)"
  if (/^[A-Za-z0-9 &_-]{3,60}\s*\(https?:\/\/[^)]+\)\s*$/.test(trimmed)) return true;
  // Bare project/role title line (short, no period, no action verb, mostly Capitalized words)
  if (!/[.!?]$/.test(trimmed) && !OWNERSHIP_VERB_RE.test(trimmed)) {
    const words = trimmed.split(/\s+/);
    if (words.length <= 6 && words.every((w) => /^[A-Z0-9][A-Za-z0-9+#._/-]*$/.test(w))) {
      return true;
    }
  }
  return false;
}

function hashLineId(section: string, line: string): string {
  let hash = 0;
  const input = `${section}:${normalizeWhitespace(line)}`;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return `${section}_${Math.abs(hash).toString(36)}`;
}

export function findWeakProjectLines(
  rawResume: string,
  extracted: ExtractedResume | null | undefined,
): WeakResumeLine[] {
  const rawLines = rawResume
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean);

  // Detect lines inside PROJECTS and EXPERIENCE sections directly from the raw text
  const sectionLines: Array<{ section: 'project' | 'experience'; line: string }> = [];
  let currentSection: 'project' | 'experience' | 'other' = 'other';

  for (const raw of rawResume.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const upper = trimmed.replace(/[:\s]+$/, '').toUpperCase();
    if (upper === 'PROJECTS' || upper === 'ACADEMIC PROJECTS' || upper === 'KEY PROJECTS') {
      currentSection = 'project';
      continue;
    }
    if (upper === 'EXPERIENCE' || upper === 'WORK EXPERIENCE' || upper === 'INTERNSHIPS' || upper === 'INTERNSHIP') {
      currentSection = 'experience';
      continue;
    }
    if (/^(EDUCATION|SKILLS|CERTIFICATIONS|ACHIEVEMENTS|SUMMARY|OBJECTIVE|CONTACT|PUBLICATIONS|AWARDS)$/.test(upper)) {
      currentSection = 'other';
      continue;
    }
    if (currentSection === 'project' || currentSection === 'experience') {
      const cleaned = trimmed.replace(/^[-*•]\s*/, '').trim();
      if (!isLikelyHeaderOrMetaLine(cleaned) && !isNegatedOrAspirational(cleaned)) {
        sectionLines.push({ section: currentSection, line: cleaned });
      }
    }
  }

  // Also include verified AI-extracted quotes that aren't already captured
  const seen = new Set(sectionLines.map((s) => normalizeWhitespace(s.line)));
  const extraFromExtracted: Array<{ section: 'project' | 'experience'; line: string }> = [
    ...(extracted?.projects ?? []).map((p) => ({ section: 'project' as const, line: p.quote })),
    ...(extracted?.experience ?? []).map((e) => ({ section: 'experience' as const, line: e.quote })),
  ];

  for (const item of extraFromExtracted) {
    const cleaned = (item.line || '').trim().replace(/^[-*•]\s*/, '').trim();
    if (!cleaned || isLikelyHeaderOrMetaLine(cleaned) || isNegatedOrAspirational(cleaned)) continue;
    if (!quoteExistsInResume(rawResume, cleaned)) continue;
    const norm = normalizeWhitespace(cleaned);
    if (!seen.has(norm) && rawLines.some((l) => quoteExistsInResume(l, cleaned))) {
      seen.add(norm);
      sectionLines.push({ section: item.section, line: cleaned });
    }
  }

  const weak: Array<WeakResumeLine & { severity: number }> = [];

  for (const { section, line } of sectionLines) {
    const hasTool = TECH_SKILL_SET.some((s) => aliasAppearsInText(line, s));
    const hasOwnership = OWNERSHIP_VERB_RE.test(line);
    const hasMetric = lineContainsMeasurableMetric(line);
    const isTooShort = line.length < 55;

    const reasons: string[] = [];
    if (!hasTool) reasons.push('Does not mention the tools or technologies used.');
    if (!hasOwnership) reasons.push('Does not clearly state what you personally built or did.');
    if (!hasMetric) reasons.push('Missing a measurable result or concrete outcome.');
    if (isTooShort) reasons.push('Too brief to explain scope or context.');

    if (reasons.length > 0) {
      weak.push({
        id: hashLineId(section, line),
        section,
        line,
        reasons,
        severity: reasons.length,
      });
    }
  }

  return weak
    .sort((a, b) => b.severity - a.severity)
    .slice(0, 6)
    .map(({ severity: _s, ...rest }) => rest);
}

function extractNormalizedNumbers(text: string): string[] {
  const cleaned = text.replace(/(\d),(\d{3})/g, '$1$2');
  const matches = cleaned.match(/\d+(?:\.\d+)?/g) ?? [];
  return Array.from(new Set(matches));
}

function tokenAppearsViaGroup(allowedText: string, token: string): boolean {
  const lower = token.toLowerCase();
  if (aliasAppearsInText(allowedText, lower)) return true;
  const group = SKILL_EQUIVALENCE_GROUPS.find((g) => g.includes(lower));
  if (group) {
    return group.some((alias) => aliasAppearsInText(allowedText, alias));
  }
  return false;
}

const CLAIM_PATTERNS: Array<{ category: string; label: string; regex: RegExp; allowedRegex: RegExp }> = [
  // Leadership claims
  { category: 'leadership', label: 'led', regex: /\b(led|lead|leading)\b/i, allowedRegex: /\b(led|lead|leading|leader|leadership)\b/i },
  { category: 'leadership', label: 'managed', regex: /\b(managed|managing|manager)\b/i, allowedRegex: /\b(managed|managing|manager|management)\b/i },
  { category: 'leadership', label: 'spearheaded', regex: /\bspearheaded\b/i, allowedRegex: /\bspearhead(ed|ing)?\b/i },
  { category: 'leadership', label: 'directed', regex: /\b(directed|directing)\b/i, allowedRegex: /\b(directed|directing|director)\b/i },
  { category: 'leadership', label: 'headed', regex: /\bheaded\b/i, allowedRegex: /\bhead(ed|ing)?\b/i },
  { category: 'leadership', label: 'supervised', regex: /\b(supervised|supervising)\b/i, allowedRegex: /\b(supervised|supervising|supervisor)\b/i },
  { category: 'leadership', label: 'mentored', regex: /\b(mentored|mentoring|mentor)\b/i, allowedRegex: /\b(mentored|mentoring|mentor|mentorship)\b/i },
  { category: 'leadership', label: 'championed', regex: /\bchampioned\b/i, allowedRegex: /\bchampion(ed|ing)?\b/i },
  { category: 'leadership', label: 'oversaw', regex: /\b(oversaw|overseeing|oversee)\b/i, allowedRegex: /\b(oversaw|overseeing|oversee)\b/i },
  { category: 'leadership', label: 'orchestrated', regex: /\borchestrated\b/i, allowedRegex: /\borchestrat(ed|ing)?\b/i },
  { category: 'leadership', label: 'founded', regex: /\b(co-?founded|founded)\b/i, allowedRegex: /\b(co-?founded|founded|founder)\b/i },
  { category: 'leadership', label: 'co-led', regex: /\bco-?led\b/i, allowedRegex: /\bco-?led\b/i },
  { category: 'leadership', label: 'coordinated', regex: /\b(coordinated|coordinating|coordinator)\b/i, allowedRegex: /\b(coordinated|coordinating|coordinator)\b/i },
  { category: 'leadership', label: 'owned', regex: /\b(owned|ownership)\b/i, allowedRegex: /\b(owned|ownership|owner)\b/i },
  { category: 'leadership', label: 'pioneered', regex: /\bpioneered\b/i, allowedRegex: /\bpioneer(ed|ing)?\b/i },
  { category: 'leadership', label: 'trained others', regex: /\btrained\s+(a\s+|the\s+|new\s+)?(team|staff|members|interns|developers|engineers|peers)\b/i, allowedRegex: /\btrained\b/i },

  // Team size & scope claims
  { category: 'team', label: 'team', regex: /\b(team|squad|cross-functional|multi-team)\b/i, allowedRegex: /\b(team|teams|squad|cross-functional|multi-team|teammate|teammates|group)\b/i },
  { category: 'team', label: 'collaborated', regex: /\b(collaborated|partnered)\b/i, allowedRegex: /\b(collaborat(ed|ing|ion)|partner(ed|ing)|together|with\s+a\s+team)\b/i },
  { category: 'team', label: 'members/developers', regex: /\b(stakeholders|clients|engineers|developers|interns)\b/i, allowedRegex: /\b(stakeholders?|clients?|engineers?|developers?|interns?|team|peers?)\b/i },
  { category: 'team', label: 'org-wide scope', regex: /\b(company-wide|organization-wide|org-wide|enterprise-wide|campus-wide|department-wide)\b/i, allowedRegex: /\b(company-wide|organization-wide|org-wide|enterprise-wide|campus-wide|department-wide|entire\s+(company|org|campus|department))\b/i },

  // Impact & improvement claims
  { category: 'impact', label: 'improved', regex: /\b(improved|improvement|improvements)\b/i, allowedRegex: /\b(improv(ed|ing|ement|ements|e))\b/i },
  { category: 'impact', label: 'increased', regex: /\b(increased|increasing)\b/i, allowedRegex: /\b(increas(ed|ing|e))\b/i },
  { category: 'impact', label: 'boosted', regex: /\bboosted\b/i, allowedRegex: /\bboost(ed|ing)?\b/i },
  { category: 'impact', label: 'reduced', regex: /\b(reduced|reduction)\b/i, allowedRegex: /\b(reduc(ed|ing|tion|e)|cut|lowered|decreased)\b/i },
  { category: 'impact', label: 'decreased', regex: /\b(decreased|decrease)\b/i, allowedRegex: /\b(decreas(ed|ing|e)|reduced|cut|lowered)\b/i },
  { category: 'impact', label: 'cut', regex: /\bcut\b/i, allowedRegex: /\b(cut|reduced|saved|eliminated)\b/i },
  { category: 'impact', label: 'saved', regex: /\bsaved\b/i, allowedRegex: /\b(sav(ed|ing|ings|e))\b/i },
  { category: 'impact', label: 'accelerated', regex: /\baccelerated\b/i, allowedRegex: /\b(accelerat(ed|ing|e)|faster|sped up|speed up)\b/i },
  { category: 'impact', label: 'optimized', regex: /\b(optimized|optimization)\b/i, allowedRegex: /\b(optimiz(ed|ing|ation|e)|faster)\b/i },
  { category: 'impact', label: 'enhanced', regex: /\benhanced\b/i, allowedRegex: /\b(enhanc(ed|ing|ement|e)|improved)\b/i },
  { category: 'impact', label: 'streamlined', regex: /\bstreamlined\b/i, allowedRegex: /\b(streamlin(ed|ing|e)|simplified|automated)\b/i },
  { category: 'impact', label: 'doubled/tripled/halved', regex: /\b(doubled|tripled|halved)\b/i, allowedRegex: /\b(doubled|tripled|halved|2x|3x|50%)\b/i },
  { category: 'impact', label: 'eliminated', regex: /\beliminated\b/i, allowedRegex: /\b(eliminat(ed|ing|e)|removed)\b/i },
  { category: 'impact', label: 'drove', regex: /\bdrove\b/i, allowedRegex: /\b(drove|driven|drive)\b/i },
  { category: 'impact', label: 'achieved', regex: /\bachieved\b/i, allowedRegex: /\bachiev(ed|ing|ement|e)\b/i },
  { category: 'impact', label: 'transformed', regex: /\btransformed\b/i, allowedRegex: /\btransform(ed|ing|ation|e)?\b/i },
  { category: 'impact', label: 'significantly/dramatically', regex: /\b(significantly|dramatically|substantially|greatly|massively)\b/i, allowedRegex: /\b(significantly|dramatically|substantially|greatly|massively)\b/i },
  { category: 'impact', label: 'faster/better', regex: /\b(faster|quicker|stronger|higher|lower\s+latency|better\s+performance)\b/i, allowedRegex: /\b(faster|quicker|stronger|higher|latency|performance|better|under\s+\d+)\b/i },
  { category: 'impact', label: 'efficiency/productivity', regex: /\b(efficiency|efficient|efficiently|productivity|productive)\b/i, allowedRegex: /\b(efficiency|efficient|efficiently|productivity|productive)\b/i },
  { category: 'impact', label: 'revenue/conversion/retention', regex: /\b(revenue|sales|profit|conversion|retention|engagement|adoption|roi)\b/i, allowedRegex: /\b(revenue|sales|profit|conversion|retention|engagement|adoption|roi)\b/i },
  { category: 'impact', label: 'scalability/reliability', regex: /\b(scalable|scalability|reliable|reliability|availability|uptime|accuracy|throughput)\b/i, allowedRegex: /\b(scalable|scalability|reliable|reliability|availability|uptime|accuracy|throughput)\b/i },
  { category: 'impact', label: 'performance/experience', regex: /\b(user experience|performance|load time|response time|workflow)\b/i, allowedRegex: /\b(user experience|ux|performance|load time|response time|workflow|speed)\b/i },
  { category: 'impact', label: 'impact', regex: /\bimpact(ful|ed)?\b/i, allowedRegex: /\bimpact(ful|ed)?\b/i },
];

export function verifyLineRewriteInCode(
  rewrite: string,
  originalLine: string,
  answers: { tools?: string; part?: string; result?: string },
): { verified: boolean; violations: LineRewriteViolation[] } {
  const trimmed = rewrite.trim();
  if (!trimmed) {
    return { verified: false, violations: [{ type: 'claim', token: 'empty rewrite' }] };
  }

  const allowedChunks = [
    originalLine,
    answers.tools ?? '',
    answers.part ?? '',
    answers.result ?? '',
  ].filter((chunk) => chunk.trim() && !isNegatedOrAspirational(chunk));

  const allowedText = allowedChunks.join(' ');
  const allowedNumbers = new Set(extractNormalizedNumbers(allowedText));
  const violations: LineRewriteViolation[] = [];
  const seenViolations = new Set<string>();

  // 1. Check every number in the rewrite appears in the original line or student's answers
  const rewriteNumbers = extractNormalizedNumbers(trimmed);
  for (const num of rewriteNumbers) {
    if (!allowedNumbers.has(num)) {
      const key = `num:${num}`;
      if (!seenViolations.has(key)) {
        seenViolations.add(key);
        violations.push({ type: 'number', token: num });
      }
    }
  }

  // 2. Check every recognized tech skill/tool in the rewrite appears in the original line or student's answers
  for (const skill of TECH_SKILL_SET) {
    if (aliasAppearsInText(trimmed, skill)) {
      if (!tokenAppearsViaGroup(allowedText, skill)) {
        const key = `skill:${skill}`;
        if (!seenViolations.has(key)) {
          seenViolations.add(key);
          violations.push({ type: 'skill', token: skill });
        }
      }
    }
  }

  // 3. Check leadership, team size/scope, and impact/improvement claims against original line + student answers
  for (const rule of CLAIM_PATTERNS) {
    const match = trimmed.match(rule.regex);
    if (match && !rule.allowedRegex.test(allowedText)) {
      const token = match[0].toLowerCase();
      const key = `claim:${rule.label}`;
      if (!seenViolations.has(key)) {
        seenViolations.add(key);
        violations.push({ type: 'claim', token });
      }
    }
  }

  return {
    verified: violations.length === 0,
    violations,
  };
}
