/**
 * Prepzo DSA Question Classification, Validation, Template Generation & Test Case Parsing Service
 *
 * Single source of truth used by:
 * - Interview session creation (interview.controller.js)
 * - Question bank API (questionBank.controller.js)
 * - Dataset import & enrichment pipelines (import-question-bank.js, enrich-dsa-question-bank.js)
 */

export const SUPPORTED_DSA_LANGUAGES = ["java", "cpp", "python", "javascript"];

const EXCLUDED_DOMAIN_KEYWORDS = [
  "sql",
  "database",
  "mysql",
  "postgresql",
  "mssql",
  "oraclesql",
  "shell",
  "bash",
  "pandas",
  "pythondata",
];

const ASCII_TABLE_REGEX = /\+[-+]+\+|\|\s*Column\s+Name\s*\||\+---+/i;

const SQL_DESCRIPTION_PATTERNS = [
  /\bTable:\s*[A-Za-z0-9_]+/i,
  /\bWrite\s+an?\s+SQL\s+query\b/i,
  /\bprimary\s+key\s*\(column\s+with\s+unique\s+values\)/i,
  /\bforeign\s+key\s*\(/i,
  /\bSQL\s+schema\b/i,
  /\bReturn\s+the\s+result\s+table\b/i,
  /\bSELECT\s+.+\s+FROM\s+/i,
  /\bcombination\s+of\s+columns\s+with\s+unique\s+values\s+for\s+this\s+table\b/i,
  /\bThere\s+is\s+no\s+primary\s+key\b/i,
];

const SHELL_DESCRIPTION_PATTERNS = [
  /\bbash\s+script\b/i,
  /\bshell\s+script\b/i,
  /\bfile\.txt\b/i,
  /\bone-liner\s+using\s+Unix\s+pipes\b/i,
  /\bprint\s+just\s+the\s+10th\s+line\b/i,
  /\btranspose\s+its\s+content\b/i,
];

const PANDAS_DESCRIPTION_PATTERNS = [
  /\bpandas\b/i,
  /\bpd\.DataFrame\b/,
  /\bDataFrame\b/,
];

const HEADING_ONLY_REGEX =
  /^(?:input|output|example\s*\d*|explanation|note|constraints|[\w\s]+\s+table)\s*:?$/i;

/**
 * Classifies whether a question belongs to an excluded non-DSA domain
 * (SQL / Database, Shell, Pandas) using metadata, snippets, and content signals.
 * Never relies solely on the `category` field.
 */
export function classifyQuestionDomain(question = {}, sourceMeta = null) {
  const topic = String(question.topic || "").toLowerCase();
  const title = String(question.questionText || question.title || "").toLowerCase();
  const description = String(question.description || "");
  const inputFormat = String(question.inputFormat || "");
  const tags = Array.isArray(question.tags)
    ? question.tags.map((t) => String(t).toLowerCase())
    : [];
  const expectedConcepts = Array.isArray(question.expectedConcepts)
    ? question.expectedConcepts.map((t) => String(t).toLowerCase())
    : [];
  const sourceTopics = Array.isArray(sourceMeta?.topics)
    ? sourceMeta.topics.map((t) => String(t).toLowerCase())
    : [];
  const snippetKeys = sourceMeta?.code_snippets
    ? Object.keys(sourceMeta.code_snippets).map((k) => k.toLowerCase())
    : [];

  const hasAlgoSnippets = snippetKeys.some((k) =>
    ["java", "cpp", "python3", "python", "javascript"].includes(k)
  );
  const hasSqlSnippets = snippetKeys.some((k) =>
    ["mysql", "mssql", "oraclesql", "postgresql"].includes(k)
  );
  const hasShellSnippets = snippetKeys.includes("bash");
  const hasPandasSnippets = snippetKeys.includes("pythondata");

  const metaTokens = new Set([
    ...tags,
    ...expectedConcepts,
    ...sourceTopics,
    ...topic.split(/[,/|]+/).map((s) => s.trim()),
  ]);

  const reasons = [];

  // 1. SQL / Database detection
  const isSql =
    metaTokens.has("database") ||
    metaTokens.has("sql") ||
    metaTokens.has("mysql") ||
    metaTokens.has("postgresql") ||
    (hasSqlSnippets && !hasAlgoSnippets) ||
    ASCII_TABLE_REGEX.test(description) ||
    ASCII_TABLE_REGEX.test(inputFormat) ||
    SQL_DESCRIPTION_PATTERNS.some((re) => re.test(description));

  if (isSql) reasons.push("sql_database");

  // 2. Shell detection
  const isShell =
    metaTokens.has("shell") ||
    metaTokens.has("bash") ||
    (hasShellSnippets && !hasAlgoSnippets) ||
    (!hasAlgoSnippets && SHELL_DESCRIPTION_PATTERNS.some((re) => re.test(description)));

  if (isShell) reasons.push("shell");

  // 3. Pandas detection
  const isPandas =
    metaTokens.has("pandas") ||
    (hasPandasSnippets && !hasAlgoSnippets) ||
    (!hasAlgoSnippets && PANDAS_DESCRIPTION_PATTERNS.some((re) => re.test(description)));

  if (isPandas) reasons.push("pandas");

  // Check for explicit SQL/Database/Shell/Pandas title cues if no algo snippets
  if (!hasAlgoSnippets && /\b(sql|database|shell|bash|pandas)\b/i.test(title)) {
    reasons.push("non_dsa_title");
  }

  if (reasons.length > 0) {
    let suggestedCategory = "Database & SQL";
    if (isShell && !isSql) suggestedCategory = "Shell & CLI";
    else if (isPandas && !isSql) suggestedCategory = "Data Science & Pandas";
    return {
      isDsaEligible: false,
      domain: reasons[0],
      reasons,
      suggestedCategory,
    };
  }

  return {
    isDsaEligible: true,
    domain: "dsa",
    reasons: [],
    suggestedCategory: "Data Structures & Algorithms",
  };
}

export function isExcludedFromDsaCoding(question = {}, sourceMeta = null) {
  return !classifyQuestionDomain(question, sourceMeta).isDsaEligible;
}

// ---------------------------------------------------------------------------
// Test Case Parsing & Validation
// ---------------------------------------------------------------------------

/**
 * Checks whether a single input or output string is malformed (ASCII tables,
 * headings, empty values, or unparseable prose).
 */
export function isMalformedTestValue(raw) {
  if (raw === null || raw === undefined) return true;
  const text = String(raw).trim();
  if (!text) return true;
  if (ASCII_TABLE_REGEX.test(text)) return true;
  if (HEADING_ONLY_REGEX.test(text)) return true;
  // Reject multi-row ASCII table pipes like "| 1 | 2 |"
  if (/^\s*\|.*\|\s*$/.test(text)) return true;
  // Reject lines that are only dashes/plus/equals borders
  if (/^[\s+\-=|]+$/.test(text)) return true;
  return false;
}

/**
 * Attempts to parse a DSA test case input string into structured JS values.
 * Supports:
 * - Named assignments: `nums = [2,7,11,15], target = 9`
 * - Multi-line assignments: `nums = [1,2]\ntarget = 3`
 * - Pipe-delimited arguments: `[2,7,11,15]|||9`
 * - Positional JSON literals: `[2,7,11,15], 9`, `"abc"`, `42`, `[[1,2],[3,4]]`
 * - Linked list / tree / graph arrays with `null`: `root = [3,9,20,null,null,15,7]`
 */
export function parseStructuredInputArguments(rawInput = "") {
  const clean = String(rawInput || "").trim();
  if (!clean || isMalformedTestValue(clean)) {
    return { valid: false, args: [], params: [], error: "Empty or malformed input" };
  }

  // Normalize Python-style booleans/None to JS literals when outside quotes
  const normalizeLiterals = (str) =>
    str
      .replace(/\bTrue\b/g, "true")
      .replace(/\bFalse\b/g, "false")
      .replace(/\bNone\b/g, "null");

  // 1. Pipe-delimited inputs (`arg1|||arg2`)
  if (clean.includes("|||")) {
    const parts = clean.split("|||").map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) {
      return { valid: false, args: [], params: [], error: "Empty pipe-delimited input" };
    }
    const args = [];
    const params = [];
    for (let i = 0; i < parts.length; i++) {
      try {
        const val = JSON.parse(normalizeLiterals(parts[i]));
        args.push(val);
        params.push({ name: `arg${i + 1}`, value: val });
      } catch {
        return { valid: false, args: [], params: [], error: `Unparseable argument: ${parts[i]}` };
      }
    }
    return { valid: true, args, params };
  }

  // Collapse newlines into commas between assignments
  const flattened = clean.replace(/\r?\n+/g, ", ");

  // 2. Named variable assignments: `nums = [2, 7, 11, 15], target = 9`
  const namedAssignPattern = /(?:^|,\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*=/g;
  const matches = [...flattened.matchAll(namedAssignPattern)];
  if (matches.length > 0) {
    const args = [];
    const params = [];
    for (let i = 0; i < matches.length; i++) {
      const name = matches[i][1];
      const valStart = matches[i].index + matches[i][0].length;
      const valEnd = i + 1 < matches.length ? matches[i + 1].index : flattened.length;
      const rawVal = flattened.slice(valStart, valEnd).trim().replace(/,\s*$/, "");
      if (!rawVal || isMalformedTestValue(rawVal)) {
        return { valid: false, args: [], params: [], error: `Missing value for parameter "${name}"` };
      }
      try {
        const val = JSON.parse(normalizeLiterals(rawVal));
        args.push(val);
        params.push({ name, value: val });
      } catch {
        return { valid: false, args: [], params: [], error: `Invalid literal for "${name}": ${rawVal}` };
      }
    }
    return { valid: true, args, params };
  }

  // 3. Positional JSON literal(s): `[2,7,11,15], 9` or `42` or `"hello"`
  try {
    const parsedList = JSON.parse(`[${normalizeLiterals(flattened)}]`);
    const params = parsedList.map((value, idx) => ({ name: `arg${idx + 1}`, value }));
    return { valid: true, args: parsedList, params };
  } catch {
    return { valid: false, args: [], params: [], error: "Input is not valid structured DSA literals" };
  }
}

/**
 * Validates that an expected output string is a valid structured DSA output
 * (number, boolean, string, null, array, matrix, or simple unquoted token).
 */
export function parseStructuredOutput(rawOutput = "") {
  const clean = String(rawOutput || "").trim();
  if (!clean || isMalformedTestValue(clean)) {
    return { valid: false, value: undefined, error: "Empty or malformed expectedOutput" };
  }
  const normalized = clean
    .replace(/\bTrue\b/g, "true")
    .replace(/\bFalse\b/g, "false")
    .replace(/\bNone\b/g, "null");

  try {
    const value = JSON.parse(normalized);
    return { valid: true, value };
  } catch {
    // Allow simple single-line non-prose string outputs (e.g., "abc", "YES", "1->2->3")
    if (!clean.includes("\n") && clean.length <= 200 && !/\b(?:table|column|select|rows)\b/i.test(clean)) {
      return { valid: true, value: clean };
    }
    return { valid: false, value: undefined, error: "Expected output is not a valid structured value" };
  }
}

/**
 * Extracts complete multi-line Input / Output / Explanation from raw example text.
 * Rejects SQL tables, ASCII borders, and heading-only fragments.
 */
export function parseExampleText(rawText = "") {
  const text = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!text || ASCII_TABLE_REGEX.test(text)) {
    return { valid: false, input: "", output: "", explanation: "" };
  }

  const inputMatch = text.match(/Input:\s*([\s\S]*?)(?=\n\s*Output:|$)/i);
  const outputMatch = text.match(/Output:\s*([\s\S]*?)(?=\n\s*(?:Explanation:|Note:|Constraints:)|$)/i);
  const explanationMatch = text.match(/Explanation:\s*([\s\S]+)$/i);

  const rawInput = inputMatch ? inputMatch[1].trim() : "";
  const rawOutput = outputMatch ? outputMatch[1].trim() : "";
  const explanation = explanationMatch ? explanationMatch[1].trim() : "";

  // Collapse multi-line inputs cleanly while preserving comma separation
  const input = rawInput
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(", ")
    .replace(/,\s*,+/g, ", ");

  const output = rawOutput
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");

  const parsedIn = parseStructuredInputArguments(input);
  const parsedOut = parseStructuredOutput(output);

  return {
    valid: parsedIn.valid && parsedOut.valid,
    input: parsedIn.valid ? input : "",
    output: parsedOut.valid ? output : "",
    explanation,
    parsedInput: parsedIn,
    parsedOutput: parsedOut,
  };
}

