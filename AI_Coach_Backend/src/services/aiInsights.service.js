import crypto from "node:crypto";
import Interview from "../models/Interview.js";
import User, { SUPPORTED_TARGET_ROLES } from "../models/User.js";
import AIInsightState from "../models/AIInsightState.js";
import {
  getCanonicalCompletedInterviews,
  isCompletedSession,
  isSkippedQuestionEntry,
  getValidScore,
  analyzeSessionEvaluationState,
  logCanonicalDiagnostics,
} from "./canonicalInterview.service.js";
import {
  SUPPORTED_PROVIDERS,
  getProviderConfigStatus,
  validateProviderAndModel,
  generateAIResponse,
} from "./ai/providers.js";
import { parseLLMJson } from "./evaluationRubrics.js";

/**
 * Injectable AI runner for unit/integration tests.
 * Defaults to generateAIResponse from src/services/ai/providers.js.
 */
let aiRunner = generateAIResponse;
let providerStatusGetter = getProviderConfigStatus;

export function setAIInsightsProviderForTests(customRunner, customStatusGetter = null) {
  aiRunner = customRunner || generateAIResponse;
  providerStatusGetter = customStatusGetter || getProviderConfigStatus;
}

export function resetAIInsightsProviderForTests() {
  aiRunner = generateAIResponse;
  providerStatusGetter = getProviderConfigStatus;
}

/**
 * Target Role Skill Matrices (Phase 14)
 */
export const TARGET_ROLE_REQUIREMENTS = {
  "SDE Intern": {
    label: "SDE Intern",
    targetReadinessThreshold: 72,
    requiredSkills: [
      { category: "DSA", targetScore: 72, weight: 0.25, critical: true },
      { category: "Arrays and Strings", targetScore: 74, weight: 0.18, critical: true },
      { category: "OOP", targetScore: 70, weight: 0.15, critical: true },
      { category: "DBMS", targetScore: 68, weight: 0.12, critical: false },
      { category: "Operating Systems", targetScore: 65, weight: 0.10, critical: false },
      { category: "Trees and Graphs", targetScore: 68, weight: 0.10, critical: false },
      { category: "Behavioral", targetScore: 70, weight: 0.10, critical: false },
    ],
  },
  "Software Engineer": {
    label: "Software Engineer",
    targetReadinessThreshold: 78,
    requiredSkills: [
      { category: "DSA", targetScore: 78, weight: 0.22, critical: true },
      { category: "Trees and Graphs", targetScore: 75, weight: 0.15, critical: true },
      { category: "Dynamic Programming", targetScore: 72, weight: 0.14, critical: true },
      { category: "System Design", targetScore: 74, weight: 0.16, critical: true },
      { category: "OOP", targetScore: 75, weight: 0.12, critical: false },
      { category: "DBMS", targetScore: 72, weight: 0.11, critical: false },
      { category: "Behavioral", targetScore: 72, weight: 0.10, critical: false },
    ],
  },
  "Backend Developer": {
    label: "Backend Developer",
    targetReadinessThreshold: 78,
    requiredSkills: [
      { category: "System Design", targetScore: 78, weight: 0.22, critical: true },
      { category: "DBMS", targetScore: 78, weight: 0.20, critical: true },
      { category: "DSA", targetScore: 74, weight: 0.16, critical: true },
      { category: "Operating Systems", targetScore: 72, weight: 0.12, critical: false },
      { category: "Computer Networks", targetScore: 72, weight: 0.12, critical: false },
      { category: "OOP", targetScore: 74, weight: 0.10, critical: false },
      { category: "Behavioral", targetScore: 70, weight: 0.08, critical: false },
    ],
  },
  "Frontend Developer": {
    label: "Frontend Developer",
    targetReadinessThreshold: 76,
    requiredSkills: [
      { category: "JavaScript", targetScore: 78, weight: 0.25, critical: true },
      { category: "React", targetScore: 78, weight: 0.25, critical: true },
      { category: "DSA", targetScore: 70, weight: 0.15, critical: true },
      { category: "Arrays and Strings", targetScore: 72, weight: 0.12, critical: false },
      { category: "System Design", targetScore: 70, weight: 0.13, critical: false },
      { category: "Behavioral", targetScore: 72, weight: 0.10, critical: false },
    ],
  },
  "Full Stack Developer": {
    label: "Full Stack Developer",
    targetReadinessThreshold: 78,
    requiredSkills: [
      { category: "JavaScript", targetScore: 76, weight: 0.18, critical: true },
      { category: "React", targetScore: 75, weight: 0.16, critical: true },
      { category: "System Design", targetScore: 75, weight: 0.18, critical: true },
      { category: "DBMS", targetScore: 75, weight: 0.16, critical: true },
      { category: "DSA", targetScore: 74, weight: 0.16, critical: true },
      { category: "Computer Networks", targetScore: 70, weight: 0.08, critical: false },
      { category: "Behavioral", targetScore: 72, weight: 0.08, critical: false },
    ],
  },
  "AI/ML Engineer": {
    label: "AI/ML Engineer",
    targetReadinessThreshold: 80,
    requiredSkills: [
      { category: "Machine Learning", targetScore: 78, weight: 0.26, critical: true },
      { category: "Python", targetScore: 78, weight: 0.20, critical: true },
      { category: "DSA", targetScore: 75, weight: 0.18, critical: true },
      { category: "System Design", targetScore: 72, weight: 0.14, critical: false },
      { category: "DBMS", targetScore: 70, weight: 0.12, critical: false },
      { category: "Behavioral", targetScore: 70, weight: 0.10, critical: false },
    ],
  },
};

/**
 * Canonical skill normalization rules (Phase 6 & Phase 10)
 */
const SKILL_KEYWORDS = [
  { canonical: "Dynamic Programming", patterns: [/\bdp\b/i, /dynamic programming/i, /memoization/i, /tabulation/i, /knapsack/i] },
  { canonical: "Trees and Graphs", patterns: [/\btrees?\b/i, /\bgraphs?\b/i, /\bbfs\b/i, /\bdfs\b/i, /dijkstra/i, /binary tree/i, /\bbst\b/i, /topological/i] },
  { canonical: "Arrays and Strings", patterns: [/\barrays?\b/i, /\bstrings?\b/i, /sliding window/i, /two pointers?/i, /hashing/i, /subarray/i] },
  { canonical: "DSA", patterns: [/\bdsa\b/i, /data structures?/i, /algorithms?/i, /linked list/i, /stack/i, /queue/i, /heap/i, /binary search/i, /recursion/i, /sorting/i, /complexity/i] },
  { canonical: "Collections Framework", patterns: [/collections? framework/i, /hashmap/i, /arraylist/i, /concurrenthashmap/i, /iterable/i] },
  { canonical: "Java", patterns: [/\bjava\b/i, /\bjvm\b/i, /garbage collection/i, /multithreading/i, /streams api/i, /spring/i] },
  { canonical: "OOP", patterns: [/\boops?\b/i, /object[- ]oriented/i, /polymorphism/i, /inheritance/i, /encapsulation/i, /abstraction/i, /solid principles/i, /design patterns/i] },
  { canonical: "DBMS", patterns: [/\bdbms\b/i, /\bsql\b/i, /database/i, /indexing/i, /normalization/i, /\bacid\b/i, /transactions?/i, /sharding/i, /postgres/i, /mongodb/i] },
  { canonical: "Operating Systems", patterns: [/operating systems?/i, /\bos\b/i, /deadlock/i, /paging/i, /virtual memory/i, /process scheduling/i, /semaphores?/i, /mutex/i, /threads?/i] },
  { canonical: "Computer Networks", patterns: [/computer networks?/i, /\bnetworking\b/i, /\btcp\b/i, /\budp\b/i, /\bhttp\b/i, /\bdns\b/i, /\bosi\b/i, /tls/i, /load balanc/i, /websockets?/i] },
  { canonical: "System Design", patterns: [/system design/i, /scalability/i, /microservices/i, /distributed/i, /caching/i, /rate limit/i, /cap theorem/i, /message queue/i, /kafka/i, /redis/i, /high availability/i, /consistent hashing/i] },
  { canonical: "React", patterns: [/\breact\b/i, /hooks/i, /useeffect/i, /usestate/i, /virtual dom/i, /redux/i, /jsx/i, /component lifecycle/i] },
  { canonical: "JavaScript", patterns: [/javascript/i, /\bjs\b/i, /typescript/i, /closures?/i, /event loop/i, /promises?/i, /async\/await/i, /dom/i, /prototypal/i] },
  { canonical: "Python", patterns: [/\bpython\b/i, /\bgil\b/i, /decorators?/i, /generators?/i, /pandas/i, /numpy/i, /fastapi/i, /django/i] },
  { canonical: "Machine Learning", patterns: [/machine learning/i, /\bml\b/i, /deep learning/i, /neural network/i, /overfitting/i, /gradient descent/i, /transformers?/i, /\bllm\b/i, /feature engineering/i, /classification/i, /regression/i] },
  { canonical: "Behavioral", patterns: [/behavioral/i, /\bstar\b/i, /leadership/i, /conflict resolution/i, /teamwork/i, /ownership/i, /stakeholder/i] },
  { canonical: "HR", patterns: [/\bhr\b/i, /human resources/i, /culture fit/i, /career goals/i, /strengths and weaknesses/i] },
];

export function normalizeSkillTopics(rawStrings = [], questionType = "", track = "", role = "") {
  const matched = new Set();
  const combinedInputs = [
    ...(Array.isArray(rawStrings) ? rawStrings : [rawStrings]),
    questionType,
    track,
  ]
    .filter(Boolean)
    .map((s) => String(s).trim());

  for (const text of combinedInputs) {
    for (const rule of SKILL_KEYWORDS) {
      if (rule.patterns.some((re) => re.test(text))) {
        matched.add(rule.canonical);
      }
    }
  }

  // Also preserve explicit clean topic names if nothing matched from canonical rules
  if (matched.size === 0) {
    for (const raw of Array.isArray(rawStrings) ? rawStrings : []) {
      const cleaned = String(raw || "").trim();
      if (cleaned && cleaned.length <= 45) {
        matched.add(cleaned);
      }
    }
  }

  const qTypeLower = String(questionType || "").toLowerCase();
  if (qTypeLower.includes("system") || qTypeLower === "system_design") {
    matched.add("System Design");
  } else if (qTypeLower.includes("behavior") || qTypeLower === "hr") {
    matched.add("Behavioral");
  } else if (qTypeLower.includes("coding") && matched.size === 0) {
    matched.add("DSA");
  }

  if (matched.size === 0 && track) {
    const cleanTrack = String(track).trim();
    if (cleanTrack) matched.add(cleanTrack);
  }

  if (matched.size === 0 && role) {
    matched.add("Technical Core");
  }

  return Array.from(matched);
}

/**
 * Helper to determine if a question was genuinely evaluated with a real score.
 * Skipped placeholder entries ("No response submitted", etc.) are excluded so
 * unattempted questions never fabricate skill or readiness evaluations.
 */
