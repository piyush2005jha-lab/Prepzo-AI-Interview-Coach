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
  token,
}) {
  if (!interviewId || !token) return null;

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
        },
      }
    );
    return data?.evaluation || null;
  } catch (err) {
    console.warn(
      `AI evaluation for Q${questionIndex + 1} failed (${err.message}). Falling back to local scorer.`
    );
    return null;
  }
}

// ---------------------------------------------------------------------------
// Backend session finalize — calls POST /api/interviews/:id/finalize
// Aggregates per-question AI evaluations into a session score.
// ---------------------------------------------------------------------------
export async function finalizeInterviewViaAI({ interviewId, token }) {
  if (!interviewId || !token) return null;

  try {
    const data = await apiRequest(
      `/interviews/${interviewId}/finalize`,
      { method: "POST", token }
    );
    return data || null;
  } catch (err) {
    console.warn("Session finalize call failed:", err.message);
    return null;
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

  questions.forEach((q, idx) => {
    const answer = String(answers[idx] || "").trim();
    const concepts = q.concepts || [];
    let qScore = 0;
    let feedback = "";

    if (!answer) {
      qScore = 20;
      feedback = "Question was skipped or no answer provided.";
      allIdentifiedImprovements.push(`Provide an overview for "${q.text.slice(0, 45)}…".`);
    } else {
      // 1. Concept keyword matching
      let matchedConcepts = 0;
      const lowerAnswer = answer.toLowerCase();

      concepts.forEach((concept) => {
        const parts = concept.toLowerCase().split(/\s+/);
        if (parts.some((p) => lowerAnswer.includes(p))) {
          matchedConcepts += 1;
        }
      });

      const conceptRatio = concepts.length > 0 ? matchedConcepts / concepts.length : 0.8;

      // 2. Length & detail
      const words = answer.split(/\s+/).filter(Boolean).length;
      let lengthScore = 50;
      if (words >= 60) lengthScore = 95;
      else if (words >= 35) lengthScore = 80;
      else if (words >= 15) lengthScore = 65;

      // 3. Technical score (keyword-based estimate)
      const techScore = Math.round(conceptRatio * 50 + (lengthScore / 100) * 50);
      // 4. Communication score
      const commScore = Math.min(95, Math.round(55 + Math.min(40, words * 0.6)));

      qScore = Math.round(techScore * 0.65 + commScore * 0.35);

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
        conceptRatio >= 0.7
          ? "Great technical articulation with clear architectural trade-offs."
          : "Good start, but expand on edge cases, scaling limits, and implementation trade-offs.";

      technicalScoreSum += techScore;
      communicationScoreSum += commScore;
    }

    questionReviews.push({
      questionText: q.text,
      questionType: q.questionType || "technical",
      difficulty: q.difficulty || "Medium",
      answerText: answer || "No response submitted",
      expectedConcepts: concepts,
      score: qScore,
      feedback,
    });

    totalScore += qScore;
  });

  const validQuestions = questions.length || 1;
  const avgOverall = Math.max(30, Math.min(96, Math.round(totalScore / validQuestions)));
  const avgTech = Math.max(30, Math.min(98, Math.round(technicalScoreSum / (answeredCount || 1))));
  const avgComm = Math.max(30, Math.min(95, Math.round(communicationScoreSum / (answeredCount || 1))));

  let rating = "Average";
  if (avgOverall >= 85) rating = "Excellent";
  else if (avgOverall >= 70) rating = "Good";
  else if (avgOverall < 50) rating = "Poor";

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
    summary: `You answered ${answeredCount} of ${questions.length} questions in this ${trackName} session. Your performance reflected a ${rating.toLowerCase()} balance of problem-solving and architectural articulation. (Scored by keyword analysis — configure an AI provider for LLM-based evaluation.)`,
    recommendations,
    questions: questionReviews,
    evaluatedBy: "keyword",
  };
}

// ---------------------------------------------------------------------------
// Generate contextual Copilot hints & suggestions
// ---------------------------------------------------------------------------
export function getContextualCopilot({ action, question, answer = "" }) {
  if (!question) {
    return { title: "Copilot", text: "Ready to assist with your interview." };
  }

  const concepts = question.concepts || ["Architecture", "Trade-offs"];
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