/**
 * Validates a single test case object `{ input, expectedOutput }`.
 */
export function validateTestCase(tc) {
  if (!tc || typeof tc !== "object") {
    return { valid: false, reason: "Test case is not an object" };
  }
  const input = String(tc.input ?? "").trim();
  const expectedOutput = String(tc.expectedOutput ?? "").trim();

  if (isMalformedTestValue(input)) {
    return { valid: false, reason: `Malformed test case input: "${input.slice(0, 60)}"` };
  }
  if (isMalformedTestValue(expectedOutput)) {
    return { valid: false, reason: `Malformed test case expectedOutput: "${expectedOutput.slice(0, 60)}"` };
  }

  const parsedIn = parseStructuredInputArguments(input);
  if (!parsedIn.valid) {
    return { valid: false, reason: parsedIn.error };
  }

  const parsedOut = parseStructuredOutput(expectedOutput);
  if (!parsedOut.valid) {
    return { valid: false, reason: parsedOut.error };
  }

  return {
    valid: true,
    parsedInput: parsedIn,
    parsedOutput: parsedOut,
  };
}

/**
 * Filters a list of test cases, keeping only valid executable test cases.
 */
export function filterValidTestCases(testCases = []) {
  if (!Array.isArray(testCases)) return [];
  return testCases.filter((tc) => validateTestCase(tc).valid);
}

