
import { useEffect, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import { apiRequest } from "./services/api";
import { useTheme } from "./context/ThemeContext.jsx";

import Login from "./pages/login/Login";
import Register from "./pages/login/Register";
import ForgotPassword from "./pages/login/ForgotPassword";
import LandingPage from "./pages/landing/LandingPage";
import Dashboard from "./pages/dashboard/Dashboard";
import InterviewSetupPage from "./pages/interview/InterviewSetupPage";
import Interview from "./pages/interview/Interview";
import Analytics from "./pages/analytics/Analytics";
import MockHistory from "./pages/MockHistory/MockHistory";
import MockReport from "./pages/MockHistory/MockReport";
import AIInsights from "./pages/AIInsights/AIInsights";
import Resources from "./pages/Resources/Resources";
import ResourceDetail from "./pages/Resources/ResourceDetail";
import Settings from "./pages/Settings/Settings";
import Achievements from "./pages/Achievements/Achievements";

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
  );
}
