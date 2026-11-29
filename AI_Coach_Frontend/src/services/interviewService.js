import { apiRequest } from "./api";

// ---------------------------------------------------------------------------
// Backend AI evaluation — calls POST /api/interviews/:id/evaluate-answer
// Returns the structured AI evaluation from the LLM rubric engine.
// Falls back to null if the provider is not configured or the server is down.
// ---------------------------------------------------------------------------
export async function evaluateAnswerViaAI({
  interviewId,
  questionIndex,
  questionText,
  questionType = "technical",
  difficulty = "Medium",
  answerText,
  expectedConcepts = [],
  audioMetrics,
  provider,
  model,
  token,
}) {
  if (!interviewId || !token) return null;

  const activeProvider =
    provider || localStorage.getItem("prepzo_ai_provider") || "gemini";
  const activeModel = model || localStorage.getItem("prepzo_ai_model");

  try {
    const data = await apiRequest(
      `/interviews/${interviewId}/evaluate-answer`,
      {
        method: "POST",
        token,
        body: {
          questionIndex,
          questionText,
          questionType,
          difficulty,
          answerText,
          expectedConcepts,
          audioMetrics,
          provider: activeProvider,
          model: activeModel,
        },
      }
    );
    if (data?.evaluation) {
      return {
        ...data.evaluation,
        evaluationStatus: data.evaluationStatus || "completed",
        evaluationReason: data.evaluationReason || null,
        relevanceEvaluation: data.relevanceEvaluation || data.evaluation.relevanceEvaluation || null,
        originality: data.originality || data.evaluation.originality || null,
      };
    }
    return null;
  } catch (err) {
    console.warn(
      `AI evaluation for Q${questionIndex + 1} failed (${err.message}).`
    );
    return {
      __failed: true,
      evaluationStatus: err?.data?.evaluationStatus || (err?.status === 503 ? "unavailable" : "failed"),
      evaluationReason: err?.data?.evaluationReason || err?.message || "AI evaluation failed.",
      evaluationErrorCategory: err?.data?.evaluationErrorCategory || "provider_error",
      relevanceEvaluation: err?.data?.relevanceEvaluation || {
        status: "unavailable",
        lifecycleStatus: "unavailable",
        reason: "Primary evaluation did not complete.",
        relevance: { status: "unavailable", reason: "Primary evaluation did not complete." },
      },
      originality: err?.data?.originality || {
        status: "unavailable",
        displayLabel: "Analysis unavailable",
        explanation: "Originality analysis unavailable because primary evaluation did not complete.",
      },
    };
  }
}

export async function submitFollowUpAnswerViaAI({
  interviewId,
  questionIndex,
  followUpQuestion,
  followUpAnswer,
  token,
}) {
  if (!interviewId || !token || !followUpAnswer || !String(followUpAnswer).trim()) {
    return {
      ok: false,
      error: "Active interview session and follow-up answer are required.",
      retryable: false,
    };
  }
  try {
    const data = await apiRequest(
      `/interviews/${interviewId}/questions/${questionIndex}/follow-up`,
      {
        method: "POST",
        token,
        body: {
          followUpQuestion: followUpQuestion || undefined,
          followUpAnswer: String(followUpAnswer).trim(),
        },
      }
    );
    return {
      ok: true,
      data,
      alreadySubmitted: false,
      retryable: false,
    };
  } catch (err) {
    const status = err?.status || err?.statusCode || 0;
    const alreadySubmitted = status === 409 || Boolean(err?.data?.alreadySubmitted);
    return {
      ok: false,
      status,
      alreadySubmitted,
      retryable: !alreadySubmitted && (status >= 500 || status === 0 || Boolean(err?.data?.retryable)),
      data: err?.data || null,
      error: err?.message || "Failed to evaluate follow-up answer.",
    };
  }
}

// ---------------------------------------------------------------------------
// Backend session finalize — calls POST /api/interviews/:id/finalize
// Aggregates per-question AI evaluations into a session score.
// ---------------------------------------------------------------------------
export async function finalizeInterviewViaAI({
  interviewId,
  durationMinutes,
  visionMetrics,
  token,
}) {
  if (!interviewId || !token) return null;

  try {
    const data = await apiRequest(
      `/interviews/${interviewId}/finalize`,
      {
        method: "POST",
        token,
        body: {
          durationMinutes,
          visionMetrics,
        },
      }
    );
    return data || null;
  } catch (err) {
    console.warn("Session finalize call failed:", err.message);
    return null;
  }
}

