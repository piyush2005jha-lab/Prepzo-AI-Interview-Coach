/**
 * Prepzo Isolated Java DSA Test Execution Worker
 * Compiles and executes candidate Java code against test cases in an isolated subprocess.
 * Outputs JSON results to stdout.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";

function getJavaEnv() {
  const javaHome = process.env.JAVA_HOME;
  const candidates = [
    javaHome ? path.join(javaHome, "bin") : null,
    "C:\\Program Files\\Java\\jdk-26\\bin",
    "C:\\Program Files\\Java\\jdk-21\\bin",
    "C:\\Program Files\\Java\\jdk-17\\bin",
    "C:\\Program Files\\Eclipse Adoptium\\jdk-21\\bin",
    "C:\\Program Files\\Eclipse Adoptium\\jdk-17\\bin",
    "/usr/bin",
    "/usr/local/bin",
  ].filter(Boolean);

  let javaBinDir = null;
  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, "javac.exe")) ||
      fs.existsSync(path.join(dir, "javac"))
    ) {
      javaBinDir = dir;
      break;
    }
  }

  const extraPath = javaBinDir ? `${javaBinDir};` : "";
  // Minimal allowlist env: never forward application secrets to javac/java subprocesses
  const env = {
    PATH: `${extraPath}${process.env.PATH || ""};C:\\Windows\\System32;/usr/bin;/bin`,
    ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
    ...(process.env.SYSTEMROOT ? { SYSTEMROOT: process.env.SYSTEMROOT } : {}),
    ...(process.env.TEMP ? { TEMP: process.env.TEMP } : {}),
    ...(process.env.TMP ? { TMP: process.env.TMP } : {}),
    ...(process.env.JAVA_HOME ? { JAVA_HOME: process.env.JAVA_HOME } : {}),
  };

  const javacCmd = javaBinDir ? path.join(javaBinDir, process.platform === "win32" ? "javac.exe" : "javac") : "javac";
  const javaCmd = javaBinDir ? path.join(javaBinDir, process.platform === "win32" ? "java.exe" : "java") : "java";

  return { env, javacCmd, javaCmd };
}

function normalizeOutput(val) {
  if (val === null || val === undefined) return "null";
  const s = String(val).trim();
  return s;
}

function valuesMatch(actual, expectedStr, orderInsensitive = false) {
  const cleanAct = (actual || "").trim();
  const cleanExp = (expectedStr || "").trim();

  if (cleanAct.toLowerCase() === cleanExp.toLowerCase()) return true;

  const s1 = cleanAct.replace(/\s+/g, "").toLowerCase();
  const s2 = cleanExp.replace(/\s+/g, "").toLowerCase();
  if (s1 === s2) return true;

  // JSON / Array equivalence check (order-sensitive by default)
  try {
    const obj1 = JSON.parse(cleanAct);
    const obj2 = JSON.parse(cleanExp);
    if (JSON.stringify(obj1) === JSON.stringify(obj2)) return true;
    if (orderInsensitive && Array.isArray(obj1) && Array.isArray(obj2)) {
      if (JSON.stringify([...obj1].sort()) === JSON.stringify([...obj2].sort())) {
        return true;
      }
    }
  } catch (_e) {
    // ignore
  }

  return false;
}

// Helper to convert JS value into Java literal representation
function toJavaLiteral(val, targetType = "") {
  if (val === null || val === undefined) {
    return "null";
  }
  if (typeof val === "boolean") {
    return val ? "true" : "false";
  }
  if (typeof val === "number") {
    if (targetType.includes("long")) return `${val}L`;
    if (targetType.includes("double")) return `${val}.0`;
    return String(val);
  }
  if (typeof val === "string") {
    return JSON.stringify(val);
  }
  if (Array.isArray(val)) {
    if (val.length === 0) {
      if (targetType.includes("String[]")) return "new String[]{}";
      if (targetType.includes("char[]")) return "new char[]{}";
      return "new int[]{}";
    }
    if (typeof val[0] === "number") {
      return `new int[]{${val.join(", ")}}`;
    }
    if (typeof val[0] === "string") {
      return `new String[]{${val.map((s) => JSON.stringify(s)).join(", ")}}`;
    }
    if (Array.isArray(val[0])) {
      const inner = val.map((row) => `new int[]{${row.join(", ")}}`).join(", ");
      return `new int[][]{${inner}}`;
    }
  }
  return JSON.stringify(val);
}

// Parses raw input string into array of evaluated JS arguments
function parseInputArguments(rawInput = "") {
  const clean = (rawInput || "").trim();
  if (!clean) return [];

  if (clean.includes("|||")) {
    const parts = clean.split("|||");
    return parts.map((p) => {
      try {
        return new Function(`return (${p.trim()});`)();
      } catch {
        return p.trim();
      }
    });
  }

  try {
    if (clean.includes("=")) {
      const parts = clean.split(/,\s*(?=[a-zA-Z_][a-zA-Z0-9_]*\s*=)/);
      const evalWrapper = `
        ${parts.join(";\n")};
        return [${parts.map((p) => p.split("=")[0].trim()).join(", ")}];
      `;
      return new Function(evalWrapper)();
    }
    return new Function(`return [${clean}];`)();
  } catch (_e) {
    return [clean];
  }
}

async function run() {
  let inputData = "";
  try {
    inputData = fs.readFileSync(0, "utf-8");
  } catch (err) {
    console.log(JSON.stringify({ success: false, compilationError: `Failed to read stdin: ${err.message}` }));
    return;
  }

  if (!inputData.trim()) {
    console.log(JSON.stringify({ success: false, compilationError: "No input data provided" }));
    return;
  }

  let payload;
  try {
    payload = JSON.parse(inputData);
  } catch (err) {
    console.log(JSON.stringify({ success: false, compilationError: `Invalid JSON payload: ${err.message}` }));
    return;
  }

  const { code = "", testCases = [], entryPoint: rawEntryPoint = "solution", orderInsensitive = false } = payload;
  const entryPoint = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(String(rawEntryPoint || "").trim())
    ? String(rawEntryPoint).trim()
    : "solution";
  const { env, javacCmd, javaCmd } = getJavaEnv();

  // Verify javac exists
  try {
    const testJavac = spawnSync(javacCmd, ["-version"], { env, windowsHide: true });
    if (testJavac.error) {
      console.log(
        JSON.stringify({
          success: false,
          compilationError: `Java Compiler (javac) is not available: ${testJavac.error.message}. Please install Java JDK.`,
          allPassed: false,
          totalTestCases: testCases.length,
          passedTestCases: 0,
          failedTestCases: testCases.length,
          results: [],
        })
      );
      return;
    }
  } catch (checkErr) {
    console.log(
      JSON.stringify({
        success: false,
        compilationError: `Java Compiler check failed: ${checkErr.message}`,
        allPassed: false,
        totalTestCases: testCases.length,
        passedTestCases: 0,
        failedTestCases: testCases.length,
        results: [],
      })
    );
    return;
  }

  // Create isolated temporary directory
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "prepzo-java-"));

  try {
    const isStandaloneMain =
      code.includes("public static void main") ||
      code.includes("static void main");

    let sourceFileContent = "";

    if (isStandaloneMain) {
      // Direct competitive programming style with main()
      // Ensure class is named Main or has no public class collision
      sourceFileContent = code.replace(/public\s+class\s+[a-zA-Z0-9_]+/g, "public class Main");
      if (!sourceFileContent.includes("public class Main") && !sourceFileContent.includes("class Main")) {
        sourceFileContent = `public class Main {\n${code}\n}`;
      }
    } else {
      // LeetCode style class Solution with helper classes & reflection test harness
      // Strip any package statements to prevent compilation issues
      let cleanCode = code.replace(/^\s*package\s+[^;]+;\s*/gm, "");

      // Extract imports from candidate code so they appear before helper classes
      const candidateImports = [];
      cleanCode = cleanCode.replace(/^\s*import\s+[^;]+;\s*/gm, (match) => {
        candidateImports.push(match.trim());
        return "";
      });

      // Ensure class Solution is not declared public in a file named Main.java
      cleanCode = cleanCode.replace(/public\s+class\s+Solution/g, "class Solution");

      sourceFileContent = `
import java.util.*;
import java.util.stream.*;
import java.util.function.*;
import java.io.*;
import java.math.*;
import java.util.regex.*;
import java.lang.reflect.*;
${candidateImports.join("\n")}

// Standard Pair<K, V> helper matching javafx.util.Pair semantics
class Pair<K, V> {
    private final K key;
    private final V value;
    public Pair(K key, V value) { this.key = key; this.value = value; }
    public K getKey() { return key; }
    public V getValue() { return value; }
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Pair)) return false;
        Pair<?, ?> p = (Pair<?, ?>) o;
        return Objects.equals(key, p.key) && Objects.equals(value, p.value);
    }
    @Override
    public int hashCode() { return Objects.hash(key, value); }
    @Override
    public String toString() { return key + "=" + value; }
}

// Definition for singly-linked list.
class ListNode {
    public int val;
    public ListNode next;
    public ListNode() {}
    public ListNode(int val) { this.val = val; }
    public ListNode(int val, ListNode next) { this.val = val; this.next = next; }
    public static ListNode fromArray(int[] arr) {
        if (arr == null || arr.length == 0) return null;
        ListNode head = new ListNode(arr[0]);
        ListNode curr = head;
        for (int i = 1; i < arr.length; i++) {
            curr.next = new ListNode(arr[i]);
            curr = curr.next;
        }
        return head;
    }
    public String toString() {
        StringBuilder sb = new StringBuilder("[");
        ListNode curr = this;
        int count = 0;
        while (curr != null && count < 1000) {
            sb.append(curr.val);
            if (curr.next != null) sb.append(",");
            curr = curr.next;
            count++;
        }
        sb.append("]");
        return sb.toString();
    }
}

// Definition for a binary tree node.
class TreeNode {
    public int val;
    public TreeNode left;
    public TreeNode right;
    public TreeNode() {}
    public TreeNode(int val) { this.val = val; }
    public TreeNode(int val, TreeNode left, TreeNode right) {
        this.val = val;
        this.left = left;
        this.right = right;
    }
}

// Candidate Solution
${cleanCode}

public class Main {
    private static String jsonEscape(String s) {
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder();
        sb.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\\\') { sb.append('\\\\'); sb.append('\\\\'); }
            else if (c == '"') { sb.append('\\\\'); sb.append('"'); }
            else if (c == '\\n') { sb.append('\\\\'); sb.append('n'); }
            else if (c == '\\r') { sb.append('\\\\'); sb.append('r'); }
            else if (c == '\\t') { sb.append('\\\\'); sb.append('t'); }
            else sb.append(c);
        }
        sb.append('"');
        return sb.toString();
    }

    public static String formatResult(Object obj) {
        if (obj == null) return "null";
        if (obj instanceof String) return jsonEscape((String) obj);
        if (obj instanceof Character) return jsonEscape(String.valueOf(obj));
        if (obj instanceof int[]) return Arrays.toString((int[]) obj);
        if (obj instanceof long[]) return Arrays.toString((long[]) obj);
        if (obj instanceof double[]) return Arrays.toString((double[]) obj);
        if (obj instanceof boolean[]) return Arrays.toString((boolean[]) obj);
        if (obj instanceof char[]) {
            char[] arr = (char[]) obj;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < arr.length; i++) {
                if (i > 0) sb.append(",");
                sb.append(jsonEscape(String.valueOf(arr[i])));
            }
            sb.append("]");
            return sb.toString();
        }
        if (obj instanceof Object[]) {
            Object[] arr = (Object[]) obj;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < arr.length; i++) {
                if (i > 0) sb.append(",");
                sb.append(formatResult(arr[i]));
            }
            sb.append("]");
            return sb.toString();
        }
        if (obj instanceof ListNode) return ((ListNode) obj).toString();
        if (obj instanceof TreeNode) {
            List<String> out = new ArrayList<>();
            Queue<TreeNode> q = new LinkedList<>();
            q.offer((TreeNode) obj);
            while (!q.isEmpty()) {
                TreeNode curr = q.poll();
                if (curr == null) {
                    out.add("null");
                } else {
                    out.add(String.valueOf(curr.val));
                    q.offer(curr.left);
                    q.offer(curr.right);
                }
            }
            while (!out.isEmpty() && "null".equals(out.get(out.size() - 1))) {
                out.remove(out.size() - 1);
            }
            return "[" + String.join(",", out) + "]";
        }
        if (obj instanceof List) {
            List<?> list = (List<?>) obj;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < list.size(); i++) {
                if (i > 0) sb.append(",");
                sb.append(formatResult(list.get(i)));
            }
            sb.append("]");
            return sb.toString();
        }
        if (obj instanceof Set) return obj.toString();
        if (obj instanceof Map) return obj.toString();
        return String.valueOf(obj);
    }

    public static void main(String[] args) {
        // Runner reads test cases from test_cases_input.json
        try {
            Solution sol = new Solution();
            Method targetMethod = null;
            String ep = "${(entryPoint || "").trim()}";

            for (Method m : Solution.class.getDeclaredMethods()) {
                if (m.getName().equalsIgnoreCase(ep)) {
                    targetMethod = m;
                    break;
                }
            }
            if (targetMethod == null) {
                for (Method m : Solution.class.getDeclaredMethods()) {
                    if (Modifier.isPublic(m.getModifiers())) {
                        targetMethod = m;
                        break;
                    }
                }
            }
            if (targetMethod == null && Solution.class.getDeclaredMethods().length > 0) {
                targetMethod = Solution.class.getDeclaredMethods()[0];
            }

            if (targetMethod == null) {
                System.err.println("NO_METHOD_FOUND: No executable method found in class Solution.");
                System.exit(2);
                return;
            }

            targetMethod.setAccessible(true);
            Class<?>[] paramTypes = targetMethod.getParameterTypes();

            BufferedReader reader = new BufferedReader(new InputStreamReader(System.in));
            String line;
            while ((line = reader.readLine()) != null) {
                line = line.trim();
                if (line.isEmpty()) continue;
                if (line.equals("---END---")) break;

                // Line format: <testId>|||<expectedOutput>|||<jsonArgsArray>
                String[] segments = line.split(Pattern.quote("|||"), -1);
                String testId = segments[0];
                String expected = segments.length > 1 ? segments[1] : "";
                String jsonArgs = segments.length > 2 ? segments[2] : "[]";

                long start = System.nanoTime();
                try {
                    Object[] convertedArgs = convertArgs(jsonArgs, paramTypes);
                    Object res = targetMethod.invoke(sol, convertedArgs);
                    if (targetMethod.getReturnType() == void.class && convertedArgs.length > 0) {
                        res = convertedArgs[0];
                    }
                    long elapsedMs = Math.max(0, (System.nanoTime() - start) / 1_000_000);
                    String actualStr = formatResult(res);
                    System.out.println("RESULT|||" + testId + "|||OK|||" + actualStr + "|||" + elapsedMs);
                } catch (InvocationTargetException ite) {
                    long elapsedMs = (System.nanoTime() - start) / 1_000_000;
                    Throwable cause = ite.getCause() != null ? ite.getCause() : ite;
                    System.out.println("RESULT|||" + testId + "|||ERROR|||" + cause.getClass().getSimpleName() + ": " + cause.getMessage() + "|||" + elapsedMs);
                } catch (Exception ex) {
                    long elapsedMs = (System.nanoTime() - start) / 1_000_000;
                    System.out.println("RESULT|||" + testId + "|||ERROR|||" + ex.getClass().getSimpleName() + ": " + ex.getMessage() + "|||" + elapsedMs);
                }
            }
        } catch (Exception e) {
            e.printStackTrace(System.err);
            System.exit(1);
        }
    }

    private static Object[] convertArgs(String json, Class<?>[] types) {
        // Minimal fast recursive tokenizer & deserializer for standard LeetCode argument types
        List<String> rawTokens = splitJsonArray(json);
        Object[] args = new Object[types.length];

        for (int i = 0; i < types.length; i++) {
            Class<?> t = types[i];
            String token = i < rawTokens.size() ? rawTokens.get(i).trim() : "";
            args[i] = parseArg(token, t);
        }
        return args;
    }

    private static List<String> splitJsonArray(String json) {
        List<String> list = new ArrayList<>();
        String s = json.trim();
        if (s.startsWith("[")) s = s.substring(1);
        if (s.endsWith("]")) s = s.substring(0, s.length() - 1);
        s = s.trim();
        if (s.isEmpty()) return list;

        int depth = 0;
        boolean inQuote = false;
        StringBuilder curr = new StringBuilder();

        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' && (i == 0 || s.charAt(i - 1) != '\\\\')) {
                inQuote = !inQuote;
                curr.append(c);
            } else if (!inQuote && (c == '[' || c == '{')) {
                depth++;
                curr.append(c);
            } else if (!inQuote && (c == ']' || c == '}')) {
                depth--;
                curr.append(c);
            } else if (!inQuote && c == ',' && depth == 0) {
                list.add(curr.toString().trim());
                curr.setLength(0);
            } else {
                curr.append(c);
            }
        }
        if (curr.length() > 0) list.add(curr.toString().trim());
        return list;
    }

    private static Object parseArg(String token, Class<?> type) {
        if (token.equals("null")) return null;

        if (type == int.class || type == Integer.class) {
            return Integer.parseInt(token);
        }
        if (type == long.class || type == Long.class) {
            return Long.parseLong(token.replaceAll("[Ll]", ""));
        }
        if (type == double.class || type == Double.class) {
            return Double.parseDouble(token);
        }
        if (type == boolean.class || type == Boolean.class) {
            return Boolean.parseBoolean(token);
        }
        if (type == String.class) {
            if (token.startsWith(String.valueOf('"')) && token.endsWith(String.valueOf('"'))) {
                return token.substring(1, token.length() - 1);
            }
            return token;
        }
        if (type == char.class || type == Character.class) {
            if (token.startsWith("'") || token.startsWith(String.valueOf('"'))) {
                return token.charAt(1);
            }
            return token.charAt(0);
        }
        if (type == int[].class) {
            List<String> items = splitJsonArray(token);
            int[] arr = new int[items.size()];
            for (int j = 0; j < items.size(); j++) arr[j] = Integer.parseInt(items.get(j).trim());
            return arr;
        }
        if (type == String[].class) {
            List<String> items = splitJsonArray(token);
            String[] arr = new String[items.size()];
            for (int j = 0; j < items.size(); j++) {
                String it = items.get(j).trim();
                if (it.startsWith(String.valueOf('"')) && it.endsWith(String.valueOf('"'))) it = it.substring(1, it.length() - 1);
                arr[j] = it;
            }
            return arr;
        }
        if (type == char[].class) {
            List<String> items = splitJsonArray(token);
            char[] arr = new char[items.size()];
            for (int j = 0; j < items.size(); j++) {
                String it = items.get(j).trim().replace(String.valueOf('"'), "").replace("'", "");
                arr[j] = it.isEmpty() ? ' ' : it.charAt(0);
            }
            return arr;
        }
        if (type == int[][].class) {
            List<String> rows = splitJsonArray(token);
            int[][] matrix = new int[rows.size()][];
            for (int r = 0; r < rows.size(); r++) {
                List<String> cols = splitJsonArray(rows.get(r));
                matrix[r] = new int[cols.size()];
                for (int c = 0; c < cols.size(); c++) matrix[r][c] = Integer.parseInt(cols.get(c).trim());
            }
            return matrix;
        }
        if (type == char[].class) {
            List<String> items = splitJsonArray(token);
            char[] arr = new char[items.size()];
            for (int j = 0; j < items.size(); j++) {
                String s = items.get(j).trim().replace(String.valueOf('"'), "").replace("'", "");
                arr[j] = s.isEmpty() ? '\\0' : s.charAt(0);
            }
            return arr;
        }
        if (type == char[][].class) {
            List<String> rows = splitJsonArray(token);
            char[][] matrix = new char[rows.size()][];
            for (int r = 0; r < rows.size(); r++) {
                List<String> cols = splitJsonArray(rows.get(r));
                matrix[r] = new char[cols.size()];
                for (int c = 0; c < cols.size(); c++) {
                    String s = cols.get(c).trim().replace(String.valueOf('"'), "").replace("'", "");
                    matrix[r][c] = s.isEmpty() ? '\\0' : s.charAt(0);
                }
            }
            return matrix;
        }
        if (type == TreeNode.class) {
            List<String> items = splitJsonArray(token);
            if (items.isEmpty()) return null;
            String first = items.get(0).trim();
            if (first.equals("null") || first.equals("None") || first.isEmpty()) return null;
            TreeNode root = new TreeNode(Integer.parseInt(first));
            Queue<TreeNode> q = new LinkedList<>();
            q.offer(root);
            int idx = 1;
            while (!q.isEmpty() && idx < items.size()) {
                TreeNode curr = q.poll();
                if (idx < items.size()) {
                    String lv = items.get(idx++).trim();
                    if (!lv.equals("null") && !lv.equals("None") && !lv.isEmpty()) {
                        curr.left = new TreeNode(Integer.parseInt(lv));
                        q.offer(curr.left);
                    }
                }
                if (idx < items.size()) {
                    String rv = items.get(idx++).trim();
                    if (!rv.equals("null") && !rv.equals("None") && !rv.isEmpty()) {
                        curr.right = new TreeNode(Integer.parseInt(rv));
                        q.offer(curr.right);
                    }
                }
            }
            return root;
        }
        if (type == ListNode[].class) {
            List<String> rows = splitJsonArray(token);
            ListNode[] arr = new ListNode[rows.size()];
            for (int r = 0; r < rows.size(); r++) {
                List<String> items = splitJsonArray(rows.get(r));
                int[] nums = new int[items.size()];
                for (int j = 0; j < items.size(); j++) nums[j] = Integer.parseInt(items.get(j).trim());
                arr[r] = ListNode.fromArray(nums);
            }
            return arr;
        }
        if (type == ListNode.class) {
            List<String> items = splitJsonArray(token);
            int[] arr = new int[items.size()];
            for (int j = 0; j < items.size(); j++) arr[j] = Integer.parseInt(items.get(j).trim());
            return ListNode.fromArray(arr);
        }
        if (List.class.isAssignableFrom(type)) {
            List<String> items = splitJsonArray(token);
            List<Object> list = new ArrayList<>();
            for (String it : items) {
                String tr = it.trim();
                if (tr.startsWith("[") && tr.endsWith("]")) {
                    List<String> subItems = splitJsonArray(tr);
                    List<Object> subList = new ArrayList<>();
                    for (String sub : subItems) {
                        String st = sub.trim();
                        try {
                            subList.add(Integer.parseInt(st));
                        } catch (Exception ex2) {
                            subList.add(st.replace(String.valueOf('"'), ""));
                        }
                    }
                    list.add(subList);
                } else {
                    try {
                        list.add(Integer.parseInt(tr));
                    } catch (Exception ex) {
                        list.add(tr.replace(String.valueOf('"'), ""));
                    }
                }
            }
            return list;
        }
        return token;
    }
}
`;
    }

    const mainJavaPath = path.join(tmpDir, "Main.java");
    fs.writeFileSync(mainJavaPath, sourceFileContent, "utf-8");

    // 1. Compile Main.java
    const compileResult = spawnSync(
      javacCmd,
      ["-encoding", "UTF-8", "Main.java"],
      {
        cwd: tmpDir,
        env,
        windowsHide: true,
        timeout: 10000,
        maxBuffer: 1024 * 512,
      }
    );

    if (compileResult.status !== 0 || compileResult.error) {
      const errOut = (compileResult.stderr?.toString() || compileResult.stdout?.toString() || "Compilation Error").trim();
      console.log(
        JSON.stringify({
          success: false,
          compilationError: errOut || "Compilation failed with unclassified error.",
          allPassed: false,
          totalTestCases: testCases.length,
          passedTestCases: 0,
          failedTestCases: testCases.length,
          executionStatus: "Compilation Error",
          results: testCases.map((tc, idx) => ({
            id: tc.id || String(idx + 1),
            passed: false,
            runtimeMs: 0,
            isHidden: Boolean(tc.isHidden),
            input: tc.isHidden ? undefined : tc.input,
            expectedOutput: tc.isHidden ? undefined : tc.expectedOutput,
            actualOutput: null,
            error: "Compilation Error",
          })),
        })
      );
      return;
    }

    // 2. Prepare execution
    const results = [];
    let allPassed = true;
    let hadTimeout = false;

    if (isStandaloneMain) {
      // Run standalone main per testcase with stdin input
      for (let idx = 0; idx < testCases.length; idx++) {
        const tc = testCases[idx];
        const tcId = tc.id || String(idx + 1);
        const rawInput = tc.input || "";
        const expected = String(tc.expectedOutput || "");
        const isHidden = Boolean(tc.isHidden);
        const tcOrderInsensitive = Boolean(tc.orderInsensitive ?? orderInsensitive);

        const startTime = Date.now();
        const execRun = spawnSync(javaCmd, ["-Xmx256m", "-Xms32m", "Main"], {
          cwd: tmpDir,
          env,
          input: rawInput,
          windowsHide: true,
          timeout: 4000,
          maxBuffer: 1024 * 128,
        });
        const runtimeMs = Date.now() - startTime;

        if (execRun.error && execRun.error.code === "ETIMEDOUT") {
          allPassed = false;
          hadTimeout = true;
          results.push({
            id: tcId,
            passed: false,
            runtimeMs: 4000,
            isHidden,
            error: "Time Limit Exceeded (4.0s)",
          });
          continue;
        }

        const out = (execRun.stdout?.toString() || "").trim();
        const err = (execRun.stderr?.toString() || "").trim();

        if (execRun.status !== 0) {
          allPassed = false;
          results.push({
            id: tcId,
            passed: false,
            runtimeMs,
            isHidden,
            error: err || `Runtime Error (exit code ${execRun.status})`,
            input: isHidden ? undefined : rawInput,
            expectedOutput: isHidden ? undefined : expected,
            actualOutput: null,
          });
          continue;
        }

        const passed = valuesMatch(out, expected, tcOrderInsensitive);
        if (!passed) allPassed = false;

        const itemResult = { id: tcId, passed, runtimeMs, isHidden };
        if (!isHidden) {
          itemResult.input = rawInput;
          itemResult.expectedOutput = expected;
          itemResult.actualOutput = out;
          itemResult.explanation = tc.explanation;
        } else if (!passed) {
          itemResult.error = "Wrong Answer";
        }
        results.push(itemResult);
      }
    } else {
      // Batch test cases via stdin to the compiled reflection driver
      const driverLines = [];
      for (let idx = 0; idx < testCases.length; idx++) {
        const tc = testCases[idx];
        const tcId = tc.id || String(idx + 1);
        const rawInput = tc.input || "";
        const expected = String(tc.expectedOutput || "");
        const argsArray = parseInputArguments(rawInput);
        driverLines.push(`${tcId}|||${expected}|||${JSON.stringify(argsArray)}`);
      }
      driverLines.push("---END---");

      const execRun = spawnSync(javaCmd, ["-Xmx256m", "-Xms32m", "Main"], {
        cwd: tmpDir,
        env,
        input: driverLines.join("\n"),
        windowsHide: true,
        timeout: 6000,
        maxBuffer: 1024 * 256,
      });

      if (execRun.error && execRun.error.code === "ETIMEDOUT") {
        console.log(
          JSON.stringify({
            success: false,
            compilationError: null,
            timedOut: true,
            message: "Execution Timed Out (Time Limit Exceeded - 6.0s)",
            allPassed: false,
            totalTestCases: testCases.length,
            passedTestCases: 0,
            failedTestCases: testCases.length,
            executionStatus: "Time Limit Exceeded",
            results: testCases.map((tc, idx) => ({
              id: tc.id || String(idx + 1),
              passed: false,
              runtimeMs: 6000,
              isHidden: Boolean(tc.isHidden),
              error: "Time Limit Exceeded (6.0s)",
            })),
          })
        );
        return;
      }

      const outLines = (execRun.stdout?.toString() || "").split("\n");
      const errOut = (execRun.stderr?.toString() || "").trim();

      const resultMap = new Map();
      for (const line of outLines) {
        if (line.startsWith("RESULT|||")) {
          const parts = line.split("|||");
          // parts: ["RESULT", testId, status ("OK" | "ERROR"), actualStr, elapsedMs]
          const tId = parts[1];
          const st = parts[2];
          const val = parts[3] || "";
          const ms = parseFloat(parts[4]) || 0;
          resultMap.set(tId, { status: st, val, ms });
        }
      }

      for (let idx = 0; idx < testCases.length; idx++) {
        const tc = testCases[idx];
        const tcId = tc.id || String(idx + 1);
        const rawInput = tc.input || "";
        const expected = String(tc.expectedOutput || "");
        const isHidden = Boolean(tc.isHidden);
        const tcOrderInsensitive = Boolean(tc.orderInsensitive ?? orderInsensitive);

        const rec = resultMap.get(tcId);
        if (!rec) {
          allPassed = false;
          results.push({
            id: tcId,
            passed: false,
            runtimeMs: 0,
            isHidden,
            error: errOut || "Execution failed to produce result",
          });
          continue;
        }

        if (rec.status === "ERROR") {
          allPassed = false;
          results.push({
            id: tcId,
            passed: false,
            runtimeMs: rec.ms,
            isHidden,
            error: rec.val || "Runtime Error",
            input: isHidden ? undefined : rawInput,
            expectedOutput: isHidden ? undefined : expected,
            actualOutput: null,
          });
          continue;
        }

        const passed = valuesMatch(rec.val, expected, tcOrderInsensitive);
        if (!passed) allPassed = false;

        const itemResult = {
          id: tcId,
          passed,
          runtimeMs: rec.ms,
          isHidden,
          _rawActualOutput: rec.val,
        };
        if (!isHidden) {
          itemResult.input = rawInput;
          itemResult.expectedOutput = expected;
          itemResult.actualOutput = rec.val;
          itemResult.explanation = tc.explanation;
        } else if (!passed) {
          itemResult.error = "Wrong Answer";
        }
        results.push(itemResult);
      }
    }

    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.length - passedCount;

    console.log(
      JSON.stringify({
        success: true,
        compilationError: null,
        timedOut: hadTimeout,
        allPassed,
        totalTestCases: results.length,
        passedTestCases: passedCount,
        failedTestCases: failedCount,
        executionStatus: allPassed ? "Accepted" : hadTimeout ? "Time Limit Exceeded" : "Wrong Answer",
        results,
      })
    );
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (_cleanupErr) {
      // ignore
    }
  }
}

run().catch((err) => {
  console.log(
    JSON.stringify({
      success: false,
      compilationError: `Unexpected runner error: ${err.message}`,
      allPassed: false,
      totalTestCases: 0,
      passedTestCases: 0,
      failedTestCases: 0,
      results: [],
    })
  );
});
