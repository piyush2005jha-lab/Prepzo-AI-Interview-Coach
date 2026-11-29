/**
 * Prepzo AI-Assisted Answer Pattern Analysis Service
 *
 * Implements Part 5: Stylistic and structural pattern analysis for interview answers.
 *
 * IMPORTANT DISTINCTION & ETHICAL BOUNDARIES:
 * - This service performs HEURISTIC PATTERN ANALYSIS, NOT definitive plagiarism detection.
 * - It does NOT claim certainty that an answer was written by AI.
 * - Polished, formal, or academic English is NEVER classified as evidence of cheating.
 * - Interview marks are NEVER automatically deducted based solely on pattern indicators.
 * - Results are advisory signals for human interviewers and report feedback.
 */

import { normalizeTranscriptText, tokenizeWords } from "./textSimilarity.service.js";

// Canonical boilerplate opening phrases characteristic of LLM assistance
const TEMPLATED_INTRO_PATTERNS = [
  /^(?:certainly|sure|absolutely)[\s,!]/i,
  /^(?:in the realm of|in the world of|in the domain of|in today's fast-paced|in modern software engineering)/i,
  /^(?:to understand|when discussing|delving into|exploring) [a-z0-9\s]+(?:it is crucial|it is essential|we must first)/i,
  /^(?:at its core|fundamentally speaking|in a nutshell|simply put)[\s,]/i,
  /^(?:as an ai|as a language model)/i,
];

// Canonical boilerplate closing phrases characteristic of LLM assistance
const TEMPLATED_OUTRO_PATTERNS = [
  /(?:in conclusion|to summarize|in summary|all in all|ultimately, the choice between|by balancing these trade-offs)/i,
  /(?:plays a pivotal role|plays a crucial role|plays a vital role) in (?:modern|scalable|ensuring)/i,
  /(?:by understanding these principles|by following these best practices), (?:developers|engineers) can (?:build|ensure|achieve)/i,
  /(?:hope this helps|feel free to ask if you have any questions)/i,
];

// Formulaic transitional adverbs heavily favored by LLMs
const FORMULAIC_TRANSITIONS = [
  "furthermore",
  "moreover",
  "additionally",
  "consequently",
  "conversely",
  "in contrast",
  "notably",
  "importantly",
  "specifically",
  "subsequently",
  "in essence",
];

/**
 * Analyzes sentence length variation (standard deviation).
 * LLMs frequently produce sentences with remarkably uniform lengths,
 * whereas natural human speech displays high variability (burstiness).
 */
function calculateSentenceBurstiness(text = "") {
  const sentences = String(text || "")
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).filter(Boolean).length >= 3);

  if (sentences.length < 2) {
    return { sentenceCount: sentences.length, meanLength: sentences[0]?.split(/\s+/).length || 0, stdDev: 0, isUniform: false };
  }

  const lengths = sentences.map((s) => s.split(/\s+/).length);
  const mean = lengths.reduce((acc, val) => acc + val, 0) / lengths.length;
  const variance = lengths.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / lengths.length;
  const stdDev = Math.sqrt(variance);

  // If standard deviation is extremely low relative to average length, sentences are suspiciously uniform
  const isUniform = sentences.length >= 3 && stdDev <= 3.5 && mean >= 12;

  return {
    sentenceCount: sentences.length,
    meanLength: Math.round(mean * 10) / 10,
    stdDev: Math.round(stdDev * 10) / 10,
    isUniform,
  };
}

/**
 * Calculates Question Specificity:
 * Measures the ratio of question-specific concepts, technical keywords, and concrete
 * system mechanisms to generic filler words.
 */
function calculateQuestionSpecificity(answerText = "", questionText = "", expectedConcepts = []) {
  const words = tokenizeWords(answerText, { removeStopwords: true });
  if (words.length === 0) return 0;

  const conceptTokens = new Set([
    ...tokenizeWords(questionText, { removeStopwords: true }),
    ...expectedConcepts.flatMap((c) => tokenizeWords(String(c), { removeStopwords: true })),
  ]);

  if (conceptTokens.size === 0) return 50;

  let hits = 0;
  for (const w of words) {
    if (conceptTokens.has(w)) {
      hits += 1;
    }
  }

  const rawRatio = hits / words.length;
  // Calibrate 0-100: a strong technical answer typically has 15-35% concept density
  const calibrated = Math.min(100, Math.round((rawRatio / 0.28) * 100));
  return Math.max(10, calibrated);
}

