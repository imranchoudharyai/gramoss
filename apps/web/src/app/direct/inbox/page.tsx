"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  Edit,
  Heart,
  Image as ImageIcon,
  Info,
  Mic,
  Phone,
  Search,
  Send,
  Smile,
  Square,
  Sticker,
  Video,
} from "lucide-react";
import {
  formatRelativeTime,
  sanitizeMediaUrl,
  type ConversationDTO,
  type MessageDTO,
  type NoteDTO,
} from "@gramoss/shared";
import { useApp } from "@/components/providers/AppProvider";
import { StoryRingAvatar } from "@/components/feed/StoryRingAvatar";
import { MessengerIcon, VerifiedBadge } from "@/components/icons/InstagramIcons";

export default function DirectInboxPage() {
  const { user, setActivePostModal, dmEventVersion, lastDmConversationId } = useApp();
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [tab, setTab] = useState<"primary" | "general" | "requests">("primary");
  const [threadSearch, setThreadSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [recipientInput, setRecipientInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<NoteDTO[]>([]);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [recording, setRecording] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const latestMessageTimeRef = useRef<string | null>(null);

  const loadNotes = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/notes", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { notes?: NoteDTO[] };
      setNotes(data.notes ?? []);
    }
  }, [user]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const ownNote = notes.find((n) => n.userId === user?.id) ?? null;
  const peerNotes = notes.filter((n) => n.userId !== user?.id);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/direct/conversations", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { conversations: ConversationDTO[] };
      setConversations(data.conversations);
      if (!activeId && data.conversations[0]) {
        setActiveId(data.conversations[0].id);
      }
    }
  }, [user, activeId]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    latestMessageTimeRef.current = messages[messages.length - 1]?.createdAt ?? null;
  }, [messages]);

  useEffect(() => {
    if (!activeId || !user) return;
    latestMessageTimeRef.current = null;
    let cancelled = false;

    void fetch(`/api/direct/conversations/${activeId}/messages`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { messages: [] }))
      .then((data: { messages: MessageDTO[] }) => {
        if (!cancelled) {
          setMessages(data.messages || []);
        }
      });

    const syncThread = () => {
      const after = latestMessageTimeRef.current;
      const qs = after ? `?after=${encodeURIComponent(after)}` : "";
      void fetch(`/api/direct/conversations/${activeId}/messages${qs}`, {
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { messages?: MessageDTO[] } | null) => {
          if (cancelled || !data?.messages?.length) return;
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const incoming = data.messages!.filter((m) => !seen.has(m.id));
            return incoming.length > 0 ? [...prev, ...incoming] : prev;
          });
          void loadConversations();
        })
        .catch(() => {});
    };

    const interval = setInterval(syncThread, 15_000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeId, user, loadConversations]);

  useEffect(() => {
    if (!user || dmEventVersion === 0) return;
    void loadConversations();
    if (!activeId || (lastDmConversationId && lastDmConversationId !== activeId)) return;
    void fetch(`/api/direct/conversations/${activeId}/messages`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { messages?: MessageDTO[] } | null) => {
        if (data?.messages) setMessages(data.messages);
      })
      .catch(() => {});
  }, [dmEventVersion, lastDmConversationId, activeId, user, loadConversations]);

  if (!user) {
    return (
      <div className="flex h-[80vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <div
          className="flex h-24 w-24 items-center justify-center rounded-full border-2"
          style={{ borderColor: "var(--ig-text-primary)" }}
        >
          <MessengerIcon className="h-12 w-12" />
        </div>
        <h1 className="text-[20px] font-bold leading-[25px]">Your messages</h1>
        <p className="text-sm text-[var(--ig-text-secondary)]">
          Log in to send private photos and messages to friends.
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

  const queryLower = threadSearch.trim().toLowerCase();
  const filteredConversations = conversations.filter((c) => {
    const tabMatch =
      tab === "requests"
        ? !c.isAccepted
        : tab === "general"
          ? c.isAccepted && c.isGeneral
          : c.isAccepted && !c.isGeneral;
    if (!tabMatch) return false;
    if (!queryLower) return true;
    const peer = c.participants[0];
    return (
      (c.title || "").toLowerCase().includes(queryLower) ||
      (peer?.username || "").toLowerCase().includes(queryLower) ||
      (peer?.displayName || "").toLowerCase().includes(queryLower) ||
      (c.lastMessage?.text || "").toLowerCase().includes(queryLower)
    );
  });

  const activeConvo = conversations.find((c) => c.id === activeId) ?? null;
  const activePeer = activeConvo?.participants[0];

  const handleSend = async (e?: React.FormEvent, quickText?: string) => {
    e?.preventDefault();
    const text = (quickText ?? draft).trim();
    if (!text || !activeId) return;
    if (!quickText) setDraft("");

    const res = await fetch(`/api/direct/conversations/${activeId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (res.ok) {
      const data = (await res.json()) as { message: MessageDTO };
      setMessages((prev) => [...prev, data.message]);
      void loadConversations();
    }
  };

  const uploadAndSendMedia = async (file: File) => {
    if (!activeId) return;
    const formData = new FormData();
    formData.append("file", file);
    const up = await fetch("/api/upload", { method: "POST", body: formData });
    if (!up.ok) return;
    const uploaded = (await up.json()) as { url?: string };
    if (!uploaded.url) return;

    const msgRes = await fetch(`/api/direct/conversations/${activeId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaUrl: uploaded.url }),
    });
    if (msgRes.ok) {
      const msgData = (await msgRes.json()) as { message: MessageDTO };
      setMessages((prev) => [...prev, msgData.message]);
      void loadConversations();
    }
  };

  const toggleVoiceRecording = async () => {
    setMicError(null);
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicError("Voice recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size === 0) return;
        const ext = blob.type.includes("ogg")
          ? "ogg"
          : blob.type.includes("mp4")
            ? "mp4"
            : "webm";
        await uploadAndSendMedia(new File([blob], `voice.${ext}`, { type: blob.type }));
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setMicError("Microphone permission denied.");
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteDraft.trim().slice(0, 60);
    if (!trimmed) {
      await fetch("/api/notes", { method: "DELETE" });
    } else {
      await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });
    }
    setNoteModalOpen(false);
    void loadNotes();
  };

  const handleMediaSend = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await uploadAndSendMedia(file);
  };

  const handleReact = async (msgId: string) => {
    if (!activeId) return;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, reaction: m.reaction ? null : "❤️" } : m
      )
    );
    await fetch(`/api/direct/conversations/${activeId}/messages`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId: msgId, reaction: "❤️" }),
    });
  };

  const handleStartChat = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/direct/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientUsername: recipientInput.trim() }),
    });
    const data = (await res.json()) as { conversationId?: string; error?: string };
    if (!res.ok || !data.conversationId) {
      setError(data.error || "User not found");
      return;
    }
    setNewChatOpen(false);
    setRecipientInput("");
    setActiveId(data.conversationId);
    void loadConversations();
  };

  return (
    <div className="flex h-[calc(100vh-109px)] md:h-screen overflow-hidden">
      {/* Left Thread List (400px at >=900px, min 320px matching Instagram) */}
      <section
        className={`flex w-full flex-col border-r md:w-[33vw] md:min-w-[320px] md:max-w-[400px] shrink-0 ${
          activeConvo ? "hidden md:flex" : "flex"
        }`}
        style={{ borderColor: "var(--ig-border-light)" }}
      >
        <div className="flex items-center justify-between px-6 pb-3 pt-6">
          <button
            type="button"
            className="flex items-center gap-1.5 text-[20px] font-bold leading-[25px]"
          >
            <span>{user.username}</span>
            <ChevronDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            aria-label="New message"
            className="rounded-full p-2 hover:bg-[var(--ig-hover-surface)]"
          >
            <Edit className="h-6 w-6" />
          </button>
        </div>

        {/* Inbox Search Pill (34px tall, #f3f5f7) */}
        <div className="px-4 pb-3">
          <div
            className="flex h-[34px] items-center gap-2 rounded-full px-4"
            style={{ backgroundColor: "var(--ig-bg-secondary)" }}
          >
            <Search className="h-4 w-4 shrink-0 text-[var(--ig-text-secondary)]" />
            <input
              type="text"
              value={threadSearch}
              onChange={(e) => setThreadSearch(e.target.value)}
              placeholder="Search"
              className="w-full bg-transparent text-[14px] leading-[18px] focus:outline-none"
            />
          </div>
        </div>

        {/* DM Notes Tray */}
        <div className="no-scrollbar flex items-end gap-4 overflow-x-auto px-5 pb-3 pt-5">
          <button
            type="button"
            onClick={() => {
              setNoteDraft(ownNote?.text ?? "");
              setNoteModalOpen(true);
            }}
            className="relative flex w-[68px] shrink-0 flex-col items-center gap-1"
          >
            <div
              className="absolute -top-4 left-1/2 z-10 min-h-[34px] max-w-[82px] -translate-x-1/2 truncate rounded-[14px] px-2.5 py-1.5 text-[11px] leading-[13px]"
              style={{
                backgroundColor: "var(--ig-bg-elevated)",
                color: ownNote?.text ? "var(--ig-text-primary)" : "var(--ig-text-secondary)",
                boxShadow: "0 4px 12px rgba(12, 16, 20, 0.15)",
              }}
            >
              {ownNote?.text || "Note..."}
            </div>
            <StoryRingAvatar
              src={user.avatarUrl}
              username={user.username}
              size={56}
            />
            <span className="truncate text-[12px] leading-[16px] text-[var(--ig-text-secondary)]">
              Your note
            </span>
          </button>

          {peerNotes.map((n) => (
            <Link
              key={n.id}
              href={`/${n.author.username}`}
              className="relative flex w-[68px] shrink-0 flex-col items-center gap-1"
            >
              <div
                className="absolute -top-4 left-1/2 z-10 min-h-[34px] max-w-[82px] -translate-x-1/2 truncate rounded-[14px] px-2.5 py-1.5 text-[11px] leading-[13px]"
                style={{
                  backgroundColor: "var(--ig-bg-elevated)",
                  color: "var(--ig-text-primary)",
                  boxShadow: "0 4px 12px rgba(12, 16, 20, 0.15)",
                }}
              >
                {n.text}
              </div>
              <StoryRingAvatar
                src={n.author.avatarUrl}
                username={n.author.username}
                size={56}
              />
              <span className="w-full truncate text-center text-[12px] leading-[16px] text-[var(--ig-text-secondary)]">
                {n.author.username}
              </span>
            </Link>
          ))}
        </div>

        {/* Primary / General / Requests Tabs (43px, 1px active border) */}
        <div
          className="flex border-b px-4 text-[14px] font-semibold leading-[18px]"
          style={{ borderColor: "var(--ig-border-light)" }}
        >
          {(["primary", "general", "requests"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`h-[43px] flex-1 capitalize border-b transition-colors ${
                tab === t
                  ? "border-[var(--ig-text-primary)] text-[var(--ig-text-primary)]"
                  : "border-transparent text-[var(--ig-text-secondary)]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-2">
          {filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--ig-text-secondary)]">
              No messages in {tab}.
            </div>
          ) : (
            filteredConversations.map((c) => {
              const peer = c.participants[0];
              const isSelected = c.id === activeId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`flex h-[72px] w-full items-center gap-3 rounded-[12px] px-3 text-left transition-colors ${
                    isSelected
                      ? "bg-[var(--ig-hover-surface)]"
                      : "hover:bg-[var(--ig-hover-surface)]"
                  }`}
                >
                  <StoryRingAvatar
                    src={peer?.avatarUrl ?? null}
                    username={peer?.username ?? "chat"}
                    size={56}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-normal leading-[18px]">
                      {c.title || peer?.displayName || peer?.username || "Direct Chat"}
                    </div>
                    <div className="flex items-center gap-1 truncate text-[12px] leading-[16px] text-[var(--ig-text-secondary)]">
                      <span className="truncate">
                        {c.lastMessage?.text ||
                          (c.lastMessage?.mediaUrl
                            ? "Sent an attachment"
                            : c.lastMessage?.sharedPostId
                              ? "Shared a post"
                              : "Active now")}
                      </span>
                      <span>· {formatRelativeTime(c.lastMessageAt)}</span>
                    </div>
                  </div>
                  {c.unreadCount > 0 && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: "var(--ig-accent-blue)" }}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Right Active Chat Pane */}
      <section className="flex flex-1 flex-col">
        {!activeConvo ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <div
              className="flex h-24 w-24 items-center justify-center rounded-full border-2"
              style={{ borderColor: "var(--ig-text-primary)" }}
            >
              <MessengerIcon className="h-12 w-12" />
            </div>
            <h2 className="text-[20px] font-bold leading-[25px]">Your messages</h2>
            <p className="text-[14px] leading-[18px] text-[var(--ig-text-secondary)]">
              Send private photos and messages to a friend or group.
            </p>
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="ig-btn-primary h-[32px] rounded-[8px] px-4 text-[14px] font-semibold leading-[18px]"
            >
              Send message
            </button>
          </div>
        ) : (
          <>
            {/* Thread Header (77px tall, 44px avatar, 16px/20px name + 3 action icons) */}
            <div
              className="flex h-[77px] items-center justify-between border-b px-4"
              style={{ borderColor: "var(--ig-border-light)" }}
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveId(null)}
                  className="md:hidden text-sm font-semibold"
                  style={{ color: "var(--ig-accent-blue)" }}
                >
                  Back
                </button>
                <StoryRingAvatar
                  src={activePeer?.avatarUrl ?? null}
                  username={activePeer?.username ?? "chat"}
                  size={44}
                />
                <Link href={activePeer ? `/${activePeer.username}` : "#"}>
                  <div className="flex items-center gap-1 text-[16px] font-semibold leading-[20px]">
                    {activePeer?.displayName || activePeer?.username}
                    {activePeer?.isVerified && <VerifiedBadge className="h-3.5 w-3.5" />}
                  </div>
                  <div className="text-[12px] leading-[16px] text-[var(--ig-text-secondary)]">
                    {activePeer?.username}
                  </div>
                </Link>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Audio call"
                  className="flex h-10 w-10 items-center justify-center rounded-full p-2 hover:bg-[var(--ig-hover-surface)]"
                >
                  <Phone className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  aria-label="Video call"
                  className="flex h-10 w-10 items-center justify-center rounded-full p-2 hover:bg-[var(--ig-hover-surface)]"
                >
                  <Video className="h-6 w-6" />
                </button>
                <Link
                  href={activePeer ? `/${activePeer.username}` : "#"}
                  aria-label="Conversation information"
                  className="flex h-10 w-10 items-center justify-center rounded-full p-2 hover:bg-[var(--ig-hover-surface)]"
                >
                  <Info className="h-6 w-6" />
                </Link>
              </div>
            </div>

            {!activeConvo.isAccepted && (
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-xs"
                style={{
                  backgroundColor: "var(--ig-bg-secondary)",
                  borderColor: "var(--ig-border-light)",
                }}
              >
                <span className="text-[var(--ig-text-secondary)]">
                  Accept message request from @{activePeer?.username || "user"}?
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch("/api/direct/conversations", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        conversationId: activeConvo.id,
                        isAccepted: true,
                      }),
                    });
                    setTab("primary");
                    void loadConversations();
                  }}
                  className="ig-btn-primary h-[32px] rounded-[8px] px-4 text-xs font-semibold"
                >
                  Accept
                </button>
              </div>
            )}

            {/* Message History (18px bubble radius, 15px/18px text) */}
            <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
              {messages.map((m) => {
                const isSelf = m.senderId === user.id;
                const safeMedia = sanitizeMediaUrl(m.mediaUrl);
                const isAudio = Boolean(safeMedia && /\.(webm|ogg|wav)$/i.test(safeMedia));
                const isVideo = Boolean(safeMedia && /\.mp4$/i.test(safeMedia));
                const sharedThumb = sanitizeMediaUrl(
                  m.sharedPost?.media[0]?.thumbnailUrl || m.sharedPost?.media[0]?.url
                );

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isSelf ? "items-end" : "items-start"}`}
                  >
                    {m.sharedPost ? (
                      <button
                        type="button"
                        onClick={() => setActivePostModal(m.sharedPost!)}
                        className="w-[240px] overflow-hidden rounded-[18px] border text-left transition-opacity hover:opacity-90"
                        style={{
                          backgroundColor: "var(--ig-bg-elevated)",
                          borderColor: "var(--ig-border-light)",
                        }}
                      >
                        <div className="flex items-center gap-2 px-3 py-2 text-xs font-semibold">
                          <StoryRingAvatar
                            src={m.sharedPost.author.avatarUrl}
                            username={m.sharedPost.author.username}
                            size={24}
                          />
                          <span className="truncate">{m.sharedPost.author.username}</span>
                        </div>
                        {sharedThumb && (
                          <img
                            src={sharedThumb}
                            alt={m.sharedPost.caption || "Shared post"}
                            className="aspect-square w-full object-cover"
                          />
                        )}
                        {m.sharedPost.caption && (
                          <p className="line-clamp-2 px-3 py-2 text-xs text-[var(--ig-text-secondary)]">
                            {m.sharedPost.caption}
                          </p>
                        )}
                      </button>
                    ) : safeMedia ? (
                      isAudio ? (
                        <audio controls src={safeMedia} className="max-w-[260px]" />
                      ) : isVideo ? (
                        <video
                          controls
                          src={safeMedia}
                          className="max-w-[260px] rounded-[18px]"
                        />
                      ) : (
                        <img
                          src={safeMedia}
                          alt="Attachment"
                          className="max-w-[260px] rounded-[18px] object-cover"
                        />
                      )
                    ) : (
                      <button
                        type="button"
                        onDoubleClick={() => handleReact(m.id)}
                        title="Double-click to react"
                        className={`max-w-[70%] rounded-[18px] px-4 py-2.5 text-left text-[15px] leading-[18px] ${
                          isSelf ? "text-white" : ""
                        }`}
                        style={{
                          backgroundColor: isSelf
                            ? "var(--ig-bubble-self)"
                            : "var(--ig-bubble-other)",
                          color: isSelf ? "#ffffff" : "var(--ig-text-primary)",
                        }}
                      >
                        {m.text}
                      </button>
                    )}
                    {m.reaction && (
                      <span
                        className="-mt-2 rounded-full border px-1.5 py-0.5 text-xs"
                        style={{
                          backgroundColor: "var(--ig-bg-elevated)",
                          borderColor: "var(--ig-border)",
                        }}
                      >
                        {m.reaction}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Composer Pill (46px tall, 22px radius, #dbdfe4 border, 15px text, 24px icons) */}
            <form onSubmit={(e) => handleSend(e)} className="p-4">
              {micError && (
                <p className="mb-1.5 px-2 text-xs text-[#ED4956]">{micError}</p>
              )}
              <div
                className="flex h-[46px] items-center gap-3 rounded-[22px] border px-4"
                style={{
                  backgroundColor: "var(--ig-bg-primary)",
                  borderColor: "var(--ig-border-light)",
                }}
              >
                <button
                  type="button"
                  aria-label="Choose an emoji"
                  onClick={() => setDraft((d) => `${d}😊`)}
                  className="shrink-0 hover:opacity-70"
                >
                  <Smile className="h-6 w-6" />
                </button>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Message..."
                  className="flex-1 bg-transparent text-[15px] leading-[18px] focus:outline-none"
                />
                {draft.trim().length > 0 ? (
                  <button
                    type="submit"
                    className="flex items-center gap-1 text-[14px] font-semibold"
                    style={{ color: "var(--ig-accent-blue)" }}
                  >
                    <Send className="h-4 w-4" /> Send
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void toggleVoiceRecording()}
                      aria-label={recording ? "Stop voice clip" : "Voice clip"}
                      className={`hover:opacity-70 ${recording ? "text-[#ED4956]" : ""}`}
                    >
                      {recording ? (
                        <Square className="h-5 w-5 fill-current" />
                      ) : (
                        <Mic className="h-6 w-6" />
                      )}
                    </button>
                    <label
                      aria-label="Add photo or video"
                      className="cursor-pointer hover:opacity-70"
                    >
                      <ImageIcon className="h-6 w-6" />
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleMediaSend}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      aria-label="Choose a sticker"
                      onClick={() => void handleSend(undefined, "❤️")}
                      className="hover:opacity-70"
                    >
                      <Sticker className="h-6 w-6" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSend(undefined, "❤️")}
                      aria-label="Send heart"
                      className="hover:opacity-70"
                    >
                      <Heart className="h-6 w-6" />
                    </button>
                  </div>
                )}
              </div>
            </form>
          </>
        )}
      </section>

      {/* New Message Modal */}
      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setNewChatOpen(false)}
        >
          <form
            onSubmit={handleStartChat}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-2xl border p-5"
            style={{
              backgroundColor: "var(--ig-bg-elevated)",
              borderColor: "var(--ig-border)",
            }}
          >
            <h3 className="mb-3 text-center text-base font-semibold">New message</h3>
            <input
              type="text"
              value={recipientInput}
              onChange={(e) => setRecipientInput(e.target.value)}
              placeholder="Enter username (e.g. maya.lens)"
              className="mb-3 w-full rounded-lg border bg-transparent px-3 py-2 text-sm focus:outline-none"
              style={{ borderColor: "var(--ig-border)" }}
            />
            {error && <p className="mb-2 text-xs text-[#ED4956]">{error}</p>}
            <button
              type="submit"
              className="ig-btn-primary w-full rounded-lg py-2 text-sm font-semibold"
            >
              Chat
            </button>
          </form>
        </div>
      )}

      {/* 24h Note Modal */}
      {noteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setNoteModalOpen(false)}
        >
          <form
            onSubmit={handleSaveNote}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-2xl border p-5"
            style={{
              backgroundColor: "var(--ig-bg-elevated)",
              borderColor: "var(--ig-border)",
            }}
          >
            <h3 className="mb-3 text-center text-base font-semibold">New note</h3>
            <input
              type="text"
              autoFocus
              maxLength={60}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Share a thought..."
              className="mb-3 w-full rounded-lg border bg-transparent px-3.5 py-2.5 text-sm focus:outline-none"
              style={{ borderColor: "var(--ig-border)" }}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="ig-btn-secondary flex-1 rounded-lg py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="ig-btn-primary flex-1 rounded-lg py-2 text-sm font-semibold"
              >
                Share
              </button>
            </div>
            <p className="mt-2.5 text-center text-[11px] text-[var(--ig-text-secondary)]">
              Visible for 24 hours. Leave empty to clear.
            </p>
          </form>
        </div>
      )}
    </div>
  );
}
