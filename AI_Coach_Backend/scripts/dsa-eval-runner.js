/**
 * Prepzo Isolated JavaScript DSA Test Execution Worker
 * Executes candidate JavaScript code against test cases in an isolated Node subprocess.
 * Outputs JSON results to stdout.
 */

import fs from "node:fs";

function ListNode(val, next) {
  this.val = val === undefined ? 0 : val;
  this.next = next === undefined ? null : next;
}

function TreeNode(val, left, right) {
  this.val = val === undefined ? 0 : val;
  this.left = left === undefined ? null : left;
  this.right = right === undefined ? null : right;
}

function listToLinkedList(arr) {
  if (!arr || !arr.length) return null;
  const head = new ListNode(arr[0]);
  let curr = head;
  for (let i = 1; i < arr.length; i++) {
    curr.next = new ListNode(arr[i]);
    curr = curr.next;
  }
  return head;
}

function linkedListToList(head) {
  const res = [];
  let curr = head;
  const visited = new Set();
  while (curr && !visited.has(curr)) {
    visited.add(curr);
    res.push(curr.val);
    curr = curr.next;
  }
  return res;
}

function arrayToTree(arr) {
  if (!Array.isArray(arr) || arr.length === 0 || arr[0] === null || arr[0] === undefined) return null;
  const root = new TreeNode(arr[0]);
  const q = [root];
  let idx = 1;
  while (q.length > 0 && idx < arr.length) {
    const curr = q.shift();
    if (idx < arr.length) {
      const lv = arr[idx++];
      if (lv !== null && lv !== undefined) {
        curr.left = new TreeNode(lv);
        q.push(curr.left);
      }
    }
    if (idx < arr.length) {
      const rv = arr[idx++];
      if (rv !== null && rv !== undefined) {
        curr.right = new TreeNode(rv);
        q.push(curr.right);
      }
    }
  }
  return root;
}

function treeToArray(root) {
  if (!root) return [];
  const res = [];
  const q = [root];
  while (q.length > 0) {
    const curr = q.shift();
    if (curr) {
      res.push(curr.val);
      q.push(curr.left);
      q.push(curr.right);
    } else {
      res.push(null);
    }
  }
  while (res.length > 0 && res[res.length - 1] === null) res.pop();
  return res;
}

class Queue {
  constructor(arr = []) { this._q = Array.isArray(arr) ? [...arr] : []; this._h = 0; }
  enqueue(v) { this._q.push(v); }
  push(v) { this._q.push(v); }
  dequeue() { return this._h < this._q.length ? this._q[this._h++] : undefined; }
  pop() { return this.dequeue(); }
  front() { return this._h < this._q.length ? this._q[this._h] : undefined; }
  size() { return this._q.length - this._h; }
  isEmpty() { return this._h >= this._q.length; }
}

function normalizeOutput(val) {
  if (val && typeof val === "object" && "val" in val && "next" in val) {
    return linkedListToList(val);
  }
  if (val && typeof val === "object" && "val" in val && ("left" in val || "right" in val)) {
    return treeToArray(val);
  }
  return val;
}

function valuesMatch(actual, expectedStr, orderInsensitive = false) {
  const norm = normalizeOutput(actual);
  const cleanExp = (expectedStr || "").trim();

  if (typeof norm === "boolean") {
    if (cleanExp.toLowerCase() === "true" && norm === true) return true;
    if (cleanExp.toLowerCase() === "false" && norm === false) return true;
    return false;
  }

  const actualStr = JSON.stringify(norm);
  if (actualStr === cleanExp) return true;
  if (String(norm).toLowerCase() === cleanExp.toLowerCase()) return true;

  try {
    const expObj = JSON.parse(cleanExp);
    if (JSON.stringify(norm) === JSON.stringify(expObj)) return true;
    if (orderInsensitive && Array.isArray(norm) && Array.isArray(expObj)) {
      if (JSON.stringify([...norm].sort()) === JSON.stringify([...expObj].sort())) {
        return true;
      }
    }
  } catch (e) {
    // ignore
  }

  const s1 = String(actualStr || "").replace(/\s+/g, "").toLowerCase();
  const s2 = cleanExp.replace(/\s+/g, "").toLowerCase();
  return s1 === s2;
}

