/**
 * Prepzo Multi-Layer Code Plagiarism & Originality Detection Service
 *
 * Implements:
 * - Layer A: Normalized Exact Matching
 * - Layer B: Token-Based Similarity & Winnowing Fingerprinting
 * - Layer C: AST-Based Structural Similarity (with canonical identifier alpha-renaming)
 * - Layer D: Secure Backend Comparison Against Question Reference Solutions
 * - Layer E: Privacy-Preserving Cross-Candidate Comparison
 * - Layer F: Hardcoded Solution & Test-Case Bypass Detection
 * - Layer G: False Positive Prevention for Standard Canonical DSA Algorithms
 */

import mongoose from "mongoose";
import Question from "../../models/Question.js";
import Interview from "../../models/Interview.js";
import {
  normalizeLanguageId,
  isSupportedAstLanguage,
  normalizeSourceCode,
  tokenizeCode,
  parseCodeToNormalizedAST,
  compareNormalizedASTs,
  stripCommentsPreservingStrings,
} from "./codeNormalizer.service.js";
import {
  compareTokenizedCode,
  registerSubmissionFingerprint,
  getStoredFingerprints,
  anonymizeCandidateId,
} from "./codeFingerprint.service.js";

/**
 * Layer F: Detects suspicious hardcoded solutions designed to bypass test cases.
 *
 * Flags:
 * 1. Input-specific conditional branches matching literal test case inputs.
 * 2. Returning constant literal values while never referencing function parameters.
 * 3. Hardcoded switch/if ladders checking >= 2 specific literal array/number test inputs.
 *
 * False Positive Protection:
 * - Does NOT flag standard base-case checks (`if n <= 1`, `if not nums`, `if len(nums) == 0`).
 * - Does NOT flag DP arrays (`dp = [0] * n`), direction vectors (`[[0,1],[1,0],[0,-1],[-1,0]]`),
 *   or mathematical modulo constants (`10**9 + 7`, `1000000007`).
 */
