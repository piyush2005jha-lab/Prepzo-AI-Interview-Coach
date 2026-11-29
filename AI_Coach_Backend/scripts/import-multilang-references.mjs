/**
 * Prepzo Multi-Language Reference Corpus Importer (MIT-Licensed Sources)
 *
 * Imports verified MIT-licensed LeetCode reference implementations from:
 *  1. walkccc/LeetCode (MIT License) — Java, C++, Python (read safely via git cat-file --batch)
 *  2. neetcode-gh/leetcode (MIT License) — Java, JavaScript, Python, C++
 *
 * Maps by canonical LeetCode problem ID (DSA-LC-<num>) and populates:
 *   - referenceSolutions.java
 *   - referenceSolutions.javascript
 *   - referenceSolutions.cpp
 *   - referenceSolutions.python (fills gaps where missing)
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Question from "../src/models/Question.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");
const REFS_DIR = path.join(BACKEND_ROOT, "data", "question-bank", "raw", "dsa", "refs");
const WALKCCC_DIR = path.join(REFS_DIR, "walkccc-leetcode");
const NEETCODE_DIR = path.join(REFS_DIR, "neetcode-leetcode");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

function loadNeetcodeSolutions() {
  const byLangAndId = { java: new Map(), javascript: new Map(), python: new Map(), cpp: new Map() };
  const langFolders = [
    ["java", "java", ".java"],
    ["javascript", "javascript", ".js"],
    ["python", "python", ".py"],
    ["cpp", "cpp", ".cpp"],
  ];

  for (const [lang, folder, ext] of langFolders) {
    const dir = path.join(NEETCODE_DIR, folder);
    if (!fs.existsSync(dir)) continue;
    for (const fname of fs.readdirSync(dir)) {
      if (!fname.toLowerCase().endsWith(ext)) continue;
      const m = fname.match(/^0*(\d+)-/);
      if (!m) continue;
      const lcId = m[1];
      if (byLangAndId[lang].has(lcId)) continue;
      try {
        const content = fs.readFileSync(path.join(dir, fname), "utf-8").trim();
        if (content.length > 15) {
          byLangAndId[lang].set(lcId, content);
        }
      } catch {
        // ignore unreadable file
      }
    }
  }
  return byLangAndId;
}

function loadWalkcccSolutions() {
  const byLangAndId = { java: new Map(), cpp: new Map(), python: new Map() };
  if (!fs.existsSync(path.join(WALKCCC_DIR, ".git"))) return byLangAndId;

  // List all primary solution files (e.g. solutions/1. Two Sum/1.java, 1.cpp, 1.py)
  const rawTree = execFileSync("git", ["-C", WALKCCC_DIR, "ls-tree", "-r", "HEAD", "solutions/"], {
    encoding: "utf-8",
    maxBuffer: 64 * 1024 * 1024,
  });

  const wanted = [];
  for (const line of rawTree.split("\n")) {
    if (!line.trim()) continue;
    const tabIdx = line.indexOf("\t");
    if (tabIdx === -1) continue;
    const meta = line.slice(0, tabIdx).split(/\s+/);
    const sha = meta[2];
    let filePath = line.slice(tabIdx + 1).trim();
    if (filePath.startsWith('"') && filePath.endsWith('"')) {
      filePath = filePath.slice(1, -1);
    }
    const m = filePath.match(/^solutions\/(\d+)\.[^/]+\/\1\.(java|cpp|py)$/);
    if (!m) continue;
    const lcId = m[1];
    const ext = m[2];
    const lang = ext === "py" ? "python" : ext;
    if (!byLangAndId[lang].has(lcId)) {
      byLangAndId[lang].set(lcId, null); // reserve primary file
      wanted.push({ sha, lang, lcId });
    }
  }

  // Batch-read all blobs in one single git cat-file --batch call (blazing fast!)
  if (wanted.length === 0) return byLangAndId;
  const inputShas = wanted.map((w) => w.sha).join("\n") + "\n";
  const res = spawnSync("git", ["-C", WALKCCC_DIR, "cat-file", "--batch"], {
    input: inputShas,
    maxBuffer: 256 * 1024 * 1024,
  });

  if (res.status !== 0 || !res.stdout) {
    console.warn("git cat-file --batch failed:", res.stderr?.toString());
    return byLangAndId;
  }

  const buf = res.stdout;
  let offset = 0;
  for (const item of wanted) {
    const nl = buf.indexOf(10, offset);
    if (nl === -1) break;
    const header = buf.slice(offset, nl).toString("utf-8").trim();
    offset = nl + 1;
    const parts = header.split(" ");
    const size = parseInt(parts[2], 10);
    if (!Number.isFinite(size)) break;
    const content = buf.slice(offset, offset + size).toString("utf-8").trim();
    offset += size + 1; // skip trailing \n
    if (content.length > 15) {
      byLangAndId[item.lang].set(item.lcId, content);
    }
  }

  return byLangAndId;
}

async function main() {
  console.log("Loading MIT-licensed neetcode-gh/leetcode solutions...");
  const neet = loadNeetcodeSolutions();
  console.log(
    `NeetCode loaded: java=${neet.java.size}, js=${neet.javascript.size}, py=${neet.python.size}, cpp=${neet.cpp.size}`
  );

  console.log("Loading MIT-licensed walkccc/LeetCode solutions via git cat-file...");
  const walk = loadWalkcccSolutions();
  console.log(
    `Walkccc loaded: java=${walk.java.size}, cpp=${walk.cpp.size}, py=${walk.python.size}`
  );

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      await mongoose.connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 20000,
        connectTimeoutMS: 20000,
        family: 4,
      });
      break;
    } catch (connErr) {
      if (attempt === 4) throw connErr;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }

  const dsaQuestions = await Question.find({ category: "Data Structures & Algorithms" })
    .select("+referenceSolutions")
    .lean();

  const stats = {
    totalDsa: dsaQuestions.length,
    populated: { java: 0, javascript: 0, cpp: 0, python: 0 },
    totalCoverage: { java: 0, javascript: 0, cpp: 0, python: 0 },
    sources: [
      { name: "walkccc/LeetCode", license: "MIT", url: "https://github.com/walkccc/LeetCode" },
      { name: "neetcode-gh/leetcode", license: "MIT", url: "https://github.com/neetcode-gh/leetcode" },
    ],
  };

  const bulkOps = [];

  for (const q of dsaQuestions) {
    const m = String(q.externalId || "").match(/DSA-LC-(\d+)/i);
    const lcId = m ? m[1] : null;
    const existing = q.referenceSolutions || {};
    const patch = {};

    const resolveCode = (lang) => {
      if (existing[lang] && String(existing[lang]).trim().length > 15) return null;
      if (!lcId) return null;
      // Prefer walkccc for Java/C++ (highest coverage & Google style), NeetCode for JavaScript and fallback
      if (lang === "javascript") return neet.javascript.get(lcId) || null;
      return walk[lang]?.get(lcId) || neet[lang]?.get(lcId) || null;
    };

    for (const lang of ["java", "javascript", "cpp", "python"]) {
      const code = resolveCode(lang);
      if (code) {
        patch[`referenceSolutions.${lang}`] = code;
        stats.populated[lang]++;
        stats.totalCoverage[lang]++;
      } else if (existing[lang] && String(existing[lang]).trim().length > 15) {
        stats.totalCoverage[lang]++;
      }
    }

    if (Object.keys(patch).length > 0) {
      bulkOps.push({
        updateOne: {
          filter: { _id: q._id },
          update: { $set: patch },
        },
      });
    }
  }

  if (bulkOps.length > 0) {
    const CHUNK = 500;
    for (let i = 0; i < bulkOps.length; i += CHUNK) {
      await Question.bulkWrite(bulkOps.slice(i, i + CHUNK), { ordered: false });
    }
  }

  console.log("=== MULTI-LANGUAGE REFERENCE IMPORT SUMMARY ===");
  console.log(JSON.stringify(stats, null, 2));

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
