/**
 * Prepzo Unified Type-Aware Output Comparison & Test Case Evaluation Engine
 *
 * Shared by Run Code (runPublicTestCases), Submit Solution (runFullEvaluationSuite),
 * and AI Evaluation (evaluateCodingSubmission) across Java, C++, Python, and JavaScript.
 *
 * Evaluation strategies:
 *  1. exact               - Strict type-aware scalar comparison (string, int, boolean, null)
 *  2. ordered_collection  - Ordered comparison for arrays, nested arrays, matrices, trees, linked lists
 *  3. unordered_collection- Order-insensitive comparison (outer or deep-nested collections)
 *  4. float_tolerance     - Floating-point comparison within epsilon (default 1e-5)
 *  5. custom_validator    - Problem-specific semantic validators for multi-output problems
 */

import { parseStructuredInputArguments } from "./dsaQuestionValidator.service.js";

export const DEFAULT_FLOAT_EPSILON = 1e-5;

// ---------------------------------------------------------------------------
// 1. Return Type Inference from Function Signatures & Starter Code
// ---------------------------------------------------------------------------

/**
 * Infers a canonical return type from question signatures / starter code.
 * Returns one of:
 *   "string" | "int" | "float" | "boolean" | "null" |
 *   "array" | "nested_array" | "matrix" | "tree" | "linked_list" | "any"
 */
export function inferReturnType(question = null, language = "java") {
  if (!question || typeof question !== "object") return "any";

  const sigs = question.functionSignatures || {};
  const starter = question.starterCode || {};

  // Check Java signature first (most strongly typed)
  const javaSig = String(sigs.java || starter.java || "");
  const javaMatch = javaSig.match(/\bpublic\s+([A-Za-z0-9_<>[\]]+)\s+[a-zA-Z_][a-zA-Z0-9_]*\s*\(/);
  if (javaMatch) {
    const ret = javaMatch[1].trim();
    if (ret === "String" || ret === "char") return "string";
    if (ret === "int" || ret === "long" || ret === "short" || ret === "byte") return "int";
    if (ret === "double" || ret === "float") return "float";
    if (ret === "boolean") return "boolean";
    if (ret === "TreeNode") return "tree";
    if (ret === "ListNode") return "linked_list";
    if (ret === "int[][]" || ret === "char[][]" || ret === "double[][]" || ret === "String[][]") return "matrix";
    if (ret.startsWith("List<List<")) return "nested_array";
    if (ret.endsWith("[]") || ret.startsWith("List<")) return "array";
  }

  // Check C++ signature
  const cppSig = String(sigs.cpp || starter.cpp || "");
  const cppMatch = cppSig.match(/\b((?:std::)?(?:vector<[^>]+>|string|int|long\s+long|double|float|bool|TreeNode\*|ListNode\*))\s+[a-zA-Z_][a-zA-Z0-9_]*\s*\(/);
  if (cppMatch) {
    const ret = cppMatch[1].replace(/\s+/g, " ").trim();
    if (ret.includes("string")) return "string";
    if (ret === "int" || ret.includes("long")) return "int";
    if (ret === "double" || ret === "float") return "float";
    if (ret === "bool") return "boolean";
    if (ret.includes("TreeNode")) return "tree";
    if (ret.includes("ListNode")) return "linked_list";
    if (ret.includes("vector<vector<")) return "nested_array";
    if (ret.includes("vector<")) return "array";
  }

  // Check Python type annotation
  const pySig = String(sigs.python || starter.python || "");
  const pyMatch = pySig.match(/->\s*([^:\n]+)/);
  if (pyMatch) {
    const ret = pyMatch[1].trim();
    if (ret === "str") return "string";
    if (ret === "int") return "int";
    if (ret === "float") return "float";
    if (ret === "bool") return "boolean";
    if (ret.includes("TreeNode")) return "tree";
    if (ret.includes("ListNode")) return "linked_list";
    if (ret.includes("List[List[") || ret.includes("list[list[")) return "nested_array";
    if (ret.startsWith("List[") || ret.startsWith("list[")) return "array";
  }

  // Fallback to requested language JSDoc if available
  const jsCode = String(starter.javascript || "");
  const jsRet = jsCode.match(/@return\s+\{([^}]+)\}/);
  if (jsRet) {
    const ret = jsRet[1].trim().toLowerCase();
    if (ret === "string" || ret === "character") return "string";
    if (ret === "boolean") return "boolean";
    if (ret === "treenode") return "tree";
    if (ret === "listnode") return "linked_list";
    if (ret.endsWith("[][]")) return "nested_array";
    if (ret.endsWith("[]")) return "array";
  }

  void language;
  return "any";
}

// ---------------------------------------------------------------------------
// 2. Type-Aware Deserialization (Preserves Meaningful Whitespace & Quotes)
// ---------------------------------------------------------------------------

function normalizePythonJsonTokens(str) {
  // Replace Python literals True/False/None only outside string literals
  let out = "";
  let inDouble = false;
  let inSingle = false;
  let escaped = false;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\" && (inDouble || inSingle)) {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      out += ch;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      out += '"'; // convert single-quoted JSON elements to double quotes
      continue;
    }
    if (!inDouble && !inSingle) {
      if (str.startsWith("True", i) && !/[A-Za-z0-9_]/.test(str[i - 1] || "") && !/[A-Za-z0-9_]/.test(str[i + 4] || "")) {
        out += "true";
        i += 3;
        continue;
      }
      if (str.startsWith("False", i) && !/[A-Za-z0-9_]/.test(str[i - 1] || "") && !/[A-Za-z0-9_]/.test(str[i + 5] || "")) {
        out += "false";
        i += 4;
        continue;
      }
      if (str.startsWith("None", i) && !/[A-Za-z0-9_]/.test(str[i - 1] || "") && !/[A-Za-z0-9_]/.test(str[i + 4] || "")) {
        out += "null";
        i += 3;
        continue;
      }
    }
    out += ch;
  }
  return out;
}

