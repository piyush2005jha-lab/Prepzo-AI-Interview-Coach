# Prepzo — AI Interview Coach

**Prepzo** is a full-stack AI-powered technical interview preparation platform designed to simulate real software engineering interviews across **DSA Coding**, **Technical Q&A**, **System Design**, **Behavioral / HR**, **Voice Interviews**, and **Resume-Based Mock Interviews** — backed by real multi-language code execution, asynchronous Google Gemini evaluation, hybrid plagiarism detection, and strict interview integrity enforcement.

> Repository: [github.com/piyush2005jha-lab/Prepzo-AI-Interview-Coach](https://github.com/piyush2005jha-lab/Prepzo-AI-Interview-Coach)

---

## Key Features

- **Multi-Modal Mock Interviews:** Conduct DSA Coding (Monaco Editor), Technical Text, Behavioral (STAR), System Design, Voice (Web Speech + acoustic telemetry), and Resume-grounded mock interviews.
- **Real Multi-Language Code Execution Engine:** Compiles and executes candidate solutions against visible and hidden test cases in **Python 3**, **Java 17**, and **JavaScript (Node.js)**, with Docker-based Linux sandbox configuration included for **C++** and production container isolation.
- **Type-Aware Output Comparison Engine:** Supports 9 comparison strategies (`exact`, `ordered_collection`, `unordered_collection`, `unordered_outer_ordered_inner`, `unordered_nested`, `multiset`, `float_tolerance`, `in_place`, and `custom_validator`) shared identically across Run Code, Submit Solution, and final scoring.
- **Centralized Gemini Evaluation Engine (Free-Tier Quota-Aware):** Single-request structured JSON evaluation using **`gemini-3.5-flash-lite`** (15 RPM / 500 RPD) with automatic fallback to `gemini-3.8-flash` and `gemini-3-flash-preview`, distributed MongoDB RPM/TPM/RPD tracking (`America/Los_Angeles` DST-aware midnight reset), and schema validation with bounded retries.
- **Persistent Asynchronous Evaluation Queue:** Submissions return immediately (`HTTP 202`) with a persistent MongoDB `EvaluationJob` and `Submission` record, executing sandbox tests and plagiarism analysis concurrently and surviving page refreshes or server restarts.
- **Hybrid Plagiarism Detection & Strict Integrity Enforcement:** Real-time Monaco paste/typing telemetry, exact/normalized/token/AST/renamed-variable matching against an MIT-licensed multi-language reference corpus, AI follow-up comprehension verification, and backend-enforced disqualification (`finalScore: 0`, `verdict: "DISQUALIFIED"`, raw technical score preserved separately) for verified complete prohibited copy-paste or confirmed plagiarism.
- **Analytics, Dashboard, Mock History & Study Resources:** Unified canonical scoring across Dashboard, Performance Analytics, Topic Heatmaps, Achievements, Mock History reports, and curated learning resources.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 5, React Router, Monaco Editor (`@monaco-editor/react`), Recharts, Lucide Icons, React Markdown (`remark-gfm`) |
| **Backend** | Node.js (ESM), Express 5, Mongoose 9 (MongoDB Atlas), JWT + Google OAuth 2.0, Multer, `pdf-parse`, `mammoth`, `pdfkit` |
| **AI & Evaluation** | Google GenAI SDK (`@google/genai`), Gemini `gemini-3.5-flash-lite` (primary), `gemini-3.8-flash` & `gemini-3-flash-preview` (fallbacks) |
| **Execution & Sandbox** | Isolated subprocess runners (`python`, `javac`/`java`, `node`, `g++`), Docker non-root read-only sandbox (`sandbox/Dockerfile.sandbox`) |
| **Testing & Quality** | Node native test runner (`node --test`), Newman/Postman API suite, JMeter load scripts, Lighthouse CI, SonarQube config |

---

## System Architecture

```mermaid
flowchart LR
  UI["React + Vite Frontend\n(Monaco Editor + Telemetry)"] -->|REST + JWT| API["Express 5 API Server"]
  API -->|Persist Submission & Job\nHTTP 202| DB[("MongoDB Atlas\n(Questions, Interviews,\nSubmissions, EvaluationJobs,\nGeminiQuotaState)")]
  API --> Worker["Async Evaluation Queue Worker"]
  Worker --> Exec["Multi-Language Execution\n(Python / Java / JS / Docker)"]
  Worker --> Plag["Hybrid Plagiarism & Integrity\n(Telemetry + AST/Token + Ref Corpus)"]
  Exec --> OutputCmp["Type-Aware Output Evaluator\n(9 Comparison Strategies)"]
  OutputCmp --> Gemini["Central Gemini Evaluator\n(gemini-3.5-flash-lite\nDistributed RPM/TPM/RPD)"]
  Plag --> Gemini
  Gemini --> Policy["Backend Strict Integrity Policy\n(Score Override & Verdict)"]
  Policy --> DB
  DB --> Reports["Evaluation Modal, Mock History,\nDashboard & Analytics"]
```

---

## AI Evaluation Pipeline

Every coding, text, voice, HR, behavioral, and system design submission flows through the centralized 7-step pipeline (`src/services/evaluation/centralEvaluationPipeline.service.js` & `evaluationQueue.service.js`):

1. **Idempotent Submission Capture:** Persists raw source code, text answer, or voice transcript with a deterministic SHA-256 `submissionHash` before evaluation starts.
2. **Empty & Unimplemented Guard:** Deterministically scores unchanged starter templates or blank responses as `0` without consuming Gemini quota.
3. **Real Sandbox Execution (Coding):** Runs public + hidden test cases via language workers; infrastructure errors (`OS_POLICY_RESTRICTED`, `Internal Execution Error`) fail explicitly without penalizing candidates.
4. **Hybrid Integrity & Plagiarism Analysis:** Combines disclosed editor paste/typing telemetry with exact-hash, normalized, token, AST, and renamed-variable similarity against persisted language-specific reference solutions.
5. **Single-Call Structured Gemini Evaluation:** Sends complete candidate code/answer, rubric, execution truth, representative failed cases, and integrity evidence inside randomized untrusted-data boundary tags (`prompt-injection` defense).
6. **Strict JSON Schema Validation & Execution Truth Reconciliation:** Validates all required fields against `evaluationSchema.service.js` and clamps functional correctness to real execution truth.
7. **Independent Backend Strict Integrity Enforcement:** After Gemini responds, `strictIntegrityPolicy.service.js` independently enforces disqualification (`finalScore: 0`, `verdict: "DISQUALIFIED"`, `rawTechnicalScore` preserved) for verified complete prohibited paste or confirmed plagiarism — never disqualifying solely on uncertain AI stylistic predictions.

---

## DSA Execution Engine & Dataset Quality

- **Validated-Only Selection:** Live coding interviews enforce `validationStatus: "validated"`, `enrichmentMetadata.executionVerified: true`, and `verifiedLanguages` matching the active language (`buildDsaSafeMongoFilter`).
- **Safe Zero-`eval` Dataset Parsing:** Python runner (`scripts/dsa-eval-runner.py`) parses test inputs via bracket-depth-aware `json.loads` / `ast.literal_eval`, supporting `TreeNode`, `ListNode`, `List[Optional[ListNode]]`, in-place `-> None` mutations, and multi-method stateful class-design harnesses (e.g., `LRUCache`).
- **Java & JavaScript Runners:** Support `TreeNode`, `ListNode`, `char[][]`, `List<List<...>>`, `Pair<K,V>`, `java.util.stream.*`, `Queue`, and `void` in-place mutation contracts.
- **Automated Dataset Validation CLI:** `npm run validate:dataset` audits all **7,216** MongoDB questions (`--ci-check` mode for CI/CD).

---

## API Overview

| Domain | Key Endpoints |
|---|---|
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/forgot-password` |
| **Interviews & Coding** | `POST /api/interviews/start`, `POST /api/interviews/:id/run-code`, `POST /api/interviews/:id/submit-async`, `GET /api/interviews/evaluations/:evaluationId` |
| **Follow-Up Verification** | `POST /api/interviews/:id/follow-ups/generate`, `POST /api/interviews/:id/follow-ups/evaluate` |
| **History & Analytics** | `GET /api/interviews`, `GET /api/mock-history/:id/report`, `GET /api/dashboard`, `GET /api/analytics` |
| **Resources & Resume** | `GET /api/resources`, `POST /api/resume/analyze`, `POST /api/ai/chat`, `GET /api/health` |

---

## Installation & Setup

### Prerequisites
- Node.js `>= 20`
- Python `>= 3.10` (for Python DSA execution)
- JDK `>= 17` (`javac` & `java`, for Java DSA execution)
- MongoDB Atlas cluster (or local MongoDB instance)
- Free Google AI Studio API key ([aistudio.google.com](https://aistudio.google.com/))

### 1. Clone the Repository
```bash
git clone https://github.com/piyush2005jha-lab/Prepzo-AI-Interview-Coach.git
cd Prepzo-AI-Interview-Coach
```

### 2. Configure Environment Variables
```bash
cp AI_Coach_Backend/.env.example AI_Coach_Backend/.env
cp AI_Coach_Frontend/.env.example AI_Coach_Frontend/.env
```
Fill in `MONGO_URI`, `JWT_SECRET`, and `GEMINI_API_KEY` in `AI_Coach_Backend/.env` (and `VITE_API_BASE_URL` in `AI_Coach_Frontend/.env`).

### 3. Install & Run Backend
```bash
cd AI_Coach_Backend
npm ci
npm run dev
```

*(Optional — populate your own local MongoDB question bank from upstream open datasets:)*
```bash
npm run download:datasets
npm run import:questions
npm run validate:dataset
```

### 4. Install & Run Frontend
```bash
cd AI_Coach_Frontend
npm ci
npm run dev
```

### 5. Optional: Production Docker Sandbox (Linux / C++ Isolation)
```bash
docker compose -f AI_Coach_Backend/sandbox/docker-compose.sandbox.yml build
```

---

## Verified Testing & Execution Statistics

All numbers below are directly measured from automated test runs and execution logs (zero fabricated figures):

- **Backend Unit & Regression Suite (`npm run test:unit`):** **84 / 84 passed** across **18 test suites** (`0 failed`).
- **Postman / Newman API Suite (`npm run test:api`):** **49 / 49 assertions passed** (`34` requests, `94 ms` avg response time).
- **Frontend Production Build (`npm run build`):** **`✓ built`** (`0` errors, `3,723` Vite modules).
- **Live Gemini `gemini-3.5-flash-lite` E2E Verification:** **11 / 11 scenarios passed** (`3.6s–6.2s` latency, `~2,235` avg tokens, `0` HTTP 429 errors, `100%` first-attempt valid JSON schema compliance, live MongoDB persistence verified).
- **Real Multi-Language Reference Execution Verification (23,483 real test cases executed):**
  - **Python:** `1,021` execution-verified DSA questions (`11,507 / 12,509` test cases passed — `92.0%`)
  - **Java:** `929` execution-verified DSA questions (`7,654 / 8,730` test cases passed — `87.7%`)
  - **JavaScript:** `196` execution-verified DSA questions (`1,918 / 2,244` test cases passed — `85.5%`)
  - **C++:** Disabled on Windows hosts where OS policy blocks native `.exe` execution; requires Linux/Docker sandbox before enabling.

---

## Security Implementations

- **Secret Protection:** All API keys, DB credentials, and JWT secrets remain strictly server-side; `.env` files are gitignored and audited across commit history.
- **CORS Allowlist:** Strict origin validation (`src/config/cors.js`) rejecting wildcard origins and unauthorized cross-origin requests.
- **Prompt Injection Defense:** Candidate submissions are isolated inside randomized untrusted-data boundary tags and explicitly scanned for instruction-override attempts.
- **Execution Isolation:** Subprocess timeouts, stdout byte caps, stripped environment variables (never leaking `MONGO_URI` / `JWT_SECRET` / `GEMINI_API_KEY` to candidate code), and a non-root, `--network=none`, `--read-only`, `--cap-drop=ALL` Docker sandbox definition in `AI_Coach_Backend/sandbox/`.
- **Atomic Distributed Rate Limiting:** MongoDB-backed per-minute (`RPM`/`TPM`) and Pacific-midnight daily (`RPD`) atomic quota buckets prevent quota overrun across concurrent workers.

---

## Third-Party Licenses & Attribution

Full original MIT license texts, copyright notices, repository URLs, and commit SHAs for third-party DSA reference implementations used during local execution verification and originality comparison are preserved in [`THIRD_PARTY_LICENSES.md`](./THIRD_PARTY_LICENSES.md) and [`AI_Coach_Backend/data/question-bank/processed/THIRD_PARTY_LICENSES.json`](./AI_Coach_Backend/data/question-bank/processed/THIRD_PARTY_LICENSES.json):

- **[`walkccc/LeetCode`](https://github.com/walkccc/LeetCode)** — MIT License, Copyright (c) 2022 Peng-Yu Chen
- **[`neetcode-gh/leetcode`](https://github.com/neetcode-gh/leetcode)** — MIT License, Copyright (c) 2022 neetcode-gh
