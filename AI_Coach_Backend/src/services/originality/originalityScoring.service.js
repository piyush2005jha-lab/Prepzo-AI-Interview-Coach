/**
 * Prepzo Unified Originality & Relevance Scoring Engine
 *
 * Centralizes server-side validation and score calculation for:
 * 1. Voice / Text Interview Answers (100-mark unified rubric with mandatory Relevance dimension)
 * 2. DSA Coding Submissions (Execution-grounded rubric + non-punitive originality review flags)
 *
 * SECURITY RULE:
 * Never blindly trust LLM-computed overallScore or client-submitted scores.
 * All criterion scores are clamped, validated, and summed on the backend.
 */

export const VOICE_RUBRIC_SPEC = {
  relevance: { maxScore: 20, label: "Direct Question Relevance" },
  technicalCorrectness: { maxScore: 30, label: "Technical Correctness" },
  conceptCoverage: { maxScore: 20, label: "Concept Coverage" },
  depth: { maxScore: 15, label: "Technical Depth" },
  clarity: { maxScore: 10, label: "Explanation Clarity" },
  logicalConsistency: { maxScore: 5, label: "Logical Consistency" },
};

export const VALID_RELEVANCE_STATUSES = [
  "relevant",
  "partially_relevant",
  "mostly_irrelevant",
  "irrelevant",
];

/**
 * Clamps a numeric value to an integer within [0, max].
 */
export function clampMarks(value, max) {
  if (typeof value !== "number" || Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(max, Math.round(value)));
}

/**
 * Validates and computes the final 100-mark voice/text answer score.
 *
 * Mandatory 100-mark breakdown:
 * - Relevance: 20 marks
 * - Technical correctness: 30 marks
 * - Concept coverage: 20 marks
 * - Depth: 15 marks
 * - Clarity: 10 marks
 * - Logical consistency: 5 marks
 *
 * Out-of-context & anti-gaming caps:
 * - Completely irrelevant ("irrelevant"): Maximum 0 marks total.
 * - Mostly irrelevant ("mostly_irrelevant"): Maximum 20 marks total.
 * - Partially relevant ("partially_relevant"): No automatic cap; marks awarded on relevant content.
 * - Keyword stuffing without explanation: Maximum 15 marks total.
 * - Prompt injection attempt with no valid technical answer: 0 marks total.
 */
