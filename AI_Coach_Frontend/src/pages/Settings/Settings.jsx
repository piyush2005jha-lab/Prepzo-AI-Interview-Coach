import { useState, useEffect } from "react";

import Sidebar from "../../components/dashboard/Sidebar";
import SettingsMenu from "./SettingsMenu";
import ProfileCard from "./ProfileCard";
import AppearanceCard from "./AppearanceCard";
import NotificationsCard from "./NotificationsCard";
import InterviewPreferences from "./InterviewPreferences";
import SecurityCard from "./SecurityCard";
import DataPrivacyCard from "./DataPrivacyCard";
import BillingCard from "./BillingCard";
import SupportCard from "./SupportCard";

import EditProfileModal from "./EditProfileModal";
import ChangePasswordModal from "./ChangePasswordModal";
import SessionsModal from "./SessionsModal";
import DeleteAccountModal from "./DeleteAccountModal";

import { apiRequest } from "../../services/api";
import { useTheme } from "../../context/ThemeContext";

import "../../styles/Settings/Settings.css";

export default function Settings() {
  const { syncAppearanceFromServer } = useTheme();

  const [activeSetting, setActiveSetting] = useState("Profile");
  const [streak, setStreak] = useState(0);
  const [profile, setProfile] = useState(null);
  const [notifications, setNotifications] = useState(null);
  const [interviewPrefs, setInterviewPrefs] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [billingInfo, setBillingInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [showSessionsModal, setShowSessionsModal] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem("token");
    const tzOffset = new Date().getTimezoneOffset();

    setLoading(true);

    apiRequest(`/settings?tzOffset=${tzOffset}`, {
      token,
      signal: controller.signal,
    })
      .then((data) => {
        if (!data?.success) return;

        if (typeof data.streak === "number") setStreak(data.streak);
        if (data.profile) setProfile(data.profile);
        if (data.notifications) setNotifications(data.notifications);
        if (data.interviewPreferences) setInterviewPrefs(data.interviewPreferences);
        if (Array.isArray(data.sessions)) setSessions(data.sessions);
        if (data.billing) setBillingInfo(data.billing);

        if (data.appearance) {
          syncAppearanceFromServer(data.appearance);
        }
      })
      .catch(() => {
        // Fallback to locally stored user profile
        try {
          const raw = localStorage.getItem("user");
          if (raw) {
            const u = JSON.parse(raw);
            setProfile(u);
            if (u.notifications) setNotifications(u.notifications);
            if (u.interviewPreferences) setInterviewPrefs(u.interviewPreferences);
          }
        } catch {}
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [syncAppearanceFromServer]);

  const handleSectionScroll = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="settings-page">
      {/* =========================
          EXISTING PREPZO SIDEBAR
      ========================= */}
      <Sidebar activeItem="Settings" variant="mock-history-sidebar" />

      {/* =========================
          MAIN
      ========================= */}
      <main className="settings-main">
        {/* TOP BAR */}
        <header className="settings-topbar">
          <div />

          <div className="settings-topbar-right">
            <button type="button" className="settings-bell" aria-label="Notifications">
              ♧
              <span />
            </button>

            <div className="settings-streak">
              <span>Current streak</span>
              <strong>
                {streak} {streak === 1 ? "day" : "days"} 🔥
              </strong>
            </div>
          </div>
        </header>

        {/* CONTENT */}
        <section className="settings-content">
          {/* PAGE HEADER */}
          <div className="settings-header">
            <div>
              <h1>Settings</h1>
              <p>Manage your profile, preferences and account settings.</p>
            </div>
          </div>

          {/* SETTINGS BODY */}
          <div className="settings-layout">
            {/* LEFT SETTINGS MENU */}
            <SettingsMenu
              activeSetting={activeSetting}
              setActiveSetting={setActiveSetting}
              onSectionClick={handleSectionScroll}
            />

            {/* RIGHT CONTENT */}
            <div className="settings-panels">
              {/* PROFILE */}
              <ProfileCard
                profile={profile}
                onEditClick={() => setShowEditProfileModal(true)}
              />

              {/* TWO COLUMN: APPEARANCE + NOTIFICATIONS */}
              <div className="settings-two-column">
                <AppearanceCard />
                <NotificationsCard
                  initialData={notifications}
                  onUpdated={(updated) => setNotifications(updated)}
                />
              </div>

              {/* TWO COLUMN: INTERVIEW PREFERENCES + ACCOUNT SECURITY */}
              <div className="settings-two-column">
                <InterviewPreferences
                  initialData={interviewPrefs}
                  onUpdated={(updated) => setInterviewPrefs(updated)}
                />
                <SecurityCard
                  sessions={sessions}
                  onChangePasswordClick={() => setShowChangePasswordModal(true)}
                  onSessionsClick={() => setShowSessionsModal(true)}
                />
              </div>

              {/* TWO COLUMN: DATA & PRIVACY + BILLING & SUBSCRIPTION */}
              <div className="settings-two-column">
                <DataPrivacyCard
                  onDeleteAccountClick={() => setShowDeleteAccountModal(true)}
                />
                <BillingCard billingInfo={billingInfo} />
              </div>

              {/* FULL WIDTH: SUPPORT & FEEDBACK */}
              <SupportCard />
            </div>
          </div>
        </section>
      </main>

      {/* =========================
          MODALS
      ========================= */}
      {showEditProfileModal && (
        <EditProfileModal
          user={profile}
          onClose={() => setShowEditProfileModal(false)}
          onProfileUpdated={(updated) => setProfile(updated)}
        />
      )}

      {showChangePasswordModal && (
        <ChangePasswordModal
          onClose={() => setShowChangePasswordModal(false)}
        />
      )}

      {showSessionsModal && (
        <SessionsModal
          sessions={sessions}
          onClose={() => setShowSessionsModal(false)}
          onSessionsChanged={(updated) => setSessions(updated)}
        />
      )}

      {showDeleteAccountModal && (
        <DeleteAccountModal
          onClose={() => setShowDeleteAccountModal(false)}
        />
      )}
    </div>
  );
}
