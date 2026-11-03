// Evaluation rubric service for Prepzo AI Interview Coach
// Builds structured LLM prompts and validates AI evaluation JSON responses

// ---------------------------------------------------------------------------
// Rubric definitions
// ---------------------------------------------------------------------------

const TECHNICAL_RUBRIC = {
  dimensions: [
    { key: "technicalAccuracy",   label: "Technical Accuracy",    weight: 0.40, description: "Correctness of concepts, terminology, and claims" },
    { key: "depthAndDetail",      label: "Depth & Detail",         weight: 0.25, description: "Thoroughness of explanation, covering edge cases and trade-offs" },
    { key: "problemSolvingLogic", label: "Problem-Solving Logic",  weight: 0.15, description: "Structured reasoning, breaking down the problem, justifying decisions" },
    { key: "communication",       label: "Communication Clarity",  weight: 0.10, description: "Clear, concise and well-structured language" },
    { key: "practicalRelevance",  label: "Practical Relevance",    weight: 0.10, description: "Real-world applicability, performance and production awareness" },
  ],
  systemPromptSuffix: `\nEvaluate technical correctness first. Reward quantitative estimates (throughput, latency, storage), named technologies, and explicit trade-off comparisons. Penalise vague hand-waving.`,
};

const BEHAVIORAL_RUBRIC = {
  dimensions: [
    { key: "situation",  label: "Situation (STAR-S)",  weight: 0.15, description: "Clear, specific context and background" },
    { key: "task",       label: "Task (STAR-T)",        weight: 0.15, description: "Candidate's concrete role and responsibilities stated" },
    { key: "action",     label: "Action (STAR-A)",      weight: 0.40, description: "Specific steps taken by the candidate, not 'we'" },
    { key: "result",     label: "Result (STAR-R)",      weight: 0.20, description: "Measurable or clearly described outcome" },
    { key: "reflection", label: "Reflection & Growth",  weight: 0.10, description: "Insight, lesson learned or what they would do differently" },
  ],
  systemPromptSuffix: `\nApply the STAR framework strictly. Award full marks only when all four STAR components are identifiable. Penalise answers that use 'we' exclusively or skip outcomes.`,
};

const SYSTEM_DESIGN_RUBRIC = {
  dimensions: [
    { key: "requirementsScope",     label: "Requirements & Scope",       weight: 0.15, description: "Functional and non-functional requirements identified upfront" },
    { key: "highLevelDesign",       label: "High-Level Design",          weight: 0.20, description: "Component diagram, data flow, and service separation" },
    { key: "dataModelStorage",      label: "Data Model & Storage",       weight: 0.20, description: "Schema, DB selection rationale, indexing and sharding" },
    { key: "scalabilityResilience", label: "Scalability & Resilience",   weight: 0.25, description: "Load balancing, caching, failover, rate limiting, and capacity estimates" },
    { key: "tradeOffs",             label: "Trade-offs & Justification",  weight: 0.20, description: "CAP theorem awareness, consistency vs availability choices" },
  ],
  systemPromptSuffix: `\nExpect the candidate to structure the answer as: Requirements → High-Level Design → Deep Dive → Failure Modes. Reward quantitative capacity estimates (QPS, storage, bandwidth). Penalise vague component naming.`,
};

const CODING_RUBRIC = {
  dimensions: [
    { key: "correctness",      label: "Correctness",             weight: 0.40, description: "Algorithm produces correct output for all valid inputs" },
    { key: "complexity",       label: "Time & Space Complexity",  weight: 0.25, description: "Candidate correctly analyses Big-O and suggests optimisations" },
    { key: "codeQuality",      label: "Code Quality",            weight: 0.15, description: "Readable, well-named, avoids anti-patterns" },
    { key: "edgeCases",        label: "Edge Case Handling",      weight: 0.10, description: "Handles null, empty input, duplicates, overflow correctly" },
    { key: "communication",    label: "Communication",           weight: 0.10, description: "Explains approach clearly before and during coding" },
  ],
  systemPromptSuffix: `\nEvaluate code if present. For verbal descriptions, estimate correctness by algorithm description quality. Always check that the candidate verbalised complexity.`,
};