/**
 * Safely deserializes an expected or actual serialized output into a typed JS value.
 * Preserves meaningful whitespace and internal quotation marks inside string values.
 */
export function deserializeOutput(raw, returnType = "any") {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null, inferredType: "null" };
  }

  // If already a non-string JS primitive/object (e.g. direct call in tests)
  if (typeof raw !== "string") {
    return { ok: true, value: raw, inferredType: typeof raw };
  }

  // For strings, DO NOT trim before checking whether it's a JSON string literal vs raw string!
  if (returnType === "string") {
    // Check if the entire string is a valid JSON string literal (e.g. "\"aba\"", "\"\"", "\"  hi  \"", "\"a\\\"b\"")
    const trimmed = raw.trim();
    if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed === "string") {
          return { ok: true, value: parsed, inferredType: "string" };
        }
      } catch {
        // Not a valid JSON string literal — treat raw string verbatim so internal quotes are preserved
      }
    }
    // Handle Python single-quoted literal (e.g. "'aba'" or "''") only if valid
    if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'") && !trimmed.slice(1, -1).includes("'")) {
      return { ok: true, value: trimmed.slice(1, -1), inferredType: "string" };
    }
    // Raw unquoted string (e.g. `aba`, `""` -> empty string, or `"  hello  "`): preserve verbatim!
    return { ok: true, value: raw, inferredType: "string" };
  }

  const trimmed = raw.trim();
  if (trimmed === "") {
    return { ok: true, value: "", inferredType: "string" };
  }

  if (returnType === "null" || /^(?:null|none|nil)$/i.test(trimmed)) {
    return { ok: true, value: null, inferredType: "null" };
  }

  if (returnType === "boolean") {
    if (/^true$/i.test(trimmed)) return { ok: true, value: true, inferredType: "boolean" };
    if (/^false$/i.test(trimmed)) return { ok: true, value: false, inferredType: "boolean" };
    return { ok: false, value: trimmed, inferredType: "boolean" };
  }

  if (returnType === "int" || returnType === "float") {
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      return { ok: true, value: Object.is(num, -0) ? 0 : num, inferredType: returnType };
    }
    // Support LeetCode in-place return format like "2, nums = [1,2,_]" -> leading numeric return value
    const inPlaceNum = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*[a-zA-Z_][a-zA-Z0-9_]*\s*=/);
    if (inPlaceNum) {
      const parsedLead = Number(inPlaceNum[1]);
      if (Number.isFinite(parsedLead)) {
        return { ok: true, value: Object.is(parsedLead, -0) ? 0 : parsedLead, inferredType: returnType };
      }
    }
    return { ok: false, value: trimmed, inferredType: returnType };
  }

  if (
    returnType === "array" ||
    returnType === "nested_array" ||
    returnType === "matrix" ||
    returnType === "tree" ||
    returnType === "linked_list"
  ) {
    try {
      const cleanedJson = normalizePythonJsonTokens(trimmed)
        .replace(/,\s*([}\]])/g, "$1");
      const parsed = JSON.parse(cleanedJson);
      if (Array.isArray(parsed)) {
        return { ok: true, value: parsed, inferredType: returnType };
      }
      if (parsed === null && (returnType === "tree" || returnType === "linked_list")) {
        return { ok: true, value: [], inferredType: returnType };
      }
    } catch {
      // fall through
    }
    return { ok: false, value: trimmed, inferredType: returnType };
  }

  // returnType === "any": infer cleanly via JSON.parse first
  try {
    const parsed = JSON.parse(normalizePythonJsonTokens(trimmed));
    if (typeof parsed === "number") {
      return { ok: true, value: Object.is(parsed, -0) ? 0 : parsed, inferredType: Number.isInteger(parsed) ? "int" : "float" };
    }
    if (typeof parsed === "boolean") return { ok: true, value: parsed, inferredType: "boolean" };
    if (parsed === null) return { ok: true, value: null, inferredType: "null" };
    if (typeof parsed === "string") return { ok: true, value: parsed, inferredType: "string" };
    if (Array.isArray(parsed)) {
      const isNested = parsed.length > 0 && Array.isArray(parsed[0]);
      return { ok: true, value: parsed, inferredType: isNested ? "nested_array" : "array" };
    }
    return { ok: true, value: parsed, inferredType: "object" };
  } catch {
    // Unquoted raw string value (preserve verbatim)
    return { ok: true, value: raw, inferredType: "string" };
  }
}

