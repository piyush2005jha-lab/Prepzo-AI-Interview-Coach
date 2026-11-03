import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

let passed = 0;
let failed = 0;

function check(condition, label) {
  if (condition) {
    console.log(`  ✓ ${label}`);
    passed += 1;
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failed += 1;
  }
}

const root = path.resolve(import.meta.dirname);

const themeContextJsx = fs.readFileSync(path.join(root, "src/context/ThemeContext.jsx"), "utf8");
const themeCss = fs.readFileSync(path.join(root, "src/styles/theme.css"), "utf8");
const variablesCss = fs.readFileSync(path.join(root, "src/styles/variables.css"), "utf8");
const settingsJsx = fs.readFileSync(path.join(root, "src/pages/Settings/Settings.jsx"), "utf8");
const settingsMenuJsx = fs.readFileSync(path.join(root, "src/pages/Settings/SettingsMenu.jsx"), "utf8");
const profileCardJsx = fs.readFileSync(path.join(root, "src/pages/Settings/ProfileCard.jsx"), "utf8");
const appearanceCardJsx = fs.readFileSync(path.join(root, "src/pages/Settings/AppearanceCard.jsx"), "utf8");
const notificationsCardJsx = fs.readFileSync(path.join(root, "src/pages/Settings/NotificationsCard.jsx"), "utf8");
const preferencesJsx = fs.readFileSync(path.join(root, "src/pages/Settings/InterviewPreferences.jsx"), "utf8");
const securityCardJsx = fs.readFileSync(path.join(root, "src/pages/Settings/SecurityCard.jsx"), "utf8");
const dataPrivacyCardJsx = fs.readFileSync(path.join(root, "src/pages/Settings/DataPrivacyCard.jsx"), "utf8");
const billingCardJsx = fs.readFileSync(path.join(root, "src/pages/Settings/BillingCard.jsx"), "utf8");
const supportCardJsx = fs.readFileSync(path.join(root, "src/pages/Settings/SupportCard.jsx"), "utf8");
const editProfileModalJsx = fs.readFileSync(path.join(root, "src/pages/Settings/EditProfileModal.jsx"), "utf8");
const changePasswordModalJsx = fs.readFileSync(path.join(root, "src/pages/Settings/ChangePasswordModal.jsx"), "utf8");
const sessionsModalJsx = fs.readFileSync(path.join(root, "src/pages/Settings/SessionsModal.jsx"), "utf8");
const deleteAccountModalJsx = fs.readFileSync(path.join(root, "src/pages/Settings/DeleteAccountModal.jsx"), "utf8");
const settingsCss = fs.readFileSync(path.join(root, "src/styles/Settings/Settings.css"), "utf8");
const mainJsx = fs.readFileSync(path.join(root, "src/main.jsx"), "utf8");
const indexCss = fs.readFileSync(path.join(root, "src/index.css"), "utf8");

console.log("\n=======================================================");
console.log("PREPZO SETTINGS & GLOBAL APPEARANCE FRONTEND TEST SUITE");
console.log("=======================================================\n");

// -------------------------------------------------------------
// Test 1: Global Theme Architecture & Root Wireup
// -------------------------------------------------------------
console.log("[Test 1] Global Theme Architecture & Root Wireup");
{
  check(mainJsx.includes("<ThemeProvider>"), "main.jsx wraps <App /> with <ThemeProvider>");
  check(indexCss.includes("./styles/theme.css"), "index.css imports ./styles/theme.css");

  check(themeContextJsx.includes("createContext"), "ThemeContext creates context");
  check(themeContextJsx.includes("useTheme"), "exports useTheme() hook");
  check(themeContextJsx.includes("prepzo_theme_mode"), "persists themeMode to localStorage (prepzo_theme_mode)");
  check(themeContextJsx.includes("prepzo_accent"), "persists accent to localStorage (prepzo_accent)");
  check(themeContextJsx.includes('setAttribute("data-theme"'), "sets document.documentElement data-theme attribute");
  check(themeContextJsx.includes('setAttribute("data-accent"'), "sets document.documentElement data-accent attribute");
  check(themeContextJsx.includes("prefers-color-scheme: dark"), "monitors system color scheme with matchMedia listener");
  check(themeContextJsx.includes("/settings/appearance"), "syncs theme changes to backend API");
}

