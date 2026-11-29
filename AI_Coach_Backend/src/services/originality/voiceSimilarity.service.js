/**
 * Prepzo Voice & Text Answer Originality Detection Service
 *
 * Evaluates spoken/text interview transcripts against:
 * 1. Reference answers in Question.js (`answerText`)
 * 2. Sample answers in Question.js (`sampleAnswer`)
 * 3. The candidate's previous answers to the same question
 * 4. Anonymized historical answers from other candidates
 * 5. Licensed and configured answer datasets
 *
 * Honest Architecture Disclosures:
 * - Speech is transcribed via the browser Web Speech API; raw audio is not stored,
 *   so vocal tone, acoustic pauses, and voice biometrics are NOT claimed or analyzed.
 * - AI-generated text cannot be reliably proven from writing style or LLM judgment alone;
 *   this engine measures concrete text, n-gram, and semantic overlap against known sources.
 */

import mongoose from "mongoose";
import { GoogleGenAI } from "@google/genai";
import Question from "../../models/Question.js";
import Interview from "../../models/Interview.js";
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
import { anonymizeCandidateId } from "./codeFingerprint.service.js";
import { analyzeAIPatterns } from "./aiPatternAnalysis.service.js";

// In-memory transcript index for fast cross-session & test comparison
// Keyed by questionKey (or normalized questionText slug)
const transcriptStore = new Map();

// Canonical concept synonym clusters for deterministic semantic vector projection
const SEMANTIC_SYNONYM_CLUSTERS = [
  ["reduce", "minimize", "eliminate", "decrease", "lower", "prevent", "avoid"],
  ["redundancy", "duplication", "duplicate", "repetition", "repeated"],
  ["organize", "structure", "split", "divide", "decompose", "separate", "break"],
  ["consistency", "integrity", "accuracy", "correctness", "validity"],
  ["wait", "waiting", "block", "blocked", "stuck", "halt", "stall"],
  ["indefinitely", "forever", "permanently", "endlessly", "infinite"],
  ["resource", "lock", "mutex", "semaphore", "shared"],
  ["fast", "faster", "speed", "accelerate", "optimize", "performance", "efficient", "quick"],
  ["slow", "slower", "overhead", "cost", "expensive", "latency", "delay"],
  ["reliable", "guaranteed", "ordered", "acknowledged", "verified", "safe"],
  ["unreliable", "best-effort", "dropped", "lost", "unordered", "connectionless"],
  ["search", "lookup", "find", "locate", "retrieve", "query", "scan"],
  ["half", "halves", "middle", "midpoint", "bisect", "divide"],
  ["scale", "distribute", "partition", "shard", "replicate", "balance"],
];

/**
 * Normalizes a word to its canonical synonym root if it belongs to a semantic cluster.
 */
function canonicalizeSemanticRoot(word = "") {
  const clean = word.toLowerCase().replace(/(?:ing|ed|es|s)$/, "");
  for (let idx = 0; idx < SEMANTIC_SYNONYM_CLUSTERS.length; idx++) {
    const cluster = SEMANTIC_SYNONYM_CLUSTERS[idx];
    if (cluster.includes(word) || cluster.includes(clean)) {
      return `SEM_CLUSTER_${idx}`;
    }
  }
  return clean.length >= 4 ? clean.slice(0, 6) : word;
}

/**
 * Computes cosine similarity between two numeric vectors.
 */
export function cosineSimilarity(vecA = [], vecB = []) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
}

const embeddingCache = new Map();

export function getEmbeddingConfigStatus() {
  const apiKey = process.env.GEMINI_API_KEY;
  const explicitlyDisabled = process.env.ENABLE_NEURAL_EMBEDDINGS === "false";
  const isConfigured = Boolean(apiKey && apiKey.trim().length > 0 && !explicitlyDisabled);
  const model = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
  return {
    isConfigured,
    model,
    reason: !apiKey || !apiKey.trim()
      ? "Missing GEMINI_API_KEY configuration for neural embeddings."
      : explicitlyDisabled
      ? "Neural embeddings disabled via ENABLE_NEURAL_EMBEDDINGS=false."
      : null,
  };
}

