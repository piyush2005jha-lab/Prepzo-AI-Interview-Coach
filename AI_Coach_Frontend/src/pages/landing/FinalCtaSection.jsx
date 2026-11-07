import { ArrowRight, CheckCircle2 } from "lucide-react";

export default function FinalCtaSection({ onStartSession }) {
  return (
    <section className="prepzo-final-cta-section">
      <div className="prepzo-final-cta-container">
        {/* BACKGROUND AMBIENT GOLD GLOW */}
        <div className="prepzo-cta-ambient-glow" aria-hidden="true" />

        {/* CENTERED CTA CARD */}
        <div className="prepzo-final-cta-panel">
          <span className="prepzo-section-eyebrow">BEGIN DELIBERATE PRACTICE</span>

          <h2 className="prepzo-final-cta-headline">
            Ready to test your real interview readiness?
          </h2>

          <p className="prepzo-final-cta-desc">
            Start practicing, discover your weak areas, and build confidence through
            structured AI-powered interviews.
          </p>

          <div className="prepzo-final-cta-action">
            <button
              type="button"
              className="prepzo-btn-gold-large"
              onClick={onStartSession}
            >
              <span>START FREE SESSION</span>
              <ArrowRight size={20} className="prepzo-cta-btn-arrow" />
            </button>
          </div>

          <div className="prepzo-final-cta-perks">
            <div className="prepzo-cta-perk">
              <CheckCircle2 size={16} className="prepzo-perk-icon" />
              <span>No credit card required</span>
            </div>
            <div className="prepzo-cta-perk">
              <CheckCircle2 size={16} className="prepzo-perk-icon" />
              <span>Instant AI rubric feedback</span>
            </div>
            <div className="prepzo-cta-perk">
              <CheckCircle2 size={16} className="prepzo-perk-icon" />
              <span>7,200+ curated technical questions</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
