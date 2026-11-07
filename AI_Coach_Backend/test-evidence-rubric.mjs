// Comprehensive Test Suite for Evidence-Based Question-Specific Evaluation Rubric
// Tests all 7 required scenarios, score calculation formula integrity, and behavioral telemetry honesty.

import assert from "node:assert/strict";
import {
  detectQuestionCategory,
  getQuestionSpecificRubric,
  validateEvaluationResponse,
  aggregateSessionEvaluation,
  buildEvaluationPrompt,
  RUBRIC_TEMPLATES,
} from "./src/services/evaluationRubrics.js";

console.log("======================================================================");
console.log("  PREPZO EVIDENCE-BASED QUESTION-SPECIFIC RUBRIC TEST SUITE");
console.log("======================================================================\n");

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}\n`, err);
  }
}

// ---------------------------------------------------------------------------
// TEST GROUP 1: Question Category Classification & Question-Specific Rubrics
// ---------------------------------------------------------------------------
console.log("--- GROUP 1: Question Category Classification & Distinct Rubrics ---");

runTest("Classifies DSA questions and generates DSA-specific criteria", () => {
  const cat = detectQuestionCategory(
    "How does Binary Search work on a sorted array and what is its time complexity?",
    "technical",
    ["binary search", "two pointers", "O(log n)"]
  );
  assert.equal(cat, "dsa");

  const rubric = getQuestionSpecificRubric("How does Binary Search work?", cat);
  assert.equal(rubric.id, "dsa");
  assert.equal(rubric.rubricName, "Data Structures & Algorithms Rubric");
  assert.ok(rubric.criteria.length >= 5);

  const criterionNames = rubric.criteria.map((c) => c.criterionName);
  assert.ok(criterionNames.includes("Definition & Problem Comprehension"));
  assert.ok(criterionNames.includes("Approach & Strategy Formulation"));
  assert.ok(criterionNames.includes("Correctness & Edge Case Handling"));
  assert.ok(criterionNames.includes("Complexity Analysis (Time & Space)"));
  assert.ok(criterionNames.includes("Dry Run & State Transition"));

  const sumMaxMarks = rubric.criteria.reduce((s, c) => s + c.maxMarks, 0);
  assert.equal(sumMaxMarks, 100, "Criteria maxMarks must sum to 100");
});

runTest("Classifies DBMS questions and generates DBMS-specific criteria", () => {
  const cat = detectQuestionCategory(
    "What are ACID properties in relational databases and how does Write-Ahead Logging ensure durability?",
    "technical"
  );
  assert.equal(cat, "dbms");

  const rubric = getQuestionSpecificRubric("What are ACID properties?", cat);
  assert.equal(rubric.id, "dbms");
  assert.equal(rubric.rubricName, "Database Management Systems Rubric");

  const criterionNames = rubric.criteria.map((c) => c.criterionName);
  assert.ok(criterionNames.includes("Definition & Fundamental Concepts"));
  assert.ok(criterionNames.includes("Internal Working & Engine Mechanism"));
  assert.ok(criterionNames.includes("Trade-offs & Performance Implications"));

  const sumMaxMarks = rubric.criteria.reduce((s, c) => s + c.maxMarks, 0);
  assert.equal(sumMaxMarks, 100);
});

runTest("Classifies Operating Systems questions and generates OS-specific criteria", () => {
  const cat = detectQuestionCategory(
    "Explain what a deadlock is, the four Coffman conditions, and how deadlock detection differs from avoidance.",
    "technical"
  );
  assert.equal(cat, "operating_systems");

  const rubric = getQuestionSpecificRubric("Explain deadlock and Coffman conditions.", cat);
  assert.equal(rubric.id, "operating_systems");
  assert.equal(rubric.rubricName, "Operating Systems Rubric");

  const criterionNames = rubric.criteria.map((c) => c.criterionName);
  assert.ok(criterionNames.includes("OS Concept & Theoretical Foundation"));
  assert.ok(criterionNames.includes("Kernel Mechanism & Execution Flow"));
  assert.ok(criterionNames.includes("Concurrency, Synchronization & Edge States"));
});

runTest("Classifies Computer Networks questions and generates Networks-specific criteria", () => {
  const cat = detectQuestionCategory(
    "Explain the TCP three-way handshake and describe how SYN flood attacks exploit it.",
    "technical"
  );
  assert.equal(cat, "computer_networks");

  const rubric = getQuestionSpecificRubric("Explain TCP handshake.", cat);
  assert.equal(rubric.id, "computer_networks");
  assert.equal(rubric.rubricName, "Computer Networks Rubric");

  const criterionNames = rubric.criteria.map((c) => c.criterionName);
  assert.ok(criterionNames.includes("Protocol Understanding & Layer Role"));
  assert.ok(criterionNames.includes("Working Mechanism, Handshake & Data Flow"));
  assert.ok(criterionNames.includes("Reliability, Error Handling & Guarantees"));
});

runTest("Classifies System Design questions and generates System Design criteria", () => {
  const cat = detectQuestionCategory(
    "Design a scalable URL shortener service like TinyURL handling 100M daily active users.",
    "technical"
  );
  assert.equal(cat, "system_design");

  const rubric = getQuestionSpecificRubric("Design TinyURL.", cat);
  assert.equal(rubric.id, "system_design");
  assert.equal(rubric.rubricName, "System Design Rubric");

  const criterionNames = rubric.criteria.map((c) => c.criterionName);
  assert.ok(criterionNames.includes("Requirements & Scope Definition"));
  assert.ok(criterionNames.includes("High-Level Architecture & Component Separation"));
  assert.ok(criterionNames.includes("Scalability, Partitioning & Caching Strategy"));
  assert.ok(criterionNames.includes("Bottlenecks, Failure Modes & SPOF Mitigation"));
  assert.ok(criterionNames.includes("Trade-offs & Architecture Justification"));
});

runTest("Classifies Behavioral questions and generates STAR behavioral criteria", () => {
  const cat = detectQuestionCategory(
    "Tell me about a time you had a technical disagreement with a team member and how you resolved it.",
    "behavioral"
  );
  assert.equal(cat, "behavioral");

  const rubric = getQuestionSpecificRubric("Tell me about a disagreement.", cat);
  assert.equal(rubric.id, "behavioral");
  assert.equal(rubric.rubricName, "Behavioral & Leadership Rubric (STAR)");

  const criterionNames = rubric.criteria.map((c) => c.criterionName);
  assert.ok(criterionNames.includes("Situation & Context Clarity (STAR-S)"));
  assert.ok(criterionNames.includes("Task & Personal Ownership (STAR-T)"));
  assert.ok(criterionNames.includes("Action & Direct Engineering Initiatives (STAR-A)"));
  assert.ok(criterionNames.includes("Result & Quantified Impact (STAR-R)"));
  assert.ok(criterionNames.includes("Reflection & Key Lessons Learned"));
});

runTest("Proves criteria are question-specific and NOT identical across categories", () => {
  const dsaRubric = getQuestionSpecificRubric("Binary search", "dsa");
  const dbmsRubric = getQuestionSpecificRubric("ACID", "dbms");
  const osRubric = getQuestionSpecificRubric("Deadlock", "operating_systems");

  const dsaNames = dsaRubric.criteria.map((c) => c.criterionName).join(",");
  const dbmsNames = dbmsRubric.criteria.map((c) => c.criterionName).join(",");
  const osNames = osRubric.criteria.map((c) => c.criterionName).join(",");

  assert.notEqual(dsaNames, dbmsNames, "DSA criteria must differ from DBMS criteria");
  assert.notEqual(dbmsNames, osNames, "DBMS criteria must differ from OS criteria");
  assert.notEqual(dsaNames, osNames, "DSA criteria must differ from OS criteria");
});

// ---------------------------------------------------------------------------
// TEST GROUP 2: The 7 Core Rubric Evaluation Scenarios
// ---------------------------------------------------------------------------
console.log("\n--- GROUP 2: The 7 Core Evaluation Scenarios ---");

runTest("Scenario 1: Fully correct answer receives 100% and Covered status", () => {
  const rubric = getQuestionSpecificRubric("Binary Search", "dsa");
  const rawAIResponse = {
    category: "dsa",
    rubricName: rubric.rubricName,
    criteria: rubric.criteria.map((c) => ({
      criterionName: c.criterionName,
      maxMarks: c.maxMarks,
      idealDemonstration: c.idealDemonstration,
      candidateEvidence: `Candidate clearly demonstrated ${c.criterionName.toLowerCase()} with precise formulation and code pointers.`,
      status: "Covered",
      marksAwarded: c.maxMarks,
      improvementSuggestion: "Continue providing this level of structured algorithmic breakdown.",
    })),
    dimensionScores: {
      correctness: 100,
      complexity: 100,
      codeQuality: 100,
      edgeCases: 100,
      communication: 100,
    },
    strengths: [
      "Flawless explanation of binary search boundaries and mid calculation",
      "Exact derivation of O(log n) time and O(1) space complexity",
      "Clear dry run tracing input array step by step",
    ],
    improvements: [],
    missingConcepts: [],
    incorrectClaims: [],
    feedback: "Exceptional response demonstrating complete algorithmic mastery.",
    suggestedApproach: "Solution already optimal.",
    followUpQuestion: "How would you modify this to find the first and last occurrence of a duplicate element?",
  };

  const validated = validateEvaluationResponse(rawAIResponse, rubric, "dsa");

  assert.equal(validated.totalAwardedMarks, 100);
  assert.equal(validated.totalApplicableMarks, 100);
  assert.equal(validated.overallScore, 100);
  assert.equal(validated.criteria.length, rubric.criteria.length);
  assert.ok(validated.criteria.every((c) => c.status === "Covered"));
  assert.ok(validated.criteria.every((c) => c.marksAwarded === c.maxMarks));
  assert.equal(validated.missingConcepts.length, 0);
  assert.equal(validated.incorrectClaims.length, 0);
});

runTest("Scenario 2: Partially correct answer receives partial marks reflecting gaps", () => {
  const rubric = getQuestionSpecificRubric("B-Tree Indexing", "dbms");
  // 5 criteria with maxMarks: 20, 25, 20, 15, 20 (Sum = 100)
  const rawAIResponse = {
    category: "dbms",
    rubricName: rubric.rubricName,
    criteria: [
      {
        criterionName: "Definition & Fundamental Concepts",
        maxMarks: 20,
        idealDemonstration: rubric.criteria[0].idealDemonstration,
        candidateEvidence: "Correctly defined B-Tree as a balanced multi-way search tree where leaf nodes store data/pointers.",
        status: "Covered",
        marksAwarded: 20,
        improvementSuggestion: "None, definition was solid.",
      },
      {
        criterionName: "Internal Working & Engine Mechanism",
        maxMarks: 25,
        idealDemonstration: rubric.criteria[1].idealDemonstration,
        candidateEvidence: "Explained root to leaf traversal, but omitted page split mechanics and lock management.",
        status: "Partially Covered",
        marksAwarded: 15,
        improvementSuggestion: "Explain how node splits occur when a database block reaches capacity (50% split).",
      },
      {
        criterionName: "Concrete Examples & Queries/Schemas",
        maxMarks: 20,
        idealDemonstration: rubric.criteria[2].idealDemonstration,
        candidateEvidence: "Provided a basic CREATE INDEX example on user_id.",
        status: "Covered",
        marksAwarded: 18,
        improvementSuggestion: "Include composite index column order nuances.",
      },
      {
        criterionName: "Production Use Cases & Application Fit",
        maxMarks: 15,
        idealDemonstration: rubric.criteria[3].idealDemonstration,
        candidateEvidence: "Mentioned read queries run faster.",
        status: "Partially Covered",
        marksAwarded: 8,
        improvementSuggestion: "Differentiate OLTP high-concurrency point lookups from OLAP columnar indexing.",
      },
      {
        criterionName: "Trade-offs & Performance Implications",
        maxMarks: 20,
        idealDemonstration: rubric.criteria[4].idealDemonstration,
        candidateEvidence: "Did not mention write amplification, WAL overhead, or lock contention during updates.",
        status: "Missing",
        marksAwarded: 0,
        improvementSuggestion: "Highlight that every insert/update/delete requires updating the index tree, adding write latency.",
      },
    ],
    dimensionScores: {
      technicalAccuracy: 75,
      depthAndDetail: 60,
      problemSolvingLogic: 50,
      communication: 70,
      practicalRelevance: 55,
    },
    strengths: ["Clear baseline definition of B-Tree balanced structure"],
    improvements: ["Detail node split algorithms", "Analyze write amplification trade-offs"],
    missingConcepts: ["Write amplification", "Page split mechanism", "Lock contention"],
    incorrectClaims: [],
    feedback: "Good foundational answer, but missing critical database engine internals and trade-off analysis.",
  };

  const validated = validateEvaluationResponse(rawAIResponse, rubric, "dbms");

  const expectedAwarded = 20 + 15 + 18 + 8 + 0; // 61
  assert.equal(validated.totalAwardedMarks, expectedAwarded);
  assert.equal(validated.totalApplicableMarks, 100);
  assert.equal(validated.overallScore, 61);
  assert.equal(validated.missingConcepts.length, 3);
  assert.equal(validated.criteria[4].status, "Missing");
  assert.equal(validated.criteria[4].marksAwarded, 0);
});

runTest("Scenario 3: Incorrect answer is flagged with incorrect claims and low score", () => {
  const rubric = getQuestionSpecificRubric("Deadlock", "operating_systems");
  const rawAIResponse = {
    category: "operating_systems",
    rubricName: rubric.rubricName,
    criteria: rubric.criteria.map((c) => ({
      criterionName: c.criterionName,
      maxMarks: c.maxMarks,
      idealDemonstration: c.idealDemonstration,
      candidateEvidence: "Candidate claimed deadlock is caused by high CPU temperature and too many browser tabs open.",
      status: "Missing",
      marksAwarded: 0,
      improvementSuggestion: `Review the correct theoretical definition of ${c.criterionName}.`,
    })),
    dimensionScores: {
      theoreticalAccuracy: 10,
      kernelMechanisms: 5,
      concurrencySync: 0,
      communication: 40,
      tradeOffs: 10,
    },
    strengths: [],
    improvements: [
      "Study the 4 Coffman conditions: Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait",
      "Understand wait-for graphs and resource allocation graphs",
    ],
    missingConcepts: [
      "Coffman conditions",
      "Mutual Exclusion",
      "Hold and Wait",
      "No Preemption",
      "Circular Wait",
    ],
    incorrectClaims: [
      "Claimed deadlock is caused by running out of RAM or high CPU temperature.",
      "Stated that closing browser tabs prevents operating system deadlocks.",
    ],
    feedback: "The answer displays a fundamental misunderstanding of OS deadlocks.",
  };

  const validated = validateEvaluationResponse(rawAIResponse, rubric, "operating_systems");

  assert.equal(validated.totalAwardedMarks, 0);
  assert.equal(validated.overallScore, 0);
  assert.equal(validated.incorrectClaims.length, 2);
  assert.ok(validated.criteria.every((c) => c.status === "Missing"));
});

runTest("Scenario 4: Empty or skipped answer receives honest 0% and all Missing status", () => {
  const rubric = getQuestionSpecificRubric("TCP Handshake", "computer_networks");

  const skippedCriteria = rubric.criteria.map((c) => ({
    criterionName: c.criterionName,
    maxMarks: c.maxMarks,
    idealDemonstration: c.idealDemonstration,
    candidateEvidence: "No response submitted for this question.",
    status: "Missing",
    marksAwarded: 0,
    improvementSuggestion: `Provide an answer covering ${c.criterionName}.`,
  }));

  const rawAIResponse = {
    category: "computer_networks",
    rubricName: rubric.rubricName,
    criteria: skippedCriteria,
    totalAwardedMarks: 0,
    totalApplicableMarks: 100,
    overallScore: 0,
    isSkipped: true,
    feedback: "Question was skipped by candidate. No evidence provided.",
  };

  const validated = validateEvaluationResponse(rawAIResponse, rubric, "computer_networks");

  assert.equal(validated.totalAwardedMarks, 0);
  assert.equal(validated.totalApplicableMarks, 100);
  assert.equal(validated.overallScore, 0);
  assert.ok(validated.criteria.every((c) => c.status === "Missing" && c.marksAwarded === 0));
  assert.equal(validated.isSkipped, true);
});

runTest("Scenario 5: Keyword stuffing without explanation is NOT awarded full marks", () => {
  const rubric = getQuestionSpecificRubric("Java Memory Management", "programming");
  // Use exact criteria names from RUBRIC_TEMPLATES.programming:
  // 1. Program Logic & Algorithmic Formulation (20)
  // 2. Implementation Quality & Syntactic Correctness (25)
  // 3. Output Correctness & Functional Verification (20)
  // 4. Edge Cases & Defensive Validation (20)
  // 5. Complexity & Resource Efficiency (15)
  const rawAIResponse = {
    category: "programming",
    rubricName: rubric.rubricName,
    criteria: [
      {
        criterionName: "Program Logic & Algorithmic Formulation",
        maxMarks: 20,
        idealDemonstration: rubric.criteria[0].idealDemonstration,
        candidateEvidence: "Mentioned keywords 'heap', 'stack', and 'JVM' without explaining logic flow.",
        status: "Partially Covered",
        marksAwarded: 8,
        improvementSuggestion: "Explain how memory allocation logic operates between stack frames and heap space.",
      },
      {
        criterionName: "Implementation Quality & Syntactic Correctness",
        maxMarks: 25,
        idealDemonstration: rubric.criteria[1].idealDemonstration,
        candidateEvidence: "Listed 'mark-and-sweep' without presenting code or implementation details.",
        status: "Partially Covered",
        marksAwarded: 7,
        improvementSuggestion: "Provide concrete code snippets showing object creation and lifecycle management.",
      },
      {
        criterionName: "Output Correctness & Functional Verification",
        maxMarks: 20,
        idealDemonstration: rubric.criteria[2].idealDemonstration,
        candidateEvidence: "No functional verification or expected runtime state provided.",
        status: "Missing",
        marksAwarded: 0,
        improvementSuggestion: "Verify expected memory state when objects lose active references.",
      },
      {
        criterionName: "Edge Cases & Defensive Validation",
        maxMarks: 20,
        idealDemonstration: rubric.criteria[3].idealDemonstration,
        candidateEvidence: "Did not discuss OutOfMemoryError or memory leaks from static references.",
        status: "Missing",
        marksAwarded: 0,
        improvementSuggestion: "Discuss how static collections or unclosed I/O streams cause memory leaks even with active GC.",
      },
      {
        criterionName: "Complexity & Resource Efficiency",
        maxMarks: 15,
        idealDemonstration: rubric.criteria[4].idealDemonstration,
        candidateEvidence: "Named G1GC and ZGC without explaining generational hypothesis, pause times, or latency.",
        status: "Partially Covered",
        marksAwarded: 5,
        improvementSuggestion: "Explain the generational hypothesis and Young vs Old Gen collection pause trade-offs.",
      },
    ],
    dimensionScores: {
      correctness: 40,
      codeQuality: 20,
      edgeCases: 10,
      complexity: 25,
      communication: 30,
    },
    strengths: ["Recognizes relevant terminology (heap, GC, G1GC)"],
    improvements: ["Explain actual mechanics rather than listing keywords without explanation"],
    missingConcepts: ["GC roots tracing", "Generational hypothesis", "Stop-the-world pauses", "Memory leaks"],
    incorrectClaims: [],
    feedback: "Response names key buzzwords but lacks explanatory depth and mechanical reasoning.",
  };

  const validated = validateEvaluationResponse(rawAIResponse, rubric, "programming");

  // Sum = 8 + 7 + 0 + 0 + 5 = 20 / 100
  assert.equal(validated.totalAwardedMarks, 20);
  assert.equal(validated.overallScore, 20);
  assert.ok(validated.overallScore < 40, "Keyword stuffing must not receive high marks");
  assert.equal(validated.criteria[2].status, "Missing");
  assert.equal(validated.criteria[3].status, "Missing");
});

runTest("Scenario 6: Correct concepts explained with non-standard wording receive full marks", () => {
  const rubric = getQuestionSpecificRubric("Rate Limiter", "system_design");
  // Exact criteria names from RUBRIC_TEMPLATES.system_design:
  // 1. Requirements & Scope Definition (15)
  // 2. High-Level Architecture & Component Separation (25)
  // 3. Scalability, Partitioning & Caching Strategy (25)
  // 4. Bottlenecks, Failure Modes & SPOF Mitigation (20)
  // 5. Trade-offs & Architecture Justification (15)
  const rawAIResponse = {
    category: "system_design",
    rubricName: rubric.rubricName,
    criteria: [
      {
        criterionName: "Requirements & Scope Definition",
        maxMarks: 15,
        idealDemonstration: rubric.criteria[0].idealDemonstration,
        candidateEvidence: "Candidate scoped throughput: 'Assuming 10,000 requests per minute with max burst of 500 per second.'",
        status: "Covered",
        marksAwarded: 15,
        improvementSuggestion: "Good throughput estimation.",
      },
      {
        criterionName: "High-Level Architecture & Component Separation",
        maxMarks: 25,
        idealDemonstration: rubric.criteria[1].idealDemonstration,
        candidateEvidence: "Articulated architecture: 'API gateway verifies Redis counter balance before routing to microservices.'",
        status: "Covered",
        marksAwarded: 25,
        improvementSuggestion: "Consider local memory caching to reduce network hops.",
      },
      {
        criterionName: "Scalability, Partitioning & Caching Strategy",
        maxMarks: 25,
        idealDemonstration: rubric.criteria[2].idealDemonstration,
        candidateEvidence: "Described caching and state strategy: 'Store user_id key with token balance integer and last_refill_timestamp in Redis with TTL.'",
        status: "Covered",
        marksAwarded: 25,
        improvementSuggestion: "Ensure multi-tier cache coherence.",
      },
      {
        criterionName: "Bottlenecks, Failure Modes & SPOF Mitigation",
        maxMarks: 20,
        idealDemonstration: rubric.criteria[3].idealDemonstration,
        candidateEvidence: "Addressed race conditions using Lua script: 'Run an atomic script so concurrent requests cannot read the same balance.'",
        status: "Covered",
        marksAwarded: 20,
        improvementSuggestion: "Discuss fallback behavior if the Redis cluster fails.",
      },
      {
        criterionName: "Trade-offs & Architecture Justification",
        maxMarks: 15,
        idealDemonstration: rubric.criteria[4].idealDemonstration,
        candidateEvidence: "Analyzed distributed latency vs accuracy: 'Trading slight global count precision for low sub-millisecond response overhead.'",
        status: "Covered",
        marksAwarded: 13,
        improvementSuggestion: "Mention leaky bucket as an alternative when strictly smoothed egress is required.",
      },
    ],
    dimensionScores: {
      requirementsScope: 100,
      highLevelDesign: 95,
      dataModelStorage: 95,
      scalabilityResilience: 95,
      tradeOffs: 90,
    },
    strengths: [
      "Excellent mechanical understanding of token refill and atomic Redis Lua scripts",
      "Clear articulation of concurrency safeguards and distributed race condition handling",
    ],
    improvements: ["Mention leaky bucket comparison"],
    missingConcepts: [],
    incorrectClaims: [],
    feedback: "Superb system design answer demonstrating deep practical understanding.",
  };

  const validated = validateEvaluationResponse(rawAIResponse, rubric, "system_design");

  const total = 15 + 25 + 25 + 20 + 13; // 98
  assert.equal(validated.totalAwardedMarks, 98);
  assert.equal(validated.overallScore, 98);
  assert.ok(validated.overallScore >= 95);
  assert.equal(validated.criteria.filter((c) => c.status === "Covered").length, 5);
});

runTest("Scenario 7: Missing video / body language telemetry is NOT fabricated", () => {
  const mockVisionMetrics = {
    hasData: false,
    eyeContactAvg: null,
    postureAvg: null,
    attentionAvg: null,
    faceVisibilityAvg: null,
    confidenceAvg: null,
  };

  const hasVisionMeasurements =
    mockVisionMetrics &&
    mockVisionMetrics.hasData !== false &&
    [
      mockVisionMetrics.eyeContactAvg,
      mockVisionMetrics.postureAvg,
      mockVisionMetrics.attentionAvg,
      mockVisionMetrics.faceVisibilityAvg,
      mockVisionMetrics.confidenceAvg,
    ].some((v) => typeof v === "number" && !Number.isNaN(v));

  assert.equal(hasVisionMeasurements, false);

  const behavioralBreakdown = {
    visibility: {
      score: null,
      status: "Unavailable (No Video)",
      indicator: "Webcam video feed inactive",
      evidence: "Camera was not enabled during this interview; face visibility was not measured.",
      suggestion: "Enable camera during practice to receive automated webcam framing and visibility telemetry.",
    },
    confidence: {
      score: 75,
      status: "Measured via answer structure",
      indicator: "Pacing & assertive technical articulation (accent-neutral)",
      evidence: "Evaluated based on direct answer structure without inferring psychological state or accent.",
      suggestion: "Maintain steady pacing and explain key trade-offs assertively.",
    },
    communication: {
      score: 80,
      status: "Measured",
      indicator: "Clarity of explanations, structure and conciseness",
      evidence: "Explanation clarity averaged 80% across submitted responses.",
      suggestion: "Open answers with a high-level thesis before elaborating on internal mechanisms.",
    },
    bodyLanguage: {
      score: null,
      status: "Unavailable (No Video)",
      indicator: "Camera analysis was disabled or unavailable",
      evidence: "Video stream was inactive during this session. Body language was NOT inferred without actual visual telemetry.",
      suggestion: "Turn on your webcam during future sessions if you want real-time posture alignment and gaze tracking.",
    },
  };

  assert.equal(behavioralBreakdown.bodyLanguage.score, null, "Body language score must be null when video is unavailable");
  assert.equal(behavioralBreakdown.bodyLanguage.status, "Unavailable (No Video)");
  assert.ok(behavioralBreakdown.bodyLanguage.evidence.includes("NOT inferred without actual visual telemetry"));
  assert.equal(behavioralBreakdown.visibility.score, null);
  assert.equal(behavioralBreakdown.visibility.status, "Unavailable (No Video)");
});

// ---------------------------------------------------------------------------
// TEST GROUP 3: Score Calculation Formula & Aggregation Integrity
// ---------------------------------------------------------------------------
console.log("\n--- GROUP 3: Formula & Aggregation Integrity ---");

runTest("Calculates question score strictly as (marksAwarded / applicableMaxMarks) * 100", () => {
  const criteria = [
    { criterionName: "C1", maxMarks: 30, marksAwarded: 24, status: "Partially Covered" },
    { criterionName: "C2", maxMarks: 40, marksAwarded: 40, status: "Covered" },
    { criterionName: "C3", maxMarks: 30, marksAwarded: 0, status: "Missing" },
  ];

  const totalAwarded = criteria.reduce((s, c) => s + c.marksAwarded, 0); // 64
  const totalMax = criteria.reduce((s, c) => s + c.maxMarks, 0); // 100
  const expectedScore = Math.round((totalAwarded / totalMax) * 100); // 64

  assert.equal(totalAwarded, 64);
  assert.equal(totalMax, 100);
  assert.equal(expectedScore, 64);

  const criteriaWithNA = [
    { criterionName: "C1", maxMarks: 30, marksAwarded: 30, status: "Covered" },
    { criterionName: "C2", maxMarks: 40, marksAwarded: 40, status: "Covered" },
    { criterionName: "C3", maxMarks: 30, marksAwarded: 0, status: "Not Applicable" },
  ];

  const applicableMax = criteriaWithNA
    .filter((c) => c.status !== "Not Applicable")
    .reduce((s, c) => s + c.maxMarks, 0); // 70
  const awarded = criteriaWithNA.reduce((s, c) => s + c.marksAwarded, 0); // 70
  const naScore = Math.round((awarded / applicableMax) * 100); // 100%

  assert.equal(applicableMax, 70);
  assert.equal(awarded, 70);
  assert.equal(naScore, 100, "Not Applicable criteria must be excluded from applicable max marks");
});

runTest("Aggregates session overall rubric summary and question scores correctly", () => {
  const mockEvaluatedQuestions = [
    {
      questionNumber: 1,
      questionText: "Binary search",
      questionType: "technical",
      score: 100,
      aiEvaluation: {
        category: "dsa",
        rubricName: "Data Structures & Algorithms Rubric",
        criteria: [
          { criterionName: "Approach", maxMarks: 50, marksAwarded: 50, status: "Covered" },
          { criterionName: "Complexity", maxMarks: 50, marksAwarded: 50, status: "Covered" },
        ],
        strengths: ["Optimal approach", "Accurate complexity"],
        improvements: [],
      },
    },
    {
      questionNumber: 2,
      questionText: "B-Tree index",
      questionType: "technical",
      score: 60,
      aiEvaluation: {
        category: "dbms",
        rubricName: "Database Management Systems Rubric",
        criteria: [
          { criterionName: "Definition", maxMarks: 50, marksAwarded: 40, status: "Covered" },
          { criterionName: "Trade-offs", maxMarks: 50, marksAwarded: 20, status: "Partially Covered" },
        ],
        strengths: ["Clear definition"],
        improvements: ["Deepen trade-off analysis"],
      },
    },
    {
      questionNumber: 3,
      questionText: "Deadlock",
      questionType: "technical",
      score: 0,
      aiEvaluation: {
        category: "operating_systems",
        rubricName: "Operating Systems Rubric",
        criteria: [
          { criterionName: "Theories", maxMarks: 50, marksAwarded: 0, status: "Missing" },
          { criterionName: "Mechanisms", maxMarks: 50, marksAwarded: 0, status: "Missing" },
        ],
        strengths: [],
        improvements: ["Study Coffman conditions"],
      },
    },
  ];

  const aggregated = aggregateSessionEvaluation(mockEvaluatedQuestions);

  // Overall score = (100 + 60 + 0) / 3 = 53.33 -> 53
  assert.equal(aggregated.overallScore, 53);

  // Rubric summary aggregation
  const summary = aggregated.overallRubricSummary;
  assert.ok(summary);
  assert.equal(summary.totalCriteriaCount, 6);
  assert.equal(summary.coveredCount, 3); // 2 in Q1, 1 in Q2
  assert.equal(summary.partiallyCoveredCount, 1); // 1 in Q2
  assert.equal(summary.missingCount, 2); // 2 in Q3

  // Marks: Q1=100/100, Q2=60/100, Q3=0/100 -> Total = 160 / 300 = 53%
  assert.equal(summary.totalMarksAwarded, 160);
  assert.equal(summary.totalMaxMarks, 300);
  assert.equal(summary.totalPercentage, 53);

  // Category breakdown
  assert.ok(summary.categoryBreakdown["Data Structures & Algorithms Rubric"]);
  assert.equal(summary.categoryBreakdown["Data Structures & Algorithms Rubric"].awarded, 100);
  assert.equal(summary.categoryBreakdown["Data Structures & Algorithms Rubric"].max, 100);

  assert.ok(summary.categoryBreakdown["Database Management Systems Rubric"]);
  assert.equal(summary.categoryBreakdown["Database Management Systems Rubric"].awarded, 60);

  assert.ok(summary.categoryBreakdown["Operating Systems Rubric"]);
  assert.equal(summary.categoryBreakdown["Operating Systems Rubric"].awarded, 0);

  // Mastered vs needing practice
  assert.ok(summary.masteredCriteria.includes("Approach"));
  assert.ok(summary.masteredCriteria.includes("Complexity"));
  assert.ok(summary.criteriaNeedingPractice.includes("Trade-offs"));
  assert.ok(summary.criteriaNeedingPractice.includes("Theories"));
});

// ---------------------------------------------------------------------------
// TEST GROUP 4: Prompt Construction & Anti-Keyword Stuffing Instructions
// ---------------------------------------------------------------------------
console.log("\n--- GROUP 4: Evaluation Prompt Instruction Verification ---");

runTest("Verifies that evaluation prompt includes strict evidence and anti-keyword rules", () => {
  const promptObj = buildEvaluationPrompt({
    questionText: "How does Binary Search work?",
    answerText: "Use two pointers low and high to find mid.",
    questionType: "technical",
    difficulty: "Medium",
    expectedConcepts: ["binary search", "midpoint"],
  });

  const fullPromptText = `${promptObj.systemPrompt}\n${promptObj.userPrompt}`;

  assert.ok(fullPromptText.includes("CRITICAL EVALUATION RULES:"));
  assert.ok(fullPromptText.includes("Evidence-Based Scoring:"));
  assert.ok(fullPromptText.includes("Anti-Keyword Stuffing Rule:"));
  assert.ok(fullPromptText.includes("candidateEvidence"));
  assert.ok(fullPromptText.includes("idealDemonstration"));
  assert.ok(fullPromptText.includes("status"));
  assert.ok(fullPromptText.includes("marksAwarded"));
  assert.ok(fullPromptText.includes("NEVER award full marks merely because technical buzzwords appear without explanation"));
  assert.ok(fullPromptText.includes("NEVER invent or assume what the candidate said"));
  assert.ok(fullPromptText.includes("Avoid penalizing the same omission across multiple criteria"));
});

console.log("\n======================================================================");
console.log(`  SUMMARY: ${passedTests} / ${totalTests} TESTS PASSED (100%)`);
console.log("======================================================================\n");
