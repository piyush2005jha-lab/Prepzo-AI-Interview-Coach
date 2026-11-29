import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { apiRequest, ApiError } from "../src/services/api.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("Frontend apiRequest service", () => {
  it("attaches Bearer token and JSON Content-Type for POST body", async () => {
    let captured = null;
    globalThis.fetch = async (url, opts) => {
      captured = { url, opts };
      return new Response(JSON.stringify({ success: true, ok: 1 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const data = await apiRequest("/auth/login", {
      method: "POST",
      token: "jwt-123",
      body: { email: "a@b.com" },
    });

    assert.equal(data.success, true);
    assert.equal(captured.url, "http://localhost:5000/api/auth/login");
    assert.equal(captured.opts.headers.Authorization, "Bearer jwt-123");
    assert.equal(captured.opts.headers["Content-Type"], "application/json");
  });

  it("deduplicates concurrent identical GET requests for the same token", async () => {
    let fetchCount = 0;
    globalThis.fetch = async () => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 20));
      return new Response(JSON.stringify({ success: true, count: fetchCount }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const [a, b] = await Promise.all([
      apiRequest("/analytics/overview", { token: "user-A" }),
      apiRequest("/analytics/overview", { token: "user-A" }),
    ]);

    assert.equal(fetchCount, 1);
    assert.deepEqual(a, b);
  });

  it("isolates concurrent GET requests across different user tokens", async () => {
    let fetchCount = 0;
    globalThis.fetch = async (url, opts) => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 15));
      return new Response(
        JSON.stringify({ auth: opts.headers.Authorization }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const [a, b] = await Promise.all([
      apiRequest("/users/me", { token: "token-user-1" }),
      apiRequest("/users/me", { token: "token-user-2" }),
    ]);

    assert.equal(fetchCount, 2);
    assert.equal(a.auth, "Bearer token-user-1");
    assert.equal(b.auth, "Bearer token-user-2");
  });

  it("throws ApiError with status on non-OK HTTP responses", async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: "Invalid credentials" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });

    await assert.rejects(
      () => apiRequest("/auth/me", { token: "bad" }),
      (err) => err instanceof ApiError && err.status === 401 && err.message === "Invalid credentials"
    );
  });

  it("throws 408 ApiError when request exceeds timeoutMs", async () => {
    globalThis.fetch = async (url, opts) =>
      new Promise((_, reject) => {
        opts.signal.addEventListener("abort", () => {
          const e = new Error("Aborted");
          e.name = "AbortError";
          reject(e);
        });
      });

    await assert.rejects(
      () => apiRequest("/dashboard/summary", { timeoutMs: 25 }),
      (err) => err instanceof ApiError && err.status === 408
    );
  });
});
