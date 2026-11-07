import { useState, useCallback, useEffect, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, AlertCircle } from "lucide-react";
import AuthVisualPanel from "./AuthVisualPanel.jsx";
import { apiRequest } from "../../services/api.js";
import { getIntendedDestination, isUserAuthenticated } from "../../utils/navigation.js";
import "./Login.css";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.616Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.583-5.036-3.71H.957v2.332A8.997 8.997 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.707A5.41 5.41 0 0 1 3.68 9c0-.593.102-1.17.284-1.707V4.961H.957A8.997 8.997 0 0 0 0 9c0 1.452.348 2.826.957 4.039l3.007-2.332Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.167 6.656 3.58 9 3.58Z"
      />
    </svg>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const googleButtonRef = useRef(null);

  const saveSession = useCallback(
    (data) => {
      localStorage.setItem("token", data.token);
      localStorage.setItem("isLoggedIn", "true");
      localStorage.setItem("user", JSON.stringify(data.user));

      if (rememberMe && email) {
        localStorage.setItem("prepzo_remember_email", email.trim());
      } else {
        localStorage.removeItem("prepzo_remember_email");
      }

      const target = getIntendedDestination(location, "/interview/setup");
      navigate(target, { replace: true });
    },
    [email, location, navigate, rememberMe]
  );

  // Redirect if already authenticated and handle initial load/params
  useEffect(() => {
    document.title = "Sign In — Prepzo";

    // If user is already authenticated and has a valid token, redirect directly without loop
    if (isUserAuthenticated()) {
      const target = getIntendedDestination(location, "/interview/setup");
      navigate(target, { replace: true });
      return;
    }

    try {
      const savedEmail = localStorage.getItem("prepzo_remember_email");
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch {
      // Ignore storage errors
    }

    // Check for redirect callback params (?token=... or ?error=...)
    try {
      const params = new URLSearchParams(location.search);
      const token = params.get("token");
      const userParam = params.get("user");
      const errorParam = params.get("error");

      if (errorParam) {
        setError(decodeURIComponent(errorParam));
      } else if (token) {
        let parsedUser = null;
        try {
          if (userParam) parsedUser = JSON.parse(decodeURIComponent(userParam));
        } catch {
          // Fallback
        }
        saveSession({
          token,
          user: parsedUser || {
            name: "Prepzo Member",
            email: "google-user@prepzo.com",
          },
        });
      }
    } catch (err) {
      console.error("Error processing URL auth params:", err);
    }
  }, [location.search, saveSession]);

  // Google OAuth Client Initialization
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || clientId.includes("your_google_oauth")) return undefined;

    let cancelled = false;

    const renderGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !googleButtonRef.current) return;

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          setError("");
          setIsSubmitting(true);
          try {
            const data = await apiRequest("/auth/google", {
              method: "POST",
              body: { credential },
            });
            if (!data?.success || !data?.token || !data?.user) {
              throw new Error(data?.message || "Google sign-in failed.");
            }
            saveSession(data);
          } catch (googleError) {
            setError(googleError.message || "Google sign-in failed. Please try again.");
          } finally {
            setIsSubmitting(false);
          }
        },
      });

      googleButtonRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: "filled_black",
        size: "large",
        shape: "rectangular",
        text: "continue_with",
        width: Math.max(260, Math.min(googleButtonRef.current.clientWidth || 360, 420)),
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else {
      let script = document.querySelector("script[data-google-identity]");
      if (!script) {
        script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.dataset.googleIdentity = "true";
        script.onload = renderGoogleButton;
        document.head.appendChild(script);
      } else {
        script.addEventListener("load", renderGoogleButton, { once: true });
      }
    }

    return () => {
      cancelled = true;
    };
  }, [saveSession]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Please enter both your email and password.");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: {
          email: cleanEmail,
          password,
        },
      });

      if (!data?.success || !data?.token || !data?.user) {
        setError(data?.message || "Invalid email or password.");
        return;
      }

      saveSession(data);
    } catch (err) {
      setError(err.message || "Unable to connect to the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleFallbackClick = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || clientId.includes("your_google_oauth")) {
      setError(
        "Google Sign-In is not configured yet. Please configure GOOGLE_CLIENT_ID in your backend .env and VITE_GOOGLE_CLIENT_ID in your frontend .env from Google Cloud Console."
      );
      return;
    }
    const target = getIntendedDestination(location, "/interview/setup");
    const backendUrl = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api").replace(/\/+$/, "");
    const redirectQuery = `?redirect=${encodeURIComponent(target)}`;

    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          // Fallback to server-side Google OAuth redirect if prompt is blocked or skipped
          window.location.href = `${backendUrl}/auth/google${redirectQuery}`;
        }
      });
    } else {
      window.location.href = `${backendUrl}/auth/google${redirectQuery}`;
    }
  };

  return (
    <div className="prepzo-auth-page">
      {/* BACKGROUND AMBIENT HALO EFFECT */}
      <div className="auth-bg-ambient" aria-hidden="true">
        <div className="auth-bg-glow-tl" />
        <div className="auth-bg-glow-br" />
      </div>

      <div className="auth-page-container">
        {/* LEFT COLUMN: BRANDING & 3D FLOATING EMBLEM */}
        <AuthVisualPanel />

        {/* RIGHT COLUMN: LOGIN CARD */}
        <main className="auth-card-panel">
          <div className="auth-card">
            {/* 1. BRAND LOGO AND NAME */}
            <Link to="/" className="auth-card__brand" aria-label="Prepzo Home">
              <div className="auth-card__logo-box">
                <span className="auth-card__logo-letter">P</span>
              </div>
              <span className="auth-card__brand-title">Prepzo</span>
            </Link>

            {/* 2. HEADING & 3. SUBTITLE */}
            <div className="auth-card__header">
              <h1 className="auth-card__title">Welcome Back</h1>
              <p className="auth-card__subtitle">
                Sign in to continue your interview preparation.
              </p>
            </div>

            {/* ERROR ALERT */}
            {error && (
              <div className="auth-alert auth-alert--error" role="alert">
                <AlertCircle size={16} className="auth-alert__icon" />
                <span>{error}</span>
              </div>
            )}

            {/* LOGIN FORM */}
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              {/* 4. EMAIL INPUT */}
              <div className="auth-field">
                <label htmlFor="login-email" className="auth-label">
                  Email address
                </label>
                <div className="auth-input-wrapper">
                  <Mail size={17} className="auth-input-icon" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="name@company.com"
                    className="auth-input"
                  />
                </div>
              </div>

              {/* 5. PASSWORD INPUT WITH SHOW/HIDE TOGGLE */}
              <div className="auth-field">
                <label htmlFor="login-password" className="auth-label">
                  Password
                </label>
                <div className="auth-input-wrapper">
                  <Lock size={17} className="auth-input-icon" />
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="••••••••••••"
                    className="auth-input auth-input--has-toggle"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="auth-password-toggle"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {/* 6. REMEMBER ME & 7. FORGOT PASSWORD */}
              <div className="auth-row-options">
                <label className="auth-checkbox-label">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="auth-checkbox"
                  />
                  <span className="auth-checkbox-text">Remember me</span>
                </label>

                <Link to="/forgot-password" className="auth-forgot-link">
                  Forgot password?
                </Link>
              </div>

              {/* 8. GOLD SIGN IN BUTTON */}
              <button
                type="submit"
                className="auth-btn-gold"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <span className="auth-btn-content">
                    <span className="auth-btn-spinner" />
                    <span>Signing in...</span>
                  </span>
                ) : (
                  <span>Sign In</span>
                )}
              </button>

              {/* 9. OR SEPARATOR */}
              <div className="auth-divider">
                <span>OR</span>
              </div>

              {/* 10. CONTINUE WITH GOOGLE BUTTON */}
              <div className="auth-google-wrapper">
                {/* Native GIS Render Container */}
                <div
                  ref={googleButtonRef}
                  className="auth-google-gis"
                  aria-hidden={!import.meta.env.VITE_GOOGLE_CLIENT_ID}
                />

                {/* Branded Dark & Gold Fallback / Overlay Button */}
                <button
                  type="button"
                  onClick={handleGoogleFallbackClick}
                  className="auth-btn-google"
                >
                  <GoogleIcon />
                  <span>Continue with Google</span>
                </button>
              </div>

              {/* 11. REGISTRATION LINK */}
              <p className="auth-card__footer">
                Don&apos;t have an account?{" "}
                <Link to="/register" state={location.state} className="auth-link-gold">
                  Create an account
                </Link>
              </p>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
