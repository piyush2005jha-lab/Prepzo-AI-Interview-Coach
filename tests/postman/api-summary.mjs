import fs from "node:fs";
import path from "node:path";

const reportPath =
  process.argv[2] ||
  path.resolve(
    decodeURIComponent(new URL(".", import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, "$1"),
    "..",
    "..",
    "reports",
    "api",
    "newman-report.json"
  );

if (!fs.existsSync(reportPath)) {
  console.error(`Newman JSON report not found: ${reportPath}`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(reportPath, "utf8"));
const executions = data?.run?.executions || [];
const timings = executions
  .map((e) => e.response?.responseTime)
  .filter((n) => typeof n === "number")
  .sort((a, b) => a - b);

const pct = (arr, p) => {
  if (!arr.length) return 0;
  const idx = Math.min(arr.length - 1, Math.ceil((p / 100) * arr.length) - 1);
  return arr[idx];
};

const stats = data?.run?.stats || {};
const totalAssertions = stats.assertions?.total || 0;
const failedAssertions = stats.assertions?.failed || 0;
const passedAssertions = totalAssertions - failedAssertions;
const passRate = totalAssertions
  ? Number(((passedAssertions / totalAssertions) * 100).toFixed(2))
  : 0;

function summarizeGroup(items) {
  const times = items
    .map((e) => e.response?.responseTime)
    .filter((n) => typeof n === "number")
    .sort((a, b) => a - b);
  const avg = times.length
    ? Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(1))
    : 0;
  return {
    count: items.length,
    min: times[0] ?? 0,
    median: pct(times, 50),
    avg,
    p95: pct(times, 95),
    max: times[times.length - 1] ?? 0,
  };
}

const unexpectedFailures = executions.filter((e) => {
  const hasAssertionError = (e.assertions || []).some((a) => Boolean(a.error));
  const code = e.response?.code;
  return hasAssertionError || !code || code >= 500;
});

const successfulResponses = executions.filter((e) => {
  const hasAssertionError = (e.assertions || []).some((a) => Boolean(a.error));
  const code = e.response?.code;
  return !hasAssertionError && code >= 200 && code < 300;
});

const expectedNegativeResponses = executions.filter((e) => {
  const hasAssertionError = (e.assertions || []).some((a) => Boolean(a.error));
  const code = e.response?.code;
  return !hasAssertionError && code >= 400 && code < 500;
});

const allSummary = summarizeGroup(executions);
const successSummary = summarizeGroup(successfulResponses);
const negativeSummary = summarizeGroup(expectedNegativeResponses);
const failureSummary = summarizeGroup(unexpectedFailures);

console.log("\n=== Prepzo Newman API Test Summary ===");
console.log(`Requests        : ${executions.length}`);
console.log(`Assertions      : ${passedAssertions}/${totalAssertions} passed (${failedAssertions} failed, ${passRate}%)`);
console.log(
  `Overall (ms)    : n=${allSummary.count} | min=${allSummary.min} | median=${allSummary.median} | avg=${allSummary.avg} | p95=${allSummary.p95} | max=${allSummary.max}`
);
console.log(
  `Success 2xx (ms): n=${successSummary.count} | min=${successSummary.min} | median=${successSummary.median} | avg=${successSummary.avg} | p95=${successSummary.p95} | max=${successSummary.max}`
);
console.log(
  `Neg-Test 4xx(ms): n=${negativeSummary.count} | min=${negativeSummary.min} | median=${negativeSummary.median} | avg=${negativeSummary.avg} | p95=${negativeSummary.p95} | max=${negativeSummary.max}`
);
console.log(
  `Failures    (ms): n=${failureSummary.count} | min=${failureSummary.min} | median=${failureSummary.median} | avg=${failureSummary.avg} | p95=${failureSummary.p95} | max=${failureSummary.max}`
);

const resourcesExec = executions.find((e) => e.item?.name === "GET /resources");
if (resourcesExec) {
  console.log(
    `GET /resources  : HTTP ${resourcesExec.response?.code} in ${resourcesExec.response?.responseTime} ms`
  );
}