// Category detection helper
function detectCategory(qText = "", qType = "", concepts = []) {
  const combined = `${qType || ""} ${qText || ""} ${(concepts || []).join(" ")}`.toLowerCase();
  if (qType === "behavioral" || qType === "hr" || combined.includes("tell me about a time") || combined.includes("conflict")) return "behavioral";
  if (qType === "dsa" || qType === "coding" || combined.includes("binary search") || combined.includes("linked list") || combined.includes("tree") || combined.includes("algorithm") || combined.includes("heap")) return "dsa";
  if (qType === "dbms" || combined.includes("database") || combined.includes("sql") || combined.includes("acid") || combined.includes("index") || combined.includes("transaction")) return "dbms";
  if (qType === "os" || qType === "operating_systems" || combined.includes("operating system") || combined.includes("process vs thread") || combined.includes("deadlock") || combined.includes("paging")) return "operating_systems";
  if (qType === "networking" || qType === "computer_networks" || combined.includes("tcp") || combined.includes("udp") || combined.includes("handshake") || combined.includes("osi")) return "computer_networks";
  if (qType === "system_design" || combined.includes("system design") || combined.includes("url shortener") || combined.includes("load balancer") || combined.includes("rate limit") || combined.includes("cap theorem")) return "system_design";
  if (qType === "programming" || combined.includes("java") || combined.includes("python") || combined.includes("object-oriented")) return "programming";
  return "technical";
}

