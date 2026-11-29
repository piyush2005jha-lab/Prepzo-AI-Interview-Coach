/**
 * Prepzo Text & Transcript Similarity Service
 *
 * Implements:
 * - Transcript normalization
 * - Exact text overlap
 * - Word-level n-gram similarity (2-gram, 3-gram, 4-gram)
 * - Longest Common Word Sequence (LCS)
 * - TF-IDF weighted cosine similarity
 * - Common Technical Terminology Protection (discounts standard CS terminology
 *   and textbook definitions so legitimate technical vocabulary never triggers
 *   false-positive plagiarism flags)
 */

// Standard English stopwords
const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "else", "when", "while",
  "of", "at", "by", "for", "with", "about", "against", "between", "into",
  "through", "during", "before", "after", "above", "below", "to", "from",
  "up", "down", "in", "out", "on", "off", "over", "under", "again", "further",
  "once", "here", "there", "where", "why", "how", "all", "any", "both", "each",
  "few", "more", "most", "other", "some", "such", "no", "nor", "not", "only",
  "own", "same", "so", "than", "too", "very", "can", "will", "just", "should",
  "now", "is", "are", "was", "were", "be", "been", "being", "have", "has",
  "had", "having", "do", "does", "did", "doing", "would", "could", "ought",
  "i", "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them",
  "my", "your", "his", "its", "our", "their", "this", "that", "these", "those",
  "which", "who", "whom", "what", "also", "as", "because", "until",
]);

/**
 * Common Technical Terminology Protection List.
 * Multi-word and single-word standard computer science terms that naturally
 * appear in every correct technical answer.
 */
export const PROTECTED_TECHNICAL_PHRASES = [
  "two-phase commit",
  "two phase commit",
  "write-ahead logging",
  "write ahead logging",
  "consistent hashing",
  "binary search",
  "hash map",
  "hash table",
  "tcp three-way handshake",
  "three-way handshake",
  "three way handshake",
  "mutual exclusion",
  "hold and wait",
  "no preemption",
  "circular wait",
  "acid properties",
  "atomicity consistency isolation durability",
  "first normal form",
  "second normal form",
  "third normal form",
  "boyce-codd normal form",
  "data redundancy",
  "database normalization",
  "referential integrity",
  "primary key",
  "foreign key",
  "b-tree",
  "b+ tree",
  "time complexity",
  "space complexity",
  "auxiliary space",
  "big o",
  "dynamic programming",
  "sliding window",
  "two pointers",
  "breadth-first search",
  "breadth first search",
  "depth-first search",
  "depth first search",
  "object-oriented programming",
  "object oriented programming",
  "garbage collection",
  "virtual memory",
  "context switch",
  "page fault",
  "race condition",
  "load balancer",
  "message queue",
  "rate limiting",
  "token bucket",
  "leaky bucket",
  "cap theorem",
  "eventual consistency",
  "strong consistency",
  "horizontal scaling",
  "vertical scaling",
  "database sharding",
  "read replica",
  "circuit breaker",
  "inversion of control",
  "dependency injection",
  "single responsibility",
  "event loop",
  "virtual dom",
  "transmission control protocol",
  "user datagram protocol",
  "connection-oriented",
  "connectionless",
  "flow control",
  "congestion control",
  "pay-as-you-go",
  "pay as you go",
  "cloud computing",
  "cloud infrastructure",
  "infrastructure as a service",
  "platform as a service",
  "software as a service",
  "load balancing",
  "service discovery",
  "api gateway",
  "continuous integration",
  "continuous deployment",
  "model view controller",
  "single page application",
  "asynchronous processing",
  "publish subscribe",
  "pub sub",
  "deadlock prevention",
  "deadlock avoidance",
  "deadlock detection",
  "primary key constraint",
  "foreign key constraint",
];

