import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  isUserAuthenticated,
  getSafeRedirectTarget,
  getIntendedDestination,
  navigateToStartSession,
} from "../src/utils/navigation.js";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

beforeEach(() => {
  store.clear();
});

describe("Frontend navigation & open-redirect protection", () => {
  it("detects authentication state from localStorage", () => {
    assert.equal(isUserAuthenticated(), false);
    localStorage.setItem("token", "jwt-abc");
    assert.equal(isUserAuthenticated(), false);
    localStorage.setItem("isLoggedIn", "true");
    assert.equal(isUserAuthenticated(), true);
  });

  it("blocks open-redirect payloads and allows safe relative paths", () => {
    assert.equal(getSafeRedirectTarget("/dashboard"), "/dashboard");
    assert.equal(getSafeRedirectTarget("https://evil.com"), "/interview/setup");
    assert.equal(getSafeRedirectTarget("//evil.com"), "/interview/setup");
    assert.equal(getSafeRedirectTarget("/\\evil.com"), "/interview/setup");
    assert.equal(getSafeRedirectTarget("javascript:alert(1)"), "/interview/setup");
  });

  it("extracts intended destination from router state or query param", () => {
    assert.equal(
      getIntendedDestination({ state: { from: { pathname: "/analytics" } } }),
      "/analytics"
    );
    assert.equal(
      getIntendedDestination({ search: "?redirect=%2Fsettings" }),
      "/settings"
    );
    assert.equal(
      getIntendedDestination({ search: "?redirect=https%3A%2F%2Fevil.com" }),
      "/interview/setup"
    );
  });

  it("routes authenticated vs unauthenticated users cleanly on Start Session", () => {
    const calls = [];
    const navigate = (...args) => calls.push(args);

    navigateToStartSession(navigate, true);
    assert.deepEqual(calls[0], ["/interview/setup"]);

    navigateToStartSession(navigate, false);
    assert.deepEqual(calls[1], ["/login", { state: { from: { pathname: "/interview/setup" } } }]);
  });
});
