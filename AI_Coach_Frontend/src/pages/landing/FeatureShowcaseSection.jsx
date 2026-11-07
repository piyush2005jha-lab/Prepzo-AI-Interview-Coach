import {
  Bot,
  Database,
  Sparkles,
  Mic,
  Camera,
  ClipboardCheck,
  LineChart,
  BookOpen,
} from "lucide-react";

export default function FeatureShowcaseSection() {
  const features = [
    {
      icon: Bot,
      title: "AI Mock Interviews",
      desc: "Simulate real-world engineering loops with dynamic, adaptive follow-ups that challenge your specific technical reasoning.",
    },
    {
      icon: Database,
      title: "Structured Question Bank",
      desc: "Practice with over 7,200+ curated questions spanning Algorithms, Distributed Systems, Low-Level Design, and Behavioral HR.",
    },
    {
      icon: Sparkles,
      title: "Prepzo Copilot",
      desc: "Real-time contextual interview copilot that offers strategic hints, design checklists, and guided concept recaps when you get stuck.",
    },
    {
      icon: Mic,
      title: "Voice and Text Mode",
      desc: "Deliver answers with real-time speech recognition for realistic verbal rounds, or use code editor mode for implementation problems.",
    },
    {
      icon: Camera,
      title: "AI Camera Analysis",
      desc: "Optional edge-processed vision evaluation that tracks visual composure, pacing, and eye contact without recording or storing video.",
    },
    {
      icon: ClipboardCheck,
      title: "Detailed Answer Evaluation",
      desc: "Get institutional-grade rubric scoring on technical correctness, completeness, explanation clarity, trade-offs, and reasoning.",
    },
    {
      icon: LineChart,
      title: "Performance Analytics",
      desc: "Visualize your growth trajectory, skill distributions, and benchmark readiness index against real top-tier engineering hiring bars.",
    },
    {
      icon: BookOpen,
      title: "Personalized Resources",
      desc: "Receive algorithmic guides, curated system design whitepapers, and targeted practice plans tailored to your specific weak spots.",
    },
  ];

  return (
    <section id="interview-modes" className="prepzo-features-section">
      <div className="prepzo-features-container">
        {/* HEADER */}
        <div className="prepzo-features-header">
          <span className="prepzo-section-eyebrow">COMPREHENSIVE SUITE</span>
          <h2 className="prepzo-section-title">
            Engineered for High-Stakes Tech Interviews
          </h2>
          <p className="prepzo-section-subtitle">
            Every feature is built around the actual hiring standards of top-tier technology companies,
            giving you the deliberate practice necessary to perform with confidence.
          </p>
        </div>

        {/* 8 FEATURE CARDS GRID */}
        <div className="prepzo-features-grid">
          {features.map((item) => {
            const IconComponent = item.icon;
            return (
              <div key={item.title} className="prepzo-feature-card">
                <div className="prepzo-feature-icon-box">
                  <IconComponent size={22} className="prepzo-feature-gold-icon" />
                </div>
                <h3 className="prepzo-feature-title">{item.title}</h3>
                <p className="prepzo-feature-desc">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
