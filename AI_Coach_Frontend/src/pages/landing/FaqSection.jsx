import { useState } from "react";
import { ChevronDown } from "lucide-react";

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState(0);

  const faqs = [
    {
      q: "What is Prepzo?",
      a: "Prepzo is an AI-powered technical interview preparation platform designed to help software engineers practice realistic interviews. It provides adaptive mock rounds across Software Engineering, DSA, System Design, and Behavioral HR, scoring each answer against rigorous hiring rubrics.",
    },
    {
      q: "Is Prepzo free to use?",
      a: "Yes. You can start a free session immediately to explore questions, practice voice or text interview simulations, and receive comprehensive rubric-based AI evaluations on your answers.",
    },
    {
      q: "How does AI evaluate answers?",
      a: "Prepzo evaluates answers across five key dimensions: Technical Correctness (40%), Completeness (25%), Explanation & Clarity (15%), Practical Examples (10%), and Problem-Solving & Reasoning (10%). Rather than relying on simple keyword matching, Prepzo analyzes algorithmic trade-offs, architecture decisions, and edge-case handling.",
    },
    {
      q: "Can I practice DSA and System Design?",
      a: "Yes. Prepzo includes over 7,200+ curated questions spanning Algorithms, Data Structures (DP, Graphs, Trees, Arrays), High-Level Distributed System Design (rate limiters, message queues, caches), Low-Level Object Oriented Design, and Behavioral STAR scenarios.",
    },
    {
      q: "Does Prepzo support voice interviews?",
      a: "Yes. You can switch between Voice Mode and Text Mode at any time. In Voice Mode, Prepzo uses speech recognition to capture your spoken explanations in real time, mimicking real telephone screens and on-site verbal rounds.",
    },
    {
      q: "Can I track my interview progress?",
      a: "Yes. Prepzo includes a dedicated Performance Analytics dashboard with readiness indicators, skill proficiency graphs, performance trend trajectories over time, and a full archive of past mock sessions with detailed scoring reports.",
    },
    {
      q: "Is my interview data private?",
      a: "Yes, privacy is a fundamental core principle. All interview evaluations, candidate answers, and optional camera composure signals are processed securely. Your credentials and answers are never used to train public machine learning models.",
    },
  ];

  const toggleAccordion = (index) => {
    setOpenIndex(openIndex === index ? -1 : index);
  };

  return (
    <section id="faq" className="prepzo-faq-section">
      <div className="prepzo-faq-container">
        {/* HEADER */}
        <div className="prepzo-faq-header">
          <span className="prepzo-section-eyebrow">COMMON QUESTIONS</span>
          <h2 className="prepzo-section-title">
            Frequently Asked Questions
          </h2>
          <p className="prepzo-section-subtitle">
            Everything you need to know about the Prepzo platform, interview modes, and AI evaluation.
          </p>
        </div>

        {/* ACCORDION LIST */}
        <div className="prepzo-faq-accordion">
          {faqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={idx}
                className={`prepzo-faq-item ${isOpen ? "is-open" : ""}`}
              >
                <button
                  type="button"
                  className="prepzo-faq-question-btn"
                  onClick={() => toggleAccordion(idx)}
                  aria-expanded={isOpen}
                >
                  <span className="prepzo-faq-q-text">{item.q}</span>
                  <div className="prepzo-faq-icon-wrap">
                    <ChevronDown size={18} className="prepzo-faq-chevron" />
                  </div>
                </button>

                <div className="prepzo-faq-answer-collapse">
                  <div className="prepzo-faq-answer-inner">
                    <p>{item.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