export function extractQuestionEvaluation(q, interview, qIndex = 0) {
  if (!q) return null;
  if (isSkippedQuestionEntry(q)) return null;

  const answerText = String(q.answerText || "").trim();
  const codeText = String(q.codingSubmission?.code || "").trim();
  const hasAnswer = answerText.length > 0 || codeText.length > 0;

  const rawScore =
    typeof q.score === "number" && Number.isFinite(q.score)
      ? q.score
      : typeof q.aiEvaluation?.overallScore === "number" && Number.isFinite(q.aiEvaluation.overallScore)
      ? q.aiEvaluation.overallScore
      : typeof q.aiEvaluation?.computedOverall === "number" && Number.isFinite(q.aiEvaluation.computedOverall)
      ? q.aiEvaluation.computedOverall
      : null;

  // An unanswered question with no score is not an evaluated attempt
  if (rawScore === null && !hasAnswer) {
    return null;
  }

  const score = rawScore !== null ? Math.max(0, Math.min(100, Math.round(rawScore))) : null;
  if (score === null) return null;

  const aiEval = q.aiEvaluation || {};
  const dimScores = aiEval.dimensionScores || {};

  const technicalCorrectness =
    typeof aiEval.technicalCorrectness === "number"
      ? aiEval.technicalCorrectness
      : typeof dimScores.technicalCorrectness === "number"
      ? dimScores.technicalCorrectness
      : typeof dimScores.correctness === "number"
      ? dimScores.correctness
      : score;

  const explanationClarity =
    typeof aiEval.explanationClarity === "number"
      ? aiEval.explanationClarity
      : typeof dimScores.explanationClarity === "number"
      ? dimScores.explanationClarity
      : typeof dimScores.communication === "number"
      ? dimScores.communication
      : typeof interview?.evaluation?.communicationScore === "number"
      ? interview.evaluation.communicationScore
      : null;

  const reasoningScore =
    typeof aiEval.examplesAndReasoning === "number"
      ? aiEval.examplesAndReasoning
      : typeof aiEval.completeness === "number"
      ? aiEval.completeness
      : typeof dimScores.problemSolving === "number"
      ? dimScores.problemSolving
      : score;

  const qType = String(q.questionType || aiEval.rubricType || "technical").toLowerCase();
  const difficulty = String(q.difficulty || "Medium").trim();

  const questionConcepts = Array.isArray(q.expectedConcepts)
    ? q.expectedConcepts.filter(Boolean)
    : [];

  // Extract question-specific skills first so session-wide topics don't cross-contaminate other questions in the same interview
  let skills = normalizeSkillTopics(
    questionConcepts.length > 0 ? questionConcepts : [q.questionText || ""],
    qType,
    "",
    ""
  );
  if (skills.length === 0 && q.questionText) {
    skills = normalizeSkillTopics([q.questionText], qType, "", "");
  }
  if (skills.length === 0) {
    skills = normalizeSkillTopics(
      Array.isArray(interview?.topics) ? interview.topics : [],
      qType,
      interview?.track,
      interview?.role
    );
  }

  const passedTests =
    typeof q.codingSubmission?.passedTestCases === "number" ? q.codingSubmission.passedTestCases : null;
  const totalTests =
    typeof q.codingSubmission?.totalTestCases === "number" ? q.codingSubmission.totalTestCases : null;
  const hasCoding =
    qType.includes("coding") ||
    codeText.length > 0 ||
    (totalTests !== null && totalTests > 0);

  let codingMetric = null;
  if (hasCoding) {
    if (totalTests && totalTests > 0 && passedTests !== null) {
      const passRate = Math.round((passedTests / totalTests) * 100);
      codingMetric = Math.round(passRate * 0.6 + score * 0.4);
    } else {
      codingMetric = score;
    }
  }

  const questionNumber = qIndex + 1;
  const sessionQuestionImprovements = Array.isArray(interview?.evaluation?.improvements)
    ? interview.evaluation.improvements.filter((imp) =>
        new RegExp(`question\\s*${questionNumber}\\b`, "i").test(String(imp))
      )
    : [];

  const mistakes = [
    ...(Array.isArray(aiEval.incorrectClaims) ? aiEval.incorrectClaims : []),
    ...(Array.isArray(aiEval.missingConcepts)
      ? aiEval.missingConcepts.map((c) => `Missing concept: ${c}`)
      : []),
    ...(Array.isArray(aiEval.improvements) ? aiEval.improvements : []),
    ...sessionQuestionImprovements,
    ...(score < 70 && q.feedback && !aiEval.improvements?.length ? [String(q.feedback).trim()] : []),
  ].filter(Boolean);

  const strengths = [...(Array.isArray(aiEval.strengths) ? aiEval.strengths : [])].filter(Boolean);

  const sessionId = String(interview._id);
  const referenceId = `${sessionId}:q${questionNumber}`;

  return {
    referenceId,
    sessionId,
    interviewTitle: interview.title || `${interview.track || interview.role || "Mock"} Interview`,
    track: interview.track || interview.category || interview.role || "Software",
    role: interview.role || "Software",
    completedAt: interview.completedAt || interview.createdAt,
    questionId: q._id ? String(q._id) : `${sessionId}_${questionNumber}`,
    questionNumber,
    questionText: q.questionText || `Question ${questionNumber}`,
    answerText,
    questionType: qType,
    difficulty,
    score,
    technicalCorrectness,
    explanationClarity,
    reasoningScore,
    codingMetric,
    hasCoding,
    passedTestCases: passedTests,
    totalTestCases: totalTests,
    skills,
    mistakes,
    strengths,
    feedback: aiEval.feedback || q.feedback || "",
    suggestedApproach: aiEval.suggestedApproach || "",
    reportUrl: `/mock-history/${sessionId}/report?question=${questionNumber}`,
  };
}

/**
 * Fetch all completed interviews for a user using the canonical completed-session service.
 * Strictly filters out incomplete / in_progress sessions and deduplicates identical session IDs,
 * while preserving completed interviews even if their answer evaluations are still pending.
 */
export async function fetchCompletedUserInterviews(userId) {
  return getCanonicalCompletedInterviews(userId, { sortOrder: -1 });
}

/**
 * Extract all unique evaluated question records across completed interviews.
 */
export function extractAllEvaluatedQuestions(completedInterviews = []) {
  const seenQuestionKeys = new Set();
  const evaluatedQuestions = [];

  for (const interview of completedInterviews) {
    const questions = Array.isArray(interview.questions) ? interview.questions : [];
    questions.forEach((q, idx) => {
      const extracted = extractQuestionEvaluation(q, interview, idx);
      if (!extracted) return;

      // Prevent duplicate evaluation records inside the same session
      const dedupeKey = `${extracted.sessionId}::${extracted.questionNumber}::${extracted.questionText}`;
      if (seenQuestionKeys.has(dedupeKey)) return;
      seenQuestionKeys.add(dedupeKey);

      evaluatedQuestions.push(extracted);
    });

    // If an interview has a session-level evaluation score but no individual question documents,
    // create a session-level synthesized evaluation point from its persisted evaluation fields
    // ONLY when questions array is empty so session-level history is still represented truthfully.
    const sessionScore = getValidScore(interview);
    if (questions.length === 0 && sessionScore !== null) {
      const sessionId = String(interview._id);
      const skills = normalizeSkillTopics(
        interview.topics || [],
        interview.category || "",
        interview.track || "",
        interview.role || ""
      );
      evaluatedQuestions.push({
        referenceId: `${sessionId}:session`,
        sessionId,
        interviewTitle: interview.title || "Mock Interview",
        track: interview.track || interview.category || interview.role || "Software",
        role: interview.role || "Software",
        completedAt: interview.completedAt || interview.createdAt,
        questionId: `${sessionId}_session`,
        questionNumber: 1,
        questionText: `${interview.title || "Session"} Overall Assessment (${(interview.topics || []).slice(0, 3).join(", ") || interview.track || "General"})`,
        answerText: "",
        questionType: String(interview.category || interview.track || "technical").toLowerCase(),
        difficulty: "Medium",
        score: sessionScore,
        technicalCorrectness:
          typeof interview.evaluation?.technicalScore === "number"
            ? interview.evaluation.technicalScore
            : sessionScore,
        explanationClarity:
          typeof interview.evaluation?.communicationScore === "number"
            ? interview.evaluation.communicationScore
            : null,
        reasoningScore: sessionScore,
        codingMetric:
          typeof interview.evaluation?.codingScore === "number"
            ? interview.evaluation.codingScore
            : null,
        hasCoding: typeof interview.evaluation?.codingScore === "number",
        passedTestCases: null,
        totalTestCases: null,
        skills,
        mistakes: [
          ...(interview.evaluation?.mostImportantMistakes || []),
          ...(interview.evaluation?.improvements || []),
          ...(interview.evaluation?.missingConcepts || []).map((c) => `Missing concept: ${c}`),
        ].filter(Boolean),
        strengths: [...(interview.evaluation?.strengths || [])].filter(Boolean),
        feedback: interview.evaluation?.summary || "",
        suggestedApproach: "",
        reportUrl: `/mock-history/${sessionId}/report`,
        isSessionLevel: true,
      });
    }
  }

  return evaluatedQuestions;
}

/**
 * PHASE 4 — READINESS INDEX CALCULATION
 * Multi-dimensional weighted formula across 7 dimensions:
 * 1. Technical knowledge (0.22)
 * 2. Problem-solving ability (0.18)
 * 3. Coding performance (0.16)
 * 4. Communication and answer structure (0.14)
 * 5. System Design ability (0.12)
 * 6. Behavioral interview performance (0.08)
 * 7. Consistency across recent interviews (0.10)
 *
 * Rules enforced:
 * - Never assign equal weights to categories with 0 data (redistribute across measured dimensions, with coverage factor).
 * - Never allow 1 interview to produce an unrealistically high readiness score (sample-size confidence damping).
 * - Account for difficulty multiplier (Easy: 0.94, Medium: 1.0, Hard: 1.06) and recency decay.
 * - Never mix camera/vision observations with technical answer correctness.
 * - Return "Not enough data" when there are 0 completed evaluated interviews, and distinguish
 *   0 completed interviews from completed interviews whose question evaluations are missing.
 */