function getRubric(questionType) {
  switch ((questionType || "").toLowerCase()) {
    case "behavioral":
    case "hr":
    case "leadership":
      return BEHAVIORAL_RUBRIC;
    case "system_design":
    case "system design":
    case "design":
      return SYSTEM_DESIGN_RUBRIC;
    case "coding":
    case "dsa":
    case "algorithm":
      return CODING_RUBRIC;
    default:
      return TECHNICAL_RUBRIC;
  }
}

// ---------------------------------------------------------------------------
// Prompt builder
// ---------------------------------------------------------------------------

export function buildEvaluationPrompt({ questionText, answerText, questionType, difficulty, expectedConcepts }) {
  const rubric = getRubric(questionType);
  const rubricType = rubric === BEHAVIORAL_RUBRIC ? "behavioral" :
                     rubric === SYSTEM_DESIGN_RUBRIC ? "system_design" :
                     rubric === CODING_RUBRIC ? "coding" : "technical";

  const dimensionLines = rubric.dimensions
    .map((d) => `  - ${d.key} (${Math.round(d.weight * 100)}% weight): ${d.label} — ${d.description}`)
    .join("\n");

  const conceptList = Array.isArray(expectedConcepts) && expectedConcepts.length > 0
    ? expectedConcepts.join(", ")
    : "Not specified";

  const systemPrompt = `You are a senior engineering interviewer and technical assessment expert at a top-tier technology company.
You evaluate interview answers with precision, fairness, and specificity.
You ALWAYS respond with valid JSON only — no markdown fences, no preamble, no explanation outside the JSON object.${rubric.systemPromptSuffix}`;

  const userPrompt = `Evaluate the following interview answer according to the rubric below.

QUESTION TYPE: ${questionType || "Technical"}
DIFFICULTY: ${difficulty || "Medium"}
EXPECTED CONCEPTS TO COVER: ${conceptList}

INTERVIEW QUESTION:
${questionText}

CANDIDATE'S ANSWER:
${answerText && answerText.trim().length > 10
  ? answerText.trim()
  : "[No answer provided — candidate skipped this question]"}

RUBRIC DIMENSIONS (score each 0-100):
${dimensionLines}

Respond with ONLY this JSON structure (no markdown, no extra text):
{
  "rubricType": "${rubricType}",
  "dimensionScores": {
${rubric.dimensions.map((d) => `    "${d.key}": <integer 0-100>`).join(",\n")}
  },
  "overallScore": <integer 0-100, weighted average>,
  "strengths": [<string>, <string>],
  "improvements": [<string>, <string>],
  "missingConcepts": [<string or empty array>],
  "suggestedApproach": "<one concise paragraph with the model answer approach>",
  "followUpQuestion": "<one pointed follow-up question to probe gaps>",
  "feedback": "<two to three sentence evaluator-voice feedback paragraph>"
}`;

  return { systemPrompt, userPrompt, rubric };
}

// ---------------------------------------------------------------------------
// Response validator
// ---------------------------------------------------------------------------

