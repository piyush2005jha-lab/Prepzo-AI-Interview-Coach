/**
 * Prepzo Gemini Structured Evaluation Response Schema Validator
 *
 * Strictly validates every required field of Gemini's JSON response before
 * persisting or rendering any evaluation report.
 */

import { getRubricForAnswerType } from "./evaluationRubrics.v2.js";

export const VALID_INTEGRITY_RISK_LEVELS = new Set([
  "LOW",
  "MODERATE",
  "HIGH",
  "INCONCLUSIVE",
]);

export const VALID_EVALUATION_STATUSES = new Set([
  "completed",
  "failed",
  "skipped",
]);

function isNonEmptyString(val) {
  return typeof val === "string" && val.trim().length > 0;
}

function isFiniteNumberInRange(val, min, max) {
  return typeof val === "number" && Number.isFinite(val) && val >= min && val <= max;
}

function isStringArray(val) {
  return Array.isArray(val) && val.every((item) => typeof item === "string");
}

/**
 * Parses raw LLM text into JSON (handling optional markdown code fences).
 */
export function parseStrictJson(rawText) {
  if (rawText && typeof rawText === "object") return { ok: true, data: rawText };
  if (typeof rawText !== "string" || !rawText.trim()) {
    return { ok: false, error: "Empty Gemini response" };
  }
  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "Gemini response JSON must be an object" };
    }
    return { ok: true, data: parsed };
  } catch (err) {
    return { ok: false, error: `Invalid JSON from Gemini: ${err.message}` };
  }
}

/**
 * Validates a parsed Gemini evaluation object against the canonical Prepzo schema.
 * Returns `{ valid: boolean, errors: string[], normalized: object | null }`.
 */
export function validateGeminiEvaluationResponse(payload, { answerType = "text", hasAudioMetrics = false } = {}) {
  const errors = [];
  if (!payload || typeof payload !== "object") {
    return { valid: false, errors: ["Payload is not an object"], normalized: null };
  }

  const rubric = getRubricForAnswerType(answerType);

  if (!VALID_EVALUATION_STATUSES.has(payload.evaluationStatus)) {
    errors.push(`Invalid evaluationStatus: ${payload.evaluationStatus}`);
  }

  if (!isNonEmptyString(payload.answerType)) {
    errors.push("Missing answerType");
  }

  if (!isFiniteNumberInRange(payload.technicalScore, 0, 100)) {
    errors.push("technicalScore must be a number between 0 and 100");
  }

  // Validate individual rubric metric scores
  if (!payload.metricScores || typeof payload.metricScores !== "object") {
    errors.push("Missing metricScores object");
  } else {
    for (const m of rubric.metrics) {
      const v = payload.metricScores[m.key];
      if (m.requiresAudioMetrics && !hasAudioMetrics) {
        if (v !== null && v !== undefined && !isFiniteNumberInRange(v, 0, m.maxMarks)) {
          errors.push(`metricScores.${m.key} must be null or 0..${m.maxMarks}`);
        }
      } else if (!isFiniteNumberInRange(v, 0, m.maxMarks)) {
        errors.push(`metricScores.${m.key} must be a number in 0..${m.maxMarks}`);
      }
    }
  }

  if (!isNonEmptyString(payload.correctnessAssessment)) {
    errors.push("Missing correctnessAssessment");
  }
  if (!isFiniteNumberInRange(payload.completenessScore, 0, 100)) {
    errors.push("completenessScore must be 0..100");
  }
  if (!isFiniteNumberInRange(payload.relevanceScore, 0, 100)) {
    errors.push("relevanceScore must be 0..100");
  }

  // Complexity analysis (required object; strings may be "N/A" for non-coding)
  if (!payload.complexityAnalysis || typeof payload.complexityAnalysis !== "object") {
    errors.push("Missing complexityAnalysis object");
  } else {
    if (!isNonEmptyString(payload.complexityAnalysis.timeComplexity)) {
      errors.push("Missing complexityAnalysis.timeComplexity");
    }
    if (!isNonEmptyString(payload.complexityAnalysis.spaceComplexity)) {
      errors.push("Missing complexityAnalysis.spaceComplexity");
    }
  }

  if (!isNonEmptyString(payload.originalityAssessment)) {
    errors.push("Missing originalityAssessment");
  }
  if (
    payload.measuredPlagiarismSimilarity !== null &&
    !isFiniteNumberInRange(payload.measuredPlagiarismSimilarity, 0, 100)
  ) {
    errors.push("measuredPlagiarismSimilarity must be null or 0..100");
  }
  if (!VALID_INTEGRITY_RISK_LEVELS.has(payload.integrityRiskLevel)) {
    errors.push(`integrityRiskLevel must be LOW, MODERATE, HIGH, or INCONCLUSIVE`);
  }
  if (!isStringArray(payload.integrityEvidence)) {
    errors.push("integrityEvidence must be an array of strings");
  }
  if (!isFiniteNumberInRange(payload.analysisConfidence, 0, 100)) {
    errors.push("analysisConfidence must be 0..100");
  }

  for (const listField of [
    "strengths",
    "weaknesses",
    "mistakes",
    "missingConcepts",
    "improvementSuggestions",
  ]) {
    if (!isStringArray(payload[listField])) {
      errors.push(`${listField} must be an array of strings`);
    }
  }

  if (!isNonEmptyString(payload.recommendedApproach)) {
    errors.push("Missing recommendedApproach");
  }
  if (!isNonEmptyString(payload.idealAnswer)) {
    errors.push("Missing idealAnswer");
  }
  if (!isNonEmptyString(payload.finalInterviewerFeedback)) {
    errors.push("Missing finalInterviewerFeedback");
  }

  if (errors.length > 0) {
    return { valid: false, errors, normalized: null };
  }

  return {
    valid: true,
    errors: [],
    normalized: {
      evaluationStatus: payload.evaluationStatus,
      answerType: rubric.answerType,
      technicalScore: Math.round(payload.technicalScore),
      metricScores: payload.metricScores,
      correctnessAssessment: payload.correctnessAssessment.trim(),
      completenessScore: Math.round(payload.completenessScore),
      relevanceScore: Math.round(payload.relevanceScore),
      complexityAnalysis: {
        timeComplexity: payload.complexityAnalysis.timeComplexity.trim(),
        spaceComplexity: payload.complexityAnalysis.spaceComplexity.trim(),
        reasoning: String(payload.complexityAnalysis.reasoning || "").trim(),
      },
      originalityAssessment: payload.originalityAssessment.trim(),
      measuredPlagiarismSimilarity: payload.measuredPlagiarismSimilarity,
      integrityRiskLevel: payload.integrityRiskLevel,
      integrityEvidence: payload.integrityEvidence.map((s) => s.trim()).filter(Boolean),
      analysisConfidence: Math.round(payload.analysisConfidence),
      strengths: payload.strengths.map((s) => s.trim()).filter(Boolean),
      weaknesses: payload.weaknesses.map((s) => s.trim()).filter(Boolean),
      mistakes: payload.mistakes.map((s) => s.trim()).filter(Boolean),
      missingConcepts: payload.missingConcepts.map((s) => s.trim()).filter(Boolean),
      improvementSuggestions: payload.improvementSuggestions.map((s) => s.trim()).filter(Boolean),
      recommendedApproach: payload.recommendedApproach.trim(),
      idealAnswer: payload.idealAnswer.trim(),
      finalInterviewerFeedback: payload.finalInterviewerFeedback.trim(),
    },
  };
}
