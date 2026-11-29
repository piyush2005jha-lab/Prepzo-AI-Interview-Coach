const LOCALHOST_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i;

const DEFAULT_DEV_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Normalizes an origin string to strict `scheme://host[:port]` form.
 * Returns null for invalid URLs or wildcard patterns.
 */
export function normalizeOrigin(rawOrigin, { assumeHttps = false } = {}) {
  if (!rawOrigin || typeof rawOrigin !== "string") {
    return null;
  }

  const trimmed = rawOrigin.trim();
  if (!trimmed || trimmed === "*" || trimmed.includes("*")) {
    return null;
  }

  const candidate =
    assumeHttps && !/^https?:\/\//i.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function parseOriginList(rawValue) {
  if (!rawValue || typeof rawValue !== "string") {
    return [];
  }

  return rawValue
    .split(",")
    .map((entry) => normalizeOrigin(entry))
    .filter(Boolean);
}

/**
 * Builds a project-scoped regex for Vercel preview deployments, e.g.
 * `https://<project>.vercel.app` and `https://<project>-<slug>.vercel.app`.
 * Never matches arbitrary third-party `*.vercel.app` origins.
 */
function buildVercelPreviewRegex(projectName) {
  const sanitized = String(projectName || "")
    .trim()
    .toLowerCase();

  if (!sanitized || !/^[a-z0-9-]+$/.test(sanitized)) {
    return null;
  }

  return new RegExp(
    `^https:\\/\\/${escapeRegex(sanitized)}(?:-[a-z0-9-]+)?\\.vercel\\.app$`,
    "i"
  );
}

export function buildCorsConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || "development";
  const isProduction = nodeEnv === "production";

  const allowedOriginsSet = new Set();

  // Primary frontend URL(s) and explicit CORS allowlist environment variables.
  for (const origin of [
    ...parseOriginList(env.FRONTEND_URL),
    ...parseOriginList(env.CORS_ALLOWED_ORIGINS),
    ...parseOriginList(env.ALLOWED_ORIGINS),
  ]) {
    allowedOriginsSet.add(origin);
  }

  // Support Vercel deployment URL when provided by Vercel runtime or env.
  const vercelOrigin = normalizeOrigin(env.VERCEL_URL, { assumeHttps: true });
  if (vercelOrigin) {
    allowedOriginsSet.add(vercelOrigin);
  }

  // In non-production, include standard Vite dev/preview origins by default.
  if (!isProduction) {
    for (const devOrigin of DEFAULT_DEV_ORIGINS) {
      allowedOriginsSet.add(devOrigin);
    }
  }

  const vercelPreviewRegex = buildVercelPreviewRegex(env.CORS_VERCEL_PROJECT);
  const allowedOrigins = Array.from(allowedOriginsSet);

  function isOriginAllowed(origin) {
    // Allow requests without an Origin header (health checks, curl, server-to-server).
    if (!origin) {
      return true;
    }

    const normalized = normalizeOrigin(origin);
    if (!normalized) {
      return false;
    }

    if (allowedOriginsSet.has(normalized)) {
      return true;
    }

    // Allow local loopback dev servers (e.g., Vite auto-incremented ports) only outside production.
    if (!isProduction && LOCALHOST_ORIGIN_REGEX.test(normalized)) {
      return true;
    }

    // Allow scoped Vercel preview URLs only when CORS_VERCEL_PROJECT is explicitly configured.
    if (vercelPreviewRegex && vercelPreviewRegex.test(normalized)) {
      return true;
    }

    return false;
  }

  const corsOptions = {
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }

      const corsError = new Error(`Origin ${origin} is not allowed by CORS`);
      corsError.statusCode = 403;
      console.warn(`[CORS] Blocked request from unauthorized origin: ${origin}`);
      return callback(corsError);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Accept",
      "X-Requested-With",
    ],
    exposedHeaders: ["Content-Disposition"],
    optionsSuccessStatus: 204,
    maxAge: 86400,
  };

  return {
    allowedOrigins,
    isOriginAllowed,
    corsOptions,
    allowLocalhostInDev: !isProduction,
    vercelProject: env.CORS_VERCEL_PROJECT?.trim() || null,
  };
}
