/**
 * Prepzo Centralized 7-Step Answer Evaluation Pipeline
 *
 * Unified entry point for EVERY submission type across Prepzo:
 * - DSA Coding, SQL, Technical, HR, Behavioral, System Design, Text, Voice, Scenario.
 *
 * Steps:
 *   1. Capture submission & duplicate submission prevention (submissionHash)
 *   2. Preprocess answer (text / voice transcript + speech metrics / code + language)
 *   3. Deterministic validation (sandbox execution for coding via runFullEvaluationSuite)
 *   4. Plagiarism & behavioral integrity analysis (independent of technical score)
 *   5. Central Gemini evaluation with complete evidence bundle
 *   6. Schema validation & retry handling (explicit failure on error; never fake scores)
 *   7. Final score calculation & persistence-ready report construction
 */

import crypto from "node:crypto";
import {
  EVALUATION_VERSION,
  calculateFinalScoreFromMetrics,
  getRubricForAnswerType,
} from "./evaluationRubrics.v2.js";
import { analyzeSubmissionIntegrity } from "./behavioralIntegrity.service.js";
import { enforceStrictIntegrityPolicy } from "./strictIntegrityPolicy.service.js";
import { evaluateWithGemini } from "./geminiEvaluator.service.js";
import {
  runFullEvaluationSuite,
  isUnimplementedStarterCode,
} from "../codeExecution.service.js";

/**
 * Generates a deterministic SHA-256 hash of a submission to prevent duplicate
 * concurrent/replayed evaluations of the exact same answer.
 */