export function computeReadinessIndex(completedInterviews = [], evaluatedQuestions = []) {
  const sessionCount = completedInterviews.length;
  const questionCount = evaluatedQuestions.length;

  if (sessionCount === 0 || questionCount === 0) {
    const hasCompletedSessions = sessionCount > 0;
    return {
      status: hasCompletedSessions ? "insufficient_evaluation_data" : "insufficient_data",
      score: null,
      displayScore: "Not enough data",
      category: hasCompletedSessions ? "Evaluation Data Pending" : "Not enough data",
      confidenceLevel: "none",
      delta: null,
      deltaText: hasCompletedSessions
        ? `${sessionCount} completed mock${sessionCount === 1 ? "" : "s"} · Answer evaluations required for Readiness Index`
        : "Complete at least 1 mock interview to unlock Readiness Index",
      interviewsAnalyzed: sessionCount,
      questionsAnalyzed: 0,
      explanation: hasCompletedSessions
        ? `You have completed ${sessionCount} mock interview${
            sessionCount === 1 ? "" : "s"
          }, but scored question-level evaluations are not available yet. Submit and evaluate answers in a mock interview so Prepzo can calculate your Readiness Index.`
        : "Not enough data to calculate your Interview Readiness Index yet. Complete a mock interview so Prepzo can evaluate your technical accuracy, problem-solving, coding, and communication.",
      dimensions: [],
      missingDimensions: [
        "Technical Knowledge",
        "Problem Solving",
        "Coding Performance",
        "Communication & Structure",
        "System Design",
        "Behavioral Performance",
        "Consistency & Trend",
      ],
      formulaSummary: {
        method: "Multi-dimensional recency- and difficulty-weighted average with sample-size confidence damping",
        cameraIncludedInScore: false,
      },
    };
  }

  const diffMultiplier = (diff) => {
    const d = String(diff || "Medium").toLowerCase();
    if (d === "hard") return 1.06;
    if (d === "easy") return 0.94;
    return 1.0;
  };

  // Sort questions newest first for recency weight
  const sortedQuestions = [...evaluatedQuestions].sort(
    (a, b) => new Date(b.completedAt || 0).getTime() - new Date(a.completedAt || 0).getTime()
  );

  const weightedAvg = (items, valueExtractor) => {
    let weightedSum = 0;
    let totalWeight = 0;
    items.forEach((item, index) => {
      const val = valueExtractor(item);
      if (typeof val !== "number" || !Number.isFinite(val)) return;
      // Exponential recency weight (newest = 1.0, older decays gently down to 0.55)
      const recencyW = Math.max(0.55, Math.pow(0.94, index));
      const diffW = diffMultiplier(item.difficulty);
      const adjustedVal = Math.min(100, Math.max(0, val * diffW));
      weightedSum += adjustedVal * recencyW;
      totalWeight += recencyW;
    });
    if (totalWeight === 0) return null;
    return Math.round(weightedSum / totalWeight);
  };

  // 1. Technical Knowledge
  const techQuestions = sortedQuestions.filter(
    (q) => !q.questionType.includes("behavior") && q.questionType !== "hr"
  );
  const technicalScore = weightedAvg(
    techQuestions.length > 0 ? techQuestions : sortedQuestions,
    (q) => q.technicalCorrectness ?? q.score
  );

  // 2. Problem-Solving Ability
  const problemSolvingQuestions = sortedQuestions.filter(
    (q) =>
      q.skills.some((s) =>
        ["DSA", "Arrays and Strings", "Trees and Graphs", "Dynamic Programming", "System Design"].includes(s)
      ) ||
      q.questionType.includes("coding") ||
      q.questionType.includes("technical")
  );
  const problemSolvingScore = weightedAvg(
    problemSolvingQuestions,
    (q) => q.reasoningScore ?? q.score
  );

  // 3. Coding Performance
  const codingQuestions = sortedQuestions.filter((q) => q.hasCoding && q.codingMetric !== null);
  let codingScore = weightedAvg(codingQuestions, (q) => q.codingMetric);
  if (codingScore === null) {
    // Check session-level evaluation.codingScore
    const sessionCodingScores = completedInterviews
      .map((i) => i.evaluation?.codingScore)
      .filter((s) => typeof s === "number" && Number.isFinite(s));
    if (sessionCodingScores.length > 0) {
      codingScore = Math.round(
        sessionCodingScores.reduce((a, b) => a + b, 0) / sessionCodingScores.length
      );
    }
  }

  // 4. Communication & Answer Structure (strictly from answer clarity/communication, NEVER camera metrics)
  const commQuestions = sortedQuestions.filter(
    (q) => typeof q.explanationClarity === "number" && Number.isFinite(q.explanationClarity)
  );
  let communicationScore = weightedAvg(commQuestions, (q) => q.explanationClarity);
  if (communicationScore === null) {
    const sessionCommScores = completedInterviews
      .map((i) => i.evaluation?.communicationScore)
      .filter((s) => typeof s === "number" && Number.isFinite(s));
    if (sessionCommScores.length > 0) {
      communicationScore = Math.round(
        sessionCommScores.reduce((a, b) => a + b, 0) / sessionCommScores.length
      );
    }
  }

  // 5. System Design Ability
  const sysDesignQuestions = sortedQuestions.filter(
    (q) =>
      q.skills.includes("System Design") ||
      q.questionType.includes("system")
  );
  const systemDesignScore = weightedAvg(sysDesignQuestions, (q) => q.score);

  // 6. Behavioral Interview Performance
  const behavioralQuestions = sortedQuestions.filter(
    (q) =>
      q.skills.includes("Behavioral") ||
      q.skills.includes("HR") ||
      q.questionType.includes("behavior") ||
      q.questionType === "hr"
  );
  const behavioralScore = weightedAvg(behavioralQuestions, (q) => q.score);

  // 7. Consistency across recent interviews
  const sessionScores = completedInterviews
    .map((i) =>
      typeof i.score === "number"
        ? i.score
        : typeof i.evaluation?.overallScore === "number"
        ? i.evaluation.overallScore
        : null
    )
    .filter((s) => s !== null);

  let consistencyScore = null;
  if (sessionScores.length >= 2) {
    const mean = sessionScores.reduce((a, b) => a + b, 0) / sessionScores.length;
    const variance =
      sessionScores.reduce((acc, s) => acc + Math.pow(s - mean, 2), 0) / sessionScores.length;
    const stdDev = Math.sqrt(variance);
    // Low stdDev + solid mean yields higher consistency
    const stabilityScore = Math.max(0, Math.min(100, Math.round(100 - stdDev * 1.8)));
    consistencyScore = Math.round(stabilityScore * 0.55 + mean * 0.45);
  }

  const rawDimensions = [
    {
      key: "technicalKnowledge",
      label: "Technical Knowledge",
      baseWeight: 0.22,
      score: technicalScore,
      sampleSize: techQuestions.length || sortedQuestions.length,
    },
    {
      key: "problemSolving",
      label: "Problem-Solving Ability",
      baseWeight: 0.18,
      score: problemSolvingScore,
      sampleSize: problemSolvingQuestions.length,
    },
    {
      key: "codingPerformance",
      label: "Coding Performance",
      baseWeight: 0.16,
      score: codingScore,
      sampleSize: codingQuestions.length,
    },
    {
      key: "communicationStructure",
      label: "Communication & Structure",
      baseWeight: 0.14,
      score: communicationScore,
      sampleSize: commQuestions.length || completedInterviews.filter((i) => typeof i.evaluation?.communicationScore === "number").length,
    },
    {
      key: "systemDesign",
      label: "System Design Ability",
      baseWeight: 0.12,
      score: systemDesignScore,
      sampleSize: sysDesignQuestions.length,
    },
    {
      key: "behavioralPerformance",
      label: "Behavioral Performance",
      baseWeight: 0.08,
      score: behavioralScore,
      sampleSize: behavioralQuestions.length,
    },
    {
      key: "consistencyAndTrend",
      label: "Consistency Across Mocks",
      baseWeight: 0.10,
      score: consistencyScore,
      sampleSize: sessionScores.length >= 2 ? sessionScores.length : 0,
    },
  ];

  const availableDims = rawDimensions.filter((d) => d.score !== null && d.sampleSize > 0);
  const missingDimensions = rawDimensions
    .filter((d) => d.score === null || d.sampleSize === 0)
    .map((d) => d.label);

  const activeWeightSum = availableDims.reduce((acc, d) => acc + d.baseWeight, 0) || 1;

  let rawWeightedScore = 0;
  const dimensions = rawDimensions.map((d) => {
    const isAvailable = d.score !== null && d.sampleSize > 0;
    const effectiveWeight = isAvailable
      ? Number((d.baseWeight / activeWeightSum).toFixed(3))
      : 0;
    if (isAvailable) {
      rawWeightedScore += d.score * effectiveWeight;
    }
    return {
      ...d,
      available: isAvailable,
      effectiveWeight,
      status: isAvailable ? "measured" : "not_evaluated_yet",
    };
  });

  // Sample-size & coverage confidence damping:
  // A single interview or very few questions cannot produce an unrealistically high 95% readiness score.
  // Confidence multiplier scales smoothly with sessionCount and questionCount:
  // - 1 session, <=3 questions: max multiplier ~0.78 (caps a 100% single mock at ~78%)
  // - 2 sessions: ~0.86
  // - 3-4 sessions: ~0.93
  // - 5+ sessions with good dimension coverage: up to 1.0
  const sessionFactor = Math.min(1, 0.72 + Math.min(sessionCount, 6) * 0.046);
  const questionFactor = Math.min(1, 0.80 + Math.min(questionCount, 15) * 0.0135);
  const coverageRatio = availableDims.length / rawDimensions.length; // 0..1
  const coverageFactor = 0.88 + coverageRatio * 0.12;

  const confidenceMultiplier = Math.min(
    1,
    Number(((sessionFactor * 0.5 + questionFactor * 0.3 + coverageFactor * 0.2)).toFixed(3))
  );

  const finalScore = Math.max(
    0,
    Math.min(100, Math.round(rawWeightedScore * confidenceMultiplier))
  );

  // Recent progress delta: compare most recent interview(s) vs earlier interviews
  let delta = null;
  let deltaText = "Baseline established from initial history";
  if (sessionScores.length >= 2) {
    const splitIdx = Math.max(1, Math.floor(sessionScores.length / 2));
    const recentSlice = sessionScores.slice(0, splitIdx);
    const previousSlice = sessionScores.slice(splitIdx);
    const recentAvg = recentSlice.reduce((a, b) => a + b, 0) / recentSlice.length;
    const prevAvg = previousSlice.reduce((a, b) => a + b, 0) / previousSlice.length;
    delta = Math.round(recentAvg - prevAvg);
    if (delta > 0) {
      deltaText = `+${delta}% vs previous ${previousSlice.length} mock${previousSlice.length === 1 ? "" : "s"}`;
    } else if (delta < 0) {
      deltaText = `${delta}% vs previous ${previousSlice.length} mock${previousSlice.length === 1 ? "" : "s"}`;
    } else {
      deltaText = `0% change vs previous ${previousSlice.length} mock${previousSlice.length === 1 ? "" : "s"}`;
    }
  }

  let category = "Needs Foundational Practice";
  if (finalScore >= 82) category = "Interview Ready";
  else if (finalScore >= 70) category = "Strong Progress";
  else if (finalScore >= 55) category = "Developing Readiness";

  const confidenceLevel =
    sessionCount >= 5 && questionCount >= 12
      ? "high"
      : sessionCount >= 2 && questionCount >= 5
      ? "medium"
      : "low";

  return {
    status: "measured",
    score: finalScore,
    rawScoreBeforeConfidence: Math.round(rawWeightedScore),
    confidenceMultiplier,
    confidenceLevel,
    displayScore: `${finalScore}%`,
    category,
    delta,
    deltaText,
    interviewsAnalyzed: sessionCount,
    questionsAnalyzed: questionCount,
    dimensions,
    missingDimensions,
    formulaSummary: {
      method:
        "Weighted multi-dimensional evaluation (Technical 22%, Problem Solving 18%, Coding 16%, Communication 14%, System Design 12%, Consistency 10%, Behavioral 8%) adjusted by difficulty, recency, and sample-size confidence.",
      rawWeightedScore: Math.round(rawWeightedScore),
      confidenceMultiplier,
      cameraIncludedInScore: false,
    },
  };
}

/**
 * PHASE 10 — SKILL BREAKDOWN CALCULATION
 * Aggregates question-level performance by canonical skill/topic.
 * Never shows a score for an unevaluated skill.
 */
export function computeSkillBreakdown(evaluatedQuestions = []) {
  const skillMap = new Map();

  for (const q of evaluatedQuestions) {
    for (const skillName of q.skills) {
      if (!skillMap.has(skillName)) {
        skillMap.set(skillName, {
          name: skillName,
          questions: [],
          sessionIds: new Set(),
          mistakes: [],
        });
      }
      const entry = skillMap.get(skillName);
      entry.questions.push(q);
      entry.sessionIds.add(q.sessionId);
      if (Array.isArray(q.mistakes)) {
        entry.mistakes.push(...q.mistakes);
      }
    }
  }

  const skills = [];

  for (const [, entry] of skillMap.entries()) {
    const attempts = entry.questions.length;
    if (attempts === 0) continue; // Never include unevaluated skills

    // Sort newest first
    const sorted = [...entry.questions].sort(
      (a, b) => new Date(b.completedAt || 0).getTime() - new Date(a.completedAt || 0).getTime()
    );

    const avgScore = Math.round(
      sorted.reduce((sum, q) => sum + q.score, 0) / attempts
    );

    const recentSlice = sorted.slice(0, Math.min(3, sorted.length));
    const recentScore = Math.round(
      recentSlice.reduce((sum, q) => sum + q.score, 0) / recentSlice.length
    );

    let trend = "stable";
    let trendDelta = 0;
    if (sorted.length >= 2) {
      const half = Math.max(1, Math.floor(sorted.length / 2));
      const newerAvg =
        sorted.slice(0, half).reduce((s, q) => s + q.score, 0) / half;
      const olderAvg =
        sorted.slice(half).reduce((s, q) => s + q.score, 0) / (sorted.length - half);
      trendDelta = Math.round(newerAvg - olderAvg);
      if (trendDelta >= 5) trend = "improving";
      else if (trendDelta <= -5) trend = "declining";
    }

    const interviewCount = entry.sessionIds.size;
    const confidence =
      attempts >= 5 && interviewCount >= 2
        ? "high"
        : attempts >= 2
        ? "medium"
        : "low";

    let level = "Needs Work";
    let type = "weak";
    if (avgScore >= 82) {
      level = "Excellent";
      type = "excellent";
    } else if (avgScore >= 72) {
      level = "Strong";
      type = "good";
    } else if (avgScore >= 58) {
      level = "Moderate";
      type = "average";
    }

    // Deduplicate top common mistakes
    const mistakeCounts = new Map();
    for (const m of entry.mistakes) {
      const clean = String(m || "").trim();
      if (!clean) continue;
      mistakeCounts.set(clean, (mistakeCounts.get(clean) || 0) + 1);
    }
    const commonMistakes = Array.from(mistakeCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([text, count]) => ({ text, count }));

    const recommendedPractice = buildSkillPracticeRecommendation(
      entry.name,
      avgScore,
      commonMistakes.map((m) => m.text)
    );

    skills.push({
      name: entry.name,
      score: avgScore,
      recentScore,
      attempts,
      interviewCount,
      trend,
      trendDelta,
      confidence,
      level,
      type,
      status: "measured",
      commonMistakes,
      recommendedPractice,
      relatedQuestions: sorted.slice(0, 10).map((q) => ({
        referenceId: q.referenceId,
        sessionId: q.sessionId,
        interviewTitle: q.interviewTitle,
        completedAt: q.completedAt,
        questionNumber: q.questionNumber,
        questionText: q.questionText,
        difficulty: q.difficulty,
        score: q.score,
        mistakes: q.mistakes.slice(0, 2),
        feedback: q.feedback,
        reportUrl: q.reportUrl,
      })),
    });
  }

  // Sort by score descending, then attempts descending
  skills.sort((a, b) => b.score - a.score || b.attempts - a.attempts);
  return skills;
}

function buildSkillPracticeRecommendation(skillName, avgScore, topMistakes = []) {
  const mistakeHint =
    topMistakes.length > 0
      ? ` Focus especially on addressing: "${topMistakes[0]}".`
      : "";
  if (avgScore < 60) {
    return `Complete 2 focused ${skillName} mock sessions at Medium difficulty and review core concept fundamentals.${mistakeHint}`;
  }
  if (avgScore < 75) {
    return `Practice timed ${skillName} questions emphasizing edge cases, trade-off articulation, and structured explanations.${mistakeHint}`;
  }
  return `Maintain mastery in ${skillName} with Hard difficulty interview scenarios and deeper architectural trade-offs.${mistakeHint}`;
}

/**
 * PHASE 6 — STRONGEST AREA CARD
 * Identifies strongest track/skill requiring sufficient attempts and consistent performance.
 */