export function validateEvaluationResponse(raw, rubric) {
  if (!raw || typeof raw !== "object") {
    throw new Error("Evaluation response is not a valid object.");
  }

  const dimensionKeys = rubric.dimensions.map((d) => d.key);

  // Validate and clamp dimension scores
  const dimensionScores = {};
  for (const key of dimensionKeys) {
    const score = raw.dimensionScores?.[key];
    if (typeof score !== "number" || Number.isNaN(score)) {
      dimensionScores[key] = 50; // safe default
    } else {
      dimensionScores[key] = Math.max(0, Math.min(100, Math.round(score)));
    }
  }

  // Compute weighted overall score from dimensions if LLM overall is absent/invalid
  const computedOverall = Math.round(
    rubric.dimensions.reduce((sum, d) => sum + (dimensionScores[d.key] || 0) * d.weight, 0)
  );

  const rawOverall = typeof raw.overallScore === "number" ? raw.overallScore : computedOverall;
  const overallScore = Math.max(0, Math.min(100, Math.round(rawOverall)));

  // Validate arrays
  const strengths = Array.isArray(raw.strengths)
    ? raw.strengths.filter((s) => typeof s === "string" && s.trim()).slice(0, 5)
    : ["Demonstrated engagement with the question."];

  const improvements = Array.isArray(raw.improvements)
    ? raw.improvements.filter((s) => typeof s === "string" && s.trim()).slice(0, 5)
    : ["Provide more depth and specific technical detail."];

  const missingConcepts = Array.isArray(raw.missingConcepts)
    ? raw.missingConcepts.filter((s) => typeof s === "string" && s.trim()).slice(0, 8)
    : [];

  const suggestedApproach = typeof raw.suggestedApproach === "string" && raw.suggestedApproach.trim()
    ? raw.suggestedApproach.trim().slice(0, 1200)
    : "Structure your answer clearly, covering key concepts and explaining your reasoning.";

  const followUpQuestion = typeof raw.followUpQuestion === "string" && raw.followUpQuestion.trim()
    ? raw.followUpQuestion.trim().slice(0, 300)
    : "Can you walk through a specific real-world example of this?";

  const feedback = typeof raw.feedback === "string" && raw.feedback.trim()
    ? raw.feedback.trim().slice(0, 600)
    : "Evaluation completed. Review the detailed breakdown above.";

  return {
    rubricType: raw.rubricType || "technical",
    dimensionScores,
    overallScore,
    computedOverall,
    strengths,
    improvements,
    missingConcepts,
    suggestedApproach,
    followUpQuestion,
    feedback,
  };
}

// ---------------------------------------------------------------------------
// Parse LLM raw text → JSON safely
// ---------------------------------------------------------------------------

export function parseLLMJson(rawText) {
  if (!rawText || typeof rawText !== "string") {
    throw new Error("Empty response from AI model.");
  }

  // Strip any markdown fences the model may have added despite instructions
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  // Extract JSON object if surrounded by extra text
  const objStart = cleaned.indexOf("{");
  const objEnd = cleaned.lastIndexOf("}");
  if (objStart !== -1 && objEnd > objStart) {
    cleaned = cleaned.slice(objStart, objEnd + 1);
  }

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`AI returned non-JSON evaluation response: ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// Session-level aggregate from per-question evaluations
// ---------------------------------------------------------------------------

export function aggregateSessionEvaluation(questionEvaluations) {
  if (!Array.isArray(questionEvaluations) || questionEvaluations.length === 0) {
    return null;
  }

  const validEvals = questionEvaluations.filter((e) => e && typeof e.overallScore === "number");
  if (validEvals.length === 0) return null;

  const avgOverall = Math.round(validEvals.reduce((s, e) => s + e.overallScore, 0) / validEvals.length);
  const allStrengths = validEvals.flatMap((e) => e.strengths || []);
  const allImprovements = validEvals.flatMap((e) => e.improvements || []);
  const allMissing = validEvals.flatMap((e) => e.missingConcepts || []);

  let rating = "Average";
  if (avgOverall >= 85) rating = "Excellent";
  else if (avgOverall >= 70) rating = "Good";
  else if (avgOverall < 50) rating = "Poor";

  return {
    overallScore: avgOverall,
    rating,
    strengths: [...new Set(allStrengths)].slice(0, 5),
    improvements: [...new Set(allImprovements)].slice(0, 5),
    missingConcepts: [...new Set(allMissing)].slice(0, 8),
    evaluatedBy: "ai",
  };
}

export { getRubric };
