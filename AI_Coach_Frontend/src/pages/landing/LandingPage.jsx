import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { navigateToStartSession, isUserAuthenticated } from "../../utils/navigation.js";

import LandingNavbar from "./LandingNavbar.jsx";
import HeroSection from "./HeroSection.jsx";
import HowItWorksSection from "./HowItWorksSection.jsx";
import ChallengeSection from "./ChallengeSection.jsx";
import AnalyticsSection from "./AnalyticsSection.jsx";
import FeatureShowcaseSection from "./FeatureShowcaseSection.jsx";
import FinalCtaSection from "./FinalCtaSection.jsx";
import FaqSection from "./FaqSection.jsx";
import LandingFooter from "./LandingFooter.jsx";

import "./LandingPage.css";

export default function LandingPage() {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    document.title = "Prepzo — AI-Powered Technical Interview Platform";
    setIsAuthenticated(isUserAuthenticated());
  }, []);

  const handleStartSession = () => {
    navigateToStartSession(navigate, isAuthenticated);
  };

  const handleExplore = () => {
    const el = document.getElementById("how-it-works");
    if (el) {
      const yOffset = -70;
      const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  };

  return (
    <div className="prepzo-landing">
      {/* STICKY NAVBAR */}
      <LandingNavbar
        isAuthenticated={isAuthenticated}
        onStartSession={handleStartSession}
      />

      {/* MAIN SECTIONS */}
      <main className="prepzo-landing-main">
        {/* HERO SECTION */}
        <HeroSection
          onStartSession={handleStartSession}
          onExplore={handleExplore}
        />

        {/* HOW PREPZO WORKS (IMMEDIATELY BELOW HERO) */}
        <HowItWorksSection />

        {/* CHALLENGE MODE & EVALUATION SECTION */}
        <ChallengeSection />

        {/* VISUAL ANALYTICS SECTION */}
        <AnalyticsSection />

        {/* FEATURE SHOWCASE SECTION */}
        <FeatureShowcaseSection />

        {/* FINAL CTA SECTION */}
        <FinalCtaSection onStartSession={handleStartSession} />

        {/* FAQ ACCORDION */}
        <FaqSection />
      </main>

      {/* FOOTER */}
      <LandingFooter onStartSession={handleStartSession} />
    </div>
  );
}