export function detectHardcodedSolution(code = "", language = "python", question = null) {
  if (!code || typeof code !== "string" || !code.trim()) {
    return { isHardcoded: false, confidence: 0, flags: [], evidence: [] };
  }

  const lang = normalizeLanguageId(language);
  const stripped = stripCommentsPreservingStrings(code, lang);
  const flags = [];
  const evidence = [];

  // 1. Check if code explicitly hardcodes public test case inputs or expected outputs
  const testCases = Array.isArray(question?.testCases) ? question.testCases : [];
  let matchedTestLiteralCount = 0;

  for (const tc of testCases) {
    const rawIn = String(tc?.input || "").trim();
    const rawOut = String(tc?.expectedOutput || "").trim();

    // Extract array or non-trivial numeric literals from test case input (e.g. "[2,7,11,15]" or "19")
    const arrayMatches = rawIn.match(/\[[^\]]{3,}\]/g) || [];
    for (const arrLit of arrayMatches) {
      const compactLit = arrLit.replace(/\s+/g, "");
      const compactCode = stripped.replace(/\s+/g, "");
      if (compactCode.includes(compactLit)) {
        matchedTestLiteralCount += 1;
        evidence.push(`Code contains literal test case input array ${arrLit}.`);
      }
    }

    // Check specific numeric test case comparisons inside `if` conditions (excluding -1, 0, 1, 2)
    const numMatches = rawIn.match(/(?:=\s*|^)(-?\d+)/g) || [];
    for (const nm of numMatches) {
      const numStr = nm.replace(/^[=\s]+/, "").trim();
      const numVal = Number(numStr);
      if (!Number.isNaN(numVal) && Math.abs(numVal) > 2 && numVal !== 1000000007) {
        const condRegex = new RegExp(
          `(?:if|elif|case)\\b[^\\n:;{}]*(?:===|==)\\s*${numStr}\\b`
        );
        if (condRegex.test(stripped)) {
          matchedTestLiteralCount += 1;
          evidence.push(`Conditional branch checks specific test input value (${numStr}).`);
        }
      }
    }

    if (
      rawOut &&
      rawOut.length >= 4 &&
      !/^(?:true|false|0|1|-1|\[\]|\{\}|null)$/i.test(rawOut)
    ) {
      const compactOut = rawOut.replace(/\s+/g, "");
      const compactCode = stripped.replace(/\s+/g, "");
      if (compactCode.includes(`return${compactOut}`)) {
        matchedTestLiteralCount += 1;
        evidence.push(`Code directly returns literal expected output ${rawOut}.`);
      }
    }
  }

  // 2. Check for general input-specific hardcoded if/return ladders even without question object
  const literalIfReturnMatches =
    stripped.match(
      /(?:if|elif|else\s+if)\s*\(?[^:\n{}]*(?:==|===)\s*(?:\[[^\]]+\]|["'][^"']{2,}["']|-?\d{2,})[^:\n{}]*\)?\s*(?::|\{)?\s*\n?\s*return\s+(?:\[[^\]]+\]|true|false|True|False|-?\d+|["'][^"']*["'])/g
    ) || [];

  if (literalIfReturnMatches.length >= 2) {
    matchedTestLiteralCount += literalIfReturnMatches.length;
    evidence.push(
      `Detected ${literalIfReturnMatches.length} conditional branches returning hardcoded literals for specific input values.`
    );
  }

  // 3. Check if function body has zero loops, zero recursion, zero collection operations,
  // and immediately returns a non-trivial constant literal (e.g. `return [0, 1]`)
  const hasLoopsOrCalls =
    /\b(?:for|while|map|filter|reduce|sort|sorted|enumerate|range|len|size|length|HashMap|Map|Set|set|dict)\b/.test(
      stripped
    );
  const constantArrayReturn =
    /return\s*(?:\[\s*\d+\s*,\s*\d+[^\]]*\]|new\s+int\s*\[\s*\]\s*\{\s*\d+\s*,\s*\d+[^}]*\})/.test(
      stripped
    );

  if (!hasLoopsOrCalls && constantArrayReturn) {
    matchedTestLiteralCount += 2;
    evidence.push(
      "Function returns a hardcoded constant array without iterating or inspecting input parameters."
    );
  }

  if (matchedTestLiteralCount >= 2) {
    flags.push("HARDCODED_TEST_BYPASS");
    flags.push({
      type: "hardcoded_solution",
      severity: "high",
      message:
        "Suspicious hardcoded output or test-case-specific conditional logic detected.",
      evidence: [...new Set(evidence)].slice(0, 5),
    });
    return {
      isHardcoded: true,
      confidence: Math.min(98, 70 + matchedTestLiteralCount * 10),
      flags,
      evidence: [...new Set(evidence)].slice(0, 5),
    };
  }

  return { isHardcoded: false, confidence: 0, flags: [], evidence: [] };
}

/**
 * Layer G: False Positive Prevention for Standard Canonical DSA Implementations.
 *
 * Standard textbook algorithms (such as a short 8-line HashMap Two Sum,
 * standard Binary Search, or basic BFS/DFS template) naturally share AST and
 * token structure across independent candidates.
 *
 * Returns true if the submission is a compact canonical DSA template without
 * unusual helper functions or distinctive non-standard artifacts.
 */
export function isStandardCanonicalAlgorithmPattern(code = "", tokenized = null, ast = null) {
  const tok = tokenized || tokenizeCode(code);
  const parsedAst = ast || parseCodeToNormalizedAST(code);

  const canonLen = tok.canonicalTokens.length;
  const helperCount = parsedAst.helperFunctionsCount || 0;
  const maxDepth = parsedAst.maxNestingDepth || 0;

  // A compact single-function solution (<= 68 tokens, 0 custom helper functions, nesting <= 5)
  // implementing a standard single-loop lookup or binary search invariant
  if (canonLen <= 68 && helperCount === 0 && maxDepth <= 5) {
    return true;
  }

  return false;
}

/**
 * Compares candidate code against a single reference or historical source.
 */
