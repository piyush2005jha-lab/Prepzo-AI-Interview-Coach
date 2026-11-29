/**
 * Prepzo Unified Originality & Relevance Engine
 *
 * Orchestrates:
 * Pipeline A — Code Originality Detection (`evaluateCodeOriginalityPipeline`)
 * Pipeline B — Voice/Text Originality & Relevance Detection (`evaluateVoiceOriginalityAndRelevancePipeline`)
 *
 * All evaluations run exclusively on the backend.
 * Client-provided similarity or relevance scores are never trusted.
 */

import { analyzeCodeSimilarity, detectHardcodedSolution, compareTwoCodeSubmissions, isStandardCanonicalAlgorithmPattern } from "./codeSimilarity.service.js";
import { normalizeSourceCode, tokenizeCode, parseCodeToNormalizedAST, compareNormalizedASTs, normalizeLanguageId, isSupportedAstLanguage } from "./codeNormalizer.service.js";
import { generateWinnowingFingerprints, compareTokenizedCode, registerSubmissionFingerprint, getStoredFingerprints, clearFingerprintStore, anonymizeCandidateId } from "./codeFingerprint.service.js";
import { analyzeVoiceOriginality, registerTranscriptEntry, getStoredTranscripts, clearTranscriptStore, calculateSemanticTranscriptSimilarity } from "./voiceSimilarity.service.js";
import {
  normalizeTranscriptText,
  tokenizeWords,
  maskProtectedTechnicalTerms,
  calculateExactTextOverlap,
  calculateProtectedNgramSimilarity,
  calculateWordLCSRatio,
  calculateTfIdfSimilarity,
  calculateCharacterNgramSimilarity,
  calculateTokenJaccardSimilarity,
  calculateSentenceOverlap,
  calculateMultiLayerTextSimilarity,
} from "./textSimilarity.service.js";
import { analyzeAIPatterns } from "./aiPatternAnalysis.service.js";
import { analyzeCrossAnswerConsistency } from "./crossAnswerConsistency.service.js";
import { evaluateAnswerRelevance, evaluateRelevanceDeterministically, detectPromptInjection, detectKeywordStuffing, buildRelevancePromptSupplement } from "./relevanceEvaluation.service.js";
import { calculateUnifiedVoiceScore, calculateUnifiedCodingScore, VOICE_RUBRIC_SPEC } from "./originalityScoring.service.js";
import { formatCodeOriginalityReport, formatVoiceOriginalityReport, getOriginalityDisplayBadge } from "./originalityReport.service.js";

/**
 * Pipeline A: Executes server-side Code Originality Detection and returns
 * a formatted, user-safe originality report.
 */
export async function evaluateCodeOriginalityPipeline({
  code = "",
  language = "python",
  questionKey = null,
  userId = null,
  sessionId = null,
  question = null,
  questionObj = null,
  comparisonCorpus = [],
  registerInStore = true,
}) {
  const resolvedQuestion = question || questionObj;
  try {
    const rawResult = await analyzeCodeSimilarity({
      code,
      language,
      questionKey,
      userId,
      sessionId,
      question: resolvedQuestion,
      comparisonCorpus,
      registerInStore,
    });
    return formatCodeOriginalityReport(rawResult);
  } catch (err) {
    console.warn("[OriginalityEngine] Code similarity error:", err.message);
    return formatCodeOriginalityReport({
      status: "failed",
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
      limitations: [`Code originality analysis encountered an error: ${err.message}`],
      checkedAt: new Date(),
    });
  }
}

/**
 * Pipeline B: Executes server-side Voice/Text Originality & Relevance Analysis.
 */
export async function evaluateVoiceOriginalityAndRelevancePipeline({
  answerText = "",
  questionText = "",
  questionKey = null,
  questionType = "technical",
  difficulty = "Medium",
  expectedConcepts = [],
  userId = null,
  sessionId = null,
  question = null,
  questionObj = null,
  comparisonCorpus = [],
  llmParsedOutput = null,
  registerInStore = true,
}) {
  const resolvedQuestion = question || questionObj;
  let relevanceResult;
  try {
    relevanceResult = evaluateAnswerRelevance({
      questionText,
      answerText,
      questionType,
      difficulty,
      expectedConcepts,
      llmParsedOutput,
    });
  } catch (relErr) {
    console.warn("[OriginalityEngine] Relevance evaluation error:", relErr.message);
    relevanceResult = evaluateRelevanceDeterministically({
      questionText,
      answerText,
      questionType,
      difficulty,
      expectedConcepts,
    });
  }

  let voiceOriginalityReport;
  try {
    const rawVoiceOrig = await analyzeVoiceOriginality({
      answerText,
      questionText,
      questionKey,
      userId,
      sessionId,
      question: resolvedQuestion,
      comparisonCorpus,
      registerInStore,
    });
    voiceOriginalityReport = formatVoiceOriginalityReport(rawVoiceOrig);
  } catch (origErr) {
    console.warn("[OriginalityEngine] Voice originality error:", origErr.message);
    voiceOriginalityReport = formatVoiceOriginalityReport({
      status: "failed",
      similarityScore: 0,
      confidence: 0,
      isFlagged: false,
      matchedSources: [],
      analysis: {
        exactTextSimilarity: 0,
        ngramSimilarity: 0,
        semanticSimilarity: 0,
      },
      limitations: [`Voice originality check encountered an error: ${origErr.message}`],
      checkedAt: new Date(),
    });
  }

  return {
    relevanceEvaluation: relevanceResult,
    originality: voiceOriginalityReport,
  };
}

export {
  // Code similarity exports
  analyzeCodeSimilarity,
  detectHardcodedSolution,
  compareTwoCodeSubmissions,
  isStandardCanonicalAlgorithmPattern,
  normalizeSourceCode,
  tokenizeCode,
  parseCodeToNormalizedAST,
  compareNormalizedASTs,
  normalizeLanguageId,
  isSupportedAstLanguage,
  generateWinnowingFingerprints,
  compareTokenizedCode,
  registerSubmissionFingerprint,
  getStoredFingerprints,
  clearFingerprintStore,
  anonymizeCandidateId,

  // Voice & text similarity exports
  analyzeVoiceOriginality,
  registerTranscriptEntry,
  getStoredTranscripts,
  clearTranscriptStore,
  calculateSemanticTranscriptSimilarity,
  normalizeTranscriptText,
  tokenizeWords,
  maskProtectedTechnicalTerms,
  calculateExactTextOverlap,
  calculateProtectedNgramSimilarity,
  calculateWordLCSRatio,
  calculateTfIdfSimilarity,
  calculateCharacterNgramSimilarity,
  calculateTokenJaccardSimilarity,
  calculateSentenceOverlap,
  calculateMultiLayerTextSimilarity,
  analyzeAIPatterns,
  analyzeCrossAnswerConsistency,

  // Relevance & scoring exports
  evaluateAnswerRelevance,
  evaluateRelevanceDeterministically,
  detectPromptInjection,
  detectKeywordStuffing,
  buildRelevancePromptSupplement,
  calculateUnifiedVoiceScore,
  calculateUnifiedCodingScore,
  VOICE_RUBRIC_SPEC,

  // Report formatters
  formatCodeOriginalityReport,
  formatVoiceOriginalityReport,
  getOriginalityDisplayBadge,
};