export const PROTECTED_TECHNICAL_SINGLE_TERMS = new Set([
  "deadlock", "normalization", "denormalization", "tcp", "udp", "http", "https",
  "dns", "ip", "osi", "socket", "packet", "datagram", "ack", "syn", "fin",
  "handshake", "acid", "atomicity", "consistency", "isolation", "durability",
  "wal", "mvcc", "sql", "nosql", "index", "indexing", "btree", "transaction",
  "schema", "table", "row", "column", "join", "redundancy", "anomaly",
  "process", "thread", "mutex", "semaphore", "deadlocks", "preemption",
  "paging", "segmentation", "tlb", "kernel", "scheduler", "interrupt",
  "array", "list", "linked", "tree", "graph", "heap", "stack", "queue",
  "hashmap", "hashtable", "dictionary", "recursion", "iteration", "pointer",
  "pointers", "bfs", "dfs", "dijkstra", "sorting", "mergesort", "quicksort",
  "java", "python", "javascript", "cpp", "inheritance", "polymorphism",
  "encapsulation", "abstraction", "interface", "class", "object",
  "cache", "caching", "redis", "kafka", "sharding", "partitioning", "replica",
  "replication", "microservices", "monolith", "latency", "throughput",
  "bandwidth", "scalability", "availability", "reliability", "idempotent",
]);

/**
 * Normalizes text for exact and n-gram comparison.
 */
export function normalizeTranscriptText(text = "") {
  if (!text || typeof text !== "string") return "";
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "'")
    .replace(/[\u201C\u201D"]/g, '"')
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Tokenizes normalized text into word tokens.
 */
export function tokenizeWords(text = "", { removeStopwords = false } = {}) {
  const norm = normalizeTranscriptText(text);
  if (!norm) return [];
  const words = norm.split(" ").filter(Boolean);
  if (!removeStopwords) return words;
  return words.filter((w) => !STOPWORDS.has(w) && w.length > 1);
}

/**
 * Replaces multi-word protected technical phrases with canonical placeholders
 * and tags single-word technical terms so n-gram matching can discount them.
 */
export function maskProtectedTechnicalTerms(text = "") {
  let processed = normalizeTranscriptText(text);
  if (!processed) return { maskedText: "", technicalTermRatio: 0, rawWordCount: 0 };

  const rawWords = processed.split(" ").filter(Boolean);
  if (rawWords.length === 0) {
    return { maskedText: "", technicalTermRatio: 0, rawWordCount: 0 };
  }

  let protectedWordHits = 0;

  // Replace multi-word technical phrases
  for (const phrase of PROTECTED_TECHNICAL_PHRASES) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "gi");
    const matches = processed.match(regex);
    if (matches) {
      const phraseWords = phrase.split(/\s+/).length;
      protectedWordHits += matches.length * phraseWords;
      processed = processed.replace(regex, "__TECH_TERM__");
    }
  }

  const remainingTokens = processed.split(/\s+/).filter(Boolean);
  const maskedTokens = remainingTokens.map((tok) => {
    if (tok === "__TECH_TERM__") return tok;
    const cleanTok = tok.replace(/^-+|-+$/g, "");
    if (PROTECTED_TECHNICAL_SINGLE_TERMS.has(cleanTok)) {
      protectedWordHits += 1;
      return "__TECH_TERM__";
    }
    return cleanTok;
  });

  const nonStopwordCount = rawWords.filter((w) => !STOPWORDS.has(w)).length || 1;
  const technicalTermRatio = Math.min(1, protectedWordHits / nonStopwordCount);

  return {
    maskedText: maskedTokens.join(" "),
    maskedTokens,
    technicalTermRatio,
    rawWordCount: rawWords.length,
  };
}

/**
 * Builds word n-grams of size n.
 */
export function buildWordNgrams(tokens = [], n = 3) {
  if (!Array.isArray(tokens) || tokens.length < n) return [];
  const ngrams = [];
  for (let i = 0; i <= tokens.length - n; i++) {
    ngrams.push(tokens.slice(i, i + n).join(" "));
  }
  return ngrams;
}

/**
 * Calculates word-level n-gram similarity with Common Technical Terminology Protection.
 * N-grams composed primarily of stopwords and `__TECH_TERM__` placeholders are
 * discounted by 85% so shared technical definitions do not inflate plagiarism scores.
 */
