import { useState, useEffect } from "react";
import { apiRequest } from "../../services/api";

export default function InterviewPreferences({ initialData, onUpdated }) {
  const [difficulty, setDifficulty] = useState("Medium");
  const [duration, setDuration] = useState("60 minutes");
  const [questions, setQuestions] = useState("Mixed");
  const [language, setLanguage] = useState("JavaScript");
  const [mode, setMode] = useState("both");
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (initialData) {
      if (initialData.defaultDifficulty) setDifficulty(initialData.defaultDifficulty);
      if (initialData.defaultDuration) setDuration(initialData.defaultDuration);
      if (initialData.questionTypes) setQuestions(initialData.questionTypes);
      if (initialData.codingLanguage) setLanguage(initialData.codingLanguage);
      if (initialData.preferredMode) setMode(initialData.preferredMode);
    }
  }, [initialData]);

  const handleUpdate = async (field, value) => {
    const updated = {
      defaultDifficulty: field === "difficulty" ? value : difficulty,
      defaultDuration: field === "duration" ? value : duration,
      questionTypes: field === "questions" ? value : questions,
      codingLanguage: field === "language" ? value : language,
      preferredMode: field === "mode" ? value : mode,
    };

    if (field === "difficulty") setDifficulty(value);
    if (field === "duration") setDuration(value);
    if (field === "questions") setQuestions(value);
    if (field === "language") setLanguage(value);
    if (field === "mode") setMode(value);

    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/settings/interview-preferences", {
        method: "PUT",
        token,
        body: updated,
      });

      // Update local storage user preferences
      const rawUser = localStorage.getItem("user");
      if (rawUser) {
        const u = JSON.parse(rawUser);
        u.interviewPreferences = updated;
        localStorage.setItem("user", JSON.stringify(u));
      }

      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
      if (onUpdated) onUpdated(res.interviewPreferences || updated);
    } catch {
      // Non-blocking
    }
  };

  return (
    <section id="section-interview-preferences" className="settings-card preferences-card">
      <div className="settings-card-heading">
        <div className="settings-card-icon">◉</div>

        <div>
          <h2>Interview Preferences</h2>
          <p>
            Customize your interview experience.
            {savedNotice && (
              <span style={{ color: "var(--accent-color)", marginLeft: 8, fontSize: "8px" }}>
                ✓ Saved
              </span>
            )}
          </p>
        </div>
      </div>

      <PreferenceRow
        label="Default difficulty"
        value={difficulty}
        onChange={(val) => handleUpdate("difficulty", val)}
        options={["Easy", "Medium", "Hard", "Adaptive"]}
      />

      <PreferenceRow
        label="Default duration"
        value={duration}
        onChange={(val) => handleUpdate("duration", val)}
        options={["15 minutes", "30 minutes", "45 minutes", "60 minutes", "90 minutes"]}
      />

      <PreferenceRow
        label="Preferred question types"
        value={questions}
        onChange={(val) => handleUpdate("questions", val)}
        options={["Mixed", "Technical", "Behavioral", "System Design", "DSA"]}
      />

      <PreferenceRow
        label="Coding language"
        value={language}
        onChange={(val) => handleUpdate("language", val)}
        options={["JavaScript", "Java", "Python", "C++"]}
      />

      <PreferenceRow
        label="Preferred input mode"
        value={mode}
        onChange={(val) => handleUpdate("mode", val)}
        options={["both", "voice", "text"]}
        formatOption={(opt) => (opt === "both" ? "Voice & Text" : opt.charAt(0).toUpperCase() + opt.slice(1))}
      />
    </section>
  );
}

function PreferenceRow({ label, value, onChange, options, formatOption }) {
  return (
    <div className="preference-row">
      <span>{label}</span>

      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {formatOption ? formatOption(option) : option}
          </option>
        ))}
      </select>
    </div>
  );
}
