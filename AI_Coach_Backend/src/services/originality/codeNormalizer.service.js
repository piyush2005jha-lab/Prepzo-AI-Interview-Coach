/**
 * Prepzo Multi-Language Code Normalizer, Tokenizer & Structural AST Parser
 *
 * Supports:
 * - Python (python, py, python3)
 * - JavaScript (javascript, js, node)
 * - Java (java)
 * - C++ (cpp, c++)
 *
 * Capabilities:
 * 1. Source normalization (strips comments & docstrings, normalizes whitespace/formatting
 *    while preserving operators, control flow, function calls, literals, and structure).
 * 2. Language-aware lexical tokenization with canonical identifier alpha-renaming
 *    (maps local variables to V0, V1, ... and user functions to F0, F1, ...).
 * 3. Structural AST extraction & comparison (node types, expression structures,
 *    function structures, control flow skeleton, statement sequences).
 */

export const SUPPORTED_CODE_LANGUAGES = new Set([
  "python",
  "py",
  "python3",
  "javascript",
  "js",
  "node",
  "java",
  "cpp",
  "c++",
]);

const LANGUAGE_KEYWORDS = new Set([
  // Control flow & common keywords across Python, JS, Java, C++
  "if", "else", "elif", "for", "while", "do", "switch", "case", "default",
  "break", "continue", "return", "yield", "try", "catch", "except", "finally",
  "throw", "raise", "class", "struct", "interface", "enum", "extends", "implements",
  "def", "function", "lambda", "public", "private", "protected", "static", "final",
  "const", "let", "var", "auto", "void", "int", "long", "short", "byte", "float",
  "double", "char", "bool", "boolean", "string", "String", "unsigned", "signed",
  "size_t", "new", "delete", "this", "self", "super", "import", "from", "as",
  "include", "using", "namespace", "std", "in", "of", "not", "and", "or", "is",
  "pass", "None", "null", "nullptr", "undefined", "true", "false", "True", "False",
  "async", "await", "typeof", "instanceof",
]);

const BUILTIN_IDENTIFIERS = new Set([
  // Standard library types & methods that should NOT be alpha-renamed as user variables
  "Solution", "List", "Dict", "Set", "Tuple", "Optional", "Map", "WeakMap", "WeakSet",
  "Array", "Object", "Number", "Boolean", "Math", "JSON", "Promise", "Error",
  "ArrayList", "LinkedList", "HashMap", "HashSet", "TreeMap", "TreeSet", "PriorityQueue",
  "Queue", "Deque", "ArrayDeque", "Stack", "Collections", "Arrays", "Integer", "Long",
  "Character", "StringBuilder", "System", "out", "println", "print",
  "vector", "map", "unordered_map", "set", "unordered_set", "queue", "priority_queue",
  "stack", "deque", "pair", "make_pair", "tuple", "sort", "reverse", "min", "max",
  "abs", "swap", "lower_bound", "upper_bound", "begin", "end", "rbegin", "rend",
  "push_back", "pop_back", "emplace_back", "push", "pop", "top", "front", "back",
  "insert", "erase", "find", "count", "size", "empty", "clear", "length",
  "get", "set", "put", "has", "add", "remove", "contains", "containsKey",
  "getOrDefault", "putIfAbsent", "toCharArray", "charAt", "substring", "slice",
  "splice", "split", "join", "indexOf", "includes", "map", "filter", "reduce",
  "forEach", "some", "every", "fill", "concat", "keys", "values", "entries",
  "range", "len", "enumerate", "zip", "sorted", "reversed", "sum", "any", "all",
  "append", "extend", "popleft", "defaultdict", "Counter", "deque", "heappush",
  "heappop", "heapify", "bisect_left", "bisect_right", "lru_cache", "cache",
  "float", "int", "str", "list", "dict", "set", "tuple", "ord", "chr",
  "ListNode", "TreeNode", "val", "next", "left", "right",
]);

/**
 * Canonicalizes language name.
 */
export function normalizeLanguageId(language = "") {
  const norm = String(language || "").trim().toLowerCase();
  if (norm === "py" || norm === "python3" || norm === "python") return "python";
  if (norm === "js" || norm === "node" || norm === "javascript") return "javascript";
  if (norm === "java") return "java";
  if (norm === "cpp" || norm === "c++") return "cpp";
  return norm || "unknown";
}

