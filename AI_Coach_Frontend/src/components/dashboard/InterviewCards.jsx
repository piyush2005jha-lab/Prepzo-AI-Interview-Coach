import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "../../styles/dashboard/interviewCards.css";

const DEFAULT_CARDS = [
  {
    no: "I — HR ROUND",
    title: "Culture and comms",
    desc: "Behavioural, culture-fit and soft-skill questions.",
    mastery: 0,
  },
  {
    no: "II — SOFTWARE ROUND",
    title: "Technical assessment",
    desc: "DSA, problem-solving and system design questions.",
    mastery: 0,
  },
  {
    no: "III — SYSTEM DESIGN",
    title: "Architecture deep-dive",
    desc: "Scalability, trade-offs and design walkthroughs.",
    mastery: 0,
  },
];

export default function InterviewCards({ trackMastery }) {
  const navigate = useNavigate();

  const cards = Array.isArray(trackMastery) && trackMastery.length === 3
    ? trackMastery
    : DEFAULT_CARDS;

  const [widths, setWidths] = useState(cards.map(() => 0));

  useEffect(() => {
    const t = setTimeout(() => setWidths(cards.map((c) => c.mastery)), 200);
    return () => clearTimeout(t);
  }, [cards]);

  function handleStartTrack(card) {
    navigate("/interview/setup", {
      state: {
        track: card.title,
        round: card.no,
        category: card.title,
      },
    });
  }

  return (
    <>
      <div className="section-head">
        <div>
          <div className="section-heading">
            <div>
              <span className="section-tag">INTERVIEWS</span>
              <h2>Choose Your Interview Type</h2>
            </div>
          </div>
          <div className="sub">Select a category to start a new session</div>
        </div>
        <div
          className="link"
          onClick={() => navigate("/mock-history")}
          role="button"
          tabIndex={0}
        >
          View history →
        </div>
      </div>

      <div className="types">
        {cards.map((card, i) => (
          <div
            className="tcard"
            key={card.no}
            onClick={() => handleStartTrack(card)}
            style={{ cursor: "pointer" }}
            role="button"
            tabIndex={0}
          >
            <div className="no">{card.no}</div>
            <h3>{card.title}</h3>
            <p>{card.desc}</p>
            <div className="mtrack">
              <div className="mfill" style={{ width: `${widths[i]}%` }} />
            </div>
            <div className="mrow">
              <span>Mastery</span>
              <span>{card.mastery}%</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