export function computeSubmissionHash({ sessionId = "", questionIndex = 0, answerType = "text", language = "", content = "" }) {
  return crypto
    .createHash("sha256")
    .update(`${sessionId}::${questionIndex}::${answerType}::${language}::${String(content || "").trim()}`)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Resolves the canonical answerType ("coding" | "voice" | "text") from submission metadata.
 */
export function resolveCanonicalAnswerType({ answerType, question, code, audioMetrics }) {
  if (answerType) {
    const norm = String(answerType).toLowerCase();
    if (["coding", "code", "dsa"].includes(norm)) return "coding";
    if (["voice", "audio"].includes(norm)) return "voice";
    return "text";
  }
  if (code !== undefined && code !== null && (question?.questionType === "coding" || /data structures|dsa/i.test(String(question?.category || "")))) {
    return "coding";
  }
  if (audioMetrics && (audioMetrics.isMeasured || audioMetrics.transcriptionStatus)) {
    return "voice";
  }
  return "text";
}

/**
 * Runs the complete 7-step centralized evaluation pipeline for any submitted answer.
 */
export async function evaluateSubmission({
  answerType = null,
  question = {},
  code = "",
  language = "python",
  answerText = "",
  audioMetrics = null,
  telemetry = null,
  executionResult = null,
  userId = null,
  sessionId = null,
  questionIndex = 0,
  comparisonCorpus = [],
  referenceSolution = null,
  geminiCaller = null,
  skipSandboxExecution = false,
}) {
  // Step 1: Capture submission & compute idempotency hash
  const resolvedType = resolveCanonicalAnswerType({ answerType, question, code, audioMetrics });
  const rawContent = resolvedType === "coding" ? String(code || "") : String(answerText || "");
  const submissionHash = computeSubmissionHash({
    sessionId: String(sessionId || ""),
    questionIndex,
    answerType: resolvedType,
    language: resolvedType === "coding" ? language : "",
    content: rawContent,
  });

  // Step 2: Preprocess submission & check empty/unimplemented
  const hasAudioMetrics = Boolean(audioMetrics && audioMetrics.isMeasured);
  const starterCode =
    resolvedType === "coding"
      ? question?.starterCode?.[String(language).toLowerCase()] || question?.starterCode?.[language] || ""
      : "";
  const isEmpty =
    resolvedType === "coding"
      ? isUnimplementedStarterCode(rawContent, language, starterCode)
      : rawContent.trim().length === 0;

  if (isEmpty) {
    const emptyCalc = calculateFinalScoreFromMetrics({
      answerType: resolvedType,
      metricScores: {},
      hasAudioMetrics,
      isEmptySubmission: true,
    });
    const integrity = await analyzeSubmissionIntegrity({
      answerType: resolvedType,
      code: rawContent,
      language,
      answerText: rawContent,
      question,
      userId,
      sessionId,
      comparisonCorpus: [],
      telemetry,
      registerInStore: false,
    });
    return {
      ok: true,
      evaluationStatus: "completed",
      evaluationVersion: EVALUATION_VERSION,
      evaluationModel: "deterministic-empty-guard",
      submissionHash,
      answerType: resolvedType,
      executionResult: executionResult || null,
      integrityEvaluation: integrity,
      evaluation: {
        evaluationStatus: "completed",
        answerType: resolvedType,
        technicalScore: 0,
        metricScores: emptyCalc.normalizedMetrics,
        unmeasuredMetrics: emptyCalc.unmeasuredMetrics,
        correctnessAssessment:
          resolvedType === "coding"
            ? "No solution implementation was submitted (empty or unchanged starter template)."
            : "No answer text or transcript was submitted.",
        completenessScore: 0,
        relevanceScore: 0,
        complexityAnalysis: { timeComplexity: "N/A", spaceComplexity: "N/A", reasoning: "No implementation submitted." },
        originalityAssessment: "Not applicable — empty or unimplemented submission.",
        measuredPlagiarismSimilarity: null,
        integrityRiskLevel: "INCONCLUSIVE",
        integrityEvidence: ["Submission was empty or unchanged starter code."],
        analysisConfidence: 100,
        strengths: [],
        weaknesses: ["No solution or answer was provided."],
        mistakes: ["Submitted an empty or unimplemented response."],
        missingConcepts: Array.isArray(question.expectedConcepts) ? question.expectedConcepts : [],
        improvementSuggestions: ["Provide a complete implementation or structured verbal/written explanation before submitting."],
        recommendedApproach: question.evaluationGuideline || "Break down the problem requirements, explain your approach, and implement/verify edge cases.",
        idealAnswer: question.sampleAnswer || question.answerText || "Provide a complete, verified solution addressing all constraints.",
        finalInterviewerFeedback: "No substantive answer was submitted for this question. Please write or speak a complete response to receive full technical feedback.",
      },
    };
  }

  // Step 3: Deterministic validation (sandbox execution for coding)
  let resolvedExecution = executionResult;
  if (resolvedType === "coding" && !resolvedExecution && !skipSandboxExecution) {
    resolvedExecution = await runFullEvaluationSuite({
      code: rawContent,
      language,
      questionKey: question?.questionKey || question?.externalId || "custom",
      sessionQuestion: question,
    });
  }

  // Requirement 3: If code execution failed due to infrastructure / OS policy (NOT candidate code),
  // NEVER assign a candidate performance score or waste a Gemini API call!
  const isExecutionInfraFailure =
    resolvedType === "coding" &&
    resolvedExecution &&
    (resolvedExecution.isOsBlocked === true ||
      resolvedExecution.executionStatus === "OS_POLICY_RESTRICTED" ||
      resolvedExecution.executionStatus === "Internal Execution Error");

  if (isExecutionInfraFailure) {
    return {
      ok: false,
      evaluationStatus: "failed",
      evaluationVersion: EVALUATION_VERSION,
      evaluationModel: null,
      submissionHash,
      answerType: resolvedType,
      retryable: false,
      errorCategory: "execution_infrastructure_error",
      failureReason:
        resolvedExecution.message ||
        `Execution infrastructure error (${resolvedExecution.executionStatus}): unable to execute ${language} code in this environment. No candidate score was assigned.`,
      attempts: 0,
      executionResult: resolvedExecution,
      integrityEvaluation: null,
      evaluation: null,
    };
  }

  // Step 4: Plagiarism & behavioral integrity analysis (independent of technical performance)
  const integrityEvaluation = await analyzeSubmissionIntegrity({
    answerType: resolvedType,
    code: rawContent,
    language,
    answerText: rawContent,
    question,
    questionKey: question?.questionKey || question?.externalId,
    userId,
    sessionId,
    comparisonCorpus,
    telemetry,
    registerInStore: true,
  });

  // Step 5 & 6: Central Gemini evaluation + strict JSON schema validation + retries
  const resolvedReference =
    referenceSolution ||
    question?.sampleAnswer ||
    question?.answerText ||
    question?.evaluationGuideline ||
    null;

  const geminiResult = await evaluateWithGemini({
    answerType: resolvedType,
    question,
    submissionText: rawContent,
    language: resolvedType === "coding" ? language : null,
    executionResult: resolvedExecution,
    integrityEvidence: integrityEvaluation,
    audioMetrics: hasAudioMetrics ? audioMetrics : null,
    referenceSolution: resolvedReference,
    geminiCaller,
  });

  if (!geminiResult.ok) {
    // Explicit failure — NEVER return fabricated placeholder scores!
    return {
      ok: false,
      evaluationStatus: "failed",
      evaluationVersion: EVALUATION_VERSION,
      evaluationModel: geminiResult.evaluationModel,
      submissionHash,
      answerType: resolvedType,
      retryable: geminiResult.retryable,
      errorCategory: geminiResult.errorCategory,
      failureReason: geminiResult.failureReason,
      attempts: geminiResult.attempts,
      executionResult: resolvedExecution,
      integrityEvaluation,
      evaluation: null,
    };
  }

  // Step 7: Independently enforce strict interview integrity policy AFTER Gemini evaluation.
  // Gemini must never be able to override a verified policy violation by assigning high technical marks.
  const policyEnforcement = enforceStrictIntegrityPolicy({
    answerType: resolvedType,
    rawTechnicalScore: geminiResult.data?.technicalScore,
    integrityEvaluation,
    geminiEvaluation: geminiResult.data,
  });

  const enforcedEvaluation = {
    ...geminiResult.data,
    rawTechnicalScore: policyEnforcement.rawTechnicalScore,
    technicalScore: policyEnforcement.rawTechnicalScore,
    finalScore: policyEnforcement.finalScore,
    overallScore: policyEnforcement.finalScore,
    verdict: policyEnforcement.verdict,
    disqualified: policyEnforcement.disqualified,
    integrityViolation: policyEnforcement.integrityViolation,
    violationCategory: policyEnforcement.violationCategory,
    violationReason: policyEnforcement.violationReason,
    skipFollowUpQuestions: policyEnforcement.skipFollowUpQuestions,
    integrityRiskLevel: policyEnforcement.enforcedIntegrityRiskLevel,
  };

  const enforcedIntegrity = {
    ...integrityEvaluation,
    integrityRiskLevel: policyEnforcement.enforcedIntegrityRiskLevel,
    integrityViolation: policyEnforcement.integrityViolation,
    disqualified: policyEnforcement.disqualified,
    verdict: policyEnforcement.verdict,
    violationCategory: policyEnforcement.violationCategory,
    violationReason: policyEnforcement.violationReason,
    skipFollowUpQuestions: policyEnforcement.skipFollowUpQuestions,
    requiresFollowUpVerification: policyEnforcement.requiresFollowUpVerification,
    independentProblemSolvingScore: policyEnforcement.independentProblemSolvingScore,
    rawTechnicalScore: policyEnforcement.rawTechnicalScore,
    finalScore: policyEnforcement.finalScore,
    enforcementEvidence: policyEnforcement.enforcementEvidence,
  };

  const rubric = getRubricForAnswerType(resolvedType);
  return {
    ok: true,
    evaluationStatus: "completed",
    evaluationVersion: EVALUATION_VERSION,
    evaluationModel: geminiResult.evaluationModel,
    attempts: geminiResult.attempts,
    tokenUsage: geminiResult.tokenUsage || null,
    submissionHash,
    answerType: resolvedType,
    rubric,
    executionResult: resolvedExecution,
    integrityEvaluation: enforcedIntegrity,
    policyEnforcement,
    evaluation: enforcedEvaluation,
  };
}
