/**
 * Prepzo Centralized Strict Interview Integrity Enforcement Engine
 *
 * Independently enforces disclosed strict interview rules AFTER Gemini evaluation
 * and deterministic execution/integrity analysis.
 *
 * Core Invariants:
 * 1. Gemini MUST NOT be able to override a verified integrity violation by assigning high technical marks.
 * 2. When a verified policy violation occurs (complete prohibited paste, confirmed plagiarism,
 *    or corroborated external assistance):
 *    - finalScore = 0
 *    - verdict = "DISQUALIFIED"
 *    - integrityViolation = true
 *    - rawTechnicalScore is preserved separately for reference
 *    - skipFollowUpQuestions = true (no mandatory follow-up for confirmed disqualification)
 * 3. NEVER disqualify solely because an AI stylistic classifier predicts AI-generated content.
 * 4. NEVER fabricate plagiarism scores or disqualify when telemetry & comparison corpus are missing.
 */

function toFiniteNumber(val) {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

/**
 * Evaluates all measured evidence signals and enforces Prepzo's strict interview integrity policy.
 *
 * @param {object} params
 * @param {string} params.answerType - "coding" | "text" | "voice"
 * @param {number|null} params.rawTechnicalScore - Original technical score (0..100) from execution + Gemini
 * @param {object|null} params.integrityEvaluation - Output of analyzeSubmissionIntegrity
 * @param {object|null} params.geminiEvaluation - Optional validated Gemini evaluation object
 * @returns {object} Strict enforcement decision + audit trail
 */
export function enforceStrictIntegrityPolicy({
  answerType = "coding",
  rawTechnicalScore = null,
  integrityEvaluation = null,
  geminiEvaluation = null,
} = {}) {
  const preservedTechnicalScore =
    toFiniteNumber(rawTechnicalScore) !== null
      ? Math.max(0, Math.min(100, Math.round(rawTechnicalScore)))
      : toFiniteNumber(geminiEvaluation?.technicalScore) !== null
      ? Math.max(0, Math.min(100, Math.round(geminiEvaluation.technicalScore)))
      : null;

  const integ = integrityEvaluation && typeof integrityEvaluation === "object" ? integrityEvaluation : {};
  const telemetry = integ.telemetry && typeof integ.telemetry === "object" ? integ.telemetry : {};
  const simBreakdown =
    integ.similarityBreakdown && typeof integ.similarityBreakdown === "object"
      ? integ.similarityBreakdown
      : {};

  const pastePercentage =
    toFiniteNumber(integ.pastePercentage) ??
    toFiniteNumber(integ.retainedPastedCodePercentage) ??
    toFiniteNumber(telemetry.pastePercentage);

  const pasteEvents = Math.max(0, Number(telemetry.pasteEvents) || 0);
  const manualTypedChars = toFiniteNumber(telemetry.manualTypedChars);
  const unusualInsertions = Math.max(0, Number(telemetry.unusualInsertions) || 0);
  const tabSwitches = Math.max(0, Number(telemetry.tabSwitches) || 0);
  const hasTelemetry = Boolean(telemetry.hasTelemetry || pastePercentage !== null);

  const measuredSimilarity =
    toFiniteNumber(integ.codeSimilarityPercentage) ??
    toFiniteNumber(integ.measuredPlagiarismSimilarity) ??
    toFiniteNumber(geminiEvaluation?.measuredPlagiarismSimilarity);

  const comparisonSourceCount = Math.max(
    0,
    Number(integ.rawOriginalityReport?.comparisonSourceCount) || 0,
    Number(simBreakdown?.matchedReference ? 1 : 0)
  );
  const exactHashMatch = Boolean(simBreakdown.exactHashMatch);
  const tokenSimilarity = toFiniteNumber(simBreakdown.tokenSimilarity);
  const astSimilarity = toFiniteNumber(simBreakdown.astSimilarity);
  const isCanonicalShort = Boolean(simBreakdown.isCanonicalShortAlgorithm);
  const promptInjectionDetected = Boolean(integ.promptInjectionDetected);

  // Evidence-based disqualification checks (NEVER solely from AI stylistic classifier!)
  let integrityViolation = false;
  let violationCategory = null;
  let violationReason = null;
  const enforcementEvidence = [];

  // 1. Confirmed plagiarism via exact hash or very high structural/token similarity against a real reference/corpus
  const isConfirmedExactPlagiarism =
    exactHashMatch && !isCanonicalShort && comparisonSourceCount > 0;
  const isConfirmedHighSimPlagiarism =
    comparisonSourceCount > 0 &&
    measuredSimilarity !== null &&
    measuredSimilarity >= 90 &&
    !isCanonicalShort &&
    ((tokenSimilarity !== null && tokenSimilarity >= 85) ||
      (astSimilarity !== null && astSimilarity >= 85) ||
      (pastePercentage !== null && pastePercentage >= 50) ||
      answerType !== "coding");

  // 2. Complete prohibited paste (verified editor/input telemetry with zero/negligible manual typing)
  const isCompleteProhibitedPaste =
    hasTelemetry &&
    pastePercentage !== null &&
    ((pastePercentage >= 90 &&
      manualTypedChars !== null &&
      manualTypedChars === 0 &&
      (pasteEvents >= 1 || unusualInsertions >= 1)) ||
      (pastePercentage >= 95 &&
        (pasteEvents >= 1 || unusualInsertions >= 1) &&
        (manualTypedChars === null || manualTypedChars <= 5)));

  // 3. Verified prohibited external assistance (multiple corroborated hard signals)
  const isCorroboratedExternalAssistance =
    (hasTelemetry &&
      pastePercentage !== null &&
      pastePercentage >= 75 &&
      measuredSimilarity !== null &&
      measuredSimilarity >= 75 &&
      comparisonSourceCount > 0) ||
    (hasTelemetry &&
      pastePercentage !== null &&
      pastePercentage >= 80 &&
      tabSwitches >= 2 &&
      (manualTypedChars === 0 || unusualInsertions >= 1)) ||
    (promptInjectionDetected &&
      ((pastePercentage !== null && pastePercentage >= 50) ||
        (measuredSimilarity !== null && measuredSimilarity >= 75 && comparisonSourceCount > 0)));

  if (isCompleteProhibitedPaste && (isConfirmedExactPlagiarism || isConfirmedHighSimPlagiarism)) {
    integrityViolation = true;
    violationCategory = "CONFIRMED_PLAGIARISM_AND_PROHIBITED_PASTE";
    violationReason =
      answerType === "coding"
        ? `Complete prohibited code paste detected (${pastePercentage}% pasted, zero manual typing) with confirmed reference similarity (${measuredSimilarity}%).`
        : `Complete prohibited answer paste detected (${pastePercentage}% pasted) with confirmed corpus similarity (${measuredSimilarity}%).`;
    enforcementEvidence.push(
      `Retained paste rate: ${pastePercentage}% (${pasteEvents} paste event(s), manual typed chars: ${manualTypedChars ?? 0}).`,
      `Confirmed reference/corpus similarity: ${measuredSimilarity}%${exactHashMatch ? " (exact structural hash match)" : ""}.`
    );
  } else if (isCompleteProhibitedPaste) {
    integrityViolation = true;
    violationCategory = "COMPLETE_PROHIBITED_PASTE";
    violationReason =
      answerType === "coding"
        ? "Complete prohibited code paste detected."
        : "Complete prohibited answer paste detected.";
    enforcementEvidence.push(
      `Retained paste rate: ${pastePercentage}% across ${Math.max(1, pasteEvents || unusualInsertions)} paste/insertion event(s).`,
      manualTypedChars !== null
        ? `Manual typing recorded: ${manualTypedChars} character(s).`
        : "Zero or negligible manual typing detected."
    );
    if (tabSwitches > 0) {
      enforcementEvidence.push(`Tab switches recorded during session: ${tabSwitches}.`);
    }
  } else if (isConfirmedExactPlagiarism || isConfirmedHighSimPlagiarism) {
    integrityViolation = true;
    violationCategory = "CONFIRMED_PLAGIARISM";
    violationReason = `Confirmed plagiarism detected: submission matches a reference or prior corpus solution (${measuredSimilarity ?? 100}% similarity).`;
    enforcementEvidence.push(
      `Measured similarity against ${comparisonSourceCount} corpus source(s): ${measuredSimilarity ?? 100}%${exactHashMatch ? " (exact hash match)" : ""}.`
    );
    if (simBreakdown?.matchedReference?.sourceProvenance) {
      enforcementEvidence.push(`Matched reference category: ${simBreakdown.matchedReference.sourceProvenance}.`);
    }
  } else if (isCorroboratedExternalAssistance) {
    integrityViolation = true;
    violationCategory = "VERIFIED_EXTERNAL_ASSISTANCE";
    violationReason =
      "Verified prohibited external assistance detected based on corroborated paste, session, and similarity evidence.";
    if (pastePercentage !== null) {
      enforcementEvidence.push(`Retained paste rate: ${pastePercentage}% (${pasteEvents} paste event(s)).`);
    }
    if (measuredSimilarity !== null) {
      enforcementEvidence.push(`Corroborated similarity: ${measuredSimilarity}%.`);
    }
    if (tabSwitches > 0) {
      enforcementEvidence.push(`Tab switches recorded: ${tabSwitches}.`);
    }
    if (promptInjectionDetected) {
      enforcementEvidence.push("Prompt-injection attempt detected in submission.");
    }
  }

  // Enforce backend risk floor — Gemini cannot downgrade a verified policy violation
  const baseRiskLevel =
    integ.integrityRiskLevel || geminiEvaluation?.integrityRiskLevel || "INCONCLUSIVE";
  const enforcedRiskLevel = integrityViolation ? "HIGH" : baseRiskLevel;

  if (integrityViolation) {
    return {
      integrityViolation: true,
      disqualified: true,
      verdict: "DISQUALIFIED",
      violationCategory,
      violationReason,
      rawTechnicalScore: preservedTechnicalScore,
      finalScore: 0,
      enforcedIntegrityRiskLevel: "HIGH",
      skipFollowUpQuestions: true,
      requiresFollowUpVerification: false,
      independentProblemSolvingScore: 0,
      enforcementEvidence,
      policyVersion: "strict-v1.0",
    };
  }

  // Non-disqualified path: preserve technical score; allow optional/required follow-up only when HIGH/MODERATE risk without confirmed disqualification
  const needsFollowUp = enforcedRiskLevel === "HIGH" || enforcedRiskLevel === "MODERATE";
  return {
    integrityViolation: false,
    disqualified: false,
    verdict: enforcedRiskLevel === "HIGH" ? "REVIEW_REQUIRED" : "EVALUATED",
    violationCategory: null,
    violationReason: null,
    rawTechnicalScore: preservedTechnicalScore,
    finalScore: preservedTechnicalScore,
    enforcedIntegrityRiskLevel: enforcedRiskLevel,
    skipFollowUpQuestions: false,
    requiresFollowUpVerification: needsFollowUp,
    independentProblemSolvingScore: integ.independentProblemSolvingScore ?? null,
    enforcementEvidence: [],
    policyVersion: "strict-v1.0",
  };
}