/**
 * Estimates Reasoning Depth:
 * Checks for concrete technical trade-offs, operational failure modes, metrics, numbers,
 * and cause-and-effect connectors ("because", "due to", "trade-off", "bottleneck", "latency").
 */
function calculateReasoningDepth(answerText = "") {
  const norm = String(answerText || "").toLowerCase();
  const words = tokenizeWords(answerText);
  if (words.length < 15) return 20;

  const reasoningCues = [
    "because",
    "due to",
    "trade-off",
    "tradeoff",
    "bottleneck",
    "overhead",
    "latency",
    "throughput",
    "failure mode",
    "edge case",
    "fallback",
    "worst case",
    "best case",
    "complexity",
    "memory footprint",
    "concurrency",
    "deadlock",
    "mitigate",
    "relies on",
    "instead of",
    "dynamically",
    "efficient",
    "efficiency",
    "prevents",
    "avoids",
    "scales",
    "scalability",
    "performance",
  ];

  let cueCount = 0;
  for (const cue of reasoningCues) {
    if (norm.includes(cue)) {
      cueCount += 1;
    }
  }

  // Check for presence of numbers or metrics (e.g. "O(1)", "200ms", "4KB", "100k")
  const hasMetrics = /\b(?:o\([0-9a-z^]+\)|[0-9]+(?:\.[0-9]+)?(?:ms|s|kb|mb|gb|%|x|k)?)\b/i.test(norm);
  if (hasMetrics) cueCount += 2;

  const lengthBonus = words.length >= 40 ? 15 : 0;
  const depthScore = Math.min(100, Math.round((cueCount / 4) * 65) + (hasMetrics ? 20 : 0) + lengthBonus);
  return Math.max(20, depthScore);
}

/**
 * Main entry point for AI-Assisted Answer Pattern Analysis.
 *
 * @param {string} answerText - The candidate's spoken or typed answer.
 * @param {object} options - Contextual interview metadata.
 * @param {string} options.questionText - The interview question.
 * @param {string[]} options.expectedConcepts - Concepts expected in a strong answer.
 * @param {string[]} options.previousCandidateAnswers - Other answers in the current session.
 * @returns {object} Standardized pattern analysis payload.
 */