export function compareTwoCodeSubmissions(
  candidateCode,
  comparisonCode,
  language = "python",
  precomputedCandidate = null,
  precomputedComparison = null
) {
  const normLang = normalizeLanguageId(language);
  const astSupported = isSupportedAstLanguage(language);

  const normA =
    precomputedCandidate?.normalizedCode ?? normalizeSourceCode(candidateCode, normLang);
  const normB =
    precomputedComparison?.normalizedCode ?? normalizeSourceCode(comparisonCode, normLang);

  if (!normA || !normB) {
    return {
      exactMatch: 0,
      tokenSimilarity: 0,
      astSimilarity: astSupported ? 0 : null,
      fingerprintSimilarity: 0,
      combinedSimilarity: 0,
      rawTokenSimilarity: 0,
      longestMatchingRegion: 0,
    };
  }

  // 1. Exact Match (on normalized source code)
  const exactMatch = normA === normB ? 100 : 0;

  // 2. Token & Winnowing Fingerprint Similarity
  const tokA = precomputedCandidate?.tokenized ?? tokenizeCode(candidateCode, normLang);
  const tokB = precomputedComparison?.tokenized ?? tokenizeCode(comparisonCode, normLang);
  const tokenMetrics = compareTokenizedCode(tokA, tokB);

  // 3. AST Structural Similarity
  let astSimilarity = null;
  if (astSupported) {
    const astA =
      precomputedCandidate?.ast ?? parseCodeToNormalizedAST(candidateCode, normLang);
    const astB =
      precomputedComparison?.ast ?? parseCodeToNormalizedAST(comparisonCode, normLang);
    astSimilarity = compareNormalizedASTs(astA, astB);
  }

  // 4. Calculate Combined Similarity Score
  let combinedSimilarity = 0;
  if (exactMatch === 100) {
    combinedSimilarity = 100;
  } else if (astSimilarity !== null) {
    // Weighted blend: Token Similarity (40%), Fingerprint Overlap (30%), AST Similarity (30%)
    combinedSimilarity = Math.round(
      tokenMetrics.tokenSimilarity * 0.4 +
        tokenMetrics.fingerprintSimilarity * 0.3 +
        astSimilarity * 0.3
    );
  } else {
    // When AST parser is unavailable for language, use Token (55%) + Fingerprint (45%)
    combinedSimilarity = Math.round(
      tokenMetrics.tokenSimilarity * 0.55 + tokenMetrics.fingerprintSimilarity * 0.45
    );
  }

  return {
    exactMatch,
    tokenSimilarity: tokenMetrics.tokenSimilarity,
    astSimilarity,
    fingerprintSimilarity: tokenMetrics.fingerprintSimilarity,
    rawTokenSimilarity: tokenMetrics.rawTokenSimilarity,
    longestMatchingRegion: tokenMetrics.longestMatchingRegion,
    combinedSimilarity: Math.min(100, Math.max(0, combinedSimilarity)),
  };
}

/**
 * Extracts reference code solutions from a master Question document if present.
 */
