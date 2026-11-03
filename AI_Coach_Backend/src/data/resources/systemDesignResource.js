/**
 * RESOURCE 2 — SYSTEM DESIGN FUNDAMENTALS
 * Complete 9-Chapter System Design & Distributed Architecture Library
 */

export const systemDesignResource = {
  id: 2,
  slug: "system-design-fundamentals",
  category: "System Design",
  type: "GUIDE",
  title: "System Design Fundamentals",
  description:
    "Learn the building blocks behind scalable systems and how to approach design interviews.",
  topics: "Scalability · APIs · Databases",
  level: "INTERMEDIATE",
  time: "35 min",
  estimatedHours: "16 hrs full mastery",
  icon: "◈",
  tags: [
    "System Design",
    "Scalability",
    "Availability",
    "Latency",
    "Throughput",
    "DNS",
    "HTTP/HTTPS",
    "TCP/UDP",
    "WebSockets",
    "Load Balancer",
    "Reverse Proxy",
    "SQL",
    "NoSQL",
    "Indexing",
    "Sharding",
    "Replication",
    "Caching",
    "Redis",
    "CAP Theorem",
    "Consensus",
    "Quorums",
    "Kafka",
    "RabbitMQ",
    "Circuit Breaker",
    "Rate Limiter",
    "SLA/SLO/SLI",
    "Idempotency",
    "URL Shortener",
    "WhatsApp",
    "Instagram",
    "YouTube",
    "Notification System",
    "Ride Booking",
    "Distributed File Storage",
  ],
  externalReferences: [
    {
      title: "The System Design Primer (GitHub Reference)",
      url: "https://github.com/donnemartin/system-design-primer",
      source: "System Design Primer",
    },
    {
      title: "PostgreSQL Official Documentation — Indexing & Concurrency",
      url: "https://www.postgresql.org/docs/current/indexes.html",
      source: "PostgreSQL Documentation",
    },
    {
      title: "Redis Official Documentation — Data Types & Caching",
      url: "https://redis.io/docs/latest/",
      source: "Redis Documentation",
    },
  ],
  chapters: [
    {
      chapterId: "sd-ch-1",
      number: 1,
      title: "Chapter 1 — System Design Introduction",
      estimatedMinutes: 35,
      summary:
        "Master functional vs non-functional requirements, vertical vs horizontal scalability, availability nines, reliability, maintainability, and latency vs throughput.",
      revisionSummary: [
        "Always start a System Design interview by clarifying Functional Requirements (what the system does) and Non-Functional Requirements (scale, latency p99, availability vs consistency).",
        "Stateless web tiers scale horizontally behind a load balancer; stateful storage tiers scale via read replicas and sharding.",
      ],
      topics: [
        {
          topicId: "sd-ch1-t1",
          title:
            "Functional & Non-Functional Requirements, Scalability, Availability, Latency & Throughput",
          definition:
            "System design is the engineering discipline of defining architecture, components, interfaces, and data models to meet functional product goals under real-world traffic, latency, and fault constraints.",
          intuition:
            "A single server handles ~5,000–10,000 simple QPS. Once traffic reaches 100,000 QPS or petabytes of storage, no single machine suffices (vertical scaling hits hardware ceilings and creates a Single Point of Failure). Horizontal scaling distributes load across commodity nodes.",
          explanation:
            "1. Functional Requirements: User-facing capabilities (e.g., shorten URL, send message, book ride).\n2. Non-Functional Requirements: Scalability (DAU, peak QPS), Availability (`99.99%` = 52.6 mins downtime/year), Latency (`p50`, `p95`, `p99` tail latency), Durability, and Consistency.\n3. Back-of-the-Envelope Estimation: `1 day = 86,400 ~ 10^5 seconds`. `10M DAU * 10 requests/day = 10^8 requests/day = ~1,150 avg QPS` (`~3,500 peak QPS`).",
          codeLanguage: "java",
          codeExample: `public class CapacityEstimator {
    public static void estimateTraffic(long dau, int readsPerUser, int writesPerUser, int avgPayloadBytes) {
        long secondsPerDay = 86_400L;
        long readQps = (dau * readsPerUser) / secondsPerDay;
        long writeQps = (dau * writesPerUser) / secondsPerDay;
        long peakReadQps = readQps * 3;
        long dailyStorageBytes = dau * writesPerUser * avgPayloadBytes;
        double fiveYearStorageTB = (dailyStorageBytes * 365.0 * 5.0) / 1e12;

        System.out.printf("Avg Read QPS: %d (Peak: %d)%n", readQps, peakReadQps);
        System.out.printf("Avg Write QPS: %d%n", writeQps);
        System.out.printf("5-Year Storage: %.2f TB%n", fiveYearStorageTB);
    }

    public static void main(String[] args) {
        estimateTraffic(50_000_000L, 20, 2, 512);
    }
}`,
          timeComplexity: "p95 < 100ms, p99 < 250ms typical API targets",
          spaceComplexity: "5-year storage retention planning with 3x replication factor",
          commonMistakes: [
            "Jumping straight into drawing Kafka and Redis boxes before asking the interviewer about DAU, read-to-write ratio, and latency targets.",
            "Reporting only average latency instead of p95 and p99 tail latencies.",
          ],
          interviewQuestions: [
            {
              question:
                "What is the difference between Latency and Throughput, and how can optimizing one hurt the other?",
              answer:
                "Latency is the time to complete a single request (ms); throughput is the number of requests processed per second (QPS/TPS). Batching writes increases throughput by amortizing network/disk I/O, but increases individual request latency while waiting for the batch to fill.",
            },
          ],
          practiceProblems: [
            {
              title: "System Design Primer — Scalability & Back-of-the-Envelope Guide",
              difficulty: "Medium",
              url: "https://github.com/donnemartin/system-design-primer#scalability-articles",
              platform: "GitHub",
            },
          ],
        },
      ],
      quiz: {
        quizId: "sd-ch1-quiz",
        title: "System Design Foundations Quiz",
        questions: [
          {
            id: "q1",
            type: "scenario",
            prompt:
              "A service handles 8.64 million write requests per day with a 3x peak-to-average ratio. What is its approximate average and peak write QPS?",
            options: [
              "10 avg QPS, 30 peak QPS",
              "100 avg QPS, 300 peak QPS",
              "1,000 avg QPS, 3,000 peak QPS",
              "10,000 avg QPS, 30,000 peak QPS",
            ],
            correctIndex: 1,
            topic: "Capacity Estimation",
            explanation:
              "There are 86,400 seconds in a day. 8,640,000 / 86,400 = 100 average write QPS, and 3x peak is 300 write QPS.",
          },
        ],
      },
    },
    {
      chapterId: "sd-ch-2",
      number: 2,
      title: "Chapter 2 — Networking Fundamentals",
      estimatedMinutes: 40,
      summary:
        "Master DNS resolution, HTTP/1.1 vs HTTP/2 vs HTTP/3, TCP vs UDP, REST APIs, WebSockets, L4 vs L7 Load Balancers, and Reverse Proxies.",
      revisionSummary: [
        "TCP provides reliable, ordered, congestion-controlled byte streams (chat, payments); UDP provides low-overhead connectionless datagrams (WebRTC live video/voice, DNS, QUIC).",
        "L4 Load Balancers route by IP/Port (TCP/UDP); L7 Load Balancers inspect HTTP headers, paths, cookies, and terminate TLS.",
      ],
      topics: [
        {
          topicId: "sd-ch2-t1",
          title:
            "DNS, HTTP/HTTPS, TCP vs UDP, WebSockets, Load Balancers & Reverse Proxies",
          definition:
            "Networking protocols govern how clients resolve domain names, establish secure connections, and exchange request/response or bi-directional streams with backend fleets.",
          intuition:
            "Choose HTTP REST for standard CRUD request/response, Server-Sent Events (SSE) for one-way server-to-client streaming (e.g., AI token streaming, live tickers), WebSockets for full-duplex low-latency messaging (chat, collaborative docs), and WebRTC/UDP for peer-to-peer real-time media.",
          explanation:
            "1. DNS: Resolves `api.prepzo.ai` via Recursive Resolver -> Root NS -> `.ai` TLD NS -> Authoritative NS, cached by TTL.\n2. HTTPS/TLS: Uses asymmetric cryptography only during handshake to exchange a symmetric session key (AES-GCM) for fast payload encryption.\n3. Load Balancing Algorithms: Round Robin, Weighted Round Robin, Least Connections (best for variable-duration requests), and Consistent Hashing (for stateful/cache affinity).",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class ConsistentHashRing {
    private final TreeMap<Integer, String> ring = new TreeMap<>();
    private final int virtualNodes;

    public ConsistentHashRing(List<String> servers, int virtualNodes) {
        this.virtualNodes = virtualNodes;
        for (String server : servers) addServer(server);
    }

    public void addServer(String server) {
        for (int i = 0; i < virtualNodes; i++) {
            ring.put((server + "#vn" + i).hashCode(), server);
        }
    }

    public String getServer(String key) {
        if (ring.isEmpty()) return null;
        int hash = key.hashCode();
        Map.Entry<Integer, String> entry = ring.ceilingEntry(hash);
        return (entry != null) ? entry.getValue() : ring.firstEntry().getValue();
    }
}`,
          timeComplexity: "O(log(M * V)) lookup on Consistent Hash Ring with M servers and V virtual nodes",
          spaceComplexity: "O(M * V) ring entries",
          commonMistakes: [
            "Using `hash(key) % N` across cache nodes without Consistent Hashing: adding or removing 1 node remaps `(N-1)/N` (~90%+) of keys, causing a cache stampede.",
          ],
          interviewQuestions: [
            {
              question:
                "Why do we add Virtual Nodes in Consistent Hashing?",
              answer:
                "With few physical servers, hash points on the unit circle can be unevenly spaced, causing one server to receive a disproportionate share of keys (hotspots). Virtual nodes place 100+ points per physical server on the ring for uniform load distribution.",
            },
          ],
          practiceProblems: [
            {
              title: "MDN Web Docs — HTTP Overview & Evolution",
              difficulty: "Easy",
              url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview",
              platform: "MDN",
            },
          ],
        },
      ],
    },
    {
      chapterId: "sd-ch-3",
      number: 3,
      title: "Chapter 3 — Database Design",
      estimatedMinutes: 50,
      summary:
        "Master SQL vs NoSQL selection, B+ Tree vs LSM Tree indexing, normalization vs denormalization, leader-follower replication, and horizontal sharding.",
      revisionSummary: [
        "B+ Trees optimize read-heavy workloads (PostgreSQL/MySQL); LSM Trees + SSTables optimize write-heavy ingestion (Cassandra/RocksDB).",
        "Choose a shard key with high cardinality and uniform access distribution; avoid monotonically increasing shard keys that create a hot shard.",
      ],
      topics: [
        {
          topicId: "sd-ch3-t1",
          title:
            "SQL vs NoSQL, Indexing, Normalization, Replication, Sharding & Partitioning",
          definition:
            "Databases persist structured or semi-structured state with guarantees around durability, concurrency, and query efficiency.",
          intuition:
            "Use Relational (PostgreSQL/MySQL) when you need ACID multi-row transactions, strong schema invariants, or relational joins (payments, orders, ledgers). Use NoSQL (MongoDB, DynamoDB, Cassandra) when you need flexible documents, massive write throughput, or horizontal partition scaling by key.",
          explanation:
            "1. Replication: Single-Leader (writes go to Leader, reads scale across Followers via async/semi-sync replication logs; handle replication lag with Read-Your-Own-Writes routing). Multi-Leader (multi-region writes; requires conflict resolution like LWW or CRDTs).\n2. Sharding (Horizontal Partitioning): Range-based (easy range queries, risk of hot ranges) vs Hash-based (uniform distribution, range queries require scatter-gather across shards).",
          codeLanguage: "sql",
          codeExample: `-- Composite B-Tree Index following Equality -> Sort -> Range (ESR) rule
CREATE TABLE interview_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL,
    status VARCHAR(24) NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL,
    score SMALLINT
);

-- Covers WHERE user_id = $1 AND status = 'completed' ORDER BY completed_at DESC
CREATE INDEX idx_sessions_user_status_completed
ON interview_sessions (user_id, status, completed_at DESC)
INCLUDE (score);`,
          timeComplexity: "O(log N) B+ Tree index lookup vs O(N) full sequential table scan",
          spaceComplexity: "Additional B+ Tree index storage per indexed column set",
          commonMistakes: [
            "Creating a composite index on `(completed_at, user_id)` when queries filter by equality on `user_id` and sort by `completed_at` (violates the leftmost-prefix / Equality-Sort-Range rule).",
          ],
          interviewQuestions: [
            {
              question:
                "How do you handle the 'Celebrity / Hot Shard' problem in a sharded database?",
              answer:
                "Append a bounded random suffix `0..K-1` (key salting) to hot celebrity IDs on write so writes spread across K partitions, and aggregate across those K keys on read (coupled with an in-memory cache layer).",
            },
          ],
          practiceProblems: [
            {
              title: "PostgreSQL Multicolumn Indexes Documentation",
              difficulty: "Medium",
              url: "https://www.postgresql.org/docs/current/indexes-multicolumn.html",
              platform: "PostgreSQL",
            },
          ],
        },
      ],
    },
    {
      chapterId: "sd-ch-4",
      number: 4,
      title: "Chapter 4 — Caching",
      estimatedMinutes: 40,
      summary:
        "Master Cache-Aside, Write-Through, Write-Back, TTL jitter, cache invalidation, stampede protection, and Redis data structures.",
      revisionSummary: [
        "Cache-Aside (Lazy Loading) is the industry default: app reads Redis -> on miss reads DB -> populates Redis with TTL; on write, app updates DB then deletes/invalidates the cache key.",
        "Prevent Cache Stampede (Thundering Herd) using Singleflight / mutex locks on cache regeneration and adding random jitter to TTLs.",
      ],
      topics: [
        {
          topicId: "sd-ch4-t1",
          title:
            "Cache-Aside, Write-Through, Write-Back, TTL, Cache Invalidation & Redis",
          definition:
            "Caching stores frequently accessed data in fast RAM (~0.5ms Redis network round-trip) to shield slower disk databases (~5–20ms).",
          intuition:
            "Deleting the cache key after a database write (`Cache-Aside + Delete on Write`) is safer than updating the cache on write because concurrent writers updating both DB and cache out of order can leave the cache permanently stale.",
          explanation:
            "1. Cache-Aside: App manages both cache and DB. Resilient to cache failure (falls back to DB).\n2. Write-Through: Every write updates cache and DB synchronously (stronger consistency, higher write latency).\n3. Write-Back (Write-Behind): Writes hit cache and flush asynchronously in batches to DB (ultra-fast writes, risk of data loss if cache crashes before flush).\n4. Eviction Policies: LRU (Least Recently Used), LFU (Least Frequently Used).",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class LRUCache<K, V> extends LinkedHashMap<K, V> {
    private final int capacity;

    public LRUCache(int capacity) {
        super(capacity, 0.75f, true); // accessOrder = true moves accessed keys to tail
        this.capacity = capacity;
    }

    @Override
    protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > capacity;
    }
}`,
          timeComplexity: "O(1) average get/put in LRU Cache (HashMap + Doubly Linked List)",
          spaceComplexity: "O(capacity) bounded RAM",
          commonMistakes: [
            "Setting the exact same TTL (e.g., `3600s`) on 100,000 keys prewarmed at startup, causing all 100,000 keys to expire at the exact same second (Cache Avalanche).",
          ],
          interviewQuestions: [
            {
              question:
                "What is Cache Penetration (queries for non-existent IDs) and how do you prevent it?",
              answer:
                "Malicious or buggy traffic requesting IDs that do not exist in either Redis or DB bypasses the cache on every request. Prevent it by caching a short-TTL null sentinel (`NULL_VALUE` for 30–60s) or placing a Bloom Filter in front of the cache.",
            },
          ],
          practiceProblems: [
            {
              title: "LRU Cache",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/lru-cache/",
              platform: "LeetCode",
            },
            {
              title: "LFU Cache",
              difficulty: "Hard",
              url: "https://leetcode.com/problems/lfu-cache/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "sd-ch-5",
      number: 5,
      title: "Chapter 5 — Distributed Systems",
      estimatedMinutes: 45,
      summary:
        "Master the CAP theorem, PACELC, strong vs eventual consistency, distributed transactions (2PC vs Saga), Raft/Paxos consensus, and W + R > N quorums.",
      revisionSummary: [
        "Network partitions (P) are inevitable in distributed systems, forcing a choice during a partition between Consistency (CP — reject stale reads/writes) and Availability (AP — serve potentially stale data).",
        "Strict quorum requires `W + R > N` so the read set and write set overlap by at least one replica with the latest version.",
      ],
      topics: [
        {
          topicId: "sd-ch5-t1",
          title:
            "CAP Theorem, Consistency Models, Distributed Transactions, Consensus & Quorums",
          definition:
            "Distributed systems coordinate state across multiple independent machines connected over an unreliable network with variable clock drift.",
          intuition:
            "Two-Phase Commit (2PC) locks resources across services and blocks if the coordinator crashes; in microservice architectures, prefer the Saga Pattern (choreography or orchestration) with idempotent compensating transactions.",
          explanation:
            "1. Consistency Spectrum: Linearizability (strongest real-time ordering) -> Sequential Consistency -> Causal Consistency -> Eventual Consistency.\n2. Consensus (Raft / Paxos): Elects a single leader per term via majority vote (`floor(N/2) + 1`) to replicate a deterministic state machine log (used in etcd, ZooKeeper, CockroachDB).\n3. Quorum Replication: With N=3 replicas, W=2, R=2 ensures `W + R = 4 > 3`.",
          codeLanguage: "java",
          codeExample: `public class QuorumValidator {
    public static boolean isStrongQuorum(int totalReplicasN, int writeQuorumW, int readQuorumR) {
        return writeQuorumW + readQuorumR > totalReplicasN && writeQuorumW > totalReplicasN / 2;
    }

    public static void main(String[] args) {
        System.out.println("N=3, W=2, R=2 strong quorum: " + isStrongQuorum(3, 2, 2)); // true
    }
}`,
          timeComplexity: "1 round-trip to fastest R/W replicas in parallel",
          spaceComplexity: "N replicas storage factor",
          commonMistakes: [
            "Saying a system is 'CA' in CAP theorem across a wide-area network (network partitions cannot be prevented by software).",
          ],
          interviewQuestions: [
            {
              question:
                "When should you use the Transactional Outbox Pattern?",
              answer:
                "When a service needs to update its local database AND publish an event to Kafka atomically without dual-write inconsistency. The service writes both the business row and an `outbox_events` row in the same local ACID transaction, and a background relay/CDC worker publishes the outbox events to Kafka.",
            },
          ],
          practiceProblems: [
            {
              title: "Raft Consensus Algorithm Interactive Visualization",
              difficulty: "Medium",
              url: "https://raft.github.io/",
              platform: "Raft Docs",
            },
          ],
        },
      ],
    },
    {
      chapterId: "sd-ch-6",
      number: 6,
      title: "Chapter 6 — Messaging and Asynchronous Processing",
      estimatedMinutes: 40,
      summary:
        "Master message queues, Apache Kafka vs RabbitMQ, event-driven architectures, exponential backoff with jitter, and Dead-Letter Queues (DLQ).",
      revisionSummary: [
        "Kafka is an append-only partitioned log where consumers track offsets (ideal for high-throughput event streaming and replay); RabbitMQ is a smart broker that routes and deletes messages upon ACK (ideal for task queues and complex routing).",
        "Ordering in Kafka is guaranteed ONLY within a single partition; route related events (e.g., same `orderId`) to the same partition key.",
      ],
      topics: [
        {
          topicId: "sd-ch6-t1",
          title:
            "Kafka vs RabbitMQ, Event-Driven Architecture, Retries & Dead-Letter Queues",
          definition:
            "Asynchronous messaging decouples producers from consumers using durable queues or partitioned commit logs to absorb traffic spikes and isolate failures.",
          intuition:
            "If sending a confirmation email or transcoding a video takes 5 seconds, doing it synchronously inside the user's HTTP request ties up worker threads and fails on transient downstream hiccups. Enqueuing a job returns HTTP 202 Accepted in 5ms.",
          explanation:
            "Delivery semantics: At-most-once (fire and forget), At-least-once (retry until ACK + idempotent consumer — standard in production), Exactly-once (transactional producer + idempotent sink). Poison-pill messages that fail after max retries with exponential backoff (`base * 2^attempt + randomJitter`) are moved to a Dead-Letter Queue (DLQ) for inspection and replay.",
          codeLanguage: "java",
          codeExample: `import java.util.concurrent.ThreadLocalRandom;

public class ExponentialBackoff {
    public static long computeBackoffMs(int attempt, long baseDelayMs, long maxDelayMs) {
        long exp = Math.min(maxDelayMs, baseDelayMs * (1L << Math.min(attempt, 20)));
        // Full jitter prevents synchronized retry storms
        return ThreadLocalRandom.current().nextLong(exp / 2, exp + 1);
    }
}`,
          timeComplexity: "O(1) append to sequential partition log",
          spaceComplexity: "Retention-based disk log (e.g., 7 days)",
          commonMistakes: [
            "Retrying failed downstream calls immediately in a tight loop without exponential backoff and jitter, amplifying a partial outage into a total cascading failure.",
          ],
          interviewQuestions: [
            {
              question:
                "Why can't a single Kafka consumer group have more active consumers than the number of partitions in the topic?",
              answer:
                "Because a partition is the unit of parallelism assigned to at most one consumer within a consumer group to preserve per-partition ordering. Extra consumers beyond the partition count remain idle standbys.",
            },
          ],
          practiceProblems: [
            {
              title: "Apache Kafka Official Introduction & Architecture",
              difficulty: "Medium",
              url: "https://kafka.apache.org/intro",
              platform: "Apache Kafka",
            },
          ],
        },
      ],
    },
    {
      chapterId: "sd-ch-7",
      number: 7,
      title: "Chapter 7 — Reliability and Observability",
      estimatedMinutes: 40,
      summary:
        "Master fault tolerance, circuit breakers, rate limiting algorithms, load shedding, the three pillars of observability (metrics, logs, traces), SLA/SLO/SLI, and p95/p99 latency.",
      revisionSummary: [
        "Circuit Breaker states: CLOSED (normal traffic) -> OPEN (fast-fail when error rate exceeds threshold) -> HALF-OPEN (allow probe requests to test recovery).",
        "SLI is the quantitative measurement (e.g., p99 latency = 180ms); SLO is the internal target (p99 < 200ms); SLA is the external contract with financial credits if breached.",
      ],
      topics: [
        {
          topicId: "sd-ch7-t1",
          title:
            "Circuit Breakers, Rate Limiting, Load Shedding, Observability & SLA/SLO/SLI",
          definition:
            "Reliability engineering keeps systems operational during dependency failures, while observability provides metrics, structured logs, and distributed traces to diagnose root causes.",
          intuition:
            "When a downstream payment service is timing out after 30 seconds, waiting on every request exhausts your thread pool in seconds. A Circuit Breaker trips OPEN and fails fast in <1ms so the rest of your application stays alive.",
          explanation:
            "Rate Limiting Algorithms: Token Bucket (allows bursts up to bucket capacity, refills at constant rate r — used by AWS/Stripe), Leaky Bucket (smooths bursts into constant outflow), Fixed Window Counter (simple, suffers from 2x boundary spike), Sliding Window Log/Counter (accurate across window boundaries).",
          codeLanguage: "java",
          codeExample: `public class TokenBucketRateLimiter {
    private final double capacity;
    private final double refillTokensPerMs;
    private double availableTokens;
    private long lastRefillTimestampMs;

    public TokenBucketRateLimiter(long capacity, double refillTokensPerSecond) {
        this.capacity = capacity;
        this.refillTokensPerMs = refillTokensPerSecond / 1000.0;
        this.availableTokens = capacity;
        this.lastRefillTimestampMs = System.currentTimeMillis();
    }

    public synchronized boolean tryAcquire(int tokens) {
        long now = System.currentTimeMillis();
        double refilled = (now - lastRefillTimestampMs) * refillTokensPerMs;
        availableTokens = Math.min(capacity, availableTokens + refilled);
        lastRefillTimestampMs = now;
        if (availableTokens >= tokens) {
            availableTokens -= tokens;
            return true;
        }
        return false;
    }
}`,
          timeComplexity: "O(1) time and O(1) memory per user bucket",
          spaceComplexity: "O(U) for U active users in Redis",
          commonMistakes: [
            "Using two separate Redis calls (`GET` then `INCR`) for distributed rate limiting without a Lua script, creating a race condition under concurrent requests.",
          ],
          interviewQuestions: [
            {
              question:
                "Why is Fixed Window Counter vulnerable to burst traffic at window boundaries?",
              answer:
                "If the limit is 100 requests/minute, a client can send 100 requests at 12:00:59 and another 100 requests at 12:01:01 — 200 requests in 2 seconds — while staying under 100 in each individual minute window.",
            },
          ],
          practiceProblems: [
            {
              title: "Logger Rate Limiter",
              difficulty: "Easy",
              url: "https://leetcode.com/problems/logger-rate-limiter/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "sd-ch-8",
      number: 8,
      title: "Chapter 8 — API and Security Design",
      estimatedMinutes: 35,
      summary:
        "Master REST API conventions, cursor vs offset pagination, JWT authentication, RBAC authorization, API rate limiting headers, and idempotency keys.",
      revisionSummary: [
        "Prefer Cursor-Based Pagination (`WHERE id < $cursor ORDER BY id DESC LIMIT 20`) over `OFFSET 100000` on large tables because `OFFSET` forces the database to scan and discard 100,000 rows.",
        "POST/payment endpoints must accept an `Idempotency-Key` header stored in Redis/DB with a unique constraint to prevent duplicate charges on network retries.",
      ],
      topics: [
        {
          topicId: "sd-ch8-t1",
          title:
            "REST API Design, Cursor Pagination, JWT Auth, Rate Limiting & Idempotency",
          definition:
            "Production APIs enforce stateless authentication, least-privilege authorization, predictable pagination, and safe retry idempotency.",
          intuition:
            "If a mobile client loses connectivity right after sending `POST /v1/payments`, it does not know whether the server processed the charge. Sending the same `Idempotency-Key: UUID` lets the server return the cached receipt instead of charging the card twice.",
          explanation:
            "Return standard HTTP codes (`200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `429 Too Many Requests` with `Retry-After`). Keep JWT access tokens short-lived (5–15 min) and store refresh tokens in `HttpOnly, Secure, SameSite=Strict` cookies.",
          codeLanguage: "sql",
          codeExample: `-- Keyset / Cursor Pagination (O(log N) index seek regardless of page depth)
SELECT id, title, score, completed_at
FROM interview_sessions
WHERE user_id = $1
  AND (completed_at, id) < ($2::timestamptz, $3::bigint)
ORDER BY completed_at DESC, id DESC
LIMIT 20;`,
          timeComplexity: "O(log N + pageSize) with cursor index seek",
          spaceComplexity: "O(1) stateless cursor token",
          commonMistakes: [
            "Using `PUT` or `POST` without an `Idempotency-Key` for financial transfers or order creation.",
          ],
          interviewQuestions: [
            {
              question:
                "Why are `GET`, `PUT`, and `DELETE` naturally idempotent in HTTP, whereas `POST` is not?",
              answer:
                "Reading (`GET`), replacing a resource with a fixed state (`PUT /users/42`), or deleting (`DELETE /users/42`) produces the same resource state whether executed once or ten times. `POST /orders` creates a new resource on each call unless guarded by an `Idempotency-Key`.",
            },
          ],
          practiceProblems: [
            {
              title: "OWASP REST Security Cheat Sheet",
              difficulty: "Medium",
              url: "https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html",
              platform: "OWASP",
            },
          ],
        },
      ],
    },
    {
      chapterId: "sd-ch-9",
      number: 9,
      title: "Chapter 9 — Real-world Design Problems",
      estimatedMinutes: 90,
      summary:
        "Complete end-to-end architectural walkthroughs for the 8 most frequently asked System Design interview problems: URL Shortener, WhatsApp, Instagram, YouTube, Notification System, Rate Limiter, Ride Booking System, and Distributed File Storage.",
      revisionSummary: [
        "Every walkthrough follows the 10-point interview rubric: Requirements -> High-Level Architecture -> API Design -> Database Schema -> Component Explanations -> Data Flow -> Scaling Strategy -> Bottlenecks -> Trade-offs -> Follow-up Questions.",
      ],
      topics: [
        {
          topicId: "sd-ch9-t1",
          title: "1. Design URL Shortener (TinyURL / Bitly) & 2. Design Rate Limiter",
          definition:
            "Walkthrough 1 (URL Shortener): High-read (100:1 read/write), low-latency redirection service using Base62 encoding and distributed Snowflake/Range ID generation.\nWalkthrough 2 (Distributed Rate Limiter): Edge/API Gateway throttling service using Redis Lua Token Bucket / Sliding Window.",
          intuition:
            "A 7-character Base62 (`[0-9a-zA-Z]`) code yields `62^7 = 3.52 trillion` unique URLs. Generating a unique 64-bit integer ID via Snowflake or a ZooKeeper/etcd Range Allocator and converting to Base62 avoids hash collisions entirely.",
          explanation:
            "=== DESIGN 1: URL SHORTENER ===\n• Requirements: Shorten long URL to 7-char alias; redirect in <15ms (p99); 100M new URLs/month (~40 write QPS, ~4,000 read QPS); 99.99% availability.\n• High-Level Architecture: Client -> CDN/Edge -> L7 Load Balancer -> Stateless Shortener / Redirect Service -> Redis Cluster (Read Cache, 80%+ hit rate) + Sharded PostgreSQL/Cassandra + Range ID Generator.\n• API Design: `POST /api/v1/urls { longUrl, customAlias?, expiresAt? } -> 201 { shortUrl }`; `GET /:shortCode -> 302 Found (Location: longUrl)`.\n• Database Schema: `urls(short_code VARCHAR(10) PK, long_url TEXT, user_id UUID, created_at TIMESTAMPTZ, expires_at TIMESTAMPTZ)`.\n• Scaling & Bottlenecks: Cache hot shortCodes in Redis; emit click analytics asynchronously to Kafka so DB writes never block redirects.\n• Trade-offs: `301 Permanent Redirect` (browsers cache, minimum server load, loses click analytics) vs `302 Temporary Redirect` (hits server/CDN for real-time analytics and dynamic target updates).\n\n=== DESIGN 2: DISTRIBUTED API RATE LIMITER ===\n• Requirements: Enforce per-user, per-IP, and per-endpoint quotas across a multi-region API gateway fleet with <2ms overhead.\n• High-Level Architecture: Client -> API Gateway Middleware -> Local In-Memory Quota Cache (for extreme hot keys) + Redis Cluster executing atomic Lua Token Bucket scripts -> Config Service.\n• API Design: Returns `HTTP 429 Too Many Requests` with headers `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After`.\n• Scaling & Trade-offs: Fail-open (allow traffic if Redis cluster is unreachable) vs Fail-closed (block traffic for strict security endpoints like login/OTP).",
          codeLanguage: "java",
          codeExample: `public class Base62Shortener {
    private static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

    public static String encodeBase62(long id) {
        if (id == 0) return "0";
        StringBuilder sb = new StringBuilder();
        while (id > 0) {
            sb.append(ALPHABET.charAt((int) (id % 62)));
            id /= 62;
        }
        return sb.reverse().toString();
    }
}`,
          timeComplexity: "O(log_62(id)) <= 7 steps per URL encode; O(1) Redis lookup",
          spaceComplexity: "~500 bytes per URL record (~30 TB for 5 years at 100M/month)",
          commonMistakes: [
            "Using MD5/SHA-256 truncation without handling collisions or requiring an extra DB existence check on every write.",
          ],
          interviewQuestions: [
            {
              question:
                "Follow-up: Why choose 302 Redirect over 301 Redirect if your product team requires real-time click analytics?",
              answer:
                "Browsers cache `301 Moved Permanently` and bypass your servers on subsequent clicks. `302 Found` instructs the browser to hit your edge/redirect service each time so you can log click events to Kafka.",
            },
          ],
          practiceProblems: [
            {
              title: "Encode and Decode TinyURL",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/encode-and-decode-tinyurl/",
              platform: "LeetCode",
            },
          ],
        },
        {
          topicId: "sd-ch9-t2",
          title: "3. Design WhatsApp (Real-Time Chat) & 4. Design Notification System",
          definition:
            "Walkthrough 3 (WhatsApp): Stateful WebSocket chat gateway, session routing registry, per-conversation sequence ordering, and offline push delivery.\nWalkthrough 4 (Notification System): Multi-channel (APNs, FCM, Email, SMS) fan-out pipeline with deduplication, user preferences, and rate limiting.",
          intuition:
            "HTTP polling wastes bandwidth; WhatsApp maintains persistent stateful WebSocket connections to Chat Gateways, with a Presence/Session Registry in Redis mapping `userId -> gatewayNodeId`.",
          explanation:
            "=== DESIGN 3: WHATSAPP ===\n• Requirements: 1-on-1 & group chat (up to 1,000 members), Sent/Delivered/Read receipts, online/last-seen presence, end-to-end encryption, offline message queue.\n• Architecture: Client <--WebSocket--> Chat Gateway -> Session Registry (Redis) + Message Service -> Cassandra/HBase (`messages` partitioned by `chat_id`, clustered by `message_id DESC`) + Kafka + Push Notification Service (APNs/FCM) for offline recipients.\n• Data Flow: Sender sends message over WebSocket -> Message Service persists to Cassandra -> looks up recipient's Gateway in Redis -> pushes over recipient's WebSocket if online, else triggers APNs/FCM push.\n• Scaling & Trade-offs: Fan-out-on-write works well for small groups (<1,000 members); presence heartbeats are throttled (e.g., every 30s) and only broadcast to active chat partners.\n\n=== DESIGN 4: NOTIFICATION SYSTEM ===\n• Requirements: Send 1B+ daily notifications across iOS (APNs), Android (FCM), Email (SES/SendGrid), and SMS (Twilio) with priority queues (OTP vs marketing), user opt-out checks, and at-least-once delivery.\n• Architecture: Producer Services -> Notification API (validates & writes to DB/Outbox) -> Priority Kafka Topics (`high_otp`, `normal_transactional`, `low_marketing`) -> Channel Workers (with deduplication & per-user frequency caps in Redis) -> 3rd-Party Providers -> Webhook Receipt Tracker.",
          codeLanguage: "sql",
          codeExample: `-- Cassandra CQL Schema for WhatsApp Chat History (Partitioned by chat_id)
CREATE TABLE chat_messages (
    chat_id UUID,
    message_id TIMEUUID,
    sender_id UUID,
    ciphertext BLOB,
    delivery_status TEXT,
    PRIMARY KEY ((chat_id), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);`,
          timeComplexity: "O(1) partition seek in Cassandra for recent messages in a chat",
          spaceComplexity: "Ephemeral/compressed message storage + media on S3/CDN",
          commonMistakes: [
            "Using a stateless HTTP load balancer without sticky sessions or a Redis session registry for WebSocket connections.",
          ],
          interviewQuestions: [
            {
              question:
                "Follow-up: How do you guarantee message ordering in a chat conversation when network packets arrive out of order?",
              answer:
                "Assign a monotonically increasing per-chat sequence number (or Snowflake/TimeUUID scoped to the chat partition) on the server when the message is accepted, and render messages ordered by that sequence ID on the client.",
            },
          ],
          practiceProblems: [
            {
              title: "Design Twitter / News Feed & Fan-out Pattern",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/design-twitter/",
              platform: "LeetCode",
            },
          ],
        },
        {
          topicId: "sd-ch9-t3",
          title: "5. Design Instagram (News Feed) & 6. Design YouTube (Video Streaming)",
          definition:
            "Walkthrough 5 (Instagram): Hybrid Push/Pull social feed generation with CDN media delivery.\nWalkthrough 6 (YouTube): Chunked resumable upload, DAG video transcoding pipeline, and Adaptive Bitrate Streaming (HLS/DASH) via global CDN.",
          intuition:
            "In Instagram, pushing a post to 500 normal followers' Redis timelines (`Fan-out on Write`) makes feed reads O(1). But pushing a celebrity's post to 50 million followers causes a massive write backlog; use a Hybrid approach where celebrities use `Fan-out on Read` merged at query time.",
          explanation:
            "=== DESIGN 5: INSTAGRAM ===\n• Requirements: Upload photos/videos, follow users, view personalized home feed in <200ms, like/comment.\n• Architecture: Direct client upload to S3 via Presigned URLs -> Media CDN (CloudFront) + Post Service (sharded Postgres/Cassandra) -> Kafka -> Feed Fan-out Workers -> Redis Timeline Cache (`ZSET` of `(post_id, timestamp)` capped at 800 items per active user).\n• Trade-offs: Hybrid Fan-out (Push for users < 10,000 followers; Pull at read time for celebrity accounts > 10,000 followers).\n\n=== DESIGN 6: YOUTUBE ===\n• Requirements: Upload multi-GB videos, stream smoothly across variable mobile/desktop networks, count views/likes at scale.\n• Architecture: Client uploads chunks via Presigned S3 Multipart Upload -> Kafka triggers Transcoding Orchestrator -> Worker DAG splits video into GOP segments, transcodes into 360p/720p/1080p/4K HLS (`.m3u8` manifest + `.ts`/`.m4s` segments) -> Origin S3 -> Edge CDN POPs.\n• Bottlenecks & Trade-offs: Pre-transcoding every resolution costs CPU/storage; transcode popular resolutions immediately and cold resolutions on-demand.",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class HybridFeedMerger {
    public record Post(long postId, long authorId, long timestampMs) {}

    // Merge precomputed push feed with celebrity pull feeds using a Max-Heap
    public static List<Post> mergeTimelines(List<List<Post>> sortedFeeds, int limit) {
        PriorityQueue<Iterator<Post>> pq = new PriorityQueue<>();
        PriorityQueue<Post> maxHeap = new PriorityQueue<>(
            (a, b) -> Long.compare(b.timestampMs(), a.timestampMs())
        );
        for (List<Post> feed : sortedFeeds) {
            maxHeap.addAll(feed);
        }
        List<Post> result = new ArrayList<>();
        while (!maxHeap.isEmpty() && result.size() < limit) {
            result.add(maxHeap.poll());
        }
        return result;
    }
}`,
          timeComplexity: "O(K log M) merging M celebrity feeds for top K posts",
          spaceComplexity: "Redis ZSET storing only 800 post IDs (8 bytes each) per active user",
          commonMistakes: [
            "Routing multi-megabyte image or gigabyte video bytes through your application servers instead of issuing S3 Presigned URLs for direct client-to-object-storage upload.",
          ],
          interviewQuestions: [
            {
              question:
                "Follow-up: How does Adaptive Bitrate Streaming (HLS/DASH) prevent video buffering when a user's cellular signal drops?",
              answer:
                "The video is split into 2–4 second independent segments encoded at multiple bitrates. The client player monitors download throughput on each segment and seamlessly requests the next segment at a lower or higher resolution from the `.m3u8` manifest.",
            },
          ],
          practiceProblems: [
            {
              title: "System Design Primer — Design Pastebin / Media Sharing",
              difficulty: "Medium",
              url: "https://github.com/donnemartin/system-design-primer/tree/master/solutions/system_design/pastebin",
              platform: "GitHub",
            },
          ],
        },
        {
          topicId: "sd-ch9-t4",
          title:
            "7. Design Ride Booking System (Uber) & 8. Design Distributed File Storage (Dropbox / S3)",
          definition:
            "Walkthrough 7 (Ride Booking): Real-time geospatial indexing (QuadTree / Uber H3 hexagonal grid), driver location ingestion, and distributed dispatch locking.\nWalkthrough 8 (Distributed File Storage): Content-addressable 4MB block chunking, SHA-256 deduplication, delta sync, and metadata ACID consistency.",
          intuition:
            "In Uber, querying `WHERE lat BETWEEN ... AND lng BETWEEN ...` on millions of moving drivers every 4 seconds crushes a B-Tree index. Partitioning Earth into hierarchical Uber H3 hexagons or Geohashes in Redis turns proximity search into O(1) cell lookups.",
          explanation:
            "=== DESIGN 7: RIDE BOOKING SYSTEM (UBER) ===\n• Requirements: 5M drivers sending GPS pings every 4s (~1.25M write QPS), match rider with nearest available driver in <2s, prevent double-dispatching the same driver, calculate ETA.\n• Architecture: Driver App --WebSocket/gRPC--> Location Ingestion Service -> Redis Geo / H3 Cell Index (in-memory current state) + Kafka -> Cassandra (historical trip breadcrumbs). Rider Request -> Ride Matching Service -> Queries adjacent H3 cells -> Acquires Redis Distributed Lock (`SET driver:{id}:lock NX EX 15`) while driver has 15s to accept.\n\n=== DESIGN 8: DISTRIBUTED FILE STORAGE (DROPBOX / GOOGLE DRIVE) ===\n• Requirements: Sync files up to 50GB across devices, resume interrupted uploads, version history, deduplicate identical blocks, share folders.\n• Architecture: Desktop/Mobile Client Chunker (splits file into 4MB blocks via Rabin Fingerprinting, computes SHA-256 hash per block) -> Metadata Service (sharded PostgreSQL tracking `files`, `file_versions`, `block_manifests`) -> Checks which block hashes already exist (deduplication!) -> Uploads only modified/new 4MB blocks to S3 with 3x cross-AZ replication -> Notification Service (SSE/Long-Polling) alerts other linked devices to pull new blocks.",
          codeLanguage: "java",
          codeExample: `import java.security.MessageDigest;
import java.util.*;

public class ContentAddressableChunker {
    public static final int CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB

    public static String sha256Hex(byte[] data, int offset, int length) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        digest.update(data, offset, length);
        byte[] hash = digest.digest();
        StringBuilder hex = new StringBuilder(hash.length * 2);
        for (byte b : hash) hex.append(String.format("%02x", b));
        return hex.toString();
    }
}`,
          timeComplexity: "O(1) H3 cell lookup; O(changed blocks) delta file sync",
          spaceComplexity: "Content-addressed block deduplication saves 30-50% object storage",
          commonMistakes: [
            "Re-uploading an entire 2GB file in Dropbox when the user edits 1 kilobyte, instead of splitting files into 4MB content-addressed blocks.",
          ],
          interviewQuestions: [
            {
              question:
                "Follow-up: In Uber, how do you prevent two concurrent ride requests from dispatching the exact same driver?",
              answer:
                "Use an atomic Redis reservation key (`SET lock:driver:{driverId} {rideId} NX EX 15`) or compare-and-swap on the driver's status (`AVAILABLE -> OFFERED`) before sending the push offer to the driver.",
            },
          ],
          practiceProblems: [
            {
              title: "Design File System",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/design-file-system/",
              platform: "LeetCode",
            },
          ],
        },
      ],
      quiz: {
        quizId: "sd-ch9-quiz",
        title: "Real-World System Design Architecture Quiz",
        questions: [
          {
            id: "q1",
            type: "scenario",
            prompt:
              "In a Dropbox / Distributed File Storage system, why does the client split a 1GB file into 4MB chunks identified by their SHA-256 hash?",
            options: [
              "Because HTTP does not support payloads larger than 4MB",
              "To enable parallel chunk uploads, resumable transfers, block-level deduplication, and delta sync when only part of the file changes",
              "To bypass TLS encryption",
              "So files can be stored directly inside Redis RAM",
            ],
            correctIndex: 1,
            topic: "Distributed File Storage",
            explanation:
              "4MB content-addressable chunks allow uploading only modified blocks (delta sync), resuming failed uploads from the last chunk, and deduplicating identical blocks.",
          },
          {
            id: "q2",
            type: "scenario",
            prompt:
              "Why does Instagram/Twitter use a Hybrid Fan-out model instead of pure Fan-out-on-Write for every user?",
            options: [
              "Because Redis does not support sorted sets",
              "Because when a celebrity with 50 million followers posts, Fan-out-on-Write would trigger 50 million immediate cache writes (hot key / write amplification delay)",
              "Because Fan-out-on-Read requires zero databases",
              "To avoid using a CDN",
            ],
            correctIndex: 1,
            topic: "News Feed Architecture",
            explanation:
              "Pure Fan-out-on-Write creates massive write amplification for accounts with millions of followers; merging celebrity posts on read eliminates the fan-out backlog.",
          },
        ],
      },
    },
  ],
  questionBank: [
    {
      questionId: "sd-qb-1",
      difficulty: "Beginner",
      topic: "Caching & Databases",
      question:
        "Walk through the Cache-Aside pattern for both a read request and a write request, and explain why deleting the cache key on write is preferred over updating it.",
      expectedConcepts: ["Cache-Aside", "Cache Miss", "TTL", "Cache Invalidation", "Race Condition"],
      explanation:
        "On read: check cache -> if miss, query DB, write to cache with TTL, return. On write: update DB first, then delete the cache key.",
      sampleAnswer:
        "In Cache-Aside, reads check Redis first; on a cache miss the service reads from the database, populates Redis with a TTL, and returns the data. On writes, the service updates the database and invalidates (`DEL`) the Redis key rather than overwriting it, avoiding race conditions where two concurrent writers update the DB and cache in opposite orders.",
      followUpQuestions: [
        "How do you prevent a cache stampede when a very popular cache key expires under 50,000 QPS?",
      ],
    },
    {
      questionId: "sd-qb-2",
      difficulty: "Intermediate",
      topic: "Rate Limiting & Resilience",
      question:
        "Compare Token Bucket and Sliding Window Counter for a distributed API Rate Limiter backed by Redis.",
      expectedConcepts: ["Token Bucket", "Burst Capacity", "Refill Rate", "Sliding Window", "Redis Lua Script"],
      explanation:
        "Token Bucket naturally permits short bursts up to bucket capacity while enforcing long-term average rate; Sliding Window Counter weights the previous fixed window and current window to prevent boundary spikes.",
      sampleAnswer:
        "Token Bucket stores `(tokens, lastRefillTs)` per user and refills at rate `r` up to `capacity`, allowing legitimate short bursts. Sliding Window Counter approximates a rolling window using `currentCount + prevCount * overlapRatio`. In Redis, both must execute inside an atomic Lua script so read-modify-write operations are race-free.",
      followUpQuestions: [
        "What should your API Gateway do if the Redis cluster backing the rate limiter becomes temporarily unreachable?",
      ],
    },
    {
      questionId: "sd-qb-3",
      difficulty: "Advanced",
      topic: "Distributed Transactions & Messaging",
      question:
        "How do you guarantee reliable event publishing to Kafka when a microservice updates its PostgreSQL database without using distributed Two-Phase Commit (2PC)?",
      expectedConcepts: ["Transactional Outbox Pattern", "ACID Transaction", "CDC / Debezium", "At-Least-Once Delivery", "Idempotent Consumer"],
      explanation:
        "Writing to PostgreSQL and publishing to Kafka directly is a dual write that can leave systems inconsistent on partial failure. The Transactional Outbox Pattern solves this.",
      sampleAnswer:
        "Use the Transactional Outbox Pattern: insert both the domain record (e.g., `orders`) and an `outbox_events` record inside the same local PostgreSQL ACID transaction. A Change Data Capture (CDC) connector (such as Debezium) or polling relay reads committed outbox rows and publishes them to Kafka with at-least-once delivery, while downstream consumers deduplicate by `event_id`.",
      followUpQuestions: [
        "How do downstream consumers guarantee idempotency when receiving duplicate Kafka messages?",
      ],
    },
  ],
};
