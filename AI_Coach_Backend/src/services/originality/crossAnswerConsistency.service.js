/**
 * Prepzo Cross-Answer Consistency Service
 *
 * Implements Part 6: Multi-question consistency and conceptual depth tracking.
 *
 * Analyzes candidate answers across an entire mock session to identify:
 * - Variance in conceptual depth between complex and foundational questions.
 * - Conceptual understanding inconsistencies (e.g., reciting high-level architecture
 *   on Q1 but struggling with foundational mechanics on a related topic).
 * - Generates targeted follow-up questions for interviewers to verify understanding.
 * - Strictly separated from plagiarism detection and scoring.
 */

import { tokenizeWords } from "./textSimilarity.service.js";

/**
 * Analyzes consistency across all questions answered in an interview session.
 *
 * @param {Array} questions - The session questions array with answerText, score, and aiEvaluation.
 * @returns {object} Consistency report with potential inconsistencies and recommended follow-up checks.
 */
export function analyzeCrossAnswerConsistency(questions = []) {
  if (!Array.isArray(questions) || questions.length < 2) {
    return {
      status: "insufficient_questions",
      overallConsistency: "consistent",
      confidence: "low",
      inconsistencies: [],
      recommendedFollowUps: [],
      notes: "At least 2 answered questions are required to analyze cross-answer consistency.",
    };
  }

  const answered = questions.filter(
    (q) => q && typeof q.answerText === "string" && q.answerText.trim().length >= 15 && !q.isSkipped
  );

  if (answered.length < 2) {
    return {
      status: "insufficient_data",
      overallConsistency: "consistent",
      confidence: "low",
      inconsistencies: [],
      recommendedFollowUps: [],
      notes: "Candidate has fewer than 2 answered questions.",
    };
  }

  const inconsistencies = [];
  const recommendedFollowUps = [];

  // 1. Metric: Vocabulary and answer length variance
  const lengths = answered.map((q) => tokenizeWords(q.answerText).length);
  const maxLen = Math.max(...lengths);
  const minLen = Math.min(...lengths);

  if (maxLen >= 120 && minLen <= 18) {
    inconsistencies.push({
      type: "response_depth_disparity",
      severity: "low",
      description: "Significant disparity in response depth and elaboration between questions.",
      evidence: `Detailed response had ${maxLen} words, while another response had only ${minLen} words.`,
    });
  }

  // 2. Score & Conceptual Depth Disparity on Related Topics
  for (let i = 0; i < answered.length; i++) {
    for (let j = i + 1; j < answered.length; j++) {
      const qA = answered[i];
      const qB = answered[j];
      const scoreA = typeof qA.score === "number" ? qA.score : qA.aiEvaluation?.overallScore ?? null;
      const scoreB = typeof qB.score === "number" ? qB.score : qB.aiEvaluation?.overallScore ?? null;

      // Check if topics or categories share non-empty overlap
      const topicA = String(qA.topic || "").trim().toLowerCase();
      const topicB = String(qB.topic || "").trim().toLowerCase();
      const catA = String(qA.category || "").trim().toLowerCase();
      const catB = String(qB.category || "").trim().toLowerCase();
      const sharedDomain =
        (topicA.length > 0 && topicB.length > 0 && (topicA.includes(topicB) || topicB.includes(topicA))) ||
        (catA.length > 0 && catB.length > 0 && catA === catB);

      if (sharedDomain && scoreA !== null && scoreB !== null) {
        const diff = Math.abs(scoreA - scoreB);
        if (diff >= 45) {
          const highQ = scoreA > scoreB ? qA : qB;
          const lowQ = scoreA > scoreB ? qB : qA;
          const highText = String(highQ.questionText || "Question").slice(0, 50);
          const lowText = String(lowQ.questionText || "Question").slice(0, 50);

          inconsistencies.push({
            type: "conceptual_mastery_variance",
            severity: "medium",
            description: `High mastery demonstrated on "${highText}..." (${Math.max(scoreA, scoreB)}/100) vs low mastery on related topic "${lowText}..." (${Math.min(scoreA, scoreB)}/100).`,
            evidence: `Score delta: ${diff} marks on shared ${highQ.topic || highQ.category || "technical"} domain.`,
          });

          recommendedFollowUps.push({
            questionKey: highQ.questionKey || `q_${i}`,
            topic: highQ.topic || highQ.category,
            suggestedProbe: `Ask candidate to explain how the mechanisms in "${highText.slice(0, 40)}..." apply to the scenario in "${lowText.slice(0, 40)}...".`,
          });
        }
      }
    }
  }

  const overallConsistency =
    inconsistencies.some((inc) => inc.severity === "high")
      ? "needs_probing"
      : inconsistencies.length > 0
      ? "slight_variance"
      : "consistent";

  return {
    status: "analyzed",
    overallConsistency,
    confidence: answered.length >= 3 ? "medium" : "low",
    inconsistencies,
    recommendedFollowUps: recommendedFollowUps.slice(0, 3),
    notes:
      inconsistencies.length > 0
        ? "Identified response depth variance across questions. Recommended for interviewer probing."
        : "Candidate demonstrated steady conceptual consistency across all answered questions.",
  };
}
