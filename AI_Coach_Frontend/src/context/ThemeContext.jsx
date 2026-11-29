import { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { apiRequest } from "../services/api";

const ThemeContext = createContext(null);

const VALID_THEMES = ["dark", "light", "system"];
const VALID_ACCENTS = ["gold", "green", "blue", "purple", "red"];

function getSystemTheme() {
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "dark";
}

function getInitialThemeMode() {
  try {
    const saved = localStorage.getItem("prepzo_theme_mode");
    if (saved && VALID_THEMES.includes(saved.toLowerCase())) {
      return saved.toLowerCase();
    }
    const userRaw = localStorage.getItem("user");
    if (userRaw) {
      const u = JSON.parse(userRaw);
      if (u.appearance?.theme && VALID_THEMES.includes(u.appearance.theme.toLowerCase())) {
        return u.appearance.theme.toLowerCase();
      }
    }
  } catch {
    // fallback
  }
  return "dark";
}

function getInitialAccent() {
  try {
    const saved = localStorage.getItem("prepzo_accent");
    if (saved && VALID_ACCENTS.includes(saved.toLowerCase())) {
      return saved.toLowerCase();
    }
    const userRaw = localStorage.getItem("user");
    if (userRaw) {
      const u = JSON.parse(userRaw);
      if (u.appearance?.accent && VALID_ACCENTS.includes(u.appearance.accent.toLowerCase())) {
        return u.appearance.accent.toLowerCase();
      }
    }
  } catch {
    // fallback
  }
  return "gold";
}

export function ThemeProvider({ children }) {
  const [themeMode, setThemeModeState] = useState(getInitialThemeMode);
  const [accent, setAccentState] = useState(getInitialAccent);
  const [systemPreference, setSystemPreference] = useState(getSystemTheme);

  // Compute the active effective visual theme
  const resolvedTheme = themeMode === "system" ? systemPreference : themeMode;

  // Apply theme attributes to document.documentElement immediately
  const applyAttributes = useCallback((currentTheme, currentAccent) => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.setAttribute("data-theme", currentTheme);
    root.setAttribute("data-accent", currentAccent);
    root.style.colorScheme = currentTheme;
  }, []);

  useEffect(() => {
    applyAttributes(resolvedTheme, accent);
  }, [resolvedTheme, accent, applyAttributes]);

  // Listen for system theme changes when in 'system' mode
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const handleChange = (e) => {
      setSystemPreference(e.matches ? "dark" : "light");
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", handleChange);
      return () => mediaQuery.removeEventListener("change", handleChange);
    } else if (mediaQuery.addListener) {
      mediaQuery.addListener(handleChange);
      return () => mediaQuery.removeListener(handleChange);
    }
  }, []);

  const setThemeMode = useCallback((newMode) => {
    const cleanMode = String(newMode).toLowerCase().trim();
    if (!VALID_THEMES.includes(cleanMode)) return;

    setThemeModeState(cleanMode);
    try {
      localStorage.setItem("prepzo_theme_mode", cleanMode);
    } catch {}

    const effective = cleanMode === "system" ? getSystemTheme() : cleanMode;
    applyAttributes(effective, accent);

    // Save to backend if user is authenticated
    const token = localStorage.getItem("token");
    if (token) {
      apiRequest("/settings/appearance", {
        method: "PUT",
        token,
        body: { theme: cleanMode },
      }).catch(() => {});
    }
  }, [accent, applyAttributes]);

  const setAccent = useCallback((newAccent) => {
    const cleanAccent = String(newAccent).toLowerCase().trim();
    if (!VALID_ACCENTS.includes(cleanAccent)) return;

    setAccentState(cleanAccent);
    try {
      localStorage.setItem("prepzo_accent", cleanAccent);
    } catch {}

    applyAttributes(resolvedTheme, cleanAccent);

    // Save to backend if user is authenticated
    const token = localStorage.getItem("token");
    if (token) {
      apiRequest("/settings/appearance", {
        method: "PUT",
        token,
        body: { accent: cleanAccent },
      }).catch(() => {});
    }
  }, [resolvedTheme, applyAttributes]);

  const syncAppearanceFromServer = useCallback((serverAppearance) => {
    if (!serverAppearance) return;
    if (serverAppearance.theme && VALID_THEMES.includes(serverAppearance.theme.toLowerCase())) {
      const mode = serverAppearance.theme.toLowerCase();
      setThemeModeState(mode);
      try {
        localStorage.setItem("prepzo_theme_mode", mode);
      } catch {}
    }
    if (serverAppearance.accent && VALID_ACCENTS.includes(serverAppearance.accent.toLowerCase())) {
      const acc = serverAppearance.accent.toLowerCase();
      setAccentState(acc);
      try {
        localStorage.setItem("prepzo_accent", acc);
      } catch {}
    }
  }, []);

  const contextValue = useMemo(
    () => ({
      themeMode,
      resolvedTheme,
      accent,
      setThemeMode,
      setAccent,
      syncAppearanceFromServer,
    }),
    [themeMode, resolvedTheme, accent, setThemeMode, setAccent, syncAppearanceFromServer]
  );

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
