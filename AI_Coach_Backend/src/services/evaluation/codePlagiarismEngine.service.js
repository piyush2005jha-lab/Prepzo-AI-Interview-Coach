/**
 * Prepzo Hybrid Code Plagiarism & Similarity Engine
 *
 * Combines 5 deterministic layers:
 *  1. SHA-256 exact match (comment & formatting normalized)
 *  2. Token-level similarity (identifier-normalized k-gram / JPlag-style winnowing)
 *  3. AST / structural skeleton similarity (resilient to variable/function renaming & formatting)
 *  4. Semantic embedding cosine similarity (normalized token + algorithmic motif vectors)
 *  5. Calibrated AI stylistic indicator (supporting evidence ONLY — never standalone proof)
 *
 * Excludes starter template boilerplate and discounts canonical short algorithms to reduce false positives.
 */

import crypto from "node:crypto";
import mongoose from "mongoose";
import ReferenceSolution from "../../models/ReferenceSolution.js";
import {
  normalizeSourceCode,
  tokenizeCode,
  parseCodeToNormalizedAST,
  compareNormalizedASTs,
  isStandardCanonicalAlgorithmPattern,
} from "../originality/originality.service.js";

const LANGUAGE_KEYWORDS = new Set([
  "class", "public", "private", "protected", "static", "void", "int", "long", "double", "float",
  "boolean", "bool", "char", "string", "String", "return", "if", "else", "for", "while", "do",
  "switch", "case", "break", "continue", "new", "null", "true", "false", "import", "from", "def",
  "self", "None", "True", "False", "let", "const", "var", "function", "async", "await", "try",
  "catch", "throw", "finally", "vector", "auto", "using", "namespace", "include", "struct",
  "List", "ArrayList", "Map", "HashMap", "Set", "HashSet", "Queue", "PriorityQueue", "Deque",
  "Arrays", "Collections", "Math", "Integer", "in", "not", "and", "or", "elif", "pass", "range",
  "len", "enumerate", "dict", "list", "set", "tuple", "min", "max", "sum",
]);

/**
 * Removes starter code boilerplate lines from candidate code so starter templates
 * never inflate similarity scores or paste percentages.
 */
export function stripStarterTemplate(code = "", starterCode = "") {
  const cleanCode = String(code || "");
  const cleanStarter = String(starterCode || "").trim();
  if (!cleanStarter) return cleanCode;

  const starterLines = new Set(
    cleanStarter
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 3 && !/^[\{\}\(\);]+$/.test(l))
  );
  const filtered = cleanCode
    .split(/\r?\n/)
    .filter((line) => !starterLines.has(line.trim()))
    .join("\n")
    .trim();

  return filtered.length >= 20 ? filtered : cleanCode;
}

/**
 * Strips comments and normalizes whitespace & identifiers to canonical placeholders
 * (`ID_0`, `ID_1`, ...) so variable/function renaming and formatting changes are caught.
 */
export function normalizeIdentifiersAndFormatting(code = "", language = "java") {
  let stripped = String(code || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/.*/g, " ")
    .replace(/#.*/g, " ")
    .replace(/"(?:\\.|[^"\\])*"/g, '"STR"')
    .replace(/'(?:\\.|[^'\\])*'/g, "'CHR'");

  // Map user-defined identifiers to positional canonical IDs (ID_0, ID_1, ...)
  const idMap = new Map();
  let nextId = 0;
  const tokens = [];
  const tokenRegex = /[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[{}()[\];,.<>!=+\-*/%&|^?:]+/g;
  let m;
  while ((m = tokenRegex.exec(stripped)) !== null) {
    const tok = m[0];
    if (/^[A-Za-z_]/.test(tok) && !LANGUAGE_KEYWORDS.has(tok)) {
      if (!idMap.has(tok)) {
        idMap.set(tok, `ID_${nextId++}`);
      }
      tokens.push(idMap.get(tok));
    } else {
      tokens.push(tok);
    }
  }

  const normalized = tokens.join(" ");
  const codeHash = crypto.createHash("sha256").update(normalized).digest("hex");

  // Also extract structural AST / control-flow skeleton
  let astSignature = "";
  try {
    const ast = parseCodeToNormalizedAST(code, language);
    astSignature = Array.isArray(ast) ? ast.join("|") : String(ast || "");
  } catch {
    astSignature = tokens.filter((t) => LANGUAGE_KEYWORDS.has(t) || /^[{}()[\];]$/.test(t)).join("|");
  }

  return { normalizedCode: normalized, codeHash, tokens, astSignature };
}

/**
 * Computes a sparse normalized semantic embedding vector over token unigrams,
 * token bigrams, and structural control-flow motifs.
 */
