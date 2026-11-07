import { CheckCircle2, AlertTriangle, Lightbulb, HelpCircle, Shield, Award } from "lucide-react";

export default function ChallengeSection() {
  const dimensions = [
    { name: "Technical Correctness", weight: "40%", score: 88, desc: "Algorithmic safety, time/space complexity, distributed state" },
    { name: "Completeness of Answer", weight: "25%", score: 82, desc: "Coverage of edge cases, failovers, and cold starts" },
    { name: "Explanation and Clarity", weight: "15%", score: 86, desc: "Structured architectural narrative and trade-off rationale" },
    { name: "Examples / Practical Application", weight: "10%", score: 80, desc: "Real-world tech choices (Redis, token buckets, gateways)" },
    { name: "Problem-Solving and Reasoning", weight: "10%", score: 92, desc: "Adaptive handling of sudden traffic spike constraints" },
  ];

  return (
    <section id="ai-evaluation" className="prepzo-challenge-section">
      <div className="prepzo-challenge-container">
        {/* HEADER */}
        <div className="prepzo-challenge-header">
          <span className="prepzo-section-eyebrow">RIGOROUS RUBRIC EVALUATION</span>
          <h2 className="prepzo-section-title">
            Challenge Mode: Testing Understanding, Not Memorization.
          </h2>
          <p className="prepzo-section-subtitle">
            Prepzo doesn&apos;t reward keyword dropping. Our evaluation engine measures how you handle
            architectural trade-offs, explain distributed race conditions, and navigate follow-ups under pressure.
          </p>
        </div>

        {/* SAMPLE EVALUATION SHOWCASE CONTAINER */}
        <div className="prepzo-eval-showcase-card">
          {/* BANNER WITH WATERMARK BADGE */}
          <div className="prepzo-eval-banner">
            <div className="prepzo-eval-banner-left">
              <span className="prepzo-eval-badge-sample">SAMPLE EVALUATION RUBRIC</span>
              <span className="prepzo-eval-meta">System Design · Staff Engineer Standard</span>
            </div>
            <div className="prepzo-eval-banner-right">
              <div className="prepzo-overall-score-pill">
                <Award size={16} className="prepzo-score-gold-icon" />
                <span>Overall Evaluated Score: <strong>86 / 100</strong></span>
              </div>
            </div>
          </div>

          {/* QUESTION PROMPT */}
          <div className="prepzo-eval-question-box">
            <span className="prepzo-eval-q-tag">EVALUATED PROMPT</span>
            <h3 className="prepzo-eval-q-title">
              &ldquo;How would you design a rate limiter for a public API?&rdquo;
            </h3>
          </div>

          {/* 4 FEEDBACK CARDS */}
          <div className="prepzo-eval-cards-grid">
            {/* 1. What You Did Well */}
            <div className="prepzo-eval-card prepzo-eval-card--success">
              <div className="prepzo-eval-card-header">
                <CheckCircle2 size={18} className="prepzo-icon-success" />
                <h4>What You Did Well</h4>
              </div>
              <p className="prepzo-eval-card-text">
                Promptly recognized the advantages of a Redis-backed Token Bucket algorithm. Correctly proposed
                using Lua scripts to ensure atomicity across clustered Redis nodes and mitigate race conditions.
              </p>
            </div>

            {/* 2. What Was Missing */}
            <div className="prepzo-eval-card prepzo-eval-card--warning">
              <div className="prepzo-eval-card-header">
                <AlertTriangle size={18} className="prepzo-icon-warning" />
                <h4>What Was Missing</h4>
              </div>
              <p className="prepzo-eval-card-text">
                Did not address fallback degradation when the central Redis cluster experiences high latency
                (&gt;50ms) or network partitions between geo-distributed regions.
              </p>
            </div>

            {/* 3. How To Improve */}
            <div className="prepzo-eval-card prepzo-eval-card--info">
              <div className="prepzo-eval-card-header">
                <Lightbulb size={18} className="prepzo-icon-gold" />
                <h4>How To Improve</h4>
              </div>
              <p className="prepzo-eval-card-text">
                Incorporate a multi-tier rate limiting strategy: an in-memory local token cache at the API Gateway layer
                for immediate micro-burst rejection, backed by distributed Redis for global quota accounting.
              </p>
            </div>

            {/* 4. Likely Follow-up */}
            <div className="prepzo-eval-card prepzo-eval-card--followup">
              <div className="prepzo-eval-card-header">
                <HelpCircle size={18} className="prepzo-icon-gold" />
                <h4>Likely Follow-up</h4>
              </div>
              <p className="prepzo-eval-card-text">
                &ldquo;How would your rate limiter handle multi-tenant tiers (free vs. enterprise) without noisy
                neighbor starvation on the centralized datastore?&rdquo;
              </p>
            </div>
          </div>

          {/* 5 EVALUATION DIMENSIONS WITH WEIGHTS */}
          <div className="prepzo-eval-weights-panel">
            <div className="prepzo-weights-header">
              <Shield size={16} className="prepzo-shield-gold" />
              <h4>Five Weighted Evaluation Dimensions</h4>
              <span className="prepzo-weights-note">Based on industry standard FAANG hiring rubrics</span>
            </div>

            <div className="prepzo-weights-grid">
              {dimensions.map((dim) => (
                <div key={dim.name} className="prepzo-weight-row">
                  <div className="prepzo-weight-info">
                    <div className="prepzo-weight-title-row">
                      <span className="prepzo-weight-name">{dim.name}</span>
                      <span className="prepzo-weight-badge">Weight: {dim.weight}</span>
                    </div>
                    <span className="prepzo-weight-desc">{dim.desc}</span>
                  </div>

                  <div className="prepzo-weight-gauge">
                    <span className="prepzo-weight-score-num">{dim.score}%</span>
                    <div className="prepzo-weight-track">
                      <div
                        className="prepzo-weight-bar"
                        style={{ width: `${dim.score}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