// ---------------------------------------------------------------------------
// Type Inference & Language-Specific Code Template Generation
// ---------------------------------------------------------------------------

function inferCanonicalType(value, paramName = "") {
  const lowerName = String(paramName || "").toLowerCase();

  if (Array.isArray(value)) {
    // Detect linked list / binary tree / graph conventions by parameter name
    if (/(?:^head$|^l1$|^l2$|^list\d*$|linkedlist)/i.test(lowerName) && !Array.isArray(value[0])) {
      return "ListNode";
    }
    if (/(?:^root$|^root\d*$|^p$|^q$|tree)/i.test(lowerName) && (value.includes(null) || !Array.isArray(value[0]))) {
      return "TreeNode";
    }
    if (value.length === 0) return "int[]";
    const firstNonNull = value.find((v) => v !== null && v !== undefined);
    if (firstNonNull === undefined) return "int[]";
    if (Array.isArray(firstNonNull)) {
      const inner = firstNonNull.find((v) => v !== null && v !== undefined);
      if (typeof inner === "string") return inner.length === 1 ? "char[][]" : "String[][]";
      return "int[][]";
    }
    if (typeof firstNonNull === "string") {
      return value.every((v) => typeof v === "string" && v.length === 1) ? "char[]" : "String[]";
    }
    if (typeof firstNonNull === "boolean") return "boolean[]";
    if (typeof firstNonNull === "number") {
      return value.some((v) => !Number.isInteger(v)) ? "double[]" : "int[]";
    }
    return "int[]";
  }

  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") return Number.isInteger(value) ? "int" : "double";
  if (typeof value === "string") return "String";
  if (value === null) {
    if (/(?:^head$|^l1$|^l2$|list)/i.test(lowerName)) return "ListNode";
    if (/(?:^root$|tree)/i.test(lowerName)) return "TreeNode";
  }
  return "int";
}