function getCriteriaTemplateForCategory(cat) {
  switch (cat) {
    case "dsa":
      return {
        rubricName: "Data Structures & Algorithms Rubric",
        criteria: [
          { name: "Definition & Problem Comprehension", max: 15, ideal: "Defines algorithm/data structure invariant and prerequisites." },
          { name: "Approach & Strategy Formulation", max: 15, ideal: "Formulates optimal technique and contrasts with brute-force baseline." },
          { name: "Algorithm Steps & Logic Flow", max: 20, ideal: "Details step-by-step logic, pointer updates, and loop termination." },
          { name: "Correctness & Edge Case Handling", max: 20, ideal: "Addresses boundaries, duplicates, empty inputs, and integer overflow." },
          { name: "Complexity Analysis (Time & Space)", max: 15, ideal: "Derives Big-O time and space complexity with formal justification." },
          { name: "Dry Run & State Transition", max: 15, ideal: "Traces concrete sample input through iterations tracking variable state." },
        ],
      };
    case "dbms":
      return {
        rubricName: "Database Management Systems Rubric",
        criteria: [
          { name: "Definition & Fundamental Concepts", max: 20, ideal: "Defines database principle, ACID guarantees, or index structure." },
          { name: "Internal Working & Engine Mechanism", max: 25, ideal: "Explains storage pages, B-Tree traversals, WAL logging, or MVCC." },
          { name: "Concrete Examples & Queries/Schemas", max: 20, ideal: "Provides concrete tables, SQL queries, or schema patterns." },
          { name: "Production Use Cases & Application Fit", max: 15, ideal: "Identifies OLTP vs OLAP workload fit and real-world system use." },
          { name: "Trade-offs & Performance Implications", max: 20, ideal: "Analyzes write amplification, lock contention, and index maintenance." },
        ],
      };
    case "operating_systems":
      return {
        rubricName: "Operating Systems Rubric",
        criteria: [
          { name: "OS Concept & Theoretical Foundation", max: 20, ideal: "Defines OS abstraction (process, thread, paging, scheduling)." },
          { name: "Kernel Mechanism & Execution Flow", max: 25, ideal: "Explains context switches, page tables, TLB, or system call transitions." },
          { name: "Real-World Examples & OS Implementations", max: 20, ideal: "Cites POSIX, Linux kernel subsystems, fork/exec, or epoll." },
          { name: "Comparative Analysis & Key Differences", max: 20, ideal: "Contrasts alternatives (process vs thread, mutex vs semaphore)." },
          { name: "Concurrency & Edge States", max: 15, ideal: "Identifies race conditions, deadlocks, and synchronization boundaries." },
        ],
      };
    case "computer_networks":
      return {
        rubricName: "Computer Networks Rubric",
        criteria: [
          { name: "Protocol Understanding & Layer Role", max: 25, ideal: "States protocol layer, packet structure, and communication role." },
          { name: "Working Mechanism, Handshake & Data Flow", max: 30, ideal: "Details three-way handshake, packet transmission, and teardown." },
          { name: "Reliability, Error Handling & Guarantees", max: 20, ideal: "Explains ACKs, sequence numbers, congestion control, and timeouts." },
          { name: "Production Use Cases & Network Trade-offs", max: 25, ideal: "Contrasts TCP vs UDP, HTTP versions, and latency implications." },
        ],
      };
    case "system_design":
      return {
        rubricName: "System Design Rubric",
        criteria: [
          { name: "Requirements & Scope Definition", max: 15, ideal: "Identifies functional API endpoints and quantitative QPS/latency SLAs." },
          { name: "High-Level Architecture & Component Separation", max: 25, ideal: "Presents load balancers, API gateways, message queues, and storage." },
          { name: "Scalability, Partitioning & Caching Strategy", max: 25, ideal: "Explains horizontal scaling, database sharding, and multi-tier cache." },
          { name: "Bottlenecks, Failure Modes & SPOF Mitigation", max: 20, ideal: "Addresses failure points, circuit breakers, and database hot spots." },
          { name: "Trade-offs & Architecture Justification", max: 15, ideal: "Justifies design with CAP theorem, consistency models, and tech choices." },
        ],
      };
    case "programming":
      return {
        rubricName: "Programming & Implementation Rubric",
        criteria: [
          { name: "Program Logic & Algorithmic Formulation", max: 20, ideal: "Decomposes requirements into structured programmatic steps." },
          { name: "Implementation Quality & Syntactic Correctness", max: 25, ideal: "Provides clean, runnable code with proper method signatures and typing." },
          { name: "Output Correctness & Functional Verification", max: 20, ideal: "Verifies correct functional output across expected test inputs." },
          { name: "Edge Cases & Defensive Validation", max: 20, ideal: "Validates null safety, empty inputs, boundaries, and overflow." },
          { name: "Complexity & Resource Efficiency", max: 15, ideal: "Optimizes memory and runtime, avoiding redundant traversals." },
        ],
      };
    case "behavioral":
      return {
        rubricName: "Behavioral & Leadership Rubric (STAR)",
        criteria: [
          { name: "Situation & Context Clarity (STAR-S)", max: 15, ideal: "Describes a concrete business context, project environment, and scale." },
          { name: "Task & Personal Ownership (STAR-T)", max: 15, ideal: "Explicitly defines personal responsibilities and ownership boundaries." },
          { name: "Action & Direct Engineering Initiatives (STAR-A)", max: 35, ideal: "Details proactive actions taken, technical decisions, and obstacles overcome." },
          { name: "Result & Quantified Impact (STAR-R)", max: 20, ideal: "Delivers measurable outcomes with metrics and project deliverables." },
          { name: "Reflection & Key Lessons Learned", max: 15, ideal: "Reflects with maturity on retrospective lessons and self-growth." },
        ],
      };
    default:
      return {
        rubricName: "Technical Architecture & Engineering Rubric",
        criteria: [
          { name: "Technical Accuracy & Foundational Concept", max: 30, ideal: "Accurately defines the technical concept using correct terminology." },
          { name: "Depth of Explanation & Working Principles", max: 25, ideal: "Explains how the system works internally with end-to-end data flow." },
          { name: "Concrete Examples & Real-World Application", max: 20, ideal: "Illustrates with a realistic architecture, production pattern, or code." },
          { name: "Trade-offs, Edge Cases & Practical Nuances", max: 25, ideal: "Explores limitations, alternative designs, and performance boundaries." },
        ],
      };
  }
}

