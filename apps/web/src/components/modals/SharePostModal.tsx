"use client";

import React, { useEffect, useState } from "react";
import { Check, Link2, Search, Send, X } from "lucide-react";
import {
  sanitizeMediaUrl,
  type ConversationDTO,
  type PostDTO,
  type UserSummary,
} from "@gramoss/shared";
import { useApp } from "../providers/AppProvider";
import { StoryRingAvatar } from "../feed/StoryRingAvatar";

export function SharePostModal({
  post,
  open,
  onClose,
}: {
  post: PostDTO;
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useApp();
  const [query, setQuery] = useState("");
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [searchResults, setSearchResults] = useState<UserSummary[]>([]);
  const [sentTo, setSentTo] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setSentTo({});
    setCopied(false);
    void fetch("/api/direct/conversations", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { conversations: [] }))
      .then((data: { conversations?: ConversationDTO[] }) =>
        setConversations(data.conversations ?? [])
      )
      .catch(() => {});
  }, [open, user]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      void fetch(`/api/explore?q=${encodeURIComponent(query.trim())}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { users: [] }))
        .then((data: { users?: UserSummary[] }) => setSearchResults(data.users ?? []))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const sendToConversation = async (conversationId: string, key: string) => {
    const res = await fetch(`/api/direct/conversations/${conversationId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sharedPostId: post.id }),
    });
    if (res.ok) {
      setSentTo((prev) => ({ ...prev, [key]: true }));
    }
  };

  const sendToUsername = async (username: string) => {
    if (!user) {
      window.location.href = "/accounts/login";
      return;
    }
    const convoRes = await fetch("/api/direct/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientUsername: username }),
    });
    if (!convoRes.ok) return;
    const data = (await convoRes.json()) as { conversationId?: string };
    if (data.conversationId) {
      await sendToConversation(data.conversationId, `user:${username}`);
    }
  };

  const copyLink = () => {
    void navigator.clipboard?.writeText(
      `${window.location.origin}/p/${post.id}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const previewThumb = sanitizeMediaUrl(
    post.media[0]?.thumbnailUrl || post.media[0]?.url
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[480px] w-full max-w-[420px] flex-col overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: "var(--ig-bg-elevated)",
          borderColor: "var(--ig-border)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex h-12 items-center justify-between border-b px-4"
          style={{ borderColor: "var(--ig-border-light)" }}
        >
          <div className="w-6" />
          <h3 className="text-[16px] font-semibold leading-[20px]">Share</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b px-4 py-2.5" style={{ borderColor: "var(--ig-border-light)" }}>
          <div
            className="flex h-9 items-center gap-2 rounded-lg px-3"
            style={{ backgroundColor: "var(--ig-bg-secondary)" }}
          >
            <Search className="h-4 w-4 text-[var(--ig-text-secondary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people..."
              className="w-full bg-transparent text-sm focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {!user ? (
            <p className="py-6 text-center text-sm text-[var(--ig-text-secondary)]">
              Log in to share posts directly via Direct Messages.
            </p>
          ) : query.trim() ? (
            searchResults.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--ig-text-secondary)]">
                No matching users found.
              </p>
            ) : (
              searchResults.map((u) => {
                const done = Boolean(sentTo[`user:${u.username}`]);
                return (
                  <div key={u.id} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <StoryRingAvatar src={u.avatarUrl} username={u.username} size={40} />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{u.username}</div>
                        <div className="truncate text-xs text-[var(--ig-text-secondary)]">
                          {u.displayName}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={done}
                      onClick={() => void sendToUsername(u.username)}
                      className={`h-8 rounded-lg px-4 text-xs font-semibold ${
                        done ? "ig-btn-secondary" : "ig-btn-primary"
                      }`}
                    >
                      {done ? "Sent" : "Send"}
                    </button>
                  </div>
                );
              })
            )
          ) : conversations.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--ig-text-secondary)]">
              Search a username above to share via message.
            </p>
          ) : (
            conversations.map((c) => {
              const peer = c.participants[0];
              if (!peer) return null;
              const done = Boolean(sentTo[`convo:${c.id}`]);
              return (
                <div key={c.id} className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <StoryRingAvatar
                      src={peer.avatarUrl}
                      username={peer.username}
                      size={40}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{peer.username}</div>
                      <div className="truncate text-xs text-[var(--ig-text-secondary)]">
                        {peer.displayName}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={done}
                    onClick={() => void sendToConversation(c.id, `convo:${c.id}`)}
                    className={`flex h-8 items-center gap-1 rounded-lg px-4 text-xs font-semibold ${
                      done ? "ig-btn-secondary" : "ig-btn-primary"
                    }`}
                  >
                    {done ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Sent
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" /> Send
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div
          className="flex items-center justify-between border-t px-4 py-3"
          style={{ borderColor: "var(--ig-border-light)" }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {previewThumb && (
              <img
                src={previewThumb}
                alt="Post"
                className="h-9 w-9 shrink-0 rounded object-cover"
              />
            )}
            <span className="truncate text-xs text-[var(--ig-text-secondary)]">
              @{post.author.username}
            </span>
          </div>
          <button
            type="button"
            onClick={copyLink}
            className="ig-btn-secondary flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
          >
            <Link2 className="h-3.5 w-3.5" />
            {copied ? "Copied!" : "Copy link"}
          </button>
        </div>
      </div>
    </div>
  );
}
