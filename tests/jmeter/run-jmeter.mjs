import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(
  decodeURIComponent(new URL(".", import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, "$1"),
  "..",
  ".."
);

const STAGES = {
  smoke: { plan: "prepzo-smoke.jmx", users: 1, rampUp: 5, duration: 30 },
  load10: { plan: "prepzo-load.jmx", users: 10, rampUp: 30, duration: 120 },
  load25: { plan: "prepzo-load.jmx", users: 25, rampUp: 45, duration: 180 },
  load50: { plan: "prepzo-load.jmx", users: 50, rampUp: 60, duration: 180 },
  load100: { plan: "prepzo-stress.jmx", users: 100, rampUp: 60, duration: 180 },
};

const stageName = process.argv[2] || "smoke";
const stage = STAGES[stageName];

if (!stage) {
  console.error(`Unknown JMeter stage '${stageName}'. Valid stages: ${Object.keys(STAGES).join(", ")}`);
  process.exit(1);
}

function findJMeterBin() {
  if (process.env.JMETER_HOME) {
    const candidate = path.join(
      process.env.JMETER_HOME,
      "bin",
      process.platform === "win32" ? "jmeter.bat" : "jmeter"
    );
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

async function main() {
  const jmeterBin = findJMeterBin();
  if (!jmeterBin) {
    console.error(
      [
        "Apache JMeter is not configured (JMETER_HOME not set or jmeter.bat not found).",
        "Install Apache JMeter 5.6.3 on Windows:",
        "  1. Download binary ZIP from https://jmeter.apache.org/download_jmeter.cgi",
        "  2. Extract to C:\\tools\\apache-jmeter-5.6.3",
        "  3. Set $env:JMETER_HOME = 'C:\\tools\\apache-jmeter-5.6.3'",
        "  4. Re-run: node tests/jmeter/run-jmeter.mjs " + stageName,
      ].join("\n")
    );
    process.exit(1);
  }

  const baseUrl = (process.env.TEST_API_BASE_URL || "http://localhost:5000/api").replace(/\/+$/, "");
  const parsedUrl = new URL(baseUrl);

  // Fail-fast backend health check
  const health = await fetch(`${baseUrl}/health`).catch(() => null);
  if (!health || !health.ok) {
    console.error(`Backend health check failed at ${baseUrl}/health. Start AI_Coach_Backend first.`);
    process.exit(1);
  }

  const outDir = path.join(rootDir, "reports", "jmeter", stageName);
  const jtlPath = path.join(outDir, "results.jtl");
  const dashDir = path.join(outDir, "dashboard");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const planPath = path.join(rootDir, "tests", "jmeter", stage.plan);
  const args = [
    "-n",
    "-t", planPath,
    "-l", jtlPath,
    "-e", "-o", dashDir,
    `-Jhost=${parsedUrl.hostname}`,
    `-Jport=${parsedUrl.port || (parsedUrl.protocol === "https:" ? "443" : "80")}`,
    `-Jprotocol=${parsedUrl.protocol.replace(":", "")}`,
    `-Jusers=${stage.users}`,
    `-JrampUp=${stage.rampUp}`,
    `-Jduration=${stage.duration}`,
  ];

  if (stageName === "smoke") {
    const email = process.env.TEST_USER_EMAIL || process.env.LHCI_TEST_EMAIL || "";
    const password = process.env.TEST_USER_PASSWORD || process.env.LHCI_TEST_PASSWORD || "";
    if (!email || !password) {
      console.error("Set TEST_USER_EMAIL and TEST_USER_PASSWORD (or LHCI_TEST_*) before running smoke test.");
      process.exit(1);
    }
    args.push(`-JtestEmail=${email}`, `-JtestPassword=${password}`);
  }

  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(jmeterBin, args, { cwd: rootDir, stdio: "inherit", shell: false });
    child.on("error", reject);
    child.on("close", resolve);
  });

  process.exit(exitCode ?? 1);
}

main().catch((err) => {
  console.error("JMeter runner failed:", err.message);
  process.exit(1);
});