export function computeCodeSemanticEmbedding(tokens = []) {
  const vec = {};
  for (let i = 0; i < tokens.length; i++) {
    const uni = `u:${tokens[i]}`;
    vec[uni] = (vec[uni] || 0) + 1;
    if (i + 1 < tokens.length) {
      const bi = `b:${tokens[i]}_${tokens[i + 1]}`;
      vec[bi] = (vec[bi] || 0) + 1.5;
    }
    if (i + 2 < tokens.length) {
      const tri = `t:${tokens[i]}_${tokens[i + 1]}_${tokens[i + 2]}`;
      vec[tri] = (vec[tri] || 0) + 2;
    }
  }
  // L2 normalize
  let normSq = 0;
  for (const v of Object.values(vec)) normSq += v * v;
  const norm = Math.sqrt(normSq) || 1;
  for (const k of Object.keys(vec)) vec[k] = Number((vec[k] / norm).toFixed(5));
  return vec;
}

export function cosineSimilarityEmbeddings(vecA = {}, vecB = {}) {
  let dot = 0;
  const keysA = Object.keys(vecA);
  for (const k of keysA) {
    if (vecB[k] !== undefined) {
      dot += vecA[k] * vecB[k];
    }
  }
  return Math.max(0, Math.min(1, dot));
}