export function calculateProtectedNgramSimilarity(textA = "", textB = "") {
  const wordsA = tokenizeWords(textA);
  const wordsB = tokenizeWords(textB);

  if (wordsA.length < 3 || wordsB.length < 3) {
    return { similarity: 0, phraseOverlap: 0, distinctiveMatches: [] };
  }

  const maskedA = maskProtectedTechnicalTerms(textA);
  const maskedB = maskProtectedTechnicalTerms(textB);

  // Evaluate 3-grams and 4-grams for phrase-level copying
  const nSize = wordsA.length >= 6 && wordsB.length >= 6 ? 4 : 3;
  const rawNgramsA = buildWordNgrams(wordsA, nSize);
  const rawNgramsB = buildWordNgrams(wordsB, nSize);
  const maskedNgramsA = buildWordNgrams(maskedA.maskedTokens, nSize);
  const maskedNgramsB = buildWordNgrams(maskedB.maskedTokens, nSize);

  if (rawNgramsA.length === 0 || rawNgramsB.length === 0) {
    return { similarity: 0, phraseOverlap: 0, distinctiveMatches: [] };
  }

  // Weight each n-gram by how many non-technical, non-stopword distinctive words it has
  const getNgramWeight = (maskedGram) => {
    const parts = maskedGram.split(" ");
    let distinctiveCount = 0;
    for (const p of parts) {
      if (p !== "__TECH_TERM__" && !STOPWORDS.has(p)) {
        distinctiveCount += 1;
      }
    }
    if (distinctiveCount === 0) return 0.08; // Pure technical term + stopwords (e.g. "mutual exclusion and hold")
    if (distinctiveCount === 1) return 0.25; // Standard connective around technical term
    if (distinctiveCount === 2) return 0.7;
    return 1.0; // Distinctive phrasing sequence
  };

  const mapB = new Map();
  rawNgramsB.forEach((gram, idx) => {
    mapB.set(gram, getNgramWeight(maskedNgramsB[idx] || gram));
  });

  let weightedIntersection = 0;
  let totalWeightA = 0;
  let totalWeightB = 0;
  const distinctiveMatches = [];

  rawNgramsB.forEach((gram, idx) => {
    totalWeightB += getNgramWeight(maskedNgramsB[idx] || gram);
  });

  const seenInA = new Set();
  rawNgramsA.forEach((gram, idx) => {
    const w = getNgramWeight(maskedNgramsA[idx] || gram);
    totalWeightA += w;
    if (mapB.has(gram) && !seenInA.has(gram)) {
      seenInA.add(gram);
      weightedIntersection += w;
      if (w >= 0.7) {
        distinctiveMatches.push(gram);
      }
    }
  });

  const unionWeight = totalWeightA + totalWeightB - weightedIntersection;
  const jaccardWeighted = unionWeight > 0 ? weightedIntersection / unionWeight : 0;
  const containmentA = totalWeightA > 0 ? weightedIntersection / totalWeightA : 0;

  // Combine Jaccard and containment (so partial copy of a paragraph is also measured)
  let combined = jaccardWeighted * 0.55 + containmentA * 0.45;

  // If short definition (< 28 words) with high density of technical terms, apply protection damper
  const avgWordLen = (wordsA.length + wordsB.length) / 2;
  const avgTechRatio = (maskedA.technicalTermRatio + maskedB.technicalTermRatio) / 2;
  if (avgWordLen <= 32 && avgTechRatio >= 0.28 && distinctiveMatches.length <= 2) {
    combined *= 0.45;
  }

  return {
    similarity: Math.round(Math.min(1, combined) * 100),
    phraseOverlap: Math.round(Math.min(1, containmentA) * 100),
    distinctiveMatches: distinctiveMatches.slice(0, 5),
  };
}

/**
 * Longest Common Word Subsequence (LCS) ratio between two transcripts.
 */
export function calculateWordLCSRatio(textA = "", textB = "") {
  const wordsA = tokenizeWords(textA);
  const wordsB = tokenizeWords(textB);
  if (wordsA.length === 0 || wordsB.length === 0) return 0;

  // Cap token arrays at 250 words for O(N*M) efficiency
  const a = wordsA.slice(0, 250);
  const b = wordsB.slice(0, 250);

  const dp = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let prev = 0;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev + 1;
      } else {
        dp[j] = Math.max(dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }

  const lcsLen = dp[b.length];
  const minLen = Math.min(a.length, b.length);
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;

  // Harmonic blend of min and max coverage
  const ratio = (lcsLen / maxLen) * 0.6 + (lcsLen / minLen) * 0.4;
  return Math.round(Math.min(1, ratio) * 100);
}

/**
 * TF-IDF weighted cosine similarity with technical-term damping.
 */
