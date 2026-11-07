import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Moon, Menu, X, ArrowRight } from "lucide-react";
import { useTheme } from "../../context/ThemeContext.jsx";

export default function LandingNavbar({ isAuthenticated, onStartSession }) {
  const navigate = useNavigate();
  const { resolvedTheme, setThemeMode } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleNavClick = (e, targetId) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const element = document.getElementById(targetId);
    if (element) {
      const yOffset = -80;
      const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  };

  const toggleTheme = () => {
    setThemeMode(resolvedTheme === "dark" ? "light" : "dark");
  };

  return (
    <header className={`prepzo-landing-nav ${scrolled ? "is-scrolled" : ""}`}>
      <div className="prepzo-landing-nav__inner">
        {/* LEFT: LOGO */}
        <Link to="/" className="prepzo-landing-nav__brand">
          <div className="prepzo-nav-logo-box">
            <span className="prepzo-nav-logo-letter">P</span>
          </div>
          <span className="prepzo-nav-brand-text">Prepzo</span>
        </Link>

        {/* CENTER: DESKTOP NAV LINKS */}
        <nav className="prepzo-landing-nav__menu" aria-label="Main Navigation">
          <a
            href="#how-it-works"
            onClick={(e) => handleNavClick(e, "how-it-works")}
            className="prepzo-landing-nav__link"
          >
            How It Works
          </a>
          <a
            href="#interview-modes"
            onClick={(e) => handleNavClick(e, "interview-modes")}
            className="prepzo-landing-nav__link"
          >
            Interview Modes
          </a>
          <a
            href="#ai-evaluation"
            onClick={(e) => handleNavClick(e, "ai-evaluation")}
            className="prepzo-landing-nav__link"
          >
            AI Evaluation
          </a>
          <a
            href="#analytics"
            onClick={(e) => handleNavClick(e, "analytics")}
            className="prepzo-landing-nav__link"
          >
            Analytics
          </a>
          <a
            href="#faq"
            onClick={(e) => handleNavClick(e, "faq")}
            className="prepzo-landing-nav__link"
          >
            FAQ
          </a>
        </nav>

        {/* RIGHT: ACTIONS */}
        <div className="prepzo-landing-nav__actions">
          <button
            type="button"
            className="prepzo-nav-theme-btn"
            onClick={toggleTheme}
            aria-label="Toggle theme mode"
            title={`Current theme: ${resolvedTheme}`}
          >
            <Moon size={16} className="prepzo-nav-moon-icon" />
          </button>

          {isAuthenticated ? (
            <button
              type="button"
              className="prepzo-nav-btn-signin"
              onClick={() => navigate("/dashboard")}
            >
              Dashboard
            </button>
          ) : (
            <button
              type="button"
              className="prepzo-nav-btn-signin"
              onClick={() =>
                navigate("/login", {
                  state: { from: { pathname: "/interview/setup" } },
                })
              }
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            className="prepzo-nav-btn-gold"
            onClick={onStartSession}
          >
            Start Free Session
          </button>

          <button
            type="button"
            className="prepzo-nav-burger-btn"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* MOBILE MENU DRAWER */}
      {mobileMenuOpen && (
        <div className="prepzo-landing-mobile-menu">
          <nav className="prepzo-mobile-nav-links">
            <a
              href="#how-it-works"
              onClick={(e) => handleNavClick(e, "how-it-works")}
            >
              How It Works
            </a>
            <a
              href="#interview-modes"
              onClick={(e) => handleNavClick(e, "interview-modes")}
            >
              Interview Modes
            </a>
            <a
              href="#ai-evaluation"
              onClick={(e) => handleNavClick(e, "ai-evaluation")}
            >
              AI Evaluation
            </a>
            <a
              href="#analytics"
              onClick={(e) => handleNavClick(e, "analytics")}
            >
              Analytics
            </a>
            <a
              href="#faq"
              onClick={(e) => handleNavClick(e, "faq")}
            >
              FAQ
            </a>
          </nav>
          <div className="prepzo-mobile-nav-buttons">
            {isAuthenticated ? (
              <button
                type="button"
                className="prepzo-nav-btn-signin full-width"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate("/dashboard");
                }}
              >
                Go to Dashboard
              </button>
            ) : (
              <button
                type="button"
                className="prepzo-nav-btn-signin full-width"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate("/login", {
                    state: { from: { pathname: "/interview/setup" } },
                  });
                }}
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              className="prepzo-nav-btn-gold full-width"
              onClick={() => {
                setMobileMenuOpen(false);
                onStartSession();
              }}
            >
              Start Free Session <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
