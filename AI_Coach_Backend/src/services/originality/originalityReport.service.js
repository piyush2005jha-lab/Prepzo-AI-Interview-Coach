/**
 * Prepzo Originality & Relevance Report Formatter Service
 *
 * Formats server-validated originality and relevance structures for API
 * responses, database storage, and frontend UI display.
 *
 * Privacy & Security Guarantees:
 * - Never leaks reference solution text or hidden test cases.
 * - Never exposes another candidate's userId, name, email, or raw submission.
 * - Never reports a failed, skipped, or insufficient_data check as "0% Original".
 */

export function getOriginalityDisplayBadge(originality = null) {
  if (!originality || typeof originality !== "object") {
    return {
      label: "Analysis unavailable",
      tone: "unavailable",
      showSimilarityPercentage: false,
      reviewWarning: null,
    };
  }

  const status = String(originality.status || "unavailable").toLowerCase();
  const sim =
    typeof originality.similarityScore === "number"
      ? Math.round(originality.similarityScore)
      : null;
  const isFlagged = Boolean(originality.isFlagged);

  const hasHardcodedFlag = Array.isArray(originality.flags)
    ? originality.flags.some((f) =>
        typeof f === "string"
          ? f.toLowerCase().includes("hardcoded")
          : f?.type === "hardcoded_solution"
      )
    : false;

  if (status === "pending" || status === "processing") {
    return {
      label: "Originality analysis pending",
      tone: "pending",
      showSimilarityPercentage: false,
      reviewWarning: null,
    };
  }

  if (status === "skipped") {
    return {
      label: "Skipped (no answer)",
      tone: "neutral",
      showSimilarityPercentage: false,
      reviewWarning: null,
    };
  }

  if (status === "insufficient_data") {
    return {
      label: "Insufficient comparison data",
      tone: "neutral",
      showSimilarityPercentage: false,
      reviewWarning: null,
    };
  }

  if (status === "unavailable" || status === "failed") {
    return {
      label: "Analysis unavailable",
      tone: "unavailable",
      showSimilarityPercentage: false,
      reviewWarning: null,
    };
  }

  if (hasHardcodedFlag) {
    return {
      label: "Manual review required",
      tone: "danger",
      showSimilarityPercentage: sim !== null,
      reviewWarning:
        "Suspicious hardcoded output or test-case bypass pattern detected. Flagged for review.",
    };
  }

  // If originality explicitly provides a calibrated semantic displayLabel, respect it
  if (originality.displayLabel && originality.displayLabel !== "Verified on server") {
    const dLabel = originality.displayLabel;
    if (dLabel === "Same-candidate match") {
      return {
        label: "Same-candidate match",
        tone: "warning",
        showSimilarityPercentage: sim !== null,
        reviewWarning: originality.reviewWarning || "Submission matches candidate's own previous attempt.",
      };
    }
    if (dLabel === "Reference-answer match") {
      return {
        label: "Reference-answer match",
        tone: "danger",
        showSimilarityPercentage: sim !== null,
        reviewWarning: originality.reviewWarning || "High similarity detected against Question Bank reference solution.",
      };
    }
    if (dLabel === "Cross-candidate match") {
      return {
        label: "Cross-candidate match",
        tone: "danger",
        showSimilarityPercentage: sim !== null,
        reviewWarning: originality.reviewWarning || "High similarity detected against another candidate's submission.",
      };
    }
    if (dLabel === "Potential similarity detected") {
      return {
        label: "Potential similarity detected",
        tone: "warning",
        showSimilarityPercentage: sim !== null,
        reviewWarning: null,
      };
    }
    if (dLabel === "No matches detected") {
      return {
        label: "No matches detected",
        tone: "success",
        showSimilarityPercentage: sim !== null,
        reviewWarning: null,
      };
    }
  }

  if (isFlagged && sim !== null && sim >= 75) {
    const srcCat = String(originality.matchedSourceCategory || "").toLowerCase();
    const isSame = srcCat.includes("same candidate");
    const isRef = srcCat.includes("reference") || srcCat.includes("sample");
    return {
      label: isSame
        ? "Same-candidate match"
        : isRef
        ? "Reference-answer match"
        : "Cross-candidate match",
      tone: isSame ? "warning" : "danger",
      showSimilarityPercentage: true,
      reviewWarning: isSame
        ? "Submission matches candidate's own previous attempt."
        : isRef
        ? "High similarity detected against Question Bank reference solution."
        : "High structural or textual similarity detected against other candidate submissions. Manual review recommended.",
    };
  }

  if (isFlagged) {
    return {
      label: "Manual review required",
      tone: "warning",
      showSimilarityPercentage: sim !== null,
      reviewWarning: "Submission triggered originality review flags.",
    };
  }

  if (sim !== null && sim >= 45) {
    return {
      label: "Potential similarity detected",
      tone: "warning",
      showSimilarityPercentage: true,
      reviewWarning: null,
    };
  }

  return {
    label: "No matches detected",
    tone: "success",
    showSimilarityPercentage: true,
    reviewWarning: null,
  };
}

