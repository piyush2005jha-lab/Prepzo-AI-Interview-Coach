import { useTheme } from "../../context/ThemeContext";

export default function AppearanceCard() {
  const { themeMode, accent, setThemeMode, setAccent } = useTheme();

  const accents = [
    "Gold",
    "Green",
    "Blue",
    "Purple",
    "Red",
  ];

  const currentThemeTitle =
    themeMode === "system"
      ? "System"
      : themeMode === "light"
      ? "Light"
      : "Dark";

  const currentAccentTitle =
    accent.charAt(0).toUpperCase() + accent.slice(1);

  return (
    <section id="section-appearance" className="settings-card appearance-card">
      <div className="settings-card-heading">
        <div className="settings-card-icon">☼</div>

        <div>
          <h2>Appearance</h2>
          <p>Customize the look and feel of Prepzo.</p>
        </div>
      </div>

      {/* THEME */}
      <div className="setting-group">
        <label>Theme</label>

        <div className="theme-options">
          {["Dark", "Light", "System"].map((option) => (
            <button
              key={option}
              type="button"
              className={currentThemeTitle === option ? "selected" : ""}
              onClick={() => setThemeMode(option.toLowerCase())}
            >
              <span className="radio-dot" />

              {option}

              {currentThemeTitle === option && (
                <span className="selected-dot">•</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ACCENT */}
      <div className="setting-group">
        <label>Accent Color</label>

        <div className="accent-options">
          {accents.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              className={`accent-${color.toLowerCase()} ${
                currentAccentTitle === color ? "active" : ""
              }`}
              onClick={() => setAccent(color.toLowerCase())}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