export function analyzeAIPatterns(answerText = "", {
  questionText = "",
  expectedConcepts = [],
  previousCandidateAnswers = [],
} = {}) {
  const limitations = [
    "AI pattern analysis provides advisory stylistic observations and is NOT definitive proof of AI generation.",
    "Candidates who naturally communicate in polished, academic, or structured English must not be penalized.",
    "No interview score is deducted based on these pattern observations alone.",
  ];

  try {
    const trimmed = String(answerText || "").trim();
    const words = tokenizeWords(trimmed);

    if (!trimmed || words.length < 12) {
      return {
        status: "insufficient_data",
        patternIndicators: [],
        questionSpecificity: 0,
        reasoningDepth: 0,
        templateSimilarity: 0,
        confidence: "low",
        evidence: ["Answer too short for structural pattern analysis."],
        limitations,
      };
    }

    const patternIndicators = [];
    const evidence = [];
    let templateScore = 0;

    // 1. Check for Boilerplate Intro Patterns
    for (const regex of TEMPLATED_INTRO_PATTERNS) {
      if (regex.test(trimmed)) {
        patternIndicators.push({
          type: "templated_intro",
          description: "Introductory phrase matches common conversational AI response setup.",
          evidence: trimmed.slice(0, 60),
        });
        evidence.push("Formulaic introductory phrase detected at the start of the response.");
        templateScore += 35;
        break;
      }
    }

    // 2. Check for Boilerplate Outro Patterns
    for (const regex of TEMPLATED_OUTRO_PATTERNS) {
      if (regex.test(trimmed)) {
        patternIndicators.push({
          type: "templated_outro",
          description: "Concluding statement matches standard conversational AI wrap-up template.",
          evidence: trimmed.slice(-70),
        });
        evidence.push("Formulaic closing sentence matches standard AI summary syntax.");
        templateScore += 25;
        break;
      }
    }

    // 3. Formulaic Transition Density Analysis
    const normLower = trimmed.toLowerCase();
    let transitionHits = 0;
    for (const trans of FORMULAIC_TRANSITIONS) {
      const rx = new RegExp(`\\b${trans}\\b`, "g");
      const m = normLower.match(rx);
      if (m) transitionHits += m.length;
    }

    const transitionRatio = transitionHits / (words.length / 50);
    if (transitionHits >= 3 && transitionRatio >= 2.5) {
      patternIndicators.push({
        type: "dense_formulaic_transitions",
        description: "Dense concentration of formal textbook transitions (furthermore, moreover, consequently).",
        evidence: `Found ${transitionHits} formal transitions in ${words.length} words.`,
      });
      evidence.push("Elevated density of textbook transition markers.");
      templateScore += 20;
    }

    // 4. Symmetrical Bulleted / Symmetrical Outline Structure
    const bulletLines = trimmed.split("\n").filter((l) => /^\s*(?:[-*•]|\d+\.)\s+/.test(l));
    if (bulletLines.length >= 3 && bulletLines.length >= trimmed.split("\n").length * 0.5) {
      patternIndicators.push({
        type: "outline_template",
        description: "Answer organized into a rigid, textbook-style outline template.",
        evidence: `${bulletLines.length} structured outline items.`,
      });
      templateScore += 15;
    }

    // 5. Burstiness / Sentence Uniformity Analysis
    const burst = calculateSentenceBurstiness(trimmed);
    if (burst.isUniform) {
      patternIndicators.push({
        type: "uniform_sentence_structure",
        description: "Low variance in sentence length, typical of synthesized template prose.",
        evidence: `Mean sentence length: ${burst.meanLength} words (std dev: ${burst.stdDev}).`,
      });
      evidence.push("Sustained sentence length uniformity across multiple paragraphs.");
      templateScore += 15;
    }

    // 6. Question Specificity and Reasoning Depth
    const questionSpecificity = calculateQuestionSpecificity(trimmed, questionText, expectedConcepts);
    const reasoningDepth = calculateReasoningDepth(trimmed);

    if (questionSpecificity < 25 && words.length >= 60) {
      patternIndicators.push({
        type: "generic_explanation",
        description: "Explanation uses high-level abstract claims with low question-specific terminology.",
        evidence: `Question concept density is ${questionSpecificity}%.`,
      });
      evidence.push("Abstract high-level summary with minimal question-specific mechanics.");
      templateScore += 15;
    }

    // 7. Repeated Phrasing Across Multiple Answers (if provided)
    if (Array.isArray(previousCandidateAnswers) && previousCandidateAnswers.length > 0) {
      for (const prev of previousCandidateAnswers) {
        if (typeof prev === "string" && prev.trim().length >= 25) {
          const prevStart = prev.trim().slice(0, 35).toLowerCase();
          const currStart = trimmed.slice(0, 35).toLowerCase();
          if (prevStart.length >= 20 && currStart === prevStart) {
            patternIndicators.push({
              type: "repeated_answer_scaffolding",
              description: "Identical introductory template reused across consecutive interview questions.",
              evidence: `Reused opening: "${trimmed.slice(0, 40)}..."`,
            });
            templateScore += 20;
            break;
          }
        }
      }
    }

    templateScore = Math.min(100, Math.max(0, templateScore));

    const confidence =
      words.length >= 60 && patternIndicators.length >= 2
        ? "high"
        : words.length >= 30 && patternIndicators.length >= 1
        ? "medium"
        : "low";

    return {
      status: "analyzed",
      patternIndicators,
      questionSpecificity,
      reasoningDepth,
      templateSimilarity: templateScore,
      confidence,
      evidence,
      limitations,
    };
  } catch (err) {
    return {
      status: "analysis_unavailable",
      patternIndicators: [],
      questionSpecificity: 0,
      reasoningDepth: 0,
      templateSimilarity: 0,
      confidence: "low",
      evidence: [`Pattern analysis runtime failure: ${err.message}`],
      limitations: [
        `AI pattern analysis was temporarily unavailable: ${err.message}`,
        ...limitations,
      ],
    };
  }
}
