/**
 * Prepzo Real Reference Solution Execution Verifier (Phase 5)
 *
 * Executes EVERY available Python reference solution in MongoDB against its
 * validated public & hidden test cases through the REAL dsa-eval-runner.py
 * and unified outputEvaluator.service.js engine.
 *
 * Writes machine-readable audit artifact:
 *   data/question-bank/processed/reference-execution-report.json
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
const PY_RUNNER = path.join(BACKEND_ROOT, "scripts", "dsa-eval-runner.py");
const REPORT_PATH = path.join(BACKEND_ROOT, "data", "question-bank", "processed", "reference-execution-report.json");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

const CONCURRENCY = 8;
const PER_QUESTION_TIMEOUT_MS = 6000;
const MAX_HIDDEN_SAMPLE = 8;

function extractPythonEntryPoint(question) {
  const sig = String(question?.functionSignatures?.python || question?.starterCode?.python || "");
  const m = sig.match(/def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
  return m && m[1] !== "__init__" ? m[1] : "";
}

function runPythonWorker(payload) {
  return new Promise((resolve) => {
    const child = spawn("python", [PY_RUNNER], {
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
    }, PER_QUESTION_TIMEOUT_MS);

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
        const parsed = JSON.parse(stdout.trim());
        finish(parsed);
      } catch {
        finish({
          success: false,
          executionStatus: "Runtime Error",
          compilationError: stderr.trim().slice(0, 300) || "Invalid worker JSON output",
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
  const startedAt = Date.now();
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000,
    family: 4,
  });

  const dsaQuestions = await Question.find({
    category: "Data Structures & Algorithms",
    "referenceSolutions.python": { $exists: true, $ne: "" },
  })
    .select("+hiddenTestCases +referenceSolutions")
    .lean();

  console.log(`Executing ${dsaQuestions.length} real Python reference solutions against their test suites...`);

  const stats = {
    executedAt: new Date().toISOString(),
    totalQuestionsWithPythonRef: dsaQuestions.length,
    totalExecuted: 0,
    questionsAllPassed: 0,
    questionsPartialOrFailed: 0,
    totalTestCasesExecuted: 0,
    totalTestCasesPassed: 0,
    totalTestCasesFailed: 0,
    statusBreakdown: {},
    sampleFailures: [],
  };

  const bulkOps = [];
  let cursor = 0;

  async function workerLoop() {
    while (cursor < dsaQuestions.length) {
      const idx = cursor++;
      const q = dsaQuestions[idx];
      const pub = Array.isArray(q.testCases) ? q.testCases : [];
      const hid = Array.isArray(q.hiddenTestCases) ? q.hiddenTestCases.slice(0, MAX_HIDDEN_SAMPLE) : [];
      const combined = [...pub, ...hid];
      if (combined.length === 0) continue;

      const entryPoint = extractPythonEntryPoint(q);
      const rawOut = await runPythonWorker({
        code: q.referenceSolutions.python,
        testCases: combined,
        entryPoint,
        orderInsensitive: Boolean(q.orderInsensitive),
      });

      const evaluated = reEvaluateWorkerResults(rawOut, {
        testCases: combined,
        question: q,
        language: "python",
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
      } else {
        stats.questionsPartialOrFailed++;
        if (stats.sampleFailures.length < 25) {
          stats.sampleFailures.push({
            externalId: q.externalId || q.questionKey,
            title: q.questionText,
            strategy: q.evaluationStrategy,
            executionStatus: status,
            passed: evaluated.passedTestCases || 0,
            total: evaluated.totalTestCases || combined.length,
            error: evaluated.compilationError || evaluated.results?.find((r) => !r.passed)?.error || null,
          });
        }
      }

      bulkOps.push({
        updateOne: {
          filter: { _id: q._id },
          update: {
            $set: {
              verifiedLanguages: evaluated.allPassed ? ["python"] : [],
              "enrichmentMetadata.executionVerified": Boolean(evaluated.allPassed),
              "enrichmentMetadata.hiddenTestVerified": Boolean(evaluated.allPassed && hid.length > 0),
              "enrichmentMetadata.validationEvidence": `Reference execution (${status}): ${evaluated.passedTestCases || 0}/${evaluated.totalTestCases || combined.length} test cases passed.`,
            },
          },
        },
      });
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => workerLoop()));

  if (bulkOps.length > 0) {
    const CHUNK = 500;
    for (let i = 0; i < bulkOps.length; i += CHUNK) {
      await Question.bulkWrite(bulkOps.slice(i, i + CHUNK), { ordered: false });
    }
  }

  // Audit remaining unexecuted DSA questions (those without Python reference solutions)
  const unexecutedDsa = await Question.find({
    category: "Data Structures & Algorithms",
    $or: [
      { "referenceSolutions.python": { $exists: false } },
      { "referenceSolutions.python": null },
      { "referenceSolutions.python": "" },
    ],
  }).lean();

  const unexecutedReasons = {
    alreadyQuarantined: 0,
    statefulDesign: 0,
    noPublicTestCases: 0,
    missingUpstreamReferenceOnly: 0,
  };
  for (const u of unexecutedDsa) {
    if (u.validationStatus === "quarantined" || u.validationStatus === "rejected") {
      unexecutedReasons.alreadyQuarantined++;
    } else if (!Array.isArray(u.testCases) || u.testCases.length === 0) {
      unexecutedReasons.noPublicTestCases++;
    } else if (/\bclass\s+(?!Solution\b)[A-Z]/.test(String(u.starterCode?.python || ""))) {
      unexecutedReasons.statefulDesign++;
    } else {
      unexecutedReasons.missingUpstreamReferenceOnly++;
    }
  }
  stats.unexecutedDsaCount = unexecutedDsa.length;
  stats.unexecutedBreakdown = unexecutedReasons;

  stats.durationMs = Date.now() - startedAt;
  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(stats, null, 2), "utf-8");

  console.log("=== REFERENCE EXECUTION VERIFICATION SUMMARY ===");
  console.log(JSON.stringify(stats, null, 2));

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
