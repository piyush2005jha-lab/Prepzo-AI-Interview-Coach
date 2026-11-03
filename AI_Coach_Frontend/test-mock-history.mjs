/**
 * Prepzo AI Interview Coach — Frontend Mock History & Report Verification Suite
 * Run: node test-mock-history.mjs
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

const mockHistorySrc = fs.readFileSync(
  path.join(ROOT, "pages/MockHistory/MockHistory.jsx"),
  "utf8"
);
const historyStatsSrc = fs.readFileSync(
  path.join(ROOT, "pages/MockHistory/HistoryStats.jsx"),
  "utf8"
);
const historyFiltersSrc = fs.readFileSync(
  path.join(ROOT, "pages/MockHistory/HistoryFilters.jsx"),
  "utf8"
);
const mockHistoryTableSrc = fs.readFileSync(
  path.join(ROOT, "pages/MockHistory/MockHistoryTable.jsx"),
  "utf8"
);
const mockReportSrc = fs.readFileSync(
  path.join(ROOT, "pages/MockHistory/MockReport.jsx"),
  "utf8"
);
const appSrc = fs.readFileSync(path.join(ROOT, "App.jsx"), "utf8");
const tableCss = fs.readFileSync(
  path.join(ROOT, "styles/MockHistory/MockHistoryTable.css"),
  "utf8"
);
const mockReportCss = fs.readFileSync(
  path.join(ROOT, "styles/MockHistory/MockReport.css"),
  "utf8"
);
const analyticsCss = fs.readFileSync(
  path.join(ROOT, "pages/analytics/Analytics.css"),
  "utf8"
);
const globalCss = fs.readFileSync(
  path.join(ROOT, "styles/global.css"),
  "utf8"
);

console.log("\n[Frontend Group 1] Strict UI preservation & No Fake Demo Data");
assert(
  !mockHistorySrc.includes("mockHistoryData"),
  "MockHistory.jsx does not import or fallback to hardcoded mockHistoryData"
);
assert(
  !historyStatsSrc.includes("18h 45m") && !historyStatsSrc.includes("FALLBACK_STATS"),
  "HistoryStats.jsx does not use hardcoded FALLBACK_STATS (12, 78%, 18h 45m)"
);
assert(
  mockHistorySrc.includes('className="mock-history-shell"') &&
    mockHistorySrc.includes('className="mock-history-main"') &&
    mockHistorySrc.includes('className="history-page-header"'),
  "MockHistory.jsx preserves existing shell, main, and header classes"
);
assert(
  historyStatsSrc.includes("INTERVIEWS DONE") &&
    historyStatsSrc.includes("AVERAGE SCORE") &&
    historyStatsSrc.includes("STRONGEST TRACK") &&
    historyStatsSrc.includes("TIME PRACTICED"),
  "HistoryStats.jsx preserves all 4 summary statistic cards"
);

console.log("\n[Frontend Group 2] Filter Tabs, Search, and Pagination");
assert(
  historyFiltersSrc.includes('"All Mocks"') &&
    historyFiltersSrc.includes('"Recent"') &&
    historyFiltersSrc.includes('"High Score"') &&
    historyFiltersSrc.includes('"Low Score"'),
  "HistoryFilters.jsx preserves all 4 tabs (All Mocks, Recent, High Score, Low Score)"
);
assert(
  mockHistorySrc.includes("debouncedSearch") &&
    mockHistorySrc.includes("AbortController"),
  "MockHistory.jsx debounces search and uses AbortController to prevent stale responses"
);
assert(
  mockHistorySrc.includes("disabled={page <= 1}") &&
    mockHistorySrc.includes("disabled={page >= totalPages}"),
  "Pagination disables Previous on first page and Next on last page"
);

console.log("\n[Frontend Group 3] Table Column Overlap Prevention & Unevaluated State");
assert(
  tableCss.includes("column-gap:") &&
    tableCss.includes("min-width: 0") &&
    tableCss.includes("text-overflow: ellipsis"),
  "MockHistoryTable.css enforces min-width: 0, column-gap, and ellipsis truncation"
);
assert(
  mockHistoryTableSrc.includes('hasScore ? `${mock.score}%` : "—"'),
  "MockHistoryTable.jsx displays '—' instead of 0% for unevaluated interviews"
);
assert(
  mockHistoryTableSrc.includes("onViewReport && onViewReport(mock.id)"),
  "View Report button triggers navigation with the row's session ID"
);

console.log("\n[Frontend Group 4] Protected Report Route & 6 Report Sections");
assert(
  appSrc.includes('path="/mock-history/:sessionId/report"') &&
    appSrc.includes("<MockReport />"),
  "App.jsx registers protected route /mock-history/:sessionId/report"
);
assert(
  mockReportSrc.includes("/mock-history/${sessionId}/report"),
  "MockReport.jsx fetches report data from backend using sessionId"
);
assert(
  mockReportSrc.includes("INTERVIEW SESSION OVERVIEW") &&
    mockReportSrc.includes("Overall Performance") &&
    mockReportSrc.includes("Question-by-Question Evaluation") &&
    mockReportSrc.includes("Coding Question Reports") &&
    mockReportSrc.includes("Camera & Presentation Analysis") &&
    mockReportSrc.includes("Final AI Feedback & Action Plan"),
  "MockReport.jsx renders all 6 required report sections (A-F)"
);
assert(
  mockReportSrc.includes("Invalid Session ID") &&
    mockReportSrc.includes("Access Denied") &&
    mockReportSrc.includes("Interview Report Not Found"),
  "MockReport.jsx handles 400 Invalid ID, 401/403 Access Denied, and 404 Not Found states"
);

console.log("\n[Frontend Group 5] Report Page Vertical Scrolling & Horizontal Overflow Fix");
assert(
  !/html,\s*body,\s*#root\s*\{[^}]*overflow\s*:\s*hidden/i.test(analyticsCss),
  "Analytics.css does not globally lock html, body, #root with overflow: hidden"
);
assert(
  !/html,\s*body,\s*#root\s*\{[^}]*overflow-x\s*:\s*hidden/i.test(globalCss),
  "global.css does not apply overflow-x: hidden on #root to avoid nested scroll containers"
);
assert(
  mockReportSrc.includes("window.scrollTo") &&
    mockReportSrc.includes("report-overview-heading") &&
    mockReportSrc.includes("report-code-block-wrap"),
  "MockReport.jsx scrolls to top on load and applies explicit classes for flex child min-width constraints"
);
assert(
  mockReportCss.includes("max-width: calc(100% - 194px)") &&
    mockReportCss.includes("overflow-wrap: anywhere") &&
    mockReportCss.includes(".report-q-body > *") &&
    mockReportCss.includes("@media (max-width: 1200px)"),
  "MockReport.css constrains main width, wraps long text/topics, and provides responsive grid breakpoints"
);

console.log(`\n${"=".repeat(50)}`);
console.log(`Frontend Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
process.exit(0);
