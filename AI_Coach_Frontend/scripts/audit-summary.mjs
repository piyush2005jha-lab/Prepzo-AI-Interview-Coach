import fs from "node:fs";
import path from "node:path";

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function normalizePathname(urlStr) {
  try {
    return new URL(urlStr).pathname || "/";
  } catch {
    return urlStr;
  }
}

export function summarizeReportDir(reportDir) {
  const resolvedDir = path.resolve(reportDir);
  if (!fs.existsSync(resolvedDir)) {
    throw new Error(`Report directory not found: ${resolvedDir}`);
  }

  let jsonFiles = [];
  const manifestPath = path.join(resolvedDir, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    jsonFiles = manifest
      .map((entry) => entry.jsonPath)
      .filter((p) => p && fs.existsSync(p));
  }

  if (!jsonFiles.length) {
    jsonFiles = fs
      .readdirSync(resolvedDir)
      .filter((f) => f.endsWith(".report.json") || f.endsWith(".json"))
      .filter((f) => f !== "manifest.json" && f !== "flags.json")
      .map((f) => path.join(resolvedDir, f));
  }

  const byRoute = new Map();

  for (const filePath of jsonFiles) {
    const report = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!report?.categories || !report?.audits) continue;

    const requestedUrl = report.requestedUrl || report.mainDocumentUrl || "";
    const finalUrl = report.finalDisplayedUrl || report.finalUrl || requestedUrl;
    const requestedPath = normalizePathname(requestedUrl);
    const finalPath = normalizePathname(finalUrl);
    const redirectedToLogin =
      requestedPath !== "/login" && finalPath === "/login";

    const audits = report.audits;
    const cats = report.categories;

    const failingAuditsFor = (catKey) => {
      const cat = cats[catKey];
      if (!cat?.auditRefs) return [];
      return cat.auditRefs
        .filter((ref) => ref.weight > 0)
        .map((ref) => audits[ref.id])
        .filter((a) => a && a.score !== null && a.score < 1)
        .map((a) => ({
          id: a.id,
          title: a.title,
          score: a.score,
          displayValue: a.displayValue || null,
          itemCount: a.details?.items?.length ?? 0,
        }));
    };

    const run = {
      file: path.basename(filePath),
      requestedUrl,
      finalUrl,
      requestedPath,
      finalPath,
      redirectedToLogin,
      valid: !redirectedToLogin,
      performance: Math.round((cats.performance?.score ?? 0) * 100),
      accessibility: Math.round((cats.accessibility?.score ?? 0) * 100),
      bestPractices: Math.round((cats["best-practices"]?.score ?? 0) * 100),
      seo: Math.round((cats.seo?.score ?? 0) * 100),
      fcpMs: Math.round(audits["first-contentful-paint"]?.numericValue ?? 0),
      lcpMs: Math.round(audits["largest-contentful-paint"]?.numericValue ?? 0),
      tbtMs: Math.round(audits["total-blocking-time"]?.numericValue ?? 0),
      cls: Number((audits["cumulative-layout-shift"]?.numericValue ?? 0).toFixed(4)),
      speedIndexMs: Math.round(audits["speed-index"]?.numericValue ?? 0),
      totalBytes: Math.round(audits["total-byte-weight"]?.numericValue ?? 0),
      unusedJsBytes: Math.round(
        audits["unused-javascript"]?.details?.overallSavingsBytes ?? 0
      ),
      unusedCssBytes: Math.round(
        audits["unused-css-rules"]?.details?.overallSavingsBytes ?? 0
      ),
      renderBlockingMs: Math.round(
        audits["render-blocking-resources"]?.details?.overallSavingsMs ?? 0
      ),
      failingA11y: failingAuditsFor("accessibility"),
      failingSeo: failingAuditsFor("seo"),
      failingBp: failingAuditsFor("best-practices"),
    };

    if (!byRoute.has(requestedPath)) {
      byRoute.set(requestedPath, []);
    }
    byRoute.get(requestedPath).push(run);
  }

  const routes = [];
  for (const [routePath, runs] of byRoute.entries()) {
    const anyRedirected = runs.some((r) => r.redirectedToLogin);
    const valid = !anyRedirected;
    const med = (key) => median(runs.map((r) => r[key]));

    const dedupeFailures = (key) => {
      const map = new Map();
      for (const r of runs) {
        for (const item of r[key]) {
          map.set(item.id, item);
        }
      }
      return Array.from(map.values());
    };

    routes.push({
      route: routePath,
      finalRoute: runs[0]?.finalPath || routePath,
      runs: runs.length,
      valid,
      redirectedToLogin: anyRedirected,
      performance: Math.round(med("performance")),
      accessibility: Math.round(med("accessibility")),
      bestPractices: Math.round(med("bestPractices")),
      seo: Math.round(med("seo")),
      fcpMs: Math.round(med("fcpMs")),
      lcpMs: Math.round(med("lcpMs")),
      tbtMs: Math.round(med("tbtMs")),
      cls: Number(med("cls").toFixed(4)),
      speedIndexMs: Math.round(med("speedIndexMs")),
      totalKiB: Number((med("totalBytes") / 1024).toFixed(1)),
      unusedJsKiB: Number((med("unusedJsBytes") / 1024).toFixed(1)),
      unusedCssKiB: Number((med("unusedCssBytes") / 1024).toFixed(1)),
      renderBlockingMs: Math.round(med("renderBlockingMs")),
      failingA11y: dedupeFailures("failingA11y"),
      failingSeo: dedupeFailures("failingSeo"),
      failingBp: dedupeFailures("failingBp"),
    });
  }

  const validRoutes = routes.filter((r) => r.valid);
  const avgPerformance = validRoutes.length
    ? Number(
        (
          validRoutes.reduce((sum, r) => sum + r.performance, 0) /
          validRoutes.length
        ).toFixed(1)
      )
    : 0;

  return {
    reportDir: resolvedDir,
    totalRuns: jsonFiles.length,
    totalRoutes: routes.length,
    validRouteCount: validRoutes.length,
    invalidRouteCount: routes.length - validRoutes.length,
    averageValidPerformance: avgPerformance,
    routes,
  };
}

