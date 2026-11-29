import { Link } from "react-router-dom";

export default function LandingFooter({ onStartSession }) {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="prepzo-landing-footer">
      <div className="prepzo-footer-container">
        {/* TOP ROW */}
        <div className="prepzo-footer-top-grid">
          {/* BRAND COLUMN */}
          <div className="prepzo-footer-brand-col">
            <div className="prepzo-footer-logo-row">
              <div className="prepzo-nav-logo-box">
                <span className="prepzo-nav-logo-letter">P</span>
              </div>
              <span className="prepzo-footer-brand-text">Prepzo</span>
            </div>
            <p className="prepzo-footer-tagline">
              The premium AI-powered interview preparation platform. Master technical
              interviews through deliberate practice, adaptive questioning, and rigorous rubric-based evaluation.
            </p>
            <div className="prepzo-footer-badge">
              <span className="prepzo-badge-dot" />
              <span>Question Bank: 7,200+ Verified Questions</span>
            </div>
          </div>

          {/* PRODUCT LINKS */}
          <div className="prepzo-footer-links-col">
            <h2 className="prepzo-footer-col-title">Product</h2>
            <ul className="prepzo-footer-links-list">
              <li><a href="#how-it-works">How It Works</a></li>
              <li><a href="#interview-modes">Interview Modes</a></li>
              <li><a href="#ai-evaluation">AI Rubric Evaluation</a></li>
              <li><a href="#analytics">Performance Analytics</a></li>
              <li><button type="button" onClick={onStartSession} className="prepzo-footer-link-btn">Start Mock Session</button></li>
            </ul>
          </div>

          {/* RESOURCES */}
          <div className="prepzo-footer-links-col">
            <h2 className="prepzo-footer-col-title">Resources</h2>
            <ul className="prepzo-footer-links-list">
              <li><Link to="/resources">Curated Tech Guides</Link></li>
              <li><Link to="/resources">System Design Whitepapers</Link></li>
              <li><Link to="/resources">STAR Behavioral Frameworks</Link></li>
              <li><a href="#faq">Frequently Asked Questions</a></li>
            </ul>
          </div>

          {/* COMPANY & LEGAL */}
          <div className="prepzo-footer-links-col">
            <h2 className="prepzo-footer-col-title">Company & Legal</h2>
            <ul className="prepzo-footer-links-list">
              <li><Link to="/login">Candidate Portal</Link></li>
              <li><a href="#faq">Privacy & Security</a></li>
              <li><span className="prepzo-footer-static-link">Terms of Service</span></li>
              <li><span className="prepzo-footer-static-link">Privacy Policy</span></li>
            </ul>
          </div>
        </div>

        {/* BOTTOM ROW */}
        <div className="prepzo-footer-bottom-row">
          <p className="prepzo-footer-copyright">
            &copy; {currentYear} Prepzo Inc. All rights reserved. Built for technical interview excellence.
          </p>
          <div className="prepzo-footer-bottom-meta">
            <span>Dark & Gold Edition</span>
            <span className="prepzo-meta-divider">&bull;</span>
            <span>Version 2.4</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
