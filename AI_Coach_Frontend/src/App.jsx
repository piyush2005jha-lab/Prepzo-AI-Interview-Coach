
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
import ForgotPassword from "./pages/login/ForgotPassword";
import Dashboard from "./pages/dashboard/Dashboard";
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
  const [status, setStatus] = useState("checking");

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem("token");

    if (!token) {
      clearSession();
      setStatus("unauthenticated");
      return () => controller.abort();
    }

    setStatus("checking");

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

        clearSession();
        setStatus("unauthenticated");
      });

    return () => controller.abort();
  }, [location.pathname, syncAppearanceFromServer]);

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
      <Route path="/" element={<Navigate to="/login" replace />} />

      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedPage>
            <Dashboard />
          </ProtectedPage>
        }
      />

      <Route
        path="/interview"
        element={
          <ProtectedPage>
            <Interview />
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
