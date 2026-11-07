import { useState, useCallback, useEffect, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { User, Mail, Lock, Eye, EyeOff, AlertCircle } from "lucide-react";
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

export default function Register() {
  const navigate = useNavigate();
  const location = useLocation();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(true);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const googleButtonRef = useRef(null);

  const saveSession = useCallback(
    (data) => {
      localStorage.setItem("token", data.token);
      localStorage.setItem("isLoggedIn", "true");
      localStorage.setItem("user", JSON.stringify(data.user));

      const target = getIntendedDestination(location, "/interview/setup");
      navigate(target, { replace: true });
    },
    [location, navigate]
  );

  useEffect(() => {
    document.title = "Create Your Account — Prepzo";

    if (isUserAuthenticated()) {
      const target = getIntendedDestination(location, "/interview/setup");
      navigate(target, { replace: true });
    }
  }, [location, navigate]);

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
              throw new Error(data?.message || "Google sign-up failed.");
            }
            saveSession(data);
          } catch (googleError) {
            setError(googleError.message || "Google sign-up failed. Please try again.");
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
        text: "signup_with",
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

    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (!cleanName || !cleanEmail || !password || !confirmPassword) {
      setError("Please fill in all required fields.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match. Please verify.");
      return;
    }

    if (!agreeTerms) {
      setError("Please accept the terms and conditions to continue.");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const data = await apiRequest("/auth/register", {
        method: "POST",
        body: {
          name: cleanName,
          email: cleanEmail,
          password,
        },
      });

      if (!data?.success || !data?.token || !data?.user) {
        setError(data?.message || "Failed to create account.");
        return;
      }

      saveSession(data);
    } catch (err) {
      setError(err.message || "Unable to register right now. Please try again.");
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

        {/* RIGHT COLUMN: REGISTRATION CARD */}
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
              <h1 className="auth-card__title">Create Your Account</h1>
              <p className="auth-card__subtitle">
                Start practicing AI-guided mock interviews today.
              </p>
            </div>

            {/* ERROR ALERT */}
            {error && (
              <div className="auth-alert auth-alert--error" role="alert">
                <AlertCircle size={16} className="auth-alert__icon" />
                <span>{error}</span>
              </div>
            )}

            {/* REGISTRATION FORM */}
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              {/* FULL NAME */}
              <div className="auth-field">
                <label htmlFor="reg-name" className="auth-label">
                  Full name
                </label>
                <div className="auth-input-wrapper">
                  <User size={17} className="auth-input-icon" />
                  <input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Jane Doe"
                    className="auth-input"
                  />
                </div>
              </div>

              {/* EMAIL INPUT */}
              <div className="auth-field">
                <label htmlFor="reg-email" className="auth-label">
                  Email address
                </label>
                <div className="auth-input-wrapper">
                  <Mail size={17} className="auth-input-icon" />
                  <input
                    id="reg-email"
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

              {/* PASSWORD INPUT */}
              <div className="auth-field">
                <div className="auth-label-row">
                  <label htmlFor="reg-password" className="auth-label">
                    Password
                  </label>
                  <span className="auth-field-hint">Min. 8 characters</span>
                </div>
                <div className="auth-input-wrapper">
                  <Lock size={17} className="auth-input-icon" />
                  <input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Create a password"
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

              {/* CONFIRM PASSWORD INPUT */}
              <div className="auth-field">
                <label htmlFor="reg-confirm-password" className="auth-label">
                  Confirm password
                </label>
                <div className="auth-input-wrapper">
                  <Lock size={17} className="auth-input-icon" />
                  <input
                    id="reg-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Re-enter your password"
                    className="auth-input auth-input--has-toggle"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="auth-password-toggle"
                    aria-label={
                      showConfirmPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {/* TERMS & CONDITIONS CHECKBOX */}
              <div className="auth-row-options">
                <label className="auth-checkbox-label">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="auth-checkbox"
                  />
                  <span className="auth-checkbox-text">
                    I agree to the Terms of Service and Privacy Policy
                  </span>
                </label>
              </div>

              {/* GOLD SUBMIT BUTTON */}
              <button
                type="submit"
                className="auth-btn-gold"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <span className="auth-btn-content">
                    <span className="auth-btn-spinner" />
                    <span>Creating account...</span>
                  </span>
                ) : (
                  <span>Create Account</span>
                )}
              </button>

              {/* OR SEPARATOR */}
              <div className="auth-divider">
                <span>OR</span>
              </div>

              {/* CONTINUE WITH GOOGLE BUTTON */}
              <div className="auth-google-wrapper">
                <div
                  ref={googleButtonRef}
                  className="auth-google-gis"
                  aria-hidden={!import.meta.env.VITE_GOOGLE_CLIENT_ID}
                />
                <button
                  type="button"
                  onClick={handleGoogleFallbackClick}
                  className="auth-btn-google"
                >
                  <GoogleIcon />
                  <span>Continue with Google</span>
                </button>
              </div>

              {/* SIGN IN FOOTER LINK */}
              <p className="auth-card__footer">
                Already have an account?{" "}
                <Link to="/login" state={location.state} className="auth-link-gold">
                  Sign in
                </Link>
              </p>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
