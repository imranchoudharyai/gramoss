"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  Ban,
  KeyRound,
  Lock,
  Moon,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Sun,
  User as UserIcon,
  VolumeX,
} from "lucide-react";
import type { AuditLogDTO, SessionDTO, UserSummary } from "@gramoss/shared";
import { useApp } from "@/components/providers/AppProvider";
import { StoryRingAvatar } from "@/components/feed/StoryRingAvatar";

type SettingsTab =
  | "profile"
  | "privacy"
  | "close-friends"
  | "blocked"
  | "muted"
  | "security"
  | "sessions"
  | "audit";

function IgSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: () => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className="relative h-[24px] w-[40px] shrink-0 rounded-[16px] transition-colors"
      style={{
        backgroundColor: checked ? "var(--ig-text-primary)" : "#6a717a",
      }}
    >
      <span
        className={`absolute left-[2px] top-[2px] h-[20px] w-[20px] rounded-[14px] bg-white shadow transition-transform ${
          checked ? "translate-x-[16px]" : "translate-x-0"
        }`}
      />
    </button>
  );
}

function SettingsContent() {
  const searchParams = useSearchParams();
  const { user, refreshUser, theme, toggleTheme } = useApp();
  const urlTab = (searchParams.get("tab") as SettingsTab) || "profile";
  const [tab, setTab] = useState<SettingsTab>(urlTab);
  const [navSearch, setNavSearch] = useState("");

  useEffect(() => {
    setTab(urlTab);
  }, [urlTab]);

  // Profile state
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [website, setWebsite] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [hiddenWordsText, setHiddenWordsText] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 2FA state
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [disablePw, setDisablePw] = useState("");

  // Password & Sessions & Audit & Blocked
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [sessions, setSessions] = useState<SessionDTO[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDTO[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<UserSummary[]>([]);
  const [mutedUsers, setMutedUsers] = useState<UserSummary[]>([]);
  const [closeFriends, setCloseFriends] = useState<UserSummary[]>([]);
  const [cfCandidates, setCfCandidates] = useState<UserSummary[]>([]);
  const [cfInput, setCfInput] = useState("");

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setBio(user.bio);
      setWebsite(user.website);
      setIsPrivate(user.isPrivate);
      setHiddenWordsText(user.hiddenWords.join(", "));
    }
  }, [user]);

  const loadSecurityLists = useCallback(async () => {
    if (!user) return;
    const [sessRes, auditRes, blockRes, muteRes, cfRes] = await Promise.all([
      fetch("/api/auth/sessions", { cache: "no-store" }),
      fetch("/api/auth/audit-logs", { cache: "no-store" }),
      fetch("/api/users/blocked", { cache: "no-store" }),
      fetch("/api/users/muted", { cache: "no-store" }),
      fetch("/api/users/close-friends", { cache: "no-store" }),
    ]);
    if (sessRes.ok) {
      const s = (await sessRes.json()) as { sessions: SessionDTO[] };
      setSessions(s.sessions);
    }
    if (auditRes.ok) {
      const a = (await auditRes.json()) as { logs: AuditLogDTO[] };
      setAuditLogs(a.logs);
    }
    if (blockRes.ok) {
      const b = (await blockRes.json()) as { blockedUsers: UserSummary[] };
      setBlockedUsers(b.blockedUsers);
    }
    if (muteRes.ok) {
      const m = (await muteRes.json()) as { mutedUsers: UserSummary[] };
      setMutedUsers(m.mutedUsers);
    }
    if (cfRes.ok) {
      const cf = (await cfRes.json()) as {
        closeFriends: UserSummary[];
        candidates: UserSummary[];
      };
      setCloseFriends(cf.closeFriends ?? []);
      setCfCandidates(cf.candidates ?? []);
    }
  }, [user]);

  useEffect(() => {
    if (
      tab === "sessions" ||
      tab === "audit" ||
      tab === "blocked" ||
      tab === "muted" ||
      tab === "close-friends"
    ) {
      void loadSecurityLists();
    }
  }, [tab, loadSecurityLists]);

  if (!user) {
    return (
      <div className="mx-auto max-w-[500px] p-12 text-center">
        <p className="mb-4 text-sm text-[var(--ig-text-secondary)]">
          Log in to manage your profile and security settings.
        </p>
        <Link
          href="/accounts/login"
          className="ig-btn-primary inline-flex h-[32px] items-center rounded-[8px] px-4 text-[14px] font-semibold leading-[18px]"
        >
          Log in
        </Link>
      </div>
    );
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploadRes = await fetch("/api/upload", { method: "POST", body: formData });
      const uploadData = (await uploadRes.json()) as { url?: string; error?: string };
      if (!uploadRes.ok || !uploadData.url) {
        setErrorMsg(uploadData.error || "Failed to upload photo");
        return;
      }

      const patchRes = await fetch(`/api/users/${encodeURIComponent(user.username)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarUrl: uploadData.url }),
      });
      if (!patchRes.ok) {
        setErrorMsg("Failed to save profile photo");
        return;
      }
      await refreshUser();
      setStatusMsg("Profile photo updated.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const removeAvatar = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const patchRes = await fetch(`/api/users/${encodeURIComponent(user.username)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatarUrl: null }),
    });
    if (patchRes.ok) {
      await refreshUser();
      setStatusMsg("Profile photo removed.");
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    const hiddenWords = hiddenWordsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch(`/api/users/${encodeURIComponent(user.username)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName,
        bio,
        website,
        isPrivate,
        hiddenWords,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMsg(data.error || "Update failed");
      return;
    }
    await refreshUser();
    setStatusMsg("Profile and privacy settings saved.");
  };

  const start2FASetup = async () => {
    setErrorMsg(null);
    const res = await fetch("/api/auth/2fa/setup", { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { secret: string; otpauthUri: string };
      setTotpSecret(data.secret);
      setTotpUri(data.otpauthUri);
    }
  };

  const verify2FASetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/auth/2fa/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: totpCode }),
    });
    const data = (await res.json()) as { backupCodes?: string[]; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error || "Verification failed");
      return;
    }
    setBackupCodes(data.backupCodes ?? []);
    setTotpSecret(null);
    setTotpUri(null);
    setTotpCode("");
    await refreshUser();
    setStatusMsg("Two-Factor Authentication enabled.");
  };

  const disable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/auth/2fa/disable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: disablePw }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMsg(data.error || "Could not disable 2FA");
      return;
    }
    setDisablePw("");
    await refreshUser();
    setStatusMsg("Two-Factor Authentication disabled.");
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMsg(data.error || "Could not update password");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setStatusMsg("Password updated and all other sessions logged out.");
  };

  const revokeSession = async (sessionId?: string, revokeAllOthers?: boolean) => {
    await fetch("/api/auth/sessions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, revokeAllOthers }),
    });
    void loadSecurityLists();
  };

  const unblockUser = async (targetUsername: string) => {
    await fetch(`/api/users/${encodeURIComponent(targetUsername)}/block`, {
      method: "POST",
    });
    void loadSecurityLists();
  };

  const unmuteUser = async (targetUsername: string) => {
    await fetch(`/api/users/${encodeURIComponent(targetUsername)}/mute`, {
      method: "POST",
    });
    void loadSecurityLists();
  };

  const toggleCloseFriend = async (targetUsername: string) => {
    setErrorMsg(null);
    const clean = targetUsername.trim().replace(/^@/, "");
    if (!clean) return;
    const res = await fetch(`/api/users/${encodeURIComponent(clean)}/close-friend`, {
      method: "POST",
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setErrorMsg(data.error || "Could not update Close Friends");
      return;
    }
    setCfInput("");
    void loadSecurityLists();
  };

  const navSections: Array<{
    heading: string;
    items: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }>;
  }> = [
    {
      heading: "How you use GramOSS",
      items: [
        { id: "profile", label: "Edit profile", icon: <UserIcon className="h-5 w-5" /> },
      ],
    },
    {
      heading: "Who can see your content",
      items: [
        { id: "privacy", label: "Account privacy", icon: <Lock className="h-5 w-5" /> },
        { id: "close-friends", label: "Close friends", icon: <Star className="h-5 w-5" /> },
        { id: "blocked", label: "Blocked", icon: <Ban className="h-5 w-5" /> },
        { id: "muted", label: "Muted", icon: <VolumeX className="h-5 w-5" /> },
      ],
    },
    {
      heading: "Security & login",
      items: [
        { id: "security", label: "Two-factor authentication", icon: <ShieldCheck className="h-5 w-5" /> },
        { id: "sessions", label: "Password & devices", icon: <Smartphone className="h-5 w-5" /> },
        { id: "audit", label: "Security activity", icon: <Activity className="h-5 w-5" /> },
      ],
    },
  ];

  const q = navSearch.trim().toLowerCase();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Left Settings Navigation (400px column, 332px inner, matching live Instagram) */}
      <aside
        className="w-full shrink-0 border-b px-4 py-6 md:w-[340px] lg:w-[400px] md:border-b-0 md:border-r md:px-8"
        style={{ borderColor: "var(--ig-border-light)" }}
      >
        <div className="mx-auto max-w-[332px] space-y-5">
          <div className="flex items-center justify-between">
            <h1 className="text-[20px] font-bold leading-[25px]">Settings</h1>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="ig-btn-secondary flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-xs font-semibold"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
          </div>

          {/* 38px Pill Search */}
          <div
            className="flex h-[38px] items-center gap-2 rounded-[25px] px-4"
            style={{ backgroundColor: "var(--ig-bg-secondary)" }}
          >
            <Search className="h-4 w-4 shrink-0 text-[var(--ig-text-secondary)]" />
            <input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Search settings"
              className="w-full bg-transparent text-[14px] leading-[18px] focus:outline-none"
            />
          </div>

          {/* Accounts / Security Center Card */}
          <div
            className="rounded-2xl border p-4"
            style={{
              backgroundColor: "var(--ig-bg-primary)",
              borderColor: "var(--ig-border-light)",
              boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
            }}
          >
            <div className="text-[12px] font-semibold leading-[16px] text-[var(--ig-text-secondary)]">
              Your account
            </div>
            <div className="mt-1 text-[14px] font-semibold leading-[18px]">
              GramOSS Security Center
            </div>
            <p className="mt-1 text-[12px] leading-[16px] text-[var(--ig-text-secondary)]">
              Manage profile visibility, TOTP 2FA, sessions, and audit activity.
            </p>
          </div>

          {/* Grouped Sections */}
          <nav className="space-y-4">
            {navSections.map((section) => {
              const items = q
                ? section.items.filter((i) => i.label.toLowerCase().includes(q))
                : section.items;
              if (items.length === 0) return null;
              return (
                <div key={section.heading}>
                  <div className="mb-1.5 px-3 text-[12px] font-semibold leading-[16px] text-[var(--ig-text-secondary)]">
                    {section.heading}
                  </div>
                  <div className="space-y-0.5">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTab(item.id);
                          setStatusMsg(null);
                          setErrorMsg(null);
                        }}
                        className="flex h-[48px] w-full items-center gap-3 rounded-[8px] px-3 text-left text-[14px] font-normal leading-[18px] transition-colors hover:bg-[var(--ig-hover-surface)]"
                        style={{
                          backgroundColor:
                            tab === item.id ? "var(--ig-bg-secondary)" : undefined,
                        }}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Right Settings Column (max-w-706px, 610px controls matching Instagram) */}
      <div className="flex-1 px-4 py-9 md:px-10">
        <div className="mx-auto max-w-[610px]">
          {statusMsg && (
            <div
              className="mb-5 rounded-[12px] px-4 py-3 text-[14px] leading-[18px]"
              style={{
                backgroundColor: "rgba(74, 93, 249, 0.12)",
                color: "var(--ig-accent-blue)",
              }}
            >
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="mb-5 rounded-[12px] bg-[#ED4956]/15 px-4 py-3 text-[14px] leading-[18px] text-[#ED4956]">
              {errorMsg}
            </div>
          )}

          {tab === "profile" && (
            <form onSubmit={saveProfile} className="space-y-6">
              <h2 className="text-[20px] font-bold leading-[25px]">Edit profile</h2>

              {/* 610x88px Avatar Banner Card (20px radius, #f3f5f7) */}
              <div
                className="flex min-h-[88px] flex-wrap items-center justify-between gap-4 rounded-[20px] p-4"
                style={{ backgroundColor: "var(--ig-bg-secondary)" }}
              >
                <div className="flex items-center gap-4">
                  <StoryRingAvatar
                    src={user.avatarUrl}
                    username={user.username}
                    size={56}
                  />
                  <div className="leading-[18px]">
                    <div className="text-[16px] font-bold leading-[20px]">
                      {user.username}
                    </div>
                    <div className="text-[14px] leading-[18px] text-[var(--ig-text-secondary)]">
                      {user.displayName}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {user.avatarUrl && (
                    <button
                      type="button"
                      onClick={removeAvatar}
                      className="rounded-[8px] px-3 py-1.5 text-[14px] font-semibold leading-[18px] text-[#ED4956] hover:bg-[var(--ig-hover-surface)]"
                    >
                      Remove
                    </button>
                  )}
                  <label className="ig-btn-primary inline-flex h-[32px] cursor-pointer items-center rounded-[8px] px-4 text-[14px] font-semibold leading-[18px]">
                    {uploadingAvatar ? "Uploading..." : "Change photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-[16px] font-bold leading-[20px]">
                  Full Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-[54px] w-full rounded-[12px] border bg-transparent px-4 text-[16px] leading-[20px] focus:outline-none"
                  style={{ borderColor: "var(--ig-border-light)" }}
                />
              </div>

              <div>
                <label className="mb-2 block text-[16px] font-bold leading-[20px]">
                  Website
                </label>
                <input
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://example.com"
                  className="h-[54px] w-full rounded-[12px] border bg-transparent px-4 text-[16px] leading-[20px] focus:outline-none"
                  style={{ borderColor: "var(--ig-border-light)" }}
                />
              </div>

              <div>
                <label className="mb-2 block text-[16px] font-bold leading-[20px]">
                  Bio
                </label>
                <div className="relative">
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={150}
                    className="min-h-[108px] w-full resize-none rounded-[12px] border bg-transparent px-4 pb-4 pt-7 text-[16px] leading-[20px] tracking-[-0.02em] focus:outline-none"
                    style={{ borderColor: "var(--ig-border-light)" }}
                  />
                  <span className="pointer-events-none absolute right-[17px] top-[11px] text-[12px] leading-[16px] text-[var(--ig-text-secondary)]">
                    {bio.length} / 150
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="ig-btn-primary flex h-[44px] w-full items-center justify-center rounded-[12px] px-5 text-[14px] font-semibold leading-[18px]"
              >
                Submit
              </button>
            </form>
          )}

          {tab === "privacy" && (
            <form onSubmit={saveProfile} className="space-y-6">
              <h2 className="text-[20px] font-bold leading-[25px]">Account privacy</h2>

              <div
                className="flex items-start justify-between gap-4 rounded-[12px] border p-4"
                style={{ borderColor: "var(--ig-border-light)" }}
              >
                <div>
                  <div className="text-[16px] font-semibold leading-[20px]">
                    Private account
                  </div>
                  <p className="mt-1 text-[14px] leading-[18px] text-[var(--ig-text-secondary)]">
                    When your account is private, only followers you approve can see your
                    photos, reels, and stories.
                  </p>
                </div>
                <IgSwitch
                  checked={isPrivate}
                  onChange={() => setIsPrivate((v) => !v)}
                  ariaLabel="Private account"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[16px] font-bold leading-[20px]">
                  Hidden Words (comma-separated)
                </label>
                <p className="mb-2 text-[14px] leading-[18px] text-[var(--ig-text-secondary)]">
                  Comments containing these words will be automatically blocked on your posts.
                </p>
                <input
                  type="text"
                  value={hiddenWordsText}
                  onChange={(e) => setHiddenWordsText(e.target.value)}
                  placeholder="spam, scam, ..."
                  className="h-[54px] w-full rounded-[12px] border bg-transparent px-4 text-[16px] leading-[20px] focus:outline-none"
                  style={{ borderColor: "var(--ig-border-light)" }}
                />
              </div>

              <button
                type="submit"
                className="ig-btn-primary flex h-[44px] w-full items-center justify-center rounded-[12px] px-5 text-[14px] font-semibold leading-[18px]"
              >
                Save privacy settings
              </button>
            </form>
          )}

          {tab === "close-friends" && (
            <div className="space-y-4">
              <h2 className="text-[20px] font-bold leading-[25px]">Close friends</h2>
              <p className="text-[14px] leading-[18px] text-[var(--ig-text-secondary)]">
                Only people on this list can view your Close Friends stories and highlights.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void toggleCloseFriend(cfInput);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={cfInput}
                  onChange={(e) => setCfInput(e.target.value)}
                  placeholder="Add by username..."
                  className="h-[44px] flex-1 rounded-[12px] border bg-transparent px-4 text-sm focus:outline-none"
                  style={{ borderColor: "var(--ig-border-light)" }}
                />
                <button
                  type="submit"
                  className="ig-btn-primary h-[44px] rounded-[12px] px-5 text-sm font-semibold"
                >
                  Add
                </button>
              </form>

              {closeFriends.length === 0 ? (
                <p className="text-[14px] leading-[18px] text-[var(--ig-text-secondary)]">
                  No Close Friends added yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {closeFriends.map((cf) => (
                    <div
                      key={cf.id}
                      className="flex items-center justify-between rounded-[12px] border p-3.5"
                      style={{ borderColor: "var(--ig-border-light)" }}
                    >
                      <Link href={`/${cf.username}`} className="flex items-center gap-3">
                        <StoryRingAvatar
                          src={cf.avatarUrl}
                          username={cf.username}
                          size={44}
                        />
                        <div className="leading-[18px]">
                          <div className="text-[14px] font-semibold">{cf.username}</div>
                          <div className="text-[12px] text-[var(--ig-text-secondary)]">
                            {cf.displayName}
                          </div>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void toggleCloseFriend(cf.username)}
                        className="ig-btn-secondary h-[32px] rounded-[8px] px-4 text-[14px] font-semibold leading-[18px]"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {cfCandidates.length > 0 && (
                <div className="pt-2 space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[var(--ig-text-secondary)]">
                    Suggestions
                  </div>
                  {cfCandidates.map((cand) => (
                    <div
                      key={cand.id}
                      className="flex items-center justify-between rounded-[12px] border p-3.5"
                      style={{ borderColor: "var(--ig-border-light)" }}
                    >
                      <Link href={`/${cand.username}`} className="flex items-center gap-3">
                        <StoryRingAvatar
                          src={cand.avatarUrl}
                          username={cand.username}
                          size={44}
                        />
                        <div className="leading-[18px]">
                          <div className="text-[14px] font-semibold">{cand.username}</div>
                          <div className="text-[12px] text-[var(--ig-text-secondary)]">
                            {cand.displayName}
                          </div>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void toggleCloseFriend(cand.username)}
                        className="ig-btn-primary h-[32px] rounded-[8px] px-4 text-[14px] font-semibold leading-[18px]"
                      >
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "blocked" && (
            <div className="space-y-4">
              <h2 className="text-[20px] font-bold leading-[25px]">Blocked accounts</h2>
              {blockedUsers.length === 0 ? (
                <p className="text-[14px] leading-[18px] text-[var(--ig-text-secondary)]">
                  You haven&apos;t blocked anyone.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {blockedUsers.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-[12px] border p-3.5"
                      style={{ borderColor: "var(--ig-border-light)" }}
                    >
                      <Link href={`/${b.username}`} className="flex items-center gap-3">
                        <StoryRingAvatar
                          src={b.avatarUrl}
                          username={b.username}
                          size={44}
                        />
                        <div className="leading-[18px]">
                          <div className="text-[14px] font-semibold">{b.username}</div>
                          <div className="text-[12px] text-[var(--ig-text-secondary)]">
                            {b.displayName}
                          </div>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void unblockUser(b.username)}
                        className="ig-btn-secondary h-[32px] rounded-[8px] px-4 text-[14px] font-semibold leading-[18px]"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "muted" && (
            <div className="space-y-4">
              <h2 className="text-[20px] font-bold leading-[25px]">Muted accounts</h2>
              {mutedUsers.length === 0 ? (
                <p className="text-[14px] leading-[18px] text-[var(--ig-text-secondary)]">
                  You haven&apos;t muted anyone.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {mutedUsers.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-[12px] border p-3.5"
                      style={{ borderColor: "var(--ig-border-light)" }}
                    >
                      <Link href={`/${m.username}`} className="flex items-center gap-3">
                        <StoryRingAvatar
                          src={m.avatarUrl}
                          username={m.username}
                          size={44}
                        />
                        <div className="leading-[18px]">
                          <div className="text-[14px] font-semibold">{m.username}</div>
                          <div className="text-[12px] text-[var(--ig-text-secondary)]">
                            {m.displayName}
                          </div>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void unmuteUser(m.username)}
                        className="ig-btn-secondary h-[32px] rounded-[8px] px-4 text-[14px] font-semibold leading-[18px]"
                      >
                        Unmute
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "security" && (
            <div className="space-y-6">
              <h2 className="text-[20px] font-bold leading-[25px]">
                Two-factor authentication
              </h2>

              <div className="flex items-center gap-2 text-[16px] font-semibold leading-[20px]">
                <KeyRound className="h-5 w-5" style={{ color: "var(--ig-accent-blue)" }} />
                <span>
                  Status: {user.twoFactorEnabled ? "Enabled" : "Disabled"}
                </span>
              </div>

              {backupCodes.length > 0 && (
                <div
                  className="rounded-[12px] border p-4"
                  style={{ borderColor: "var(--ig-border-light)" }}
                >
                  <p className="mb-2 text-[14px] font-semibold leading-[18px]">
                    Save your single-use recovery backup codes:
                  </p>
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                    {backupCodes.map((code) => (
                      <div
                        key={code}
                        className="rounded-[8px] px-2.5 py-1.5"
                        style={{ backgroundColor: "var(--ig-bg-secondary)" }}
                      >
                        {code}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!user.twoFactorEnabled ? (
                !totpSecret ? (
                  <button
                    type="button"
                    onClick={start2FASetup}
                    className="ig-btn-primary flex h-[44px] w-full items-center justify-center rounded-[12px] px-5 text-[14px] font-semibold leading-[18px]"
                  >
                    Enable Authenticator App (TOTP)
                  </button>
                ) : (
                  <form onSubmit={verify2FASetup} className="space-y-4">
                    <div
                      className="rounded-[12px] border p-4 text-xs"
                      style={{ borderColor: "var(--ig-border-light)" }}
                    >
                      <p className="mb-2 font-semibold">
                        Add this secret key to your authenticator app (1Password, Google
                        Authenticator, Authy):
                      </p>
                      <code
                        className="block break-all rounded-[8px] p-2.5 font-mono text-sm"
                        style={{ backgroundColor: "var(--ig-bg-secondary)" }}
                      >
                        {totpSecret}
                      </code>
                      {totpUri && (
                        <p className="mt-2 break-all text-[11px] text-[var(--ig-text-secondary)]">
                          URI: {totpUri}
                        </p>
                      )}
                    </div>
                    <input
                      type="text"
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="Enter 6-digit code"
                      className="h-[54px] w-full rounded-[12px] border bg-transparent px-4 text-[16px] leading-[20px]"
                      style={{ borderColor: "var(--ig-border-light)" }}
                    />
                    <button
                      type="submit"
                      className="ig-btn-primary flex h-[44px] w-full items-center justify-center rounded-[12px] px-5 text-[14px] font-semibold leading-[18px]"
                    >
                      Verify &amp; Activate
                    </button>
                  </form>
                )
              ) : (
                <form onSubmit={disable2FA} className="space-y-3">
                  <p className="text-[14px] leading-[18px] text-[var(--ig-text-secondary)]">
                    Enter your password to disable 2FA on this account.
                  </p>
                  <input
                    type="password"
                    value={disablePw}
                    onChange={(e) => setDisablePw(e.target.value)}
                    placeholder="Current password"
                    className="h-[54px] w-full rounded-[12px] border bg-transparent px-4 text-[16px] leading-[20px]"
                    style={{ borderColor: "var(--ig-border-light)" }}
                  />
                  <button
                    type="submit"
                    className="flex h-[44px] w-full items-center justify-center rounded-[12px] bg-[#ED4956] px-5 text-[14px] font-semibold leading-[18px] text-white"
                  >
                    Disable 2FA
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === "sessions" && (
            <div className="space-y-8">
              <form onSubmit={changePassword} className="space-y-3">
                <h2 className="text-[20px] font-bold leading-[25px]">
                  Password &amp; devices
                </h2>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="h-[54px] w-full rounded-[12px] border bg-transparent px-4 text-[16px] leading-[20px]"
                  style={{ borderColor: "var(--ig-border-light)" }}
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New strong password (8+ chars, upper, lower, digit)"
                  className="h-[54px] w-full rounded-[12px] border bg-transparent px-4 text-[16px] leading-[20px]"
                  style={{ borderColor: "var(--ig-border-light)" }}
                />
                <button
                  type="submit"
                  className="ig-btn-primary flex h-[44px] w-full items-center justify-center rounded-[12px] px-5 text-[14px] font-semibold leading-[18px]"
                >
                  Change Password
                </button>
              </form>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[16px] font-bold leading-[20px]">
                    Where you&apos;re logged in
                  </h3>
                  <button
                    type="button"
                    onClick={() => revokeSession(undefined, true)}
                    className="text-xs font-semibold text-[#ED4956]"
                  >
                    Log out of all other devices
                  </button>
                </div>
                <div className="space-y-2">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-[12px] border p-3.5 text-sm"
                      style={{ borderColor: "var(--ig-border-light)" }}
                    >
                      <div>
                        <div className="font-semibold">
                          {s.deviceName}{" "}
                          {s.isCurrent && (
                            <span className="ml-1.5 text-xs text-[#2cd447]">Active now</span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--ig-text-secondary)]">
                          IP: {s.ipAddress} · Last active{" "}
                          {new Date(s.lastUsedAt).toLocaleString()}
                        </div>
                      </div>
                      {!s.isCurrent && (
                        <button
                          type="button"
                          onClick={() => revokeSession(s.id, false)}
                          className="text-xs font-semibold text-[#ED4956]"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "audit" && (
            <div>
              <h2 className="mb-4 text-[20px] font-bold leading-[25px]">
                Security activity
              </h2>
              <div className="space-y-2">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded-[12px] border px-4 py-3 text-xs"
                    style={{ borderColor: "var(--ig-border-light)" }}
                  >
                    <div>
                      <span className="font-mono font-semibold">{log.action}</span>
                      <span className="ml-2 text-[var(--ig-text-secondary)]">
                        IP {log.ipAddress}
                      </span>
                    </div>
                    <span className="text-[var(--ig-text-secondary)]">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading settings...</div>}>
      <SettingsContent />
    </Suspense>
  );
}