/**
 * Generates neural embedding via Google Gemini (`gemini-embedding-001`) if configured.
 * Caches embeddings by normalized text content and never blocks indefinitely.
 */
export async function generateNeuralEmbedding(text = "") {
  const config = getEmbeddingConfigStatus();
  if (!config.isConfigured || !text || !text.trim()) {
    return null;
  }

  const normKey = normalizeTranscriptText(text).slice(0, 1500);
  if (!normKey) return null;
  if (embeddingCache.has(normKey)) {
    return embeddingCache.get(normKey);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Embedding request timed out")), 4000)
    );
    const embedPromise = ai.models.embedContent({
      model: config.model,
      contents: text.slice(0, 2000),
    });

    const res = await Promise.race([embedPromise, timeoutPromise]);
    const values = res?.embedding?.values || res?.embeddings?.[0]?.values;
    if (Array.isArray(values) && values.length > 0) {
      if (embeddingCache.size > 500) {
        const firstKey = embeddingCache.keys().next().value;
        embeddingCache.delete(firstKey);
      }
      embeddingCache.set(normKey, values);
      return values;
    }
    return null;
  } catch (_err) {
    return null;
  }
}

/**
 * Computes semantic similarity (0-100) between two transcripts, combining:
 * 1. Neural embeddings (if available)
 * 2. Clause-order structural alignment + canonical synonym-cluster projection
 *    with Common Technical Terminology Protection
 */