function formatTable(summary) {
  console.log(`\nLighthouse Summary: ${summary.reportDir}`);
  console.log(
    `Total runs: ${summary.totalRuns} | Valid routes: ${summary.validRouteCount}/${summary.totalRoutes} | Avg Valid Performance: ${summary.averageValidPerformance}`
  );
  console.log("-".repeat(120));
  console.log(
    "Route".padEnd(18),
    "Status".padEnd(12),
    "Perf".padStart(5),
    "A11y".padStart(5),
    "BP".padStart(5),
    "SEO".padStart(5),
    "FCP".padStart(7),
    "LCP".padStart(7),
    "TBT".padStart(7),
    "CLS".padStart(7),
    "Size".padStart(9),
    "UnJS".padStart(9),
    "UnCSS".padStart(9)
  );
  console.log("-".repeat(120));

  for (const r of summary.routes) {
    const status = r.valid ? "VALID" : `-> ${r.finalRoute}`;
    console.log(
      r.route.padEnd(18),
      status.padEnd(12),
      String(r.performance).padStart(5),
      String(r.accessibility).padStart(5),
      String(r.bestPractices).padStart(5),
      String(r.seo).padStart(5),
      `${r.fcpMs}ms`.padStart(7),
      `${r.lcpMs}ms`.padStart(7),
      `${r.tbtMs}ms`.padStart(7),
      String(r.cls).padStart(7),
      `${r.totalKiB}KiB`.padStart(9),
      `${r.unusedJsKiB}KiB`.padStart(9),
      `${r.unusedCssKiB}KiB`.padStart(9)
    );
  }
  console.log("-".repeat(120));

  for (const r of summary.routes) {
    if (r.failingA11y.length || r.failingSeo.length || r.failingBp.length) {
      console.log(`\nIssues on ${r.route} (${r.valid ? "valid" : `redirected to ${r.finalRoute}`}):`);
      if (r.failingA11y.length) {
        console.log("  A11y:", r.failingA11y.map((i) => `${i.id} (${i.itemCount} items)`).join(", "));
      }
      if (r.failingSeo.length) {
        console.log("  SEO :", r.failingSeo.map((i) => i.id).join(", "));
      }
      if (r.failingBp.length) {
        console.log("  BP  :", r.failingBp.map((i) => i.id).join(", "));
      }
    }
  }
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isCli) {
  const args = process.argv.slice(2);
  const jsonFlag = args.includes("--json");
  const dirArg = args.find((a) => !a.startsWith("--")) || "./lighthouse-reports";
  const summary = summarizeReportDir(dirArg);
  if (jsonFlag) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    formatTable(summary);
  }
}
