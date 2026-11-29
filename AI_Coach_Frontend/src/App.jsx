
import { lazy, Suspense, useEffect, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import { apiRequest } from "./services/api";
import { useTheme } from "./context/ThemeContext.jsx";

const Login = lazy(() => import("./pages/login/Login"));
const Register = lazy(() => import("./pages/login/Register"));
const ForgotPassword = lazy(() => import("./pages/login/ForgotPassword"));
const LandingPage = lazy(() => import("./pages/landing/LandingPage"));
const Dashboard = lazy(() => import("./pages/dashboard/Dashboard"));
const InterviewSetupPage = lazy(() => import("./pages/interview/InterviewSetupPage"));
const Interview = lazy(() => import("./pages/interview/Interview"));
const ResumeMockPage = lazy(() => import("./pages/interview/ResumeMockPage"));
const Analytics = lazy(() => import("./pages/analytics/Analytics"));
const MockHistory = lazy(() => import("./pages/MockHistory/MockHistory"));
const MockReport = lazy(() => import("./pages/MockHistory/MockReport"));
const AIInsights = lazy(() => import("./pages/AIInsights/AIInsights"));
const Resources = lazy(() => import("./pages/Resources/Resources"));
const ResourceDetail = lazy(() => import("./pages/Resources/ResourceDetail"));
const Settings = lazy(() => import("./pages/Settings/Settings"));
const Achievements = lazy(() => import("./pages/Achievements/Achievements"));

function PageLoader() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "var(--bg, #111111)",
        color: "var(--text-secondary, #aaa59b)",
        fontFamily: "inherit",
        fontSize: "14px",
      }}
      role="status"
      aria-live="polite"
    >
      Loading Prepzo...
    </main>
  );
}

function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("isLoggedIn");
  localStorage.removeItem("user");
}

function ProtectedRoute({ children }) {
  const location = useLocation();
  const { syncAppearanceFromServer } = useTheme();

  // Optimistically honor local session to prevent jarring screen flash or logout on refresh
  const [status, setStatus] = useState(() => {
    const token = localStorage.getItem("token");
    const loggedIn = localStorage.getItem("isLoggedIn");
    return token && loggedIn === "true" ? "authenticated" : "checking";
  });

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem("token");

    if (!token) {
      clearSession();
      setStatus("unauthenticated");
      return () => controller.abort();
    }

    apiRequest("/auth/me", {
      token,
      signal: controller.signal,
    })
      .then((data) => {
        if (!data?.success || !data?.user) {
          throw new Error("Invalid authentication response");
        }

        localStorage.setItem("user", JSON.stringify(data.user));
        localStorage.setItem("isLoggedIn", "true");
        if (data.user.appearance) {
          syncAppearanceFromServer(data.user.appearance);
        }
        setStatus("authenticated");
      })
      .catch((error) => {
        if (error.name === "AbortError") return;

        // Only clear session if explicitly unauthenticated (401 / 403 / invalid user)
        const isAuthError =
          error.status === 401 ||
          error.status === 403 ||
          error.message?.includes("User not found") ||
          error.message?.includes("Invalid authentication");

        if (isAuthError) {
          clearSession();
          setStatus("unauthenticated");
        }
      });

    return () => controller.abort();
  }, [syncAppearanceFromServer]);

  if (status === "checking") {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#111112",
          color: "#ffffff",
          fontFamily: "inherit",
        }}
        role="status"
        aria-live="polite"
      >
        Verifying your Prepzo session...
      </main>
    );
  }

  if (status === "unauthenticated") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

function ProtectedPage({ children }) {
  return <ProtectedRoute>{children}</ProtectedRoute>;
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
      {/* Public Landing & Authentication */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/signup" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      {/* Protected Interview Setup & Active Interview */}
      <Route
        path="/interview/setup"
        element={
          <ProtectedPage>
            <InterviewSetupPage />
          </ProtectedPage>
        }
      />
      <Route path="/interview-setup" element={<Navigate to="/interview/setup" replace />} />
      <Route path="/interview/new" element={<Navigate to="/interview/setup" replace />} />

      {/* Dedicated Resume-Based Mock & ATS Intelligence Route */}
      <Route
        path="/interview/resume"
        element={
          <ProtectedPage>
            <ResumeMockPage />
          </ProtectedPage>
        }
      />
      <Route path="/resume-mock" element={<Navigate to="/interview/resume" replace />} />

      <Route
        path="/interview"
        element={
          <ProtectedPage>
            <Interview />
          </ProtectedPage>
        }
      />

      <Route
        path="/dashboard"
        element={
          <ProtectedPage>
            <Dashboard />
          </ProtectedPage>
        }
      />

      <Route
        path="/analytics"
        element={
          <ProtectedPage>
            <Analytics />
          </ProtectedPage>
        }
      />

      <Route
        path="/mock-history"
        element={
          <ProtectedPage>
            <MockHistory />
          </ProtectedPage>
        }
      />

      <Route
        path="/mock-history/:sessionId/report"
        element={
          <ProtectedPage>
            <MockReport />
          </ProtectedPage>
        }
      />

      <Route
        path="/ai-insights"
        element={
          <ProtectedPage>
            <AIInsights />
          </ProtectedPage>
        }
      />

      <Route
        path="/resources"
        element={
          <ProtectedPage>
            <Resources />
          </ProtectedPage>
        }
      />

      <Route
        path="/resources/:resourceSlug"
        element={
          <ProtectedPage>
            <ResourceDetail />
          </ProtectedPage>
        }
      />

      <Route
        path="/settings"
        element={
          <ProtectedPage>
            <Settings />
          </ProtectedPage>
        }
      />

      <Route
        path="/achievements"
        element={
          <ProtectedPage>
            <Achievements />
          </ProtectedPage>
        }
      />

      <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}
