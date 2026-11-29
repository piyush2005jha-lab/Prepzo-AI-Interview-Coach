/**
 * Prepzo Code Fingerprinting & Winnowing Service
 *
 * Implements:
 * - Token k-gram generation
 * - Winnowing algorithm (MOSS-style local minimum rolling hash selection)
 * - Token Jaccard similarity
 * - Fingerprint overlap similarity
 * - Longest matching contiguous token region
 * - Secure, privacy-preserving cross-candidate submission fingerprint store
 */

import crypto from "node:crypto";
import { tokenizeCode, normalizeSourceCode, normalizeLanguageId, parseCodeToNormalizedAST } from "./codeNormalizer.service.js";

// In-memory submission fingerprint store (supplements MongoDB persistence)
// Keyed by `${questionKey}::${language}`
const fingerprintStore = new Map();

/**
 * Deterministic 32-bit FNV-1a hash for a token k-gram string.
 */
export function hashKgram(str = "") {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Anonymizes a candidate userId into a one-way non-reversible identifier.
 * Never exposes actual userId, email, or name.
 */
export function anonymizeCandidateId(userId = "") {
  if (!userId) return "anon_unknown";
  const secret = process.env.JWT_SECRET || "prepzo_originality_salt_v1";
  return (
    "cand_" +
    crypto
      .createHmac("sha256", secret)
      .update(String(userId))
      .digest("hex")
      .slice(0, 12)
  );
}

/**
 * Generates token k-grams and Winnowing fingerprints from canonical tokens.
 *
 * @param {string[]} tokens - Canonical token array
 * @param {number} k - k-gram size (default 4)
 * @param {number} windowSize - Winnowing window size (default 4)
 */
export function generateWinnowingFingerprints(tokens = [], k = 4, windowSize = 4) {
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return { kgrams: [], hashes: [], fingerprints: [] };
  }

  const effectiveK = Math.max(1, Math.min(k, tokens.length));
  const kgrams = [];
  const hashes = [];

  for (let i = 0; i <= tokens.length - effectiveK; i++) {
    const gram = tokens.slice(i, i + effectiveK).join("|");
    kgrams.push(gram);
    hashes.push(hashKgram(gram));
  }

  if (hashes.length <= windowSize) {
    // If fewer hashes than window size, select minimum hash
    let minHash = hashes[0];
    let minPos = 0;
    for (let i = 0; i < hashes.length; i++) {
      if (hashes[i] <= minHash) {
        minHash = hashes[i];
        minPos = i;
      }
    }
    return {
      kgrams,
      hashes,
      fingerprints: hashes.length > 0 ? [{ hash: minHash, position: minPos }] : [],
    };
  }

  const fingerprints = [];
  let prevMinPos = -1;

  for (let wStart = 0; wStart <= hashes.length - windowSize; wStart++) {
    let minHash = Infinity;
    let minPos = wStart;

    for (let j = wStart; j < wStart + windowSize; j++) {
      // Rightmost minimum preferred on ties (standard Winnowing property)
      if (hashes[j] <= minHash) {
        minHash = hashes[j];
        minPos = j;
      }
    }

    if (minPos !== prevMinPos) {
      fingerprints.push({ hash: minHash, position: minPos });
      prevMinPos = minPos;
    }
  }

  return { kgrams, hashes, fingerprints };
}

/**
 * Calculates the Longest Common Contiguous Token Subsequence (longest matching region)
 * between two token arrays.
 */
export function findLongestMatchingTokenRegion(tokensA = [], tokensB = []) {
  if (!tokensA.length || !tokensB.length) {
    return { longestRun: 0, ratio: 0 };
  }

  const m = Math.min(tokensA.length, 400);
  const n = Math.min(tokensB.length, 400);
  const dp = new Array(n + 1).fill(0);
  let maxLen = 0;

  for (let i = 1; i <= m; i++) {
    for (let j = n; j >= 1; j--) {
      if (tokensA[i - 1] === tokensB[j - 1]) {
        dp[j] = dp[j - 1] + 1;
        if (dp[j] > maxLen) maxLen = dp[j];
      } else {
        dp[j] = 0;
      }
    }
  }

  const avgLen = (m + n) / 2;
  const ratio = avgLen > 0 ? Math.min(1, maxLen / avgLen) : 0;

  return {
    longestRun: maxLen,
    ratio: Math.round(ratio * 100),
  };
}

/**
 * Computes Token Jaccard similarity, Winnowing fingerprint overlap, and longest
 * matching token region between two tokenized code objects.
 */