function mapCanonicalType(canonicalType, lang) {
  const table = {
    int: { java: "int", cpp: "int", python: "int", js: "number" },
    double: { java: "double", cpp: "double", python: "float", js: "number" },
    boolean: { java: "boolean", cpp: "bool", python: "bool", js: "boolean" },
    String: { java: "String", cpp: "string", python: "str", js: "string" },
    "int[]": { java: "int[]", cpp: "vector<int>&", python: "List[int]", js: "number[]" },
    "double[]": { java: "double[]", cpp: "vector<double>&", python: "List[float]", js: "number[]" },
    "boolean[]": { java: "boolean[]", cpp: "vector<bool>&", python: "List[bool]", js: "boolean[]" },
    "char[]": { java: "char[]", cpp: "vector<char>&", python: "List[str]", js: "character[]" },
    "String[]": { java: "String[]", cpp: "vector<string>&", python: "List[str]", js: "string[]" },
    "int[][]": { java: "int[][]", cpp: "vector<vector<int>>&", python: "List[List[int]]", js: "number[][]" },
    "char[][]": { java: "char[][]", cpp: "vector<vector<char>>&", python: "List[List[str]]", js: "character[][]" },
    "String[][]": { java: "String[][]", cpp: "vector<vector<string>>&", python: "List[List[str]]", js: "string[][]" },
    ListNode: { java: "ListNode", cpp: "ListNode*", python: "Optional[ListNode]", js: "ListNode" },
    TreeNode: { java: "TreeNode", cpp: "TreeNode*", python: "Optional[TreeNode]", js: "TreeNode" },
  };
  const entry = table[canonicalType] || table.int;
  return entry[lang] || entry.java;
}

