import React from "react";
import { Link } from "react-router-dom";
import { Sparkles, Award, Camera, TrendingUp } from "lucide-react";

export default function AuthVisualPanel() {
  return (
    <aside className="auth-visual-panel" aria-label="Prepzo Brand Showcase">
      {/* BRAND LINK */}
      <Link to="/" className="auth-visual-brand" aria-label="Prepzo Home">
        <div className="auth-visual-logo-box">
          <span className="auth-visual-logo-letter">P</span>
        </div>
        <span className="auth-visual-brand-name">Prepzo</span>
      </Link>

      {/* 3D VISUAL STAGE */}
      <div className="auth-visual-stage">
        {/* BACKGROUND ORBIT SYSTEM & CINEMATIC GOLD LIGHTING */}
        <div className="auth-orbit-system" aria-hidden="true">
          {/* Layered cinematic radial glows */}
          <div className="auth-orbit-ambient-glow" />
          <div className="auth-orbit-core-glow" />

          {/* Orbit 1: Inner crisp gold ring with orbital node */}
          <div className="auth-orbit-ring auth-orbit-ring--1">
            <span className="auth-orbit-node auth-orbit-node--1" />
          </div>

          {/* Orbit 2: Mid dashed gold orbit ring with orbital node */}
          <div className="auth-orbit-ring auth-orbit-ring--2">
            <span className="auth-orbit-node auth-orbit-node--2" />
          </div>

          {/* Orbit 3: Outer thin gold orbit ring with orbital node */}
          <div className="auth-orbit-ring auth-orbit-ring--3">
            <span className="auth-orbit-node auth-orbit-node--3" />
          </div>
        </div>

        {/* FLOATING FEATURE BADGE 1: Upper Left */}
        <div className="auth-feature-badge auth-feature-badge--tl">
          <div className="auth-feature-badge__icon">
            <Sparkles size={18} />
          </div>
          <div className="auth-feature-badge__content">
            <span className="auth-feature-badge__title">AI Mock Interviews</span>
            <span className="auth-feature-badge__sub">Adaptive real-time questions</span>
          </div>
        </div>

        {/* FLOATING FEATURE BADGE 2: Upper Right */}
        <div className="auth-feature-badge auth-feature-badge--tr">
          <div className="auth-feature-badge__icon">
            <Award size={18} />
          </div>
          <div className="auth-feature-badge__content">
            <span className="auth-feature-badge__title">Detailed Evaluation</span>
            <span className="auth-feature-badge__sub">Rubric & scoring feedback</span>
          </div>
        </div>

        {/* =========================================================
            CENTRAL 3D FLOATING EMBLEM & HOLOGRAPHIC PLATFORM
        ========================================================= */}
        <div className="auth-emblem-scene">
          {/* SLOW 3D FLOATING BODY */}
          <div className="auth-emblem-floating-body">
            {/* MULTI-LAYER 3D PHYSICAL EMBLEM */}
            <div className="auth-emblem-3d-object">
              {/* Layer 1: Back Extrusion / Deep Dimensional Slab */}
              <div
                className="auth-emblem-layer auth-emblem-layer--back"
                aria-hidden="true"
              />

              {/* Layer 2: Mid Gold Chamfer & Bevel Thickness */}
              <div
                className="auth-emblem-layer auth-emblem-layer--mid"
                aria-hidden="true"
              />

              {/* Layer 3: Front Metallic Obsidian Face Plate */}
              <div className="auth-emblem-layer auth-emblem-layer--front">
                {/* Asymmetric bright gold highlight along upper-left edge */}
                <div
                  className="auth-emblem-edge-highlight-tl"
                  aria-hidden="true"
                />

                {/* Asymmetric gold ambient reflection along lower-right edge */}
                <div
                  className="auth-emblem-edge-highlight-br"
                  aria-hidden="true"
                />

                {/* Diagonal specular glossy shimmer sweep */}
                <div
                  className="auth-emblem-specular-sweep"
                  aria-hidden="true"
                />

                {/* Inner refined gold bevel border */}
                <div className="auth-emblem-inner-frame" aria-hidden="true" />

                {/* Upward platform reflection tint on bottom face */}
                <div className="auth-emblem-bottom-glow" aria-hidden="true" />
              </div>

              {/* Layer 4: Prominent Elevated 3D Golden Serif 'P' */}
              <div className="auth-emblem-letter-wrap">
                <span className="auth-emblem-letter-shadow" aria-hidden="true">
                  P
                </span>
                <span className="auth-emblem-letter">P</span>
              </div>
            </div>
          </div>

          {/* =========================================================
              GOLDEN HOLOGRAPHIC ILLUMINATED PLATFORM
          ========================================================= */}
          <div className="auth-holo-platform" aria-hidden="true">
            {/* Soft upward holographic light beam connecting platform to emblem */}
            <div className="auth-platform-light-cone" />

            {/* Deep blurred contact shadow beneath the platform */}
            <div className="auth-platform-ground-shadow" />

            {/* Thin golden illuminated outer elliptical outline */}
            <div className="auth-platform-outer-ring" />

            {/* Mid dashed golden orbit ring */}
            <div className="auth-platform-mid-ring" />

            {/* Intense bright gold center reflection core */}
            <div className="auth-platform-bright-core" />

            {/* Warm golden light spreading outward */}
            <div className="auth-platform-center-flare" />
          </div>
        </div>

        {/* FLOATING FEATURE BADGE 3: Lower Left */}
        <div className="auth-feature-badge auth-feature-badge--bl">
          <div className="auth-feature-badge__icon">
            <Camera size={18} />
          </div>
          <div className="auth-feature-badge__content">
            <span className="auth-feature-badge__title">AI Camera Analysis</span>
            <span className="auth-feature-badge__sub">Eye-contact & poise feedback</span>
          </div>
        </div>

        {/* FLOATING FEATURE BADGE 4: Lower Right */}
        <div className="auth-feature-badge auth-feature-badge--br">
          <div className="auth-feature-badge__icon">
            <TrendingUp size={18} />
          </div>
          <div className="auth-feature-badge__content">
            <span className="auth-feature-badge__title">Performance Analytics</span>
            <span className="auth-feature-badge__sub">Topic breakdown & progression</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