function tokenKgramJaccard(tokensA = [], tokensB = [], k = 5) {
  if (tokensA.length < k || tokensB.length < k) {
    const setA = new Set(tokensA);
    const setB = new Set(tokensB);
    let inter = 0;
    for (const t of setA) if (setB.has(t)) inter++;
    const union = setA.size + setB.size - inter;
    return union > 0 ? inter / union : 0;
  }
  const gramsA = new Set();
  for (let i = 0; i <= tokensA.length - k; i++) gramsA.add(tokensA.slice(i, i + k).join(" "));
  const gramsB = new Set();
  for (let i = 0; i <= tokensB.length - k; i++) gramsB.add(tokensB.slice(i, i + k).join(" "));
  let inter = 0;
  for (const g of gramsA) if (gramsB.has(g)) inter++;
  const union = gramsA.size + gramsB.size - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Calibrated AI-generated code stylistic indicator (supporting evidence ONLY — never standalone proof).
 * Checks structured pedagogical docstrings, uniform section comments, and helper decomposition density.
 */
export function estimateAiStylisticIndicator(code = "") {
  const text = String(code || "");
  const lines = text.split(/\r?\n/);
  const commentLines = lines.filter((l) => /^\s*(?:\/\/|#|\/\*|\*)/.test(l));
  const hasStepComments = /\b(?:Step\s*\d+|Approach:|Time Complexity:|Space Complexity:|Edge case|Helper function|Merge sort|Fenwick|BIT)\b/i.test(text);
  const hasJavadoc = /\/\*\*[\s\S]*?@(?:param|return)/.test(text);

  const signals = [];
  let score = 0;
  if (hasStepComments) {
    score += 35;
    signals.push("Contains structured step/complexity commentary common in LLM-generated explanations");
  }
  if (hasJavadoc) {
    score += 20;
    signals.push("Contains formal Javadoc-style parameter/return annotations");
  }
  if (commentLines.length >= 4 && lines.length >= 20) {
    score += 15;
    signals.push(`High inline comment density (${commentLines.length} comment lines across ${lines.length} lines)`);
  }

  return {
    indicatorScore: Math.min(100, score),
    assessment:
      score >= 50
        ? "Elevated stylistic indicators (supporting evidence only; not proof of AI authorship)"
        : score >= 25
        ? "Mild stylistic indicators (inconclusive on its own)"
        : "No notable AI stylistic indicators",
    signals,
    disclaimer: "Stylistic AI authorship signals are supporting evidence only and never conclusive proof.",
  };
}

/**
 * Builds a complete ReferenceSolution document payload with precomputed hash, tokens, AST, and embedding.
 */
export function buildReferenceSolutionRecord({
  questionId,
  language,
  sourceProvenance = "human_reference",
  datasetSplit = "reference",
  originalCode,
  executionVerified = false,
}) {
  const { normalizedCode, codeHash, tokens, astSignature } = normalizeIdentifiersAndFormatting(
    originalCode,
    language
  );
  const semanticEmbedding = computeCodeSemanticEmbedding(tokens);
  return {
    questionId: String(questionId),
    language: String(language).toLowerCase(),
    sourceProvenance,
    datasetSplit,
    originalCode,
    normalizedCode,
    codeHash,
    tokens,
    astSignature,
    semanticEmbedding,
    executionVerified: Boolean(executionVerified),
  };
}

/**
 * Runs the full multi-layer code plagiarism & similarity analysis against MongoDB ReferenceSolutions
 * (reference split only) and any explicitly provided comparisonCorpus.
 */
export async function analyzeHybridCodeSimilarity({
  code = "",
  starterCode = "",
  language = "java",
  questionId = null,
  comparisonCorpus = [],
}) {
  const effectiveCode = stripStarterTemplate(code, starterCode);
  const normLang = String(language || "java").toLowerCase();
  const candidate = normalizeIdentifiersAndFormatting(effectiveCode, normLang);
  const fullCandidateHash = normalizeIdentifiersAndFormatting(code, normLang).codeHash;
  const candidateEmbedding = computeCodeSemanticEmbedding(candidate.tokens);
  const aiStylistic = estimateAiStylisticIndicator(code);
  const isCanonicalShort = isStandardCanonicalAlgorithmPattern(effectiveCode);

  // Gather reference corpus (MongoDB ReferenceSolution collection + explicit comparisonCorpus)
  const references = [];
  if (questionId && mongoose.connection.readyState === 1) {
    try {
      const dbRefs = await ReferenceSolution.find({
        questionId: String(questionId),
        language: normLang,
        datasetSplit: "reference",
      })
        .limit(25)
        .lean();
      references.push(...dbRefs);
    } catch {
      // non-fatal
    }
  }

  for (const item of Array.isArray(comparisonCorpus) ? comparisonCorpus : []) {
    const rawRefCode = String(item?.code || item?.originalCode || "");
    if (!rawRefCode.trim()) continue;
    const refCode = stripStarterTemplate(rawRefCode, starterCode);
    const built = buildReferenceSolutionRecord({
      questionId: questionId || "corpus",
      language: item.language || normLang,
      sourceProvenance: item.sourceProvenance || item.sourceType || "human_reference",
      originalCode: refCode,
      executionVerified: true,
    });
    const fullRefHash = normalizeIdentifiersAndFormatting(rawRefCode, item.language || normLang).codeHash;
    references.push({ ...built, fullRefHash, sourceId: item.sourceId || built.codeHash.slice(0, 12) });
  }

  if (references.length === 0) {
    return {
      comparisonSourceCount: 0,
      exactHashMatch: false,
      exactMatchScore: null,
      tokenSimilarity: null,
      astSimilarity: null,
      semanticSimilarity: null,
      overallSimilarity: null,
      matchedReference: null,
      isCanonicalShortAlgorithm: Boolean(isCanonicalShort),
      aiStylistic,
      missingEvidence: ["No reference solutions or historical submissions available for this question/language."],
    };
  }

  let best = {
    overallSimilarity: 0,
    exactHashMatch: false,
    exactMatchScore: 0,
    tokenSimilarity: 0,
    astSimilarity: 0,
    semanticSimilarity: 0,
    matchedReference: null,
  };

  for (const ref of references) {
    const refTokens = Array.isArray(ref.tokens) && ref.tokens.length > 0
      ? ref.tokens
      : normalizeIdentifiersAndFormatting(ref.originalCode || "", normLang).tokens;
    const refHash = ref.codeHash || normalizeIdentifiersAndFormatting(ref.originalCode || "", normLang).codeHash;
    const refEmbed = ref.semanticEmbedding && Object.keys(ref.semanticEmbedding).length > 0
      ? ref.semanticEmbedding
      : computeCodeSemanticEmbedding(refTokens);

    const exactHashMatch =
      refHash === candidate.codeHash ||
      (ref.fullRefHash && ref.fullRefHash === fullCandidateHash);
    const exactMatchScore = exactHashMatch ? 100 : 0;
    const tokenSim = Math.round(tokenKgramJaccard(candidate.tokens, refTokens, 5) * 100);
    const semanticSim = Math.round(cosineSimilarityEmbeddings(candidateEmbedding, refEmbed) * 100);

    let astSim = tokenSim;
    try {
      const astA = parseCodeToNormalizedAST(effectiveCode, normLang);
      const astB = parseCodeToNormalizedAST(ref.originalCode || "", normLang);
      const rawAst = compareNormalizedASTs(astA, astB);
      if (typeof rawAst === "number" && Number.isFinite(rawAst)) {
        astSim = Math.round(rawAst <= 1 ? rawAst * 100 : rawAst);
      }
    } catch {
      astSim = tokenSim;
    }

    // Weighted hybrid similarity; discount short canonical algorithms slightly to prevent false positives
    let combined = exactHashMatch
      ? 100
      : Math.round(tokenSim * 0.4 + astSim * 0.35 + semanticSim * 0.25);
    if (isCanonicalShort && !exactHashMatch && candidate.tokens.length < 35) {
      combined = Math.round(combined * 0.75);
    }

    if (combined > best.overallSimilarity) {
      best = {
        overallSimilarity: combined,
        exactHashMatch,
        exactMatchScore,
        tokenSimilarity: tokenSim,
        astSimilarity: astSim,
        semanticSimilarity: semanticSim,
        matchedReference: {
          sourceId: ref.sourceId || String(ref._id || refHash.slice(0, 12)),
          sourceProvenance: ref.sourceProvenance || "human_reference",
          similarity: combined,
        },
      };
    }
  }

  return {
    comparisonSourceCount: references.length,
    ...best,
    isCanonicalShortAlgorithm: Boolean(isCanonicalShort),
    aiStylistic,
    missingEvidence: [],
  };
}