function mapReturnType(canonicalType, lang) {
  const mapped = mapCanonicalType(canonicalType, lang);
  // C++ return types should not be references
  if (lang === "cpp") return mapped.replace(/&$/, "");
  return mapped;
}

function defaultReturnLiteral(canonicalType, lang) {
  if (lang === "java") {
    if (canonicalType === "int") return "0";
    if (canonicalType === "double") return "0.0";
    if (canonicalType === "boolean") return "false";
    if (canonicalType === "String") return '""';
    if (canonicalType === "int[]") return "new int[]{}";
    if (canonicalType === "int[][]") return "new int[][]{}";
    if (canonicalType === "String[]") return "new String[]{}";
    if (canonicalType === "char[]") return "new char[]{}";
    return "null";
  }
  if (lang === "cpp") {
    if (canonicalType === "int") return "0";
    if (canonicalType === "double") return "0.0";
    if (canonicalType === "boolean") return "false";
    if (canonicalType === "String") return '""';
    if (canonicalType === "ListNode" || canonicalType === "TreeNode") return "nullptr";
    return "{}";
  }
  return "";
}

/**
 * Infers concrete parameter list and return type from valid test cases.
 */
export function inferSignatureSpecFromTestCases(functionName, testCases = []) {
  const validTcs = filterValidTestCases(testCases);
  if (validTcs.length === 0) return null;

  const first = validateTestCase(validTcs[0]);
  if (!first.valid) return null;

  const params = first.parsedInput.params.map((p) => ({
    name: /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(p.name) ? p.name : "arg",
    type: inferCanonicalType(p.value, p.name),
  }));

  const returnType = inferCanonicalType(first.parsedOutput.value, "result");
  const cleanName = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(String(functionName || ""))
    ? String(functionName)
    : "solve";

  return {
    functionName: cleanName,
    params,
    returnType,
  };
}

/**
 * Generates concrete, execution-engine-compatible starter templates and signatures
 * for Java, C++, Python, and JavaScript from a typed signature spec.
 */
