import { Layers, SlidersHorizontal, PlayCircle, BarChart3, ChevronRight } from "lucide-react";

export default function HowItWorksSection() {
  const steps = [
    {
      num: "01",
      icon: Layers,
      title: "Choose Your Interview",
      desc: "Select Software Engineering, DSA, System Design or HR.",
    },
    {
      num: "02",
      icon: SlidersHorizontal,
      title: "Select Your Questions",
      desc: "Choose difficulty, topics and question count from our curated question bank.",
    },
    {
      num: "03",
      icon: PlayCircle,
      title: "Adaptive Interview",
      desc: "Answer through voice or text. Experience relevant follow-up questions.",
    },
    {
      num: "04",
      icon: BarChart3,
      title: "Detailed Evaluation",
      desc: "Get a rubric-based evaluation, strengths, weaknesses and improvement recommendations.",
    },
  ];

  return (
    <section id="how-it-works" className="prepzo-how-section">
      <div className="prepzo-how-container">
        {/* HEADER */}
        <div className="prepzo-how-header">
          <span className="prepzo-section-eyebrow">HOW PREPZO WORKS</span>
          <h2 className="prepzo-section-title">
            From Preparation to Performance
          </h2>
          <p className="prepzo-section-subtitle">
            A structured, end-to-end interview experience powered by AI.
          </p>
        </div>

        {/* 4 CARDS GRID WITH CONNECTORS */}
        <div className="prepzo-how-grid">
          {steps.map((step, index) => {
            const IconComponent = step.icon;
            return (
              <div key={step.num} className="prepzo-how-step-wrapper">
                <div className="prepzo-how-card">
                  <div className="prepzo-how-card-top">
                    <div className="prepzo-how-icon-box">
                      <IconComponent size={20} className="prepzo-how-gold-icon" />
                    </div>
                    <span className="prepzo-how-card-num">{step.num}</span>
                  </div>

                  <h3 className="prepzo-how-card-title">{step.title}</h3>
                  <p className="prepzo-how-card-desc">{step.desc}</p>
                </div>

                {index < steps.length - 1 && (
                  <div className="prepzo-how-connector" aria-hidden="true">
                    <ChevronRight size={18} className="prepzo-connector-arrow" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
