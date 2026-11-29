/**
 * Prepzo Isolated C++ DSA Test Execution Worker
 * Compiles and executes candidate C++ code against test cases in an isolated subprocess.
 * Outputs JSON results to stdout.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";

function getCppEnv() {
  const candidates = [
    "C:\\msys64\\ucrt64\\bin",
    "C:\\msys64\\mingw64\\bin",
    "C:\\MinGW\\bin",
    "/usr/bin",
    "/usr/local/bin",
  ];

  let cppBinDir = null;
  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, "g++.exe")) ||
      fs.existsSync(path.join(dir, "g++"))
    ) {
      cppBinDir = dir;
      break;
    }
  }

  const extraPath = cppBinDir ? `${cppBinDir};` : "";
  // Minimal allowlist env: never forward application secrets to g++ or compiled binaries
  const env = {
    PATH: `${extraPath}${process.env.PATH || ""};C:\\Windows\\System32;/usr/bin;/bin`,
    ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
    ...(process.env.SYSTEMROOT ? { SYSTEMROOT: process.env.SYSTEMROOT } : {}),
    ...(process.env.TEMP ? { TEMP: process.env.TEMP } : {}),
    ...(process.env.TMP ? { TMP: process.env.TMP } : {}),
  };

  const gppCmd = cppBinDir
    ? path.join(cppBinDir, process.platform === "win32" ? "g++.exe" : "g++")
    : "g++";

  return { env, gppCmd, cppBinDir };
}

function valuesMatch(actual, expectedStr, orderInsensitive = false) {
  const cleanAct = (actual || "").trim();
  const cleanExp = (expectedStr || "").trim();

  if (cleanAct.toLowerCase() === cleanExp.toLowerCase()) return true;

  const s1 = cleanAct.replace(/\s+/g, "").toLowerCase();
  const s2 = cleanExp.replace(/\s+/g, "").toLowerCase();
  if (s1 === s2) return true;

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

// Helper to convert JS value into C++ literal representation
function toCppLiteral(val, targetType = "") {
  const normType = targetType.replace(/\s*(const|&)\s*/g, "").trim();

  if (val === null || val === undefined) {
    if (normType.includes("*")) return "nullptr";
    return "0";
  }

  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "number") return String(val);
  if (typeof val === "string") return JSON.stringify(val);

  if (Array.isArray(val)) {
    if (val.length === 0) return "{}";
    if (typeof val[0] === "number") {
      return `{${val.join(", ")}}`;
    }
    if (typeof val[0] === "string") {
      return `{${val.map((s) => JSON.stringify(s)).join(", ")}}`;
    }
    if (Array.isArray(val[0])) {
      const inner = val.map((row) => `{${row.join(", ")}}`).join(", ");
      return `{${inner}}`;
    }
  }

  return JSON.stringify(val);
}

// Helper to infer C++ type from JS value if not explicitly declared
function inferCppType(val) {
  if (typeof val === "boolean") return "bool";
  if (typeof val === "number") return Number.isInteger(val) ? "int" : "double";
  if (typeof val === "string") return "string";
  if (Array.isArray(val)) {
    if (val.length === 0) return "vector<int>";
    if (typeof val[0] === "number") return "vector<int>";
    if (typeof val[0] === "string") return "vector<string>";
    if (Array.isArray(val[0])) return "vector<vector<int>>";
  }
  return "string";
}

function extractClassBody(cleanCode) {
  const classStart = cleanCode.search(/class\s+Solution\s*\{/);
  if (classStart === -1) return cleanCode;
  const braceStart = cleanCode.indexOf("{", classStart);
  if (braceStart === -1) return cleanCode;
  let depth = 0;
  for (let i = braceStart; i < cleanCode.length; i++) {
    if (cleanCode[i] === "{") depth++;
    else if (cleanCode[i] === "}") {
      depth--;
      if (depth === 0) {
        return cleanCode.slice(braceStart + 1, i);
      }
    }
  }
  return cleanCode.slice(braceStart + 1);
}

function parseMethodFromCpp(code, entryPoint = "") {
  // Strip comments
  const clean = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*/g, "");

  // Find brace-balanced class Solution body (does not truncate at first method's '}')
  const body = extractClassBody(clean);

  const regex = /([\w<>[\]:*&]+)\s+([a-zA-Z0-9_]+)\s*\(([^)]*)\)\s*\{/g;
  let match;
  const methods = [];
  while ((match = regex.exec(body)) !== null) {
    const returnType = match[1].trim();
    const name = match[2].trim();
    const paramsStr = match[3].trim();
    if (!["if", "while", "for", "switch", "catch"].includes(name)) {
      const params = paramsStr
        ? paramsStr.split(",").map((p) => {
            const pClean = p.trim();
            const lastSpace = pClean.lastIndexOf(" ");
            if (lastSpace === -1) return { type: pClean, name: "arg" };
            const pName = pClean.slice(lastSpace + 1).replace(/^[&*]+/, "");
            const pType = pClean.slice(0, lastSpace + 1).trim();
            return { type: pType, name: pName };
          })
        : [];
      methods.push({ returnType, name, params });
    }
  }

  if (entryPoint) {
    const found = methods.find(
      (m) => m.name.toLowerCase() === entryPoint.toLowerCase()
    );
    if (found) return found;
  }
  return methods[0] || null;
}