export async function calculateSemanticTranscriptSimilarity(
  textA = "",
  textB = "",
  embeddingA = null,
  embeddingB = null
) {
  const maskedA = maskProtectedTechnicalTerms(textA);
  const maskedB = maskProtectedTechnicalTerms(textB);

  const tokensA = tokenizeWords(textA, { removeStopwords: true });
  const tokensB = tokenizeWords(textB, { removeStopwords: true });

  if (tokensA.length === 0 || tokensB.length === 0) {
    return { semanticSimilarity: 0, method: "none" };
  }

  // Canonicalize tokens using semantic synonym clusters, discounting protected technical terms
  const buildSemanticBigrams = (maskedTokens = []) => {
    const roots = maskedTokens
      .filter((t) => !STOPWORDS_QUICK.has(t))
      .map((t) => (t === "__TECH_TERM__" ? "__TECH__" : canonicalizeSemanticRoot(t)));

    const features = new Map();
    for (let i = 0; i < roots.length; i++) {
      const r = roots[i];
      const weight = r === "__TECH__" ? 0.15 : 1.0;
      features.set(`U:${r}`, (features.get(`U:${r}`) || 0) + weight);

      if (i + 1 < roots.length) {
        const bg = `B:${r}_${roots[i + 1]}`;
        const bgWeight =
          r === "__TECH__" && roots[i + 1] === "__TECH__"
            ? 0.1
            : r === "__TECH__" || roots[i + 1] === "__TECH__"
            ? 0.45
            : 1.25;
        features.set(bg, (features.get(bg) || 0) + bgWeight);
      }
    }
    return { roots, features };
  };

  const semA = buildSemanticBigrams(maskedA.maskedTokens || []);
  const semB = buildSemanticBigrams(maskedB.maskedTokens || []);

  // Feature map cosine similarity
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, vA] of semA.features.entries()) {
    normA += vA * vA;
    if (semB.features.has(k)) {
      dot += vA * semB.features.get(k);
    }
  }
  for (const vB of semB.features.values()) {
    normB += vB * vB;
  }
  const featureCosine =
    normA > 0 && normB > 0 ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;

  // Sequence order LCS over semantic roots (detects sentence-by-sentence paraphrased copying)
  const rA = semA.roots.filter((r) => r !== "__TECH__");
  const rB = semB.roots.filter((r) => r !== "__TECH__");
  let rootOrderSimilarity = 0;

  if (rA.length > 0 && rB.length > 0) {
    const dp = new Array(rB.length + 1).fill(0);
    for (let i = 1; i <= rA.length; i++) {
      let prev = 0;
      for (let j = 1; j <= rB.length; j++) {
        const tmp = dp[j];
        if (rA[i - 1] === rB[j - 1]) {
          dp[j] = prev + 1;
        } else {
          dp[j] = Math.max(dp[j], dp[j - 1]);
        }
        prev = tmp;
      }
    }
    rootOrderSimilarity = (2 * dp[rB.length]) / (rA.length + rB.length);
  }

  let localSemantic = featureCosine * 0.6 + rootOrderSimilarity * 0.4;

  // Apply Common Technical Terminology Protection damper for short textbook definitions
  const avgLen = (maskedA.rawWordCount + maskedB.rawWordCount) / 2;
  const avgTechRatio = (maskedA.technicalTermRatio + maskedB.technicalTermRatio) / 2;
  if (avgLen <= 32 && avgTechRatio >= 0.28 && rootOrderSimilarity < 0.72) {
    localSemantic *= 0.55;
  }

  const embConfig = getEmbeddingConfigStatus();
  let resolvedEmbA = embeddingA;
  let resolvedEmbB = embeddingB;

  if (embConfig.isConfigured) {
    if (!resolvedEmbA || !resolvedEmbB) {
      const [genA, genB] = await Promise.all([
        resolvedEmbA ? Promise.resolve(resolvedEmbA) : generateNeuralEmbedding(textA),
        resolvedEmbB ? Promise.resolve(resolvedEmbB) : generateNeuralEmbedding(textB),
      ]);
      resolvedEmbA = genA;
      resolvedEmbB = genB;
    }
  }

  if (resolvedEmbA && resolvedEmbB) {
    const rawNeuralCos = cosineSimilarity(resolvedEmbA, resolvedEmbB);
    // Calibrate high-dimensional (3072-d) cosine baseline (~0.52 for unrelated English text)
    let calibratedNeural = Math.max(0, Math.min(1, (rawNeuralCos - 0.52) / 0.48));
    if (avgLen <= 32 && avgTechRatio >= 0.28 && rootOrderSimilarity < 0.72) {
      calibratedNeural *= 0.45;
    } else if (rootOrderSimilarity < 0.35 && featureCosine < 0.45) {
      calibratedNeural *= 0.5;
    }
    const blended = calibratedNeural * 0.5 + localSemantic * 0.5;
    return {
      status: "completed",
      embeddingStatus: "completed",
      semanticSimilarity: Math.round(Math.min(1, Math.max(0, blended)) * 100),
      neuralEmbeddingSimilarity: Math.round(rawNeuralCos * 100),
      calibratedNeuralSimilarity: Math.round(calibratedNeural * 100),
      embeddingDimensions: resolvedEmbA.length,
      method: "neural_and_structural_blend",
    };
  }

  return {
    status: "unavailable",
    embeddingStatus: "unavailable",
    semanticSimilarity: Math.round(Math.min(1, Math.max(0, localSemantic)) * 100),
    neuralEmbeddingSimilarity: null,
    calibratedNeuralSimilarity: null,
    embeddingDimensions: null,
    reason: embConfig.reason || "External neural embedding provider unavailable.",
    method: "protected_semantic_projection",
  };
}

const STOPWORDS_QUICK = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "else", "of", "at", "by",
  "for", "with", "to", "from", "in", "on", "is", "are", "was", "were", "be",
  "been", "have", "has", "had", "that", "this", "which", "as", "it", "its",
]);

/**
 * Registers a candidate voice/text transcript in the in-memory store for cross-session matching.
 */