// ---------------------------------------------------------------------------
// 3. Collection & Float Comparison Helpers
// ---------------------------------------------------------------------------

function normalizeTreeArray(arr) {
  if (!Array.isArray(arr)) return arr;
  const copy = [...arr];
  while (copy.length > 0 && copy[copy.length - 1] === null) {
    copy.pop();
  }
  return copy;
}

export function compareNumbersWithTolerance(a, b, epsilon = DEFAULT_FLOAT_EPSILON) {
  if (typeof a !== "number" || typeof b !== "number") return false;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= epsilon;
}

export function compareValuesOrdered(actual, expected, { floatTolerance = false, epsilon = DEFAULT_FLOAT_EPSILON, isTree = false } = {}) {
  if (actual === expected) return true;
  if (actual === null || expected === null || actual === undefined || expected === undefined) {
    return actual === expected;
  }
  if (typeof actual === "number" && typeof expected === "number") {
    return floatTolerance
      ? compareNumbersWithTolerance(actual, expected, epsilon)
      : actual === expected;
  }
  if (typeof actual !== typeof expected) return false;

  if (Array.isArray(actual) && Array.isArray(expected)) {
    const normA = isTree ? normalizeTreeArray(actual) : actual;
    const normE = isTree ? normalizeTreeArray(expected) : expected;
    if (normA.length !== normE.length) return false;
    for (let i = 0; i < normA.length; i++) {
      if (!compareValuesOrdered(normA[i], normE[i], { floatTolerance, epsilon, isTree: false })) {
        return false;
      }
    }
    return true;
  }

  if (typeof actual === "object" && typeof expected === "object") {
    const keysA = Object.keys(actual).sort();
    const keysE = Object.keys(expected).sort();
    if (keysA.length !== keysE.length) return false;
    for (let i = 0; i < keysA.length; i++) {
      if (keysA[i] !== keysE[i]) return false;
      if (!compareValuesOrdered(actual[keysA[i]], expected[keysE[i]], { floatTolerance, epsilon })) {
        return false;
      }
    }
    return true;
  }

  return false;
}

function canonicalSortKey(val) {
  if (val === null) return "0:null";
  if (typeof val === "boolean") return `1:${val}`;
  if (typeof val === "number") return `2:${String(val).padStart(20, "0")}`;
  if (typeof val === "string") return `3:${JSON.stringify(val)}`;
  if (Array.isArray(val)) return `4:[${val.map(canonicalSortKey).join(",")}]`;
  return `5:${JSON.stringify(val)}`;
}