/**
 * Sanitizes a code originality object before persisting or sending to client.
 */
export function formatCodeOriginalityReport(rawOriginality = null) {
  const base = rawOriginality || {
    status: "unavailable",
    similarityScore: 0,
    confidence: 0,
    isFlagged: false,
    matchedSources: [],
    analysis: {
      exactMatch: 0,
      tokenSimilarity: 0,
      astSimilarity: null,
      fingerprintSimilarity: 0,
    },
    flags: [],
    limitations: ["Originality analysis was not executed."],
    checkedAt: new Date(),
  };

  const badge = getOriginalityDisplayBadge(base);

  const sanitizedSources = Array.isArray(base.matchedSources)
    ? base.matchedSources.map((src) => ({
        category: src.category || src.sourceType || "unknown",
        sourceType: src.sourceType || "unknown",
        sourceCategory: src.sourceCategory || "Comparison Corpus",
        anonymizedReference: src.anonymizedReference || "anon_ref",
        similarityScore:
          typeof src.similarityScore === "number" ? Math.round(src.similarityScore) : 0,
        exactMatch: Boolean(src.exactMatch),
      }))
    : [];

  return {
    status: base.status || "unavailable",
    statusLabel: badge.label,
    displayLabel: badge.label,
    displayTone: badge.tone,
    showSimilarityPercentage: badge.showSimilarityPercentage,
    reviewWarning: badge.reviewWarning,
    explanation:
      badge.reviewWarning ||
      (Array.isArray(base.limitations) && base.limitations.length > 0
        ? base.limitations[0]
        : null),
    similarityScore:
      badge.showSimilarityPercentage && typeof base.similarityScore === "number"
        ? Math.round(base.similarityScore)
        : null,
    confidence:
      badge.showSimilarityPercentage && typeof base.confidence === "number"
        ? Math.round(base.confidence)
        : null,
    isFlagged: Boolean(base.isFlagged),
    matchedSources: sanitizedSources,
    matchedSourceCategory:
      sanitizedSources.length > 0 ? sanitizedSources[0].sourceCategory : "None",
    analysis: {
      exactMatch:
        typeof base.analysis?.exactMatch === "number"
          ? Math.round(base.analysis.exactMatch)
          : 0,
      tokenSimilarity:
        typeof base.analysis?.tokenSimilarity === "number"
          ? Math.round(base.analysis.tokenSimilarity)
          : 0,
      astSimilarity:
        typeof base.analysis?.astSimilarity === "number"
          ? Math.round(base.analysis.astSimilarity)
          : null,
      astAvailable:
        typeof base.analysis?.astAvailable === "boolean"
          ? base.analysis.astAvailable
          : base.analysis?.astSimilarity !== null &&
            base.analysis?.astSimilarity !== undefined,
      astStatus:
        base.analysis?.astStatus ||
        (base.analysis?.astSimilarity !== null &&
        base.analysis?.astSimilarity !== undefined
          ? "completed"
          : "unavailable"),
      fingerprintSimilarity:
        typeof base.analysis?.fingerprintSimilarity === "number"
          ? Math.round(base.analysis.fingerprintSimilarity)
          : 0,
    },
    flags: Array.isArray(base.flags) ? base.flags : [],
    limitations: Array.isArray(base.limitations) ? base.limitations : [],
    checkedAt: base.checkedAt || new Date(),
  };
}

/**
 * Sanitizes a voice/text originality object before persisting or sending to client.
 */