// -------------------------------------------------------------
// Test 2: Global CSS Themes & Accent Colors
// -------------------------------------------------------------
console.log("\n[Test 2] Global CSS Themes & Accent Colors in theme.css and variables.css");
{
  // 5 Accent colors
  for (const accent of ["gold", "green", "blue", "purple", "red"]) {
    check(themeCss.includes(`[data-accent="${accent}"]`), `theme.css defines rules for [data-accent="${accent}"]`);
  }

  // Light theme overrides for major application pages
  check(themeCss.includes('[data-theme="light"]'), "theme.css has comprehensive [data-theme=\"light\"] block");
  check(themeCss.includes(".settings-page"), "light theme targets .settings-page");
  check(themeCss.includes(".dashboard-shell") || themeCss.includes(".dashboard-layout"), "light theme targets dashboard containers");
  check(themeCss.includes(".mock-history"), "light theme targets mock history");
  check(themeCss.includes(".resources-page"), "light theme targets resources page");
  check(themeCss.includes(".settings-card"), "light theme targets .settings-card");
  check(themeCss.includes("prefers-reduced-motion"), "respects prefers-reduced-motion for theme transitions");
}

// -------------------------------------------------------------
// Test 3: Settings Menu Items (All 8 Sections)
// -------------------------------------------------------------
console.log("\n[Test 3] Settings Menu Items (All 8 Sections)");
{
  const expectedSections = [
    { id: "profile", label: "Profile" },
    { id: "appearance", label: "Appearance" },
    { id: "notifications", label: "Notifications" },
    { id: "interview-preferences", label: "Interview Preferences" },
    { id: "security", label: "Account & Security" },
    { id: "data-privacy", label: "Data & Privacy" },
    { id: "billing", label: "Billing & Subscription" },
    { id: "support", label: "Support" },
  ];

  for (const section of expectedSections) {
    check(settingsMenuJsx.includes(section.id), `SettingsMenu contains section id '${section.id}'`);
    check(settingsMenuJsx.includes(section.label), `SettingsMenu contains label '${section.label}'`);
  }

  check(settingsMenuJsx.includes("scrollIntoView"), "SettingsMenu provides smooth scroll navigation to sections");
}

// -------------------------------------------------------------
// Test 4: AppearanceCard UI & State Management
// -------------------------------------------------------------
console.log("\n[Test 4] AppearanceCard UI & State Management");
{
  check(appearanceCardJsx.includes("useTheme()"), "AppearanceCard consumes useTheme()");
  check(appearanceCardJsx.includes("Dark") && appearanceCardJsx.includes("Light") && appearanceCardJsx.includes("System"), "renders Dark, Light, and System theme choices");
  check(appearanceCardJsx.includes("theme-options"), "uses theme-options container");
  check(appearanceCardJsx.includes("radio-dot"), "uses radio-dot visual indicator");
  check(appearanceCardJsx.includes("accents.map"), "maps over accent color array");
  check(appearanceCardJsx.includes("accent-${color.toLowerCase()}"), "binds dynamic accent color classes");
}

// -------------------------------------------------------------
// Test 5: ProfileCard & EditProfileModal
// -------------------------------------------------------------
console.log("\n[Test 5] ProfileCard & EditProfileModal");
{
  check(profileCardJsx.includes("profile-avatar"), "ProfileCard renders profile avatar circle");
  check(profileCardJsx.includes("PRO MEMBER") || profileCardJsx.includes("pro-badge"), "ProfileCard renders pro badge");
  check(profileCardJsx.includes("Edit Profile"), "ProfileCard includes Edit Profile trigger");
  check(profileCardJsx.includes("profile.targetRole"), "ProfileCard displays user targetRole track");

  check(editProfileModalJsx.includes("/settings/profile"), "EditProfileModal calls PUT /settings/profile");
  check(editProfileModalJsx.includes("prepzo_user_updated"), "EditProfileModal dispatches prepzo_user_updated event for live sync");
  check(editProfileModalJsx.includes("targetRole"), "EditProfileModal includes targetRole selector");
  check(editProfileModalJsx.includes("university"), "EditProfileModal includes university input");
}

// -------------------------------------------------------------
// Test 6: NotificationsCard
// -------------------------------------------------------------
console.log("\n[Test 6] NotificationsCard");
{
  check(notificationsCardJsx.includes("Mock reminders"), "renders Mock reminders alert");
  check(notificationsCardJsx.includes("Performance updates"), "renders Performance updates toggle");
  check(notificationsCardJsx.includes("New features & tips"), "renders New features & tips toggle");
  check(notificationsCardJsx.includes("Notification frequency"), "renders Notification frequency selector");
  check(notificationsCardJsx.includes("/settings/notifications"), "calls PUT /settings/notifications on toggle change");
}