export function isSupportedAstLanguage(language = "") {
  return SUPPORTED_CODE_LANGUAGES.has(String(language || "").trim().toLowerCase());
}

/**
 * Strips comments and docstrings while preserving string literals.
 */
export function stripCommentsPreservingStrings(code = "", language = "python") {
  if (!code || typeof code !== "string") return "";
  const lang = normalizeLanguageId(language);

  let out = "";
  let i = 0;
  const n = code.length;

  while (i < n) {
    // Handle Python triple-quoted docstrings / strings
    if (
      lang === "python" &&
      (code.startsWith('"""', i) || code.startsWith("'''", i))
    ) {
      const quote = code.slice(i, i + 3);
      const endIdx = code.indexOf(quote, i + 3);
      if (endIdx === -1) break;
      i = endIdx + 3;
      continue;
    }

    // Handle C-style block comments /* ... */
    if (lang !== "python" && code.startsWith("/*", i)) {
      const endIdx = code.indexOf("*/", i + 2);
      if (endIdx === -1) break;
      i = endIdx + 2;
      continue;
    }

    // Handle C-style single-line comments // ...
    if (lang !== "python" && code.startsWith("//", i)) {
      const nlIdx = code.indexOf("\n", i + 2);
      if (nlIdx === -1) break;
      i = nlIdx;
      continue;
    }

    // Handle Python / C++ preprocessor single-line # comments
    if (code[i] === "#") {
      if (lang === "python" || (lang === "cpp" && /^\s*#\s*include/.test(code.slice(i, i + 20)))) {
        const nlIdx = code.indexOf("\n", i + 1);
        if (nlIdx === -1) break;
        i = nlIdx;
        continue;
      }
    }

    // Handle string literals "..." or '...' or `...`
    if (code[i] === '"' || code[i] === "'" || (lang === "javascript" && code[i] === "`")) {
      const quote = code[i];
      out += quote;
      i++;
      while (i < n && code[i] !== quote) {
        if (code[i] === "\\") {
          out += code.slice(i, i + 2);
          i += 2;
        } else {
          out += code[i];
          i++;
        }
      }
      if (i < n) {
        out += code[i];
        i++;
      }
      continue;
    }

    out += code[i];
    i++;
  }

  return out;
}

/**
 * Normalizes source code for Exact Matching:
 * - Removes comments, docstrings, and boilerplate imports/type-annotations
 * - Normalizes whitespace and formatting differences
 * - Preserves operators, control flow, function calls, literals, and algorithmic structure
 */
export function normalizeSourceCode(code = "", language = "python") {
  if (!code || typeof code !== "string") return "";
  const lang = normalizeLanguageId(language);
  let stripped = stripCommentsPreservingStrings(code, lang);

  if (lang === "python") {
    // Strip optional Python type hints like `: List[int]` and `-> List[int]` so formatting/typing style doesn't hide exact matches
    stripped = stripped
      .replace(/\s*->\s*[a-zA-Z0-9_[\],\s]+(?=:)/g, "")
      .replace(/:\s*(?:List|Dict|Set|Tuple|Optional)\[[^\]]+\]/g, "");
  }

  const lines = stripped
    .split(/\r?\n/)
    .map((line) => {
      let cleaned = line
        .trim()
        .replace(/\s+/g, " ")
        .replace(/\s*([+\-*/%=<>!&|^~?:,;()[\]{}])\s*/g, "$1")
        .replace(/;+$/g, "");
      if (lang === "python") {
        cleaned = cleaned.replace(/^(if|elif|while)\((.*)\):$/, "$1 $2:");
      }
      return cleaned;
    })
    .filter(Boolean);

  return lines.join("\n");
}

/**
 * Lexical tokenizer with canonical alpha-renaming of user-defined identifiers.
 */