export function calculateTfIdfSimilarity(textA = "", textB = "", corpusDocs = []) {
  const tokensA = tokenizeWords(textA, { removeStopwords: true });
  const tokensB = tokenizeWords(textB, { removeStopwords: true });

  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const allDocs = [
    tokensA,
    tokensB,
    ...corpusDocs.map((d) => tokenizeWords(d, { removeStopwords: true })),
  ].filter((d) => d.length > 0);

  const docCount = allDocs.length;
  const df = new Map();
  for (const doc of allDocs) {
    const unique = new Set(doc);
    for (const term of unique) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const buildVector = (tokens) => {
    const tf = new Map();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }
    const vec = new Map();
    for (const [term, count] of tf.entries()) {
      const termDf = df.get(term) || 1;
      // Smooth IDF + strong discount if term is a standard protected technical term
      let idf = Math.log(1 + docCount / termDf);
      if (PROTECTED_TECHNICAL_SINGLE_TERMS.has(term)) {
        idf *= 0.25;
      }
      vec.set(term, (count / tokens.length) * idf);
    }
    return vec;
  };

  const vecA = buildVector(tokensA);
  const vecB = buildVector(tokensB);

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, valA] of vecA.entries()) {
    normA += valA * valA;
    if (vecB.has(term)) {
      dot += valA * vecB.get(term);
    }
  }
  for (const valB of vecB.values()) {
    normB += valB * valB;
  }

  if (normA === 0 || normB === 0) return 0;
  const cosine = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.round(Math.min(1, Math.max(0, cosine)) * 100);
}

/**
 * Calculates exact normalized text overlap (100% if identical after normalization,
 * or substring containment ratio if verbatim sentences are copied).
 */
export function calculateExactTextOverlap(textA = "", textB = "") {
  const normA = normalizeTranscriptText(textA);
  const normB = normalizeTranscriptText(textB);

  if (!normA || !normB) return 0;
  if (normA === normB) return 100;

  // Check sentence-level verbatim matches (for multi-sentence answers)
  const splitSentences = (str) =>
    String(str || "")
      .toLowerCase()
      .split(/[.!?]+/)
      .map((s) => normalizeTranscriptText(s))
      .filter((s) => s.split(" ").filter(Boolean).length >= 6);

  const sentsA = splitSentences(textA);
  const sentsB = splitSentences(textB);

  if (sentsA.length > 0 && sentsB.length > 0) {
    let matchedWordCount = 0;
    let totalWordsA = normA.split(" ").length;

    for (const sA of sentsA) {
      const maskedInfo = maskProtectedTechnicalTerms(sA);
      // Only treat a single matching sentence as verbatim copy if it isn't a short textbook formula
      const isShortStandardDef =
        maskedInfo.rawWordCount <= 18 && maskedInfo.technicalTermRatio >= 0.35;

      if (!isShortStandardDef && (sentsB.includes(sA) || normB.includes(sA))) {
        matchedWordCount += sA.split(" ").length;
      }
    }

    if (matchedWordCount > 0 && totalWordsA > 0) {
      return Math.min(100, Math.round((matchedWordCount / totalWordsA) * 100));
    }
  }

  // Check if entire normA is a verbatim substring of normB (and is sufficiently long)
  const wordsA = normA.split(" ");
  if (wordsA.length >= 15 && normB.includes(normA)) {
    return 95;
  }
  if (normB.split(" ").length >= 15 && normA.includes(normB)) {
    const ratio = normB.split(" ").length / wordsA.length;
    return Math.min(95, Math.round(ratio * 100));
  }

  return 0;
}

/**
 * Builds character q-grams (default length 4) for character-level morphological similarity.
 */
export function buildCharacterNgrams(text = "", q = 4) {
  const norm = normalizeTranscriptText(text).replace(/\s+/g, " ");
  if (!norm || norm.length < q) return [];
  const ngrams = [];
  for (let i = 0; i <= norm.length - q; i++) {
    ngrams.push(norm.slice(i, i + q));
  }
  return ngrams;
}

/**
 * Calculates character n-gram (q-gram) similarity between two texts.
 * Catches slight typos, morphological variations, and paraphrasing with small edits.
 */
