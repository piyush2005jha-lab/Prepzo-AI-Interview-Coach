/**
 * RESOURCE 5 — TECHNICAL INTERVIEW PLAYBOOK
 * Complete 8-Chapter CS Fundamentals (OOP, DBMS, OS, CN, Java), Project & Behavioral Interview Playbook
 */

export const playbookResource = {
  id: 5,
  slug: "technical-interview-playbook",
  category: "Interview Prep",
  type: "PLAYBOOK",
  title: "Technical Interview Playbook",
  description:
    "A practical framework for communicating your approach, solving problems and handling follow-ups.",
  topics: "Communication · Strategy · Confidence",
  level: "ALL LEVELS",
  time: "20 min",
  estimatedHours: "14 hrs full mastery",
  icon: "✦",
  tags: [
    "Interview Prep",
    "OOP",
    "SOLID Principles",
    "Design Patterns",
    "DBMS",
    "Normalization",
    "ACID",
    "Deadlocks",
    "Operating Systems",
    "Processes vs Threads",
    "Mutex vs Semaphore",
    "Virtual Memory",
    "Paging",
    "Computer Networks",
    "OSI Model",
    "TCP/IP",
    "Java",
    "JVM",
    "Garbage Collection",
    "Multithreading",
    "STAR Method",
    "Behavioral",
    "Communication",
  ],
  externalReferences: [
    {
      title: "Oracle Java Tutorials — Object-Oriented Programming & Concurrency",
      url: "https://docs.oracle.com/javase/tutorial/java/concepts/index.html",
      source: "Official Java Documentation",
    },
    {
      title: "PostgreSQL Transaction Isolation Documentation",
      url: "https://www.postgresql.org/docs/current/transaction-iso.html",
      source: "PostgreSQL Documentation",
    },
    {
      title: "MDN Web Docs — HTTP & Network Security",
      url: "https://developer.mozilla.org/en-US/docs/Web/HTTP",
      source: "MDN Web Docs",
    },
  ],
  chapters: [
    {
      chapterId: "pb-ch-1",
      number: 1,
      title: "Chapter 1 — Object-Oriented Programming",
      estimatedMinutes: 45,
      summary:
        "Master Classes & Objects, the 4 Pillars of OOP (Encapsulation, Inheritance, Polymorphism, Abstraction), Interfaces vs Abstract Classes, Composition over Inheritance, SOLID Principles, and Gang-of-Four Design Patterns in Java.",
      revisionSummary: [
        "Favor Composition over Inheritance ('has-a' over 'is-a') to avoid fragile base-class coupling and enable runtime strategy swapping.",
        "SOLID: Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion.",
      ],
      topics: [
        {
          topicId: "pb-ch1-t1",
          title:
            "Four Pillars of OOP, Interfaces vs Abstract Classes, Composition, SOLID & Design Patterns",
          definition:
            "Object-Oriented Programming models software around objects encapsulating state (fields) and behavior (methods) behind well-defined contracts.",
          intuition:
            "Polymorphism + Dependency Inversion allow your `CheckoutService` to depend on a `PaymentGateway` interface rather than `StripeClient`, so adding `RazorpayClient` requires zero changes to `CheckoutService` (Open/Closed Principle).",
          explanation:
            "1. Encapsulation: Private fields + invariant-enforcing methods.\n2. Abstraction: Hide implementation details behind `interface` (contract for what a class can do; supports multiple implementation) or `abstract class` (shared state + constructor + template methods for closely related classes).\n3. Polymorphism: Compile-time method overloading vs Runtime dynamic method dispatch (`@Override`).\n4. Core Design Patterns: Strategy, Factory, Builder, Observer, Decorator, and Thread-Safe Singleton (`enum` or Bill Pugh holder).",
          codeLanguage: "java",
          codeExample: `// SOLID + Strategy Pattern + Thread-Safe Singleton in Java
public class OopAndPatternsDemo {

    // 1. Strategy Interface (Open/Closed + Dependency Inversion)
    public interface ScoringStrategy {
        int calculateScore(int technical, int communication);
    }

    public static class WeightedScoringStrategy implements ScoringStrategy {
        @Override
        public int calculateScore(int technical, int communication) {
            return (int) Math.round(technical * 0.7 + communication * 0.3);
        }
    }

    // 2. Composition over Inheritance
    public static class InterviewEvaluator {
        private final ScoringStrategy strategy;
        public InterviewEvaluator(ScoringStrategy strategy) {
            this.strategy = strategy;
        }
        public int evaluate(int tech, int comm) {
            return strategy.calculateScore(tech, comm);
        }
    }

    // 3. Thread-Safe Lazy Singleton (Initialization-on-Demand Holder Idiom)
    public static class ConfigManager {
        private ConfigManager() {}
        private static class Holder {
            private static final ConfigManager INSTANCE = new ConfigManager();
        }
        public static ConfigManager getInstance() {
            return Holder.INSTANCE;
        }
    }
}`,
          timeComplexity: "O(1) virtual method table (vtable) dispatch in JVM",
          spaceComplexity: "Object header (12-16 bytes) + aligned fields on heap",
          commonMistakes: [
            "Writing a Double-Checked Locking Singleton in Java without declaring the `instance` field `volatile`, which allows another thread to observe a partially constructed object due to instruction reordering.",
          ],
          interviewQuestions: [
            {
              question:
                "Why must the `instance` variable be declared `volatile` in Java Double-Checked Locking Singleton?",
              answer:
                "`instance = new Singleton()` performs 3 steps: (1) allocate memory, (2) invoke constructor, (3) assign reference to `instance`. Without `volatile`, the JVM/CPU can reorder steps (2) and (3), allowing a second thread to see `instance != null` before the constructor finishes.",
            },
          ],
          practiceProblems: [
            {
              title: "Design Parking Lot / OOD Principles Reference",
              difficulty: "Medium",
              url: "https://github.com/donnemartin/system-design-primer#object-oriented-design-interview-questions-with-solutions",
              platform: "GitHub",
            },
          ],
        },
      ],
      quiz: {
        quizId: "pb-ch1-quiz",
        title: "OOP, SOLID & Java Design Patterns Quiz",
        questions: [
          {
            id: "q1",
            type: "java",
            prompt:
              "Which SOLID principle is violated if a `Square` subclass extends `Rectangle` and overrides `setWidth(w)` to also change `height = w`, breaking callers that expect `rect.setWidth(5); rect.setHeight(4); assert rect.area() == 20`?",
            options: [
              "Single Responsibility Principle",
              "Liskov Substitution Principle (LSP)",
              "Interface Segregation Principle",
              "Dependency Inversion Principle",
            ],
            correctIndex: 1,
            topic: "SOLID Principles",
            explanation:
              "Liskov Substitution Principle states that subtypes must be substitutable for their base types without altering the correctness invariants expected by callers.",
          },
        ],
      },
    },
    {
      chapterId: "pb-ch-2",
      number: 2,
      title: "Chapter 2 — DBMS",
      estimatedMinutes: 40,
      summary:
        "Master ER modeling, Super/Candidate/Primary/Foreign/Composite keys, Normalization (1NF, 2NF, 3NF, BCNF), SQL joins & window functions, B+ Tree indexing, ACID transactions, isolation levels, and database deadlocks.",
      revisionSummary: [
        "1NF: Atomic values; 2NF: 1NF + no partial dependency on a composite primary key; 3NF: 2NF + no transitive dependency (`non-key -> non-key`); BCNF: Every determinant `X -> Y` has `X` as a superkey.",
      ],
      topics: [
        {
          topicId: "pb-ch2-t1",
          title:
            "ER Models, Keys, Normalization (1NF–BCNF), Joins, Indexing, ACID, Isolation & Deadlocks",
          definition:
            "Database Management Systems enforce schema integrity, eliminate update/insert/delete anomalies through normalization, and guarantee concurrent ACID execution.",
          intuition:
            "Remembering 3NF is simple: 'Every non-key attribute must provide a fact about the key, the whole key (2NF), and nothing but the key (3NF), so help me Codd.'",
          explanation:
            "Why B+ Trees over binary search trees or B-Trees for disk indexes? B+ Trees have a high branching factor (100–500 keys per 16KB page, keeping height <= 3–4 for 100M rows), store data pointers ONLY in leaf nodes (maximizing internal node fan-out), and link leaf nodes in a doubly linked list for fast sequential range scans (`BETWEEN`, `ORDER BY`).",
          codeLanguage: "sql",
          codeExample: `-- Top-N per Category using DENSE_RANK() Window Function
WITH RankedScores AS (
    SELECT
        user_id,
        track,
        score,
        DENSE_RANK() OVER (PARTITION BY track ORDER BY score DESC) AS rnk
    FROM interview_sessions
    WHERE status = 'completed'
)
SELECT user_id, track, score, rnk
FROM RankedScores
WHERE rnk <= 3;`,
          timeComplexity: "O(log_B N) disk page reads in B+ Tree",
          spaceComplexity: "16KB disk pages cached in Buffer Pool",
          commonMistakes: [
            "Using `RANK()` or `ROW_NUMBER()` when the interviewer asks for the Nth distinct highest salary with ties (use `DENSE_RANK()`).",
          ],
          interviewQuestions: [
            {
              question:
                "Why do relational databases prefer B+ Trees over B-Trees for table indexes?",
              answer:
                "In a B-Tree, internal nodes store both keys and row data payloads, reducing how many keys fit in a 16KB disk page. In a B+ Tree, internal nodes store ONLY routing keys (higher fan-out, shallower tree height), and all leaf nodes are linked sequentially for fast range queries.",
            },
          ],
          practiceProblems: [
            {
              title: "Department Top Three Salaries (DENSE_RANK)",
              difficulty: "Hard",
              url: "https://leetcode.com/problems/department-top-three-salaries/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "pb-ch-3",
      number: 3,
      title: "Chapter 3 — Operating Systems",
      estimatedMinutes: 45,
      summary:
        "Master Processes vs Threads, CPU scheduling (FCFS, SJF, Round Robin, CFS), context switching, Mutex vs Semaphore, the 4 Coffman Deadlock conditions, virtual memory, paging, TLB, and page replacement (LRU).",
      revisionSummary: [
        "Four Coffman conditions for Deadlock (all 4 must hold simultaneously): Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait. Break Circular Wait by acquiring locks in a global ascending order.",
        "A Mutex has thread ownership (only the locking thread can unlock it); a Counting Semaphore signals resource availability across threads.",
      ],
      topics: [
        {
          topicId: "pb-ch3-t1",
          title:
            "Processes vs Threads, Scheduling, Synchronization, Deadlocks, Virtual Memory & Paging",
          definition:
            "An Operating System manages hardware resources, isolates process address spaces via virtual memory, schedules CPU execution, and coordinates synchronization primitives.",
          intuition:
            "Processes have isolated virtual address spaces (Code, Data, Heap, Stack, Page Table) so a crash in one process does not corrupt another; threads within the same process share Code, Data, Heap, and open file descriptors while each thread has its own Stack and CPU registers.",
          explanation:
            "Virtual Memory & Paging: CPU generates a Virtual Address `(Page Number, Offset)`. It checks the hardware Translation Lookaside Buffer (TLB) cache first; on a TLB miss, it walks the multi-level Page Table in RAM to find the Physical Frame. If the page is on disk (`Swap`), a Page Fault interrupt loads it into RAM, evicting a victim page via LRU/Clock algorithm.",
          codeLanguage: "java",
          codeExample: `import java.util.concurrent.locks.ReentrantLock;

public class DeadlockFreeTransfer {
    public static class Account {
        final int id;
        int balance;
        final ReentrantLock lock = new ReentrantLock();
        public Account(int id, int balance) { this.id = id; this.balance = balance; }
    }

    // Breaks Coffman Circular Wait condition by always locking lower ID first
    public static void transfer(Account from, Account to, int amount) {
        Account first = from.id < to.id ? from : to;
        Account second = from.id < to.id ? to : from;

        first.lock.lock();
        try {
            second.lock.lock();
            try {
                if (from.balance >= amount) {
                    from.balance -= amount;
                    to.balance += amount;
                }
            } finally {
                second.lock.unlock();
            }
        } finally {
            first.lock.unlock();
        }
    }
}`,
          timeComplexity: "O(1) TLB hit (~1ns) vs page table walk (~50ns) vs disk page fault (~5ms)",
          spaceComplexity: "4KB standard virtual memory page frame",
          commonMistakes: [
            "Confusing a Mutex (binary ownership lock) with a Binary Semaphore (signaling mechanism where one thread can `release()` what another thread `acquire()`d).",
          ],
          interviewQuestions: [
            {
              question:
                "Why is a Thread context switch faster than a Process context switch?",
              answer:
                "Switching threads within the same process only saves/restores CPU registers and stack pointers while keeping the same virtual memory address space. Switching processes also flushes or switches the Page Table register (`CR3`) and invalidates non-tagged TLB entries, causing cold cache/TLB misses.",
            },
          ],
          practiceProblems: [
            {
              title: "The Dining Philosophers (Concurrency & Deadlock Prevention)",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/the-dining-philosophers/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "pb-ch-4",
      number: 4,
      title: "Chapter 4 — Computer Networks",
      estimatedMinutes: 40,
      summary:
        "Master the 7-layer OSI model vs 4-layer TCP/IP stack, TCP 3-way handshake & congestion control, UDP, DNS, HTTP/HTTPS TLS handshake, IPv4/IPv6 CIDR subnetting, ARP, NAT, and BGP/OSPF routing.",
      revisionSummary: [
        "What happens when you type `https://prepzo.ai` in a browser? DNS resolution -> TCP 3-way handshake (`SYN`, `SYN-ACK`, `ACK`) -> TLS 1.3 handshake -> HTTP `GET` request -> Server response -> Browser Critical Rendering Path.",
      ],
      topics: [
        {
          topicId: "pb-ch4-t1",
          title:
            "OSI & TCP/IP Models, TCP vs UDP, DNS, HTTP/HTTPS, Subnetting, ARP, NAT & Routing",
          definition:
            "Computer networks encapsulate data across protocol layers: Application (HTTP/DNS) -> Transport (TCP/UDP Segments) -> Network (IP Packets) -> Data Link (Ethernet Frames, MAC/ARP) -> Physical (Bits).",
          intuition:
            "IP routes packets from host to host across routers using logical IP addresses (Network layer), while ARP + Ethernet deliver frames hop-by-hop within a local subnet using hardware MAC addresses (Data Link layer).",
          explanation:
            "1. CIDR Subnetting: `/24` means 24 network bits and `32 - 24 = 8` host bits (`2^8 - 2 = 254` usable host IPs, subtracting network address `.0` and broadcast `.255`).\n2. NAT (Network Address Translation): Translates private LAN IPs (`10.0.0.0/8`, `192.168.0.0/16`) and ephemeral ports into a router's public IP.",
          codeLanguage: "java",
          codeExample: `public class CidrSubnetCalculator {
    public static int usableHosts(int prefixLength) {
        if (prefixLength < 0 || prefixLength > 30) return 0;
        int hostBits = 32 - prefixLength;
        return (1 << hostBits) - 2; // Subtract Network ID and Broadcast address
    }

    public static void main(String[] args) {
        System.out.println("/24 usable hosts: " + usableHosts(24)); // 254
        System.out.println("/26 usable hosts: " + usableHosts(26)); // 62
    }
}`,
          timeComplexity: "1 RTT for TCP 3-way handshake + 1 RTT for TLS 1.3 handshake",
          spaceComplexity: "20-byte TCP header vs 8-byte UDP header",
          commonMistakes: [
            "Forgetting to subtract 2 (Network address and Broadcast address) when calculating usable host IPs in an IPv4 CIDR block.",
          ],
          interviewQuestions: [
            {
              question:
                "Why does TCP closing use a 4-way handshake (`FIN`/`ACK`/`FIN`/`ACK`) with a `TIME_WAIT` state?",
              answer:
                "TCP connections are full-duplex, so each direction must be closed independently. `TIME_WAIT` (2x Maximum Segment Lifetime) ensures delayed packets from the old connection don't get misinterpreted by a new connection reusing the same `(srcIP, srcPort, dstIP, dstPort)` tuple, and ensures the final `ACK` reaches the peer.",
            },
          ],
          practiceProblems: [
            {
              title: "Validate IP Address",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/validate-ip-address/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "pb-ch-5",
      number: 5,
      title: "Chapter 5 — Java Interview Preparation",
      estimatedMinutes: 45,
      summary:
        "Master JVM architecture (ClassLoader, Heap Eden/Survivor/Old Gen, Stack, Metaspace), Garbage Collection (G1GC, ZGC), Collections Framework, `HashMap` vs `ConcurrentHashMap`, String Pool, Checked vs Unchecked Exceptions, Multithreading (`ExecutorService`, `CompletableFuture`), and Java 8+ Streams.",
      revisionSummary: [
        "Always override BOTH `equals()` and `hashCode()` together: if `a.equals(b)` is true, `a.hashCode() == b.hashCode()` MUST be true.",
        "String literals reside in the Heap String Pool; `new String(\"abc\")` forces a new Heap object unless `.intern()` is called.",
      ],
      topics: [
        {
          topicId: "pb-ch5-t1",
          title:
            "JVM Memory, Garbage Collection, HashMap & ConcurrentHashMap, String Pool, Multithreading & Streams",
          definition:
            "The Java Virtual Machine (JVM) executes bytecode with Just-In-Time (JIT) compilation, generational garbage collection, and a strongly specified Java Memory Model (JMM).",
          intuition:
            "Most objects die young: JVM Heap splits Young Generation (`Eden` + `S0` + `S1`, collected via fast copying Minor GC) from Old/Tenured Generation (collected via Major/Mixed GC in G1GC).",
          explanation:
            "`Hashtable` and `Collections.synchronizedMap` lock the entire map on every read/write. `ConcurrentHashMap` in Java 8+ uses lock-free CAS (`Compare-And-Swap`) for empty bucket insertion + fine-grained `synchronized` locking on only the first node of a specific bucket during updates, allowing concurrent lock-free `get()` reads (`volatile Node.val`).",
          codeLanguage: "java",
          codeExample: `import java.util.*;
import java.util.concurrent.*;
import java.util.stream.Collectors;

public class JavaCoreInterviewDemo {
    // Proper equals() and hashCode() contract using Java Record or Objects.hash
    public static final class CandidateKey {
        private final long id;
        private final String email;

        public CandidateKey(long id, String email) {
            this.id = id;
            this.email = Objects.requireNonNull(email);
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof CandidateKey that)) return false;
            return id == that.id && email.equals(that.email);
        }

        @Override
        public int hashCode() {
            return Objects.hash(id, email);
        }
    }

    // Java 8+ Stream pipeline: group & average scores by track
    public record Session(String track, int score) {}

    public static Map<String, Double> averageByTrack(List<Session> sessions) {
        return sessions.stream()
            .collect(Collectors.groupingBy(
                Session::track,
                Collectors.averagingInt(Session::score)
            ));
    }
}`,
          timeComplexity: "O(1) lock-free volatile read in ConcurrentHashMap.get()",
          spaceComplexity: "Eden -> Survivor -> Tenured Generational Heap",
          commonMistakes: [
            "Overriding `equals()` on a custom class used as a `HashMap` key without overriding `hashCode()`, causing `map.get(new Key(...))` to look in the wrong bucket and return `null`.",
          ],
          interviewQuestions: [
            {
              question:
                "Why does `ConcurrentHashMap` forbid `null` keys and `null` values whereas `HashMap` allows them?",
              answer:
                "In a single-threaded `HashMap`, if `map.get(k)` returns `null`, you can disambiguate whether the key is absent or mapped to `null` by calling `map.containsKey(k)`. In a concurrent map, another thread can insert or remove the key between `get(k)` and `containsKey(k)`, making `null` ambiguous.",
            },
          ],
          practiceProblems: [
            {
              title: "Print in Order (Java Concurrency Synchronization)",
              difficulty: "Easy",
              url: "https://leetcode.com/problems/print-in-order/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "pb-ch-6",
      number: 6,
      title: "Chapter 6 — Project Discussion",
      estimatedMinutes: 30,
      summary:
        "Learn how to pitch your resume projects with impact: 60-second elevator pitch, architectural deep-dive, database & API choices, technical trade-offs, debugging war stories, and demonstrating true engineering ownership.",
      revisionSummary: [
        "Structure your project introduction as: Problem & Scale -> Architecture & Your Specific Ownership -> Hardest Technical Bottleneck Solved -> Quantified Metric Impact.",
      ],
      topics: [
        {
          topicId: "pb-ch6-t1",
          title:
            "Project Pitch, Architecture Walkthrough, Trade-Offs, Debugging Stories & Ownership",
          definition:
            "The Project Deep-Dive evaluates whether you genuinely architected, debugged, and understood the trade-offs of the systems listed on your resume.",
          intuition:
            "Interviewers are not impressed by a laundry list of frameworks ('We used React, Node, Mongo'). They want to hear WHY you chose a compound index, HOW you fixed a race condition, or WHAT trade-off you made under a deadline.",
          explanation:
            "Prepare 2 deep debugging/architecture stories for your flagship project:\n• Story 1 (Data Consistency / Query Bug): Explain the symptom, how you inspected the raw DB queries/logs, the root cause (e.g., query filter mismatch on legacy documents or N+1 query), the fix (canonical service + compound index), and the regression test.\n• Story 2 (Performance / Reliability): Explain baseline latency/error rate, profiling method, architectural improvement, and before/after metrics.",
          codeLanguage: "text",
          codeExample: `60-SECOND PROJECT PITCH TEMPLATE (PREPZO EXAMPLE):
1. Context & Goal (10s): "I built Prepzo, a full-stack AI Interview Coach that conducts voice/code mocks, evaluates answers against multi-dimensional rubrics, and builds a personalized readiness roadmap."
2. Architecture & Ownership (20s): "I architected the Node.js/Express + MongoDB backend and React frontend, including a multi-provider AI evaluation engine (OpenAI/Anthropic/Perplexity) with strict JSON schema validation and deterministic fallback."
3. Technical Challenge & Trade-off (20s): "When legacy interview sessions lacked an explicit 'status' field, downstream analytics and achievement services drifted out of sync. I built a centralized Canonical Interview Service with idempotent reconciliation and compound ESR indexing."
4. Impact (10s): "This unified data consistency across all 5 analytics modules and kept dashboard/insight aggregation under 40ms with 200+ automated regression assertions."`,
          timeComplexity: "60-90 second crisp initial pitch; 5-10 min interactive deep-dive",
          spaceComplexity: "Prepare 2 architecture diagrams in mind",
          commonMistakes: [
            "Saying 'We built...' for 10 minutes without clarifying what YOU personally designed and implemented.",
          ],
          interviewQuestions: [
            {
              question:
                "If you had 2 more weeks to scale your project for 100x traffic, what would break first and how would you redesign it?",
              answer:
                "Identify the synchronous bottleneck first (e.g., synchronous LLM evaluation inside the HTTP request or uncached aggregation queries). Move LLM evaluation to an async job queue with SSE/WebSocket progress updates, add Redis caching keyed by `dataHash`, and partition the `interviews` collection by `userId`.",
            },
          ],
          practiceProblems: [],
        },
      ],
    },
    {
      chapterId: "pb-ch-7",
      number: 7,
      title: "Chapter 7 — Behavioral Interview",
      estimatedMinutes: 35,
      summary:
        "Master the STAR method (Situation, Task, Action, Result), 'Tell me about yourself', strengths & genuine weaknesses, engineering conflict resolution, ownership & leadership, failure & learning, and handling production pressure.",
      revisionSummary: [
        "Spend 60% of your STAR answer on the ACTION ('What I specifically analyzed, proposed, and built') and 20% on the quantified RESULT + learning.",
        "Never use a fake humblebrag weakness ('I work too hard'); share a real past skill or process gap and the concrete system you built to overcome it.",
      ],
      topics: [
        {
          topicId: "pb-ch7-t1",
          title:
            "STAR Method, Tell Me About Yourself, Conflict Resolution, Failure & Leadership",
          definition:
            "Behavioral interviews assess engineering maturity, psychological safety, ownership, communication under ambiguity, and alignment with team culture.",
          intuition:
            "In technical disagreements, strong engineers depersonalize the debate: they benchmark both approaches with data, compare latency/maintenance trade-offs against product requirements, and commit wholeheartedly once a decision is made.",
          explanation:
            "1. Tell Me About Yourself (Present -> Past -> Future in 75 seconds).\n2. Conflict Resolution: Emphasize active listening, shared engineering goals, small prototype/benchmark data, and blameless collaboration.\n3. Failure Story: Own the mistake without blaming teammates, explain the immediate mitigation, and detail the automated guardrail/test you added so that class of bug could never recur.",
          codeLanguage: "text",
          codeExample: `STAR STORY BLUEPRINT — CONFLICT RESOLUTION:
• Situation (15%): "During our analytics sprint, a teammate wanted to compute all skill percentiles on the fly in React, while I was concerned about payload size and mobile CPU lag for users with 100+ sessions."
• Task (10%): "We needed to align on an architecture without delaying the release."
• Action (55%): "Instead of arguing opinions, I seeded a test account with 150 mock sessions and profiled both approaches. The client-side approach transferred 1.8MB of raw transcripts per load. I paired with my teammate to move the aggregation into a backend service with a lightweight summary payload and deep-link evidence endpoints."
• Result (20%): "Payload size dropped by 94% (to 95KB), initial render stayed under 60ms, and we shipped on schedule with full unit test coverage."`,
          timeComplexity: "90-120 seconds per behavioral response",
          spaceComplexity: "5 core STAR stories mapped across leadership principles",
          commonMistakes: [
            "Spending 2 minutes on background context (Situation) and rushing through the Action and Result in 10 seconds.",
          ],
          interviewQuestions: [
            {
              question:
                "Tell me about a time you made a mistake in code or missed a deadline. How did you handle it?",
              answer:
                "State the mistake candidly early in the response, explain how you communicated proactively to stakeholders, describe the root-cause fix, and highlight the permanent process/test improvement you instituted afterward.",
            },
          ],
          practiceProblems: [],
        },
      ],
    },
    {
      chapterId: "pb-ch-8",
      number: 8,
      title: "Chapter 8 — Interview Strategy",
      estimatedMinutes: 30,
      summary:
        "Master the 6-step coding interview protocol: clarifying constraints, thinking aloud, contrasting brute-force vs optimal approaches, writing clean modular code, dry-running edge cases, and handling unfamiliar problems.",
      revisionSummary: [
        "Never start typing code in the first 60 seconds. Follow: Clarify -> Example & Edge Cases -> Brute Force -> Optimal Approach + Complexity Sign-off -> Code -> Dry Run.",
      ],
      topics: [
        {
          topicId: "pb-ch8-t1",
          title:
            "Clarifying Questions, Explaining Approaches, Communicating Complexity & Handling Unknowns",
          definition:
            "Interview strategy is the structured communication framework that turns problem-solving into a collaborative engineering discussion with your interviewer.",
          intuition:
            "Your interviewer cannot grade thoughts you keep silent. Verbalizing your invariants ('Since the array has only positive integers, the window sum is monotonic, so we can use a two-pointer sliding window in O(n)') earns strong problem-solving signals even before you finish coding.",
          explanation:
            "When stuck on an unfamiliar problem:\n1. Work through a small concrete example of size 4–5 by hand.\n2. State the naive brute-force solution and its complexity (`O(n^2)` or `O(2^n)`) to establish a baseline.\n3. Ask: 'Where is the repeated work?' — Can sorting (`O(n log n)`), a HashMap (`O(1)` lookup), a Monotonic Stack, Binary Search on Answer, or DP memoization eliminate the inner loop?\n4. Always dry-run your code line-by-line with an edge case (`empty`, `1 element`, `all duplicates`, `negative numbers`) before saying 'I'm done'.",
          codeLanguage: "text",
          codeExample: `THE 6-STEP LIVE CODING CHECKLIST:
[Step 1 - Clarify (2 min)]: Input size N? Value range/negatives? Duplicates allowed? Sorted? Fit in memory?
[Step 2 - Examples (2 min)]: Trace 1 normal case + 2 edge cases (n=1, duplicates/negatives).
[Step 3 - Approach (4 min)]: State Brute Force O(...) -> Explain Optimal Pattern + Time O(...) & Space O(...).
[Step 4 - Code (15 min)]: Use descriptive variable names (left, right, windowSum) and helper methods.
[Step 5 - Dry Run (4 min)]: Trace variable values on a 4-element test case to catch off-by-one bugs.
[Step 6 - Trade-offs (3 min)]: Discuss concurrency, streaming input, or memory-vs-speed trade-offs.`,
          timeComplexity: "30-45 minute structured coding round pacing",
          spaceComplexity: "Clear whiteboard / editor state table",
          commonMistakes: [
            "Going silent for 5 minutes when stuck instead of thinking aloud and collaborating with the interviewer's hints.",
            "Rushing to click 'Run' or declaring 'Done!' without dry-running boundary indices (`lo <= hi`, `i < n - 1`).",
          ],
          interviewQuestions: [
            {
              question:
                "What clarifying questions should you always ask when given an array or graph coding problem?",
              answer:
                "For arrays: What is the length range `n`? Can elements be negative or zero? Are there duplicates? Is it sorted? Can I modify the input in-place? For graphs: Is it directed or undirected? Connected or disconnected? Can there be self-loops, parallel edges,cycles, or negative edge weights?",
            },
          ],
          practiceProblems: [],
        },
      ],
    },
  ],
  questionBank: [
    {
      questionId: "pb-qb-1",
      difficulty: "Beginner",
      topic: "OOP & Java Fundamentals",
      question:
        "Explain the four pillars of Object-Oriented Programming and when to choose Composition over Inheritance.",
      expectedConcepts: ["Encapsulation", "Abstraction", "Inheritance", "Polymorphism", "Composition over Inheritance"],
      explanation:
        "Encapsulation bundles state with invariant guards; Abstraction exposes contracts; Inheritance reuses base types; Polymorphism dispatches behavior dynamically.",
      sampleAnswer:
        "The four pillars are Encapsulation (hiding internal state behind methods), Abstraction (exposing clean interfaces while hiding implementation details), Inheritance (deriving specialized classes from a base class), and Polymorphism (invoking overridden methods via base interfaces at runtime). Prefer Composition over Inheritance when behavior needs to vary at runtime or across unrelated hierarchies, avoiding tight coupling to a superclass implementation.",
      followUpQuestions: [
        "How does the Strategy Pattern demonstrate Composition over Inheritance?",
      ],
    },
    {
      questionId: "pb-qb-2",
      difficulty: "Intermediate",
      topic: "Operating Systems & Concurrency",
      question:
        "What are the four necessary conditions for a Deadlock (Coffman conditions), and what is the most practical way to prevent deadlocks in production code?",
      expectedConcepts: ["Mutual Exclusion", "Hold and Wait", "No Preemption", "Circular Wait", "Global Lock Ordering"],
      explanation:
        "A deadlock occurs only if all four Coffman conditions hold simultaneously; breaking any single condition makes deadlock impossible.",
      sampleAnswer:
        "The four Coffman conditions are Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait. In production software, the most practical way to prevent deadlocks is to eliminate Circular Wait by enforcing a strict global lock acquisition order (for example, always locking Account IDs or row primary keys in ascending numerical order).",
      followUpQuestions: [
        "How do database engines handle deadlocks if lock ordering cannot be predetermined across ad-hoc statements?",
      ],
    },
    {
      questionId: "pb-qb-3",
      difficulty: "Advanced",
      topic: "Java Internals & Concurrency",
      question:
        "Explain how `ConcurrentHashMap` in Java 8+ achieves high multi-threaded throughput compared to `Hashtable` or `Collections.synchronizedMap`.",
      expectedConcepts: ["CAS (Compare-And-Swap)", "Fine-Grained Bucket Locking", "Volatile Reads", "Red-Black Tree"],
      explanation:
        "`Hashtable` locks the entire table on every operation; `ConcurrentHashMap` uses lock-free volatile reads, CAS for empty buckets, and per-bucket head synchronization.",
      sampleAnswer:
        "Unlike `Hashtable`, which synchronizes every method on a single table-wide monitor lock, Java 8+ `ConcurrentHashMap` performs `get()` reads completely lock-free using `volatile` reads on `Node.val` and `Node.next`. For writes (`put`), if the target bucket is empty it inserts via atomic `CAS`; if a collision exists, it synchronizes only on the first node of that specific bucket while other buckets remain concurrently writable.",
      followUpQuestions: [
        "Why is `map.put(k, map.get(k) + 1)` still a race condition on `ConcurrentHashMap`, and which method should you use instead?",
      ],
    },
  ],
};