export function tokenizeCode(code = "", language = "python") {
  const lang = normalizeLanguageId(language);
  const stripped = stripCommentsPreservingStrings(code, lang);

  // Strip Python type annotations before tokenizing
  const cleaned =
    lang === "python"
      ? stripped
          .replace(/\s*->\s*[a-zA-Z0-9_[\],\s]+(?=:)/g, "")
          .replace(/:\s*(?:List|Dict|Set|Tuple|Optional)\[[^\]]+\]/g, "")
      : stripped;

  const tokenRegex =
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|===|!==|==|!=|<=|>=|\+=|-=|\*=|\/=|&&|\|\||\+\+|--|->|<<|>>|[a-zA-Z_$][a-zA-Z0-9_$]*|[+\-*/%=<>!&|^~?:.,;()[\]{}]/g;

  const rawMatches = cleaned.match(tokenRegex) || [];

  const rawTokens = [];
  const canonicalTokens = [];
  const identifierMap = new Map();
  const functionMap = new Map();
  let varCounter = 0;
  let funcCounter = 0;

  for (let i = 0; i < rawMatches.length; i++) {
    const tok = rawMatches[i];
    const prevTok = i > 0 ? rawMatches[i - 1] : "";
    const nextTok = i + 1 < rawMatches.length ? rawMatches[i + 1] : "";

    // Ignore purely cosmetic semicolons and brace-only tokens so formatting styles align
    if (tok === ";") continue;

    // String literal
    if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("`")) {
      rawTokens.push(`STR:${tok}`);
      canonicalTokens.push(`STR:${tok.slice(1, -1)}`);
      continue;
    }

    // Numeric literal
    if (/^\d/.test(tok)) {
      rawTokens.push(`NUM:${tok}`);
      canonicalTokens.push(`NUM:${tok}`);
      continue;
    }

    // Identifier or Keyword
    if (/^[a-zA-Z_$]/.test(tok)) {
      // Normalize boolean and null literals across languages
      if (tok === "True" || tok === "true") {
        rawTokens.push("BOOL:true");
        canonicalTokens.push("BOOL:true");
        continue;
      }
      if (tok === "False" || tok === "false") {
        rawTokens.push("BOOL:false");
        canonicalTokens.push("BOOL:false");
        continue;
      }
      if (tok === "None" || tok === "null" || tok === "nullptr") {
        rawTokens.push("NULL");
        canonicalTokens.push("NULL");
        continue;
      }

      if (LANGUAGE_KEYWORDS.has(tok)) {
        // Normalize variable declaration keywords (let/const/var/auto -> DECL)
        if (["let", "const", "var", "auto"].includes(tok)) {
          rawTokens.push(`KW:${tok}`);
          canonicalTokens.push("KW:DECL");
        } else {
          rawTokens.push(`KW:${tok}`);
          canonicalTokens.push(`KW:${tok}`);
        }
        continue;
      }

      if (BUILTIN_IDENTIFIERS.has(tok)) {
        rawTokens.push(`BUILTIN:${tok}`);
        canonicalTokens.push(`BUILTIN:${tok}`);
        continue;
      }

      // Property access after '.' -> preserve standard method names or map consistently
      if (prevTok === "." && BUILTIN_IDENTIFIERS.has(tok)) {
        rawTokens.push(`PROP:${tok}`);
        canonicalTokens.push(`PROP:${tok}`);
        continue;
      }

      // Check if this identifier is a function declaration or call
      const isFuncDecl =
        prevTok === "def" ||
        prevTok === "function" ||
        (nextTok === "(" &&
          ["int", "long", "double", "float", "bool", "boolean", "void", "String", "string", "auto"].includes(prevTok));

      if (isFuncDecl || (nextTok === "(" && functionMap.has(tok))) {
        if (!functionMap.has(tok)) {
          functionMap.set(tok, `F${funcCounter++}`);
        }
        const fCanon = functionMap.get(tok);
        rawTokens.push(`FUNC:${tok}`);
        canonicalTokens.push(`FUNC:${fCanon}`);
        continue;
      }

      // User-defined variable / parameter identifier -> alpha-rename to V0, V1, ...
      if (!identifierMap.has(tok)) {
        identifierMap.set(tok, `V${varCounter++}`);
      }
      const vCanon = identifierMap.get(tok);
      rawTokens.push(`ID:${tok}`);
      canonicalTokens.push(`ID:${vCanon}`);
      continue;
    }

    // Operators and delimiters
    rawTokens.push(`OP:${tok}`);
    canonicalTokens.push(`OP:${tok}`);
  }

  return {
    rawTokens,
    canonicalTokens,
    identifierCount: varCounter,
    functionCount: funcCounter,
    identifierMap,
    functionMap,
  };
}