export function calculateCharacterNgramSimilarity(textA = "", textB = "", q = 4) {
  const ngramsA = buildCharacterNgrams(textA, q);
  const ngramsB = buildCharacterNgrams(textB, q);

  if (ngramsA.length === 0 || ngramsB.length === 0) return 0;

  const setB = new Set(ngramsB);
  let intersectionCount = 0;
  const seenA = new Set();

  for (const gram of ngramsA) {
    if (setB.has(gram) && !seenA.has(gram)) {
      seenA.add(gram);
      intersectionCount += 1;
    }
  }

  const uniqueA = new Set(ngramsA).size;
  const uniqueB = setB.size;
  const unionCount = uniqueA + uniqueB - intersectionCount;

  if (unionCount === 0) return 0;
  const jaccard = intersectionCount / unionCount;
  const containment = uniqueA > 0 ? intersectionCount / uniqueA : 0;

  const combined = jaccard * 0.6 + containment * 0.4;
  return Math.round(Math.min(1, Math.max(0, combined)) * 100);
}

/**
 * Calculates Token Jaccard similarity across non-stopword tokens with technical term damping.
 */
export function calculateTokenJaccardSimilarity(textA = "", textB = "") {
  const tokensA = tokenizeWords(textA, { removeStopwords: true });
  const tokensB = tokenizeWords(textB, { removeStopwords: true });

  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);

  let weightedIntersection = 0;
  let totalWeightA = 0;
  let totalWeightB = 0;

  for (const t of setA) {
    const isTech = PROTECTED_TECHNICAL_SINGLE_TERMS.has(t);
    const weight = isTech ? 0.25 : 1.0;
    totalWeightA += weight;
    if (setB.has(t)) {
      weightedIntersection += weight;
    }
  }

  for (const t of setB) {
    const isTech = PROTECTED_TECHNICAL_SINGLE_TERMS.has(t);
    const weight = isTech ? 0.25 : 1.0;
    totalWeightB += weight;
  }

  const unionWeight = totalWeightA + totalWeightB - weightedIntersection;
  if (unionWeight <= 0) return 0;

  const jaccard = weightedIntersection / unionWeight;
  const containment = totalWeightA > 0 ? weightedIntersection / totalWeightA : 0;
  const score = jaccard * 0.55 + containment * 0.45;

  return Math.round(Math.min(1, Math.max(0, score)) * 100);
}

/**
 * Calculates sentence-level overlap between candidate answer and comparison source.
 * Identifies whether complete sentences or paragraphs are verbatim or structurally lifted.
 */