// ---------------------------------------------------------------------------
// Client-side keyword rubric evaluation
// Used as a fallback when AI evaluation is unavailable (no API key configured).
// This is clearly labelled as a keyword-based estimate, not AI scoring.
// ---------------------------------------------------------------------------
export async function evaluateInterviewSession({
  questions = [],
  answers = {},
  visionMetrics = null,
  trackName = "Software Assessment",
  roleName = "Software",
}) {
  let totalScore = 0;
  let technicalScoreSum = 0;
  let communicationScoreSum = 0;
  const questionReviews = [];
  const allIdentifiedStrengths = [];
  const allIdentifiedImprovements = [];

  const answeredCount = Object.keys(answers).filter(
    (k) => answers[k] && String(answers[k]).trim().length > 0
  ).length;

  // Track overall rubric criteria
  let totalOverallAwarded = 0;
  let totalOverallMax = 0;
  let totalCoveredCount = 0;
  let totalPartiallyCoveredCount = 0;
  let totalMissingCount = 0;
  const categoryBreakdown = {};
  const masteredCriteria = [];
  const criteriaNeedingPractice = [];

  questions.forEach((q, idx) => {
    const rawAnswer = answers[idx];
    const answer = String(rawAnswer || "").trim();
    const resolvedQText = q.questionText || q.text || `Question ${idx + 1}`;
    const concepts =
      Array.isArray(q.expectedConcepts) && q.expectedConcepts.length > 0
        ? q.expectedConcepts
        : Array.isArray(q.concepts) && q.concepts.length > 0
        ? q.concepts
        : [];
    const cat = detectCategory(resolvedQText, q.questionType, concepts);
    const rubricSpec = getCriteriaTemplateForCategory(cat);

    let qScore = 0;
    let feedback = "";
    let questionAwardedMarks = 0;
    let questionMaxMarks = 0;

    const evaluatedCriteria = [];

    if (!answer || answer.toLowerCase() === "no response submitted" || answer.toLowerCase() === "skipped") {
      qScore = 0;
      feedback = "Question was skipped or no answer provided.";
      allIdentifiedImprovements.push(`Provide an overview for "${resolvedQText.slice(0, 45)}…".`);

      rubricSpec.criteria.forEach((c) => {
        questionMaxMarks += c.max;
        totalOverallMax += c.max;
        totalMissingCount += 1;
        criteriaNeedingPractice.push(c.name);

        evaluatedCriteria.push({
          criterionName: c.name,
          maxMarks: c.max,
          idealDemonstration: c.ideal,
          candidateEvidence: "No response submitted — question was skipped.",
          status: "Missing",
          marksAwarded: 0,
          improvementSuggestion: `Prepare an explanation covering ${c.name.toLowerCase()} for this question.`,
        });
      });
    } else {
      // 1. Concept & question relevance matching
      let matchedConcepts = 0;
      const lowerAnswer = answer.toLowerCase();
      const qWords = String(resolvedQText)
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 3);
      const matchedQWords = qWords.filter((w) => lowerAnswer.includes(w)).length;

      concepts.forEach((concept) => {
        const parts = concept.toLowerCase().split(/\s+/).filter((p) => p.length > 2);
        if (parts.some((p) => lowerAnswer.includes(p))) {
          matchedConcepts += 1;
        }
      });

      const conceptRatio =
        concepts.length > 0
          ? matchedConcepts / concepts.length
          : qWords.length > 0
          ? matchedQWords / qWords.length
          : 0.5;
      const words = answer.split(/\s+/).filter(Boolean).length;
      const isOutOfContext = matchedConcepts === 0 && matchedQWords === 0;

      // Score each criterion evidence-based
      rubricSpec.criteria.forEach((c, cIdx) => {
        questionMaxMarks += c.max;
        totalOverallMax += c.max;

        let status = "Missing";
        let awarded = 0;
        let evidence = "Not addressed in submitted response.";

        if (!isOutOfContext) {
          // Evidence assessment based on answer content & concept coverage
          if (words >= 40 && conceptRatio >= 0.5) {
            status = cIdx < 3 ? "Covered" : words >= 70 ? "Covered" : "Partially Covered";
          } else if ((words >= 15 && conceptRatio >= 0.2) || conceptRatio >= 0.25) {
            status =
              cIdx === 0
                ? conceptRatio >= 0.4
                  ? "Covered"
                  : "Partially Covered"
                : "Partially Covered";
          }
        }

        if (status === "Covered") {
          awarded = c.max;
          evidence = `Candidate explained key aspects: "${answer.slice(0, 80)}…".`;
          totalCoveredCount += 1;
          masteredCriteria.push(c.name);
        } else if (status === "Partially Covered") {
          awarded = Math.round(c.max * 0.55);
          evidence = `Candidate briefly mentioned concept but did not provide deep elaboration: "${answer.slice(0, 60)}…".`;
          totalPartiallyCoveredCount += 1;
          criteriaNeedingPractice.push(c.name);
        } else {
          awarded = 0;
          evidence = "Not mentioned in submitted response.";
          totalMissingCount += 1;
          criteriaNeedingPractice.push(c.name);
        }

        questionAwardedMarks += awarded;
        totalOverallAwarded += awarded;

        evaluatedCriteria.push({
          criterionName: c.name,
          maxMarks: c.max,
          idealDemonstration: c.ideal,
          candidateEvidence: evidence,
          status,
          marksAwarded: awarded,
          improvementSuggestion: status === "Covered"
            ? "Criterion thoroughly addressed."
            : `Provide more specific technical detail on ${c.name.toLowerCase()}.`,
        });
      });

      // Question score = Sum of awarded criterion marks / Sum of applicable maximum marks * 100
      qScore = questionMaxMarks > 0 ? Math.round((questionAwardedMarks / questionMaxMarks) * 100) : 0;

      const techScore = qScore;
      const commScore = Math.min(95, Math.round(40 + Math.min(55, words * 0.8)));

      if (conceptRatio >= 0.6) {
        allIdentifiedStrengths.push(
          `Solid grasp of ${concepts.slice(0, 2).join(" and ")} on Question ${idx + 1}.`
        );
      } else {
        allIdentifiedImprovements.push(
          `Deepen explanation of ${concepts.join(", ")} on Question ${idx + 1}.`
        );
      }

      feedback =
        qScore === 0
          ? "Your response did not directly address the interview question."
          : qScore >= 75
          ? "Great technical articulation with clear architectural trade-offs."
          : qScore >= 50
          ? "Good start, but expand on edge cases, scaling limits, and implementation trade-offs."
          : "Limited coverage of key concepts. Expand on the core architecture, data structures, and trade-offs.";

      technicalScoreSum += techScore;
      communicationScoreSum += commScore;
    }

    const catName = rubricSpec.rubricName;
    categoryBreakdown[catName] = categoryBreakdown[catName] || { awarded: 0, max: 0, criteriaCount: 0 };
    categoryBreakdown[catName].awarded += questionAwardedMarks;
    categoryBreakdown[catName].max += questionMaxMarks;
    categoryBreakdown[catName].criteriaCount += rubricSpec.criteria.length;

    questionReviews.push({
      questionText: resolvedQText,
      questionType: q.questionType || "technical",
      difficulty: q.difficulty || "Medium",
      answerText: answer || "No response submitted",
      expectedConcepts: concepts,
      score: qScore,
      feedback,
      criteria: evaluatedCriteria,
      rubricName: rubricSpec.rubricName,
      rubricType: cat,
      totalAwardedMarks: questionAwardedMarks,
      totalApplicableMarks: questionMaxMarks,
      aiEvaluation: {
        rubricName: rubricSpec.rubricName,
        rubricType: cat,
        criteria: evaluatedCriteria,
        totalAwardedMarks: questionAwardedMarks,
        totalApplicableMarks: questionMaxMarks,
        overallScore: qScore,
        strengths: qScore >= 70 ? ["Covered primary concepts clearly."] : [],
        improvements: qScore < 70 ? ["Elaborate on edge cases and mechanisms."] : [],
        feedback,
      },
    });

    totalScore += qScore;
  });

  const validQuestions = questions.length || 1;

  const overallRubricSummary = {
    totalMarksAwarded: totalOverallAwarded,
    totalMaxMarks: totalOverallMax,
    totalPercentage: totalOverallMax > 0 ? Math.round((totalOverallAwarded / totalOverallMax) * 100) : 0,
    coveredCount: totalCoveredCount,
    partiallyCoveredCount: totalPartiallyCoveredCount,
    missingCount: totalMissingCount,
    totalCriteriaCount: totalCoveredCount + totalPartiallyCoveredCount + totalMissingCount,
    categoryBreakdown,
    masteredCriteria: [...new Set(masteredCriteria)].slice(0, 6),
    criteriaNeedingPractice: [...new Set(criteriaNeedingPractice)].slice(0, 6),
  };

  // Handle completely unanswered session honestly
  if (answeredCount === 0) {
    return {
      overallScore: 0,
      technicalScore: 0,
      communicationScore: 0,
      rating: "Poor",
      strengths: [],
      improvements: [
        "Provide responses to questions to demonstrate technical problem solving.",
        "Practice speaking or typing answers covering the expected concepts.",
      ],
      summary: `You answered 0 of ${questions.length} questions in this ${trackName} session. No answers were submitted.`,
      recommendations: [
        "Attempt all questions in the mock session even if you only know high-level concepts.",
        "Use the STAR framework for behavioral questions and High-Level Design for architecture questions.",
      ],
      questions: questionReviews,
      overallRubricSummary,
      evaluatedBy: "keyword",
      hasAnswers: false,
    };
  }

  const avgOverall = Math.max(0, Math.min(100, Math.round(totalScore / validQuestions)));
  const avgTech = Math.max(0, Math.min(100, Math.round(technicalScoreSum / (answeredCount || 1))));
  const avgComm = Math.max(0, Math.min(100, Math.round(communicationScoreSum / (answeredCount || 1))));

  let rating = "Average";
  if (avgOverall >= 85) rating = "Excellent";
  else if (avgOverall >= 70) rating = "Good";
  else if (avgOverall >= 50) rating = "Average";
  else rating = "Poor";

  const strengths =
    allIdentifiedStrengths.length > 0
      ? allIdentifiedStrengths.slice(0, 4)
      : [
          "Demonstrated structured thinking across technical prompts.",
          "Engaged with question requirements and system components.",
        ];

  const improvements =
    allIdentifiedImprovements.length > 0
      ? allIdentifiedImprovements.slice(0, 4)
      : [
          "Detail quantitative throughput, latency metrics, and failure recovery.",
          "Address distributed race conditions and partition tolerance earlier in the discussion.",
        ];

  const recommendations = [
    "Structure complex system answers as: Requirements → High-Level Design → Deep Dive → Failure Modes.",
    "Quantify capacity estimates (QPS, storage, bandwidth) before choosing persistence technologies.",
    "Keep answers concise and emphasize the 'why' behind trade-offs rather than just naming tools.",
  ];

  return {
    overallScore: avgOverall,
    technicalScore: avgTech,
    communicationScore: avgComm,
    rating,
    strengths,
    improvements,
    summary: `You answered ${answeredCount} of ${questions.length} questions in this ${trackName} session. Your score of ${avgOverall}% reflects your answers' technical depth and concept coverage.`,
    recommendations,
    questions: questionReviews,
    overallRubricSummary,
    evaluatedBy: "keyword",
    hasAnswers: true,
  };
}