/**
 * Checks basic syntactic balance (parentheses, brackets, braces) to catch broken syntax.
 */
function checkBalancedSyntax(strippedCode = "", lang = "python") {
  const stack = [];
  const pairs = { ")": "(", "]": "[", "}": "{" };
  let inStr = null;

  for (let i = 0; i < strippedCode.length; i++) {
    const ch = strippedCode[i];
    if (inStr) {
      if (ch === "\\") {
        i++;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || (lang === "javascript" && ch === "`")) {
      inStr = ch;
      continue;
    }
    if (ch === "(" || ch === "[" || ch === "{") {
      stack.push(ch);
    } else if (ch === ")" || ch === "]" || ch === "}") {
      if (stack.length === 0 || stack[stack.length - 1] !== pairs[ch]) {
        return false;
      }
      stack.pop();
    }
  }

  return inStr === null && stack.length === 0;
}

/**
 * Parses source code into a normalized structural Abstract Syntax Tree (AST) representation.
 * Extracts:
 * - Statement & expression node sequence with nesting depth
 * - Control flow skeleton (loops, branches, returns, calls)
 * - Node type histogram
 * - Helper function structures
 */
export function parseCodeToNormalizedAST(code = "", language = "python") {
  if (!isSupportedAstLanguage(language)) {
    return {
      available: false,
      reason: `AST parser is not supported for language '${language}'.`,
      nodeSequence: [],
      controlFlowSignature: [],
      nodeTypeCounts: {},
      helperFunctionsCount: 0,
      maxNestingDepth: 0,
    };
  }

  const lang = normalizeLanguageId(language);
  const stripped = stripCommentsPreservingStrings(code, lang);

  if (!stripped.trim()) {
    return {
      available: false,
      reason: "Empty code provided.",
      nodeSequence: [],
      controlFlowSignature: [],
      nodeTypeCounts: {},
      helperFunctionsCount: 0,
      maxNestingDepth: 0,
    };
  }

  if (!checkBalancedSyntax(stripped, lang)) {
    return {
      available: false,
      reason: "AST parsing failed due to unbalanced delimiters or syntax error.",
      nodeSequence: [],
      controlFlowSignature: [],
      nodeTypeCounts: {},
      helperFunctionsCount: 0,
      maxNestingDepth: 0,
    };
  }

  const lines = stripped.split(/\r?\n/);
  const nodeSequence = [];
  const controlFlowSignature = [];
  const nodeTypeCounts = {};
  let helperFunctionsCount = 0;
  let funcDeclCount = 0;
  let maxNestingDepth = 0;

  const recordNode = (type, depth, detail = "") => {
    const label = detail ? `${type}:${detail}` : type;
    nodeSequence.push(`D${depth}:${label}`);
    nodeTypeCounts[type] = (nodeTypeCounts[type] || 0) + 1;
    if (depth > maxNestingDepth) maxNestingDepth = depth;
  };

  let braceDepth = 0;
  const pythonIndentStack = [0];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Determine nesting depth
    let depth = 1;
    if (lang === "python") {
      const leadingSpaces = rawLine.match(/^\s*/)[0].replace(/\t/g, "    ").length;
      while (
        pythonIndentStack.length > 1 &&
        leadingSpaces < pythonIndentStack[pythonIndentStack.length - 1]
      ) {
        pythonIndentStack.pop();
      }
      if (leadingSpaces > pythonIndentStack[pythonIndentStack.length - 1]) {
        pythonIndentStack.push(leadingSpaces);
      }
      depth = pythonIndentStack.length;
    } else {
      // Adjust brace depth before/after line
      const closeLeading = (trimmed.match(/^\}+/) || [""])[0].length;
      const effectiveDepth = Math.max(1, braceDepth - closeLeading + 1);
      depth = effectiveDepth;
      const opens = (trimmed.match(/\{/g) || []).length;
      const closes = (trimmed.match(/\}/g) || []).length;
      braceDepth = Math.max(0, braceDepth + opens - closes);
    }

    // Skip pure closing braces or boilerplate class headers
    if (/^[}\];]+$/.test(trimmed)) continue;
    if (/^(?:public\s+)?class\s+Solution\b/.test(trimmed)) {
      recordNode("ClassDecl", 1, "Solution");
      continue;
    }
    if (/^public\s*:$/.test(trimmed)) continue;

    // 1. Function declarations
    if (
      /^def\s+[a-zA-Z0-9_]+\s*\(/.test(trimmed) ||
      /^(?:var|let|const)\s+[a-zA-Z0-9_]+\s*=\s*function\s*\(/.test(trimmed) ||
      /^function\s+[a-zA-Z0-9_]+\s*\(/.test(trimmed) ||
      /^(?:public|private|protected)?\s*(?:static\s+)?[a-zA-Z0-9_<>[\]:&*]+\s+[a-zA-Z0-9_]+\s*\([^;]*\)\s*\{?$/.test(
        trimmed
      )
    ) {
      funcDeclCount += 1;
      if (funcDeclCount > 1) helperFunctionsCount += 1;
      recordNode("FuncDecl", depth, funcDeclCount > 1 ? "Helper" : "Entry");
      controlFlowSignature.push(funcDeclCount > 1 ? "HelperFunc" : "MainFunc");
      continue;
    }

    // 2. Loops
    if (/^for\s*[\s(]/.test(trimmed)) {
      const isRangeOrForEach =
        /\bin\s+range\b/.test(trimmed) ||
        /\bof\b/.test(trimmed) ||
        /\benumerate\b/.test(trimmed) ||
        /:/.test(trimmed.replace(/^for\s*\(/, ""));
      recordNode("ForLoop", depth, isRangeOrForEach ? "Iter" : "Index");
      controlFlowSignature.push("ForLoop");
      continue;
    }

    if (/^while\s*[\s(]/.test(trimmed)) {
      recordNode("WhileLoop", depth);
      controlFlowSignature.push("WhileLoop");
      continue;
    }

    // 3. Conditionals
    if (/^(?:elif|else\s+if)\s*[\s(]/.test(trimmed)) {
      const opMatch = trimmed.match(/===|!==|==|!=|<=|>=|<|>|\bin\b|\bhas\b|\bcontains/);
      recordNode("ElifBranch", depth, opMatch ? opMatch[0] : "Cond");
      controlFlowSignature.push("ElifBranch");
      continue;
    }

    if (/^if\s*[\s(]/.test(trimmed)) {
      const opMatch = trimmed.match(/===|!==|==|!=|<=|>=|<|>|\bin\b|\bhas\b|\bcontains/);
      recordNode("IfBranch", depth, opMatch ? opMatch[0] : "Cond");
      controlFlowSignature.push("IfBranch");
      // Check inline return inside single-line if
      if (/\breturn\b/.test(trimmed)) {
        recordNode("ReturnStmt", depth + 1, "Inline");
        controlFlowSignature.push("Return");
      }
      continue;
    }

    if (/^else\b/.test(trimmed)) {
      recordNode("ElseBranch", depth);
      controlFlowSignature.push("ElseBranch");
      continue;
    }

    // 4. Return statement
    if (/^return\b/.test(trimmed)) {
      let retType = "Expr";
      if (/^return\s*\[/.test(trimmed) || /^return\s+new\s+int/.test(trimmed) || /^return\s*\{/.test(trimmed)) {
        retType = "Collection";
      } else if (/^return\s+(?:true|false|True|False)\b/.test(trimmed)) {
        retType = "Bool";
      } else if (/^return\s+-?\d+\b/.test(trimmed)) {
        retType = "ConstNum";
      }
      recordNode("ReturnStmt", depth, retType);
      controlFlowSignature.push("Return");
      continue;
    }

    // 5. Augmented assignment (+=, -=, *=, /=)
    if (/[+\-*/%]=(?!=)/.test(trimmed)) {
      const augOp = trimmed.match(/([+\-*/%])=/)[1];
      recordNode("AugAssign", depth, augOp);
      continue;
    }

    // 6. Variable assignment / Data structure initialization
    if (/(?<![=!<>])=(?!=)/.test(trimmed)) {
      let rhsType = "Expr";
      if (/\bnew\s+(?:HashMap|Map|HashSet|Set|ArrayList)\b|\b(?:dict|set)\s*\(|\{\s*\}|\bunordered_(?:map|set)\b/.test(trimmed)) {
        rhsType = "HashStructInit";
      } else if (/\[\s*\]|\bvector\s*</.test(trimmed)) {
        rhsType = "ArrayInit";
      } else if (/[+\-*/%]/.test(trimmed.split("=")[1] || "")) {
        const binOp = (trimmed.split("=")[1] || "").match(/[+\-*/%]/)[0];
        rhsType = `BinOp:${binOp}`;
      }
      recordNode("AssignStmt", depth, rhsType);
      continue;
    }

    // 7. Standalone method / function call
    if (/[a-zA-Z0-9_]+\s*\(/.test(trimmed)) {
      const callMatch = trimmed.match(/([a-zA-Z0-9_]+)\s*\(/);
      const fnName = callMatch ? callMatch[1] : "call";
      const normCall = BUILTIN_IDENTIFIERS.has(fnName) ? fnName : "UserCall";
      recordNode("CallStmt", depth, normCall);
    }
  }

  return {
    available: true,
    reason: null,
    nodeSequence,
    controlFlowSignature,
    nodeTypeCounts,
    helperFunctionsCount,
    maxNestingDepth,
  };
}

/**
 * Compares two normalized AST objects and returns an AST similarity percentage (0-100).
 */
export function compareNormalizedASTs(astA, astB) {
  if (!astA?.available || !astB?.available) {
    return null;
  }

  const seqA = astA.nodeSequence || [];
  const seqB = astB.nodeSequence || [];

  if (seqA.length === 0 || seqB.length === 0) {
    return 0;
  }

  // 1. Sequence LCS similarity over depth-qualified AST nodes
  const m = seqA.length;
  const n = seqB.length;
  const dp = new Array(n + 1).fill(0);

  for (let i = 1; i <= m; i++) {
    let prev = 0;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (seqA[i - 1] === seqB[j - 1]) {
        dp[j] = prev + 1;
      } else {
        dp[j] = Math.max(dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  const lcsNodeScore = (2 * dp[n]) / (m + n);

  // 2. Control-flow skeleton similarity
  const cfA = astA.controlFlowSignature || [];
  const cfB = astB.controlFlowSignature || [];
  let cfScore = 0;
  if (cfA.length > 0 && cfB.length > 0) {
    const dpCf = new Array(cfB.length + 1).fill(0);
    for (let i = 1; i <= cfA.length; i++) {
      let prev = 0;
      for (let j = 1; j <= cfB.length; j++) {
        const temp = dpCf[j];
        if (cfA[i - 1] === cfB[j - 1]) {
          dpCf[j] = prev + 1;
        } else {
          dpCf[j] = Math.max(dpCf[j], dpCf[j - 1]);
        }
        prev = temp;
      }
    }
    cfScore = (2 * dpCf[cfB.length]) / (cfA.length + cfB.length);
  }

  // 3. Node type distribution Cosine / Bray-Curtis similarity
  const countsA = astA.nodeTypeCounts || {};
  const countsB = astB.nodeTypeCounts || {};
  const allKeys = new Set([...Object.keys(countsA), ...Object.keys(countsB)]);
  let minSum = 0;
  let totalSum = 0;
  for (const k of allKeys) {
    const a = countsA[k] || 0;
    const b = countsB[k] || 0;
    minSum += Math.min(a, b);
    totalSum += a + b;
  }
  const distScore = totalSum > 0 ? (2 * minSum) / totalSum : 0;

  // Penalize if one uses helper functions and the other does not
  const helperPenalty =
    astA.helperFunctionsCount !== astB.helperFunctionsCount ? 0.85 : 1.0;

  const combined =
    (lcsNodeScore * 0.55 + cfScore * 0.25 + distScore * 0.20) * helperPenalty;

  return Math.round(Math.min(1, Math.max(0, combined)) * 100);
}