export function compareValuesUnordered(actual, expected, { deepUnordered = false, floatTolerance = false, epsilon = DEFAULT_FLOAT_EPSILON } = {}) {
  if (!Array.isArray(actual) || !Array.isArray(expected)) {
    return compareValuesOrdered(actual, expected, { floatTolerance, epsilon });
  }
  if (actual.length !== expected.length) return false;

  const normalizeForSort = (item) => {
    if (deepUnordered && Array.isArray(item)) {
      return [...item].map(normalizeForSort).sort((a, b) =>
        canonicalSortKey(a).localeCompare(canonicalSortKey(b))
      );
    }
    return item;
  };

  const sortedA = actual.map(normalizeForSort).sort((a, b) =>
    canonicalSortKey(a).localeCompare(canonicalSortKey(b))
  );
  const sortedE = expected.map(normalizeForSort).sort((a, b) =>
    canonicalSortKey(a).localeCompare(canonicalSortKey(b))
  );

  return compareValuesOrdered(sortedA, sortedE, { floatTolerance, epsilon });
}

// ---------------------------------------------------------------------------
// 4. Custom Problem-Specific Semantic Validators
// ---------------------------------------------------------------------------

function charFrequencyMap(str) {
  const map = new Map();
  for (const ch of str) {
    map.set(ch, (map.get(ch) || 0) + 1);
  }
  return map;
}

function mapsEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const [k, v] of a.entries()) {
    if (b.get(k) !== v) return false;
  }
  return true;
}

/**
 * Custom validator for LeetCode 767 — Reorganize String.
 * - Accepts "" ONLY when rearrangement is mathematically impossible (maxFreq > ceil(n / 2)).
 * - Otherwise validates that actual is a string with identical character frequencies
 *   and no two adjacent characters are equal.
 */
export function validateReorganizeString({ actual, input }) {
  if (typeof actual !== "string") {
    return { passed: false, reason: `Expected string output, got ${typeof actual}` };
  }
  const parsedIn = parseStructuredInputArguments(input);
  if (!parsedIn.valid || typeof parsedIn.args[0] !== "string") {
    return { passed: false, reason: "Could not parse input string s for Reorganize String" };
  }
  const s = parsedIn.args[0];
  const expectedFreq = charFrequencyMap(s);
  let maxFreq = 0;
  for (const count of expectedFreq.values()) {
    if (count > maxFreq) maxFreq = count;
  }
  const possible = maxFreq <= Math.ceil(s.length / 2);

  if (!possible) {
    return actual === ""
      ? { passed: true, reason: "Rearrangement impossible; empty string accepted" }
      : { passed: false, reason: `Rearrangement is impossible for "${s}"; expected empty string ""` };
  }

  if (actual === "") {
    return { passed: false, reason: `Valid rearrangement exists for "${s}"; empty string rejected` };
  }
  if (actual.length !== s.length) {
    return { passed: false, reason: `Output length ${actual.length} does not match input length ${s.length}` };
  }
  const actualFreq = charFrequencyMap(actual);
  if (!mapsEqual(actualFreq, expectedFreq)) {
    return { passed: false, reason: "Output character frequencies do not match input string" };
  }
  for (let i = 1; i < actual.length; i++) {
    if (actual[i] === actual[i - 1]) {
      return { passed: false, reason: `Adjacent duplicate character '${actual[i]}' at index ${i}` };
    }
  }
  return { passed: true, reason: "Valid reorganization with matching frequencies and no adjacent duplicates" };
}

/**
 * Custom validator for LeetCode 1 — Two Sum (accepts any valid index pair in any order).
 */
export function validateTwoSum({ actual, input }) {
  if (!Array.isArray(actual) || actual.length !== 2) {
    return { passed: false, reason: "Expected array of 2 indices" };
  }
  const [i, j] = actual;
  if (!Number.isInteger(i) || !Number.isInteger(j) || i === j) {
    return { passed: false, reason: "Indices must be two distinct integers" };
  }
  const parsedIn = parseStructuredInputArguments(input);
  if (!parsedIn.valid || !Array.isArray(parsedIn.args[0]) || typeof parsedIn.args[1] !== "number") {
    return { passed: false, reason: "Could not parse Two Sum input" };
  }
  const [nums, target] = parsedIn.args;
  if (i < 0 || j < 0 || i >= nums.length || j >= nums.length) {
    return { passed: false, reason: "Returned index out of bounds" };
  }
  return nums[i] + nums[j] === target
    ? { passed: true, reason: "Valid Two Sum index pair" }
    : { passed: false, reason: `nums[${i}] + nums[${j}] = ${nums[i] + nums[j]} != ${target}` };
}