export function computeStrongestArea(skills = [], completedInterviews = []) {
  if (skills.length === 0 || completedInterviews.length === 0) {
    return {
      status: "insufficient_data",
      name: "Not enough data",
      averageScore: null,
      evaluatedQuestions: 0,
      interviewCount: 0,
      trend: "unavailable",
      subtext: "Complete mock interviews to identify your strongest area",
      evidence: null,
    };
  }

  // Prefer skills with >= 2 evaluated attempts, or fall back to available skills with a clear low-sample note
  const multiAttemptSkills = skills.filter((s) => s.attempts >= 2);
  const candidatePool = multiAttemptSkills.length > 0 ? multiAttemptSkills : skills;

  // Rank by confidence-adjusted score: average score + small bonus for multi-session consistency
  const ranked = [...candidatePool].sort((a, b) => {
    const scoreA = a.score + Math.min(a.attempts, 6) * 0.8 + (a.trend === "improving" ? 2 : 0);
    const scoreB = b.score + Math.min(b.attempts, 6) * 0.8 + (b.trend === "improving" ? 2 : 0);
    return scoreB - scoreA;
  });

  const best = ranked[0];
  if (!best || best.score < 50) {
    // Even the highest area is below 50% — report truthfully without calling it a strong mastery
    const topCandidate = best || skills[0];
    return {
      status: "developing",
      name: topCandidate ? topCandidate.name : "Not enough data",
      averageScore: topCandidate ? topCandidate.score : null,
      evaluatedQuestions: topCandidate ? topCandidate.attempts : 0,
      interviewCount: topCandidate ? topCandidate.interviewCount : 0,
      trend: topCandidate ? topCandidate.trend : "unavailable",
      subtext: topCandidate
        ? `Highest relative area (${topCandidate.score}% across ${topCandidate.attempts} Q${topCandidate.attempts === 1 ? "" : "s"} — still building mastery)`
        : "Not enough data yet",
      evidence: topCandidate?.relatedQuestions?.[0] || null,
    };
  }

  const trendLabel =
    best.trend === "improving"
      ? `Improving (+${best.trendDelta}%)`
      : best.trend === "declining"
      ? `Declining (${best.trendDelta}%)`
      : "Consistent";

  return {
    status: "measured",
    name: best.name,
    averageScore: best.score,
    evaluatedQuestions: best.attempts,
    interviewCount: best.interviewCount,
    trend: best.trend,
    trendDelta: best.trendDelta,
    subtext: `${best.score}% avg · ${best.attempts} Q${best.attempts === 1 ? "" : "s"} in ${best.interviewCount} mock${best.interviewCount === 1 ? "" : "s"} (${trendLabel})`,
    evidence: best.relatedQuestions?.[0] || null,
  };
}

/**
 * PHASE 7 — TOP PRIORITY CARD
 * Identifies highest-priority topic needing improvement based on:
 * 1. Severity of performance gap (100 - score)
 * 2. Frequency of mistakes
 * 3. Recency of mistakes
 * 4. Importance to target role
 * 5. Attempt count and failure pattern
 */
export function computeTopPriority(skills = [], targetRole = null) {
  if (skills.length === 0) {
    return {
      status: "insufficient_data",
      topic: "Not enough data",
      score: null,
      reason: "Complete at least 1 mock interview to detect priority improvement areas",
      subtext: "Awaiting evaluated interview answers",
      attempts: 0,
      mistakeCount: 0,
      evidence: null,
    };
  }

  const roleConfig = targetRole ? TARGET_ROLE_REQUIREMENTS[targetRole] : null;
  const roleSkillSet = new Set(
    roleConfig ? roleConfig.requiredSkills.map((r) => r.category) : []
  );

  // Score each evaluated skill by priority urgency
  const scoredPriorities = skills.map((s) => {
    const gapSeverity = Math.max(0, 85 - s.score); // Larger when score < 85
    const mistakeCount = s.commonMistakes.reduce((sum, m) => sum + m.count, 0);
    const mistakeFactor = Math.min(25, mistakeCount * 4);
    const recencyPenalty = s.recentScore < s.score ? 8 : s.recentScore < 65 ? 6 : 0;
    const roleImportanceBonus = roleSkillSet.has(s.name) ? 12 : 0;
    const decliningPenalty = s.trend === "declining" ? 8 : 0;

    const urgencyScore =
      gapSeverity * 1.1 +
      mistakeFactor +
      recencyPenalty +
      roleImportanceBonus +
      decliningPenalty;

    return {
      skill: s,
      urgencyScore,
      mistakeCount,
      isRoleCritical: roleSkillSet.has(s.name),
    };
  });

  scoredPriorities.sort((a, b) => b.urgencyScore - a.urgencyScore);
  const top = scoredPriorities[0];
  const s = top.skill;

  const lowestQuestion = [...(s.relatedQuestions || [])].sort((a, b) => a.score - b.score)[0] || null;
  const primaryMistake = s.commonMistakes?.[0]?.text || lowestQuestion?.mistakes?.[0] || null;

  let reason = `${s.score}% average across ${s.attempts} evaluated question${s.attempts === 1 ? "" : "s"}`;
  if (primaryMistake) {
    reason = `${s.score}% avg (${s.attempts} Q${s.attempts === 1 ? "" : "s"}) — ${primaryMistake}`;
  } else if (top.isRoleCritical) {
    reason = `${s.score}% avg across ${s.attempts} Q${s.attempts === 1 ? "" : "s"} (Core for ${targetRole})`;
  }

  return {
    status: "measured",
    topic: s.name,
    score: s.score,
    attempts: s.attempts,
    interviewCount: s.interviewCount,
    mistakeCount: top.mistakeCount,
    reason,
    subtext: reason,
    evidence: lowestQuestion,
  };
}

/**
 * PHASE 9 & PHASE 15 — STRENGTHS AND WEAKNESSES SECTIONS WITH CLICKABLE EVIDENCE LINKS
 * Rules:
 * - Never infer a weakness simply because a topic has not been attempted.
 * - Every strength and weakness links directly to the actual interview session and question.
 */
export function computeStrengthsAndWeaknesses(skills = [], evaluatedQuestions = []) {
  if (evaluatedQuestions.length === 0) {
    return {
      status: "insufficient_data",
      strengths: [],
      weaknesses: [],
      message: "No evaluated questions found yet. Complete a mock interview to generate evidence-backed strengths and weaknesses.",
    };
  }

  const strengths = [];
  const weaknesses = [];

  // 1. Skill-based strengths (score >= 70%)
  const strongSkills = skills.filter((s) => s.score >= 70);
  for (const s of strongSkills.slice(0, 4)) {
    const bestQ = [...(s.relatedQuestions || [])].sort((a, b) => b.score - a.score)[0];
    const explanation =
      s.attempts >= 2
        ? `Averaged ${s.score}% across ${s.attempts} evaluated questions in ${s.interviewCount} mock${s.interviewCount === 1 ? "" : "s"}${s.trend === "improving" ? ` (+${s.trendDelta}% recent trend)` : ""}.`
        : `Scored ${s.score}% on ${s.name} evaluation (${bestQ?.interviewTitle || "Recent Mock"}).`;

    strengths.push({
      id: `strength-skill-${s.name}`,
      topic: s.name,
      title: `${s.name} (${s.score}% avg)`,
      explanation,
      attempts: s.attempts,
      averageScore: s.score,
      confidence: s.confidence,
      evidence: bestQ
        ? {
            referenceId: bestQ.referenceId,
            sessionId: bestQ.sessionId,
            interviewTitle: bestQ.interviewTitle,
            completedAt: bestQ.completedAt,
            questionNumber: bestQ.questionNumber,
            questionText: bestQ.questionText,
            score: bestQ.score,
            feedback: bestQ.feedback,
            reportUrl: bestQ.reportUrl,
          }
        : null,
    });
  }

  // If no skill has >= 70%, check individual high-scoring questions (>= 75%)
  if (strengths.length === 0) {
    const highQuestions = [...evaluatedQuestions]
      .filter((q) => q.score >= 75)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    for (const q of highQuestions) {
      const topic = q.skills[0] || q.track || "Technical Execution";
      strengths.push({
        id: `strength-q-${q.referenceId}`,
        topic,
        title: `${topic} — Question #${q.questionNumber} (${q.score}%)`,
        explanation:
          q.strengths?.[0] ||
          `Strong answer quality (${q.score}%) demonstrated in ${q.interviewTitle}.`,
        attempts: 1,
        averageScore: q.score,
        confidence: "low",
        evidence: {
          referenceId: q.referenceId,
          sessionId: q.sessionId,
          interviewTitle: q.interviewTitle,
          completedAt: q.completedAt,
          questionNumber: q.questionNumber,
          questionText: q.questionText,
          score: q.score,
          feedback: q.feedback,
          reportUrl: q.reportUrl,
        },
      });
    }
  }

  // 2. Skill-based weaknesses (ONLY from attempted skills with score < 72% or documented mistakes)
  const weakSkills = [...skills]
    .filter((s) => s.attempts > 0 && (s.score < 72 || s.commonMistakes.length > 0))
    .sort((a, b) => a.score - b.score);

  for (const s of weakSkills.slice(0, 4)) {
    const worstQ = [...(s.relatedQuestions || [])].sort((a, b) => a.score - b.score)[0];
    const topMistake = s.commonMistakes?.[0]?.text || worstQ?.mistakes?.[0] || null;
    const explanation = topMistake
      ? `${s.score}% avg across ${s.attempts} attempt${s.attempts === 1 ? "" : "s"} — ${topMistake}`
      : `Averaged ${s.score}% across ${s.attempts} evaluated attempt${s.attempts === 1 ? "" : "s"} in ${s.interviewCount} mock${s.interviewCount === 1 ? "" : "s"}.`;

    weaknesses.push({
      id: `weakness-skill-${s.name}`,
      topic: s.name,
      title: `${s.name} (${s.score}% avg)`,
      explanation,
      attempts: s.attempts,
      averageScore: s.score,
      confidence: s.confidence,
      evidence: worstQ
        ? {
            referenceId: worstQ.referenceId,
            sessionId: worstQ.sessionId,
            interviewTitle: worstQ.interviewTitle,
            completedAt: worstQ.completedAt,
            questionNumber: worstQ.questionNumber,
            questionText: worstQ.questionText,
            score: worstQ.score,
            mistake: topMistake || worstQ.feedback || "Below target rubric threshold",
            reportUrl: worstQ.reportUrl,
          }
        : null,
    });
  }

  return {
    status: "measured",
    strengths,
    weaknesses,
  };
}

/**
 * PHASE 11 — PERFORMANCE TREND AND PROGRESS ANALYSIS
 * Supports windows: 5, 10, 30 interviews and optional track filter.
 */
export function computePerformanceTrend(completedInterviews = [], options = {}) {
  const windowSize = [5, 10, 30].includes(Number(options.limit)) ? Number(options.limit) : 10;
  const trackFilter = options.track && options.track !== "All Tracks" ? String(options.track).trim() : null;

  const availableTracks = Array.from(
    new Set(
      completedInterviews
        .map((i) => i.track || i.category || i.role)
        .filter(Boolean)
    )
  );

  const filtered = trackFilter
    ? completedInterviews.filter(
        (i) =>
          String(i.track || i.category || i.role || "").toLowerCase() ===
          trackFilter.toLowerCase()
      )
    : completedInterviews;

  // Take up to windowSize most recent, then order chronologically oldest -> newest for trend plotting
  const sliceChronological = filtered.slice(0, windowSize).reverse();

  const points = sliceChronological.map((interview, index) => {
    const score =
      typeof interview.score === "number"
        ? Math.round(interview.score)
        : typeof interview.evaluation?.overallScore === "number"
        ? Math.round(interview.evaluation.overallScore)
        : 0;

    return {
      index: index + 1,
      sessionId: String(interview._id),
      title: interview.title || "Mock Interview",
      track: interview.track || interview.category || interview.role || "Software",
      role: interview.role || "Software",
      score,
      technicalScore:
        typeof interview.evaluation?.technicalScore === "number"
          ? Math.round(interview.evaluation.technicalScore)
          : score,
      communicationScore:
        typeof interview.evaluation?.communicationScore === "number"
          ? Math.round(interview.evaluation.communicationScore)
          : null,
      codingScore:
        typeof interview.evaluation?.codingScore === "number"
          ? Math.round(interview.evaluation.codingScore)
          : null,
      questionCount: Array.isArray(interview.questions) ? interview.questions.length : 0,
      completedAt: interview.completedAt || interview.createdAt,
      reportUrl: `/mock-history/${interview._id}/report`,
    };
  });

  let delta = null;
  let direction = "insufficient_data";
  let averageScore = null;

  if (points.length >= 1) {
    averageScore = Math.round(points.reduce((sum, p) => sum + p.score, 0) / points.length);
  }

  if (points.length >= 2) {
    const half = Math.max(1, Math.floor(points.length / 2));
    const earlierAvg =
      points.slice(0, half).reduce((sum, p) => sum + p.score, 0) / half;
    const laterAvg =
      points.slice(half).reduce((sum, p) => sum + p.score, 0) / (points.length - half);
    delta = Math.round(laterAvg - earlierAvg);
    if (delta >= 3) direction = "improving";
    else if (delta <= -3) direction = "declining";
    else direction = "stable";
  }

  // Track-wise comparison across all completed interviews
  const trackMap = new Map();
  for (const interview of completedInterviews) {
    const tName = interview.track || interview.category || interview.role || "Software";
    const s =
      typeof interview.score === "number"
        ? interview.score
        : typeof interview.evaluation?.overallScore === "number"
        ? interview.evaluation.overallScore
        : null;
    if (s === null) continue;
    if (!trackMap.has(tName)) {
      trackMap.set(tName, { track: tName, scores: [], count: 0 });
    }
    const entry = trackMap.get(tName);
    entry.scores.push(s);
    entry.count += 1;
  }

  const trackComparison = Array.from(trackMap.values())
    .map((t) => ({
      track: t.track,
      averageScore: Math.round(t.scores.reduce((a, b) => a + b, 0) / t.count),
      sessionsCount: t.count,
      highestScore: Math.round(Math.max(...t.scores)),
    }))
    .sort((a, b) => b.sessionsCount - a.sessionsCount || b.averageScore - a.averageScore);

  return {
    windowSize,
    selectedTrack: trackFilter || "All Tracks",
    availableTracks: ["All Tracks", ...availableTracks],
    evaluatedSessionsCount: points.length,
    totalCompletedSessions: completedInterviews.length,
    averageScore,
    delta,
    direction,
    points,
    trackComparison,
  };
}

