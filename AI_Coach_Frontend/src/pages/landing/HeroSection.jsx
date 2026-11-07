import { useState } from "react";
import {
  ArrowRight,
  Zap,
  BarChart3,
  Layers,
  ShieldCheck,
  Grid,
  Clock,
  Bookmark,
  Share2,
  Maximize2,
  Mic,
  Volume2,
} from "lucide-react";

export default function HeroSection({ onStartSession, onExplore }) {
  const [activeInputMode, setActiveInputMode] = useState("voice");

  return (
    <section className="prepzo-hero-section">
      {/* BACKGROUND AMBIENT GLOW AND ORBITAL LINES */}
      <div className="prepzo-hero-bg-fx" aria-hidden="true">
        <div className="prepzo-hero-radial-glow" />
        <div className="prepzo-hero-orbit prepzo-hero-orbit--1" />
        <div className="prepzo-hero-orbit prepzo-hero-orbit--2" />
      </div>

      <div className="prepzo-hero-container">
        {/* =========================================================
            LEFT COLUMN: TYPOGRAPHY & CALL-TO-ACTION
        ========================================================= */}
        <div className="prepzo-hero-left">
          {/* EYEBROW BADGE */}
          <div className="prepzo-hero-eyebrow">
            <span className="prepzo-hero-eyebrow-text">
              AI-POWERED INTERVIEW PLATFORM
            </span>
          </div>

          {/* MAIN HEADLINE */}
          <h1 className="prepzo-hero-headline">
            <span className="prepzo-hero-headline-row">Interviews that measure</span>
            <span className="prepzo-hero-headline-row">your skills, not just</span>
            <span className="prepzo-hero-headline-row prepzo-hero-gold-highlight">your answers.</span>
          </h1>

          {/* SUPPORTING TEXT */}
          <p className="prepzo-hero-subtext">
            Practice real technical interviews, experience adaptive AI questioning,
            and understand exactly where you stand with detailed performance feedback.
          </p>

          {/* ACTION BUTTONS */}
          <div className="prepzo-hero-actions">
            <button
              type="button"
              className="prepzo-btn-gold-hero"
              onClick={onStartSession}
            >
              <span>Start Free Session</span>
              <ArrowRight size={18} className="prepzo-btn-arrow" />
            </button>

            <button
              type="button"
              className="prepzo-btn-dark-outline"
              onClick={onExplore}
            >
              Explore Prepzo
            </button>
          </div>

          {/* 4 COMPACT FEATURE INDICATORS */}
          <div className="prepzo-hero-badges-row">
            <div className="prepzo-hero-badge-item">
              <Zap size={15} className="prepzo-badge-gold-icon" />
              <span>Real Questions</span>
            </div>

            <div className="prepzo-hero-badge-item">
              <BarChart3 size={15} className="prepzo-badge-gold-icon" />
              <span>AI Evaluation</span>
            </div>

            <div className="prepzo-hero-badge-item">
              <Layers size={15} className="prepzo-badge-gold-icon" />
              <span>7,200+ Questions</span>
            </div>

            <div className="prepzo-hero-badge-item">
              <ShieldCheck size={15} className="prepzo-badge-gold-icon" />
              <span>Skill Analytics</span>
            </div>
          </div>
        </div>

        {/* =========================================================
            RIGHT COLUMN: PRODUCT PREVIEW CARD WITH 3D TILT & GLOW
        ========================================================= */}
        <div className="prepzo-hero-right">
          {/* Concentric decorative background rings centered behind card */}
          <div className="prepzo-card-backdrop-rings" aria-hidden="true">
            <div className="prepzo-card-ring prepzo-card-ring--1" />
            <div className="prepzo-card-ring prepzo-card-ring--2" />
            <div className="prepzo-card-ring prepzo-card-ring--3" />
          </div>

          {/* Layered warm gold ambient glow behind preview card */}
          <div className="prepzo-card-ambient-halo" aria-hidden="true" />
          <div className="prepzo-card-ambient-halo-core" aria-hidden="true" />

          {/* Soft ground-plane golden light reflection beneath card */}
          <div className="prepzo-card-reflection-beam" aria-hidden="true" />

          {/* Floating animation wrapper (avoids conflict with hover transform) */}
          <div className="prepzo-card-float-wrapper">
            <div className="prepzo-mockup-frame">
            {/* CARD TOP HEADER BAR */}
            <div className="prepzo-mockup-header">
              <div className="prepzo-mockup-header-left">
                <div className="prepzo-mockup-grid-btn" aria-hidden="true">
                  <Grid size={14} />
                </div>
                <div className="prepzo-mockup-title-block">
                  <h3 className="prepzo-mockup-title">
                    System Design Mock Session
                  </h3>
                  <div className="prepzo-mockup-meta-pills">
                    <span className="prepzo-meta-pill">Technical Round</span>
                    <span className="prepzo-meta-pill prepzo-meta-pill--gold">
                      Difficulty: Intermediate
                    </span>
                  </div>
                </div>
              </div>

              <div className="prepzo-mockup-header-right">
                <span className="prepzo-sample-eval-tag">
                  AI Evaluation (Sample)
                </span>
              </div>
            </div>

            {/* CARD MAIN BODY */}
            <div className="prepzo-mockup-body">
              {/* LEFT INTERFACE: QUESTION & CONTROLS */}
              <div className="prepzo-mockup-question-side">
                {/* QUESTION SUBHEADER */}
                <div className="prepzo-mockup-q-header">
                  <div className="prepzo-q-badges">
                    <span className="prepzo-q-num-pill">Question 01</span>
                    <span className="prepzo-q-source-pill">QUESTION BANK</span>
                  </div>
                  <div className="prepzo-q-actions">
                    <Clock size={14} className="prepzo-q-icon" />
                    <Bookmark size={14} className="prepzo-q-icon" />
                    <Share2 size={14} className="prepzo-q-icon" />
                    <Maximize2 size={14} className="prepzo-q-icon" />
                  </div>
                </div>

                {/* QUESTION TEXT */}
                <h4 className="prepzo-mockup-q-text">
                  How would you design a rate limiter for a public API?
                </h4>

                {/* HINT & CONCEPTS ROW */}
                <div className="prepzo-mockup-context-row">
                  <div className="prepzo-hint-card">
                    <span className="prepzo-context-label">💡 HINT</span>
                    <p className="prepzo-hint-content">
                      Discuss algorithms, storage, and distributed setup.
                    </p>
                  </div>

                  <div className="prepzo-concepts-card">
                    <span className="prepzo-context-label">EXPECTED CONCEPTS</span>
                    <div className="prepzo-concept-pills">
                      <span className="prepzo-concept-pill">Token Bucket</span>
                      <span className="prepzo-concept-pill">Leaky Bucket</span>
                      <span className="prepzo-concept-pill">Redis</span>
                      <span className="prepzo-concept-pill">Scalability</span>
                    </div>
                  </div>
                </div>

                {/* BOTTOM INTERACTION BAR */}
                <div className="prepzo-mockup-controls-row">
                  <div className="prepzo-mode-toggle-group">
                    <button
                      type="button"
                      className={`prepzo-mode-pill ${
                        activeInputMode === "voice" ? "is-active" : ""
                      }`}
                      onClick={() => setActiveInputMode("voice")}
                    >
                      <Volume2 size={13} />
                      Voice Mode
                    </button>
                    <button
                      type="button"
                      className={`prepzo-mode-pill ${
                        activeInputMode === "text" ? "is-active" : ""
                      }`}
                      onClick={() => setActiveInputMode("text")}
                    >
                      Text Mode
                    </button>
                  </div>

                  {/* GLOWING CENTER MICROPHONE BUTTON */}
                  <div className="prepzo-mockup-mic-wrapper">
                    <div className="prepzo-mic-glow-ring prepzo-mic-glow-ring--outer" />
                    <div className="prepzo-mic-glow-ring prepzo-mic-glow-ring--inner" />
                    <button
                      type="button"
                      className="prepzo-mockup-mic-btn"
                      aria-label="Microphone active indicator"
                    >
                      <Mic size={18} className="prepzo-mic-icon" />
                    </button>
                  </div>
                </div>
              </div>

              {/* RIGHT INTERFACE: COMPACT AI EVALUATION PANEL */}
              <div className="prepzo-mockup-eval-side">
                {/* CIRCULAR OVERALL SCORE GAUGE */}
                <div className="prepzo-gauge-wrapper">
                  <div className="prepzo-gauge-circle">
                    <svg className="prepzo-gauge-svg" viewBox="0 0 100 100">
                      <circle
                        className="prepzo-gauge-track"
                        cx="50"
                        cy="50"
                        r="42"
                      />
                      <circle
                        className="prepzo-gauge-fill"
                        cx="50"
                        cy="50"
                        r="42"
                        strokeDasharray="264"
                        strokeDashoffset="48"
                      />
                    </svg>
                    <div className="prepzo-gauge-center">
                      <span className="prepzo-gauge-score">82%</span>
                      <span className="prepzo-gauge-label">Overall Score</span>
                    </div>
                  </div>
                </div>

                {/* FIVE DIMENSION BARS */}
                <div className="prepzo-dimension-bars">
                  <div className="prepzo-dim-item">
                    <div className="prepzo-dim-meta">
                      <span className="prepzo-dim-name">Technical Correctness</span>
                      <span className="prepzo-dim-val">85%</span>
                    </div>
                    <div className="prepzo-dim-track">
                      <div
                        className="prepzo-dim-progress"
                        style={{ width: "85%" }}
                      />
                    </div>
                  </div>

                  <div className="prepzo-dim-item">
                    <div className="prepzo-dim-meta">
                      <span className="prepzo-dim-name">Completeness</span>
                      <span className="prepzo-dim-val">78%</span>
                    </div>
                    <div className="prepzo-dim-track">
                      <div
                        className="prepzo-dim-progress"
                        style={{ width: "78%" }}
                      />
                    </div>
                  </div>

                  <div className="prepzo-dim-item">
                    <div className="prepzo-dim-meta">
                      <span className="prepzo-dim-name">Explanation & Clarity</span>
                      <span className="prepzo-dim-val">83%</span>
                    </div>
                    <div className="prepzo-dim-track">
                      <div
                        className="prepzo-dim-progress"
                        style={{ width: "83%" }}
                      />
                    </div>
                  </div>

                  <div className="prepzo-dim-item">
                    <div className="prepzo-dim-meta">
                      <span className="prepzo-dim-name">Examples & Application</span>
                      <span className="prepzo-dim-val">80%</span>
                    </div>
                    <div className="prepzo-dim-track">
                      <div
                        className="prepzo-dim-progress"
                        style={{ width: "80%" }}
                      />
                    </div>
                  </div>

                  <div className="prepzo-dim-item">
                    <div className="prepzo-dim-meta">
                      <span className="prepzo-dim-name">Problem Solving</span>
                      <span className="prepzo-dim-val">84%</span>
                    </div>
                    <div className="prepzo-dim-track">
                      <div
                        className="prepzo-dim-progress"
                        style={{ width: "84%" }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
  );
}