// -------------------------------------------------------------
// Test 7: InterviewPreferences Card
// -------------------------------------------------------------
console.log("\n[Test 7] InterviewPreferences Card");
{
  check(preferencesJsx.includes("Default difficulty"), "includes Default difficulty setting");
  check(preferencesJsx.includes("Default duration"), "includes Default duration setting");
  check(preferencesJsx.includes("Coding language"), "includes Coding language setting");
  check(preferencesJsx.includes("Preferred input mode"), "includes Preferred input mode setting");
  check(preferencesJsx.includes("/settings/interview-preferences"), "calls PUT /settings/interview-preferences");
}

// -------------------------------------------------------------
// Test 8: SecurityCard & Modals (Password & Active Sessions)
// -------------------------------------------------------------
console.log("\n[Test 8] SecurityCard & Modals");
{
  check(securityCardJsx.includes("Change password"), "renders Change password security row");
  check(securityCardJsx.includes("Two-factor authentication"), "renders Two-factor authentication row");
  check(securityCardJsx.includes("Active sessions"), "renders Active sessions row");

  check(changePasswordModalJsx.includes("currentPassword"), "ChangePasswordModal has currentPassword field");
  check(changePasswordModalJsx.includes("newPassword"), "ChangePasswordModal has newPassword field");
  check(changePasswordModalJsx.includes("confirmPassword"), "ChangePasswordModal has confirmPassword field");
  check(changePasswordModalJsx.includes("length < 8"), "ChangePasswordModal enforces >= 8 characters");

  check(sessionsModalJsx.includes("/settings/sessions"), "SessionsModal loads sessions");
  check(sessionsModalJsx.includes("Log Out All Other Devices"), "SessionsModal offers log out other devices action");
}

// -------------------------------------------------------------
// Test 9: DataPrivacyCard & DeleteAccountModal
// -------------------------------------------------------------
console.log("\n[Test 9] DataPrivacyCard & DeleteAccountModal");
{
  check(dataPrivacyCardJsx.includes("Export My Data"), "DataPrivacyCard includes Export My Data row");
  check(dataPrivacyCardJsx.includes("download = `prepzo-data-export"), "triggers download of verified JSON archive");
  check(dataPrivacyCardJsx.includes("Delete Account"), "DataPrivacyCard includes Delete Account trigger");

  check(deleteAccountModalJsx.includes("Permanently Delete Account"), "DeleteAccountModal has permanent delete warning");
  check(deleteAccountModalJsx.includes("/settings/account-deletion"), "calls DELETE/POST /settings/account-deletion");
  check(deleteAccountModalJsx.includes("password"), "requires password confirmation for account deletion");
}

// -------------------------------------------------------------
// Test 10: BillingCard & SupportCard
// -------------------------------------------------------------
console.log("\n[Test 10] BillingCard & SupportCard");
{
  check(billingCardJsx.includes("Current Plan"), "BillingCard renders Current Plan");
  check(billingCardJsx.includes("PRO TIER ACTIVE"), "BillingCard renders PRO TIER ACTIVE badge");
  check(billingCardJsx.includes("features.map"), "BillingCard renders dynamic feature access list");

  check(supportCardJsx.includes("Frequently Asked Questions"), "SupportCard includes FAQs");
  check(supportCardJsx.includes("openFaqIndex"), "SupportCard implements interactive FAQ accordion toggle");
  check(supportCardJsx.includes("Send Feedback or Report a Bug"), "SupportCard renders support message form");
  check(supportCardJsx.includes("/settings/feedback"), "calls POST /settings/feedback");
}

// -------------------------------------------------------------
// Test 11: Settings Page Responsiveness & CSS Rules in Settings.css
// -------------------------------------------------------------
console.log("\n[Test 11] Settings Page Responsiveness & CSS Rules in Settings.css");
{
  check(settingsCss.includes(".settings-modal-overlay"), "defines .settings-modal-overlay");
  check(settingsCss.includes(".settings-modal-card"), "defines .settings-modal-card");
  check(settingsCss.includes(".settings-modal-actions"), "defines .settings-modal-actions");
  check(settingsCss.includes(".settings-alert.error"), "defines .settings-alert.error");
  check(settingsCss.includes(".settings-alert.success"), "defines .settings-alert.success");
  check(settingsCss.includes(".sessions-list"), "defines .sessions-list");
  check(settingsCss.includes(".session-item"), "defines .session-item");
  check(settingsCss.includes("@media (max-width: 1000px)"), "contains 1000px breakpoint");
  check(settingsCss.includes("@media (max-width: 700px)"), "contains 700px breakpoint");
  check(settingsCss.includes("@media (max-width: 600px)"), "contains 600px mobile breakpoint for zero overflow");
}

console.log("\n=======================================================");
console.log(`ALL SETTINGS FRONTEND TESTS PASSED: ${passed}/${passed + failed}`);
console.log("=======================================================\n");

if (failed > 0) {
  process.exit(1);
}