/**
 * PHASE 14 — TARGET ROLE READINESS
 * Strictly distinguishes:
 * - "Sufficiently evaluated" (attempted and score >= targetScore)
 * - "Below target performance" (attempted and score < targetScore)
 * - "Not evaluated yet" (0 attempts — never labeled as a weakness)
 */
export function computeTargetRoleReadiness(targetRole, skills = [], readinessIndex = null) {
  if (!targetRole || !TARGET_ROLE_REQUIREMENTS[targetRole]) {
    return {
      configured: false,
      targetRole: null,
      supportedRoles: SUPPORTED_TARGET_ROLES,
      message: "Select a target role to benchmark your evaluated skills against role-specific requirements.",
      requiredSkills: [],
      strongAreas: [],
      belowTargetAreas: [],
      untestedAreas: [],
      roleReadinessScore: null,
    };
  }

  const config = TARGET_ROLE_REQUIREMENTS[targetRole];
  const skillByName = new Map(skills.map((s) => [s.name.toLowerCase(), s]));

  const evaluatedRequirements = config.requiredSkills.map((req) => {
    const matched = skillByName.get(req.category.toLowerCase()) || null;
    if (!matched || matched.attempts === 0) {
      return {
        category: req.category,
        targetScore: req.targetScore,
        weight: req.weight,
        critical: req.critical,
        currentScore: null,
        attempts: 0,
        status: "Not evaluated yet",
        statusCode: "not_evaluated",
        gap: null,
      };
    }

    const gap = Math.max(0, req.targetScore - matched.score);
    const meetsTarget = matched.score >= req.targetScore;

    return {
      category: req.category,
      targetScore: req.targetScore,
      weight: req.weight,
      critical: req.critical,
      currentScore: matched.score,
      attempts: matched.attempts,
      interviewCount: matched.interviewCount,
      trend: matched.trend,
      status: meetsTarget ? "Sufficiently evaluated" : "Below target performance",
      statusCode: meetsTarget ? "sufficient" : "below_target",
      gap,
    };
  });

  const strongAreas = evaluatedRequirements.filter((r) => r.statusCode === "sufficient");
  const belowTargetAreas = evaluatedRequirements.filter((r) => r.statusCode === "below_target");
  const untestedAreas = evaluatedRequirements.filter((r) => r.statusCode === "not_evaluated");

  // Compute role readiness score only when at least one required skill is evaluated
  const testedReqs = evaluatedRequirements.filter((r) => r.currentScore !== null);
  let roleReadinessScore = null;
  if (testedReqs.length > 0) {
    const testedWeightSum = testedReqs.reduce((s, r) => s + r.weight, 0) || 1;
    const weightedPerf = testedReqs.reduce(
      (s, r) => s + (r.currentScore / r.targetScore) * 100 * (r.weight / testedWeightSum),
      0
    );
    const coverageRatio = testedReqs.length / evaluatedRequirements.length;
    // Coverage penalty if core required skills haven't been tested yet
    const coverageFactor = 0.65 + coverageRatio * 0.35;
    roleReadinessScore = Math.min(100, Math.round(Math.min(100, weightedPerf) * coverageFactor));
  }

  return {
    configured: true,
    targetRole,
    supportedRoles: SUPPORTED_TARGET_ROLES,
    targetReadinessThreshold: config.targetReadinessThreshold,
    roleReadinessScore,
    overallReadinessScore: readinessIndex?.score ?? null,
    coverageCount: testedReqs.length,
    totalRequiredCount: evaluatedRequirements.length,
    requiredSkills: evaluatedRequirements,
    strongAreas,
    belowTargetAreas,
    untestedAreas,
  };
}

/**
 * PHASE 5 — MOCKS ANALYZED & STREAK SUMMARY
 */
export function computeMocksAnalyzedSummary(completedInterviews = [], evaluatedQuestions = []) {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const recent7Days = completedInterviews.filter(
    (i) => new Date(i.completedAt) >= sevenDaysAgo
  ).length;
  const prev7Days = completedInterviews.filter((i) => {
    const d = new Date(i.completedAt);
    return d >= fourteenDaysAgo && d < sevenDaysAgo;
  }).length;

  const periodDelta = recent7Days - prev7Days;
  const lastCompletedAt =
    completedInterviews.length > 0 ? completedInterviews[0].completedAt : null;

  // Compute active day streak
  const activeDates = new Set(
    completedInterviews
      .map((i) => {
        const d = new Date(i.completedAt);
        return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
      })
      .filter(Boolean)
  );

  let streakDays = 0;
  if (activeDates.size > 0) {
    const cursor = new Date();
    const todayStr = cursor.toISOString().slice(0, 10);
    const yesterday = new Date(cursor.getTime() - 86400000).toISOString().slice(0, 10);

    if (activeDates.has(todayStr) || activeDates.has(yesterday)) {
      let checkDate = activeDates.has(todayStr) ? new Date(todayStr) : new Date(yesterday);
      while (activeDates.has(checkDate.toISOString().slice(0, 10))) {
        streakDays += 1;
        checkDate = new Date(checkDate.getTime() - 86400000);
      }
    }
  }

  // Weekly practice minutes from completed interviews in last 7 days
  const weeklyPracticeMinutes = completedInterviews
    .filter((i) => new Date(i.completedAt) >= sevenDaysAgo)
    .reduce((sum, i) => sum + (typeof i.durationMinutes === "number" ? i.durationMinutes : 15), 0);

  const evaluatedInterviewsCount = completedInterviews.filter((i) => {
    const state = analyzeSessionEvaluationState(i);
    return state.hasAnswerEvaluations || state.hasValidScore;
  }).length;

  let periodDeltaText = "No completed mocks yet";
  if (completedInterviews.length > 0) {
    if (evaluatedQuestions.length === 0) {
      periodDeltaText = `0 evaluated Qs · Evaluation data pending`;
    } else {
      periodDeltaText = `${evaluatedQuestions.length} evaluated Q${
        evaluatedQuestions.length === 1 ? "" : "s"
      } · ${recent7Days} mock${recent7Days === 1 ? "" : "s"} this week`;
    }
  }

  return {
    completedInterviewsCount: completedInterviews.length,
    evaluatedInterviewsCount,
    evaluatedQuestionsCount: evaluatedQuestions.length,
    recent7DaysCount: recent7Days,
    previous7DaysCount: prev7Days,
    periodDelta,
    periodDeltaText,
    lastAnalyzedAt: lastCompletedAt || new Date().toISOString(),
    streakDays,
    weeklyPracticeMinutes,
  };
}

/**
 * Compute a deterministic fingerprint of the user's interview history + targetRole
 * so cached AI interpretations and action plans know when new interview data arrives.
 */
export function computeInsightDataHash(completedInterviews = [], targetRole = null) {
  const payload = JSON.stringify({
    targetRole: targetRole || null,
    count: completedInterviews.length,
    sessions: completedInterviews.slice(0, 25).map((i) => ({
      id: String(i._id),
      score: i.score,
      completedAt: i.completedAt,
      qCount: Array.isArray(i.questions) ? i.questions.length : 0,
    })),
  });
  return crypto.createHash("sha256").update(payload).digest("hex").slice(0, 24);
}

/**
 * Build deterministic Action Plan tasks grounded in the user's real weaknesses, target role gaps, and recent mistakes.
 */