/**
 * Custom validator for LeetCode 451 — Sort Characters By Frequency.
 */
export function validateSortCharsByFrequency({ actual, input }) {
  if (typeof actual !== "string") {
    return { passed: false, reason: "Expected string output" };
  }
  const parsedIn = parseStructuredInputArguments(input);
  if (!parsedIn.valid || typeof parsedIn.args[0] !== "string") {
    return { passed: false, reason: "Could not parse input string" };
  }
  const s = parsedIn.args[0];
  if (!mapsEqual(charFrequencyMap(actual), charFrequencyMap(s))) {
    return { passed: false, reason: "Character frequencies do not match input" };
  }
  // Verify characters are grouped contiguously and run lengths are non-increasing
  const seen = new Set();
  let prevRunLen = Infinity;
  let i = 0;
  while (i < actual.length) {
    const ch = actual[i];
    if (seen.has(ch)) {
      return { passed: false, reason: `Character '${ch}' is not grouped contiguously` };
    }
    seen.add(ch);
    let j = i;
    while (j < actual.length && actual[j] === ch) j++;
    const runLen = j - i;
    if (runLen > prevRunLen) {
      return { passed: false, reason: "Character frequency runs are not sorted in descending order" };
    }
    prevRunLen = runLen;
    i = j;
  }
  return { passed: true, reason: "Valid frequency-sorted string" };
}

/**
 * Custom validator for LeetCode 5 — Longest Palindromic Substring.
 */
export function validateLongestPalindromicSubstring({ actual, expected, input }) {
  if (typeof actual !== "string" || typeof expected !== "string") {
    return { passed: false, reason: "Expected string output" };
  }
  const parsedIn = parseStructuredInputArguments(input);
  if (!parsedIn.valid || typeof parsedIn.args[0] !== "string") {
    return { passed: false, reason: "Could not parse input string" };
  }
  const s = parsedIn.args[0];
  if (actual.length !== expected.length) {
    return { passed: false, reason: `Expected palindrome of length ${expected.length}, got ${actual.length}` };
  }
  if (!s.includes(actual)) {
    return { passed: false, reason: "Output is not a substring of input" };
  }
  for (let l = 0, r = actual.length - 1; l < r; l++, r--) {
    if (actual[l] !== actual[r]) {
      return { passed: false, reason: "Output is not a palindrome" };
    }
  }
  return { passed: true, reason: "Valid longest palindromic substring" };
}

const CUSTOM_VALIDATORS = [
  {
    id: "reorganize-string",
    match: (q) =>
      /\bDSA-LC-767\b/i.test(String(q?.externalId || "")) ||
      /\breorganize[\s-]+string\b/i.test(String(q?.questionText || q?.title || "")),
    validate: validateReorganizeString,
  },
  {
    id: "two-sum",
    match: (q) =>
      /^DSA-LC-1$/i.test(String(q?.externalId || "").trim()) ||
      /^two\s+sum$/i.test(String(q?.questionText || q?.title || "").trim()),
    validate: validateTwoSum,
  },
  {
    id: "sort-characters-by-frequency",
    match: (q) =>
      /\bDSA-LC-451\b/i.test(String(q?.externalId || "")) ||
      /\bsort\s+characters\s+by\s+frequency\b/i.test(String(q?.questionText || q?.title || "")),
    validate: validateSortCharsByFrequency,
  },
  {
    id: "longest-palindromic-substring",
    match: (q) =>
      /^DSA-LC-5$/i.test(String(q?.externalId || "").trim()) ||
      /\blongest\s+palindromic\s+substring\b/i.test(String(q?.questionText || q?.title || "")),
    validate: validateLongestPalindromicSubstring,
  },
];

export function resolveCustomValidator(question = null) {
  if (!question || typeof question !== "object") return null;
  return CUSTOM_VALIDATORS.find((v) => v.match(question)) || null;
}

// ---------------------------------------------------------------------------
// 5. Evaluation Strategy Selection & Unified Test Case Verdict
// ---------------------------------------------------------------------------