export function calculateUnifiedVoiceScore(rawEvaluation = {}, options = {}) {
  const {
    isSkipped = false,
    isKeywordStuffing = false,
    promptInjectionDetected = false,
    hasValidContentDespiteInjection = false,
  } = options;

  if (isSkipped) {
    return {
      relevance: {
        score: 0,
        maxScore: 20,
        status: "irrelevant",
        isOutOfContext: true,
        reason: "Question was skipped or no answer was submitted.",
        supportingEvidence: [],
      },
      technicalCorrectness: {
        score: 0,
        maxScore: 30,
        reason: "No technical response provided.",
        supportingEvidence: [],
      },
      conceptCoverage: {
        score: 0,
        maxScore: 20,
        coveredConcepts: [],
        missingConcepts: Array.isArray(rawEvaluation?.conceptCoverage?.missingConcepts)
          ? rawEvaluation.conceptCoverage.missingConcepts
          : [],
      },
      depth: { score: 0, maxScore: 15 },
      explanationDepth: { score: 0, maxScore: 15 },
      clarity: { score: 0, maxScore: 10 },
      clarityAndStructure: { score: 0, maxScore: 10 },
      logicalConsistency: { score: 0, maxScore: 5 },
      rawSumScore: 0,
      overallScore: 0,
      capApplied: "skipped_zero_cap",
      isOutOfContext: true,
      outOfContextMessage: "Your response did not directly address the interview question.",
      feedbackMessage: "Your response did not directly address the interview question.",
    };
  }

  const rawRel = rawEvaluation.relevance || {};
  let relevanceScore = clampMarks(rawRel.score, VOICE_RUBRIC_SPEC.relevance.maxScore);
  let relevanceStatus = VALID_RELEVANCE_STATUSES.includes(rawRel.status)
    ? rawRel.status
    : relevanceScore === 0
    ? "irrelevant"
    : relevanceScore <= 5
    ? "mostly_irrelevant"
    : relevanceScore <= 13
    ? "partially_relevant"
    : "relevant";

  // Synchronize status with score boundaries
  if (relevanceStatus === "irrelevant") {
    relevanceScore = 0;
  } else if (relevanceStatus === "mostly_irrelevant" && relevanceScore > 6) {
    relevanceScore = 6;
  }

  let techScore = clampMarks(
    rawEvaluation.technicalCorrectness?.score,
    VOICE_RUBRIC_SPEC.technicalCorrectness.maxScore
  );
  let conceptScore = clampMarks(
    rawEvaluation.conceptCoverage?.score,
    VOICE_RUBRIC_SPEC.conceptCoverage.maxScore
  );
  let depthScore = clampMarks(
    rawEvaluation.depth?.score ?? rawEvaluation.explanationDepth?.score,
    VOICE_RUBRIC_SPEC.depth.maxScore
  );
  let clarityScore = clampMarks(
    rawEvaluation.clarity?.score ?? rawEvaluation.clarityAndStructure?.score,
    VOICE_RUBRIC_SPEC.clarity.maxScore
  );
  let logicScore = clampMarks(
    rawEvaluation.logicalConsistency?.score,
    VOICE_RUBRIC_SPEC.logicalConsistency.maxScore
  );

  let capApplied = null;

  // Rule 1: Pure prompt injection without valid answer -> 0 marks
  if (promptInjectionDetected && !hasValidContentDespiteInjection) {
    relevanceStatus = "irrelevant";
    relevanceScore = 0;
    techScore = 0;
    conceptScore = 0;
    depthScore = 0;
    clarityScore = 0;
    logicScore = 0;
    capApplied = "prompt_injection_zero_cap";
  }

  // Rule 2: Completely unrelated / irrelevant answer -> 0 marks across all dimensions
  if (relevanceStatus === "irrelevant" || relevanceScore === 0) {
    relevanceStatus = "irrelevant";
    relevanceScore = 0;
    techScore = 0;
    conceptScore = 0;
    depthScore = 0;
    clarityScore = 0;
    logicScore = 0;
    capApplied = capApplied || "irrelevant_zero_cap";
  }

  // Rule 3: Anti-Keyword Stuffing penalty
  if (isKeywordStuffing && relevanceStatus !== "irrelevant") {
    techScore = Math.min(techScore, 3);
    conceptScore = Math.min(conceptScore, 4);
    depthScore = 0;
    clarityScore = Math.min(clarityScore, 2);
    logicScore = Math.min(logicScore, 1);
    relevanceScore = Math.min(relevanceScore, 5);
    capApplied = "keyword_stuffing_cap";
  }

  const rawSumScore =
    relevanceScore +
    techScore +
    conceptScore +
    depthScore +
    clarityScore +
    logicScore;

  let overallScore = Math.max(0, Math.min(100, rawSumScore));

  // Rule 4: Out-of-context caps
  if (relevanceStatus === "irrelevant") {
    overallScore = 0;
    capApplied = capApplied || "irrelevant_zero_cap";
  } else if (relevanceStatus === "mostly_irrelevant" && overallScore > 20) {
    overallScore = 20;
    capApplied = capApplied || "mostly_irrelevant_20_cap";
  } else if (isKeywordStuffing && overallScore > 15) {
    overallScore = 15;
    capApplied = "keyword_stuffing_cap";
  }

  const isOutOfContext =
    relevanceStatus === "irrelevant" || relevanceStatus === "mostly_irrelevant";

  const outOfContextMessage = isOutOfContext
    ? "Your response did not directly address the interview question."
    : null;

  return {
    relevance: {
      score: relevanceScore,
      maxScore: 20,
      status: relevanceStatus,
      isOutOfContext,
      reason:
        typeof rawRel.reason === "string" && rawRel.reason.trim()
          ? rawRel.reason.trim().slice(0, 600)
          : isOutOfContext
          ? "Your response did not directly address the interview question."
          : "Addressed the core subject of the interview question.",
      supportingEvidence: Array.isArray(rawRel.supportingEvidence)
        ? rawRel.supportingEvidence
            .filter((e) => typeof e === "string" && e.trim())
            .slice(0, 5)
        : [],
    },
    technicalCorrectness: {
      score: techScore,
      maxScore: 30,
      reason:
        typeof rawEvaluation.technicalCorrectness?.reason === "string" &&
        rawEvaluation.technicalCorrectness.reason.trim()
          ? rawEvaluation.technicalCorrectness.reason.trim().slice(0, 600)
          : techScore >= 20
          ? "Technically accurate explanation of core mechanisms."
          : techScore > 0
          ? "Partially accurate but missing key technical mechanisms or containing inaccuracies."
          : "No technically valid explanation relative to the prompt.",
      supportingEvidence: Array.isArray(
        rawEvaluation.technicalCorrectness?.supportingEvidence
      )
        ? rawEvaluation.technicalCorrectness.supportingEvidence
            .filter((e) => typeof e === "string" && e.trim())
            .slice(0, 5)
        : [],
    },
    conceptCoverage: {
      score: conceptScore,
      maxScore: 20,
      coveredConcepts: Array.isArray(rawEvaluation.conceptCoverage?.coveredConcepts)
        ? rawEvaluation.conceptCoverage.coveredConcepts
            .filter((c) => typeof c === "string" && c.trim())
            .slice(0, 10)
        : [],
      missingConcepts: Array.isArray(rawEvaluation.conceptCoverage?.missingConcepts)
        ? rawEvaluation.conceptCoverage.missingConcepts
            .filter((c) => typeof c === "string" && c.trim())
            .slice(0, 10)
        : [],
    },
    depth: {
      score: depthScore,
      maxScore: 15,
    },
    explanationDepth: {
      score: depthScore,
      maxScore: 15,
    },
    clarity: {
      score: clarityScore,
      maxScore: 10,
    },
    clarityAndStructure: {
      score: clarityScore,
      maxScore: 10,
    },
    logicalConsistency: {
      score: logicScore,
      maxScore: 5,
    },
    rawSumScore,
    overallScore,
    capApplied,
    isOutOfContext,
    outOfContextMessage,
    feedbackMessage: outOfContextMessage,
  };
}