export function registerTranscriptEntry({
  questionKey,
  questionText,
  userId,
  sessionId,
  answerText,
  embedding = null,
}) {
  if (!answerText || typeof answerText !== "string" || !answerText.trim()) {
    return null;
  }

  const key =
    String(questionKey || "").trim() ||
    normalizeTranscriptText(questionText || "general_question").slice(0, 80);

  if (!key) return null;

  const anonId = anonymizeCandidateId(userId);
  const normText = normalizeTranscriptText(answerText);

  const entry = {
    questionKey: key,
    anonymousCandidateId: anonId,
    userIdStr: userId ? String(userId) : null,
    sessionId: sessionId ? String(sessionId) : null,
    answerText: answerText.trim(),
    normalizedText: normText,
    embedding,
    recordedAt: new Date(),
  };

  if (!transcriptStore.has(key)) {
    transcriptStore.set(key, []);
  }
  const list = transcriptStore.get(key);
  const duplicate = list.some(
    (item) =>
      item.normalizedText === entry.normalizedText &&
      ((entry.sessionId && item.sessionId === entry.sessionId) ||
        item.anonymousCandidateId === entry.anonymousCandidateId)
  );
  if (!duplicate) {
    list.push(entry);
  }
  return entry;
}

export function getStoredTranscripts(questionKey, questionText = "") {
  const key =
    String(questionKey || "").trim() ||
    normalizeTranscriptText(questionText || "").slice(0, 80);
  if (!key) return [];
  return transcriptStore.get(key) || [];
}

export function clearTranscriptStore() {
  transcriptStore.clear();
}

/**
 * Main entry point for Voice / Text Transcript Originality Analysis.
 */
