/**
 * Prepzo Permanent Automated Dataset Validation & Metadata Normalization Service
 *
 * Audits every question across all categories (DSA, Software Engineering, System Design,
 * Behavioral/HR, Database & SQL, Shell & CLI, Aptitude/MCQ):
 * - Generates accurate inputFormat & outputFormat from typed function signatures (never splitting examples on commas)
 * - Cleans & verifies problem descriptions (detects missing bullet conditions & dangling stubs)
 * - Validates test cases (syntax, non-empty, deduplication, no ASCII tables)
 * - Assigns accurate output comparison strategy (including unordered_outer_ordered_inner & unordered_nested)
 * - Classifies every question as "validated", "quarantined", or "rejected" with machine-readable issues
 */

import {
  classifyQuestionDomain,
  validateTestCase,
} from "./dsaQuestionValidator.service.js";
import {
  inferReturnType,
  resolveEvaluationStrategy,
} from "./outputEvaluator.service.js";

export const DATASET_VERSION = "2026.11.29-v2";

export function isStatefulDesignQuestion(question = {}) {
  const sc = question?.starterCode || {};
  const javaCode = String(sc.java || "");
  const pyCode = String(sc.python || "");
  if (javaCode && /\bclass\s+(?!Solution\b|TreeNode\b|ListNode\b|Node\b)[A-Z][A-Za-z0-9_]*\s*\{/.test(javaCode)) {
    return true;
  }
  if (pyCode && /\bclass\s+(?!Solution\b|TreeNode\b|ListNode\b|Node\b)[A-Z][A-Za-z0-9_]*\s*[:(]/.test(pyCode)) {
    return true;
  }
  return false;
}

const JAVA_TYPE_DESCRIPTIONS = [
  [/^int\[\]\[\]$/i, "2D integer matrix (int[][])"],
  [/^char\[\]\[\]$/i, "2D character grid (char[][])"],
  [/^double\[\]\[\]$/i, "2D floating-point matrix (double[][])"],
  [/^String\[\]\[\]$/i, "2D string array (String[][])"],
  [/^List<List<Integer>>$/i, "nested list of integers (List<List<Integer>>)"],
  [/^List<List<String>>$/i, "nested list of strings (List<List<String>>)"],
  [/^List<Integer>$/i, "list of integers (List<Integer>)"],
  [/^List<String>$/i, "list of strings (List<String>)"],
  [/^int\[\]$/i, "array of integers (int[])"],
  [/^long\[\]$/i, "array of 64-bit integers (long[])"],
  [/^double\[\]$/i, "array of floating-point numbers (double[])"],
  [/^char\[\]$/i, "array of characters (char[])"],
  [/^String\[\]$/i, "array of strings (String[])"],
  [/^boolean\[\]$/i, "array of booleans (boolean[])"],
  [/^TreeNode$/i, "binary tree root (TreeNode)"],
  [/^ListNode$/i, "singly-linked list head (ListNode)"],
  [/^Node$/i, "graph / tree node (Node)"],
  [/^String$/i, "string"],
  [/^char$/i, "character"],
  [/^boolean$/i, "boolean"],
  [/^(?:int|long|short|byte)$/i, "integer"],
  [/^(?:double|float)$/i, "floating-point number"],
  [/^void$/i, "in-place modification (void)"],
];

function describeJavaType(rawType = "") {
  const clean = String(rawType || "").trim();
  for (const [re, label] of JAVA_TYPE_DESCRIPTIONS) {
    if (re.test(clean)) return label;
  }
  return clean || "value";
}

function splitTopLevelParams(paramList = "") {
  const parts = [];
  let cur = "";
  let depth = 0;
  for (const ch of String(paramList || "")) {
    if (ch === "<" || ch === "[" || ch === "(") depth++;
    else if (ch === ">" || ch === "]" || ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

/**
 * Generates clean, accurate inputFormat and outputFormat directly from typed function signatures
 * and question metadata — NEVER by splitting example strings on commas.
 */
export function generateInputOutputFormatsFromMetadata(question = {}) {
  const sigs = question.functionSignatures || {};
  const starter = question.starterCode || {};
  const javaSig = String(sigs.java || starter.java || "");
  const pySig = String(sigs.python || starter.python || "");

  if (isStatefulDesignQuestion(question)) {
    return {
      inputFormat: "Stateful class design: sequence of constructor and method invocations with arguments.",
      outputFormat: "Sequence of method return values (null for void methods).",
    };
  }

  // 1. Parse Java signature first (most strongly typed)
  const javaMatch = javaSig.match(
    /\bpublic\s+([A-Za-z0-9_<>[\]]+)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/
  );
  if (javaMatch && javaMatch[2] !== "Solution" && javaMatch[1] !== "Object") {
    const retType = javaMatch[1].trim();
    const rawParams = splitTopLevelParams(javaMatch[3]);
    const paramDescriptions = rawParams.map((p) => {
      const m = p.match(/^(.+?)\s+([a-zA-Z_][a-zA-Z0-9_]*)$/);
      if (!m) return p;
      return `${m[2]} (${describeJavaType(m[1])})`;
    });
    return {
      inputFormat:
        paramDescriptions.length > 0
          ? `Parameters: ${paramDescriptions.join(", ")}`
          : "No input parameters.",
      outputFormat: `Returns: ${describeJavaType(retType)}`,
    };
  }

  // 2. Parse Python typed signature fallback
  const pyMatch = pySig.match(/def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)(?:\s*->\s*([^:\n]+))?/);
  if (pyMatch) {
    const rawParams = splitTopLevelParams(pyMatch[2]).filter((p) => p !== "self");
    const ret = (pyMatch[3] || "").trim();
    return {
      inputFormat:
        rawParams.length > 0
          ? `Parameters: ${rawParams.join(", ")}`
          : "No input parameters.",
      outputFormat: ret ? `Returns: ${ret}` : "Returns: function output matching problem specification.",
    };
  }

  // 3. Safe fallback without comma-splitting example arrays
  return {
    inputFormat: "Standard typed function parameters as defined in the starter code signature.",
    outputFormat: "Return value matching the function signature and problem statement.",
  };
}

/**
 * Converts HTML problem statements (preserving <ul><li> bullets and math/entities)
 * into clean Markdown and strips dangling empty "Example 1: ... Constraints:" headers.
 */
export function htmlToCleanProblemMarkdown(html = "") {
  if (!html) return "";
  let text = String(html);
  // Preserve list items as markdown bullets BEFORE stripping tags
  text = text
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/li>/gi, "")
    .replace(/<\/?(?:ul|ol)[^>]*>/gi, "\n")
    .replace(/<p[^>]*>/gi, "")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<sup[^>]*>(.*?)<\/sup>/gi, "^$1")
    .replace(/<code[^>]*>(.*?)<\/code>/gi, "`$1`")
    .replace(/<strong[^>]*>(.*?)<\/strong>/gi, "**$1**")
    .replace(/<em[^>]*>(.*?)<\/em>/gi, "*$1*")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&le;/gi, "<=")
    .replace(/&ge;/gi, ">=");

  return stripTrailingEmptySections(text);
}

/**
 * Removes dangling empty Example / Constraints headings from problem descriptions
 * (while keeping actual problem text & conditions intact).
 */
export function stripTrailingEmptySections(desc = "") {
  let out = String(desc || "").replace(/\u00a0/g, " ").trim();
  // Remove everything starting from an "Example 1:" section if examples are stored separately
  const exIdx = out.search(/\n\s*Example\s*1\s*:/i);
  if (exIdx > 40) {
    out = out.slice(0, exIdx).trim();
  }
  // Remove trailing bare "Constraints:" or "Follow-up:" with nothing after
  out = out.replace(/(?:\r?\n)+\s*(?:Example\s*\d*\s*:|Constraints\s*:)\s*$/gi, "").trim();
  out = out.replace(/\n{3,}/g, "\n\n");
  return out;
}

/**
 * Detects whether a problem description is missing bulleted conditions
 * (e.g. "such that:\nReturn ..." or "following conditions:\nReturn ...").
 */
export function hasMissingConditionBullets(desc = "") {
  const s = String(desc || "");
  if (!s.trim()) return true;
  if (/(?:such that|following (?:conditions|rules|properties|operations)|defined as follows)\s*:\s*\n+\s*(?:Return|Given|Find|You|Note|Example|Constraints|$)/i.test(s)) {
    return true;
  }
  return false;
}

/**
 * Detects truncated inputFormat strings produced by legacy `.split(",")[0]`.
 */
export function isTruncatedInputFormat(inputFormat = "") {
  const s = String(inputFormat || "").trim();
  if (!s) return true;
  // Unclosed bracket or quote from comma-splitting an array/string example
  if (/=\s*\[[^\]]*$/.test(s)) return true;
  if (/=\s*"[^"]*$/.test(s)) return true;
  if (/^Input:\s*[a-zA-Z0-9_]+\s*=\s*\[[^[\]]*$/.test(s)) return true;
  return false;
}

/**
 * Permanently validates a single Question record across all categories.
 * Returns { validationStatus: "validated" | "quarantined" | "rejected", issues: string[], warnings: string[], recommendedStrategy: string }
 */
export function validateQuestionRecord(question = {}) {
  const issues = [];
  const warnings = [];

  if (!question || typeof question !== "object") {
    return { validationStatus: "rejected", issues: ["Null or invalid question object"], warnings: [], recommendedStrategy: "exact" };
  }

  if (!question.questionKey || !String(question.questionKey).trim()) {
    issues.push("Missing unique questionKey");
  }
  if (!question.questionText || String(question.questionText).trim().length < 3) {
    issues.push("Missing or too-short questionText");
  }
  if (!question.category || !String(question.category).trim()) {
    issues.push("Missing category");
  }
  if (!["Easy", "Medium", "Hard"].includes(question.difficulty)) {
    warnings.push(`Non-canonical difficulty: ${question.difficulty}`);
  }

  const isDsa = question.category === "Data Structures & Algorithms";
  let recommendedStrategy = question.evaluationStrategy || "exact";

  if (isDsa) {
    // 1. Domain purity check (exclude SQL, Database, Shell, Pandas from DSA)
    const domain = classifyQuestionDomain(question);
    if (!domain.isDsaEligible) {
      issues.push(`Misclassified non-DSA question (${domain.domain}: ${domain.reason})`);
    }

    // 2. Description completeness
    const desc = String(question.description || "").trim();
    if (desc.length < 35) {
      issues.push("Missing or truncated problem description (< 35 chars)");
    } else if (hasMissingConditionBullets(desc)) {
      issues.push("Problem description has missing condition bullet list (e.g. 'such that:' followed by no conditions)");
    }

    // 3. Input / output format check
    if (isTruncatedInputFormat(question.inputFormat)) {
      issues.push(`Truncated or malformed inputFormat: ${JSON.stringify(question.inputFormat || "")}`);
    }
    if (!question.outputFormat || String(question.outputFormat).trim().length < 5) {
      warnings.push("Missing outputFormat description");
    }

    // 4. Language starter templates & signatures
    const sc = question.starterCode || {};
    const langs = ["java", "cpp", "python", "javascript"];
    const missingLangs = langs.filter((l) => !sc[l] || String(sc[l]).trim().length < 15);
    if (missingLangs.length === 4) {
      issues.push("Missing starterCode for all 4 languages");
    } else if (missingLangs.length > 0) {
      warnings.push(`Missing starterCode for: ${missingLangs.join(", ")}`);
    }

    if (sc.java && /\bpublic\s+Object\s+\w+\s*\(\s*Object\b/.test(sc.java)) {
      issues.push("Generic Java 'public Object ... (Object ...)' template detected");
    }

    // 5. Stateful design check — quarantine until execution-verified through multi-method harness
    if (isStatefulDesignQuestion(question)) {
      if (!question.enrichmentMetadata?.executionVerified) {
        issues.push("Stateful class-design question requires multi-method execution verification before live session eligibility");
      } else {
        warnings.push("Stateful class-design question (execution verified)");
      }
    }

    // 6. Test case validation
    const pubTests = Array.isArray(question.testCases) ? question.testCases : [];
    const hidTests = Array.isArray(question.hiddenTestCases) ? question.hiddenTestCases : [];
    const allTests = [...pubTests, ...hidTests];
    if (pubTests.length === 0) {
      issues.push("No valid public test cases");
    } else {
      let invalidCount = 0;
      const seenInputs = new Set();
      let dupCount = 0;
      for (const tc of allTests) {
        const check = validateTestCase(tc);
        if (!check.valid) invalidCount++;
        const key = `${String(tc.input || "").trim()}::${String(tc.expectedOutput || "").trim()}`;
        if (seenInputs.has(key)) dupCount++;
        else seenInputs.add(key);
      }
      if (invalidCount > 0) {
        issues.push(`${invalidCount} malformed or empty test case(s) detected`);
      }
      if (dupCount > 0) {
        warnings.push(`${dupCount} duplicate test case(s) detected`);
      }
    }

    // 7. Evaluation strategy validation
    const retType = inferReturnType(question, "java");
    const resolved = resolveEvaluationStrategy(
      { ...question, evaluationStrategy: undefined },
      { returnType: retType }
    );
    recommendedStrategy = resolved.strategy;
  } else if (question.questionType === "mcq") {
    const opts = question.mcq?.options || [];
    if (!Array.isArray(opts) || opts.length < 2) {
      issues.push("MCQ question has fewer than 2 options");
    }
  } else {
    // Software Engineering, System Design, Behavioral/HR, Database & SQL, Shell & CLI
    if (String(question.questionText || "").trim().length < 10) {
      issues.push("Question prompt too short (< 10 chars)");
    }
  }

  // Classify validation status
  let validationStatus = "validated";
  if (issues.some((i) => i.startsWith("Misclassified") || i.includes("Missing unique questionKey") || i.includes("Missing or too-short questionText"))) {
    validationStatus = "rejected";
  } else if (issues.length > 0) {
    validationStatus = "quarantined";
  }

  return {
    validationStatus,
    issues,
    warnings,
    recommendedStrategy,
  };
}
