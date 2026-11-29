/**
 * Authentication preflight verifier for Lighthouse CI authenticated audits.
 *
 * Validates backend health, LHCI_TEST_EMAIL / LHCI_TEST_PASSWORD credentials
 * via POST /api/auth/login, and JWT validity via GET /api/auth/me BEFORE
 * launching Vite preview or any Lighthouse runs.
 *
 * Never prints passwords, JWT tokens, or secrets.
 */

import path from "node:path";

export function resolveApiBaseUrl(env = process.env) {
  return (
    env.LHCI_API_BASE_URL ||
    env.VITE_API_BASE_URL ||
    "http://localhost:5000/api"
  ).replace(/\/+$/, "");
}

export async function verifyAuthPreflight(env = process.env) {
  const email = env.LHCI_TEST_EMAIL?.trim();
  const password = env.LHCI_TEST_PASSWORD;
  const apiBase = resolveApiBaseUrl(env);

  if (!email || !password) {
    throw new Error(
      [
        "Missing LHCI_TEST_EMAIL or LHCI_TEST_PASSWORD environment variable(s).",
        "Configure a dedicated Prepzo test account in PowerShell using single quotes (prevents $ expansion):",
        "  $env:LHCI_TEST_EMAIL = 'lhci-audit@prepzo.local'",
        "  $env:LHCI_TEST_PASSWORD = 'YourStrongPassword123!'",
        "If the test account does not exist yet, register it via:",
        "  npm run audit:register-test-user",
      ].join("\n")
    );
  }

  // 1. Verify backend is reachable and connected to MongoDB
  let healthRes;
  try {
    healthRes = await fetch(`${apiBase}/health`, {
      headers: { Accept: "application/json" },
    });
  } catch {
    throw new Error(
      `Cannot reach Prepzo backend at ${apiBase}/health. Start AI_Coach_Backend before running authenticated audits.`
    );
  }

  const healthData = await healthRes.json().catch(() => null);
  if (!healthRes.ok || !healthData?.success) {
    throw new Error(
      `Prepzo backend health check failed (${healthRes.status}) at ${apiBase}/health: ${
        healthData?.message || "Database connection may be unavailable"
      }`
    );
  }

  // 2. Authenticate with the exact same endpoint and payload as Login.jsx
  const loginRes = await fetch(`${apiBase}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  const loginData = await loginRes.json().catch(() => null);

  if (loginRes.status === 429) {
    throw new Error(
      "Backend rate limit reached on POST /api/auth/login (429). Wait for the rate-limit window or restart the local backend."
    );
  }

  if (!loginRes.ok || !loginData?.success || !loginData?.token || !loginData?.user) {
    const reason = loginData?.message || `HTTP ${loginRes.status}`;
    const diagnostics = [
      `Authentication preflight failed (${loginRes.status}): ${reason}`,
      `Checked backend: ${apiBase}/auth/login (email: ${email})`,
    ];

    if (loginRes.status === 401) {
      diagnostics.push(
        "Common causes:",
        "  1. The test account is not registered in the active MongoDB database yet -> run: npm run audit:register-test-user",
        "  2. The account was created via Google OAuth (Google-only accounts have a random password and cannot use email/password login) -> register a dedicated local test account instead.",
        "  3. Password mismatch or PowerShell expanded a '$' inside double quotes -> always wrap passwords in single quotes: $env:LHCI_TEST_PASSWORD = 'YourPassword!'"
      );
    }

    throw new Error(diagnostics.join("\n"));
  }

  // 3. Verify JWT against GET /api/auth/me (exact same check ProtectedRoute uses)
  const meRes = await fetch(`${apiBase}/auth/me`, {
    headers: {
      Authorization: `Bearer ${loginData.token}`,
      Accept: "application/json",
    },
  });

  const meData = await meRes.json().catch(() => null);
  if (!meRes.ok || !meData?.success || !meData?.user) {
    throw new Error(
      `Session verification failed at ${apiBase}/auth/me (${meRes.status}): ${
        meData?.message || "ProtectedRoute would reject this token"
      }`
    );
  }

  return {
    apiBase,
    email: meData.user.email || email,
    userId: meData.user.id || meData.user._id || "verified",
  };
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(
      decodeURIComponent(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, "$1")
    );

if (isCli) {
  verifyAuthPreflight()
    .then((info) => {
      console.log(
        `Auth preflight PASSED for ${info.email} against ${info.apiBase} (/auth/login + /auth/me verified).`
      );
    })
    .catch((err) => {
      console.error(`\n${err.message}\n`);
      process.exit(1);
    });
}
