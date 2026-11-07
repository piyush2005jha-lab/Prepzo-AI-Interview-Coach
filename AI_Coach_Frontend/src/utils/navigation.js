/**
 * Centralized navigation and route protection utilities for Prepzo.
 */

/**
 * Checks whether the current client holds an active authentication session.
 */
export function isUserAuthenticated() {
  try {
    const token = localStorage.getItem("token");
    const isLoggedIn = localStorage.getItem("isLoggedIn");
    return Boolean(token && isLoggedIn === "true");
  } catch {
    return false;
  }
}

/**
 * Validates a redirect URL to prevent open redirect vulnerabilities.
 * Ensures the target is a relative internal path starting with a single '/'
 * and does not contain protocol schemes, double slashes, or backslashes.
 */
export function getSafeRedirectTarget(target, fallback = "/interview/setup") {
  if (!target || typeof target !== "string") {
    return fallback;
  }

  const trimmed = target.trim();

  // Must begin with a single slash and must NOT start with '//' or '/\'
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes(":") ||
    trimmed.includes("\r") ||
    trimmed.includes("\n")
  ) {
    return fallback;
  }

  return trimmed;
}

/**
 * Extracts and validates the intended return destination from location state or query params.
 */
export function getIntendedDestination(location, fallback = "/interview/setup") {
  try {
    // 1. Check React Router location state
    const stateTarget =
      location?.state?.from?.pathname ||
      (typeof location?.state?.from === "string" ? location.state.from : null);

    if (stateTarget) {
      return getSafeRedirectTarget(stateTarget, fallback);
    }

    // 2. Check query parameter '?redirect=...'
    if (location?.search) {
      const searchParams = new URLSearchParams(location.search);
      const redirectParam = searchParams.get("redirect");
      if (redirectParam) {
        return getSafeRedirectTarget(decodeURIComponent(redirectParam), fallback);
      }
    }
  } catch {
    // Fallback on error
  }

  return fallback;
}

/**
 * Centralized navigation handler for all "Start Free Session" actions across Prepzo.
 *
 * Rules:
 * - Unauthenticated user: navigate to /login, with return destination set to /interview/setup.
 * - Authenticated user: navigate directly to /interview/setup.
 *
 * Never navigates directly to an active interview session.
 */
export function navigateToStartSession(navigate, isAuthenticated) {
  const authenticated = typeof isAuthenticated === "boolean" ? isAuthenticated : isUserAuthenticated();

  if (authenticated) {
    navigate("/interview/setup");
  } else {
    navigate("/login", {
      state: { from: { pathname: "/interview/setup" } },
    });
  }
}