export async function analyzeVoiceOriginality({
  answerText = "",
  questionText = "",
  questionKey = null,
  userId = null,
  sessionId = null,
  question = null,
  comparisonCorpus = [],
  referenceAnswers = [],
  registerInStore = true,
  registerCurrent = undefined,
  requireNeuralEmbeddings = false,
}) {
  const embConfig = getEmbeddingConfigStatus();
  if (requireNeuralEmbeddings && !embConfig.isConfigured) {
    return {
      status: "unavailable",
      similarityScore: null,
      confidence: 0,
      isFlagged: false,
      matchedSources: [],
      analysis: {
        exactTextSimilarity: 0,
        ngramSimilarity: 0,
        semanticSimilarity: null,
        embeddingStatus: "unavailable",
        neuralEmbeddingSimilarity: null,
        embeddingDimensions: null,
      },
      limitations: [
        embConfig.reason || "Neural embedding configuration is missing or disabled.",
      ],
      checkedAt: new Date(),
    };
  }
  const shouldRegister =
    typeof registerCurrent === "boolean" ? registerCurrent : registerInStore;
  const mergedCorpus = [
    ...(Array.isArray(comparisonCorpus) ? comparisonCorpus : []),
    ...(Array.isArray(referenceAnswers)
      ? referenceAnswers.map((r) =>
          typeof r === "object"
            ? {
                ...r,
                sourceType: r.sourceType || "reference_answer",
                sourceCategory: r.label || r.sourceCategory || "Question Bank Reference Answer",
              }
            : r
        )
      : []),
  ];
  const checkedAt = new Date();
  const limitations = [
    "Speech-to-text transcript analyzed; raw audio is not stored, so vocal tone and acoustic pauses are not evaluated.",
    "Originality analysis measures concrete overlap against reference and historical sources; it does not claim to prove AI authorship from writing style alone.",
  ];

  const trimmed = String(answerText || "").trim();
  const SKIPPED_SET = new Set([
    "",
    "no response submitted",
    "[no answer provided — candidate skipped this question]",
    "[no answer provided - candidate skipped this question]",
    "skipped",
  ]);

  if (SKIPPED_SET.has(trimmed.toLowerCase())) {
    return {
      status: "insufficient_data",
      similarityScore: 0,
      confidence: 0,
      isFlagged: false,
      matchedSources: [],
      analysis: {
        exactTextSimilarity: 0,
        ngramSimilarity: 0,
        semanticSimilarity: 0,
      },
      limitations: ["No transcript content submitted for originality analysis."],
      checkedAt,
    };
  }

  const effectiveKey =
    questionKey ||
    question?.questionKey ||
    question?.externalId ||
    normalizeTranscriptText(questionText).slice(0, 80);

  const candidateAnonId = userId ? anonymizeCandidateId(userId) : null;
  const comparisonSources = [];

  // 1. Gather explicitly passed comparison corpus
  if (Array.isArray(mergedCorpus)) {
    mergedCorpus.forEach((item, idx) => {
      if (typeof item === "string" && item.trim()) {
        comparisonSources.push({
          sourceType: "reference_dataset",
          sourceCategory: "Configured Reference Answer Dataset",
          sourceId: `dataset_ref_${idx + 1}`,
          text: item.trim(),
        });
      } else if (item && typeof item.text === "string" && item.text.trim()) {
        const itemAnonId = item.userId
          ? anonymizeCandidateId(item.userId)
          : item.anonymousCandidateId || null;
        const isSameUser =
          (userId && item.userId && String(userId) === String(item.userId)) ||
          (candidateAnonId && itemAnonId && candidateAnonId === itemAnonId);

        comparisonSources.push({
          sourceType:
            item.sourceType ||
            (isSameUser ? "same_candidate_previous" : "other_candidate_anonymized"),
          sourceCategory:
            item.sourceCategory ||
            (isSameUser
              ? "Previous Session Response (Same Candidate)"
              : item.sourceType === "reference_answer"
              ? "Question Bank Reference Answer"
              : "Historical Candidate Response (Anonymized)"),
          sourceId: item.sourceId || itemAnonId || `source_${idx + 1}`,
          text: item.text.trim(),
          embedding: item.embedding || null,
        });
      }
    });
  }

  // 2. Gather reference & sample answers from passed `question` object
  if (question?.answerText && typeof question.answerText === "string" && question.answerText.trim()) {
    comparisonSources.push({
      sourceType: "reference_answer",
      sourceCategory: "Question Bank Reference Answer",
      sourceId: "question_bank_answer",
      text: question.answerText.trim(),
    });
  }
  if (question?.sampleAnswer && typeof question.sampleAnswer === "string" && question.sampleAnswer.trim()) {
    comparisonSources.push({
      sourceType: "sample_answer",
      sourceCategory: "Question Bank Sample Answer",
      sourceId: "question_bank_sample",
      text: question.sampleAnswer.trim(),
    });
  }

  // 3. Query MongoDB for private reference answers and historical candidate transcripts
  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      if (effectiveKey) {
        const masterQ = await Question.findOne({
          $or: [
            { questionKey: effectiveKey },
            { externalId: effectiveKey },
            ...(questionText ? [{ questionText: questionText.trim() }] : []),
          ],
        })
          .select("answerText sampleAnswer")
          .lean();

        if (masterQ?.answerText && !comparisonSources.some((s) => s.sourceId === "question_bank_answer")) {
          comparisonSources.push({
            sourceType: "reference_answer",
            sourceCategory: "Question Bank Reference Answer",
            sourceId: "question_bank_answer",
            text: masterQ.answerText.trim(),
          });
        }
        if (masterQ?.sampleAnswer && !comparisonSources.some((s) => s.sourceId === "question_bank_sample")) {
          comparisonSources.push({
            sourceType: "sample_answer",
            sourceCategory: "Question Bank Sample Answer",
            sourceId: "question_bank_sample",
            text: masterQ.sampleAnswer.trim(),
          });
        }
      }

      if (questionText || effectiveKey) {
        const cleanQText = String(questionText || "").trim();
        const orClauses = [];
        if (effectiveKey) {
          orClauses.push({ "questions.questionKey": effectiveKey });
          orClauses.push({ "questions.externalId": effectiveKey });
        }
        if (cleanQText) {
          orClauses.push({ "questions.questionText": cleanQText });
          if (cleanQText.length >= 25) {
            const escaped = cleanQText.slice(0, 75).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            orClauses.push({ "questions.questionText": new RegExp(escaped, "i") });
          }
        }

        const queryFilter = {
          ...(sessionId && mongoose.isValidObjectId(sessionId)
            ? { _id: { $ne: sessionId } }
            : {}),
          $or: orClauses,
        };

        const pastInterviews = await Interview.find(queryFilter)
          .select("userId questions.questionKey questions.questionText questions.answerText")
          .sort({ createdAt: -1 })
          .limit(100)
          .lean();

        for (const past of pastInterviews || []) {
          const isSameUser =
            userId && past.userId && String(past.userId) === String(userId);
          const anonId = anonymizeCandidateId(past.userId);

          for (const qItem of past.questions || []) {
            const matchesQ =
              (effectiveKey && qItem.questionKey === effectiveKey) ||
              (cleanQText &&
                (String(qItem.questionText || "").trim().toLowerCase() === cleanQText.toLowerCase() ||
                  (cleanQText.length >= 25 &&
                    String(qItem.questionText || "").toLowerCase().includes(cleanQText.slice(0, 50).toLowerCase()))));

            const ans = String(qItem.answerText || "").trim();
            if (matchesQ && ans.length >= 10 && !SKIPPED_SET.has(ans.toLowerCase())) {
              comparisonSources.push({
                sourceType: isSameUser
                  ? "same_candidate_previous"
                  : "other_candidate_anonymized",
                sourceCategory: isSameUser
                  ? "Previous Session Response (Same Candidate)"
                  : "Cross-Candidate Submission (Anonymized)",
                sourceId: anonId,
                text: ans,
              });
            }
          }
        }
      }
    } catch (_dbErr) {
      // Non-blocking fallback to in-memory transcript store
    }
  }

  // 4. Gather entries from in-memory transcript store
  const memEntries = getStoredTranscripts(effectiveKey, questionText);
  for (const entry of memEntries) {
    if (sessionId && entry.sessionId === String(sessionId)) continue;
    const isSameUser =
      (userId && entry.userIdStr && String(userId) === entry.userIdStr) ||
      (candidateAnonId && entry.anonymousCandidateId === candidateAnonId);

    comparisonSources.push({
      sourceType: isSameUser
        ? "same_candidate_previous"
        : "other_candidate_anonymized",
      sourceCategory: isSameUser
        ? "Previous Session Response (Same Candidate)"
        : "Cross-Candidate Submission (Anonymized)",
      sourceId: entry.anonymousCandidateId,
      text: entry.answerText,
      embedding: entry.embedding || null,
    });
  }

  const candidateEmbedding = await generateNeuralEmbedding(trimmed);

  // Register current transcript in store
  if (shouldRegister && (effectiveKey || questionText)) {
    registerTranscriptEntry({
      questionKey: effectiveKey,
      questionText,
      userId: userId || "anonymous",
      sessionId,
      answerText: trimmed,
      embedding: candidateEmbedding,
    });
  }

  // Run AI-Assisted Answer Pattern Analysis (Part 5)
  const aiPatternAnalysis = analyzeAIPatterns(trimmed, {
    questionText,
    expectedConcepts: Array.isArray(question?.expectedConcepts) ? question.expectedConcepts : [],
  });

  // 5. Handle Insufficient Comparison Data Honestly
  if (comparisonSources.length === 0) {
    limitations.push(
      "Insufficient comparison data: no reference answers or historical transcripts are available for this question."
    );
    return {
      status: "insufficient_data",
      statusLabel: "Insufficient comparison data",
      displayLabel: "Insufficient comparison data",
      similarityScore: 0,
      confidence: 0,
      isFlagged: false,
      comparisonSourceCount: 0,
      matchedSources: [],
      matchedSourceCategory: "None",
      aiPatternAnalysis,
      analysis: {
        exactTextSimilarity: 0,
        sentenceOverlap: 0,
        ngramSimilarity: 0,
        charNgramSimilarity: 0,
        tokenJaccard: 0,
        lcsSimilarity: 0,
        tfidfSimilarity: 0,
        semanticSimilarity: 0,
      },
      limitations,
      checkedAt,
    };
  }

  // 6. Multi-Layer Comparison Against All Gathered Sources (Part 3)
  const allDocsTexts = comparisonSources.map((s) => s.text);
  let bestMatch = null;
  const matchedSources = [];

  for (const src of comparisonSources) {
    const multiLayer = calculateMultiLayerTextSimilarity(trimmed, src.text, allDocsTexts);
    const exactSim = multiLayer.exactSim;
    const sentenceOverlap = multiLayer.sentenceOverlap;
    const ngramSimilarity = multiLayer.ngramSimilarity;
    const charNgramSimilarity = multiLayer.charNgramSimilarity;
    const tokenJaccard = multiLayer.tokenJaccard;
    const lcsSim = multiLayer.lcsSimilarity;
    const tfidfSim = multiLayer.tfidfSimilarity;

    const semObj = await calculateSemanticTranscriptSimilarity(
      trimmed,
      src.text,
      candidateEmbedding,
      src.embedding || null
    );
    const semanticSimilarity = semObj.semanticSimilarity;

    // Overall similarity calculation:
    // - If verbatim exact match is 100%, overall is 100%.
    // - If partial verbatim sentences are copied (exactSim >= 40%), blend exact (40%) + multi-layer (35%) + semantic (25%).
    // - Otherwise, weight Multi-Layer text structure (60%) + Semantic projection (40%).
    let combinedScore = 0;
    if (exactSim === 100) {
      combinedScore = 100;
    } else if (exactSim >= 40) {
      combinedScore = Math.round(
        exactSim * 0.4 + multiLayer.compositeScore * 0.35 + semanticSimilarity * 0.25
      );
    } else {
      combinedScore = Math.max(
        multiLayer.compositeScore,
        Math.round(multiLayer.compositeScore * 0.6 + semanticSimilarity * 0.4)
      );
    }

    // Common Technical Terminology Protection safeguard:
    // If exactSim === 0 and distinctive non-technical 4-gram matches are 0,
    // cap similarity below the plagiarism flag threshold so independent answers
    // using standard definitions are NEVER falsely flagged.
    const maskedCandidate = maskProtectedTechnicalTerms(trimmed);
    if (
      exactSim === 0 &&
      multiLayer.distinctiveMatches.length === 0 &&
      maskedCandidate.technicalTermRatio >= 0.25
    ) {
      combinedScore = Math.min(combinedScore, 48);
    }

    const metrics = {
      exactTextSimilarity: exactSim,
      sentenceOverlap,
      ngramSimilarity,
      charNgramSimilarity,
      tokenJaccard,
      lcsSimilarity: lcsSim,
      tfidfSimilarity: tfidfSim,
      semanticSimilarity,
      embeddingStatus: semObj.embeddingStatus || "unavailable",
      neuralEmbeddingSimilarity: semObj.neuralEmbeddingSimilarity ?? null,
      calibratedNeuralSimilarity: semObj.calibratedNeuralSimilarity ?? null,
      embeddingDimensions: semObj.embeddingDimensions ?? null,
      embeddingMethod: semObj.method || "protected_semantic_projection",
      embeddingReason: semObj.reason || null,
      combinedScore: Math.min(100, Math.max(0, combinedScore)),
      distinctiveMatches: multiLayer.distinctiveMatches,
      matchedSentencePairs: multiLayer.matchedSentencePairs,
    };

    if (!bestMatch || metrics.combinedScore > bestMatch.metrics.combinedScore) {
      bestMatch = { src, metrics };
    }

    if (metrics.combinedScore >= 55) {
      matchedSources.push({
        category: src.sourceType,
        sourceType: src.sourceType,
        sourceCategory: src.sourceCategory,
        anonymizedReference: src.sourceId,
        similarityScore: metrics.combinedScore,
        exactMatch: exactSim === 100,
        evidence:
          src.sourceType === "other_candidate_anonymized" || src.sourceType === "other_candidate_submission"
            ? `Matched anonymized submission with ${metrics.combinedScore}% structural overlap.`
            : src.sourceType === "same_candidate_previous"
            ? "Verbatim or near-exact match against candidate's own previous attempt."
            : metrics.matchedSentencePairs?.length > 0
            ? metrics.matchedSentencePairs[0].sentenceA
            : metrics.distinctiveMatches?.length > 0
            ? metrics.distinctiveMatches.join(", ")
            : null,
      });
    }
  }

  const top = bestMatch.metrics;
  const wordCount = tokenizeWords(trimmed).length;
  const confidence = Math.round(
    Math.min(96, Math.max(30, Math.min(1, wordCount / 25) * 90))
  );

  // Flag for review when similarity >= 75% or exact verbatim copy >= 70%
  const isFlagged = top.combinedScore >= 75 || top.exactTextSimilarity >= 70;

  // Determine explicit semantic label (Part 7)
  let statusLabel = "No matches detected";
  let displayLabel = "No matches detected";
  let reviewWarning = null;

  if (isFlagged) {
    if (bestMatch.src.sourceType === "same_candidate_previous") {
      statusLabel = "Same-candidate match";
      displayLabel = "Same-candidate match";
      reviewWarning = "Verbatim or near-exact match detected against candidate's previous attempt.";
    } else if (
      bestMatch.src.sourceType === "reference_answer" ||
      bestMatch.src.sourceType === "sample_answer" ||
      bestMatch.src.sourceType === "reference_dataset"
    ) {
      statusLabel = "Reference-answer match";
      displayLabel = "Reference-answer match";
      reviewWarning = "High similarity detected against verified Question Bank reference solution.";
    } else {
      statusLabel = "Cross-candidate match";
      displayLabel = "Cross-candidate match";
      reviewWarning = "High similarity detected against another candidate's submission.";
    }
  } else if (top.combinedScore >= 45) {
    statusLabel = "Potential similarity detected";
    displayLabel = "Potential similarity detected";
  }

  // Deduplicate matchedSources
  const uniqueSources = [];
  const seenKeys = new Set();
  for (const ms of matchedSources.sort((a, b) => b.similarityScore - a.similarityScore)) {
    const k = `${ms.sourceType}::${ms.anonymizedReference}`;
    if (!seenKeys.has(k)) {
      seenKeys.add(k);
      uniqueSources.push(ms);
    }
  }

  if (top.embeddingStatus === "unavailable" && top.embeddingReason) {
    limitations.push(top.embeddingReason);
  }

  return {
    status: "completed",
    statusLabel,
    displayLabel,
    similarityScore: top.combinedScore,
    confidence,
    isFlagged,
    reviewWarning,
    comparisonSourceCount: comparisonSources.length,
    matchedSources: uniqueSources.slice(0, 5),
    matchedSourceCategory:
      uniqueSources.length > 0 ? uniqueSources[0].sourceCategory : "None",
    aiPatternAnalysis,
    analysis: {
      exactTextSimilarity: top.exactTextSimilarity,
      sentenceOverlap: top.sentenceOverlap,
      ngramSimilarity: top.ngramSimilarity,
      charNgramSimilarity: top.charNgramSimilarity,
      tokenJaccard: top.tokenJaccard,
      lcsSimilarity: top.lcsSimilarity,
      tfidfSimilarity: top.tfidfSimilarity,
      semanticSimilarity: top.semanticSimilarity,
      embeddingStatus: top.embeddingStatus,
      neuralEmbeddingSimilarity: top.neuralEmbeddingSimilarity,
      calibratedNeuralSimilarity: top.calibratedNeuralSimilarity,
      embeddingDimensions: top.embeddingDimensions,
      embeddingMethod: top.embeddingMethod,
    },
    limitations,
    checkedAt,
  };
}
