import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import express from "express";
import cors from "cors";
import { buildCorsConfig, normalizeOrigin } from "../src/config/cors.js";
import errorMiddleware from "../src/middleware/error.middleware.js";

function inject(app, { method = "GET", url = "/api/ping", headers = {} }) {
  return new Promise((resolve, reject) => {
    const reqHeaders = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
    );
    const req = Object.assign(new EventEmitter(), {
      method,
      url,
      originalUrl: url,
      headers: reqHeaders,
      httpVersion: "1.1",
      httpVersionMajor: 1,
      httpVersionMinor: 1,
      socket: { remoteAddress: "127.0.0.1" },
      connection: { remoteAddress: "127.0.0.1" },
      resume() {},
      pause() {},
    });
    const resHeaders = {};
    const chunks = [];
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200,
      headersSent: false,
      locals: {},
      setHeader(k, v) { resHeaders[k.toLowerCase()] = v; },
      getHeader(k) { return resHeaders[k.toLowerCase()]; },
      removeHeader(k) { delete resHeaders[k.toLowerCase()]; },
      hasHeader(k) { return k.toLowerCase() in resHeaders; },
      getHeaders() { return { ...resHeaders }; },
      writeHead(code, hdrs = {}) {
        this.statusCode = code;
        for (const [k, v] of Object.entries(hdrs)) this.setHeader(k, v);
        this.headersSent = true;
        return this;
      },
      write(chunk) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        return true;
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        this.headersSent = true;
        const raw = Buffer.concat(chunks).toString("utf8");
        let body = null;
        try { body = raw ? JSON.parse(raw) : null; } catch {}
        this.emit("finish");
        resolve({ status: this.statusCode, headers: resHeaders, body });
      },
    });
    app.handle(req, res, (err) => (err ? reject(err) : undefined));
  });
}

describe("CORS configuration & Express 5 preflight security", () => {
  it("normalizes valid origins and rejects wildcards or non-HTTP schemes", () => {
    assert.equal(normalizeOrigin("HTTP://Localhost:5173/"), "http://localhost:5173");
    assert.equal(normalizeOrigin("https://prepzo.ai/dashboard"), "https://prepzo.ai");
    assert.equal(normalizeOrigin("*"), null);
    assert.equal(normalizeOrigin("https://*.vercel.app"), null);
    assert.equal(normalizeOrigin("ftp://example.com"), null);
  });

  it("allows Vite dev/preview origins in development while blocking external origins", () => {
    const cfg = buildCorsConfig({ NODE_ENV: "development", FRONTEND_URL: "http://localhost:5173" });
    assert.equal(cfg.isOriginAllowed(undefined), true);
    assert.equal(cfg.isOriginAllowed("http://localhost:5173"), true);
    assert.equal(cfg.isOriginAllowed("http://localhost:5174"), true);
    assert.equal(cfg.isOriginAllowed("http://127.0.0.1:4173"), true);
    assert.equal(cfg.isOriginAllowed("https://attacker.example"), false);
  });

  it("enforces strict allowlist and project-scoped Vercel previews in production", () => {
    const cfg = buildCorsConfig({
      NODE_ENV: "production",
      FRONTEND_URL: "https://prepzo.ai/",
      CORS_ALLOWED_ORIGINS: "https://app.prepzo.ai, *",
      VERCEL_URL: "prepzo-live.vercel.app",
      CORS_VERCEL_PROJECT: "prepzo-web",
    });
    assert.equal(cfg.isOriginAllowed("https://prepzo.ai"), true);
    assert.equal(cfg.isOriginAllowed("https://app.prepzo.ai"), true);
    assert.equal(cfg.isOriginAllowed("https://prepzo-live.vercel.app"), true);
    assert.equal(cfg.isOriginAllowed("https://prepzo-web-git-feat.vercel.app"), true);
    assert.equal(cfg.isOriginAllowed("http://localhost:5173"), false);
    assert.equal(cfg.isOriginAllowed("https://prepzo-web.evil.vercel.app"), false);
  });

  it("handles OPTIONS preflight (204) and blocks unauthorized origins with 403", async () => {
    const cfg = buildCorsConfig({ NODE_ENV: "development" });
    const app = express();
    app.use(cors(cfg.corsOptions));
    app.options("/{*splat}", cors(cfg.corsOptions));
    app.get("/api/ping", (req, res) => res.json({ ok: true }));
    app.use(errorMiddleware);

    const preflight = await inject(app, {
      method: "OPTIONS",
      url: "/api/ping",
      headers: {
        Origin: "http://localhost:5174",
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization",
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers["access-control-allow-origin"], "http://localhost:5174");
    assert.equal(preflight.headers["access-control-allow-credentials"], "true");

    const blocked = await inject(app, {
      method: "GET",
      url: "/api/ping",
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.headers["access-control-allow-origin"], undefined);
    assert.equal(blocked.body?.success, false);
  });
});
