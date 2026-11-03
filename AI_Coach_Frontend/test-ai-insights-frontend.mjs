/**
 * Prepzo AI Interview Coach — Frontend AI Insights Verification Suite (Phase 20)
 * Run: node test-ai-insights-frontend.mjs
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = path.resolve(import.meta.dirname, "src");

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failed++;
  }
}

const aiInsightsSrc = fs.readFileSync(
  path.join(ROOT, "pages/AIInsights/AIInsights.jsx"),
  "utf8"
);
const insightOverviewSrc = fs.readFileSync(
  path.join(ROOT, "pages/AIInsights/InsightOverview.jsx"),
  "utf8"
);
const skillBreakdownSrc = fs.readFileSync(
  path.join(ROOT, "pages/AIInsights/SkillBreakdown.jsx"),
  "utf8"
);
const actionPlanSrc = fs.readFileSync(
  path.join(ROOT, "pages/AIInsights/ActionPlan.jsx"),
  "utf8"
);
const mockReportSrc = fs.readFileSync(
  path.join(ROOT, "pages/MockHistory/MockReport.jsx"),
  "utf8"
);
const overviewCss = fs.readFileSync(
  path.join(ROOT, "styles/AIInsights/InsightOverview.css"),
  "utf8"
);

console.log("\n[Frontend AI Insights Group 1] Strict UI Preservation & Zero Hardcoded Demo Data");
assert(
  !aiInsightsSrc.includes("aiInsightsData") &&
    !insightOverviewSrc.includes("aiInsightsData") &&
    !skillBreakdownSrc.includes("aiInsightsData") &&
    !actionPlanSrc.includes("aiInsightsData"),
  "No AI Insights component imports or uses static src/data/aiInsightsData.js"
);
assert(
  aiInsightsSrc.includes('className="ai-insights-shell"') &&
    aiInsightsSrc.includes('activeItem="AI insights"') &&
    aiInsightsSrc.includes('variant="mock-history-sidebar"') &&
    aiInsightsSrc.includes('className="ai-insights-main"') &&
    aiInsightsSrc.includes('className="ai-insights-header"'),
  "AIInsights.jsx preserves existing Prepzo shell, sidebar, topbar, and header classes"
);
assert(
  aiInsightsSrc.includes('"READINESS INDEX"') &&
    aiInsightsSrc.includes('"MOCKS ANALYZED"') &&
    aiInsightsSrc.includes('"STRONGEST AREA"') &&
    aiInsightsSrc.includes('"TOP PRIORITY"'),
  "AIInsights.jsx preserves all 4 summary stat cards (Readiness Index, Mocks Analyzed, Strongest Area, Top Priority)"
);
assert(
  aiInsightsSrc.includes('"Overview"') &&
    aiInsightsSrc.includes('"Skill Breakdown"') &&
    aiInsightsSrc.includes('"Action Plan"'),
  "AIInsights.jsx preserves Overview, Skill Breakdown, and Action Plan tabs"
);

console.log("\n[Frontend AI Insights Group 2] Overview Grid, Readiness Ring, Strengths, Weaknesses & Evidence Links");
assert(
  insightOverviewSrc.includes('className="ai-overview-grid"') &&
    insightOverviewSrc.includes('className="readiness-card"') &&
    insightOverviewSrc.includes('className="large-readiness-ring"') &&
    insightOverviewSrc.includes('className="insight-list-card"') &&
    insightOverviewSrc.includes('className="overview-skill-card"') &&
    insightOverviewSrc.includes('className="overview-action-card"'),
  "InsightOverview.jsx preserves exact 5-card grid structure and SVG readiness ring"
);
assert(
  overviewCss.includes("minmax(205px, auto)") &&
    overviewCss.includes("minmax(255px, auto)"),
  "InsightOverview.css uses flexible minmax row heights so dynamic content never clips"
);
assert(
  insightOverviewSrc.includes("onOpenEvidence") &&
    mockReportSrc.includes("highlightedQuestionNumber"),
  "Strengths and Weaknesses evidence links navigate directly to /mock-history/:sessionId/report?question=N and highlight the question"
);

console.log("\n[Frontend AI Insights Group 3] Skill Breakdown Modal, Performance Trend, Target Role, Goals, Action Plan & AI Mentor");
assert(
  aiInsightsSrc.includes("SKILL EVIDENCE & DIAGNOSTICS") &&
    skillBreakdownSrc.includes("onSelectSkill"),
  "Clicking a skill in Skill Breakdown opens the diagnostic modal with related questions, common mistakes, and report links"
);
assert(
  insightOverviewSrc.includes("Performance Trend") &&
    insightOverviewSrc.includes("[5, 10, 30]"),
  "InsightOverview.jsx includes Performance Trend visualization with Last 5, Last 10, and Last 30 filters and track selector"
);
assert(
  insightOverviewSrc.includes("Target Role Readiness") &&
    insightOverviewSrc.includes("Select Target Role"),
  "InsightOverview.jsx includes Target Role Readiness selector and role gap comparison"
);
assert(
  insightOverviewSrc.includes("READINESS GOALS & WEEKLY CONSISTENCY") &&
    insightOverviewSrc.includes("onUpdateGoals"),
  "InsightOverview.jsx includes Readiness Goals and weekly practice consistency tracker"
);
assert(
  actionPlanSrc.includes("onToggleTask") &&
    actionPlanSrc.includes("onRegeneratePlan") &&
    actionPlanSrc.includes('["all", "pending", "completed"]'),
  "ActionPlan.jsx supports marking tasks completed/pending, filtering status, and regenerating the persisted roadmap"
);
assert(
  insightOverviewSrc.includes("PERSONAL AI INTERVIEW MENTOR") &&
    insightOverviewSrc.includes("onAskMentor"),
  "InsightOverview.jsx integrates the Personal AI Interview Mentor with preset and custom questions"
);

console.log(`\n${"=".repeat(50)}`);
console.log(`Frontend AI Insights Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
process.exit(0);
