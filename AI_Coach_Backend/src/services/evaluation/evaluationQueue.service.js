/**
 * Prepzo Persistent Asynchronous Evaluation Queue & Background Worker
 *
 * Moves long-running code execution, plagiarism analysis, and Gemini AI evaluation
 * completely out of the HTTP request-response lifecycle.
 *
 * Features:
 * - Persistent MongoDB-backed job state (survives page refreshes and server restarts)
 * - Controlled concurrency (MAX_CONCURRENT_JOBS)
 * - Concurrent execution of independent stages (Sandbox Execution || Plagiarism Analysis)
 * - Artifact preservation across retries (reuses completed test case results if Gemini fails)
 * - Structured stage-wise timing logs across all 11 lifecycle stages
 * - Idempotent submission deduplication via submissionHash
 */

import crypto from "node:crypto";
import mongoose from "mongoose";
import EvaluationJob from "../../models/EvaluationJob.js";
import Submission from "../../models/Submission.js";
import Interview from "../../models/Interview.js";
import { syncAndGetUserAchievements } from "../achievement.service.js";
import { runFullEvaluationSuite, isUnimplementedStarterCode } from "../codeExecution.service.js";
import { analyzeSubmissionIntegrity } from "./behavioralIntegrity.service.js";
import { enforceStrictIntegrityPolicy } from "./strictIntegrityPolicy.service.js";
import { evaluateWithGemini } from "./geminiEvaluator.service.js";
import {
  EVALUATION_VERSION,
  calculateFinalScoreFromMetrics,
} from "./evaluationRubrics.v2.js";
import { computeSubmissionHash } from "./centralEvaluationPipeline.service.js";

const MAX_CONCURRENT_JOBS = Number(process.env.EVAL_WORKER_CONCURRENCY) || 3;
const STAGE_TIMEOUTS_MS = {
  EXECUTING_TEST_CASES: Number(process.env.EVAL_STAGE_EXEC_TIMEOUT_MS) || 25000,
  ANALYZING_PLAGIARISM: Number(process.env.EVAL_STAGE_PLAGIARISM_TIMEOUT_MS) || 10000,
  GEMINI_EVALUATION: Number(process.env.GEMINI_EVAL_TIMEOUT_MS) || 60000,
};

const activeWorkers = new Set();
const pendingQueue = [];

async function syncSubmissionRecord(submissionId, patch = {}) {
  if (!submissionId || mongoose.connection.readyState !== 1) return;
  try {
    await Submission.updateOne({ submissionId }, { $set: patch });
  } catch (_err) {
    // non-fatal during unit tests without live DB
  }
}

function generateSubmissionId() {
  return `sub_${Date.now().toString(36)}_${crypto.randomBytes(6).toString("hex")}`;
}

function generateEvaluationId() {
  return `eval_${Date.now().toString(36)}_${crypto.randomBytes(6).toString("hex")}`;
}

function getRatingFromScore(score) {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Good";
  if (score >= 50) return "Average";
  return "Poor";
}