function extractQuestionReferenceSolutions(masterQuestion, language) {
  if (!masterQuestion) return [];
  const normLang = normalizeLanguageId(language);
  const refs = [];

  // 1. Check structured referenceSolutions object or array if configured
  if (Array.isArray(masterQuestion.referenceSolutions)) {
    masterQuestion.referenceSolutions.forEach((item, idx) => {
      if (typeof item === "string" && item.trim()) {
        refs.push({
          sourceType: "reference_solution",
          sourceLabel: `Official Reference Solution #${idx + 1}`,
          code: item.trim(),
        });
      } else if (item && typeof item.code === "string" && item.code.trim()) {
        const itemLang = item.language ? normalizeLanguageId(item.language) : normLang;
        if (itemLang === normLang) {
          refs.push({
            sourceType: "reference_solution",
            sourceLabel: item.label || "Official Question Bank Reference Solution",
            code: item.code.trim(),
          });
        }
      }
    });
  } else if (masterQuestion.referenceSolutions && typeof masterQuestion.referenceSolutions === "object") {
    const langRef =
      masterQuestion.referenceSolutions[normLang] ||
      masterQuestion.referenceSolutions[language];
    if (typeof langRef === "string" && langRef.trim()) {
      refs.push({
        sourceType: "reference_solution",
        sourceLabel: "Official Question Bank Reference Solution",
        code: langRef.trim(),
      });
    } else if (Array.isArray(langRef)) {
      langRef.forEach((c, idx) => {
        if (typeof c === "string" && c.trim()) {
          refs.push({
            sourceType: "reference_solution",
            sourceLabel: `Official Reference Solution #${idx + 1}`,
            code: c.trim(),
          });
        }
      });
    }
  }

  // 2. Check answerText or sampleAnswer if they contain code blocks or code implementations
  for (const field of ["answerText", "sampleAnswer"]) {
    const raw = masterQuestion[field];
    if (typeof raw === "string" && raw.trim()) {
      // Extract fenced code blocks if present
      const codeBlocks = [...raw.matchAll(/```([a-zA-Z0-9_+]*)\s*([\s\S]*?)```/g)];
      if (codeBlocks.length > 0) {
        for (const match of codeBlocks) {
          const blockLang = normalizeLanguageId(match[1] || normLang);
          const blockCode = match[2]?.trim();
          if (blockCode && (blockLang === normLang || !match[1])) {
            refs.push({
              sourceType: "reference_solution",
              sourceLabel: "Question Bank Reference Implementation",
              code: blockCode,
            });
          }
        }
      } else if (
        /\b(?:def |class Solution|function |public |vector<|unordered_map|return )\b/.test(raw)
      ) {
        refs.push({
          sourceType: "reference_solution",
          sourceLabel: "Question Bank Reference Solution",
          code: raw.trim(),
        });
      }
    }
  }

  return refs;
}

/**
 * Main entry point for Code Plagiarism & Originality Analysis.
 *
 * Compares candidate submission against:
 * 1. Official reference solutions in Question model
 * 2. Previous submissions by the same candidate
 * 3. Previous submissions by other candidates for the same questionKey + language
 * 4. Explicitly provided comparison dataset (comparisonCorpus)
 * 5. Hardcoded solution & test-bypass heuristics
 */
