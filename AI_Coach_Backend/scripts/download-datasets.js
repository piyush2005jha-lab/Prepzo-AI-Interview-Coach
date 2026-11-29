/**
 * Prepzo Interview Question Dataset Downloader
 * 
 * Automates downloading, inspecting, and organizing interview question datasets:
 * 1. Software Engineering (Kaggle: syedmharis, GitHub: codeprepdev)
 * 2. DSA / Coding (GitHub: crakcode-hub, Kaggle: rudrakumargupta)
 * 3. System Design (GitHub: techreign)
 * 4. HR / Behavioral (Prepzo Curated STAR Bank)
 * 
 * Usage:
 *   node scripts/download-datasets.js [--force] [--include-unverified]
 *
 * By default, only datasets with explicitly verified open licenses (MIT / CC-BY-4.0)
 * are downloaded. Third-party sources whose redistribution or usage permissions
 * cannot be established are skipped unless --include-unverified is explicitly passed.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");
const RAW_DIR = path.join(BACKEND_ROOT, "data", "question-bank", "raw");

const DATASETS = [
  {
    id: "se-kaggle",
    name: "Software Engineering Interview Questions (Kaggle)",
    category: "software-engineering",
    author: "Syed M Haris",
    license: "MIT",
    licenseVerified: true,
    sourceUrl: "https://www.kaggle.com/datasets/syedmharis/software-engineering-interview-questions-dataset",
    apiUrl: "https://www.kaggle.com/api/v1/datasets/download/syedmharis/software-engineering-interview-questions-dataset",
    type: "kaggle-zip",
    destFile: path.join(RAW_DIR, "software-engineering", "Software Questions.csv")
  },
  {
    id: "se-codeprep",
    name: "CodePrep Open Interview Questions (GitHub)",
    category: "software-engineering",
    author: "CodePrep (codeprep.dev)",
    license: "CC-BY-4.0",
    licenseVerified: true,
    sourceUrl: "https://github.com/codeprepdev/codeprep-questions",
    gitUrl: "https://github.com/codeprepdev/codeprep-questions.git",
    type: "git-extract",
    targetFile: "data/questions.json",
    destFile: path.join(RAW_DIR, "software-engineering", "codeprep-questions", "questions.json")
  },
  {
    id: "dsa-crakcode",
    name: "LeetCode DSA Curated Questions (GitHub)",
    category: "dsa",
    author: "CrakCode Hub (crakcode.in)",
    license: "Open / Educational",
    licenseVerified: false,
    sourceUrl: "https://github.com/crakcode-hub/dsa-leetcode-questions",
    gitUrl: "https://github.com/crakcode-hub/dsa-leetcode-questions.git",
    type: "git-extract",
    targetFile: "leetcode_question.csv",
    destFile: path.join(RAW_DIR, "dsa", "leetcode_question.csv")
  },
  {
    id: "mcq-prepmaster",
    name: "PrepMaster Placement & Interview MCQs (Kaggle)",
    category: "mcq",
    author: "Rudra Kumar Gupta",
    license: "MIT",
    licenseVerified: true,
    sourceUrl: "https://www.kaggle.com/datasets/rudrakumargupta/prepmaster-placement-and-interview-quiz-questions",
    apiUrl: "https://www.kaggle.com/api/v1/datasets/download/rudrakumargupta/prepmaster-placement-and-interview-quiz-questions",
    type: "kaggle-zip",
    destFile: path.join(RAW_DIR, "mcq", "Placement_Interview_Quiz_Questions.csv")
  },
  {
    id: "sd-faang",
    name: "FAANG Interview Patterns 2026 (GitHub)",
    category: "system-design",
    author: "TechReign (leakcode.dev)",
    license: "Open Dataset / Attribution",
    licenseVerified: false,
    sourceUrl: "https://github.com/techreign/faang-interview-patterns-2026",
    gitUrl: "https://github.com/techreign/faang-interview-patterns-2026.git",
    type: "git-extract-all",
    targetFiles: ["top_system_design_problems.csv", "system_design_penetration.csv", "coding_pattern_distribution.csv", "behavioral_lp_distribution.csv", "README.md"],
    destDir: path.join(RAW_DIR, "system-design")
  }
];

async function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

async function downloadKaggleDataset(item, force = false) {
  if (!force && fs.existsSync(item.destFile)) {
    const stats = fs.statSync(item.destFile);
    console.log(`[ALREADY DOWNLOADED] ${item.name} -> ${item.destFile} (${(stats.size / 1024).toFixed(1)} KB)`);
    return { success: true, cached: true, path: item.destFile, size: stats.size };
  }

  console.log(`[DOWNLOADING] ${item.name} from Kaggle API...`);
  const tempZip = path.join(process.env.TEMP || "/tmp", `kaggle_${item.id}_${Date.now()}.zip`);
  await ensureDir(path.dirname(item.destFile));

  try {
    const res = await fetch(item.apiUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
      redirect: "follow"
    });

    if (res.status === 401 || res.status === 403) {
      console.warn(`[KAGGLE AUTH REQUIRED] Dataset ${item.name} returned HTTP ${res.status}. Manual Kaggle credentials (kaggle.json) required.`);
      return { success: false, authRequired: true, error: `HTTP ${res.status}` };
    }

    if (!res.ok) {
      throw new Error(`Failed to download: HTTP ${res.status} ${res.statusText}`);
    }

    const arrayBuffer = await res.arrayBuffer();
    fs.writeFileSync(tempZip, Buffer.from(arrayBuffer));

    // Extract using tar (built into Windows 10/11 and Linux/macOS)
    const destDir = path.dirname(item.destFile);
    execSync(`tar -xf "${tempZip}" -C "${destDir}"`);
    if (fs.existsSync(tempZip)) fs.unlinkSync(tempZip);

    const stats = fs.statSync(item.destFile);
    console.log(`[SUCCESS] Extracted ${item.name} -> ${item.destFile} (${(stats.size / 1024).toFixed(1)} KB)`);
    return { success: true, path: item.destFile, size: stats.size };
  } catch (err) {
    console.error(`[ERROR] Failed downloading ${item.name}:`, err.message);
    if (fs.existsSync(tempZip)) fs.unlinkSync(tempZip);
    return { success: false, error: err.message };
  }
}

async function downloadGitDataset(item, force = false) {
  const checkTarget = item.destFile || path.join(item.destDir, item.targetFiles[0]);
  if (!force && fs.existsSync(checkTarget)) {
    const stats = fs.statSync(checkTarget);
    console.log(`[ALREADY DOWNLOADED] ${item.name} -> ${checkTarget} (${(stats.size / 1024).toFixed(1)} KB)`);
    return { success: true, cached: true, path: checkTarget };
  }

  console.log(`[CLONING] ${item.name} from ${item.gitUrl}...`);
  const tempClone = path.join(process.env.TEMP || "/tmp", `git_${item.id}_${Date.now()}`);

  try {
    execSync(`git clone --depth 1 "${item.gitUrl}" "${tempClone}"`, { stdio: "pipe" });

    if (item.type === "git-extract") {
      await ensureDir(path.dirname(item.destFile));
      fs.copyFileSync(path.join(tempClone, item.targetFile), item.destFile);
      const licensePath = path.join(tempClone, "LICENSE");
      if (fs.existsSync(licensePath)) {
        fs.copyFileSync(licensePath, path.join(path.dirname(item.destFile), "LICENSE"));
      }
    } else if (item.type === "git-extract-all") {
      await ensureDir(item.destDir);
      for (const f of item.targetFiles) {
        const srcF = path.join(tempClone, f);
        if (fs.existsSync(srcF)) {
          fs.copyFileSync(srcF, path.join(item.destDir, f));
        }
      }
    }

    fs.rmSync(tempClone, { recursive: true, force: true });
    console.log(`[SUCCESS] Downloaded and organized ${item.name}`);
    return { success: true, path: checkTarget };
  } catch (err) {
    console.error(`[ERROR] Failed git download for ${item.name}:`, err.message);
    if (fs.existsSync(tempClone)) {
      fs.rmSync(tempClone, { recursive: true, force: true });
    }
    return { success: false, error: err.message };
  }
}

async function run() {
  const force = process.argv.includes("--force");
  const includeUnverified = process.argv.includes("--include-unverified");
  console.log("=== PREPZO DATASET DOWNLOADER ===");
  console.log(`Target directory: ${RAW_DIR}`);
  console.log(`Force re-download: ${force}`);
  console.log(`Include unverified-license sources: ${includeUnverified}\n`);

  await ensureDir(RAW_DIR);
  await ensureDir(path.join(RAW_DIR, "software-engineering"));
  await ensureDir(path.join(RAW_DIR, "dsa"));
  await ensureDir(path.join(RAW_DIR, "system-design"));
  await ensureDir(path.join(RAW_DIR, "mcq"));
  await ensureDir(path.join(RAW_DIR, "hr"));

  const results = [];
  for (const item of DATASETS) {
    if (!item.licenseVerified && !includeUnverified) {
      console.log(`[SKIPPED] ${item.name} (${item.license}) — usage/redistribution permissions unverified; pass --include-unverified to opt in manually.`);
      results.push({ item, res: { success: true, skipped: true } });
      continue;
    }
    let res;
    if (item.type === "kaggle-zip") {
      res = await downloadKaggleDataset(item, force);
    } else {
      res = await downloadGitDataset(item, force);
    }
    results.push({ item, res });
  }

  console.log("\n=== SUMMARY ===");
  for (const r of results) {
    const status = r.res.skipped
      ? "SKIPPED (Unverified License)"
      : r.res.success
        ? (r.res.cached ? "OK (Cached)" : "OK (Downloaded)")
        : (r.res.authRequired ? "AUTH REQUIRED" : "FAILED");
    console.log(`- [${status}] ${r.item.name} (${r.item.license})`);
  }
}

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