function run() {
  const realStdoutWrite = process.stdout.write.bind(process.stdout);
  const emitJson = (obj) => {
    realStdoutWrite(`${JSON.stringify(obj)}\n`);
  };

  const inputData = fs.readFileSync(0, "utf-8");
  if (!inputData.trim()) {
    emitJson({ success: false, compilationError: "No input data", executionStatus: "Compilation Error" });
    return;
  }

  let payload;
  try {
    payload = JSON.parse(inputData);
  } catch (err) {
    emitJson({ success: false, compilationError: "Invalid JSON payload", executionStatus: "Compilation Error" });
    return;
  }

  const { code, testCases = [], entryPoint = "", orderInsensitive = false } = payload;

  // Suppress candidate stdout/console output so debug logs never corrupt worker JSON
  const origConsole = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    debug: console.debug,
  };
  const noop = () => {};
  const silenceCandidateOutput = () => {
    console.log = noop;
    console.info = noop;
    console.warn = noop;
    console.debug = noop;
    process.stdout.write = () => true;
  };
  const restoreOutput = () => {
    console.log = origConsole.log;
    console.info = origConsole.info;
    console.warn = origConsole.warn;
    console.debug = origConsole.debug;
    process.stdout.write = realStdoutWrite;
  };

  // Validate entryPoint identifier to prevent wrapper code injection
  const rawEp = String(entryPoint || "").trim();
  const epName = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(rawEp) ? rawEp : "solution";

  // Execution context
  let fn = null;
  try {
    silenceCandidateOutput();
    const wrapped = `
      ${code}
      if (typeof ${epName} === 'function') {
        return ${epName};
      }
      if (typeof Solution === 'function') {
        const inst = new Solution();
        if (typeof inst['${epName}'] === 'function') {
          return inst['${epName}'].bind(inst);
        }
        const proto = Object.getPrototypeOf(inst);
        for (const p of Object.getOwnPropertyNames(proto)) {
          if (p !== 'constructor' && typeof inst[p] === 'function') {
            return inst[p].bind(inst);
          }
        }
      }
      return null;
    `;
    fn = new Function("ListNode", "TreeNode", "Queue", "listToLinkedList", "linkedListToList", "arrayToTree", "treeToArray", wrapped)(
      ListNode,
      TreeNode,
      Queue,
      listToLinkedList,
      linkedListToList,
      arrayToTree,
      treeToArray
    );
  } catch (syntaxErr) {
    restoreOutput();
    emitJson({
      success: false,
      compilationError: `${syntaxErr.name}: ${syntaxErr.message}`,
      executionStatus: "Compilation Error",
      allPassed: false,
      totalTestCases: testCases.length,
      passedTestCases: 0,
      failedTestCases: testCases.length,
      results: [],
    });
    return;
  } finally {
    restoreOutput();
  }

  if (typeof fn !== "function") {
    emitJson({
      success: false,
      compilationError: `Could not resolve executable function '${epName}' from candidate code.`,
      executionStatus: "Compilation Error",
      allPassed: false,
      totalTestCases: testCases.length,
      passedTestCases: 0,
      failedTestCases: testCases.length,
      results: [],
    });
    return;
  }

  const results = [];
  let allPassed = true;
  let hadRuntimeError = false;

  for (let idx = 0; idx < testCases.length; idx++) {
    const tc = testCases[idx];
    const tcId = tc.id || String(idx + 1);
    const rawInput = tc.input || "";
    const expected = String(tc.expectedOutput || "");
    const isHidden = Boolean(tc.isHidden);
    const tcOrderInsensitive = Boolean(tc.orderInsensitive ?? orderInsensitive);

    // Extract parameters from string like "nums = [2,7,11,15], target = 9" or "n = 19" or "19"
    let args = [];
    try {
      if (rawInput.includes("|||")) {
        const parts = rawInput.split("|||");
        const evalWrapper = `return [${parts.join(", ")}];`;
        args = new Function("ListNode", "TreeNode", "listToLinkedList", evalWrapper)(
          ListNode,
          TreeNode,
          listToLinkedList
        );
      } else if (rawInput.includes("=")) {
        const parts = rawInput.split(/,\s*(?=[a-zA-Z_][a-zA-Z0-9_]*\s*=)/);
        const evalWrapper = `
          ${parts.join(";\n")};
          return [${parts.map((p) => p.split("=")[0].trim()).join(", ")}];
        `;
        args = new Function("ListNode", "TreeNode", "listToLinkedList", evalWrapper)(
          ListNode,
          TreeNode,
          listToLinkedList
        );
      } else if (rawInput.trim()) {
        const evalWrapper = `return [${rawInput}];`;
        args = new Function("ListNode", "TreeNode", "listToLinkedList", evalWrapper)(
          ListNode,
          TreeNode,
          listToLinkedList
        );
      }
    } catch (e) {
      args = rawInput.trim() ? [rawInput] : [];
    }

    // Convert arrays to linked lists or trees when input parameter names indicate it
    const partStr = rawInput.toLowerCase();
    const isLinkedListInput = /\b(?:l1|l2|list1|list2|head|listnode)\b/.test(partStr);
    const isTreeInput = /\b(?:root|tree|treenode|p\s*=.*q\s*=)\b/.test(partStr);
    const convertedArgs = args.map((arg) => {
      if (Array.isArray(arg) && isLinkedListInput) {
        return listToLinkedList(arg);
      }
      if (Array.isArray(arg) && isTreeInput) {
        return arrayToTree(arg);
      }
      return arg;
    });

    const start = performance.now();
    try {
      silenceCandidateOutput();
      let actual = fn(...convertedArgs);
      restoreOutput();

      // In-place void mutation support (e.g. rotate, setZeroes, merge, sortColors)
      if (
        actual === undefined &&
        convertedArgs.length > 0 &&
        Array.isArray(convertedArgs[0]) &&
        expected.trim().toLowerCase() !== "null"
      ) {
        actual = convertedArgs[0];
      }

      const runtimeMs = Number((performance.now() - start).toFixed(2));
      const passed = valuesMatch(actual, expected, tcOrderInsensitive);
      if (!passed) allPassed = false;

      const normActual = normalizeOutput(actual);
      let actualDisplay;
      if (typeof normActual === "boolean") {
        actualDisplay = normActual ? "true" : "false";
      } else if (typeof normActual === "string") {
        actualDisplay = JSON.stringify(normActual);
      } else {
        actualDisplay = JSON.stringify(normActual);
      }

      const itemResult = {
        id: tcId,
        passed,
        runtimeMs,
        isHidden,
        _rawActualOutput: actualDisplay,
      };

      if (!isHidden) {
        itemResult.input = rawInput;
        itemResult.expectedOutput = expected;
        itemResult.actualOutput = actualDisplay;
        itemResult.explanation = tc.explanation;
      } else if (!passed) {
        itemResult.error = "Wrong Answer";
      }

      results.push(itemResult);
    } catch (runtimeErr) {
      restoreOutput();
      const runtimeMs = Number((performance.now() - start).toFixed(2));
      allPassed = false;
      hadRuntimeError = true;
      const itemResult = {
        id: tcId,
        passed: false,
        runtimeMs,
        isHidden,
        error: `${runtimeErr.name}: ${runtimeErr.message}`,
      };
      if (!isHidden) {
        itemResult.input = rawInput;
        itemResult.expectedOutput = expected;
        itemResult.actualOutput = null;
      }
      results.push(itemResult);
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  const response = {
    success: true,
    compilationError: null,
    executionStatus: allPassed ? "Accepted" : hadRuntimeError && passedCount === 0 ? "Runtime Error" : "Wrong Answer",
    allPassed,
    totalTestCases: testCases.length,
    passedTestCases: passedCount,
    failedTestCases: results.filter((r) => !r.passed).length,
    results,
  };

  emitJson(response);
}

run();
