/**
 * RESOURCE 4 — BACKEND ENGINEERING ESSENTIALS
 * Complete 9-Chapter Node.js, Express, REST API, SQL, MongoDB, Redis & Security Library
 */

export const backendResource = {
  id: 4,
  slug: "backend-engineering-essentials",
  category: "Backend",
  type: "GUIDE",
  title: "Backend Engineering Essentials",
  description:
    "Review APIs, authentication, databases and backend architecture before your next mock.",
  topics: "Node.js · APIs · MongoDB",
  level: "INTERMEDIATE",
  time: "28 min",
  estimatedHours: "15 hrs full mastery",
  icon: "DB",
  tags: [
    "Backend",
    "Node.js",
    "libuv",
    "Event Loop",
    "Express.js",
    "Middleware",
    "REST API",
    "Pagination",
    "Rate Limiting",
    "JWT",
    "Refresh Tokens",
    "RBAC",
    "bcrypt",
    "OWASP",
    "SQL",
    "ACID",
    "Isolation Levels",
    "MongoDB",
    "Aggregation Pipeline",
    "Indexing",
    "Redis",
    "Distributed Locks",
    "Docker",
    "CI/CD",
  ],
  externalReferences: [
    {
      title: "Node.js Official Documentation — Event Loop, Timers & nextTick",
      url: "https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick",
      source: "Node.js Documentation",
    },
    {
      title: "MongoDB Manual — Indexes & Aggregation Pipeline",
      url: "https://www.mongodb.com/docs/manual/indexes/",
      source: "MongoDB Documentation",
    },
    {
      title: "OWASP API Security Top 10",
      url: "https://owasp.org/API-Security/",
      source: "OWASP",
    },
  ],
  chapters: [
    {
      chapterId: "be-ch-1",
      number: 1,
      title: "Chapter 1 — Backend Fundamentals",
      estimatedMinutes: 35,
      summary:
        "Master client-server architecture, the HTTP request-response lifecycle, V8 & libuv runtime internals, non-blocking I/O, and the 6 phases of the Node.js Event Loop.",
      revisionSummary: [
        "Node.js executes JavaScript on a single V8 main thread while offloading network I/O to OS kernel epoll/kqueue/IOCP and file/DNS/crypto work to the libuv worker thread pool (default 4 threads).",
        "Never run CPU-bound synchronous work (large regex, synchronous `pbkdf2Sync`, huge JSON loops) on the main thread; offload to `worker_threads` or a queue.",
      ],
      topics: [
        {
          topicId: "be-ch1-t1",
          title:
            "Client-Server Architecture, Request Lifecycle, Node.js Runtime & Event Loop",
          definition:
            "A backend server accepts network connections, authenticates requests, executes domain business logic, coordinates persistence, and returns structured responses.",
          intuition:
            "Traditional thread-per-request servers allocate ~1MB stack per OS thread and spend CPU cycles context-switching under 10,000 concurrent idle sockets. Node.js multiplexes thousands of concurrent I/O connections on a single event loop with minimal memory overhead.",
          explanation:
            "Node.js Event Loop Phases: (1) Timers (`setTimeout`/`setInterval`), (2) Pending Callbacks, (3) Idle/Prepare, (4) Poll (retrieves new I/O events and executes I/O callbacks), (5) Check (`setImmediate`), (6) Close Callbacks. Between every phase transition, Node drains `process.nextTick` and Promise microtask queues.",
          codeLanguage: "javascript",
          codeExample: `import http from "node:http";

// Graceful HTTP Server with Timeouts & SIGTERM Draining
const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, uptime: process.uptime() }));
  }
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not Found" }));
});

server.headersTimeout = 15_000;
server.requestTimeout = 30_000;`,
          timeComplexity: "O(1) event registration on epoll/kqueue",
          spaceComplexity: "Single V8 heap + libuv thread pool",
          commonMistakes: [
            "Using `fs.readFileSync` or `crypto.pbkdf2Sync` inside an HTTP route handler, which blocks every other concurrent user's request until it finishes.",
          ],
          interviewQuestions: [
            {
              question:
                "What is the difference between `process.nextTick()` and `setImmediate()` in Node.js?",
              answer:
                "`process.nextTick()` executes immediately after the current operation completes, BEFORE the Event Loop moves to the next phase (and can starve I/O if called recursively). `setImmediate()` schedules the callback to run in the Check phase of the current/next Event Loop iteration after the Poll phase.",
            },
          ],
          practiceProblems: [
            {
              title: "Node.js Official Guide — Don't Block the Event Loop",
              difficulty: "Medium",
              url: "https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop",
              platform: "Node.js Docs",
            },
          ],
        },
      ],
    },
    {
      chapterId: "be-ch-2",
      number: 2,
      title: "Chapter 2 — Express.js",
      estimatedMinutes: 35,
      summary:
        "Master Express routing, middleware pipelines, controller/service separation, centralized 4-argument error handling, request schema validation, and scalable project structure.",
      revisionSummary: [
        "Express error-handling middleware MUST declare all 4 parameters `(err, req, res, next)` or Express will treat it as normal middleware and skip it on errors.",
        "Keep controllers thin (parse HTTP req -> call service -> send HTTP res) and place business logic in testable services.",
      ],
      topics: [
        {
          topicId: "be-ch2-t1",
          title:
            "Routing, Middleware Pipeline, Controllers, Centralized Error Handling & Validation",
          definition:
            "Express.js models HTTP handling as a sequential pipeline of middleware functions `(req, res, next)` that can inspect, validate, short-circuit, or forward requests.",
          intuition:
            "Cross-cutting concerns (CORS, body size limits, JWT auth, rate limiting, structured logging, error formatting) belong in reusable middleware so controllers focus purely on domain orchestration.",
          explanation:
            "Wrap async route handlers in an `asyncHandler(fn)` helper (`(req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)`) so rejected promises always reach the centralized error middleware instead of crashing or hanging.",
          codeLanguage: "javascript",
          codeExample: `// Async wrapper + Centralized Error Middleware Pattern
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export function errorMiddleware(err, req, res, _next) {
  const statusCode = Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const message =
    statusCode === 500 && process.env.NODE_ENV === "production"
      ? "Internal server error"
      : err.message || "Unexpected error";

  res.status(statusCode).json({
    success: false,
    message,
  });
}`,
          timeComplexity: "O(M) middleware chain traversal",
          spaceComplexity: "O(1) per-request context",
          commonMistakes: [
            "Calling `next()` after `res.status(400).json(...)` without `return`, causing `ERR_HTTP_HEADERS_SENT` when execution continues.",
          ],
          interviewQuestions: [
            {
              question:
                "Why must an Express error middleware define 4 arguments `(err, req, res, next)` even if `next` is not used?",
              answer:
                "Express inspects `fn.length` (the number of declared function parameters). Only functions with `fn.length === 4` are registered as error-handling middleware invoked when `next(err)` is called.",
            },
          ],
          practiceProblems: [
            {
              title: "Express.js Official Error Handling Guide",
              difficulty: "Easy",
              url: "https://expressjs.com/en/guide/error-handling.html",
              platform: "Express Docs",
            },
          ],
        },
      ],
    },
    {
      chapterId: "be-ch-3",
      number: 3,
      title: "Chapter 3 — REST API Engineering",
      estimatedMinutes: 35,
      summary:
        "Master HTTP methods, semantic status codes, REST constraints, URI/header versioning, cursor vs offset pagination, filtering/sorting validation, and rate limiting.",
      revisionSummary: [
        "Always whitelist allowed `sort` fields (`['completedAt', 'score']`) and cap `limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20))` so clients cannot request `limit=10000000`.",
      ],
      topics: [
        {
          topicId: "be-ch3-t1",
          title:
            "HTTP Methods, Status Codes, REST Principles, Versioning, Pagination & Filtering",
          definition:
            "RESTful APIs expose resource nouns (`/api/v1/interviews`) manipulated through standard HTTP verbs (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) with stateless representations.",
          intuition:
            "`PUT` replaces an entire resource representation idempotently; `PATCH` applies a partial update to specific fields.",
          explanation:
            "Status codes: `200 OK`, `201 Created`, `204 No Content`, `400 Bad Request` (validation error), `401 Unauthorized` (missing/invalid credentials), `403 Forbidden` (authenticated but insufficient permissions), `404 Not Found`, `409 Conflict` (duplicate email/state conflict), `422 Unprocessable Entity`, `429 Too Many Requests`.",
          codeLanguage: "javascript",
          codeExample: `// Safe Pagination & Filter Sanitizer
export function parsePaginationAndSort(query = {}, allowedSortFields = ["createdAt"]) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const rawSort = String(query.sortBy || allowedSortFields[0]);
  const sortField = allowedSortFields.includes(rawSort) ? rawSort : allowedSortFields[0];
  const sortOrder = String(query.order || "desc").toLowerCase() === "asc" ? 1 : -1;

  return { page, limit, skip, sort: { [sortField]: sortOrder } };
}`,
          timeComplexity: "O(log N + limit) with indexed sort",
          spaceComplexity: "Bounded by max limit (<= 50 records)",
          commonMistakes: [
            "Passing `req.query` directly into `Model.find(req.query)` in Mongoose without sanitizing, enabling NoSQL operator injection like `?userId[$ne]=null`.",
          ],
          interviewQuestions: [
            {
              question:
                "What is the exact difference between HTTP `401 Unauthorized` and `403 Forbidden`?",
              answer:
                "`401 Unauthorized` means the request lacks valid authentication credentials (who are you?). `403 Forbidden` means the server authenticated the user's identity, but that user does not have permission to access the target resource (e.g., User A trying to read User B's private report).",
            },
          ],
          practiceProblems: [
            {
              title: "MDN HTTP Response Status Codes Reference",
              difficulty: "Easy",
              url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Status",
              platform: "MDN",
            },
          ],
        },
      ],
    },
    {
      chapterId: "be-ch-4",
      number: 4,
      title: "Chapter 4 — Authentication and Security",
      estimatedMinutes: 45,
      summary:
        "Master authentication vs authorization, salted password hashing (`bcrypt`/`Argon2`), JWT & refresh token rotation, RBAC, CORS, CSRF, XSS, and SQL/NoSQL injection defense.",
      revisionSummary: [
        "Never hash passwords with fast hashes like MD5 or SHA-256; use adaptive slow password hashes (`Argon2id` or `bcrypt` with cost factor >= 10) with per-password cryptographic salt.",
        "Always scope database queries by the authenticated `req.user.userId` extracted from the verified JWT, never from an untrusted `req.body.userId`.",
      ],
      topics: [
        {
          topicId: "be-ch4-t1",
          title:
            "Password Hashing, JWT & Refresh Tokens, RBAC, CORS, CSRF, XSS & Injection Defense",
          definition:
            "Application security protects confidentiality, integrity, and availability through defense-in-depth authentication, authorization, and input parameterization.",
          intuition:
            "A JWT is signed (tamper-evident via HMAC-SHA256 or RS256), NOT encrypted: anyone can Base64Url-decode its payload. Never put passwords, API keys, or sensitive PII inside a JWT payload.",
          explanation:
            "1. SQL/NoSQL Injection: Always use parameterized prepared statements (`SELECT * FROM users WHERE email = $1`) in SQL and cast/validate primitives in MongoDB.\n2. Broken Object Level Authorization (BOLA / IDOR — OWASP API #1): Always verify `String(resource.userId) === String(req.user.userId)` before returning or mutating a record.",
          codeLanguage: "javascript",
          codeExample: `import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

export async function hashPassword(plainText) {
  const saltRounds = 12;
  return bcrypt.hash(plainText, saltRounds);
}

export function verifyBearerToken(authHeader, secret) {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw Object.assign(new Error("Authentication required"), { statusCode: 401 });
  }
  const token = authHeader.slice(7).trim();
  return jwt.verify(token, secret, { algorithms: ["HS256"] });
}`,
          timeComplexity: "Intentionally ~100-250ms for bcrypt(12) to thwart brute-force GPU cracking",
          spaceComplexity: "O(1) stateless JWT verification",
          commonMistakes: [
            "Using `jwt.decode(token)` (which does NOT verify the cryptographic signature!) instead of `jwt.verify(token, process.env.JWT_SECRET)`.",
          ],
          interviewQuestions: [
            {
              question:
                "How do you revoke a compromised user session when using stateless JWTs?",
              answer:
                "Keep access token TTL short (5–15 minutes) and pair it with a rotating Refresh Token stored in Redis/DB (or maintain a short-TTL Redis blocklist of revoked `jti` token IDs / a `tokenVersion` counter on the User record).",
            },
          ],
          practiceProblems: [
            {
              title: "OWASP Password Storage Cheat Sheet",
              difficulty: "Medium",
              url: "https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html",
              platform: "OWASP",
            },
          ],
        },
      ],
    },
    {
      chapterId: "be-ch-5",
      number: 5,
      title: "Chapter 5 — SQL and Databases",
      estimatedMinutes: 45,
      summary:
        "Master relational schema design, INNER/LEFT/SELF joins, B+ Tree & covering indexes, ACID transactions, MVCC isolation levels, and `EXPLAIN ANALYZE` query optimization.",
      revisionSummary: [
        "Isolation levels from weakest to strongest: Read Uncommitted -> Read Committed (PostgreSQL default) -> Repeatable Read (MySQL InnoDB default) -> Serializable.",
        "Solve the N+1 query problem by replacing N loop queries with a single `JOIN` or `WHERE id = ANY($1)` batch query.",
      ],
      topics: [
        {
          topicId: "be-ch5-t1",
          title:
            "Joins, Indexes, ACID Transactions, Isolation Levels & Query Optimization",
          definition:
            "Relational databases enforce referential integrity and ACID (Atomicity, Consistency, Isolation, Durability) guarantees using Write-Ahead Logging (WAL) and Multi-Version Concurrency Control (MVCC).",
          intuition:
            "In MVCC, readers do not block writers and writers do not block readers because each transaction sees a consistent snapshot of committed row versions.",
          explanation:
            "Concurrency anomalies: Dirty Read (reading uncommitted data from another transaction), Non-Repeatable Read (re-reading a row in the same transaction sees a modified value after another transaction commits), Phantom Read (re-running a range query sees newly inserted rows), Lost Update (two transactions read and overwrite the same balance without `SELECT ... FOR UPDATE` or optimistic version check).",
          codeLanguage: "sql",
          codeExample: `-- Atomic Wallet Transfer preventing Deadlocks (Lock accounts in ascending ID order!)
BEGIN;

SELECT id, balance_cents
FROM accounts
WHERE id IN ($1, $2)
ORDER BY id ASC
FOR UPDATE;

UPDATE accounts SET balance_cents = balance_cents - $3 WHERE id = $1 AND balance_cents >= $3;
UPDATE accounts SET balance_cents = balance_cents + $3 WHERE id = $2;

COMMIT;`,
          timeComplexity: "O(log N) indexed PK lock acquisition",
          spaceComplexity: "WAL log entry per transaction",
          commonMistakes: [
            "Locking Account A then Account B in one transaction while another concurrent transaction locks Account B then Account A, causing a classic AB-BA database deadlock.",
          ],
          interviewQuestions: [
            {
              question:
                "Why does wrapping an indexed column in a function (`WHERE LOWER(email) = 'a@b.com'`) prevent a standard B-Tree index on `email` from being used?",
              answer:
                "The B-Tree is sorted by the raw `email` values, not by `LOWER(email)`. To use an index, create a functional expression index `CREATE INDEX idx_users_lower_email ON users (LOWER(email));` or use `CITEXT`.",
            },
          ],
          practiceProblems: [
            {
              title: "Combine Two Tables (SQL LEFT JOIN)",
              difficulty: "Easy",
              url: "https://leetcode.com/problems/combine-two-tables/",
              platform: "LeetCode",
            },
            {
              title: "Second Highest Salary",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/second-highest-salary/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "be-ch-6",
      number: 6,
      title: "Chapter 6 — MongoDB",
      estimatedMinutes: 45,
      summary:
        "Master BSON documents & collections, CRUD operations, the Aggregation Pipeline (`$match`, `$group`, `$project`, `$sort`, `$lookup`), compound indexes (ESR rule), embedding vs referencing, and multi-document transactions.",
      revisionSummary: [
        "Place `$match` and `$sort` at the very beginning of a MongoDB Aggregation Pipeline so MongoDB can use a compound B-Tree index before `$unwind` or `$group`.",
        "Embed 1-to-Few bounded subdocuments that are always read together (e.g., 5–10 interview questions inside an `Interview` session); Reference 1-to-Many unbounded collections (e.g., `Interview` documents referencing `userId`).",
      ],
      topics: [
        {
          topicId: "be-ch6-t1",
          title:
            "CRUD, Aggregation Pipeline, Compound Indexes, Embedding vs Referencing & Transactions",
          definition:
            "MongoDB is a document-oriented NoSQL database storing BSON documents (16MB max per document) with rich secondary indexes and aggregation pipelines.",
          intuition:
            "In MongoDB, data that is accessed together should be stored together — provided the embedded array has a bounded growth limit so the parent document never approaches the 16MB BSON limit.",
          explanation:
            "Use `.lean()` on read-only Mongoose queries (`Interview.find(filter).lean()`) to skip instantiating heavy Mongoose Document wrappers, cutting memory and serialization time by 3–5x. Use atomic update operators (`$set`, `$inc`, `$addToSet`, `$setOnInsert`) with `upsert: true` for idempotent writes.",
          codeLanguage: "javascript",
          codeExample: `// MongoDB Aggregation Pipeline following Equality -> Sort -> Range (ESR) Index
export async function getTrackPerformanceSummary(InterviewModel, userObjectId) {
  return InterviewModel.aggregate([
    {
      $match: {
        userId: userObjectId,
        status: { $nin: ["in_progress", "incomplete"] },
        completedAt: { $exists: true, $ne: null },
      },
    },
    {
      $group: {
        _id: "$track",
        sessionsCount: { $sum: 1 },
        avgScore: { $avg: "$score" },
        bestScore: { $max: "$score" },
      },
    },
    {
      $project: {
        _id: 0,
        track: "$_id",
        sessionsCount: 1,
        avgScore: { $round: ["$avgScore", 0] },
        bestScore: 1,
      },
    },
    { $sort: { avgScore: -1 } },
  ]);
}`,
          timeComplexity: "O(K log N) using `{ userId: 1, status: 1, completedAt: -1 }` compound index",
          spaceComplexity: "O(distinct tracks) aggregation state",
          commonMistakes: [
            "Embedding an unbounded array (like millions of activity logs or comments) inside a single User document, eventually hitting the 16MB BSON document size limit.",
          ],
          interviewQuestions: [
            {
              question:
                "Why did `{ status: 'completed' }` fail to match legacy MongoDB documents where the `status` field did not exist?",
              answer:
                "In MongoDB, an equality filter `{ field: 'value' }` only matches documents where `field` exists and equals `'value'`. Documents saved before `status` was introduced had `status: undefined`, requiring `{ status: { $nin: ['in_progress', 'incomplete'] } }` or a backfill migration.",
            },
          ],
          practiceProblems: [
            {
              title: "MongoDB Official Guide — ESR (Equality, Sort, Range) Indexing Rule",
              difficulty: "Medium",
              url: "https://www.mongodb.com/docs/manual/tutorial/equality-sort-range-rule/",
              platform: "MongoDB Docs",
            },
          ],
        },
      ],
      quiz: {
        quizId: "be-ch6-quiz",
        title: "MongoDB & Database Engineering Quiz",
        questions: [
          {
            id: "q1",
            type: "conceptual",
            prompt:
              "According to MongoDB's ESR rule for compound indexes, in what order should fields be listed when a query filters by equality on `userId`, sorts by `completedAt DESC`, and filters by range on `score >= 70`?",
            options: [
              "{ score: 1, completedAt: -1, userId: 1 }",
              "{ userId: 1, completedAt: -1, score: 1 }",
              "{ completedAt: -1, userId: 1, score: 1 }",
              "{ userId: 1, score: 1, completedAt: -1 }",
            ],
            correctIndex: 1,
            topic: "MongoDB Compound Indexes (ESR)",
            explanation:
              "Equality (`userId`) comes first, Sort (`completedAt`) comes second to avoid an in-memory blocking sort, and Range (`score`) comes last.",
          },
        ],
      },
    },
    {
      chapterId: "be-ch-7",
      number: 7,
      title: "Chapter 7 — Redis and Caching",
      estimatedMinutes: 35,
      summary:
        "Master Redis data structures (`STRING`, `HASH`, `LIST`, `SET`, `ZSET`), caching patterns, TTL expiration, session storage, and safe distributed locks with owner tokens.",
      revisionSummary: [
        "When releasing a Redis Distributed Lock (`SET lock:key ownerUUID NX PX 10000`), ALWAYS verify the `ownerUUID` inside an atomic Lua script before calling `DEL` so an expired worker never deletes another worker's lock.",
      ],
      topics: [
        {
          topicId: "be-ch7-t1",
          title:
            "Redis Data Structures, Cache Patterns, TTL, Session Storage & Distributed Locks",
          definition:
            "Redis is an in-memory data structure store supporting atomic single-threaded command execution, Lua scripting, pub/sub, and persistence (RDB snapshots + AOF log).",
          intuition:
            "Choose the right Redis type: `STRING` for JSON cache/counters, `HASH` for user session fields, `ZSET` (Sorted Set) for real-time leaderboards and sliding-window timestamps, and `SET` for unique tags.",
          explanation:
            "To acquire a distributed lock: `SET resource_lock <uniqueToken> NX PX 15000`. To release safely: execute Lua script `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end`.",
          codeLanguage: "javascript",
          codeExample: `// Atomic Redis Distributed Lock Release Lua Script
export const RELEASE_LOCK_LUA = \`
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
\`;`,
          timeComplexity: "O(1) for STRING/HASH/SET; O(log N) for ZSET leaderboard updates",
          spaceComplexity: "In-memory RAM with configurable maxmemory-policy (e.g., allkeys-lru)",
          commonMistakes: [
            "Using `KEYS *` in production Redis (which blocks the single-threaded event loop across millions of keys) instead of incremental `SCAN`.",
          ],
          interviewQuestions: [
            {
              question:
                "Why is a simple `DEL lock_key` unsafe when releasing a distributed lock in Redis?",
              answer:
                "If Worker A's GC pause causes its lock TTL to expire, Worker B acquires the lock. When Worker A resumes and runs `DEL lock_key` without checking its unique owner token, it deletes Worker B's active lock!",
            },
          ],
          practiceProblems: [
            {
              title: "Redis Official Docs — Distributed Locks with Redis",
              difficulty: "Medium",
              url: "https://redis.io/docs/latest/develop/use/patterns/distributed-locks/",
              platform: "Redis Docs",
            },
          ],
        },
      ],
    },
    {
      chapterId: "be-ch-8",
      number: 8,
      title: "Chapter 8 — Testing and Deployment",
      estimatedMinutes: 35,
      summary:
        "Master the Testing Pyramid (unit, integration, API contract tests), environment variable validation, multi-stage Dockerfiles, CI/CD pipelines, structured logging, health checks, and graceful zero-downtime deployment.",
      revisionSummary: [
        "Validate required environment variables (`MONGO_URI`, `JWT_SECRET`) at server startup and fail fast (`process.exit(1)`) if missing.",
        "On `SIGTERM` / `SIGINT`, stop accepting new HTTP connections (`server.close()`), drain in-flight requests, and close DB pools cleanly.",
      ],
      topics: [
        {
          topicId: "be-ch8-t1",
          title:
            "Unit/Integration/API Testing, Env Validation, Docker, CI/CD, Logging & Graceful Shutdown",
          definition:
            "Production readiness requires automated test suites, reproducible container images, health probes (`/api/health`), and zero-downtime rolling deployments.",
          intuition:
            "A multi-stage Dockerfile builds assets in a builder stage and copies only production dependencies into a minimal non-root runtime image (`node:20-alpine`), reducing image size and attack surface.",
          explanation:
            "Never log secrets, raw JWT tokens, passwords, or database connection strings in application logs. Include a `requestId` correlation ID on every log line for distributed tracing.",
          codeLanguage: "dockerfile",
          codeExample: `# Production Multi-Stage Node.js Dockerfile
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
USER node
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node src ./src
COPY --chown=node:node package.json ./
EXPOSE 5000
CMD ["node", "src/server.js"]`,
          timeComplexity: "Fast cached layer builds in CI/CD",
          spaceComplexity: "~50MB Alpine runtime image vs ~1GB full OS image",
          commonMistakes: [
            "Running Node.js as `root` inside a Docker container instead of switching to the least-privilege `USER node` account.",
          ],
          interviewQuestions: [
            {
              question:
                "Why should `COPY package*.json ./` and `RUN npm ci` come BEFORE `COPY src ./src` in a Dockerfile?",
              answer:
                "Docker caches layers top-down. Copying `package*.json` first means `npm ci` is cached and skipped on every build unless dependencies actually change, whereas `src` changes on every commit.",
            },
          ],
          practiceProblems: [
            {
              title: "Node.js Official Docker Best Practices",
              difficulty: "Easy",
              url: "https://github.com/nodejs/docker-node/blob/main/docs/BestPractices.md",
              platform: "GitHub",
            },
          ],
        },
      ],
    },
    {
      chapterId: "be-ch-9",
      number: 9,
      title: "Chapter 9 — Backend Project Exercises",
      estimatedMinutes: 65,
      summary:
        "Complete backend architectural blueprints, API contracts, and database schemas for all 6 required Backend Project Exercises: Authentication API, URL Shortener, Task Management API, E-commerce Backend, Notification Service, and File Upload Service.",
      revisionSummary: [
        "Every backend exercise pairs clean REST endpoints, MongoDB/SQL schemas, compound indexes, and security guards (ownership checks, idempotency, presigned uploads).",
      ],
      topics: [
        {
          topicId: "be-ch9-t1",
          title:
            "Exercises 1–6: Auth API, URL Shortener, Task API, E-Commerce, Notification & File Upload",
          definition:
            "End-to-end backend service specifications covering request/response payloads, database models, concurrency handling, and security controls.",
          intuition:
            "1. Auth API: Register (`201`), Login (`200` + JWT/Refresh cookie), Me (`GET /api/auth/me`).\n2. URL Shortener: `POST /api/urls` (Base62 + collision guard), `GET /:code` (`302` redirect + async click counter).\n3. Task Management API: User-isolated CRUD (`GET/POST/PATCH/DELETE /api/tasks`) with status filters (`pending`, `in_progress`, `completed`) and cursor pagination.\n4. E-Commerce Backend: Inventory reservation using atomic conditional update (`UPDATE products SET stock = stock - $qty WHERE id = $id AND stock >= $qty`) + `Idempotency-Key` checkout.\n5. Notification Service: Outbox table + worker with exponential backoff & DLQ.\n6. File Upload Service: Validate MIME type & file size, generate S3 Presigned PUT URL, and verify upload completion via webhook.",
          explanation:
            "Below is the complete atomic inventory reservation and idempotent order creation pattern used in the E-Commerce Backend exercise.",
          codeLanguage: "javascript",
          codeExample: `// Exercise 4: Atomic MongoDB Inventory Deduction & Idempotent Order Creation
export async function createIdempotentOrder({
  OrderModel,
  ProductModel,
  userId,
  idempotencyKey,
  productId,
  quantity,
}) {
  // 1. Check existing order by (userId, idempotencyKey)
  const existing = await OrderModel.findOne({ userId, idempotencyKey }).lean();
  if (existing) return { order: existing, deduplicated: true };

  // 2. Atomically decrement stock ONLY if stock >= quantity
  const product = await ProductModel.findOneAndUpdate(
    { _id: productId, stock: { $gte: quantity } },
    { $inc: { stock: -quantity } },
    { returnDocument: "after" }
  );

  if (!product) {
    throw Object.assign(new Error("Insufficient inventory stock"), { statusCode: 409 });
  }

  // 3. Create order record
  const order = await OrderModel.create({
    userId,
    idempotencyKey,
    productId,
    quantity,
    totalCents: product.priceCents * quantity,
    status: "confirmed",
  });

  return { order, deduplicated: false };
}`,
          timeComplexity: "O(log N) indexed conditional update and unique idempotency check",
          spaceComplexity: "O(1) document write",
          commonMistakes: [
            "Reading `product.stock` in JavaScript (`if (product.stock >= qty)`), then calling `product.stock -= qty; await product.save()`, which allows two concurrent buyers to oversell the last item!",
          ],
          interviewQuestions: [
            {
              question:
                "Why is `{ _id: productId, stock: { $gte: quantity } }` with `$inc: { stock: -quantity }` race-free in MongoDB?",
              answer:
                "Single-document updates in MongoDB are atomic at the storage engine (WiredTiger) level. The filter check `stock >= quantity` and the `$inc` decrement execute atomically without allowing another write to interleave.",
            },
          ],
          practiceProblems: [
            {
              title: "MongoDB Atomic Operations & Concurrency Reference",
              difficulty: "Medium",
              url: "https://www.mongodb.com/docs/manual/core/write-operations-atomicity/",
              platform: "MongoDB Docs",
            },
          ],
        },
      ],
    },
  ],
  questionBank: [
    {
      questionId: "be-qb-1",
      difficulty: "Beginner",
      topic: "Authentication & JWT",
      question:
        "Explain the difference between Authentication and Authorization, and describe how a Bearer JWT middleware protects private routes in Express.",
      expectedConcepts: ["Authentication (Identity)", "Authorization (Permissions)", "JWT Signature Verification", "req.user", "401 vs 403"],
      explanation:
        "Authentication verifies who the user is; authorization verifies what resources that authenticated user is allowed to access.",
      sampleAnswer:
        "Authentication confirms identity (e.g., verifying email/password and issuing a signed JWT), returning 401 if invalid. Authorization checks whether the authenticated user owns or has permission for the requested resource, returning 403 if forbidden. In Express, auth middleware extracts the `Bearer <token>` header, verifies its signature using `jwt.verify(token, process.env.JWT_SECRET)`, attaches `req.user = { userId }`, and calls `next()`.",
      followUpQuestions: [
        "Why is checking `jwt.verify` alone not enough to prevent Broken Object Level Authorization (BOLA/IDOR) on `GET /api/interviews/:id/report`?",
      ],
    },
    {
      questionId: "be-qb-2",
      difficulty: "Intermediate",
      topic: "Node.js Concurrency & Event Loop",
      question:
        "How can a single-threaded Node.js server handle 10,000 concurrent database queries without blocking, and what happens if one route runs a synchronous CPU loop for 5 seconds?",
      expectedConcepts: ["Single V8 Thread", "libuv Non-Blocking I/O", "Event Loop Poll Phase", "Event Loop Starvation"],
      explanation:
        "Network sockets are non-blocking OS file descriptors monitored by epoll/kqueue/IOCP; however, JS callbacks run on a single thread.",
      sampleAnswer:
        "Database queries are network I/O operations delegated to the OS kernel via libuv; while waiting for PostgreSQL or MongoDB to respond, the V8 thread is completely free to process other requests. However, if a route runs a 5-second synchronous CPU loop on the main V8 thread, the Event Loop cannot advance phases and all 10,000 concurrent connections are frozen for 5 seconds.",
      followUpQuestions: [
        "How would you offload CPU-heavy work in a Node.js backend?",
      ],
    },
    {
      questionId: "be-qb-3",
      difficulty: "Advanced",
      topic: "Database Concurrency & Inventory",
      question:
        "How do you prevent overselling the last item in stock when 500 users click 'Buy Now' at the exact same millisecond?",
      expectedConcepts: ["Race Condition", "Atomic Conditional Update", "Pessimistic Locking (SELECT FOR UPDATE)", "Optimistic Concurrency Control"],
      explanation:
        "Read-modify-write in application memory is vulnerable to lost updates; the stock check and decrement must be atomic inside the database.",
      sampleAnswer:
        "Never check stock in application code and update in a second query. Instead, execute an atomic conditional update in the database: in SQL, `UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock >= 1 RETURNING id;` (or `SELECT ... FOR UPDATE` inside a transaction); in MongoDB, `findOneAndUpdate({ _id, stock: { $gte: 1 } }, { $inc: { stock: -1 } })`. The database serializes concurrent writes on the row/document so only 1 buyer succeeds and 499 receive `409 Conflict`.",
      followUpQuestions: [
        "How do you handle reserved inventory if a user starts checkout but abandons the payment page?",
      ],
    },
  ],
};