function withStageTimeout(promise, ms, stageName) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Stage ${stageName} timed out after ${ms}ms`);
      err.errorCategory = "timeout";
      err.retryable = true;
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

async function transitionStage(job, nextStage, { message = "", status = "running" } = {}) {
  const now = new Date();
  // Close previous running stage entry
  if (Array.isArray(job.stageHistory) && job.stageHistory.length > 0) {
    const prev = job.stageHistory[job.stageHistory.length - 1];
    if (prev && prev.status === "running") {
      prev.completedAt = now;
      prev.durationMs = Math.max(0, now.getTime() - new Date(prev.startedAt).getTime());
      prev.status = nextStage === "FAILED" ? "failed" : "completed";
      job.stageTimingsMs = {
        ...(job.stageTimingsMs || {}),
        [prev.stage]: prev.durationMs,
      };
      console.log(
        `[EvalQueue][${job.evaluationId}] Stage ${prev.stage} -> ${prev.status} (${prev.durationMs}ms)`
      );
    }
  }

  job.stage = nextStage;
  job.stageHistory.push({
    stage: nextStage,
    startedAt: now,
    completedAt: nextStage === "COMPLETED" || nextStage === "FAILED" ? now : null,
    durationMs: nextStage === "COMPLETED" || nextStage === "FAILED" ? 0 : null,
    status: nextStage === "COMPLETED" ? "completed" : nextStage === "FAILED" ? "failed" : status,
    message,
  });

  if (typeof job.markModified === "function") {
    job.markModified("stageHistory");
    job.markModified("stageTimingsMs");
  }
  if (typeof job.save === "function") {
    await job.save();
  }
}

/**
 * Applies a completed Gemini evaluation + integrity report to an Interview question document.
 */
export function persistEvaluationToInterviewDoc(interview, question, {
  answerType,
  submission,
  submissionHash,
  executionResult,
  integrityEvaluation,
  evaluation,
  evaluationModel,
}) {
  const now = new Date();
  const retentionDays = Number(process.env.CANDIDATE_DATA_RETENTION_DAYS) || 90;

  const relScoreOutOf20 = Math.max(0, Math.min(20, Math.round((evaluation.relevanceScore / 100) * 20)));
  const relStatus =
    evaluation.relevanceScore >= 70
      ? "relevant"
      : evaluation.relevanceScore >= 40
      ? "partially_relevant"
      : evaluation.relevanceScore > 0
      ? "mostly_irrelevant"
      : "irrelevant";

  const relevanceDoc = {
    score: relScoreOutOf20,
    maxScore: 20,
    status: relStatus,
    lifecycleStatus: "completed",
    confidence: evaluation.analysisConfidence,
    reason: evaluation.correctnessAssessment,
    supportingEvidence: (evaluation.strengths || []).slice(0, 3),
    overallScore: evaluation.technicalScore,
    isOutOfContext: relStatus === "irrelevant" || relStatus === "mostly_irrelevant",
    promptInjectionDetected: Boolean(integrityEvaluation?.promptInjectionDetected),
    incorrectClaims: evaluation.mistakes || [],
    strengths: evaluation.strengths || [],
    improvements: evaluation.improvementSuggestions || [],
    summary: evaluation.finalInterviewerFeedback,
    evaluatedAt: now,
  };

  const riskBadgeMap = {
    LOW: { label: "Integrity: LOW risk", tone: "success" },
    MODERATE: { label: "Integrity: MODERATE risk", tone: "warning" },
    HIGH: { label: "Integrity: HIGH risk", tone: "danger" },
    INCONCLUSIVE: { label: "Integrity: INCONCLUSIVE", tone: "neutral" },
  };
  // Independently enforce strict interview integrity policy AFTER Gemini evaluation.
  const policy = enforceStrictIntegrityPolicy({
    answerType,
    rawTechnicalScore: evaluation.technicalScore,
    integrityEvaluation,
    geminiEvaluation: evaluation,
  });

  const enforcedRiskLevel = policy.enforcedIntegrityRiskLevel;
  const rawTechScore = policy.rawTechnicalScore ?? evaluation.technicalScore;
  const finalAdjustedScore = policy.disqualified
    ? 0
    : enforcedRiskLevel === "HIGH"
    ? null
    : rawTechScore;

  const badge = riskBadgeMap[enforcedRiskLevel] || riskBadgeMap.INCONCLUSIVE;

  const originalityDoc = {
    status: "completed",
    statusLabel: policy.disqualified ? "DISQUALIFIED — Integrity Violation" : badge.label,
    displayLabel: policy.disqualified
      ? "DISQUALIFIED — Integrity Violation"
      : evaluation.measuredPlagiarismSimilarity !== null
      ? `${badge.label} (${evaluation.measuredPlagiarismSimilarity}% sim)`
      : badge.label,
    displayTone: policy.disqualified ? "danger" : badge.tone,
    showSimilarityPercentage: evaluation.measuredPlagiarismSimilarity !== null,
    explanation: policy.violationReason || evaluation.originalityAssessment,
    reviewWarning: policy.disqualified
      ? policy.violationReason
      : enforcedRiskLevel === "HIGH" || enforcedRiskLevel === "MODERATE"
      ? integrityEvaluation?.suspiciousActivities?.[0] || evaluation.originalityAssessment
      : null,
    similarityScore: evaluation.measuredPlagiarismSimilarity,
    confidence: evaluation.analysisConfidence,
    isFlagged: policy.disqualified || enforcedRiskLevel === "HIGH",
    comparisonSourceCount: integrityEvaluation?.rawOriginalityReport?.comparisonSourceCount || 0,
    matchedSources: integrityEvaluation?.rawOriginalityReport?.matchedSources || [],
    analysis: integrityEvaluation?.rawOriginalityReport?.analysis || undefined,
    flags: [
      ...(policy.disqualified && policy.violationReason ? [policy.violationReason] : []),
      ...(integrityEvaluation?.suspiciousActivities || []),
    ],
    limitations: integrityEvaluation?.supportingEvidence || [],
    checkedAt: now,
  };

  question.submissionHash = submissionHash;
  question.evaluationVersion = EVALUATION_VERSION;
  question.score = policy.disqualified ? 0 : rawTechScore;
  question.technicalScore = rawTechScore;
  question.evaluationStatus = "completed";
  question.evaluationReason = policy.violationReason || null;
  question.evaluationErrorCategory = policy.disqualified ? "integrity_violation" : null;
  question.evaluatedAt = now;
  question.feedback = evaluation.finalInterviewerFeedback;
  question.relevanceEvaluation = relevanceDoc;
  question.originality = originalityDoc;
  question.integrityEvaluation = {
    ...integrityEvaluation,
    integrityRiskLevel: enforcedRiskLevel,
    originalityAssessment: evaluation.originalityAssessment,
    measuredPlagiarismSimilarity: evaluation.measuredPlagiarismSimilarity,
    supportingEvidence: [
      ...(Array.isArray(evaluation.integrityEvidence) ? evaluation.integrityEvidence : []),
      ...(policy.enforcementEvidence || []).filter(
        (evLine) => !(evaluation.integrityEvidence || []).includes(evLine)
      ),
    ],
    analysisConfidence: evaluation.analysisConfidence,
    integrityViolation: policy.integrityViolation,
    disqualified: policy.disqualified,
    verdict: policy.verdict,
    violationCategory: policy.violationCategory,
    violationReason: policy.violationReason,
    skipFollowUpQuestions: policy.skipFollowUpQuestions,
    requiresFollowUpVerification: policy.requiresFollowUpVerification,
    independentProblemSolvingScore: policy.independentProblemSolvingScore,
    rawTechnicalScore: rawTechScore,
    finalScore: policy.finalScore,
  };
  question.geminiEvaluation = {
    ...evaluation,
    rawTechnicalScore: rawTechScore,
    finalScore: policy.finalScore,
    verdict: policy.verdict,
    disqualified: policy.disqualified,
    integrityViolation: policy.integrityViolation,
    violationReason: policy.violationReason,
    skipFollowUpQuestions: policy.skipFollowUpQuestions,
    integrityRiskLevel: enforcedRiskLevel,
  };
  question.telemetry = {
    ...(integrityEvaluation?.telemetry || {}),
    retentionExpiresAt: new Date(now.getTime() + retentionDays * 86400000),
  };

  question.aiEvaluation = {
    rubricType: evaluation.answerType,
    rubricName: `Prepzo Gemini ${evaluation.answerType.toUpperCase()} Rubric v${EVALUATION_VERSION}`,
    category: question.category,
    dimensionScores: evaluation.metricScores,
    metricScores: evaluation.metricScores,
    overallScore: policy.disqualified ? 0 : rawTechScore,
    computedOverall: policy.disqualified ? 0 : rawTechScore,
    technicalCorrectness: rawTechScore,
    completeness: evaluation.completenessScore,
    complexityAnalysis: evaluation.complexityAnalysis,
    strengths: evaluation.strengths,
    weaknesses: evaluation.weaknesses,
    mistakes: evaluation.mistakes,
    improvements: evaluation.improvementSuggestions,
    missingConcepts: evaluation.missingConcepts,
    incorrectClaims: evaluation.mistakes,
    suggestedApproach: evaluation.recommendedApproach,
    recommendedApproach: evaluation.recommendedApproach,
    idealAnswer: evaluation.idealAnswer,
    evaluationVersion: EVALUATION_VERSION,
    evaluationModel,
    feedback: evaluation.finalInterviewerFeedback,
    isSkipped: false,
    relevanceEvaluation: relevanceDoc,
    originality: originalityDoc,
  };

  if (answerType === "coding") {
    const execRes = executionResult || {};
    const runnerExecuted = Boolean(execRes.success && (execRes.totalTestCases || 0) > 0);
    question.codingSubmission = {
      code: submission.sourceCode || submission.code || "",
      language: submission.programmingLanguage || submission.language || "python",
      compilationResult: execRes.compilationError
        ? `Compilation Error: ${execRes.compilationError}`
        : runnerExecuted
        ? "Compiled & Executed"
        : execRes.executionStatus || "Not Executed",
      passedTestCases: execRes.passedTestCases || 0,
      failedTestCases: execRes.failedTestCases || 0,
      totalTestCases: execRes.totalTestCases || 0,
      executionStatus: execRes.executionStatus || "Evaluated",
      executionVerified: Boolean(execRes.allPassed),
      timeComplexity: evaluation.complexityAnalysis?.timeComplexity || "N/A",
      spaceComplexity: evaluation.complexityAnalysis?.spaceComplexity || "N/A",
      executionTimeMs: null,
      submittedAt: now,
      testResults: execRes.results || [],
      codeQualitySuggestions: evaluation.improvementSuggestions || [],
      reviewStatus: policy.disqualified ? "disqualified" : enforcedRiskLevel === "HIGH" ? "flagged" : "clear",
      originality: originalityDoc,
      aiFeedback: {
        metricScores: evaluation.metricScores,
        correctnessScore: evaluation.metricScores?.functionalCorrectness ?? 0,
        edgeCaseScore: evaluation.metricScores?.edgeCaseHandling ?? 0,
        efficiencyScore:
          (evaluation.metricScores?.timeComplexity ?? 0) +
          (evaluation.metricScores?.spaceComplexity ?? 0),
        qualityScore: evaluation.metricScores?.codeQualityAndReadability ?? 0,
        complexityAnalysis: evaluation.complexityAnalysis,
      },
    };

    interview.status = "completed";
    interview.completedAt = now;
    // Strict integrity enforcement: confirmed violations override final score to 0 and verdict to DISQUALIFIED
    // while preserving rawTechnicalScore separately for reference.
    interview.score = finalAdjustedScore;
    interview.rawTechnicalScore = rawTechScore;
    interview.verdict = policy.verdict;
    interview.integrityViolation = policy.integrityViolation;
    interview.violationReason = policy.violationReason;
    interview.rating = policy.disqualified
      ? "DISQUALIFIED"
      : enforcedRiskLevel === "HIGH"
      ? "Pending"
      : getRatingFromScore(rawTechScore);
    interview.evaluationVersion = EVALUATION_VERSION;
    interview.retentionExpiresAt = new Date(now.getTime() + retentionDays * 86400000);
    interview.evaluation = {
      overallScore: finalAdjustedScore,
      technicalScore: rawTechScore,
      rawTechnicalScore: rawTechScore,
      codingScore: rawTechScore,
      communicationScore: null, // Modality-aware: never fabricate voice/communication scores for coding-only interviews
      verdict: policy.verdict,
      disqualified: policy.disqualified,
      integrityViolation: policy.integrityViolation,
      violationReason: policy.violationReason,
      skipFollowUpQuestions: policy.skipFollowUpQuestions,
      strengths: evaluation.strengths || [],
      improvements: evaluation.improvementSuggestions || [],
      missingConcepts: evaluation.missingConcepts || [],
      mostImportantMistakes: evaluation.mistakes || [],
      summary: evaluation.finalInterviewerFeedback,
      metricBreakdown: evaluation.metricScores,
      integritySummary: {
        ...question.integrityEvaluation,
        requiresFollowUpVerification: policy.requiresFollowUpVerification,
      },
      evaluationVersion: EVALUATION_VERSION,
      evaluationModel,
      evaluatedBy: "gemini",
      generatedAt: now,
    };

    if (interview.startedAt) {
      const diffMs = now.getTime() - new Date(interview.startedAt).getTime();
      interview.durationMinutes = Math.max(1, Math.round(diffMs / 60000));
    } else {
      interview.durationMinutes = 1;
    }
  } else {
    question.answerText = submission.answerText || question.answerText || "";
    if (submission.audioMetrics) {
      question.audioMetrics = submission.audioMetrics;
    }
    // Enforce strict integrity policy for text & voice interviews too when violated
    if (policy.disqualified) {
      interview.score = 0;
      interview.rawTechnicalScore = rawTechScore;
      interview.verdict = "DISQUALIFIED";
      interview.rating = "DISQUALIFIED";
      interview.integrityViolation = true;
      interview.violationReason = policy.violationReason;
      if (typeof interview.set === "function") {
        interview.set("evaluation.overallScore", 0);
        interview.set("evaluation.rawTechnicalScore", rawTechScore);
        interview.set("evaluation.technicalScore", rawTechScore);
        interview.set("evaluation.verdict", "DISQUALIFIED");
        interview.set("evaluation.disqualified", true);
        interview.set("evaluation.integrityViolation", true);
        interview.set("evaluation.violationReason", policy.violationReason);
        interview.set("evaluation.skipFollowUpQuestions", true);
        interview.set("evaluation.integritySummary", question.integrityEvaluation);
      } else {
        interview.evaluation = {
          ...(interview.evaluation || {}),
          overallScore: 0,
          rawTechnicalScore: rawTechScore,
          technicalScore: rawTechScore,
          verdict: "DISQUALIFIED",
          disqualified: true,
          integrityViolation: true,
          violationReason: policy.violationReason,
          skipFollowUpQuestions: true,
          integritySummary: question.integrityEvaluation,
        };
      }
    }
  }

  return { relevanceDoc, originalityDoc, policy };
}

/**
 * Executes a single EvaluationJob through all required stages with artifact preservation,
 * concurrent execution of independent stages, stage timeouts, and structured timing logs.
 */
export async function executeEvaluationJob(
  job,
  {
    interviewLoader = null,
    executionRunner = null,
    integrityAnalyzer = null,
    geminiCaller = null,
    onAchievementsSync = null,
  } = {}
) {
  const jobStart = Date.now();
  let currentStage = "VALIDATING";

  try {
    // Stage 3: VALIDATING
    await transitionStage(job, "VALIDATING", { message: "Validating submission and loading session..." });
    const interview = interviewLoader
      ? await interviewLoader(job.interviewId, job.userId)
      : await Interview.findOne({ _id: job.interviewId, userId: job.userId });

    if (!interview) {
      const err = new Error("Interview session not found or access denied.");
      err.errorCategory = "not_found";
      err.retryable = false;
      throw err;
    }

    const question = interview.questions?.[job.questionIndex || 0];
    if (!question) {
      const err = new Error(`Question at index ${job.questionIndex} not found.`);
      err.errorCategory = "not_found";
      err.retryable = false;
      throw err;
    }

    const answerType = job.answerType || "coding";
    const sub = job.submission || {};
    const resolvedLanguage = sub.programmingLanguage || sub.language || question?.codingSubmission?.language || "python";
    const resolvedSourceCode = String(sub.sourceCode || sub.code || question?.codingSubmission?.code || "");
    const resolvedTextAnswer = String(sub.textAnswer || sub.answerText || question?.answerText || "");
    const resolvedVoiceTranscript = String(sub.voiceTranscript || sub.answerText || sub.textAnswer || question?.answerText || "");

    // Strictly select answer content based on answerType — NEVER classify CODE as empty because textAnswer is empty!
    const rawContent =
      answerType === "coding"
        ? resolvedSourceCode
        : answerType === "voice"
        ? resolvedVoiceTranscript
        : resolvedTextAnswer;

    await syncSubmissionRecord(job.submissionId, { evaluationStatus: "PROCESSING" });

    const starterCode =
      answerType === "coding"
        ? question?.starterCode?.[String(resolvedLanguage).toLowerCase()] || ""
        : "";
    const isEmpty =
      answerType === "coding"
        ? !resolvedSourceCode.trim() || isUnimplementedStarterCode(resolvedSourceCode, resolvedLanguage, starterCode)
        : rawContent.trim().length === 0;

    // Fast path for empty / unimplemented submissions
    if (isEmpty) {
      await transitionStage(job, "CALCULATING_SCORES", { message: "Empty or unimplemented submission detected." });
      const hasAudio = Boolean(sub.audioMetrics?.isMeasured);
      const calc = calculateFinalScoreFromMetrics({
        answerType,
        metricScores: {},
        hasAudioMetrics: hasAudio,
        isEmptySubmission: true,
      });
      const emptyIntegrity = {
        measuredPlagiarismSimilarity: null,
        originalityAssessment: "Not applicable — empty or unimplemented submission.",
        pastePercentage: null,
        integrityRiskScore: 0,
        integrityRiskLevel: "INCONCLUSIVE",
        analysisConfidence: 100,
        evidenceCoverage: "LIMITED",
        supportingEvidence: ["Submission was empty or unchanged starter template."],
        suspiciousActivities: [],
        promptInjectionDetected: false,
      };
      const emptyEval = {
        evaluationStatus: "completed",
        answerType,
        technicalScore: 0,
        metricScores: calc.normalizedMetrics,
        unmeasuredMetrics: calc.unmeasuredMetrics,
        correctnessAssessment: "No substantive implementation or answer was submitted.",
        completenessScore: 0,
        relevanceScore: 0,
        complexityAnalysis: { timeComplexity: "N/A", spaceComplexity: "N/A", reasoning: "No implementation." },
        originalityAssessment: emptyIntegrity.originalityAssessment,
        measuredPlagiarismSimilarity: null,
        integrityRiskLevel: "INCONCLUSIVE",
        integrityEvidence: emptyIntegrity.supportingEvidence,
        analysisConfidence: 100,
        strengths: [],
        weaknesses: ["No solution or answer was provided."],
        mistakes: ["Submitted an empty or unimplemented response."],
        missingConcepts: Array.isArray(question.expectedConcepts) ? question.expectedConcepts : [],
        improvementSuggestions: ["Write a complete solution before submitting."],
        recommendedApproach: question.evaluationGuideline || "Implement the required logic and test edge cases.",
        idealAnswer: question.sampleAnswer || question.answerText || "Provide a complete solution.",
        finalInterviewerFeedback: "No substantive answer was submitted for this question.",
      };

      await transitionStage(job, "SAVING_REPORT", { message: "Persisting evaluation report..." });
      const { originalityDoc } = persistEvaluationToInterviewDoc(interview, question, {
        answerType,
        submission: sub,
        submissionHash: job.submissionHash,
        executionResult: job.preservedArtifacts?.executionResult || null,
        integrityEvaluation: emptyIntegrity,
        evaluation: emptyEval,
        evaluationModel: "deterministic-empty-guard",
      });
      if (typeof interview.save === "function") await interview.save();

      job.status = "completed";
      job.completedAt = new Date();
      job.stageTimingsMs = { ...(job.stageTimingsMs || {}), totalMs: Date.now() - jobStart };
      job.result = {
        interview: typeof interview.toObject === "function" ? interview.toObject() : interview,
        aiEvaluation: { ...emptyEval, overallScore: 0, summary: emptyEval.finalInterviewerFeedback },
        executionResult: job.preservedArtifacts?.executionResult || null,
        originality: originalityDoc,
        integrityEvaluation: question.integrityEvaluation,
        reviewStatus: "clear",
      };
      await transitionStage(job, "COMPLETED", { message: "Evaluation completed." });
      return job;
    }

    // Stage 4 & 5: EXECUTING_TEST_CASES & ANALYZING_PLAGIARISM (run concurrently for coding!)
    let executionResult = job.preservedArtifacts?.executionResult || null;
    let integrityEvaluation = job.preservedArtifacts?.integrityEvaluation || null;

    const runExec = executionRunner || runFullEvaluationSuite;
    const runIntegrity = integrityAnalyzer || analyzeSubmissionIntegrity;

    if (answerType === "coding") {
      currentStage = "EXECUTING_TEST_CASES";
      await transitionStage(job, "EXECUTING_TEST_CASES", {
        message: executionResult
          ? "Reusing preserved sandbox test results..."
          : "Compiling and executing public & hidden test cases...",
      });

      const execPromise = executionResult
        ? Promise.resolve(executionResult)
        : withStageTimeout(
            runExec({
              code: resolvedSourceCode,
              language: resolvedLanguage,
              questionKey: question.questionKey || question.externalId || "custom",
              sessionQuestion: question,
            }),
            STAGE_TIMEOUTS_MS.EXECUTING_TEST_CASES,
            "EXECUTING_TEST_CASES"
          );

      const integrityPromise = integrityEvaluation
        ? Promise.resolve(integrityEvaluation)
        : withStageTimeout(
            runIntegrity({
              answerType: "coding",
              code: resolvedSourceCode,
              language: resolvedLanguage,
              question,
              questionKey: question.questionKey || question.externalId,
              userId: job.userId,
              sessionId: job.interviewId,
              telemetry: sub.telemetry || null,
            }),
            STAGE_TIMEOUTS_MS.ANALYZING_PLAGIARISM,
            "ANALYZING_PLAGIARISM"
          );

      const [execSettled, integSettled] = await Promise.allSettled([execPromise, integrityPromise]);

      if (execSettled.status === "rejected") {
        const err = execSettled.reason;
        err.failedStage = "EXECUTING_TEST_CASES";
        throw err;
      }
      executionResult = execSettled.value;

      // Requirement 3: Infrastructure / OS-policy execution failures must NOT assign a candidate score
      if (
        executionResult &&
        (executionResult.isOsBlocked === true ||
          executionResult.executionStatus === "OS_POLICY_RESTRICTED" ||
          executionResult.executionStatus === "Internal Execution Error")
      ) {
        const infraErr = new Error(
          executionResult.message ||
            `Execution infrastructure error (${executionResult.executionStatus}). No candidate performance score was assigned.`
        );
        infraErr.failedStage = "EXECUTING_TEST_CASES";
        infraErr.errorCategory = "execution_infrastructure_error";
        infraErr.retryable = false;
        throw infraErr;
      }

      // Persist completed test case results immediately so retries never re-run passed execution!
      job.preservedArtifacts = {
        ...(job.preservedArtifacts || {}),
        executionResult,
      };
      if (typeof job.markModified === "function") job.markModified("preservedArtifacts");

      currentStage = "ANALYZING_PLAGIARISM";
      await transitionStage(job, "ANALYZING_PLAGIARISM", {
        message: "Recording plagiarism and behavioral integrity evidence...",
      });

      if (integSettled.status === "rejected") {
        // Plagiarism failure is isolated — preserve execution results and fail stage cleanly so it can be retried
        const err = integSettled.reason;
        err.failedStage = "ANALYZING_PLAGIARISM";
        err.errorCategory = err.errorCategory || "plagiarism_error";
        err.retryable = true;
        throw err;
      }
      integrityEvaluation = integSettled.value;
      job.preservedArtifacts = {
        ...(job.preservedArtifacts || {}),
        executionResult,
        integrityEvaluation,
      };
      if (typeof job.markModified === "function") job.markModified("preservedArtifacts");
    } else {
      // Text / Voice: run plagiarism & behavioral integrity stage
      currentStage = "ANALYZING_PLAGIARISM";
      await transitionStage(job, "ANALYZING_PLAGIARISM", {
        message: "Analyzing text/transcript originality and integrity evidence...",
      });
      if (!integrityEvaluation) {
        try {
          integrityEvaluation = await withStageTimeout(
            runIntegrity({
              answerType,
              answerText: sub.answerText || "",
              question,
              questionKey: question.questionKey || question.externalId,
              userId: job.userId,
              sessionId: job.interviewId,
              telemetry: sub.telemetry || null,
            }),
            STAGE_TIMEOUTS_MS.ANALYZING_PLAGIARISM,
            "ANALYZING_PLAGIARISM"
          );
          job.preservedArtifacts = {
            ...(job.preservedArtifacts || {}),
            integrityEvaluation,
          };
          if (typeof job.markModified === "function") job.markModified("preservedArtifacts");
        } catch (integErr) {
          integErr.failedStage = "ANALYZING_PLAGIARISM";
          integErr.retryable = true;
          throw integErr;
        }
      }
    }

    // Stage 6: GEMINI_EVALUATION
    currentStage = "GEMINI_EVALUATION";
    await transitionStage(job, "GEMINI_EVALUATION", {
      message: "Evaluating submission with Google Gemini AI...",
    });

    const geminiOut = await evaluateWithGemini({
      answerType,
      question,
      submissionText: rawContent,
      language: answerType === "coding" ? sub.language || "python" : null,
      executionResult,
      integrityEvidence: integrityEvaluation,
      audioMetrics: sub.audioMetrics?.isMeasured ? sub.audioMetrics : null,
      referenceSolution: question.sampleAnswer || question.answerText || question.evaluationGuideline || null,
      timeoutMs: STAGE_TIMEOUTS_MS.GEMINI_EVALUATION,
      geminiCaller,
    });

    // Stage 7: VALIDATING_AI_RESPONSE
    currentStage = "VALIDATING_AI_RESPONSE";
    await transitionStage(job, "VALIDATING_AI_RESPONSE", {
      message: "Validating structured Gemini JSON response...",
    });

    if (!geminiOut.ok) {
      const err = new Error(geminiOut.failureReason || "Gemini evaluation failed");
      err.failedStage =
        geminiOut.errorCategory === "invalid_json" || geminiOut.errorCategory === "schema_validation_failed"
          ? "VALIDATING_AI_RESPONSE"
          : "GEMINI_EVALUATION";
      err.errorCategory = geminiOut.errorCategory || "provider_error";
      err.retryable = Boolean(geminiOut.retryable);
      err.attempts = geminiOut.attempts || 1;
      throw err;
    }

    // Stage 8: CALCULATING_SCORES
    currentStage = "CALCULATING_SCORES";
    await transitionStage(job, "CALCULATING_SCORES", {
      message: "Computing final validated scores and integrity risk...",
    });
    const ev = geminiOut.data;

    // Stage 9: SAVING_REPORT
    currentStage = "SAVING_REPORT";
    await transitionStage(job, "SAVING_REPORT", {
      message: "Persisting final evaluation report to MongoDB...",
    });

    const { originalityDoc, policy } = persistEvaluationToInterviewDoc(interview, question, {
      answerType,
      submission: sub,
      submissionHash: job.submissionHash,
      executionResult,
      integrityEvaluation,
      evaluation: ev,
      evaluationModel: geminiOut.evaluationModel,
    });

    if (typeof interview.save === "function") {
      await interview.save();
    }

    // Non-blocking achievement sync
    const syncAch = onAchievementsSync || syncAndGetUserAchievements;
    Promise.resolve(syncAch(job.userId)).catch(() => {});

    // Stage 10: COMPLETED
    const totalMs = Date.now() - jobStart;
    job.status = "completed";
    job.completedAt = new Date();
    job.failure = { failedStage: null, errorCategory: null, failureReason: null, retryable: false, attempts: geminiOut.attempts || 1 };
    job.stageTimingsMs = { ...(job.stageTimingsMs || {}), totalMs };
    const finalReviewStatus = policy?.disqualified
      ? "disqualified"
      : policy?.enforcedIntegrityRiskLevel === "HIGH"
      ? "flagged"
      : "clear";
    job.result = {
      evaluationStatus: "completed",
      evaluationVersion: EVALUATION_VERSION,
      evaluationModel: geminiOut.evaluationModel,
      interview: typeof interview.toObject === "function" ? interview.toObject() : interview,
      aiEvaluation: {
        ...ev,
        rawTechnicalScore: policy?.rawTechnicalScore ?? ev.technicalScore,
        technicalScore: policy?.rawTechnicalScore ?? ev.technicalScore,
        overallScore: policy?.disqualified ? 0 : ev.technicalScore,
        finalScore: policy?.finalScore ?? ev.technicalScore,
        verdict: policy?.verdict || "EVALUATED",
        disqualified: Boolean(policy?.disqualified),
        integrityViolation: Boolean(policy?.integrityViolation),
        violationReason: policy?.violationReason || null,
        skipFollowUpQuestions: Boolean(policy?.skipFollowUpQuestions),
        integrityRiskLevel: policy?.enforcedIntegrityRiskLevel || ev.integrityRiskLevel,
        summary: ev.finalInterviewerFeedback,
        improvements: ev.improvementSuggestions,
        originality: originalityDoc,
        reviewStatus: finalReviewStatus,
      },
      policyEnforcement: policy || null,
      executionResult,
      originality: originalityDoc,
      integrityEvaluation: question.integrityEvaluation,
      reviewStatus: finalReviewStatus,
    };

    await transitionStage(job, "COMPLETED", { message: `Evaluation completed in ${totalMs}ms.` });
    await syncSubmissionRecord(job.submissionId, {
      evaluationStatus: "COMPLETED",
      executionResults: executionResult,
      integrityTelemetry: question.integrityEvaluation,
      evaluationResult: {
        ...ev,
        rawTechnicalScore: policy?.rawTechnicalScore ?? ev.technicalScore,
        finalScore: policy?.finalScore ?? ev.technicalScore,
        verdict: policy?.verdict || "EVALUATED",
        integrityViolation: Boolean(policy?.integrityViolation),
        violationReason: policy?.violationReason || null,
      },
      failureReason: null,
    });
    return job;
  } catch (err) {
    const failedStage = err.failedStage || currentStage || "GEMINI_EVALUATION";
    const totalMs = Date.now() - jobStart;
    console.error(
      `[EvalQueue][${job.evaluationId}] FAILED at ${failedStage} (${totalMs}ms) [${err.errorCategory || "error"}]: ${err.message}`
    );

    job.status = "failed";
    job.stageTimingsMs = { ...(job.stageTimingsMs || {}), totalMs };
    job.failure = {
      failedStage,
      errorCategory: err.errorCategory || "evaluation_error",
      failureReason: err.message || "Evaluation pipeline failed.",
      retryable: err.retryable !== false,
      attempts: err.attempts || (job.retryCount || 0) + 1,
    };

    await syncSubmissionRecord(job.submissionId, {
      evaluationStatus: "FAILED",
      executionResults: job.preservedArtifacts?.executionResult || null,
      integrityTelemetry: job.preservedArtifacts?.integrityEvaluation || null,
      failureReason: job.failure.failureReason,
    });

    try {
      await transitionStage(job, "FAILED", { message: job.failure.failureReason });
    } catch (_saveErr) {
      // DB itself may have failed; keep in-memory state accurate
    }
    return job;
  }
}

function scheduleWorkerDrain() {
  while (activeWorkers.size < MAX_CONCURRENT_JOBS && pendingQueue.length > 0) {
    const nextEvalId = pendingQueue.shift();
    if (!nextEvalId || activeWorkers.has(nextEvalId)) continue;
    activeWorkers.add(nextEvalId);

    setImmediate(async () => {
      try {
        const job = await EvaluationJob.findOne({ evaluationId: nextEvalId });
        if (job && job.status === "active") {
          job.lockedAt = new Date();
          await job.save();
          await executeEvaluationJob(job);
        }
      } catch (err) {
        console.error(`[EvalQueue] Worker error for ${nextEvalId}:`, err.message);
      } finally {
        activeWorkers.delete(nextEvalId);
        scheduleWorkerDrain();
      }
    });
  }
}

/**
 * Enqueues a new persistent EvaluationJob (or returns an existing active/completed job
 * for the same submissionHash to guarantee idempotency).
 */
export async function enqueueEvaluationJob({
  interviewId,
  userId,
  questionId = "q-0",
  questionIndex = 0,
  answerType = "coding",
  submission = {},
  autoStartWorker = true,
}) {
  const canonicalUpperType =
    answerType === "coding" || answerType === "CODE"
      ? "CODE"
      : answerType === "voice" || answerType === "VOICE"
      ? "VOICE"
      : "TEXT";
  const internalType =
    canonicalUpperType === "CODE" ? "coding" : canonicalUpperType === "VOICE" ? "voice" : "text";

  const sourceCode = String(submission.sourceCode ?? submission.code ?? "");
  const programmingLanguage = submission.programmingLanguage || submission.language || (internalType === "coding" ? "python" : null);
  const textAnswer = String(submission.textAnswer ?? (internalType === "text" ? submission.answerText ?? "" : ""));
  const voiceTranscript = String(submission.voiceTranscript ?? (internalType === "voice" ? submission.answerText ?? "" : ""));

  const rawContent =
    internalType === "coding"
      ? sourceCode
      : internalType === "voice"
      ? voiceTranscript
      : textAnswer;

  const submissionHash = computeSubmissionHash({
    sessionId: String(interviewId),
    questionIndex,
    answerType: internalType,
    language: internalType === "coding" ? programmingLanguage || "python" : "",
    content: rawContent,
  });

  // Idempotent duplicate submission check
  const existing = await EvaluationJob.findOne({
    interviewId,
    questionIndex,
    submissionHash,
    status: { $in: ["active", "completed"] },
  }).sort({ createdAt: -1 });

  if (existing) {
    return { job: existing, submissionId: existing.submissionId || null, duplicatePrevented: true };
  }

  const evaluationId = generateEvaluationId();
  const submissionId = generateSubmissionId();
  const now = new Date();

  // Guarantee unified Submission persistence BEFORE starting background evaluation
  if (mongoose.connection.readyState === 1) {
    await Submission.create({
      submissionId,
      sessionId: interviewId,
      userId,
      questionId: String(questionId || `q-${questionIndex}`),
      questionIndex,
      answerType: canonicalUpperType,
      sourceCode,
      programmingLanguage,
      textAnswer,
      voiceTranscript,
      audioMetrics: submission.audioMetrics || null,
      integrityTelemetry: submission.telemetry || null,
      evaluationStatus: "QUEUED",
      evaluationResult: null,
      submissionHash,
      evaluationId,
    });
  }

  const job = await EvaluationJob.create({
    evaluationId,
    submissionId,
    interviewId,
    userId,
    questionIndex,
    answerType: internalType,
    submissionHash,
    status: "active",
    stage: "QUEUED",
    stageHistory: [
      {
        stage: "SUBMISSION_RECEIVED",
        startedAt: now,
        completedAt: now,
        durationMs: 0,
        status: "completed",
        message: `Submission ${submissionId} validated and persisted.`,
      },
      {
        stage: "QUEUED",
        startedAt: now,
        completedAt: null,
        durationMs: null,
        status: "running",
        message: "Queued for asynchronous evaluation worker.",
      },
    ],
    submission: {
      code: sourceCode,
      sourceCode,
      language: programmingLanguage || "python",
      programmingLanguage: programmingLanguage || "python",
      answerText: internalType === "voice" ? voiceTranscript : textAnswer,
      textAnswer,
      voiceTranscript,
      audioMetrics: submission.audioMetrics || null,
      telemetry: submission.telemetry || null,
    },
  });

  if (autoStartWorker) {
    pendingQueue.push(evaluationId);
    scheduleWorkerDrain();
  }

  return { job, submissionId, duplicatePrevented: false };
}

/**
 * Retries a failed EvaluationJob while preserving completed artifacts (e.g. sandbox test results).
 */
export async function retryQueuedEvaluationJob(evaluationId, userId, { autoStartWorker = true } = {}) {
  const job = await EvaluationJob.findOne({ evaluationId, userId });
  if (!job) return null;
  if (job.status === "completed") return job;

  job.status = "active";
  job.retryCount = (job.retryCount || 0) + 1;
  job.failure = { failedStage: null, errorCategory: null, failureReason: null, retryable: true, attempts: job.retryCount };
  await transitionStage(job, "QUEUED", {
    message: `Re-queued for retry #${job.retryCount} (preserving completed artifacts).`,
  });

  if (autoStartWorker) {
    pendingQueue.push(job.evaluationId);
    scheduleWorkerDrain();
  }
  return job;
}

/**
 * Server-restart recovery: resumes any EvaluationJobs left in `status: "active"` in MongoDB.
 */
export async function recoverStaleEvaluationJobs() {
  if (mongoose.connection.readyState !== 1) return 0;
  try {
    const staleJobs = await EvaluationJob.find({ status: "active" })
      .sort({ createdAt: 1 })
      .limit(50);

    for (const job of staleJobs) {
      if (!activeWorkers.has(job.evaluationId) && !pendingQueue.includes(job.evaluationId)) {
        pendingQueue.push(job.evaluationId);
      }
    }
    if (staleJobs.length > 0) {
      console.log(`[EvalQueue] Recovering ${staleJobs.length} in-flight evaluation job(s) after server restart.`);
      scheduleWorkerDrain();
    }
    return staleJobs.length;
  } catch (err) {
    console.warn("[EvalQueue] Recovery scan skipped:", err.message);
    return 0;
  }
}
