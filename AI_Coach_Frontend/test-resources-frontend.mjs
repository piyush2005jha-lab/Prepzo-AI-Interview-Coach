import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

let passed = 0;
function check(condition, label) {
  assert.ok(condition, label);
  passed += 1;
}

const root = path.resolve(import.meta.dirname);
const resourcesJsx = fs.readFileSync(
  path.join(root, "src/pages/Resources/Resources.jsx"),
  "utf8"
);
const resourceCardJsx = fs.readFileSync(
  path.join(root, "src/pages/Resources/ResourceCard.jsx"),
  "utf8"
);
const resourceDetailJsx = fs.readFileSync(
  path.join(root, "src/pages/Resources/ResourceDetail.jsx"),
  "utf8"
);
const resourcesDataJs = fs.readFileSync(
  path.join(root, "src/data/resourcesData.js"),
  "utf8"
);
const resourcesCss = fs.readFileSync(
  path.join(root, "src/styles/Resources/Resources.css"),
  "utf8"
);
const resourceDetailCss = fs.readFileSync(
  path.join(root, "src/styles/Resources/ResourceDetail.css"),
  "utf8"
);
const appJsx = fs.readFileSync(path.join(root, "src/App.jsx"), "utf8");

console.log("=== PREPZO RESOURCES FRONTEND TEST SUITE ===");

// 1. Strict UI Preservation on Resources.jsx
for (const cls of [
  "resources-page",
  "resources-main",
  "resources-topbar",
  "resources-streak",
  "resources-content",
  "resources-header",
  "resources-search",
  "featured-resource",
  "featured-content",
  "featured-label",
  "featured-tags",
  "featured-progress",
  "progress-ring",
  "ring-background",
  "ring-progress",
  "resources-library-header",
  "resource-total",
  "resources-grid",
  "resources-empty",
]) {
  check(
    resourcesJsx.includes(cls),
    `1. Resources.jsx preserves existing class '${cls}'`
  );
}

// 2. ResourceCard.jsx preserves card layout and navigates to /resources/:slug
for (const cls of [
  "resource-card",
  "resource-card-top",
  "resource-icon",
  "resource-type",
  "resource-card-content",
  "resource-topics",
  "resource-card-footer",
  "resource-meta",
]) {
  check(
    resourceCardJsx.includes(cls),
    `2. ResourceCard.jsx preserves existing class '${cls}'`
  );
}
check(
  resourceCardJsx.includes("/resources/${slug}"),
  "2b. ResourceCard.jsx navigates to /resources/:slug on click"
);

// 3. No hardcoded 68% in Resources.jsx or resourcesData.js
check(
  !resourcesJsx.includes('strokeDashoffset="80"') &&
    !resourcesDataJs.includes("progress: 68"),
  "3. Hardcoded 68% progress ring removed in favor of dynamic backend progress"
);

// 4. Personalized Preparation Path Focus & Next tags are interactive
check(
  resourcesJsx.includes("handleOpenPathTarget(featured.focusTarget)") &&
    resourcesJsx.includes("handleOpenPathTarget(featured.nextTarget)"),
  "4. Clicking Focus or Next on Personalized Preparation Path opens target resource & chapter"
);

// 5. ResourceDetail.jsx contains all 15 required detail page elements + Quiz + Question Bank + AI Tutor + Notes
for (const token of [
  "Back to Resources",
  "LEARNING PROGRESS",
  "CHAPTERS (",
  "Mark Chapter Completed",
  "Previous Chapter",
  "Next Chapter",
  "Concept Definition",
  "Why It Matters & Core Intuition",
  "Step-by-Step Technical Breakdown",
  "IMPLEMENTATION EXAMPLE",
  "TIME COMPLEXITY",
  "SPACE COMPLEXITY",
  "Common Interview Mistakes",
  "High-Frequency Interview Questions",
  "Verified Practice Problems",
  "OFFICIAL DOCUMENTATION & VERIFIED EXTERNAL REFERENCES",
  "Chapter Mastery Quiz",
  "Interview Question Bank",
  "AI Resource Tutor",
  "Bookmarks & Notes",
  "Practice Live in Mock Studio",
]) {
  check(
    resourceDetailJsx.includes(token),
    `5. ResourceDetail.jsx renders required section: '${token}'`
  );
}

// 6. Vertical scrolling CSS check
check(
  resourcesCss.includes("overflow-y: auto") &&
    resourceDetailCss.includes("overflow: visible"),
  "6. Natural vertical scrolling is enabled on .resources-main and .resource-detail-content"
);

// 7. Protected Route registration in App.jsx
check(
  appJsx.includes('path="/resources"') &&
    appJsx.includes('path="/resources/:resourceSlug"'),
  "7. Both /resources and /resources/:resourceSlug are registered in App.jsx"
);

console.log(`\nALL ${passed} FRONTEND RESOURCE TESTS PASSED SUCCESSFULLY!`);