export function buildDeterministicActionPlanTasks(
  skills = [],
  strengthsWeaknesses = {},
  targetRoleReadiness = {},
  completedInterviews = []
) {
  const tasks = [];
  const usedTopics = new Set();

  // 1. Tasks from top weaknesses (with direct evidence references)
  const weaknesses = strengthsWeaknesses?.weaknesses || [];
  for (const w of weaknesses.slice(0, 3)) {
    usedTopics.add(w.topic.toLowerCase());
    const priority = w.averageScore < 55 ? "HIGH" : w.averageScore < 70 ? "HIGH" : "MEDIUM";
    const ev = w.evidence;
    tasks.push({
      taskId: `task-weak-${w.topic.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      title: `Strengthen ${w.topic} Fundamentals & Edge-Case Handling`,
      topic: w.topic,
      reason: `${w.explanation}${ev ? ` (Referenced in "${ev.interviewTitle}", Q#${ev.questionNumber}: ${ev.score}%)` : ""}`,
      estimatedEffort: w.averageScore < 55 ? "45 mins · 2 focused sessions" : "30 mins · 1 targeted mock",
      priority,
      suggestedResource: `Practice ${w.topic} interview questions in Prepzo Mock Studio and review missed concepts in your session report.`,
      practiceTrack: mapTopicToTrack(w.topic),
      practiceRole: completedInterviews[0]?.role || "Software",
      evidenceRef: ev
        ? {
            referenceId: ev.referenceId,
            sessionId: ev.sessionId,
            interviewTitle: ev.interviewTitle,
            questionNumber: ev.questionNumber,
            score: ev.score,
            reportUrl: ev.reportUrl,
          }
        : null,
      source: "deterministic",
      completed: false,
      completedAt: null,
      createdAt: new Date(),
    });
  }

  // 2. Tasks from Target Role untested or below-target skills
  if (targetRoleReadiness?.configured) {
    for (const gap of (targetRoleReadiness.belowTargetAreas || []).slice(0, 2)) {
      if (usedTopics.has(gap.category.toLowerCase())) continue;
      usedTopics.add(gap.category.toLowerCase());
      tasks.push({
        taskId: `task-role-gap-${gap.category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        title: `Close ${targetRoleReadiness.targetRole} Gap in ${gap.category}`,
        topic: gap.category,
        reason: `Currently at ${gap.currentScore}% vs ${gap.targetScore}% target required for ${targetRoleReadiness.targetRole} (${gap.gap}% gap across ${gap.attempts} attempt${gap.attempts === 1 ? "" : "s"}).`,
        estimatedEffort: "40 mins · 1 role-specific mock",
        priority: gap.critical ? "HIGH" : "MEDIUM",
        suggestedResource: `Run a ${targetRoleReadiness.targetRole} mock focusing on ${gap.category} problem patterns.`,
        practiceTrack: mapTopicToTrack(gap.category),
        practiceRole: targetRoleReadiness.targetRole,
        evidenceRef: null,
        source: "deterministic",
        completed: false,
        completedAt: null,
        createdAt: new Date(),
      });
    }

    for (const untested of (targetRoleReadiness.untestedAreas || []).slice(0, 2)) {
      if (usedTopics.has(untested.category.toLowerCase())) continue;
      usedTopics.add(untested.category.toLowerCase());
      tasks.push({
        taskId: `task-role-untested-${untested.category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        title: `Complete Baseline Evaluation in ${untested.category}`,
        topic: untested.category,
        reason: `${untested.category} is required for ${targetRoleReadiness.targetRole} (target ${untested.targetScore}%) but has not been evaluated in your mock history yet.`,
        estimatedEffort: "25 mins · 1 baseline mock",
        priority: untested.critical ? "MEDIUM" : "LOW",
        suggestedResource: `Take a baseline ${untested.category} assessment so Prepzo can measure your readiness accurately.`,
        practiceTrack: mapTopicToTrack(untested.category),
        practiceRole: targetRoleReadiness.targetRole,
        evidenceRef: null,
        source: "deterministic",
        completed: false,
        completedAt: null,
        createdAt: new Date(),
      });
    }
  }

  // 3. If user has completed interviews but all attempted skills scored high, add an advanced mastery task
  if (tasks.length === 0 && skills.length > 0) {
    const lowestSkill = [...skills].sort((a, b) => a.score - b.score)[0];
    const strongestSkill = skills[0];
    if (lowestSkill) {
      const ev = lowestSkill.relatedQuestions?.[0];
      tasks.push({
        taskId: `task-advance-${lowestSkill.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        title: `Advance ${lowestSkill.name} Under Hard Difficulty Constraints`,
        topic: lowestSkill.name,
        reason: `${lowestSkill.name} is your lowest relative skill at ${lowestSkill.score}% across ${lowestSkill.attempts} evaluated question${lowestSkill.attempts === 1 ? "" : "s"}.`,
        estimatedEffort: "35 mins · 1 Hard mock",
        priority: "MEDIUM",
        suggestedResource: `Practice Hard-level ${lowestSkill.name} follow-up questions with strict time limits.`,
        practiceTrack: mapTopicToTrack(lowestSkill.name),
        practiceRole: completedInterviews[0]?.role || "Software",
        evidenceRef: ev
          ? {
              referenceId: ev.referenceId,
              sessionId: ev.sessionId,
              interviewTitle: ev.interviewTitle,
              questionNumber: ev.questionNumber,
              score: ev.score,
              reportUrl: ev.reportUrl,
            }
          : null,
        source: "deterministic",
        completed: false,
        completedAt: null,
        createdAt: new Date(),
      });
    }
    if (strongestSkill && strongestSkill.name !== lowestSkill?.name) {
      tasks.push({
        taskId: `task-maintain-${strongestSkill.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        title: `Maintain High Consistency in ${strongestSkill.name}`,
        topic: strongestSkill.name,
        reason: `You average ${strongestSkill.score}% in ${strongestSkill.name}. Periodic mocks ensure retention and deeper trade-off fluency.`,
        estimatedEffort: "20 mins · 1 review session",
        priority: "LOW",
        suggestedResource: `Review architectural trade-offs and time/space complexity explanations for ${strongestSkill.name}.`,
        practiceTrack: mapTopicToTrack(strongestSkill.name),
        practiceRole: completedInterviews[0]?.role || "Software",
        evidenceRef: null,
        source: "deterministic",
        completed: false,
        completedAt: null,
        createdAt: new Date(),
      });
    }
  }

  return tasks.slice(0, 6);
}

function mapTopicToTrack(topic = "") {
  const t = String(topic).toLowerCase();
  if (t.includes("system design")) return "System Design";
  if (t.includes("behavior") || t.includes("hr")) return "Behavioral";
  if (t.includes("dbms") || t.includes("operating") || t.includes("network") || t.includes("oop")) {
    return "CS Fundamentals";
  }
  return "DSA";
}

/**
 * Helper to select the best configured AI provider & model when available.
 */
export function resolveConfiguredAIProvider(preferredProvider, preferredModel) {
  const statusListOrMap = providerStatusGetter();
  const normalizedList = Array.isArray(statusListOrMap)
    ? statusListOrMap.map((p) => ({
        id: p.id,
        configured: Boolean(p.isConfigured ?? p.configured),
        models: p.models || SUPPORTED_PROVIDERS[p.id]?.models || [],
      }))
    : Object.entries(statusListOrMap || {}).map(([id, info]) => ({
        id,
        configured: Boolean(info?.isConfigured ?? info?.configured),
        models: info?.models || SUPPORTED_PROVIDERS[id]?.models || [],
      }));

  if (preferredProvider) {
    const found = normalizedList.find((p) => p.id === preferredProvider && p.configured);
    if (found) {
      const modelId =
        preferredModel && found.models.some((m) => m.id === preferredModel)
          ? preferredModel
          : found.models[0]?.id || SUPPORTED_PROVIDERS[found.id]?.defaultModel;
      return { providerId: found.id, modelId };
    }
  }

  const firstConfigured = normalizedList.find((p) => p.configured);
  if (firstConfigured) {
    const modelId =
      firstConfigured.models[0]?.id ||
      SUPPORTED_PROVIDERS[firstConfigured.id]?.defaultModel;
    return { providerId: firstConfigured.id, modelId };
  }

  return null;
}

/**
 * Execute an LLM call with a strict timeout and JSON validation.
 */
async function callAIWithTimeout({ providerId, modelId, messages, timeoutMs = 8500 }) {
  let timeoutHandle;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutHandle = setTimeout(() => {
      const err = new Error("AI provider request timed out");
      err.statusCode = 504;
      err.code = "AI_TIMEOUT";
      reject(err);
    }, timeoutMs);
  });

  try {
    const response = await Promise.race([
      aiRunner({ providerId, modelId, messages }),
      timeoutPromise,
    ]);
    clearTimeout(timeoutHandle);
    return response;
  } catch (err) {
    clearTimeout(timeoutHandle);
    throw err;
  }
}

/**
 * Build deterministic narrative explanation for the Readiness Card (Phase 8).
 * Always grounded in real computed metrics.
 */
export function buildDeterministicReadinessNarrative(
  readinessIndex,
  strongestArea,
  topPriority,
  targetRoleReadiness
) {
  if (!readinessIndex || readinessIndex.status === "insufficient_data") {
    return {
      readinessNarrative:
        "Complete your first mock interview to unlock a multi-dimensional readiness breakdown across technical accuracy, problem-solving, coding, and communication.",
      strengthsSummary: "No evaluated strengths recorded yet.",
      weaknessesSummary: "No evaluated preparation gaps recorded yet.",
      mentorTip: "Start with a baseline Software or DSA mock interview so Prepzo can benchmark your current performance.",
      source: "deterministic",
      aiStatus: "insufficient_data",
    };
  }

  if (readinessIndex.status === "insufficient_evaluation_data") {
    const count = readinessIndex.interviewsAnalyzed || 1;
    return {
      readinessNarrative: `You have completed ${count} mock interview${count === 1 ? "" : "s"}, but no question-level answer evaluations were recorded. Submit answered questions in your next mock interview to compute your Readiness Index.`,
      strengthsSummary: "Awaiting question-level answer evaluations to verify your strongest areas.",
      weaknessesSummary: "Awaiting question-level answer evaluations to surface recurring topic gaps.",
      mentorTip: "Submit full responses to interview questions so Prepzo can evaluate technical accuracy, problem-solving, and communication.",
      source: "deterministic",
      aiStatus: "insufficient_evaluation_data",
    };
  }

  const strongText =
    strongestArea?.status === "measured"
      ? `Your strongest verified area is ${strongestArea.name} (${strongestArea.averageScore}% across ${strongestArea.evaluatedQuestions} evaluated question${strongestArea.evaluatedQuestions === 1 ? "" : "s"}).`
      : "Your skill baseline is still forming across initial sessions.";

  const priorityText =
    topPriority?.status === "measured"
      ? `Your highest-impact improvement area is ${topPriority.topic} (${topPriority.score}% avg).`
      : "";

  const missingNote =
    readinessIndex.missingDimensions?.length > 0
      ? ` Unassessed dimensions (${readinessIndex.missingDimensions.slice(0, 2).join(", ")}) are excluded from equal weighting until evaluated.`
      : "";

  const roleNote =
    targetRoleReadiness?.configured && targetRoleReadiness.roleReadinessScore !== null
      ? ` For your ${targetRoleReadiness.targetRole} target, role-specific readiness is ${targetRoleReadiness.roleReadinessScore}%.`
      : "";

  return {
    readinessNarrative: `Based on ${readinessIndex.interviewsAnalyzed} completed interview${readinessIndex.interviewsAnalyzed === 1 ? "" : "s"} (${readinessIndex.questionsAnalyzed} evaluated question${readinessIndex.questionsAnalyzed === 1 ? "" : "s"}), your readiness index is ${readinessIndex.score}% (${readinessIndex.category}). ${strongText} ${priorityText}${roleNote}${missingNote}`.trim(),
    strengthsSummary: strongText,
    weaknessesSummary: priorityText || "Continue completing mocks to surface deeper topic patterns.",
    mentorTip:
      topPriority?.status === "measured"
        ? `Prioritize a focused mock on ${topPriority.topic} to raise your overall readiness index fastest.`
        : "Complete at least 3 mocks across Technical, Coding, and System Design to increase readiness confidence.",
    source: "deterministic",
    aiStatus: "deterministic_baseline",
  };
}

/**
 * Get or create the persisted AIInsightState document for a user, keeping Action Plan in sync.
 */
export async function getOrSyncUserInsightState(
  userId,
  completedInterviews,
  skills,
  strengthsWeaknesses,
  readinessIndex
) {
  let state = await AIInsightState.findOne({ userId });
  const userDoc = await User.findById(userId).select("targetRole readinessGoals name email").lean();

  if (!state) {
    state = await AIInsightState.create({
      userId,
      targetRole: userDoc?.targetRole || null,
      goals: {
        targetReadinessScore: userDoc?.readinessGoals?.targetReadinessScore || 80,
        targetRole: userDoc?.targetRole || null,
        targetDate: userDoc?.readinessGoals?.targetDate || null,
        weeklyMockGoal: userDoc?.readinessGoals?.weeklyMockGoal || 3,
        weeklyPracticeMinutesGoal: userDoc?.readinessGoals?.weeklyPracticeMinutesGoal || 90,
      },
      actionPlan: [],
    });
  }

  const effectiveTargetRole = state.targetRole || userDoc?.targetRole || null;
  const targetRoleReadiness = computeTargetRoleReadiness(
    effectiveTargetRole,
    skills,
    readinessIndex
  );
  const currentHash = computeInsightDataHash(completedInterviews, effectiveTargetRole);

  let stateNeedsSave = false;

  // Invalidate stale cached AI interpretation if interview data changed
  if (
    state.cachedAiInterpretation &&
    state.cachedAiInterpretation.dataHash &&
    state.cachedAiInterpretation.dataHash !== currentHash
  ) {
    state.cachedAiInterpretation.status = "idle";
    stateNeedsSave = true;
  }

  // Generate or refresh action plan if empty, or if data hash changed and no tasks have been marked completed
  const hasCompletedActionTask =
    Array.isArray(state.actionPlan) && state.actionPlan.some((t) => Boolean(t.completed));
  const shouldGenerateActionPlan =
    (completedInterviews.length > 0 || effectiveTargetRole) &&
    (state.actionPlan.length === 0 ||
      (state.actionPlanDataHash !== currentHash && !hasCompletedActionTask));

  if (shouldGenerateActionPlan) {
    const generatedTasks = buildDeterministicActionPlanTasks(
      skills,
      strengthsWeaknesses,
      targetRoleReadiness,
      completedInterviews
    );
    state.actionPlan = generatedTasks;
    state.actionPlanDataHash = currentHash;
    state.actionPlanGeneratedAt = new Date();
    stateNeedsSave = true;
  }

  if (stateNeedsSave) {
    await state.save();
  }

  return {
    state,
    targetRole: effectiveTargetRole,
    targetRoleReadiness,
    dataHash: currentHash,
    hasNewDataSinceActionPlan:
      Boolean(state.actionPlanDataHash) && state.actionPlanDataHash !== currentHash,
  };
}

/**
 * PHASE 16 — READINESS GOALS & PROGRESS TRACKING
 */
export function computeGoalsProgress(state, readinessIndex, mocksSummary) {
  const goals = state?.goals || {
    targetReadinessScore: 80,
    targetRole: state?.targetRole || null,
    targetDate: null,
    weeklyMockGoal: 3,
    weeklyPracticeMinutesGoal: 90,
  };

  const actionPlan = Array.isArray(state?.actionPlan) ? state.actionPlan : [];
  const completedTasksCount = actionPlan.filter((t) => t.completed).length;
  const totalTasksCount = actionPlan.length;
  const actionPlanCompletionPct =
    totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

  const currentReadiness = readinessIndex?.score ?? 0;
  const targetScore = goals.targetReadinessScore || 80;
  const readinessGap = readinessIndex?.score !== null ? Math.max(0, targetScore - currentReadiness) : null;
  const readinessProgressPct =
    readinessIndex?.score !== null
      ? Math.min(100, Math.round((currentReadiness / targetScore) * 100))
      : 0;

  const weeklyMocksCompleted = mocksSummary?.recent7DaysCount || 0;
  const weeklyMockGoal = goals.weeklyMockGoal || 3;
  const weeklyMockProgressPct = Math.min(
    100,
    Math.round((weeklyMocksCompleted / weeklyMockGoal) * 100)
  );

  const weeklyMinutesCompleted = mocksSummary?.weeklyPracticeMinutes || 0;
  const weeklyMinutesGoal = goals.weeklyPracticeMinutesGoal || 90;
  const weeklyMinutesProgressPct = Math.min(
    100,
    Math.round((weeklyMinutesCompleted / weeklyMinutesGoal) * 100)
  );

  return {
    targetReadinessScore: targetScore,
    currentReadinessScore: readinessIndex?.score ?? null,
    readinessGap,
    readinessProgressPct,
    targetRole: goals.targetRole || state?.targetRole || null,
    targetDate: goals.targetDate || null,
    weeklyMockGoal,
    weeklyMocksCompleted,
    weeklyMockProgressPct,
    weeklyPracticeMinutesGoal: weeklyMinutesGoal,
    weeklyMinutesCompleted,
    weeklyMinutesProgressPct,
    completedTasksCount,
    totalTasksCount,
    actionPlanCompletionPct,
  };
}

/**
 * Master function to assemble the full AI Insights Overview payload for an authenticated user.
 */
export async function buildCompleteAIInsights(userId, options = {}) {
  const completedInterviews = await fetchCompletedUserInterviews(userId);
  const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);

  const readinessIndex = computeReadinessIndex(completedInterviews, evaluatedQuestions);
  const mocksSummary = computeMocksAnalyzedSummary(completedInterviews, evaluatedQuestions);
  const skills = computeSkillBreakdown(evaluatedQuestions);
  const strongestArea = computeStrongestArea(skills, completedInterviews);
  const strengthsWeaknesses = computeStrengthsAndWeaknesses(skills, evaluatedQuestions);

  logCanonicalDiagnostics("AIInsights", userId, {
    completedSessions: completedInterviews.length,
    evaluatedSessions: mocksSummary.evaluatedInterviewsCount,
    evaluatedQuestions: evaluatedQuestions.length,
  });

  const {
    state,
    targetRole,
    targetRoleReadiness,
    dataHash,
    hasNewDataSinceActionPlan,
  } = await getOrSyncUserInsightState(
    userId,
    completedInterviews,
    skills,
    strengthsWeaknesses,
    readinessIndex
  );

  const topPriority = computeTopPriority(skills, targetRole);
  const performanceTrend = computePerformanceTrend(completedInterviews, {
    limit: options.trendLimit || 10,
    track: options.trendTrack || "All Tracks",
  });

  const deterministicNarrative = buildDeterministicReadinessNarrative(
    readinessIndex,
    strongestArea,
    topPriority,
    targetRoleReadiness
  );

  // Check if cached AI interpretation matches current dataHash
  let aiInterpretation = {
    status: "deterministic_only",
    provider: null,
    model: null,
    generatedAt: null,
    ...deterministicNarrative,
  };

  if (
    state.cachedAiInterpretation &&
    state.cachedAiInterpretation.dataHash === dataHash &&
    state.cachedAiInterpretation.status === "ready" &&
    state.cachedAiInterpretation.readinessNarrative
  ) {
    aiInterpretation = {
      status: "ai_cached",
      source: "ai",
      provider: state.cachedAiInterpretation.provider,
      model: state.cachedAiInterpretation.model,
      generatedAt: state.cachedAiInterpretation.generatedAt,
      readinessNarrative: state.cachedAiInterpretation.readinessNarrative,
      strengthsSummary:
        state.cachedAiInterpretation.strengthsSummary || deterministicNarrative.strengthsSummary,
      weaknessesSummary:
        state.cachedAiInterpretation.weaknessesSummary || deterministicNarrative.weaknessesSummary,
      mentorTip: state.cachedAiInterpretation.mentorTip || deterministicNarrative.mentorTip,
    };
  } else if (options.refreshAiNarrative && completedInterviews.length > 0) {
    const providerChoice = resolveConfiguredAIProvider(options.provider, options.model);
    if (providerChoice) {
      try {
        const promptMessages = [
          {
            role: "system",
            content:
              "You are Prepzo's AI Interview Analyst. Return ONLY valid JSON with keys: readinessNarrative (string, max 280 chars), strengthsSummary (string, max 180 chars), weaknessesSummary (string, max 180 chars), mentorTip (string, max 180 chars). Base every statement strictly on the provided metrics. Never invent scores or interviews.",
          },
          {
            role: "user",
            content: JSON.stringify({
              readinessScore: readinessIndex.score,
              interviewsAnalyzed: readinessIndex.interviewsAnalyzed,
              questionsAnalyzed: readinessIndex.questionsAnalyzed,
              strongestArea: strongestArea.name,
              strongestScore: strongestArea.averageScore,
              topPriority: topPriority.topic,
              topPriorityScore: topPriority.score,
              targetRole,
            }),
          },
        ];

        const rawText = await callAIWithTimeout({
          providerId: providerChoice.providerId,
          modelId: providerChoice.modelId,
          messages: promptMessages,
        });
        const parsed = parseLLMJson(rawText);
        if (
          parsed &&
          typeof parsed.readinessNarrative === "string" &&
          parsed.readinessNarrative.trim().length > 10
        ) {
          state.cachedAiInterpretation = {
            dataHash,
            generatedAt: new Date(),
            provider: providerChoice.providerId,
            model: providerChoice.modelId,
            status: "ready",
            readinessNarrative: parsed.readinessNarrative.trim(),
            strengthsSummary: String(parsed.strengthsSummary || deterministicNarrative.strengthsSummary).trim(),
            weaknessesSummary: String(parsed.weaknessesSummary || deterministicNarrative.weaknessesSummary).trim(),
            mentorTip: String(parsed.mentorTip || deterministicNarrative.mentorTip).trim(),
          };
          await state.save();

          aiInterpretation = {
            status: "ai_live",
            source: "ai",
            provider: providerChoice.providerId,
            model: providerChoice.modelId,
            generatedAt: state.cachedAiInterpretation.generatedAt,
            readinessNarrative: state.cachedAiInterpretation.readinessNarrative,
            strengthsSummary: state.cachedAiInterpretation.strengthsSummary,
            weaknessesSummary: state.cachedAiInterpretation.weaknessesSummary,
            mentorTip: state.cachedAiInterpretation.mentorTip,
          };
        }
      } catch (_err) {
        // Fallback cleanly to deterministic narrative without failing the request
        aiInterpretation.status = "ai_fallback_to_deterministic";
      }
    } else {
      aiInterpretation.status = "ai_provider_unconfigured";
    }
  }

  const goalsProgress = computeGoalsProgress(state, readinessIndex, mocksSummary);
  const providerConfig = providerStatusGetter();
  const providerList = Array.isArray(providerConfig)
    ? providerConfig
    : Object.entries(providerConfig || {}).map(([id, info]) => ({
        id,
        isConfigured: Boolean(info?.isConfigured ?? info?.configured),
      }));
  const anyAiConfigured = providerList.some((p) => Boolean(p.isConfigured ?? p.configured));

  return {
    hasData: completedInterviews.length > 0,
    lastUpdatedAt: mocksSummary.lastAnalyzedAt,
    dataHash,
    aiProviderStatus: {
      configured: anyAiConfigured,
      providers: providerConfig,
    },
    summaryCards: {
      readinessIndex: {
        score: readinessIndex.score,
        displayValue: readinessIndex.score !== null ? `${readinessIndex.score}%` : "N/A",
        subtext: readinessIndex.deltaText,
        status: readinessIndex.status,
        category: readinessIndex.category,
        confidenceLevel: readinessIndex.confidenceLevel,
      },
      mocksAnalyzed: {
        count: mocksSummary.completedInterviewsCount,
        displayValue: String(mocksSummary.completedInterviewsCount),
        evaluatedQuestionsCount: mocksSummary.evaluatedQuestionsCount,
        periodDelta: mocksSummary.periodDelta,
        subtext: mocksSummary.periodDeltaText,
        lastAnalyzedAt: mocksSummary.lastAnalyzedAt,
        streakDays: mocksSummary.streakDays,
      },
      strongestArea: {
        name: strongestArea.name,
        averageScore: strongestArea.averageScore,
        evaluatedQuestions: strongestArea.evaluatedQuestions,
        interviewCount: strongestArea.interviewCount,
        trend: strongestArea.trend,
        subtext: strongestArea.subtext,
        status: strongestArea.status,
        evidence: strongestArea.evidence,
      },
      topPriority: {
        topic: topPriority.topic,
        score: topPriority.score,
        attempts: topPriority.attempts,
        mistakeCount: topPriority.mistakeCount,
        reason: topPriority.reason,
        subtext: topPriority.subtext,
        status: topPriority.status,
        evidence: topPriority.evidence,
      },
    },
    readiness: {
      ...readinessIndex,
      narrative: aiInterpretation,
    },
    strengthsWeaknesses,
    skills,
    performanceTrend,
    targetRoleReadiness,
    goalsProgress,
    actionPlan: {
      tasks: state.actionPlan,
      generatedAt: state.actionPlanGeneratedAt,
      hasNewDataSinceGenerated: hasNewDataSinceActionPlan,
      completedCount: state.actionPlan.filter((t) => t.completed).length,
      pendingCount: state.actionPlan.filter((t) => !t.completed).length,
      totalCount: state.actionPlan.length,
    },
    mentorHistory: (state.mentorHistory || []).slice(-10).reverse(),
  };
}

/**
 * PHASE 12 — REGENERATE ACTION PLAN (explicitly requested by user or when new data arrives)
 * Preserves completed status of matching taskIds unless `resetCompleted` is true, and optionally enriches via AI provider.
 */
export async function regenerateUserActionPlan(userId, options = {}) {
  const completedInterviews = await fetchCompletedUserInterviews(userId);
  const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);
  const readinessIndex = computeReadinessIndex(completedInterviews, evaluatedQuestions);
  const skills = computeSkillBreakdown(evaluatedQuestions);
  const strengthsWeaknesses = computeStrengthsAndWeaknesses(skills, evaluatedQuestions);

  const { state, targetRole, targetRoleReadiness, dataHash } =
    await getOrSyncUserInsightState(
      userId,
      completedInterviews,
      skills,
      strengthsWeaknesses,
      readinessIndex
    );

  const deterministicTasks = buildDeterministicActionPlanTasks(
    skills,
    strengthsWeaknesses,
    targetRoleReadiness,
    completedInterviews
  );

  let finalTasks = deterministicTasks;
  let aiStatus = "deterministic";

  const providerChoice = resolveConfiguredAIProvider(options.provider, options.model);
  if (providerChoice && (completedInterviews.length > 0 || targetRole)) {
    try {
      const messages = [
        {
          role: "system",
          content:
            'You are Prepzo AI Interview Coach. Generate a JSON object with a "tasks" array of 3 to 5 personalized interview preparation tasks based strictly on the user\'s evaluated weaknesses and target role gaps. Each item MUST have: "title" (string), "topic" (string), "reason" (string citing their actual score/attempts), "estimatedEffort" (string, e.g. "35 mins · 1 mock"), "priority" ("HIGH" | "MEDIUM" | "LOW"), "suggestedResource" (string), "practiceTrack" ("DSA" | "System Design" | "CS Fundamentals" | "Behavioral"). Return ONLY valid JSON.',
        },
        {
          role: "user",
          content: JSON.stringify({
            targetRole,
            readinessScore: readinessIndex.score,
            weaknesses: strengthsWeaknesses.weaknesses.map((w) => ({
              topic: w.topic,
              averageScore: w.averageScore,
              attempts: w.attempts,
              explanation: w.explanation,
            })),
            roleGaps: targetRoleReadiness.belowTargetAreas,
            untestedRoleSkills: targetRoleReadiness.untestedAreas,
          }),
        },
      ];

      const rawText = await callAIWithTimeout({
        providerId: providerChoice.providerId,
        modelId: providerChoice.modelId,
        messages,
      });
      let parsed = null;
      try {
        parsed = parseLLMJson(rawText);
      } catch (_parseErr) {
        parsed = null;
        aiStatus = "malformed_ai_fallback_to_deterministic";
      }
      if (parsed && Array.isArray(parsed.tasks) && parsed.tasks.length > 0) {
        const validatedAiTasks = parsed.tasks
          .filter(
            (t) =>
              t &&
              typeof t.title === "string" &&
              t.title.trim() &&
              typeof t.topic === "string" &&
              t.topic.trim() &&
              typeof t.reason === "string" &&
              t.reason.trim()
          )
          .slice(0, 6)
          .map((t, idx) => {
            const matchedWeakness = strengthsWeaknesses.weaknesses.find(
              (w) => w.topic.toLowerCase() === t.topic.trim().toLowerCase()
            );
            const ev = matchedWeakness?.evidence || deterministicTasks[idx]?.evidenceRef || null;
            const prio = ["HIGH", "MEDIUM", "LOW"].includes(String(t.priority).toUpperCase())
              ? String(t.priority).toUpperCase()
              : "MEDIUM";
            return {
              taskId: `task-ai-${idx + 1}-${t.topic.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
              title: t.title.trim().slice(0, 200),
              topic: t.topic.trim().slice(0, 90),
              reason: t.reason.trim().slice(0, 550),
              estimatedEffort: String(t.estimatedEffort || "30 mins · 1 targeted mock").trim().slice(0, 75),
              priority: prio,
              suggestedResource: String(
                t.suggestedResource || `Practice ${t.topic.trim()} in Prepzo Mock Studio.`
              )
                .trim()
                .slice(0, 280),
              practiceTrack: mapTopicToTrack(t.practiceTrack || t.topic),
              practiceRole: targetRole || completedInterviews[0]?.role || "Software",
              evidenceRef: ev
                ? {
                    referenceId: ev.referenceId,
                    sessionId: ev.sessionId,
                    interviewTitle: ev.interviewTitle,
                    questionNumber: ev.questionNumber,
                    score: ev.score,
                    reportUrl: ev.reportUrl,
                  }
                : null,
              source: "ai",
              completed: false,
              completedAt: null,
              createdAt: new Date(),
            };
          });

        if (validatedAiTasks.length > 0) {
          finalTasks = validatedAiTasks;
          aiStatus = "ai_generated";
        }
      } else {
        aiStatus = "malformed_ai_fallback_to_deterministic";
      }
    } catch (err) {
      aiStatus = err.code === "AI_TIMEOUT" ? "timeout_fallback_to_deterministic" : "error_fallback_to_deterministic";
    }
  }

  state.actionPlan = finalTasks;
  state.actionPlanDataHash = dataHash;
  state.actionPlanGeneratedAt = new Date();
  await state.save();

  return {
    tasks: state.actionPlan,
    generatedAt: state.actionPlanGeneratedAt,
    aiStatus,
    completedCount: state.actionPlan.filter((t) => t.completed).length,
    pendingCount: state.actionPlan.filter((t) => !t.completed).length,
    totalCount: state.actionPlan.length,
  };
}

