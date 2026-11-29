/**
 * Lighthouse CI Puppeteer authentication setup script for Prepzo.
 *
 * Authenticates against the real Prepzo backend using environment variables:
 *   - LHCI_TEST_EMAIL
 *   - LHCI_TEST_PASSWORD
 *   - LHCI_API_BASE_URL (defaults to http://localhost:5000/api)
 *
 * Uses the exact same POST /api/auth/login + GET /api/auth/me contract and
 * localStorage keys (token, isLoggedIn, user) as src/pages/login/Login.jsx
 * and src/App.jsx ProtectedRoute. Never hardcodes credentials or bypasses auth.
 */

let cachedSession = null;

async function fetchAuthSession() {
  if (cachedSession) return cachedSession;

  const email = process.env.LHCI_TEST_EMAIL?.trim();
  const password = process.env.LHCI_TEST_PASSWORD;
  const apiBase = (
    process.env.LHCI_API_BASE_URL ||
    process.env.VITE_API_BASE_URL ||
    "http://localhost:5000/api"
  ).replace(/\/+$/, "");

  if (!email || !password) {
    throw new Error(
      "Missing LHCI_TEST_EMAIL or LHCI_TEST_PASSWORD environment variables. " +
        "Run 'npm run audit:preflight' to verify credentials before auditing."
    );
  }

  const loginRes = await fetch(`${apiBase}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const loginData = await loginRes.json().catch(() => null);
  if (!loginRes.ok || !loginData?.success || !loginData?.token || !loginData?.user) {
    throw new Error(
      `Lighthouse auth login failed (${loginRes.status}) for ${email} at ${apiBase}/auth/login: ${
        loginData?.message || "Invalid credentials or backend unavailable"
      }`
    );
  }

  // Verify the session token against /auth/me (identical to ProtectedRoute)
  const meRes = await fetch(`${apiBase}/auth/me`, {
    headers: {
      Authorization: `Bearer ${loginData.token}`,
      Accept: "application/json",
    },
  });
  const meData = await meRes.json().catch(() => null);
  if (!meRes.ok || !meData?.success || !meData?.user) {
    throw new Error(
      `Lighthouse auth session verification (/auth/me) failed (${meRes.status}).`
    );
  }

  cachedSession = {
    token: loginData.token,
    user: meData.user,
  };
  return cachedSession;
}

const PUBLIC_PATHS = new Set([
  "/",
  "/login",
  "/register",
  "/signup",
  "/forgot-password",
]);

module.exports = async (browser, context) => {
  const targetUrl = new URL(context.url);
  const origin = targetUrl.origin;
  const isPublicRoute = PUBLIC_PATHS.has(targetUrl.pathname);

  const page = await browser.newPage();
  try {
    await page.goto(`${origin}/`, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    if (isPublicRoute) {
      await page.evaluate(() => {
        localStorage.removeItem("token");
        localStorage.removeItem("isLoggedIn");
        localStorage.removeItem("user");
      });
    } else {
      const session = await fetchAuthSession();
      await page.evaluate(
        ({ token, user }) => {
          localStorage.setItem("token", token);
          localStorage.setItem("isLoggedIn", "true");
          localStorage.setItem("user", JSON.stringify(user));
        },
        session
      );
    }
  } finally {
    await page.close();
  }
};
