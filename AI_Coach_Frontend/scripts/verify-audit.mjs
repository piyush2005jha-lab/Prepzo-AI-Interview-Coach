import fs from "node:fs";
import path from "node:path";
import { summarizeReportDir } from "./audit-summary.mjs";

const args = process.argv.slice(2);
const reportDir = args[0] || "./lighthouse-reports-optimized";
const requireAuthValid = !args.includes("--allow-redirects");

const summary = summarizeReportDir(reportDir);

let failed = false;

console.log(`\nVerifying Lighthouse reports in: ${summary.reportDir}`);
console.log(`Total runs: ${summary.totalRuns} | Routes: ${summary.totalRoutes}`);

for (const route of summary.routes) {
  if (route.runs < 3) {
    console.error(`FAIL [${route.route}]: Expected at least 3 runs, found ${route.runs}.`);
    failed = true;
  }

  if (route.redirectedToLogin) {
    console.error(
      `FAIL [${route.route}]: Unexpected redirect to ${route.finalRoute}! Protected page did not render.`
    );
    if (requireAuthValid) {
      failed = true;
    }
  } else {
    console.log(
      `OK   [${route.route}]: ${route.runs} runs | Perf ${route.performance} | A11y ${route.accessibility} | BP ${route.bestPractices} | SEO ${route.seo} | LCP ${route.lcpMs}ms | TBT ${route.tbtMs}ms | CLS ${route.cls}`
    );
  }
}

if (summary.routes.length === 0) {
  console.error("FAIL: No Lighthouse JSON reports found.");
  failed = true;
}

if (failed) {
  console.error("\nAudit verification FAILED.");
  process.exit(1);
}

console.log(
  `\nAudit verification PASSED (${summary.validRouteCount}/${summary.totalRoutes} valid routes, avg Performance: ${summary.averageValidPerformance}).`
);
