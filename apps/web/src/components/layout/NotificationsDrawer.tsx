"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { formatRelativeTime, type NotificationDTO } from "@gramoss/shared";
import { useApp } from "../providers/AppProvider";
import { StoryRingAvatar } from "../feed/StoryRingAvatar";

type NotifFilter = "all" | "follows" | "comments" | "likes";

export function NotificationsDrawer() {
  const { activeDrawer, setActiveDrawer, user, unreadNotifications } = useApp();
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [filter, setFilter] = useState<NotifFilter>("all");
  const [loading, setLoading] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { notifications: NotificationDTO[] };
        setItems(data.notifications);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (activeDrawer === "notifications") {
      void loadNotifications();
    }
  }, [activeDrawer, unreadNotifications, loadNotifications]);

  if (activeDrawer !== "notifications") return null;

  const handleFollowRequest = async (
    action: "APPROVE_FOLLOW" | "DECLINE_FOLLOW",
    n: NotificationDTO
  ) => {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        actorId: n.actor.id,
        notificationId: n.id,
      }),
    });
    setItems((prev) => prev.filter((item) => item.id !== n.id));
  };

  const filtered = items.filter((n) => {
    if (filter === "follows") {
      return (
        n.type === "FOLLOW" ||
        n.type === "FOLLOW_REQUEST" ||
        n.type === "FOLLOW_ACCEPTED"
      );
    }
    if (filter === "comments") {
      return n.type === "COMMENT" || n.type === "MENTION";
    }
    if (filter === "likes") {
      return n.type === "LIKE";
    }
    return true;
  });

  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const thisMonth = filtered.filter(
    (n) => new Date(n.createdAt).getTime() >= thirtyDaysAgo
  );
  const earlier = filtered.filter(
    (n) => new Date(n.createdAt).getTime() < thirtyDaysAgo
  );

  const renderRow = (n: NotificationDTO) => (
    <div
      key={n.id}
      className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-[var(--ig-hover-surface)]"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Link href={`/${n.actor.username}`} onClick={() => setActiveDrawer("none")}>
          <StoryRingAvatar
            src={n.actor.avatarUrl}
            username={n.actor.username}
            size={44}
          />
        </Link>
        <div className="min-w-0 text-[14px] leading-[18px]">
          <Link
            href={`/${n.actor.username}`}
            onClick={() => setActiveDrawer("none")}
            className="mr-1 font-semibold"
          >
            {n.actor.username}
          </Link>
          <span>{n.message}</span>{" "}
          <span className="text-[12px] text-[var(--ig-text-secondary)]">
            {formatRelativeTime(n.createdAt)}
          </span>
        </div>
      </div>

      {n.type === "FOLLOW_REQUEST" ? (
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={() => handleFollowRequest("APPROVE_FOLLOW", n)}
            className="ig-btn-primary h-[32px] rounded-[8px] px-4 text-[14px] font-semibold leading-[18px]"
          >
            Confirm
          </button>
          <button
            type="button"
            onClick={() => handleFollowRequest("DECLINE_FOLLOW", n)}
            className="ig-btn-secondary h-[32px] rounded-[8px] px-4 text-[14px] font-semibold leading-[18px]"
          >
            Delete
          </button>
        </div>
      ) : n.postThumbnailUrl ? (
        <img
          src={n.postThumbnailUrl}
          alt="Post"
          className="h-11 w-11 shrink-0 rounded-[4px] object-cover"
        />
      ) : null}
    </div>
  );

  return (
    <aside
      className="fixed inset-y-0 left-0 z-40 w-full border-r px-4 pt-6 pb-2 md:left-[72px] md:w-[460px]"
      style={{
        backgroundColor: "var(--ig-bg-primary)",
        borderColor: "var(--ig-border-light)",
      }}
    >
      <div className="mb-4 flex items-center justify-between px-2">
        <h2 className="text-[24px] font-bold leading-[30px]">Notifications</h2>
        <button
          type="button"
          onClick={() => setActiveDrawer("none")}
          aria-label="Close notifications"
          className="rounded-full p-1 hover:bg-[var(--ig-hover-surface)] md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Filter Pills */}
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto px-2">
        {(
          [
            { id: "all", label: "All" },
            { id: "follows", label: "Follows" },
            { id: "comments", label: "Comments" },
            { id: "likes", label: "Likes" },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setFilter(pill.id)}
            className={`h-[33px] shrink-0 rounded-[20px] px-4 text-[14px] leading-[18px] transition-colors ${
              filter === pill.id
                ? "bg-[var(--ig-text-primary)] font-semibold text-[var(--ig-bg-primary)]"
                : "font-normal hover:opacity-80"
            }`}
            style={{
              backgroundColor:
                filter === pill.id ? undefined : "var(--ig-bg-secondary)",
            }}
          >
            {pill.label}
          </button>
        ))}
      </div>

      <div className="h-[calc(100%-110px)] overflow-y-auto px-2">
        {!user ? (
          <div className="p-6 text-center text-sm text-[var(--ig-text-secondary)]">
            <Link
              href="/accounts/login"
              className="font-semibold"
              style={{ color: "var(--ig-accent-blue)" }}
            >
              Log in
            </Link>{" "}
            to see your notifications.
          </div>
        ) : loading ? (
          <div className="p-4 text-sm text-[var(--ig-text-secondary)]">Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--ig-text-secondary)]">
            Activity on your posts and follow requests will appear here.
          </div>
        ) : (
          <div className="space-y-5">
            {thisMonth.length > 0 && (
              <div>
                <h3 className="mb-3 px-2 text-[16px] font-bold leading-[20px]">
                  This month
                </h3>
                <div className="space-y-1">{thisMonth.map(renderRow)}</div>
              </div>
            )}
            {earlier.length > 0 && (
              <div>
                <h3 className="mb-3 px-2 text-[16px] font-bold leading-[20px]">
                  Earlier
                </h3>
                <div className="space-y-1">{earlier.map(renderRow)}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