async function run() {
  let inputData = "";
  try {
    inputData = fs.readFileSync(0, "utf-8");
  } catch (err) {
    console.log(
      JSON.stringify({
        success: false,
        compilationError: `Failed to read stdin: ${err.message}`,
      })
    );
    return;
  }

  if (!inputData.trim()) {
    console.log(
      JSON.stringify({
        success: false,
        compilationError: "No input data provided",
      })
    );
    return;
  }

  let payload;
  try {
    payload = JSON.parse(inputData);
  } catch (err) {
    console.log(
      JSON.stringify({
        success: false,
        compilationError: `Invalid JSON payload: ${err.message}`,
      })
    );
    return;
  }

  const { code = "", testCases = [], entryPoint: rawEntryPoint = "solution", orderInsensitive = false } = payload;
  const entryPoint = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(String(rawEntryPoint || "").trim())
    ? String(rawEntryPoint).trim()
    : "solution";
  const { env, gppCmd } = getCppEnv();

  // Verify g++ compiler exists
  try {
    const testGpp = spawnSync(gppCmd, ["--version"], {
      env,
      windowsHide: true,
    });
    if (testGpp.error) {
      console.log(
        JSON.stringify({
          success: false,
          compilationError: `C++ Compiler (g++) is not available: ${testGpp.error.message}. Please install MinGW or GCC.`,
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
        compilationError: `C++ Compiler check failed: ${checkErr.message}`,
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "prepzo-cpp-"));

  try {
    const isStandaloneMain =
      code.includes("int main(") || code.includes("void main(");

    let sourceFileContent = "";

    if (isStandaloneMain) {
      sourceFileContent = code;
    } else {
      // Parse method from Solution
      const methodInfo = parseMethodFromCpp(code, entryPoint);
      const rawMethodName = methodInfo ? methodInfo.name : entryPoint;
      const methodName = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(rawMethodName) ? rawMethodName : entryPoint;
      const methodParams = methodInfo ? methodInfo.params : [];

      // Generate C++ test dispatch blocks
      const testBlocks = [];
      for (let idx = 0; idx < testCases.length; idx++) {
        const tc = testCases[idx];
        const tcId = String(tc.id || idx + 1).replace(/[^a-zA-Z0-9_-]/g, "_");
        const args = parseInputArguments(tc.input);

        const argDeclarations = [];
        const argNames = [];

        for (let i = 0; i < args.length; i++) {
          const val = args[i];
          const paramDef = methodParams[i];
          let paramType = paramDef ? paramDef.type : inferCppType(val);
          // Strip reference & and const for local storage variable
          const baseType = paramType.replace(/\s*(const|&)\s*/g, "").trim();
          const varName = `arg_${i}`;
          const literal = toCppLiteral(val, baseType);

          if (baseType === "ListNode*" || baseType === "ListNode *") {
            argDeclarations.push(
              `ListNode* ${varName} = buildLinkedList(${literal});`
            );
          } else if (baseType === "TreeNode*" || baseType === "TreeNode *") {
            argDeclarations.push(
              `TreeNode* ${varName} = buildTree(${literal});`
            );
          } else {
            argDeclarations.push(`${baseType} ${varName} = ${literal};`);
          }
          argNames.push(varName);
        }

        testBlocks.push(`
        if (targetId == "${tcId}" || targetId == "ALL") {
            auto start = chrono::high_resolution_clock::now();
            try {
                ${argDeclarations.join("\n                ")}
                auto res = sol.${methodName}(${argNames.join(", ")});
                auto elapsed = chrono::duration_cast<chrono::milliseconds>(chrono::high_resolution_clock::now() - start).count();
                cout << "RESULT|||${tcId}|||OK|||" << formatVal(res) << "|||" << elapsed << endl;
            } catch (const exception& ex) {
                cout << "RESULT|||${tcId}|||ERROR|||" << ex.what() << "|||0" << endl;
            } catch (...) {
                cout << "RESULT|||${tcId}|||ERROR|||Unknown Exception|||0" << endl;
            }
        }`);
      }

      sourceFileContent = `
#include <iostream>
#include <vector>
#include <string>
#include <sstream>
#include <algorithm>
#include <unordered_map>
#include <unordered_set>
#include <map>
#include <set>
#include <queue>
#include <stack>
#include <deque>
#include <cmath>
#include <climits>
#include <numeric>
#include <chrono>
#include <iomanip>

using namespace std;

// Definition for singly-linked list.
struct ListNode {
    int val;
    ListNode *next;
    ListNode() : val(0), next(nullptr) {}
    ListNode(int x) : val(x), next(nullptr) {}
    ListNode(int x, ListNode *next) : val(x), next(next) {}
};

inline ListNode* buildLinkedList(const vector<int>& vals) {
    if (vals.empty()) return nullptr;
    ListNode* head = new ListNode(vals[0]);
    ListNode* curr = head;
    for (size_t i = 1; i < vals.size(); i++) {
        curr->next = new ListNode(vals[i]);
        curr = curr->next;
    }
    return head;
}

// Definition for a binary tree node.
struct TreeNode {
    int val;
    TreeNode *left;
    TreeNode *right;
    TreeNode() : val(0), left(nullptr), right(nullptr) {}
    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
    TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}
};

inline TreeNode* buildTree(const vector<int>& vals) {
    if (vals.empty() || vals[0] == -999999) return nullptr;
    TreeNode* root = new TreeNode(vals[0]);
    queue<TreeNode*> q;
    q.push(root);
    size_t i = 1;
    while (!q.empty() && i < vals.size()) {
        TreeNode* curr = q.front();
        q.pop();
        if (i < vals.size() && vals[i] != -999999) {
            curr->left = new TreeNode(vals[i]);
            q.push(curr->left);
        }
        i++;
        if (i < vals.size() && vals[i] != -999999) {
            curr->right = new TreeNode(vals[i]);
            q.push(curr->right);
        }
        i++;
    }
    return root;
}

// Helpers for output formatting
template<typename T>
string formatVal(const T& val);

template<typename T>
string formatVal(const vector<T>& vec) {
    stringstream ss;
    ss << "[";
    for (size_t i = 0; i < vec.size(); i++) {
        ss << formatVal(vec[i]);
        if (i + 1 < vec.size()) ss << ", ";
    }
    ss << "]";
    return ss.str();
}

template<typename T>
string formatVal(const vector<vector<T>>& mat) {
    stringstream ss;
    ss << "[";
    for (size_t i = 0; i < mat.size(); i++) {
        ss << formatVal(mat[i]);
        if (i + 1 < mat.size()) ss << ", ";
    }
    ss << "]";
    return ss.str();
}

template<typename T>
string formatVal(const T& val) {
    stringstream ss;
    ss << val;
    return ss.str();
}

inline string formatVal(bool val) {
    return val ? "true" : "false";
}

inline string formatVal(const string& val) {
    string out = "\\"";
    for (char c : val) {
        if (c == '\\\\') out += "\\\\\\\\";
        else if (c == '"') out += "\\\\\\"";
        else if (c == '\\n') out += "\\\\n";
        else if (c == '\\r') out += "\\\\r";
        else if (c == '\\t') out += "\\\\t";
        else out += c;
    }
    out += "\\"";
    return out;
}

inline string formatVal(char val) {
    return string(1, val);
}

inline string formatVal(ListNode* head) {
    stringstream ss;
    ss << "[";
    ListNode* curr = head;
    int count = 0;
    while (curr && count < 1000) {
        ss << curr->val;
        if (curr->next) ss << ", ";
        curr = curr->next;
        count++;
    }
    ss << "]";
    return ss.str();
}

// Candidate Solution
${code}

int main(int argc, char* argv[]) {
    string targetId = argc > 1 ? argv[1] : "ALL";
    Solution sol;
    ${testBlocks.join("\n")}
    return 0;
}
`;
    }

    const mainCppPath = path.join(tmpDir, "main.cpp");
    fs.writeFileSync(mainCppPath, sourceFileContent, "utf-8");

    const exeName = process.platform === "win32" ? "solution.exe" : "solution";
    const exePath = path.join(tmpDir, exeName);

    // 1. Compile with g++
    const compileResult = spawnSync(
      gppCmd,
      ["-O2", "-std=c++17", "-o", exeName, "main.cpp"],
      {
        cwd: tmpDir,
        env,
        windowsHide: true,
        timeout: 10000,
        maxBuffer: 1024 * 512,
      }
    );

    if (compileResult.status !== 0 || compileResult.error) {
      const errOut = (
        compileResult.stderr?.toString() ||
        compileResult.stdout?.toString() ||
        compileResult.error?.message ||
        "Compilation Error"
      ).trim();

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

    // 2. Execute compiled binary per testcase for complete isolation
    const results = [];
    let allPassed = true;
    let hadTimeout = false;

    for (let idx = 0; idx < testCases.length; idx++) {
      const tc = testCases[idx];
      const tcId = String(tc.id || idx + 1).replace(/[^a-zA-Z0-9_-]/g, "_");
      const rawInput = tc.input || "";
      const expected = String(tc.expectedOutput || "");
      const isHidden = Boolean(tc.isHidden);
      const tcOrderInsensitive = Boolean(tc.orderInsensitive ?? orderInsensitive);

      const startTime = Date.now();
      const spawnArgs = isStandaloneMain ? [] : [String(tcId)];
      const stdinInput = isStandaloneMain
        ? rawInput
          ? rawInput.endsWith("\n")
            ? rawInput
            : `${rawInput}\n`
          : "\n"
        : undefined;

      const execRun = spawnSync(exePath, spawnArgs, {
        cwd: tmpDir,
        env,
        input: stdinInput,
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
          input: isHidden ? undefined : rawInput,
          expectedOutput: isHidden ? undefined : expected,
          actualOutput: null,
        });
        continue;
      }

      const err = (execRun.stderr?.toString() || "").trim();
      const out = (execRun.stdout?.toString() || "").trim();

      // Check for Windows Device Guard / WDAC / Smart App Control / Sandbox policy block
      const errCode = execRun.error?.code || "";
      const isPolicyBlocked =
        err.includes("Device Guard policy") ||
        execRun.status === 4551 ||
        errCode === "UNKNOWN" ||
        errCode === "EACCES" ||
        errCode === "EPERM";

      if (isPolicyBlocked) {
        console.log(
          JSON.stringify({
            success: false,
            compilationError: null,
            isOsBlocked: true,
            message:
              `Execution blocked by host OS security policy (${errCode || execRun.status || "Device Guard"}): running newly compiled native C++ binaries (.exe) is restricted on this system. Use a Linux Docker/Judge0 sandbox for C++ execution.`,
            allPassed: false,
            totalTestCases: testCases.length,
            passedTestCases: 0,
            failedTestCases: testCases.length,
            executionStatus: "OS_POLICY_RESTRICTED",
            results: testCases.map((c, i) => ({
              id: c.id || String(i + 1),
              passed: false,
              runtimeMs: 0,
              isHidden: Boolean(c.isHidden),
              error: "Host OS security policy blocked native binary execution",
            })),
          })
        );
        return;
      }

      if (execRun.status !== 0) {
        allPassed = false;
        let errMsg = err || execRun.error?.message;
        if (!errMsg) {
          if (execRun.status === 3221225477 || execRun.status === -11) {
            errMsg = "Runtime Error (Segmentation Fault / Access Violation)";
          } else if (execRun.status === 3221225620 || execRun.status === -8) {
            errMsg = "Runtime Error (Floating Point / Division by Zero)";
          } else {
            errMsg = `Runtime Error (exit code ${execRun.status})`;
          }
        }
        results.push({
          id: tcId,
          passed: false,
          runtimeMs,
          isHidden,
          error: errMsg,
          input: isHidden ? undefined : rawInput,
          expectedOutput: isHidden ? undefined : expected,
          actualOutput: null,
        });
        continue;
      }

      let actualVal = out;
      let reportedRuntime = runtimeMs;

      if (!isStandaloneMain) {
        // Parse RESULT|||<id>|||OK|||<actualVal>|||<elapsedMs>
        const match = out.match(/RESULT\|\|\|([^|]+)\|\|\|([^|]+)\|\|\|([\s\S]*?)\|\|\|(\d+)/);
        if (match) {
          const status = match[2];
          const val = match[3];
          reportedRuntime = parseInt(match[4], 10) || runtimeMs;
          if (status === "ERROR") {
            allPassed = false;
            results.push({
              id: tcId,
              passed: false,
              runtimeMs: reportedRuntime,
              isHidden,
              error: val || "Runtime Exception",
              input: isHidden ? undefined : rawInput,
              expectedOutput: isHidden ? undefined : expected,
              actualOutput: null,
            });
            continue;
          }
          actualVal = val;
        }
      }

      const passed = valuesMatch(actualVal, expected, tcOrderInsensitive);
      if (!passed) allPassed = false;

      const itemResult = {
        id: tcId,
        passed,
        runtimeMs: reportedRuntime,
        isHidden,
        _rawActualOutput: actualVal,
      };

      if (!isHidden) {
        itemResult.input = rawInput;
        itemResult.expectedOutput = expected;
        itemResult.actualOutput = actualVal;
        itemResult.explanation = tc.explanation;
      } else if (!passed) {
        itemResult.error = "Wrong Answer";
      }
      results.push(itemResult);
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
      compilationError: `Unexpected C++ runner error: ${err.message}`,
      allPassed: false,
      totalTestCases: 0,
      passedTestCases: 0,
      failedTestCases: 0,
      results: [],
    })
  );
});