export function compareTokenizedCode(tokenizedA, tokenizedB) {
  const canonA = tokenizedA?.canonicalTokens || [];
  const canonB = tokenizedB?.canonicalTokens || [];

  if (canonA.length === 0 || canonB.length === 0) {
    return {
      tokenSimilarity: 0,
      fingerprintSimilarity: 0,
      longestMatchingRegion: 0,
      longestMatchingRatio: 0,
      rawTokenSimilarity: 0,
    };
  }

  const winnowA = generateWinnowingFingerprints(canonA, 4, 3);
  const winnowB = generateWinnowingFingerprints(canonB, 4, 3);

  // 1. Token k-gram multiset Jaccard similarity (canonical tokens)
  const countMapA = new Map();
  const countMapB = new Map();
  for (const g of winnowA.kgrams) countMapA.set(g, (countMapA.get(g) || 0) + 1);
  for (const g of winnowB.kgrams) countMapB.set(g, (countMapB.get(g) || 0) + 1);

  let intersection = 0;
  let union = 0;
  const allGrams = new Set([...countMapA.keys(), ...countMapB.keys()]);
  for (const g of allGrams) {
    const a = countMapA.get(g) || 0;
    const b = countMapB.get(g) || 0;
    intersection += Math.min(a, b);
    union += Math.max(a, b);
  }
  const kgramJaccard = union > 0 ? intersection / union : 0;

  // 2. Raw token multiset Jaccard (measures unrenamed identifier overlap too)
  const rawA = tokenizedA?.rawTokens || [];
  const rawB = tokenizedB?.rawTokens || [];
  const rawSetA = new Set(rawA);
  const rawSetB = new Set(rawB);
  let rawInter = 0;
  for (const r of rawSetA) {
    if (rawSetB.has(r)) rawInter += 1;
  }
  const rawUnion = rawSetA.size + rawSetB.size - rawInter;
  const rawTokenSimilarity = rawUnion > 0 ? Math.round((rawInter / rawUnion) * 100) : 0;

  // 3. Winnowing Fingerprint Overlap (Dice + Jaccard blend)
  const fpHashesA = winnowA.fingerprints.map((f) => f.hash);
  const fpHashesB = winnowB.fingerprints.map((f) => f.hash);
  const fpMapA = new Map();
  const fpMapB = new Map();
  for (const h of fpHashesA) fpMapA.set(h, (fpMapA.get(h) || 0) + 1);
  for (const h of fpHashesB) fpMapB.set(h, (fpMapB.get(h) || 0) + 1);

  let fpInter = 0;
  let fpUnion = 0;
  const allFp = new Set([...fpMapA.keys(), ...fpMapB.keys()]);
  for (const h of allFp) {
    const a = fpMapA.get(h) || 0;
    const b = fpMapB.get(h) || 0;
    fpInter += Math.min(a, b);
    fpUnion += Math.max(a, b);
  }
  const fpJaccard = fpUnion > 0 ? fpInter / fpUnion : 0;
  const fpDice =
    fpHashesA.length + fpHashesB.length > 0
      ? (2 * fpInter) / (fpHashesA.length + fpHashesB.length)
      : 0;
  const fingerprintSimilarity = Math.round(((fpJaccard * 0.5 + fpDice * 0.5)) * 100);

  // 4. Longest Matching Token Region
  const region = findLongestMatchingTokenRegion(canonA, canonB);

  // Combine k-gram Jaccard (70%) and longest contiguous region ratio (30%) for tokenSimilarity
  const tokenSimilarity = Math.round(
    Math.min(100, kgramJaccard * 100 * 0.7 + region.ratio * 0.3)
  );

  return {
    tokenSimilarity,
    fingerprintSimilarity,
    longestMatchingRegion: region.longestRun,
    longestMatchingRatio: region.ratio,
    rawTokenSimilarity,
  };
}

/**
 * Registers a candidate coding submission in the secure fingerprint store.
 * Stores only normalized fingerprints, AST node descriptors, and anonymized IDs.
 */
export function registerSubmissionFingerprint({
  questionKey,
  language,
  userId,
  sessionId,
  code,
  submissionVersion = 1,
}) {
  if (!questionKey || !code || typeof code !== "string") return null;

  const normLang = normalizeLanguageId(language);
  const storeKey = `${String(questionKey).trim()}::${normLang}`;
  const anonymousId = anonymizeCandidateId(userId);
  const normalizedCode = normalizeSourceCode(code, normLang);
  const codeHash = crypto.createHash("sha256").update(normalizedCode).digest("hex");
  const tokenized = tokenizeCode(code, normLang);
  const winnow = generateWinnowingFingerprints(tokenized.canonicalTokens, 4, 3);
  const ast = parseCodeToNormalizedAST(code, normLang);

  const entry = {
    questionKey: String(questionKey).trim(),
    language: normLang,
    anonymousCandidateId: anonymousId,
    sessionId: sessionId ? String(sessionId) : null,
    submissionVersion,
    codeHash,
    normalizedCode,
    tokenized,
    fingerprints: winnow.fingerprints.map((f) => f.hash),
    ast,
    submittedAt: new Date(),
  };

  if (!fingerprintStore.has(storeKey)) {
    fingerprintStore.set(storeKey, []);
  }
  const list = fingerprintStore.get(storeKey);

  // Avoid duplicate registration of the exact same codeHash for the same session or candidate
  const exists = list.some(
    (item) =>
      item.codeHash === entry.codeHash &&
      ((entry.sessionId && item.sessionId === entry.sessionId) ||
        item.anonymousCandidateId === entry.anonymousCandidateId)
  );
  if (!exists) {
    list.push(entry);
  }

  return entry;
}

/**
 * Retrieves stored fingerprints for a given questionKey and language.
 */
export function getStoredFingerprints(questionKey, language) {
  if (!questionKey) return [];
  const normLang = normalizeLanguageId(language);
  const storeKey = `${String(questionKey).trim()}::${normLang}`;
  return fingerprintStore.get(storeKey) || [];
}

/**
 * Clears the in-memory fingerprint store (useful for isolated unit test runs).
 */
export function clearFingerprintStore() {
  fingerprintStore.clear();
}