/**
 * PHASE 13 — PERSONAL AI INTERVIEW MENTOR
 * Answers personalized preparation questions using the user's real MongoDB interview history.
 * If AI provider is configured, generates an AI-grounded response; if unconfigured or requested with `requireAiProvider`,
 * returns a structured grounded response or clear provider status.
 */
export async function askPersonalAIMentor(userId, questionText, options = {}) {
  const cleanQuestion = String(questionText || "").trim();
  if (!cleanQuestion) {
    const err = new Error("Question is required");
    err.statusCode = 400;
    throw err;
  }
  if (cleanQuestion.length > 1000) {
    const err = new Error("Question must not exceed 1000 characters");
    err.statusCode = 400;
    throw err;
  }

  const completedInterviews = await fetchCompletedUserInterviews(userId);
  const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);
  const readinessIndex = computeReadinessIndex(completedInterviews, evaluatedQuestions);
  const skills = computeSkillBreakdown(evaluatedQuestions);
  const strongestArea = computeStrongestArea(skills, completedInterviews);
  const strengthsWeaknesses = computeStrengthsAndWeaknesses(skills, evaluatedQuestions);

  const { state, targetRole, targetRoleReadiness } = await getOrSyncUserInsightState(
    userId,
    completedInterviews,
    skills,
    strengthsWeaknesses,
    readinessIndex
  );
  const topPriority = computeTopPriority(skills, targetRole);

  // Collect relevant interview references to cite in the answer
  const references = [];
  for (const w of strengthsWeaknesses.weaknesses.slice(0, 2)) {
    if (w.evidence) references.push(w.evidence);
  }
  for (const s of strengthsWeaknesses.strengths.slice(0, 2)) {
    if (s.evidence && !references.some((r) => r.referenceId === s.evidence.referenceId)) {
      references.push(s.evidence);
    }
  }
  if (references.length === 0 && evaluatedQuestions.length > 0) {
    const q = evaluatedQuestions[0];
    references.push({
      referenceId: q.referenceId,
      sessionId: q.sessionId,
      interviewTitle: q.interviewTitle,
      questionNumber: q.questionNumber,
      score: q.score,
      reportUrl: q.reportUrl,
    });
  }

  const providerChoice = resolveConfiguredAIProvider(options.provider, options.model);

  // Build a deterministic data-grounded answer so we always have exact verified facts
  const deterministicAnswer = buildGroundedMentorResponse(
    cleanQuestion,
    completedInterviews,
    evaluatedQuestions,
    readinessIndex,
    skills,
    strongestArea,
    topPriority,
    strengthsWeaknesses,
    targetRoleReadiness
  );

  if (!providerChoice) {
    // Save to mentor history as deterministic_fallback and return with clear provider status
    const record = {
      question: cleanQuestion,
      answer: deterministicAnswer,
      source: "deterministic_fallback",
      provider: null,
      model: null,
      references: references.slice(0, 4),
      createdAt: new Date(),
    };
    state.mentorHistory = [...(state.mentorHistory || []).slice(-19), record];
    await state.save();

    return {
      question: cleanQuestion,
      answer: deterministicAnswer,
      source: "deterministic_fallback",
      aiConfigured: false,
      aiNotice:
        "No external LLM API key is currently configured on the server; this response was generated directly from your verified MongoDB interview evaluation records.",
      references: references.slice(0, 4),
      createdAt: record.createdAt,
    };
  }

  try {
    const contextPayload = {
      completedInterviewsCount: completedInterviews.length,
      evaluatedQuestionsCount: evaluatedQuestions.length,
      readinessScore: readinessIndex.score,
      readinessCategory: readinessIndex.category,
      targetRole: targetRole || "Not selected",
      roleReadinessScore: targetRoleReadiness?.roleReadinessScore ?? null,
      strongestArea: strongestArea.name,
      strongestAreaScore: strongestArea.averageScore,
      topPriority: topPriority.topic,
      topPriorityReason: topPriority.reason,
      skills: skills.slice(0, 8).map((s) => ({
        name: s.name,
        score: s.score,
        attempts: s.attempts,
        trend: s.trend,
        commonMistakes: s.commonMistakes.map((m) => m.text),
      })),
      recentInterviews: completedInterviews.slice(0, 5).map((i) => ({
        sessionId: String(i._id),
        title: i.title,
        track: i.track,
        role: i.role,
        score: i.score,
        completedAt: i.completedAt,
      })),
    };

    const messages = [
      {
        role: "system",
        content:
          "You are Prepzo's Personal AI Interview Mentor. Answer the candidate's question using ONLY their actual interview data provided in the context JSON. Cite specific scores, topics, attempt counts, and interview titles from the context. If the candidate has insufficient data for a requested topic, state that clearly. Keep your response concise, structured, and actionable (120-250 words).",
      },
      {
        role: "user",
        content: `Candidate Performance Context:\n${JSON.stringify(contextPayload)}\n\nCandidate Question: ${cleanQuestion}`,
      },
    ];

    const aiText = await callAIWithTimeout({
      providerId: providerChoice.providerId,
      modelId: providerChoice.modelId,
      messages,
      timeoutMs: 10000,
    });

    const finalAnswer = String(aiText || "").trim() || deterministicAnswer;
    const record = {
      question: cleanQuestion,
      answer: finalAnswer,
      source: "ai",
      provider: providerChoice.providerId,
      model: providerChoice.modelId,
      references: references.slice(0, 4),
      createdAt: new Date(),
    };
    state.mentorHistory = [...(state.mentorHistory || []).slice(-19), record];
    await state.save();

    return {
      question: cleanQuestion,
      answer: finalAnswer,
      source: "ai",
      aiConfigured: true,
      provider: providerChoice.providerId,
      model: providerChoice.modelId,
      references: references.slice(0, 4),
      createdAt: record.createdAt,
    };
  } catch (err) {
    // Graceful fallback if provider times out or errors
    const record = {
      question: cleanQuestion,
      answer: deterministicAnswer,
      source: "deterministic_fallback",
      provider: providerChoice.providerId,
      model: providerChoice.modelId,
      references: references.slice(0, 4),
      createdAt: new Date(),
    };
    state.mentorHistory = [...(state.mentorHistory || []).slice(-19), record];
    await state.save();

    return {
      question: cleanQuestion,
      answer: deterministicAnswer,
      source: "deterministic_fallback",
      aiConfigured: true,
      aiNotice:
        err.code === "AI_TIMEOUT"
          ? "AI provider timed out; showing deterministic analysis from your verified interview records."
          : "AI provider was temporarily unavailable; showing deterministic analysis from your verified interview records.",
      references: references.slice(0, 4),
      createdAt: record.createdAt,
    };
  }
}

