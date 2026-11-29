/**
 * Prepzo Real Multi-Language Reference Execution Verifier (Java, JavaScript, Python)
 *
 * Compiles and executes actual reference solutions via Prepzo's real language workers:
 *  - Java:       scripts/dsa-eval-runner-java.js (javac + java)
 *  - JavaScript: scripts/dsa-eval-runner.js (node)
 *  - Python:     scripts/dsa-eval-runner.py (python)
 *
 * Updates `verifiedLanguages` in MongoDB ONLY when a language's reference solution
 * passes 100% of its executed public + hidden test cases.
 *
 * Usage:
 *   node scripts/verify-multilang-execution.mjs --lang=javascript
 *   node scripts/verify-multilang-execution.mjs --lang=java [--limit=1050]
 */

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Question from "../src/models/Question.js";
import { reEvaluateWorkerResults } from "../src/services/outputEvaluator.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

const langArg = (process.argv.find((a) => a.startsWith("--lang=")) || "--lang=java").split("=")[1].toLowerCase();
const limitArg = Number((process.argv.find((a) => a.startsWith("--limit=")) || "").split("=")[1]) || 0;

const WORKER_CONFIG = {
  java: {
    cmd: "node",
    args: [path.join(BACKEND_ROOT, "scripts", "dsa-eval-runner-java.js")],
    concurrency: 8,
    timeoutMs: 12000,
    maxHidden: 5,
  },
  javascript: {
    cmd: "node",
    args: [path.join(BACKEND_ROOT, "scripts", "dsa-eval-runner.js")],
    concurrency: 8,
    timeoutMs: 6000,
    maxHidden: 6,
  },
  python: {
    cmd: "python",
    args: [path.join(BACKEND_ROOT, "scripts", "dsa-eval-runner.py")],
    concurrency: 8,
    timeoutMs: 6000,
    maxHidden: 8,
  },
};

