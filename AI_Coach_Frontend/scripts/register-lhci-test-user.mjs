/**
 * Registers a dedicated Prepzo test account for Lighthouse CI authenticated audits
 * using the real backend POST /api/auth/register endpoint.
 *
 * Reads credentials exclusively from environment variables:
 *   - LHCI_TEST_EMAIL (required)
 *   - LHCI_TEST_PASSWORD (required, minimum 8 characters)
 *   - LHCI_TEST_NAME (optional, defaults to "Prepzo Audit User")
 *   - LHCI_API_BASE_URL (optional, defaults to http://localhost:5000/api)
 *
 * Never hardcodes credentials, never logs passwords or tokens, and never bypasses auth.
 */

import { resolveApiBaseUrl, verifyAuthPreflight } from "./lhci-auth-preflight.mjs";

async function main() {
  const email = process.env.LHCI_TEST_EMAIL?.trim();
  const password = process.env.LHCI_TEST_PASSWORD;
  const name = (process.env.LHCI_TEST_NAME || "Prepzo Audit User").trim();
  const apiBase = resolveApiBaseUrl();

  if (!email || !password) {
    console.error(
      [
        "Missing LHCI_TEST_EMAIL or LHCI_TEST_PASSWORD.",
        "Set them in PowerShell using single quotes first:",
        "  $env:LHCI_TEST_EMAIL = 'lhci-audit@prepzo.local'",
        "  $env:LHCI_TEST_PASSWORD = 'YourStrongPassword123!'",
      ].join("\n")
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("LHCI_TEST_PASSWORD must be at least 8 characters long.");
    process.exit(1);
  }

  const registerRes = await fetch(`${apiBase}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ name, email, password }),
  });

  const registerData = await registerRes.json().catch(() => null);

  if (registerRes.status === 201 && registerData?.success) {
    console.log(`Registered dedicated test account (${email}) via ${apiBase}/auth/register.`);
    const verified = await verifyAuthPreflight();
    console.log(`Verified login & /auth/me for ${verified.email}. Ready for authenticated Lighthouse CI.`);
    return;
  }

  if (registerRes.status === 409) {
    console.log(`Account (${email}) already exists. Verifying configured credentials via /auth/login...`);
    const verified = await verifyAuthPreflight();
    console.log(`Existing account credentials verified for ${verified.email}. Ready for authenticated Lighthouse CI.`);
    return;
  }

  throw new Error(
    `Failed to register test account (${registerRes.status}): ${
      registerData?.message || "Unexpected backend response"
    }`
  );
}

main().catch((err) => {
  console.error(`\n${err.message}\n`);
  process.exit(1);
});