export function generateTypedTemplates(spec) {
  if (!spec || !spec.functionName || !Array.isArray(spec.params)) return null;

  const { functionName, params, returnType } = spec;

  // Java
  const javaParams = params
    .map((p) => `${mapCanonicalType(p.type, "java")} ${p.name}`)
    .join(", ");
  const javaRet = mapReturnType(returnType, "java");
  const javaDefault = defaultReturnLiteral(returnType, "java");
  const javaSig = `public ${javaRet} ${functionName}(${javaParams})`;
  const javaCode = `class Solution {\n    ${javaSig} {\n        // Write your solution here\n        return ${javaDefault};\n    }\n}`;

  // C++
  const cppParams = params
    .map((p) => `${mapCanonicalType(p.type, "cpp")} ${p.name}`)
    .join(", ");
  const cppRet = mapReturnType(returnType, "cpp");
  const cppDefault = defaultReturnLiteral(returnType, "cpp");
  const cppSig = `${cppRet} ${functionName}(${cppParams})`;
  const cppCode = `class Solution {\npublic:\n    ${cppSig} {\n        // Write your solution here\n        return ${cppDefault};\n    }\n};`;

  // Python
  const pyParams = params
    .map((p) => `${p.name}: ${mapCanonicalType(p.type, "python")}`)
    .join(", ");
  const pyRet = mapReturnType(returnType, "python");
  const pySig = `def ${functionName}(self${pyParams ? `, ${pyParams}` : ""}) -> ${pyRet}:`;
  const pyCode = `class Solution:\n    ${pySig}\n        # Write your solution here\n        pass\n`;

  // JavaScript
  const jsParamNames = params.map((p) => p.name).join(", ");
  const jsDocParams = params
    .map((p) => ` * @param {${mapCanonicalType(p.type, "js")}} ${p.name}`)
    .join("\n");
  const jsSig = `var ${functionName} = function(${jsParamNames})`;
  const jsCode = `/**\n${jsDocParams ? `${jsDocParams}\n` : ""} * @return {${mapCanonicalType(returnType, "js")}}\n */\n${jsSig} {\n    // Write your solution here\n};`;

  return {
    starterCode: {
      java: javaCode,
      cpp: cppCode,
      python: pyCode,
      javascript: jsCode,
    },
    functionSignatures: {
      java: javaSig,
      cpp: cppSig,
      python: pySig,
      javascript: jsSig,
    },
  };
}

/**
 * Checks whether starter code for a language uses invalid generic placeholders
 * (e.g. `public Object fn(Object args)` or `void fn(auto args)`) or is incompatible
 * with the execution engine.
 */