export function calculateSentenceOverlap(textA = "", textB = "") {
  const splitSentences = (str) =>
    String(str || "")
      .split(/[.!?\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.split(/\s+/).filter(Boolean).length >= 5);

  const rawSentsA = splitSentences(textA);
  const rawSentsB = splitSentences(textB);

  if (rawSentsA.length === 0 || rawSentsB.length === 0) {
    return {
      sentenceOverlap: 0,
      matchedSentencesCount: 0,
      totalSentences: rawSentsA.length,
      matchedPairs: [],
    };
  }

  const normSentsB = rawSentsB.map((s) => normalizeTranscriptText(s));
  let matchedCount = 0;
  const matchedPairs = [];

  for (const sA of rawSentsA) {
    const normA = normalizeTranscriptText(sA);
    const maskedA = maskProtectedTechnicalTerms(sA);
    const isShortStandard = maskedA.rawWordCount <= 16 && maskedA.technicalTermRatio >= 0.35;

    let bestSentSim = 0;
    let bestMatchedB = null;

    for (let j = 0; j < normSentsB.length; j++) {
      const normB = normSentsB[j];
      if (normA === normB && !isShortStandard) {
        bestSentSim = 100;
        bestMatchedB = rawSentsB[j];
        break;
      }
      const charSim = calculateCharacterNgramSimilarity(normA, normB, 4);
      const wordSim = calculateProtectedNgramSimilarity(normA, normB).similarity;
      const jaccard = calculateTokenJaccardSimilarity(normA, normB);
      const lcs = calculateWordLCSRatio(normA, normB);
      const sim = Math.round(jaccard * 0.4 + charSim * 0.35 + lcs * 0.15 + wordSim * 0.1);
      if (sim > bestSentSim) {
        bestSentSim = sim;
        bestMatchedB = rawSentsB[j];
      }
    }

    if (bestSentSim >= 70 || (bestSentSim >= 45 && !isShortStandard)) {
      matchedCount += bestSentSim >= 70 ? 1 : 0.6;
      matchedPairs.push({
        sentenceA: sA,
        matchedSentence: bestMatchedB,
        similarity: bestSentSim,
      });
    }
  }

  const overlapRatio = rawSentsA.length > 0 ? (matchedCount / rawSentsA.length) * 100 : 0;
  return {
    sentenceOverlap: Math.round(Math.min(100, Math.max(0, overlapRatio))),
    matchedSentencesCount: Math.round(matchedCount),
    totalSentences: rawSentsA.length,
    matchedPairs: matchedPairs.slice(0, 5),
  };
}

/**
 * Multi-layer text similarity aggregator combining:
 * 1. Exact text overlap (Layer A)
 * 2. Sentence-level overlap (Layer B)
 * 3. Word n-gram similarity (Layer C)
 * 4. Character n-gram / q-gram similarity (Layer D)
 * 5. Token Jaccard similarity (Layer E)
 * 6. Word LCS sequence ratio (Layer F)
 * 7. TF-IDF cosine similarity (Layer G)
 */
export function calculateMultiLayerTextSimilarity(textA = "", textB = "", corpusDocs = []) {
  const exactSim = calculateExactTextOverlap(textA, textB);
  const sentenceObj = calculateSentenceOverlap(textA, textB);
  const ngramObj = calculateProtectedNgramSimilarity(textA, textB);
  const charSim = calculateCharacterNgramSimilarity(textA, textB, 4);
  const tokenJaccard = calculateTokenJaccardSimilarity(textA, textB);
  const lcsSim = calculateWordLCSRatio(textA, textB);
  const tfidfSim = calculateTfIdfSimilarity(textA, textB, corpusDocs);

  // If exact text overlap is 100%, composite is 100%
  if (exactSim === 100) {
    return {
      compositeScore: 100,
      exactSim,
      sentenceOverlap: 100,
      ngramSimilarity: 100,
      charNgramSimilarity: 100,
      tokenJaccard: 100,
      lcsSimilarity: 100,
      tfidfSimilarity: 100,
      distinctiveMatches: ngramObj.distinctiveMatches,
      matchedSentencePairs: sentenceObj.matchedPairs,
    };
  }

  // Blended composite calculation:
  // - Word N-Gram + Sentence-level structural overlap for verbatim/block copying
  // - Token Jaccard + Character N-Gram + LCS sequence for paraphrased copying
  let vocabParaphraseBlend =
    sentenceObj.totalSentences <= 1
      ? Math.round(tokenJaccard * 0.45 + charSim * 0.35 + lcsSim * 0.1 + tfidfSim * 0.1)
      : Math.round(
          tokenJaccard * 0.35 +
            charSim * 0.3 +
            sentenceObj.sentenceOverlap * 0.15 +
            lcsSim * 0.1 +
            tfidfSim * 0.1
        );

  if (tokenJaccard >= 45 && charSim >= 40 && lcsSim >= 35) {
    vocabParaphraseBlend = Math.max(vocabParaphraseBlend, 46);
  }
  const structuralPhraseBlend = Math.round(
    ngramObj.similarity * 0.4 +
      sentenceObj.sentenceOverlap * 0.35 +
      charSim * 0.15 +
      tokenJaccard * 0.1
  );

  let composite = Math.max(structuralPhraseBlend, vocabParaphraseBlend);

  // If substantial verbatim sentences exist (exactSim >= 40), boost composite
  if (exactSim >= 40) {
    composite = Math.max(composite, exactSim * 0.6 + ngramObj.similarity * 0.4);
  }

  // Common Technical Terminology Protection:
  // If exact match is 0, distinctive matches are 0, and technical ratio is high,
  // cap similarity below plagiarism review threshold (48%)
  const maskedA = maskProtectedTechnicalTerms(textA);
  if (
    exactSim === 0 &&
    ngramObj.distinctiveMatches.length === 0 &&
    maskedA.technicalTermRatio >= 0.28
  ) {
    composite = Math.min(composite, 48);
  }

  return {
    compositeScore: Math.round(Math.min(100, Math.max(0, composite))),
    exactSim,
    sentenceOverlap: sentenceObj.sentenceOverlap,
    ngramSimilarity: ngramObj.similarity,
    charNgramSimilarity: charSim,
    tokenJaccard,
    lcsSimilarity: lcsSim,
    tfidfSimilarity: tfidfSim,
    distinctiveMatches: ngramObj.distinctiveMatches,
    matchedSentencePairs: sentenceObj.matchedPairs,
  };
}