export async function analyzeCodeSimilarity({
  code = "",
  language = "python",
  questionKey = null,
  userId = null,
  sessionId = null,
  question = null,
  comparisonCorpus = [],
  referenceSolutions = [],
  registerInStore = true,
  registerCurrent = undefined,
}) {
  const shouldRegister =
    typeof registerCurrent === "boolean" ? registerCurrent : registerInStore;
  const mergedCorpus = [
    ...(Array.isArray(comparisonCorpus) ? comparisonCorpus : []),
    ...(Array.isArray(referenceSolutions)
      ? referenceSolutions.map((r) =>
          typeof r === "object"
            ? {
                ...r,
                sourceType: r.sourceType || "reference_solution",
                sourceCategory: r.label || r.sourceCategory || "Official Reference Solution",
              }
            : r
        )
      : []),
  ];
  const checkedAt = new Date();
  const astSupported = isSupportedAstLanguage(language);
  const normLang = normalizeLanguageId(language);
  const limitations = [];

  if (!astSupported) {
    limitations.push(
      `AST parser unavailable for language '${language}'; similarity computed using normalized exact matching and token Winnowing fingerprints.`
    );
  }

  if (!code || typeof code !== "string" || !code.trim()) {
    return {
      status: "insufficient_data",
      similarityScore: 0,
      confidence: 0,
      isFlagged: false,
      matchedSources: [],
      analysis: {
        exactMatch: 0,
        tokenSimilarity: 0,
        astSimilarity: astSupported ? 0 : null,
        fingerprintSimilarity: 0,
      },
      flags: [],
      limitations: ["Empty or missing code submission."],
      checkedAt,
    };
  }

  // 1. Precompute candidate normalization, tokens, and AST
  const precomputedCandidate = {
    normalizedCode: normalizeSourceCode(code, normLang),
    tokenized: tokenizeCode(code, normLang),
    ast: astSupported ? parseCodeToNormalizedAST(code, normLang) : { available: false },
  };

  if (astSupported && !precomputedCandidate.ast.available) {
    limitations.push(
      precomputedCandidate.ast.reason ||
        "AST structural analysis unavailable due to syntax error; used token and exact matching."
    );
  }

  // 2. Run Hardcoded Solution Detection (Layer F)
  const hardcodedCheck = detectHardcodedSolution(code, normLang, question);
  const flags = [...hardcodedCheck.flags];

  // 3. Gather Comparison Sources
  const comparisonSources = [];
  const candidateAnonId = userId ? anonymizeCandidateId(userId) : null;

  // 3a. Explicitly supplied comparison corpus (e.g., licensed datasets or test suites)
  if (Array.isArray(mergedCorpus)) {
    mergedCorpus.forEach((item, idx) => {
      if (typeof item === "string" && item.trim()) {
        comparisonSources.push({
          sourceType: "reference_dataset",
          sourceCategory: "Configured Reference Dataset",
          sourceId: `ref_dataset_${idx + 1}`,
          code: item,
        });
      } else if (item && typeof item.code === "string" && item.code.trim()) {
        const itemAnonId = item.userId
          ? anonymizeCandidateId(item.userId)
          : item.anonymousCandidateId || null;
        const isSameUser =
          (userId && item.userId && String(userId) === String(item.userId)) ||
          (candidateAnonId && itemAnonId && candidateAnonId === itemAnonId);

        comparisonSources.push({
          sourceType:
            item.sourceType ||
            (isSameUser ? "same_candidate_previous" : "other_candidate_submission"),
          sourceCategory:
            item.sourceCategory ||
            (isSameUser
              ? "Previous Submission (Same Candidate)"
              : item.sourceType === "reference_solution"
              ? "Official Reference Solution"
              : "Cross-Candidate Submission (Anonymized)"),
          sourceId:
            item.sourceId ||
            itemAnonId ||
            `corpus_source_${idx + 1}`,
          code: item.code,
        });
      }
    });
  }

  // 3b. Extract reference solutions from passed `question` or MongoDB `Question`
  const directRefs = extractQuestionReferenceSolutions(question, normLang);
  for (const r of directRefs) {
    comparisonSources.push({
      sourceType: r.sourceType,
      sourceCategory: r.sourceLabel,
      sourceId: "question_bank_ref",
      code: r.code,
    });
  }

  const effectiveKey =
    questionKey || question?.questionKey || question?.externalId || null;

  if (
    effectiveKey &&
    mongoose.connection &&
    mongoose.connection.readyState === 1
  ) {
    try {
      // Load private Question reference fields from MongoDB
      if (directRefs.length === 0) {
        const masterQ = await Question.findOne({
          $or: [{ questionKey: effectiveKey }, { externalId: effectiveKey }],
        })
          .select("+referenceSolutions +answerText +sampleAnswer")
          .lean();
        const dbRefs = extractQuestionReferenceSolutions(masterQ, normLang);
        for (const r of dbRefs) {
          comparisonSources.push({
            sourceType: r.sourceType,
            sourceCategory: r.sourceLabel,
            sourceId: "question_bank_ref",
            code: r.code,
          });
        }
      }

      // Load historical candidate submissions for the same question from MongoDB
      const qTextClean = String(question?.questionText || "").trim();
      const codeOr = [];
      if (effectiveKey) {
        codeOr.push({ "questions.questionKey": effectiveKey });
        codeOr.push({ "questions.externalId": effectiveKey });
      }
      if (qTextClean) {
        codeOr.push({ "questions.questionText": qTextClean });
      }

      const historicalInterviews = await Interview.find({
        ...(sessionId && mongoose.isValidObjectId(sessionId)
          ? { _id: { $ne: sessionId } }
          : {}),
        ...(codeOr.length > 0 ? { $or: codeOr } : { "questions.questionKey": effectiveKey }),
      })
        .select("userId questions.questionKey questions.questionText questions.codingSubmission.code questions.codingSubmission.language")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

      for (const hist of historicalInterviews || []) {
        const isSameCandidate =
          userId && hist.userId && String(hist.userId) === String(userId);
        const anonHistUser = anonymizeCandidateId(hist.userId);

        for (const qEntry of hist.questions || []) {
          const matchesThisQ =
            (effectiveKey && qEntry.questionKey === effectiveKey) ||
            (qTextClean && String(qEntry.questionText || "").trim().toLowerCase() === qTextClean.toLowerCase());

          if (
            matchesThisQ &&
            qEntry.codingSubmission?.code &&
            normalizeLanguageId(qEntry.codingSubmission.language || normLang) === normLang
          ) {
            comparisonSources.push({
              sourceType: isSameCandidate
                ? "same_candidate_previous"
                : "other_candidate_submission",
              sourceCategory: isSameCandidate
                ? "Previous Submission (Same Candidate)"
                : "Cross-Candidate Submission (Anonymized)",
              sourceId: anonHistUser,
              code: qEntry.codingSubmission.code,
            });
          }
        }
      }
    } catch (_dbErr) {
      // Non-blocking fallback to in-memory fingerprint store
    }
  }

  // 3c. Check in-memory fingerprint store for this questionKey + language
  if (effectiveKey) {
    const storedEntries = getStoredFingerprints(effectiveKey, normLang);
    for (const entry of storedEntries) {
      if (sessionId && entry.sessionId === String(sessionId)) continue;
      const isSameCandidate =
        candidateAnonId && entry.anonymousCandidateId === candidateAnonId;
      comparisonSources.push({
        sourceType: isSameCandidate
          ? "same_candidate_previous"
          : "other_candidate_submission",
        sourceCategory: isSameCandidate
          ? "Previous Submission (Same Candidate)"
          : "Cross-Candidate Submission (Anonymized)",
        sourceId: entry.anonymousCandidateId,
        code: entry.normalizedCode,
        precomputed: entry,
      });
    }
  }

  // Register current submission in fingerprint store for future cross-candidate checks
  if (shouldRegister && effectiveKey) {
    registerSubmissionFingerprint({
      questionKey: effectiveKey,
      language: normLang,
      userId: userId || "anonymous",
      sessionId,
      code,
    });
  }

  // 4. Handle Insufficient Comparison Data Honestly
  if (comparisonSources.length === 0) {
    limitations.push(
      "Insufficient comparison data: no reference solutions or prior candidate submissions are currently indexed for this question and language."
    );

    if (hardcodedCheck.isHardcoded) {
      return {
        status: "completed",
        similarityScore: 0,
        confidence: hardcodedCheck.confidence,
        isFlagged: true,
        matchedSources: [],
        analysis: {
          exactMatch: 0,
          tokenSimilarity: 0,
          astSimilarity: astSupported && precomputedCandidate.ast.available ? 0 : null,
          astAvailable: Boolean(astSupported && precomputedCandidate.ast.available),
          astStatus: astSupported && precomputedCandidate.ast.available ? "completed" : "unavailable",
          fingerprintSimilarity: 0,
        },
        flags,
        limitations,
        checkedAt,
      };
    }

    return {
      status: "insufficient_data",
      similarityScore: 0,
      confidence: 0,
      isFlagged: false,
      matchedSources: [],
      analysis: {
        exactMatch: 0,
        tokenSimilarity: 0,
        astSimilarity: astSupported && precomputedCandidate.ast.available ? 0 : null,
        astAvailable: Boolean(astSupported && precomputedCandidate.ast.available),
        astStatus: astSupported && precomputedCandidate.ast.available ? "completed" : "unavailable",
        fingerprintSimilarity: 0,
      },
      flags,
      limitations,
      checkedAt,
    };
  }

  // 5. Compare Candidate Code Against All Available Sources
  let bestMatch = null;
  const matchedSources = [];

  for (const src of comparisonSources) {
    const metrics = compareTwoCodeSubmissions(
      code,
      src.code,
      normLang,
      precomputedCandidate,
      src.precomputed || null
    );

    if (!bestMatch || metrics.combinedSimilarity > bestMatch.metrics.combinedSimilarity) {
      bestMatch = { src, metrics };
    }

    if (metrics.combinedSimilarity >= 65) {
      matchedSources.push({
        sourceType: src.sourceType,
        sourceCategory: src.sourceCategory,
        anonymizedReference: src.sourceId,
        similarityScore: metrics.combinedSimilarity,
        exactMatch: metrics.exactMatch === 100,
      });
    }
  }

  const topMetrics = bestMatch.metrics;
  const isCanonicalShortAlgorithm = isStandardCanonicalAlgorithmPattern(
    code,
    precomputedCandidate.tokenized,
    precomputedCandidate.ast
  );

  // 6. Apply False-Positive Protection for Standard Canonical DSA Algorithms
  // If two candidates independently implement a compact standard algorithm (like an 8-line
  // HashMap Two Sum or standard Binary Search) and it is NOT a character-for-character verbatim
  // copy with identical raw variable names, do NOT accuse the candidate of plagiarism.
  let effectiveSimilarity = topMetrics.combinedSimilarity;
  let isFlagged = hardcodedCheck.isHardcoded;

  if (isCanonicalShortAlgorithm) {
    limitations.push(
      "Standard canonical DSA algorithm structure detected; structural similarity across textbook implementations is expected and not treated as misconduct."
    );
    flags.push("STANDARD_CANONICAL_ALGORITHM_PROTECTED");
    flags.push({
      type: "canonical_algorithm_pattern",
      severity: "info",
      message:
        "Submission follows a standard canonical DSA pattern (e.g., HashMap lookup / Two Pointers). Structural overlap is normal.",
    });

    // Only flag a short canonical algorithm if it is a 100% exact verbatim copy with identical raw tokens
    // AND high token count, otherwise keep isFlagged = false
    if (
      topMetrics.exactMatch === 100 &&
      topMetrics.rawTokenSimilarity === 100 &&
      precomputedCandidate.tokenized.canonicalTokens.length >= 45
    ) {
      isFlagged = true;
    }
  } else {
    // Non-trivial implementation (> 68 tokens or custom helper functions or deep nesting)
    if (effectiveSimilarity >= 80) {
      isFlagged = true;
      flags.push({
        type: "high_code_similarity",
        severity: "warning",
        message: `High structural and token similarity (${effectiveSimilarity}%) detected with ${bestMatch.src.sourceCategory}. Flagged for manual review.`,
      });
    }
  }

  // Calculate confidence based on code length and available analysis layers
  const tokenLen = precomputedCandidate.tokenized.canonicalTokens.length;
  const lengthFactor = Math.min(1, tokenLen / 40);
  const astFactor = topMetrics.astSimilarity !== null ? 1.0 : 0.8;
  const confidence = Math.round(Math.min(98, Math.max(35, lengthFactor * 90 * astFactor)));

  // Deduplicate matchedSources by sourceCategory + anonymizedReference
  const uniqueSources = [];
  const seenSrcKeys = new Set();
  for (const ms of matchedSources.sort((a, b) => b.similarityScore - a.similarityScore)) {
    const key = `${ms.sourceType}::${ms.anonymizedReference}`;
    if (!seenSrcKeys.has(key)) {
      seenSrcKeys.add(key);
      uniqueSources.push(ms);
    }
  }

  return {
    status: "completed",
    similarityScore: effectiveSimilarity,
    confidence,
    isFlagged,
    matchedSources: uniqueSources.slice(0, 5),
    analysis: {
      exactMatch: topMetrics.exactMatch,
      tokenSimilarity: topMetrics.tokenSimilarity,
      astSimilarity: topMetrics.astSimilarity,
      astAvailable: topMetrics.astAvailable,
      astStatus: topMetrics.astAvailable ? "completed" : "unavailable",
      fingerprintSimilarity: topMetrics.fingerprintSimilarity,
    },
    flags,
    limitations,
    checkedAt,
  };
}
