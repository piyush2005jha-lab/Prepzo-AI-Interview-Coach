/**
 * Prepzo Plagiarism & Behavioral Integrity Analysis Service
 *
 * Computes independent integrity metrics (separate from technical score) across
 * coding, text, and voice submissions.
 *
 * Honesty & Fairness Invariants:
 * - Never fabricates plagiarism percentages when no reference/corpus exists.
 * - Never presents paste activity or similarity alone as conclusive proof of cheating.
 * - Never claims an answer was copied from ChatGPT/Gemini/external websites without evidence.
 * - Never infers cheating solely from fluent speech, pauses, accent, or memorized knowledge.
 */

import mongoose from "mongoose";
import Question from "../../models/Question.js";
import {
  evaluateCodeOriginalityPipeline,
  evaluateVoiceOriginalityAndRelevancePipeline,
  compareTwoCodeSubmissions,
  detectPromptInjection,
} from "../originality/originality.service.js";
import { analyzeHybridCodeSimilarity } from "./codePlagiarismEngine.service.js";

/**
 * Normalizes disclosed client behavioral telemetry safely.
 */
export function normalizeBehavioralTelemetry(raw = null) {
  if (!raw || typeof raw !== "object") {
    return {
      hasTelemetry: false,
      consentGiven: false,
      pasteEvents: 0,
      pastedChars: null,
      manualTypedChars: null,
      pastePercentage: null,
      tabSwitches: 0,
      unusualInsertions: 0,
      codeHistorySnapshots: 0,
      answerDurationSec: null,
    };
  }

  const pasteEvents = Math.max(0, Number(raw.pasteEvents) || 0);
  const rawPastedChars = raw.pastedChars ?? raw.pastedCharacters;
  const pastedChars =
    typeof rawPastedChars === "number" && Number.isFinite(rawPastedChars)
      ? Math.max(0, Math.round(rawPastedChars))
      : null;
  const rawManualTypedChars = raw.manualTypedChars ?? raw.typedCharacters ?? raw.manualTypingChars;
  const manualTypedChars =
    typeof rawManualTypedChars === "number" && Number.isFinite(rawManualTypedChars)
      ? Math.max(0, Math.round(rawManualTypedChars))
      : null;
  const rawPastePct = raw.pastePercentage;
  const pastePercentage =
    typeof rawPastePct === "number" && Number.isFinite(rawPastePct)
      ? Math.max(0, Math.min(100, Math.round(rawPastePct)))
      : null;
  const tabSwitches = Math.max(0, Number(raw.tabSwitches) || 0);
  const unusualInsertions = Math.max(0, Number(raw.unusualInsertions) || 0);
  const codeHistorySnapshots = Array.isArray(raw.codeHistory)
    ? raw.codeHistory.length
    : Array.isArray(raw.codeTimeline)
    ? raw.codeTimeline.length
    : Math.max(0, Number(raw.codeHistorySnapshots) || 0);
  const answerDurationSec =
    typeof raw.answerDurationSec === "number" && Number.isFinite(raw.answerDurationSec)
      ? Math.max(0, raw.answerDurationSec)
      : null;

  const hasTelemetry =
    pastePercentage !== null ||
    pastedChars !== null ||
    manualTypedChars !== null ||
    raw.pasteEvents !== undefined ||
    raw.tabSwitches !== undefined ||
    codeHistorySnapshots > 0 ||
    answerDurationSec !== null;

  return {
    hasTelemetry,
    consentGiven: Boolean(raw.consentGiven ?? true),
    pasteEvents,
    pastedChars,
    manualTypedChars,
    pastePercentage,
    tabSwitches,
    unusualInsertions,
    codeHistorySnapshots,
    answerDurationSec,
  };
}

/**
 * Runs deterministic plagiarism + behavioral integrity evaluation for ANY submission type
 * (coding, text, or voice) and produces an independent Integrity Evaluation object.
 */
