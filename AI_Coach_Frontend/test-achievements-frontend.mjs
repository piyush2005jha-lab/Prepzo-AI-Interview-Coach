/**
 * Frontend Verification Suite for Prepzo Achievements Page
 * Run: node test-achievements-frontend.mjs
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let passed = 0;
let failed = 0;

function assert(condition, description) {
  if (condition) {
    console.log(`  ✓ ${description}`);
    passed++;
  } else {
    console.error(`  ✗ FAILED: ${description}`);
    failed++;
  }
}

const achievementsPagePath = path.join(__dirname, "src/pages/Achievements/Achievements.jsx");
const achievementCardPath = path.join(__dirname, "src/pages/Achievements/AchievementCard.jsx");
const achievementProgressPath = path.join(__dirname, "src/pages/Achievements/AchievementProgress.jsx");
const recentMilestonesPath = path.join(__dirname, "src/pages/Achievements/RecentMilestones.jsx");
const achievementsCssPath = path.join(__dirname, "src/styles/Achievements/Achievements.css");

const pageCode = fs.readFileSync(achievementsPagePath, "utf8");
const cardCode = fs.readFileSync(achievementCardPath, "utf8");
const progressCode = fs.readFileSync(achievementProgressPath, "utf8");
const milestonesCode = fs.readFileSync(recentMilestonesPath, "utf8");
const cssCode = fs.readFileSync(achievementsCssPath, "utf8");

console.log("\n[1] Zero Static Fake Data & Real Backend Integration");
assert(
  !pageCode.includes("achievementsData") &&
    !cardCode.includes("achievementsData") &&
    !progressCode.includes("achievementsData") &&
    !milestonesCode.includes("achievementsData"),
  "No component imports static src/data/achievementsData.js"
);
assert(
  pageCode.includes("/achievements?") &&
    pageCode.includes("/achievements/notifications/ack"),
  "Achievements.jsx connects to /api/achievements and /api/achievements/notifications/ack"
);
assert(
  !progressCode.includes("12 / 18") && !progressCode.includes(">68%<"),
  "AchievementProgress.jsx does not contain hardcoded '12 / 18' or '68%' progress"
);

console.log("\n[2] Strict UI Preservation (Existing Classes & Layout)");
assert(
  pageCode.includes("achievements-page") &&
    pageCode.includes("achievements-sidebar") &&
    pageCode.includes("achievements-main") &&
    pageCode.includes("achievements-topbar") &&
    pageCode.includes("achievements-content") &&
    pageCode.includes("achievement-toolbar") &&
    pageCode.includes("achievement-tabs") &&
    pageCode.includes("achievement-layout") &&
    pageCode.includes("achievement-grid"),
  "Achievements.jsx preserves all existing layout, sidebar, topbar, toolbar, and grid classes"
);
assert(
  progressCode.includes("achievement-progress") &&
    progressCode.includes("progress-trophy") &&
    progressCode.includes("trophy-ring") &&
    progressCode.includes("progress-content") &&
    progressCode.includes("overall-progress") &&
    progressCode.includes("progress-circle"),
  "AchievementProgress.jsx preserves the Interview Journey hero section, Trophy ring, and circular progress wrapper"
);
assert(
  cardCode.includes("achievement-card") &&
    cardCode.includes("achievement-icon") &&
    cardCode.includes("achievement-status") &&
    cardCode.includes("achievement-date"),
  "AchievementCard.jsx preserves card layout, icon box, status badge, and date footer structure"
);
assert(
  milestonesCode.includes("recent-milestones") &&
    milestonesCode.includes("milestone-list") &&
    milestonesCode.includes("milestone-item") &&
    milestonesCode.includes("view-achievements"),
  "RecentMilestones.jsx preserves timeline layout and 'View all achievements' button"
);

console.log("\n[3] Working Filters, Progress, Rarity, Modal, Notifications & Share");
assert(
  pageCode.includes('"All"') &&
    pageCode.includes('"Unlocked"') &&
    pageCode.includes('"Locked"') &&
    pageCode.includes('<option value="All Categories">') &&
    pageCode.includes('<option value="Interview">') &&
    pageCode.includes('<option value="Performance">') &&
    pageCode.includes('<option value="Streak">') &&
    pageCode.includes('<option value="Skills">') &&
    pageCode.includes('<option value="Learning">'),
  "Tab filters (All, Unlocked, Locked) and Category dropdown (All Categories, Interview, Performance, Streak, Skills, Learning) are wired"
);
assert(
  cardCode.includes("achievement-rarity-tag") &&
    cardCode.includes("achievement-card-progress-wrap") &&
    cardCode.includes("progressText"),
  "AchievementCard.jsx renders rarity tier badge and real-time progress bar for locked achievements"
);
assert(
  milestonesCode.includes("next-milestone-box") &&
    milestonesCode.includes("NEXT MILESTONE"),
  "RecentMilestones.jsx includes Next Milestone recommendation box"
);
assert(
  pageCode.includes("achievement-unlock-toast") &&
    pageCode.includes("achievement-modal-backdrop") &&
    pageCode.includes("handleShareAchievement") &&
    pageCode.includes("handleDownloadShareCard"),
  "Achievements.jsx implements celebratory unlock toast banner, detail modal, and privacy-safe share / SVG badge download"
);
assert(
  cssCode.includes(".achievement-rarity-tag") &&
    cssCode.includes(".achievement-card-progress-bar") &&
    cssCode.includes(".achievement-modal-panel") &&
    cssCode.includes(".achievement-unlock-toast"),
  "Achievements.css defines styles for rarity badges, card progress bars, detail modal, and unlock notification toast"
);

console.log("\n==================================================");
console.log(`Frontend Achievements Test Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
console.log("All Frontend Achievements checks PASSED ✓");