function extractEntryPoint(lang, question) {
  const sig = String(question?.functionSignatures?.[lang] || question?.starterCode?.[lang] || "");
  if (lang === "java") {
    const m = sig.match(/\bpublic\s+[A-Za-z0-9_<>[\]]+\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
    return m && m[1] !== "Solution" ? m[1] : "";
  }
  if (lang === "javascript") {
    const m = sig.match(/(?:var|let|const)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=|function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/);
    return m ? m[1] || m[2] || "" : "";
  }
  const m = sig.match(/def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
  return m && m[1] !== "__init__" ? m[1] : "";
}

function runWorker(cfg, payload) {
  return new Promise((resolve) => {
    const child = spawn(cfg.cmd, cfg.args, {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    let settled = false;

    const finish = (res) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignore
      }
      finish({
        success: false,
        timedOut: true,
        executionStatus: "Time Limit Exceeded",
        allPassed: false,
        totalTestCases: payload.testCases.length,
        passedTestCases: 0,
        failedTestCases: payload.testCases.length,
        results: [],
      });
    }, cfg.timeoutMs);

    child.stdout.on("data", (d) => {
      stdout += d.toString();
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString();
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      finish({
        success: false,
        executionStatus: "Internal Execution Error",
        compilationError: err.message,
        allPassed: false,
        totalTestCases: payload.testCases.length,
        passedTestCases: 0,
        failedTestCases: payload.testCases.length,
        results: [],
      });
    });
    child.on("close", () => {
      clearTimeout(timer);
      try {
        const lines = stdout.trim().split("\n");
        const parsed = JSON.parse(lines[lines.length - 1]);
        finish(parsed);
      } catch {
        finish({
          success: false,
          executionStatus: "Runtime Error",
          compilationError: stderr.trim().slice(0, 300) || "Invalid worker output",
          allPassed: false,
          totalTestCases: payload.testCases.length,
          passedTestCases: 0,
          failedTestCases: payload.testCases.length,
          results: [],
        });
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

async function main() {
  const cfg = WORKER_CONFIG[langArg];
  if (!cfg) {
    console.error("Unsupported --lang:", langArg);
    process.exit(1);
  }

  const startedAt = Date.now();
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      await mongoose.connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 20000,
        connectTimeoutMS: 20000,
        family: 4,
      });
      break;
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }

  const query = {
    category: "Data Structures & Algorithms",
    [`referenceSolutions.${langArg}`]: { $exists: true, $ne: "" },
  };
  let questions = await Question.find(query)
    .select("+hiddenTestCases +referenceSolutions")
    .lean();

  // Prioritize execution-verified Python questions first for Java/JS
  questions.sort((a, b) => Number(Boolean(b.enrichmentMetadata?.executionVerified)) - Number(Boolean(a.enrichmentMetadata?.executionVerified)));
  if (limitArg > 0) {
    questions = questions.slice(0, limitArg);
  }

  console.log(`Executing ${questions.length} real ${langArg.toUpperCase()} reference solutions...`);

  const stats = {
    language: langArg,
    executedAt: new Date().toISOString(),
    totalWithRef: questions.length,
    totalExecuted: 0,
    questionsAllPassed: 0,
    questionsFailed: 0,
    totalTestCasesExecuted: 0,
    totalTestCasesPassed: 0,
    totalTestCasesFailed: 0,
    statusBreakdown: {},
    sampleFailures: [],
  };

  const bulkOps = [];
  let cursor = 0;

  async function workerLoop() {
    while (cursor < questions.length) {
      const idx = cursor++;
      const q = questions[idx];
      const pub = Array.isArray(q.testCases) ? q.testCases : [];
      const hid = Array.isArray(q.hiddenTestCases) ? q.hiddenTestCases.slice(0, cfg.maxHidden) : [];
      const combined = [...pub, ...hid];
      if (combined.length === 0) continue;

      const code = String(q.referenceSolutions[langArg] || "");
      const entryPoint = extractEntryPoint(langArg, q);
      const rawOut = await runWorker(cfg, {
        code,
        testCases: combined,
        entryPoint,
        orderInsensitive: Boolean(q.orderInsensitive),
      });

      const evaluated = reEvaluateWorkerResults(rawOut, {
        testCases: combined,
        question: q,
        language: langArg,
        orderInsensitive: Boolean(q.orderInsensitive),
      });

      stats.totalExecuted++;
      stats.totalTestCasesExecuted += evaluated.totalTestCases || combined.length;
      stats.totalTestCasesPassed += evaluated.passedTestCases || 0;
      stats.totalTestCasesFailed += evaluated.failedTestCases || 0;

      const status = evaluated.executionStatus || "Unknown";
      stats.statusBreakdown[status] = (stats.statusBreakdown[status] || 0) + 1;

      if (evaluated.allPassed) {
        stats.questionsAllPassed++;
        bulkOps.push({
          updateOne: {
            filter: { _id: q._id },
            update: {
              $addToSet: { verifiedLanguages: langArg },
              $set: { "enrichmentMetadata.executionVerified": true },
            },
          },
        });
      } else {
        stats.questionsFailed++;
        bulkOps.push({
          updateOne: {
            filter: { _id: q._id },
            update: { $pull: { verifiedLanguages: langArg } },
          },
        });
        if (stats.sampleFailures.length < 15) {
          stats.sampleFailures.push({
            externalId: q.externalId || q.questionKey,
            title: q.questionText,
            executionStatus: status,
            passed: evaluated.passedTestCases || 0,
            total: evaluated.totalTestCases || combined.length,
            error: evaluated.compilationError || evaluated.results?.find((r) => !r.passed)?.error || null,
          });
        }
      }
    }
  }

  await Promise.all(Array.from({ length: cfg.concurrency }, () => workerLoop()));

  stats.durationMs = Date.now() - startedAt;
  const outPath = path.join(BACKEND_ROOT, "data", "question-bank", "processed", `reference-execution-${langArg}.json`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(stats, null, 2), "utf-8");

  if (bulkOps.length > 0) {
    const CHUNK = 250;
    for (let i = 0; i < bulkOps.length; i += CHUNK) {
      const slice = bulkOps.slice(i, i + CHUNK);
      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          if (mongoose.connection.readyState !== 1) {
            await mongoose.connect(process.env.MONGO_URI, {
              serverSelectionTimeoutMS: 20000,
              connectTimeoutMS: 20000,
              family: 4,
            });
          }
          await Question.bulkWrite(slice, { ordered: false });
          break;
        } catch (bwErr) {
          if (attempt === 4) throw bwErr;
          try {
            await mongoose.disconnect();
          } catch {
            // ignore
          }
          await new Promise((r) => setTimeout(r, 1500 * attempt));
        }
      }
    }
  }

  console.log(`=== ${langArg.toUpperCase()} EXECUTION VERIFICATION SUMMARY ===`);
  console.log(JSON.stringify(stats, null, 2));

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