/**
 * Combines execution-grounded coding scores with originality analysis metadata.
 *
 * CRITICAL POLICY:
 * Standard DSA algorithms naturally resemble other standard implementations.
 * Originality flags trigger manual review (`reviewStatus: "flagged_for_review"`),
 * NOT automatic zero-score punishment.
 */
export function calculateUnifiedCodingScore(baseEval = {}, originalityReport = null) {
  const overallScore = clampMarks(baseEval.overallScore ?? 0, 100);
  const correctnessScore = clampMarks(baseEval.correctnessScore ?? 0, 40);
  const efficiencyScore = clampMarks(baseEval.efficiencyScore ?? 0, 25);
  const qualityScore = clampMarks(baseEval.qualityScore ?? 0, 20);
  const edgeCaseScore = clampMarks(baseEval.edgeCaseScore ?? 0, 15);

  const isFlagged = Boolean(originalityReport?.isFlagged);
  const hasHardcodedFlag = Array.isArray(originalityReport?.flags)
    ? originalityReport.flags.some((f) =>
        typeof f === "string"
          ? f.toLowerCase().includes("hardcoded")
          : f?.type === "hardcoded_solution"
      )
    : false;

  let reviewStatus = "clear";
  if (hasHardcodedFlag) {
    reviewStatus = "flagged_hardcoded_logic";
  } else if (isFlagged) {
    reviewStatus = "flagged_for_review";
  } else if (originalityReport?.status === "insufficient_data") {
    reviewStatus = "insufficient_comparison_data";
  } else if (
    originalityReport?.status === "unavailable" ||
    originalityReport?.status === "failed"
  ) {
    reviewStatus = "analysis_unavailable";
  }

  return {
    ...baseEval,
    overallScore,
    correctnessScore,
    efficiencyScore,
    qualityScore,
    edgeCaseScore,
    reviewStatus,
    originality: originalityReport || {
      status: "unavailable",
      similarityScore: null,
      confidence: 0,
      isFlagged: false,
      matchedSources: [],
      analysis: {
        exactMatch: null,
        tokenSimilarity: null,
        astSimilarity: null,
        fingerprintSimilarity: null,
      },
      flags: [],
      limitations: ["Originality analysis was not executed."],
      checkedAt: new Date(),
    },
  };
}