// ---------------------------------------------------------------------------
// Generate contextual Copilot hints & suggestions
// ---------------------------------------------------------------------------
export function getContextualCopilot({ action, question, answer = "" }) {
  if (!question) {
    return { title: "Copilot", text: "Ready to assist with your interview." };
  }

  const concepts =
    (Array.isArray(question.expectedConcepts) && question.expectedConcepts.length > 0
      ? question.expectedConcepts
      : Array.isArray(question.concepts) && question.concepts.length > 0
      ? question.concepts
      : null) || ["Architecture", "Trade-offs"];
  const conceptsStr = concepts.join(", ");

  if (action === "explain") {
    return {
      title: `Concept Breakdown: ${concepts[0] || "Key Principle"}`,
      text: `For this question, interviewers assess ${conceptsStr}. Break your answer down into: 1) What the pattern is, 2) Where it is placed in the stack, and 3) The concrete failure modes or bottlenecks it mitigates.`,
    };
  }

  if (action === "improve") {
    if (!answer || answer.length < 20) {
      return {
        title: "Answer Improvement Strategy",
        text: `You haven't provided enough detail yet. Start by defining the scope and core constraints, then address ${conceptsStr}.`,
      };
    }

    return {
      title: "Improvement Recommendations",
      text: `Your explanation touches upon relevant ideas. To reach an elite score, explicitly contrast alternative designs (e.g. push vs pull, synchronous vs asynchronous) and explain why your chosen design fits this scale best.`,
    };
  }

  if (action === "generate") {
    return {
      title: "Staff-Level Response Blueprint",
      text: `1. Scope & Scale: Define SLA, read/write ratio, and throughput targets.\n2. High-Level Diagram: Clients → Load Balancer → Stateless API → Cache → Sharded DB.\n3. Core Deep-Dive: Address ${conceptsStr} in detail.\n4. Resilience: Circuit breakers, rate limits, and fallback strategies.`,
    };
  }

  return {
    title: "Copilot Suggestion",
    text: `Keep your explanation structured. Address ${conceptsStr} directly.`,
  };
}