export function formatVoiceOriginalityReport(rawOriginality = null) {
  const base = rawOriginality || {
    status: "unavailable",
    similarityScore: 0,
    confidence: 0,
    isFlagged: false,
    matchedSources: [],
    analysis: {
      exactTextSimilarity: 0,
      ngramSimilarity: 0,
      semanticSimilarity: 0,
    },
    limitations: ["Voice originality analysis was not executed."],
    checkedAt: new Date(),
  };

  const badge = getOriginalityDisplayBadge(base);

  const sanitizedSources = Array.isArray(base.matchedSources)
    ? base.matchedSources.map((src) => ({
        category: src.category || src.sourceType || "unknown",
        sourceType: src.sourceType || "unknown",
        sourceCategory: src.sourceCategory || "Comparison Corpus",
        anonymizedReference: src.anonymizedReference || "anon_ref",
        similarityScore:
          typeof src.similarityScore === "number" ? Math.round(src.similarityScore) : 0,
        exactMatch: Boolean(src.exactMatch),
        evidence: typeof src.evidence === "string" ? src.evidence : null,
      }))
    : [];

  return {
    status: base.status || "unavailable",
    statusLabel: badge.label,
    displayLabel: badge.label,
    displayTone: badge.tone,
    showSimilarityPercentage: badge.showSimilarityPercentage,
    reviewWarning: badge.reviewWarning,
    explanation:
      badge.reviewWarning ||
      (Array.isArray(base.limitations) && base.limitations.length > 0
        ? base.limitations[0]
        : null),
    similarityScore:
      badge.showSimilarityPercentage && typeof base.similarityScore === "number"
        ? Math.round(base.similarityScore)
        : null,
    confidence:
      badge.showSimilarityPercentage && typeof base.confidence === "number"
        ? Math.round(base.confidence)
        : null,
    isFlagged: Boolean(base.isFlagged),
    comparisonSourceCount:
      typeof base.comparisonSourceCount === "number"
        ? base.comparisonSourceCount
        : sanitizedSources.length,
    matchedSources: sanitizedSources,
    matchedSourceCategory:
      sanitizedSources.length > 0
        ? sanitizedSources[0].sourceCategory
        : base.matchedSourceCategory || "None",
    aiPatternAnalysis: base.aiPatternAnalysis || base.analysis?.aiPatternAnalysis || null,
    analysis: {
      exactTextSimilarity:
        typeof base.analysis?.exactTextSimilarity === "number"
          ? Math.round(base.analysis.exactTextSimilarity)
          : 0,
      sentenceOverlap:
        typeof base.analysis?.sentenceOverlap === "number"
          ? Math.round(base.analysis.sentenceOverlap)
          : 0,
      ngramSimilarity:
        typeof base.analysis?.ngramSimilarity === "number"
          ? Math.round(base.analysis.ngramSimilarity)
          : 0,
      charNgramSimilarity:
        typeof base.analysis?.charNgramSimilarity === "number"
          ? Math.round(base.analysis.charNgramSimilarity)
          : 0,
      tokenJaccard:
        typeof base.analysis?.tokenJaccard === "number"
          ? Math.round(base.analysis.tokenJaccard)
          : 0,
      lcsSimilarity:
        typeof base.analysis?.lcsSimilarity === "number"
          ? Math.round(base.analysis.lcsSimilarity)
          : 0,
      tfidfSimilarity:
        typeof base.analysis?.tfidfSimilarity === "number"
          ? Math.round(base.analysis.tfidfSimilarity)
          : 0,
      semanticSimilarity:
        typeof base.analysis?.semanticSimilarity === "number"
          ? Math.round(base.analysis.semanticSimilarity)
          : null,
      embeddingStatus: base.analysis?.embeddingStatus || "unavailable",
      neuralEmbeddingSimilarity:
        typeof base.analysis?.neuralEmbeddingSimilarity === "number"
          ? Math.round(base.analysis.neuralEmbeddingSimilarity)
          : null,
      calibratedNeuralSimilarity:
        typeof base.analysis?.calibratedNeuralSimilarity === "number"
          ? Math.round(base.analysis.calibratedNeuralSimilarity)
          : null,
      embeddingDimensions: base.analysis?.embeddingDimensions ?? null,
      embeddingMethod: base.analysis?.embeddingMethod || null,
    },
    limitations: Array.isArray(base.limitations) ? base.limitations : [],
    checkedAt: base.checkedAt || new Date(),
  };
}
