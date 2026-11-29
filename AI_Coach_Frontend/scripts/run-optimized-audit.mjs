import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { verifyAuthPreflight } from "./lhci-auth-preflight.mjs";

const cwd = process.cwd();
const configArg = process.argv[2] || "./lighthouserc.json";
const outDirArg = process.argv[3] || "./lighthouse-reports-optimized";
const configPath = path.resolve(cwd, configArg);
const outDir = path.resolve(cwd, outDirArg);
const distIndexPath = path.resolve(cwd, "dist", "index.html");
const viteBin = path.resolve(cwd, "node_modules", "vite", "bin", "vite.js");
const lhciBin = path.resolve(cwd, "node_modules", "@lhci", "cli", "src", "cli.js");

const PREVIEW_HOST = "127.0.0.1";
const PREVIEW_PORT = 4173;
const PREVIEW_URL = `http://localhost:${PREVIEW_PORT}/`;

function assertPortAvailable(port, host) {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();
    tester.once("error", (err) => {
      if (err.code === "EADDRINUSE") {
        reject(
          new Error(
            `Port ${port} is already in use on ${host}. Stop the existing process on port ${port} before running the audit so stale builds are not audited.`
          )
        );
      } else {
        reject(err);
      }
    });
    tester.once("listening", () => {
      tester.close(() => resolve());
    });
    tester.listen(port, host);
  });
}

function waitForServer(url, expectedHtml, timeoutMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = async () => {
      try {
        const res = await fetch(url);
        if (res.ok) {
          const servedHtml = await res.text();
          // Confirm the served document matches the local dist/index.html build
          const builtScriptMatch = expectedHtml.match(/\/assets\/index-[A-Za-z0-9_-]+\.js/);
          if (builtScriptMatch && !servedHtml.includes(builtScriptMatch[0])) {
            return reject(
              new Error(
                `Server at ${url} is not serving the current dist/index.html production build (expected ${builtScriptMatch[0]}).`
              )
            );
          }
          return resolve();
        }
      } catch {
        // Server still starting
      }
      if (Date.now() - start > timeoutMs) {
        return reject(new Error(`Timed out waiting for ${url}`));
      }
      setTimeout(attempt, 350);
    };
    attempt();
  });
}

function runNodeScript(scriptPath, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      cwd,
      stdio: "inherit",
      shell: false,
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${path.basename(scriptPath)} exited with code ${code}`));
    });
  });
}

function stopProcess(child) {
  if (!child || child.exitCode !== null || child.killed) return Promise.resolve();

  return new Promise((resolve) => {
    const finish = () => resolve();
    child.once("exit", finish);

    try {
      child.kill("SIGTERM");
    } catch {
      return resolve();
    }

    const forceTimer = setTimeout(() => {
      try {
        if (child.exitCode === null) {
          child.kill("SIGKILL");
        }
      } catch {
        // Ignore cleanup errors
      }
      resolve();
    }, 3000);
    forceTimer.unref();
  });
}

async function main() {
  // 1. Validate build artifacts and CLI entrypoints exist
  if (!fs.existsSync(distIndexPath)) {
    throw new Error(
      "Production build not found (dist/index.html missing). Run 'npm run build' first."
    );
  }
  if (!fs.existsSync(configPath)) {
    throw new Error(`Lighthouse config not found: ${configPath}`);
  }
  if (!fs.existsSync(viteBin) || !fs.existsSync(lhciBin)) {
    throw new Error(
      "Required local binaries (vite / @lhci/cli) not found in node_modules. Run 'npm install'."
    );
  }

  const lhciConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const usesAuthScript = Boolean(lhciConfig?.ci?.collect?.puppeteerScript);

  // 2. Run authentication preflight BEFORE starting preview server or any Lighthouse runs
  if (usesAuthScript) {
    console.log("Running authentication preflight check before starting Lighthouse audits...");
    const authInfo = await verifyAuthPreflight();
    console.log(
      `Auth preflight PASSED for ${authInfo.email} (${authInfo.apiBase}). Proceeding with authenticated audit.`
    );
  }

  // 3. Detect port conflicts before launching vite preview
  await assertPortAvailable(PREVIEW_PORT, PREVIEW_HOST);

  // 4. Clean target output directory only after preflight & port checks succeed
  if (fs.existsSync(outDir)) {
    fs.rmSync(outDir, { recursive: true, force: true });
  }

  const expectedHtml = fs.readFileSync(distIndexPath, "utf8");

  // 5. Launch Vite preview directly via Node (shell: false -> zero DEP0190 warning)
  const preview = spawn(
    process.execPath,
    [
      viteBin,
      "preview",
      "--port",
      String(PREVIEW_PORT),
      "--strictPort",
      "--host",
      PREVIEW_HOST,
    ],
    {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
    }
  );

  preview.stderr.on("data", (d) => process.stderr.write(d));

  let previewExitedEarly = false;
  preview.once("exit", (code) => {
    if (code !== null && code !== 0) {
      previewExitedEarly = true;
    }
  });

  const handleSignal = async (signal) => {
    await stopProcess(preview);
    process.exit(signal === "SIGINT" ? 130 : 143);
  };
  process.once("SIGINT", handleSignal);
  process.once("SIGTERM", handleSignal);

  try {
    await waitForServer(PREVIEW_URL, expectedHtml);
    if (previewExitedEarly) {
      throw new Error("Vite preview server exited unexpectedly.");
    }
    console.log(
      `Production preview server verified and ready on ${PREVIEW_URL}`
    );

    await runNodeScript(lhciBin, ["autorun", `--config=${configArg}`]);
    await runNodeScript(path.resolve(cwd, "scripts", "audit-summary.mjs"), [outDirArg]);
    await runNodeScript(path.resolve(cwd, "scripts", "verify-audit.mjs"), [outDirArg]);
  } finally {
    process.removeListener("SIGINT", handleSignal);
    process.removeListener("SIGTERM", handleSignal);
    await stopProcess(preview);
  }
}

main().catch((err) => {
  console.error(`\nAudit runner failed:\n${err.message}\n`);
  process.exit(1);
});