export async function analyzeSubmissionIntegrity({
  answerType = "text",
  code = "",
  language = "python",
  answerText = "",
  question = null,
  questionKey = null,
  userId = null,
  sessionId = null,
  comparisonCorpus = [],
  telemetry = null,
  registerInStore = true,
}) {
  const normTelemetry = normalizeBehavioralTelemetry(telemetry);
  const rawSubmission = answerType === "coding" ? String(code || "") : String(answerText || "");
  const injectionCheck = detectPromptInjection(rawSubmission);

  let originalityReport = null;
  let relevanceReport = null;
  let hybridCodeReport = null;
  let measuredPlagiarismSimilarity = null;
  let comparisonSourceCount = 0;

  if (answerType === "coding") {
    const starterCode = question?.starterCode?.[String(language).toLowerCase()] || "";
    const normLang = String(language || "python").toLowerCase();
    let effectiveCorpus = Array.isArray(comparisonCorpus) ? [...comparisonCorpus] : [];

    // Automatically hydrate persisted language-specific MIT reference solution from MongoDB when available
    if (effectiveCorpus.length === 0) {
      let refCode = question?.referenceSolutions?.[normLang] || null;
      if (!refCode && mongoose.connection?.readyState === 1) {
        const qKey = questionKey || question?.questionKey || question?.externalId;
        if (qKey) {
          try {
            const dbQ = await Question.findOne({
              $or: [{ questionKey: qKey }, { externalId: qKey }],
            })
              .select("+referenceSolutions")
              .lean();
            refCode = dbQ?.referenceSolutions?.[normLang] || null;
          } catch {
            // non-fatal during offline tests
          }
        }
      }
      if (refCode && String(refCode).trim().length > 15) {
        effectiveCorpus.push({
          sourceId: `db-ref-${questionKey || question?.questionKey || "dsa"}-${normLang}`,
          sourceProvenance: "verified_reference_corpus",
          code: String(refCode),
          language: normLang,
        });
      }
    }

    const [origPipe, hybridSim] = await Promise.all([
      evaluateCodeOriginalityPipeline({
        code: rawSubmission,
        language,
        questionKey: questionKey || question?.questionKey || question?.externalId,
        userId,
        sessionId,
        question,
        comparisonCorpus: effectiveCorpus,
        registerInStore,
      }),
      analyzeHybridCodeSimilarity({
        code: rawSubmission,
        starterCode,
        language,
        questionId: questionKey || question?.questionKey || question?.externalId,
        comparisonCorpus: effectiveCorpus,
      }),
    ]);

    originalityReport = origPipe;
    hybridCodeReport = hybridSim;
    comparisonSourceCount = Math.max(
      originalityReport?.comparisonSourceCount || 0,
      hybridCodeReport?.comparisonSourceCount || 0,
      effectiveCorpus.length
    );

    if (hybridCodeReport?.overallSimilarity !== null && hybridCodeReport?.overallSimilarity !== undefined) {
      measuredPlagiarismSimilarity = Math.round(hybridCodeReport.overallSimilarity);
    } else if (
      comparisonSourceCount > 0 &&
      typeof originalityReport?.similarityScore === "number" &&
      Number.isFinite(originalityReport.similarityScore)
    ) {
      measuredPlagiarismSimilarity = Math.round(originalityReport.similarityScore);
    }

    // Direct AST/token/identifier-renamed comparison fallback
    if (Array.isArray(comparisonCorpus) && comparisonCorpus.length > 0) {
      let maxDirectSim = measuredPlagiarismSimilarity ?? 0;
      for (const entry of comparisonCorpus) {
        const refCode = String(entry?.code || entry?.source || "");
        if (!refCode.trim()) continue;
        const cmp = compareTwoCodeSubmissions(rawSubmission, refCode, language);
        const simPct = Math.round((cmp?.combinedScore ?? cmp?.tokenSimilarity ?? 0) * (cmp?.combinedScore <= 1 ? 100 : 1));
        if (Number.isFinite(simPct) && simPct > maxDirectSim) {
          maxDirectSim = simPct;
        }
      }
      measuredPlagiarismSimilarity = Math.max(0, Math.min(100, maxDirectSim));
    }
  } else {
    const pipelineOut = await evaluateVoiceOriginalityAndRelevancePipeline({
      answerText: rawSubmission,
      questionText: question?.questionText || question?.description || "",
      questionKey: questionKey || question?.questionKey || question?.externalId,
      questionType: question?.questionType || answerType,
      difficulty: question?.difficulty || "Medium",
      expectedConcepts: question?.expectedConcepts || [],
      userId,
      sessionId,
      question,
      comparisonCorpus,
      registerInStore,
    });
    originalityReport = pipelineOut.originality;
    relevanceReport = pipelineOut.relevanceEvaluation;
    comparisonSourceCount = originalityReport?.comparisonSourceCount || 0;
    if (
      comparisonSourceCount > 0 &&
      typeof originalityReport?.similarityScore === "number" &&
      Number.isFinite(originalityReport.similarityScore)
    ) {
      measuredPlagiarismSimilarity = Math.round(originalityReport.similarityScore);
    }
  }

  // Build transparent evidence list & compute independent integrity risk score
  const supportingEvidence = [];
  const suspiciousActivities = [];
  let riskPoints = 0;
  let evidenceSignalsCount = 0;

  if (comparisonSourceCount > 0 && measuredPlagiarismSimilarity !== null) {
    evidenceSignalsCount++;
    supportingEvidence.push(
      `Measured similarity against ${comparisonSourceCount} reference/corpus source(s): ${measuredPlagiarismSimilarity}%.`
    );
    if (measuredPlagiarismSimilarity >= 85) {
      riskPoints += 50;
      suspiciousActivities.push(
        `High structural/token similarity (${measuredPlagiarismSimilarity}%) against reference or prior corpus.`
      );
    } else if (measuredPlagiarismSimilarity >= 65) {
      riskPoints += 25;
      suspiciousActivities.push(
        `Moderate similarity (${measuredPlagiarismSimilarity}%) detected against comparison corpus.`
      );
    }
  } else {
    supportingEvidence.push(
      "No reference/peer comparison corpus was available for automated similarity matching; similarity percentage is reported as unmeasured (null)."
    );
  }

  // Behavioral telemetry evidence (disclosed session telemetry only)
  if (normTelemetry.hasTelemetry) {
    evidenceSignalsCount++;
    if (normTelemetry.pastePercentage !== null) {
      supportingEvidence.push(`Measured clipboard paste share: ${normTelemetry.pastePercentage}% (${normTelemetry.pasteEvents} paste event(s)).`);
      if (normTelemetry.pastePercentage >= 80) {
        riskPoints += 45;
        suspiciousActivities.push(
          `High clipboard paste activity (${normTelemetry.pastePercentage}% of submission pasted); significant integrity signal requiring review (not standalone proof of misconduct).`
        );
      } else if (normTelemetry.pastePercentage >= 40) {
        riskPoints += 20;
        suspiciousActivities.push(`Substantial clipboard paste activity (${normTelemetry.pastePercentage}% pasted).`);
      }
    } else if (normTelemetry.pasteEvents >= 3) {
      riskPoints += 15;
      suspiciousActivities.push(`Multiple clipboard paste events recorded (${normTelemetry.pasteEvents}).`);
    }

    if (normTelemetry.tabSwitches >= 5) {
      riskPoints += 20;
      suspiciousActivities.push(`Frequent tab switching recorded (${normTelemetry.tabSwitches} switches).`);
    } else if (normTelemetry.tabSwitches >= 2) {
      riskPoints += 8;
      supportingEvidence.push(`Tab switches recorded: ${normTelemetry.tabSwitches}.`);
    }

    if (normTelemetry.unusualInsertions > 0) {
      riskPoints += 15;
      suspiciousActivities.push(`Unusual bulk code insertion pattern detected (${normTelemetry.unusualInsertions} event(s)).`);
    }
  } else {
    supportingEvidence.push("Session behavioral telemetry (paste/tab-switch/history) was not captured for this submission.");
  }

  // Prompt injection attempt detection
  if (injectionCheck?.detected) {
    evidenceSignalsCount++;
    riskPoints += 40;
    suspiciousActivities.push("Prompt-injection attempt detected inside candidate submission text/code.");
    supportingEvidence.push(
      `Prompt-injection pattern detected (${(injectionCheck.patterns || []).slice(0, 2).join(", ") || "instruction override"}).`
    );
  }

  const integrityRiskScore = Math.max(0, Math.min(100, riskPoints));

  // Classify integrity risk level honestly
  let integrityRiskLevel = "LOW";
  if (evidenceSignalsCount === 0) {
    integrityRiskLevel = "INCONCLUSIVE";
  } else if (integrityRiskScore >= 60) {
    integrityRiskLevel = "HIGH";
  } else if (integrityRiskScore >= 25) {
    integrityRiskLevel = "MODERATE";
  } else {
    integrityRiskLevel = "LOW";
  }

  const evidenceCoverage =
    evidenceSignalsCount >= 2 ? "HIGH" : evidenceSignalsCount === 1 ? "PARTIAL" : "LIMITED";
  const analysisConfidence =
    evidenceSignalsCount >= 2 ? 85 : evidenceSignalsCount === 1 ? 65 : 35;

  const externalAssistanceRisk =
    integrityRiskLevel === "HIGH"
      ? "Elevated risk signals observed (requires human review; not conclusive proof)"
      : integrityRiskLevel === "MODERATE"
      ? "Moderate integrity signals observed"
      : integrityRiskLevel === "INCONCLUSIVE"
      ? "Inconclusive — insufficient telemetry and comparison corpus"
      : "Low risk based on available evidence";

  const originalityAssessment =
    integrityRiskLevel === "HIGH"
      ? "Significant overlap or paste signals detected; flagged for review."
      : integrityRiskLevel === "MODERATE"
      ? "Some similarity or behavioral signals noted; review recommended."
      : integrityRiskLevel === "INCONCLUSIVE"
      ? "Limited comparison/telemetry evidence available; originality assessment is inconclusive."
      : "No significant plagiarism or external-assistance signals detected in available evidence.";

  const missingEvidence = [];
  if (comparisonSourceCount === 0) {
    missingEvidence.push("No verified reference solutions or historical corpus available for similarity comparison.");
  }
  if (!normTelemetry.hasTelemetry) {
    missingEvidence.push("No real-time editor paste/typing telemetry was captured for this submission.");
  }

  return {
    measuredPlagiarismSimilarity,
    codeSimilarityPercentage: answerType === "coding" ? measuredPlagiarismSimilarity : null,
    originalityAssessment,
    pastePercentage: normTelemetry.pastePercentage,
    retainedPastedCodePercentage: answerType === "coding" ? normTelemetry.pastePercentage : null,
    questionRelevanceScore:
      typeof relevanceReport?.score === "number"
        ? Math.round((relevanceReport.score / (relevanceReport.maxScore || 20)) * 100)
        : null,
    aiAuthorshipAssessment: hybridCodeReport?.aiStylistic || null,
    similarityBreakdown: hybridCodeReport
      ? {
          exactHashMatch: hybridCodeReport.exactHashMatch,
          exactMatchScore: hybridCodeReport.exactMatchScore,
          tokenSimilarity: hybridCodeReport.tokenSimilarity,
          astSimilarity: hybridCodeReport.astSimilarity,
          semanticSimilarity: hybridCodeReport.semanticSimilarity,
          matchedReference: hybridCodeReport.matchedReference,
          isCanonicalShortAlgorithm: hybridCodeReport.isCanonicalShortAlgorithm,
        }
      : null,
    conceptualUnderstandingScore: null, // Unverified until follow-up comprehension is assessed
    followUpAssessmentScore: null,
    independentProblemSolvingScore: null,
    missingEvidence,
    externalAssistanceRisk,
    integrityRiskScore,
    integrityRiskLevel,
    analysisConfidence,
    evidenceCoverage,
    supportingEvidence,
    suspiciousActivities,
    promptInjectionDetected: Boolean(injectionCheck?.detected),
    telemetry: normTelemetry,
    rawOriginalityReport: originalityReport,
    rawRelevanceReport: relevanceReport,
    checkedAt: new Date().toISOString(),
  };
}
