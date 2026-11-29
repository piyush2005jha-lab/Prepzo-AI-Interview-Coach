import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(
  decodeURIComponent(new URL(".", import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, "$1"),
  "..",
  ".."
);
const collectionPath = path.join(rootDir, "tests", "postman", "prepzo.postman_collection.json");
const reportsDir = path.join(rootDir, "reports", "api");
const jsonReportPath = path.join(reportsDir, "newman-report.json");
const junitReportPath = path.join(reportsDir, "newman-junit.xml");

const baseUrl = (process.env.TEST_API_BASE_URL || "http://localhost:5000/api").replace(/\/+$/, "");
const testEmail = process.env.TEST_USER_EMAIL?.trim() || process.env.LHCI_TEST_EMAIL?.trim();
const testPassword = process.env.TEST_USER_PASSWORD || process.env.LHCI_TEST_PASSWORD;

function redactSensitiveReport(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8");
  const redacted = raw
    .replace(/Bearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g, "Bearer <REDACTED>")
    .replace(/"token"\s*:\s*"[^"]+"/g, '"token":"<REDACTED>"')
    .replace(/"password"\s*:\s*"[^"]+"/g, '"password":"<REDACTED>"');
  fs.writeFileSync(filePath, redacted, "utf8");
}

function findNewmanBin() {
  const candidates = [
    path.join(rootDir, "AI_Coach_Backend", "node_modules", "newman", "bin", "newman.js"),
    path.join(rootDir, "node_modules", "newman", "bin", "newman.js"),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function main() {
  if (!testEmail || !testPassword) {
    console.error(
      [
        "Missing TEST_USER_EMAIL / TEST_USER_PASSWORD (or LHCI_TEST_EMAIL / LHCI_TEST_PASSWORD).",
        "Set them in PowerShell using single quotes:",
        "  $env:TEST_USER_EMAIL = 'prepzo-api-test@prepzo.local'",
        "  $env:TEST_USER_PASSWORD = 'YourStrongTestPassword123!'",
      ].join("\n")
    );
    process.exit(1);
  }

  // Fail-fast backend health check
  try {
    const health = await fetch(`${baseUrl}/health`);
    if (!health.ok) {
      throw new Error(`Health returned HTTP ${health.status}`);
    }
  } catch (err) {
    console.error(`Backend preflight failed at ${baseUrl}/health: ${err.message}`);
    process.exit(1);
  }

  const newmanBin = findNewmanBin();
  if (!newmanBin) {
    console.error(
      [
        "Newman is not installed yet.",
        "Install it as a devDependency in AI_Coach_Backend:",
        "  cd d:\\Ai_Coach\\AI_Coach_Backend",
        "  npm install -D newman",
      ].join("\n")
    );
    process.exit(1);
  }

  fs.mkdirSync(reportsDir, { recursive: true });

  const args = [
    newmanBin,
    "run",
    collectionPath,
    "--reporters",
    "cli,json,junit",
    "--reporter-json-export",
    jsonReportPath,
    "--reporter-junit-export",
    junitReportPath,
    "--env-var",
    `baseUrl=${baseUrl}`,
    "--env-var",
    `testEmail=${testEmail}`,
    "--env-var",
    `testPassword=${testPassword}`,
  ];

  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: rootDir,
      stdio: "inherit",
      shell: false,
    });
    child.on("error", reject);
    child.on("close", resolve);
  });

  redactSensitiveReport(jsonReportPath);
  if (exitCode !== 0) {
    process.exit(exitCode);
  }
}

main().catch((err) => {
  console.error("Newman runner error:", err.message);
  process.exit(1);
});