function buildGroundedMentorResponse(
  question,
  completedInterviews,
  evaluatedQuestions,
  readinessIndex,
  skills,
  strongestArea,
  topPriority,
  strengthsWeaknesses,
  targetRoleReadiness
) {
  if (completedInterviews.length === 0) {
    return "You have not completed any mock interviews yet, so I cannot analyze your historical scores or topic gaps. Start by completing 1–2 mock interviews in your target track (e.g., DSA or Software Engineering) so Prepzo can evaluate your answers and build your personalized readiness profile.";
  }

  const qLower = question.toLowerCase();

  // Compare latest interviews
  if (qLower.includes("compare") || qLower.includes("latest") || qLower.includes("recent")) {
    const latest = completedInterviews.slice(0, 3);
    const lines = latest.map(
      (m, idx) =>
        `${idx + 1}. "${m.title}" (${m.track || m.role}) — Score: ${m.score ?? "N/A"}% (${Array.isArray(m.questions) ? m.questions.length : 0} questions)`
    );
    return `Here is the comparison of your ${latest.length} most recent completed mock interview${latest.length === 1 ? "" : "s"}:\n${lines.join("\n")}\n\nYour overall Readiness Index across ${completedInterviews.length} completed mock${completedInterviews.length === 1 ? "" : "s"} is ${readinessIndex.score}% (${readinessIndex.deltaText}). ${topPriority.status === "measured" ? `Your primary focus for the next session should be ${topPriority.topic} (${topPriority.reason}).` : ""}`;
  }

  // Three biggest weaknesses
  if (qLower.includes("weakness") || qLower.includes("low") || qLower.includes("struggl") || qLower.includes("mistake")) {
    const weakList = strengthsWeaknesses.weaknesses.slice(0, 3);
    if (weakList.length === 0) {
      return `Across your ${completedInterviews.length} completed mock${completedInterviews.length === 1 ? "" : "s"} (${evaluatedQuestions.length} evaluated questions), none of your attempted topics fell into the critical weakness band. Your lowest relative skill is ${skills[skills.length - 1]?.name || "N/A"} (${skills[skills.length - 1]?.score ?? "N/A"}%).`;
    }
    const bullets = weakList.map(
      (w, i) => `${i + 1}. ${w.topic} (${w.averageScore}% avg across ${w.attempts} attempt${w.attempts === 1 ? "" : "s"}): ${w.explanation}`
    );
    return `Based on your ${evaluatedQuestions.length} evaluated interview answers, here are your top priority weaknesses:\n${bullets.join("\n")}\n\nRecommended next step: Practice a targeted mock in ${topPriority.topic} and review the linked question reports.`;
  }

  // Next 7 days / practice plan
  if (qLower.includes("next 7 days") || qLower.includes("practice") || qLower.includes("plan") || qLower.includes("improve")) {
    return `For the next 7 days, focus on raising your ${readinessIndex.score}% Readiness Index by targeting your highest-priority gap first:\n1. Days 1–3: Complete 2 focused sessions on ${topPriority.topic} (currently ${topPriority.score ?? "N/A"}% avg — ${topPriority.reason}).\n2. Days 4–5: Review question-level feedback from your recent mocks and re-solve questions where you scored below 70%.\n3. Days 6–7: Maintain your strength in ${strongestArea.name} (${strongestArea.averageScore ?? "N/A"}% avg) with a timed mixed-topic mock.`;
  }

  // Ready for role / backend / SDE
  if (qLower.includes("ready") || qLower.includes("role") || qLower.includes("backend") || qLower.includes("sde") || qLower.includes("frontend")) {
    const roleInfo = targetRoleReadiness?.configured
      ? `For your selected target role (${targetRoleReadiness.targetRole}), your role readiness is ${targetRoleReadiness.roleReadinessScore ?? "N/A"}% (${targetRoleReadiness.coverageCount} of ${targetRoleReadiness.totalRequiredCount} required skill areas evaluated).`
      : `Your overall Interview Readiness Index is ${readinessIndex.score}% (${readinessIndex.category}).`;
    return `${roleInfo} Strongest verified skill: ${strongestArea.name} (${strongestArea.averageScore ?? "N/A"}% avg). Top priority gap: ${topPriority.topic} (${topPriority.reason}).`;
  }

  // Default comprehensive mentor summary
  return `Across ${completedInterviews.length} completed interview${completedInterviews.length === 1 ? "" : "s"} (${evaluatedQuestions.length} evaluated questions), your Readiness Index is ${readinessIndex.score}% (${readinessIndex.category}, ${readinessIndex.deltaText}). Your strongest verified area is ${strongestArea.name} (${strongestArea.averageScore ?? "N/A"}% avg), and your top priority to improve next is ${topPriority.topic} (${topPriority.reason}).`;
}

/**
 * PHASE 15 — RESOLVE SPECIFIC EVIDENCE REFERENCE BY ID
 * Reference format: "<sessionId>:q<questionNumber>" or "<sessionId>:session"
 */
export async function getEvidenceReferenceDetail(userId, referenceId) {
  const cleanRef = String(referenceId || "").trim();
  const [sessionId, qPart] = cleanRef.split(":");

  if (!sessionId || !/^[a-f\d]{24}$/i.test(sessionId)) {
    const err = new Error("Invalid evidence reference ID");
    err.statusCode = 400;
    throw err;
  }

  const interview = await Interview.findOne({
    _id: sessionId,
    userId,
  }).lean();

  if (!interview || !isCompletedSession(interview)) {
    const err = new Error("Evidence interview session not found");
    err.statusCode = 404;
    throw err;
  }

  let questionIndex = 0;
  if (qPart && qPart.startsWith("q")) {
    const parsedNum = Number.parseInt(qPart.slice(1), 10);
    if (Number.isFinite(parsedNum) && parsedNum >= 1) {
      questionIndex = parsedNum - 1;
    }
  }

  const q = Array.isArray(interview.questions) ? interview.questions[questionIndex] : null;
  const extracted = q ? extractQuestionEvaluation(q, interview, questionIndex) : null;

  return {
    referenceId: cleanRef,
    sessionId: String(interview._id),
    interviewTitle: interview.title,
    track: interview.track || interview.category || interview.role,
    role: interview.role,
    completedAt: interview.completedAt,
    sessionScore: interview.score,
    questionNumber: questionIndex + 1,
    questionText: extracted?.questionText || q?.questionText || interview.title,
    answerText: extracted?.answerText || q?.answerText || "",
    score: extracted?.score ?? interview.score,
    difficulty: extracted?.difficulty || q?.difficulty || "Medium",
    skills: extracted?.skills || interview.topics || [],
    mistakes: extracted?.mistakes || interview.evaluation?.mostImportantMistakes || [],
    strengths: extracted?.strengths || interview.evaluation?.strengths || [],
    feedback: extracted?.feedback || q?.feedback || interview.evaluation?.summary || "",
    reportUrl: `/mock-history/${interview._id}/report?question=${questionIndex + 1}`,
  };
}
