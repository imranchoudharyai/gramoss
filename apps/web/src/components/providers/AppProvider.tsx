"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { PostDTO, StoryGroupDTO } from "@gramoss/shared";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  bio: string;
  website: string;
  avatarUrl: string | null;
  isVerified: boolean;
  isPrivate: boolean;
  twoFactorEnabled: boolean;
  hiddenWords: string[];
}

export type ActiveDrawer = "none" | "search" | "notifications";
export type PublishTarget = "POST" | "REEL" | "STORY";

interface AppContextValue {
  user: AuthUser | null;
  loadingUser: boolean;
  theme: "light" | "dark";
  toggleTheme: () => void;
  activeDrawer: ActiveDrawer;
  setActiveDrawer: (d: ActiveDrawer) => void;
  createModalOpen: boolean;
  createTarget: PublishTarget;
  openCreateModal: (target?: PublishTarget) => void;
  setCreateModalOpen: (open: boolean) => void;
  activePostModal: PostDTO | null;
  setActivePostModal: (post: PostDTO | null) => void;
  activeStoryModal: { groups: StoryGroupDTO[]; startIndex: number } | null;
  setActiveStoryModal: (
    val: { groups: StoryGroupDTO[]; startIndex: number } | null
  ) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  feedVersion: number;
  bumpFeedVersion: () => void;
  unreadNotifications: number;
  refreshUnreadNotifications: () => Promise<void>;
  dmEventVersion: number;
  lastDmConversationId: string | null;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>("none");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createTarget, setCreateTarget] = useState<PublishTarget>("POST");
  const [activePostModal, setActivePostModal] = useState<PostDTO | null>(null);
  const [activeStoryModal, setActiveStoryModal] = useState<{
    groups: StoryGroupDTO[];
    startIndex: number;
  } | null>(null);
  const [feedVersion, setFeedVersion] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [dmEventVersion, setDmEventVersion] = useState(0);
  const [lastDmConversationId, setLastDmConversationId] = useState<string | null>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem("gramoss-theme");
    const nextTheme =
      stored === "dark" || stored === "light"
        ? stored
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    setTheme(nextTheme);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      window.localStorage.setItem("gramoss-theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const refreshUnreadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          notifications: Array<{ isRead: boolean }>;
        };
        setUnreadNotifications(data.notifications.filter((n) => !n.isRead).length);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { user: AuthUser | null };
        setUser(data.user);
        if (data.user) {
          void refreshUnreadNotifications();
        } else {
          setUnreadNotifications(0);
        }
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoadingUser(false);
    }
  }, [refreshUnreadNotifications]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (!user || typeof EventSource === "undefined") return;
    const source = new EventSource("/api/events");
    const onMessage = (event: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(event.data) as {
          type?: string;
          conversationId?: string;
        };
        if (parsed.type === "notification") {
          void refreshUnreadNotifications();
        } else if (parsed.type === "dm" || parsed.type === "dm_reaction") {
          setLastDmConversationId(parsed.conversationId ?? null);
          setDmEventVersion((v) => v + 1);
        }
      } catch {
        // ignore invalid event payload
      }
    };
    source.addEventListener("message", onMessage);
    return () => {
      source.removeEventListener("message", onMessage);
      source.close();
    };
  }, [user, refreshUnreadNotifications]);

  const openCreateModal = useCallback((target: PublishTarget = "POST") => {
    setCreateTarget(target);
    setCreateModalOpen(true);
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    window.location.href = "/accounts/login";
  }, []);

  const bumpFeedVersion = useCallback(() => {
    setFeedVersion((v) => v + 1);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        loadingUser,
        theme,
        toggleTheme,
        activeDrawer,
        setActiveDrawer,
        createModalOpen,
        createTarget,
        openCreateModal,
        setCreateModalOpen,
        activePostModal,
        setActivePostModal,
        activeStoryModal,
        setActiveStoryModal,
        refreshUser,
        logout,
        feedVersion,
        bumpFeedVersion,
        unreadNotifications,
        refreshUnreadNotifications,
        dmEventVersion,
        lastDmConversationId,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