/**
 * Determines the appropriate evaluation strategy for a question and test case.
 *
 * Supported strategies:
 *  - exact
 *  - ordered_collection
 *  - unordered_collection (1D / multiset order-insensitive)
 *  - unordered_outer_ordered_inner (outer list order-insensitive; inner tuple/pair order preserved)
 *  - unordered_nested (both outer and inner lists order-insensitive)
 *  - multiset (order-insensitive with exact element multiplicity)
 *  - float_tolerance (numeric tolerance within epsilon)
 *  - in_place (in-place array/matrix mutation verification)
 *  - custom_validator (problem-specific semantic validator)
 */
export function resolveEvaluationStrategy(question = null, { orderInsensitive = false, returnType = "any" } = {}) {
  const custom = resolveCustomValidator(question);
  if (custom) {
    return { strategy: "custom_validator", customValidator: custom, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
  }

  // Honor explicit persisted strategy on the question document when present
  const persisted = typeof question?.evaluationStrategy === "string" ? question.evaluationStrategy.trim() : "";
  if (persisted && persisted !== "exact") {
    if (persisted === "unordered_outer_ordered_inner") {
      return { strategy: "unordered_outer_ordered_inner", customValidator: null, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
    }
    if (persisted === "unordered_nested") {
      return { strategy: "unordered_nested", customValidator: null, deepUnordered: true, epsilon: DEFAULT_FLOAT_EPSILON };
    }
    if (persisted === "unordered_collection" || persisted === "multiset") {
      const deep = returnType === "nested_array" && Boolean(question?.deepUnordered);
      return { strategy: persisted, customValidator: null, deepUnordered: deep, epsilon: DEFAULT_FLOAT_EPSILON };
    }
    if (persisted === "float_tolerance") {
      return { strategy: "float_tolerance", customValidator: null, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
    }
    if (persisted === "in_place") {
      return { strategy: "in_place", customValidator: null, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
    }
  }

  const text = `${question?.questionText || ""} ${question?.description || ""} ${question?.outputFormat || ""}`.toLowerCase();

  // Floating-point tolerance detection
  const hasFloatToleranceCue =
    returnType === "float" ||
    /\b(?:within\s+10\^-?\d|10\s*\^\s*-5|10-5|1e-5|error\s+less\s+than|rounded\s+to\s+\d+\s+decimal)\b/i.test(text);
  if (hasFloatToleranceCue) {
    return { strategy: "float_tolerance", customValidator: null, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
  }

  // Explicit strict-order cues that MUST NOT be sorted
  const hasStrictOrderCue =
    /\b(?:lexicographical(?:ly)?\s+order|sorted\s+in\s+(?:ascending|descending|non-decreasing)|in\s+ascending\s+order|in\s+descending\s+order|original\s+order|level\s+order|preorder|inorder|postorder)\b/i.test(text);

  // Unordered nested-set problems (both outer and inner order don't matter)
  const isDeepUnorderedSetProblem =
    (returnType === "nested_array" || returnType === "matrix") &&
    !hasStrictOrderCue &&
    /\b(?:group\s+anagrams|subsets|combination\s+sum|combinations|3sum|4sum|triplets|quadruplets|accounts\s+merge|find\s+duplicate\s+file)\b/i.test(text);
  if (isDeepUnorderedSetProblem) {
    return { strategy: "unordered_nested", customValidator: null, deepUnordered: true, epsilon: DEFAULT_FLOAT_EPSILON };
  }

  // Unordered outer list with ordered inner tuples/pairs/paths (e.g., Palindrome Pairs, Permutations, All Paths, Edges)
  const isOrderedInnerPairsOrPaths =
    (returnType === "nested_array" || returnType === "matrix") &&
    !hasStrictOrderCue &&
    /\b(?:palindrome\s+pairs|pair\s+of\s+indices|pairs\s+of\s+indices|all\s+the\s+palindrome\s+pairs|permutations|all\s+paths|all\s+possible\s+paths|word\s+ladder\s+ii|n-queens|critical\s+connections|reconstruct\s+itinerary|coordinates|k\s+closest\s+points|pairs\s+with\s+smallest\s+sums)\b/i.test(text);
  if (isOrderedInnerPairsOrPaths) {
    return { strategy: "unordered_outer_ordered_inner", customValidator: null, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
  }

  // General "in any order" cue
  const isUnordered =
    Boolean(orderInsensitive) ||
    Boolean(question?.orderInsensitive) ||
    /\b(?:in\s+any\s+order|any\s+order\s+is\s+accepted|return\s+the\s+answer\s+in\s+any\s+order|return\s+them\s+in\s+any\s+order)\b/i.test(text);

  if (isUnordered) {
    if (returnType === "nested_array" || returnType === "matrix") {
      // Distinguish ordered inner tuples (pairs, points, intervals, paths, edges) from unordered inner sets
      const innerIsOrderedTuple =
        /\b(?:pair|pairs|index|indices|\(i,\s*j\)|interval|intervals|point|points|coordinate|path|paths|edge|edges|sequence|subsequence|permutation|permutations|row|col)\b/i.test(text);
      if (innerIsOrderedTuple) {
        return { strategy: "unordered_outer_ordered_inner", customValidator: null, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
      }
      return { strategy: "unordered_nested", customValidator: null, deepUnordered: true, epsilon: DEFAULT_FLOAT_EPSILON };
    }
    return { strategy: "unordered_collection", customValidator: null, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
  }

  if (["array", "nested_array", "matrix", "tree", "linked_list"].includes(returnType)) {
    return { strategy: "ordered_collection", customValidator: null, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
  }

  return { strategy: "exact", customValidator: null, deepUnordered: false, epsilon: DEFAULT_FLOAT_EPSILON };
}

/**
 * Evaluates a single test case actual output against expected output using type-aware
 * deserialization and the resolved comparison strategy.
 */
export function evaluateTestCaseOutput({
  rawActual,
  rawExpected,
  rawInput = "",
  question = null,
  language = "java",
  orderInsensitive = false,
  strategyOverride = null,
  epsilon = DEFAULT_FLOAT_EPSILON,
}) {
  let returnType = inferReturnType(question, language);

  // Deserialize expected first so untyped ("any") signatures inherit expected's concrete type
  const expDeser = deserializeOutput(rawExpected, returnType);
  if (returnType === "any" && expDeser.ok && expDeser.inferredType) {
    returnType = expDeser.inferredType;
  }

  const actDeser = deserializeOutput(rawActual, returnType);

  const resolved = strategyOverride
    ? {
        strategy: strategyOverride,
        customValidator: strategyOverride === "custom_validator" ? resolveCustomValidator(question) : null,
        deepUnordered: false,
        epsilon,
      }
    : resolveEvaluationStrategy(question, { orderInsensitive, returnType });

  if (!actDeser.ok) {
    return {
      passed: false,
      strategy: resolved.strategy,
      returnType,
      actualValue: actDeser.value,
      expectedValue: expDeser.value,
      reason: `Failed to deserialize actual output as ${returnType}`,
    };
  }

  // Strategy 5: Custom problem-specific validator
  if (resolved.strategy === "custom_validator" && resolved.customValidator) {
    const customRes = resolved.customValidator.validate({
      actual: actDeser.value,
      expected: expDeser.value,
      input: rawInput,
      question,
    });
    return {
      passed: Boolean(customRes.passed),
      strategy: `custom_validator:${resolved.customValidator.id}`,
      returnType,
      actualValue: actDeser.value,
      expectedValue: expDeser.value,
      reason: customRes.reason,
    };
  }

  if (!expDeser.ok) {
    return {
      passed: false,
      strategy: resolved.strategy,
      returnType,
      actualValue: actDeser.value,
      expectedValue: expDeser.value,
      reason: `Failed to deserialize expected output as ${returnType}`,
    };
  }

  let passed = false;
  if (resolved.strategy === "float_tolerance") {
    passed = compareValuesOrdered(actDeser.value, expDeser.value, {
      floatTolerance: true,
      epsilon: resolved.epsilon || epsilon,
    });
  } else if (resolved.strategy === "unordered_outer_ordered_inner") {
    // Outer list order does not matter; inner tuple/pair/path order IS strictly preserved
    passed = compareValuesUnordered(actDeser.value, expDeser.value, {
      deepUnordered: false,
      floatTolerance: false,
    });
  } else if (resolved.strategy === "unordered_nested") {
    // Both outer and inner lists are order-insensitive (e.g. Group Anagrams, Subsets, 3Sum)
    passed = compareValuesUnordered(actDeser.value, expDeser.value, {
      deepUnordered: true,
      floatTolerance: false,
    });
  } else if (resolved.strategy === "unordered_collection" || resolved.strategy === "multiset") {
    passed = compareValuesUnordered(actDeser.value, expDeser.value, {
      deepUnordered: resolved.deepUnordered,
      floatTolerance: false,
    });
  } else if (resolved.strategy === "ordered_collection" || resolved.strategy === "in_place") {
    passed = compareValuesOrdered(actDeser.value, expDeser.value, {
      floatTolerance: false,
      isTree: returnType === "tree",
    });
  } else {
    // Strategy 1: Exact value comparison (type-aware)
    passed = compareValuesOrdered(actDeser.value, expDeser.value, {
      floatTolerance: false,
    });
  }

  return {
    passed,
    strategy: resolved.strategy,
    returnType,
    actualValue: actDeser.value,
    expectedValue: expDeser.value,
  };
}

/**
 * Formats a deserialized value for consistent display in UI test results.
 */
export function formatDisplayOutput(val, returnType = "any") {
  if (val === null || val === undefined) return "null";
  if (returnType === "string" || typeof val === "string") {
    return JSON.stringify(String(val));
  }
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "number") return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

/**
 * Re-evaluates all test case results returned by any language worker using the single
 * unified type-aware evaluation engine, then strips internal/hidden fields.
 */
export function reEvaluateWorkerResults(workerResult, { testCases = [], question = null, language = "java", orderInsensitive = false } = {}) {
  if (!workerResult || !workerResult.success || !Array.isArray(workerResult.results)) {
    return workerResult;
  }

  const tcById = new Map();
  testCases.forEach((tc, idx) => {
    tcById.set(String(tc.id || idx + 1), tc);
  });

  let allPassed = true;
  let hadRuntimeError = false;
  const updatedResults = workerResult.results.map((item, idx) => {
    const tc = tcById.get(String(item.id)) || testCases[idx] || {};
    const isHidden = Boolean(item.isHidden ?? tc.isHidden);

    // Preserve runtime errors / timeouts as failed without overriding
    if (item.error && item.error !== "Wrong Answer") {
      allPassed = false;
      hadRuntimeError = true;
      const cleanItem = { ...item };
      delete cleanItem._rawActualOutput;
      return cleanItem;
    }

    const rawActual =
      item._rawActualOutput !== undefined ? item._rawActualOutput : item.actualOutput;
    const rawExpected = tc.expectedOutput !== undefined ? tc.expectedOutput : item.expectedOutput;
    const rawInput = tc.input !== undefined ? tc.input : item.input || "";
    const tcOrderInsensitive = Boolean(tc.orderInsensitive ?? orderInsensitive);

    const verdict = evaluateTestCaseOutput({
      rawActual,
      rawExpected,
      rawInput,
      question,
      language,
      orderInsensitive: tcOrderInsensitive,
    });

    if (!verdict.passed) allPassed = false;

    const cleanItem = {
      id: item.id || String(idx + 1),
      passed: verdict.passed,
      runtimeMs: item.runtimeMs ?? 0,
      isHidden,
      evaluationStrategy: verdict.strategy,
    };

    if (!isHidden) {
      cleanItem.input = rawInput;
      cleanItem.expectedOutput = String(rawExpected ?? "");
      cleanItem.actualOutput = formatDisplayOutput(verdict.actualValue, verdict.returnType);
      if (tc.explanation || item.explanation) {
        cleanItem.explanation = tc.explanation || item.explanation;
      }
      if (!verdict.passed && verdict.reason) {
        cleanItem.error = verdict.reason;
      }
    } else if (!verdict.passed) {
      cleanItem.error = "Wrong Answer";
    }

    return cleanItem;
  });

  const passedCount = updatedResults.filter((r) => r.passed).length;
  const failedCount = updatedResults.length - passedCount;

  return {
    ...workerResult,
    allPassed,
    totalTestCases: updatedResults.length,
    passedTestCases: passedCount,
    failedTestCases: failedCount,
    executionStatus: allPassed
      ? "Accepted"
      : workerResult.timedOut
      ? "Time Limit Exceeded"
      : hadRuntimeError && passedCount === 0
      ? "Runtime Error"
      : "Wrong Answer",
    results: updatedResults,
  };
}