export function hasGenericOrInvalidTemplate(starterCode = {}) {
  const issues = [];
  if (!starterCode || typeof starterCode !== "object") {
    return { valid: false, issues: ["Missing starterCode object"] };
  }

  const java = String(starterCode.java || "").trim();
  const cpp = String(starterCode.cpp || "").trim();
  const python = String(starterCode.python || "").trim();
  const javascript = String(starterCode.javascript || "").trim();

  if (!java) issues.push("Missing Java starterCode");
  else {
    if (/\bpublic\s+Object\s+\w+\s*\(\s*Object\s+args\s*\)/.test(java) || /\bpublic\s+Object\s+/.test(java)) {
      issues.push("Java starterCode uses generic Object return/parameter type");
    }
    if (!/\bclass\s+Solution\b/.test(java)) {
      issues.push("Java starterCode missing class Solution");
    }
    if (!/\bpublic\s+[\w<>[\]]+\s+[a-zA-Z_][a-zA-Z0-9_]*\s*\([^)]*\)/.test(java)) {
      issues.push("Java starterCode missing valid public method signature");
    }
  }

  if (!cpp) issues.push("Missing C++ starterCode");
  else {
    if (/\(\s*auto\s+args\s*\)/.test(cpp)) {
      issues.push("C++ starterCode uses generic auto args");
    }
    if (!/\bclass\s+Solution\b/.test(cpp)) {
      issues.push("C++ starterCode missing class Solution");
    }
  }

  if (!python) issues.push("Missing Python starterCode");
  else {
    if (/def\s+\w+\s*\(\s*self\s*,\s*\*args\s*\)/.test(python)) {
      issues.push("Python starterCode uses generic *args");
    }
    if (!/\bdef\s+[a-zA-Z_][a-zA-Z0-9_]*\s*\(/.test(python)) {
      issues.push("Python starterCode missing def method signature");
    }
  }

  if (!javascript) issues.push("Missing JavaScript starterCode");
  else {
    if (/(?:var|let|const)\s+\w+\s*=\s*function\s*\(\s*args\s*\)/.test(javascript) && /@param\s+\{\*\}\s+args/.test(javascript)) {
      issues.push("JavaScript starterCode uses generic {*} args");
    }
    if (!/(?:var|let|const)\s+[a-zA-Z_$][\w$]*\s*=\s*function\s*\(|function\s+[a-zA-Z_$][\w$]*\s*\(/.test(javascript)) {
      issues.push("JavaScript starterCode missing function declaration");
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

// ---------------------------------------------------------------------------
// Complete DSA Coding Question Validation Gate
// ---------------------------------------------------------------------------

/**
 * Validates that a question is a legitimate, complete, execution-ready DSA coding problem.
 * Returns `{ valid: boolean, errors: string[], validTestCases: Array }`.
 */
export function validateDsaCodingQuestion(question = {}, sourceMeta = null) {
  const errors = [];

  if (!question || typeof question !== "object") {
    return { valid: false, errors: ["Question is null or undefined"], validTestCases: [] };
  }

  // 1. Domain classification (exclude SQL, Database, Shell, Pandas)
  const domainCheck = classifyQuestionDomain(question, sourceMeta);
  if (!domainCheck.isDsaEligible) {
    errors.push(`Excluded non-DSA domain: ${domainCheck.reasons.join(", ")}`);
  }

  // 2. Description check
  const desc = String(question.description || "").trim();
  if (desc.length < 30) {
    errors.push("Missing or insufficient problem description");
  }

  // 3. Constraints check
  const constraints = Array.isArray(question.constraints)
    ? question.constraints.map((c) => String(c || "").trim()).filter(Boolean)
    : [];
  if (constraints.length === 0) {
    errors.push("Missing problem constraints");
  }

  // 4. Examples check
  const examples = Array.isArray(question.examples)
    ? question.examples.filter(
        (ex) =>
          ex &&
          !isMalformedTestValue(ex.inputText) &&
          !isMalformedTestValue(ex.outputText)
      )
    : [];
  if (examples.length === 0) {
    errors.push("Missing valid problem examples");
  }

  // 5. Starter code & function signature compatibility across all 4 languages
  const templateCheck = hasGenericOrInvalidTemplate(question.starterCode);
  if (!templateCheck.valid) {
    errors.push(...templateCheck.issues);
  }

  const sigs = question.functionSignatures || {};
  for (const lang of SUPPORTED_DSA_LANGUAGES) {
    if (!String(sigs[lang] || "").trim()) {
      errors.push(`Missing function signature for ${lang}`);
    }
  }

  // 6. Executable test cases check
  const allPublicTcs = Array.isArray(question.testCases) ? question.testCases : [];
  const validTestCases = filterValidTestCases(allPublicTcs);
  if (validTestCases.length === 0) {
    errors.push("No valid executable test cases");
  }

  return {
    valid: errors.length === 0,
    errors,
    validTestCases,
  };
}

/**
 * Builds a MongoDB `$match` pre-filter for DSA coding interview selection so
 * SQL/Database/Shell/Pandas, generic-template, and incomplete questions are
 * excluded at the database query layer before in-memory validation.
 */
export function buildDsaSafeMongoFilter(baseFilter = {}, { language = null } = {}) {
  const normLang = language ? String(language).trim().toLowerCase() : null;
  return {
    ...baseFilter,
    category: "Data Structures & Algorithms",
    questionType: "coding",
    validationStatus: "validated",
    "enrichmentMetadata.executionVerified": true,
    ...(normLang
      ? { verifiedLanguages: normLang }
      : { "verifiedLanguages.0": { $exists: true } }),
    topic: { $not: /\b(?:sql|database|shell|bash|pandas)\b/i },
    tags: { $nin: ["sql", "SQL", "database", "Database", "shell", "Shell", "bash", "Bash", "pandas", "Pandas"] },
    description: {
      $exists: true,
      $type: "string",
      $ne: "",
      $not: /\+[-+]+\+|\|\s*Column\s+Name\s*\||\bTable:\s*[A-Za-z0-9_]+|\bWrite\s+an?\s+SQL\s+query\b|\bReturn\s+the\s+result\s+table\b|\bbash\s+script\b|\bfile\.txt\b/i,
    },
    "constraints.0": { $exists: true },
    "examples.0": { $exists: true },
    "testCases.0": { $exists: true },
    "starterCode.java": {
      $exists: true,
      $ne: "",
      $not: /\bpublic\s+Object\s+/i,
    },
    "starterCode.cpp": {
      $exists: true,
      $ne: "",
      $not: /\(\s*auto\s+args\s*\)/i,
    },
    "starterCode.python": {
      $exists: true,
      $ne: "",
      $not: /def\s+\w+\s*\(\s*self\s*,\s*\*args\s*\)/i,
    },
    "starterCode.javascript": {
      $exists: true,
      $ne: "",
    },
  };
}
