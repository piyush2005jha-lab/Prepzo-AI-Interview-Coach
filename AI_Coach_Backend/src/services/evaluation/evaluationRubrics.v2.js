/**
 * Prepzo Centralized Evaluation Rubrics (v2.0.0)
 *
 * Standardized 100-mark rubrics across:
 * - Coding (DSA / SQL coding)
 * - Text & Technical (Technical, System Design, HR, Behavioral, Scenario)
 * - Voice (Transcript + optional measured speech delivery)
 */

export const EVALUATION_VERSION = "2.0.0";

export const CODING_RUBRIC = {
  answerType: "coding",
  totalMaxMarks: 100,
  metrics: [
    { key: "functionalCorrectness", label: "Functional correctness", maxMarks: 30 },
    { key: "edgeCaseHandling", label: "Edge-case handling", maxMarks: 15 },
    { key: "timeComplexity", label: "Time complexity", maxMarks: 15 },
    { key: "spaceComplexity", label: "Space complexity", maxMarks: 10 },
    { key: "algorithmAndApproach", label: "Algorithm and approach", maxMarks: 10 },
    { key: "codeQualityAndReadability", label: "Code quality and readability", maxMarks: 10 },
    { key: "questionRelevance", label: "Question relevance", maxMarks: 10 },
  ],
};

export const TEXT_TECHNICAL_RUBRIC = {
  answerType: "text",
  totalMaxMarks: 100,
  metrics: [
    { key: "technicalCorrectness", label: "Technical correctness", maxMarks: 30 },
    { key: "completeness", label: "Completeness", maxMarks: 20 },
    { key: "questionRelevance", label: "Question relevance", maxMarks: 15 },
    { key: "conceptualUnderstanding", label: "Conceptual understanding", maxMarks: 15 },
    { key: "clarityAndStructure", label: "Clarity and structure", maxMarks: 10 },
    { key: "examplesAndPracticalKnowledge", label: "Examples and practical knowledge", maxMarks: 10 },
  ],
};

export const VOICE_RUBRIC = {
  answerType: "voice",
  totalMaxMarks: 100,
  metrics: [
    { key: "answerCorrectness", label: "Answer correctness", maxMarks: 25 },
    { key: "completeness", label: "Completeness", maxMarks: 15 },
    { key: "questionRelevance", label: "Question relevance", maxMarks: 15 },
    { key: "clarity", label: "Clarity", maxMarks: 15 },
    { key: "communicationAndFluency", label: "Communication and fluency", maxMarks: 10 },
    { key: "answerStructure", label: "Answer structure", maxMarks: 10 },
    { key: "speechDeliveryAndPacing", label: "Speech delivery and pacing", maxMarks: 10, requiresAudioMetrics: true },
  ],
};

export function getRubricForAnswerType(answerType = "text") {
  const norm = String(answerType || "text").toLowerCase();
  if (norm === "coding" || norm === "code" || norm === "dsa" || norm === "sql") {
    return CODING_RUBRIC;
  }
  if (norm === "voice" || norm === "audio") {
    return VOICE_RUBRIC;
  }
  return TEXT_TECHNICAL_RUBRIC;
}

/**
 * Deterministic score calculator from validated individual metric scores.
 * - For coding: clamps functionalCorrectness and edgeCaseHandling to verified execution truth.
 * - For voice without audio telemetry: marks speechDeliveryAndPacing as unmeasured (null)
 *   and proportionally normalizes the remaining 90 applicable marks to 0..100 without fabricating audio metrics.
 */
export function calculateFinalScoreFromMetrics({
  answerType = "text",
  metricScores = {},
  executionResult = null,
  hasAudioMetrics = false,
  isEmptySubmission = false,
}) {
  if (isEmptySubmission) {
    const rubric = getRubricForAnswerType(answerType);
    const zeroed = {};
    for (const m of rubric.metrics) {
      zeroed[m.key] = m.requiresAudioMetrics && !hasAudioMetrics ? null : 0;
    }
    return {
      technicalScore: 0,
      applicableMaxMarks: rubric.totalMaxMarks,
      awardedMarks: 0,
      normalizedMetrics: zeroed,
      unmeasuredMetrics: rubric.metrics.filter((m) => m.requiresAudioMetrics && !hasAudioMetrics).map((m) => m.key),
    };
  }

  const rubric = getRubricForAnswerType(answerType);
  const normalizedMetrics = {};
  const unmeasuredMetrics = [];
  let awardedMarks = 0;
  let applicableMaxMarks = 0;

  // Deterministic execution bounds for coding submissions (execution is always source of truth)
  let executionCorrectnessCeiling = null;
  let executionEdgeCeiling = null;
  if (rubric.answerType === "coding" && executionResult && typeof executionResult.totalTestCases === "number" && executionResult.totalTestCases > 0) {
    const passRatio = Math.max(0, Math.min(1, (executionResult.passedTestCases || 0) / executionResult.totalTestCases));
    executionCorrectnessCeiling = Math.round(passRatio * 30);
    executionEdgeCeiling = executionResult.allPassed ? 15 : Math.round(passRatio * 15);
  }

  for (const m of rubric.metrics) {
    if (m.requiresAudioMetrics && !hasAudioMetrics) {
      normalizedMetrics[m.key] = null;
      unmeasuredMetrics.push(m.key);
      continue;
    }

    applicableMaxMarks += m.maxMarks;
    const rawVal = Number(metricScores?.[m.key]);
    let clamped = Number.isFinite(rawVal) ? Math.max(0, Math.min(m.maxMarks, Math.round(rawVal))) : 0;

    if (rubric.answerType === "coding" && executionCorrectnessCeiling !== null) {
      if (m.key === "functionalCorrectness") {
        // Execution truth overrides any inflated or deflated LLM test-case score
        clamped = executionCorrectnessCeiling;
      } else if (m.key === "edgeCaseHandling" && clamped > executionEdgeCeiling) {
        clamped = executionEdgeCeiling;
      }
    }

    normalizedMetrics[m.key] = clamped;
    awardedMarks += clamped;
  }

  const technicalScore =
    applicableMaxMarks > 0
      ? Math.max(0, Math.min(100, Math.round((awardedMarks / applicableMaxMarks) * 100)))
      : 0;

  return {
    technicalScore,
    applicableMaxMarks,
    awardedMarks,
    normalizedMetrics,
    unmeasuredMetrics,
  };
}
