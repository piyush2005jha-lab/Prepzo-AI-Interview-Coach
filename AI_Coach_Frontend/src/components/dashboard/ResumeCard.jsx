import { useEffect, useRef, useState } from "react";
import "../../styles/dashboard/resumeCard.css";

const PERSONAS = ["Friendly HR", "Strict tech lead", "Bar raiser"];

export default function ResumeCard({ xpProgress, starCount, user }) {
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [resumeMeta, setResumeMeta] = useState(null);
  const [xpWidth, setXpWidth] = useState(0);
  const [activePersona, setActivePersona] = useState(PERSONAS[0]);

  const targetWidth = xpProgress?.width ?? 0;
  const currentXp = xpProgress?.currentXp ?? 0;
  const targetXp = xpProgress?.targetXp ?? 500;
  const starsActive = Number(starCount ?? 3);

  useEffect(() => {
    const t = setTimeout(() => setXpWidth(targetWidth), 200);
    return () => clearTimeout(t);
  }, [targetWidth]);

  function handleFile(file) {
    if (!file) return;
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    setResumeMeta({
      name: file.name,
      meta: `${sizeMb} MB · uploaded just now`,
    });
    setUploaded(true);
  }

  function handleDragOver(e) {
    e.preventDefault();
    setDragging(true);
  }
  function handleDragLeave(e) {
    e.preventDefault();
    setDragging(false);
  }
  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    } else {
      setUploaded(true);
    }
  }

  function handleClickUpload() {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    } else {
      setUploaded(true);
    }
  }

  function handleFileChange(e) {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  }

  const defaultResumeName = user?.name
    ? `${user.name.trim().replace(/\s+/g, "_")}_Resume.pdf`
    : "Candidate_Resume.pdf";

  return (
    <div className="panel">
      <div className="panel-title">
        <h3>Resume-based mock</h3>
        <span>New</span>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        style={{ display: "none" }}
        accept=".pdf,.doc,.docx"
        onChange={handleFileChange}
      />

      {!uploaded && (
        <div
          className={`upload-zone ${dragging ? "drag" : ""}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleClickUpload}
          role="button"
          tabIndex={0}
        >
          <div className="up-icon">↑</div>
          <h3>Drop your resume PDF</h3>
          <p>Questions written around your actual projects.</p>
        </div>
      )}

      {uploaded && (
        <div className="pdf-thumb">
          <div className="icon">PDF</div>
          <div>
            <div className="name">{resumeMeta?.name || defaultResumeName}</div>
            <div className="meta">{resumeMeta?.meta || "1.8 MB · uploaded just now"}</div>
          </div>
          <div className="status">✓ Ready</div>
        </div>
      )}

      <div className="xp-row">
        <span>XP progress</span>
        <b>{currentXp} / {targetXp} XP</b>
      </div>
      <div className="xp-track">
        <div className="xp-fill" style={{ width: `${xpWidth}%` }} />
      </div>

      <div className="stars">
        {[1, 2, 3, 4, 5].map((starNum) => (
          <span
            key={starNum}
            className={`s ${starNum <= starsActive ? "" : "off"}`}
          >
            ★
          </span>
        ))}
        <span className="lbl">AI-rated questions</span>
      </div>

      <div className="persona-row">
        {PERSONAS.map((persona) => (
          <div
            key={persona}
            className={`persona-chip ${persona === activePersona ? "active" : ""}`}
            onClick={() => setActivePersona(persona)}
          >
            {persona}
          </div>
        ))}
      </div>
    </div>
  );
}
