"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MoreHorizontal, Repeat2 } from "lucide-react";
import {
  formatCompactCount,
  formatRelativeTime,
  MEDIA_FILTERS,
  type PostDTO,
} from "@gramoss/shared";
import {
  BookmarkIcon,
  CommentIcon,
  HeartIcon,
  ShareIcon,
  VerifiedBadge,
} from "../icons/InstagramIcons";
import { StoryRingAvatar } from "./StoryRingAvatar";
import { useApp } from "../providers/AppProvider";
import { SharePostModal } from "../modals/SharePostModal";

function renderFormattedCaption(text: string) {
  const tokens = text.split(/(\s+)/);
  return tokens.map((tok, i) => {
    if (tok.startsWith("#") && tok.length > 1) {
      const tag = tok.slice(1).replace(/[^a-zA-Z0-9_]/g, "");
      return (
        <Link
          key={i}
          href={`/explore?tag=${encodeURIComponent(tag.toLowerCase())}`}
          className="hover:underline"
          style={{ color: "var(--ig-text-link)" }}
        >
          {tok}
        </Link>
      );
    }
    if (tok.startsWith("@") && tok.length > 1) {
      const handle = tok.slice(1).replace(/[^a-zA-Z0-9._]/g, "");
      return (
        <Link
          key={i}
          href={`/${encodeURIComponent(handle.toLowerCase())}`}
          className="hover:underline"
          style={{ color: "var(--ig-text-link)" }}
        >
          {tok}
        </Link>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

export function PostCard({
  post: initialPost,
  onDeleted,
}: {
  post: PostDTO;
  onDeleted?: (id: string) => void;
}) {
  const { user, setActivePostModal } = useApp();
  const [post, setPost] = useState<PostDTO>(initialPost);
  const [slideIdx, setSlideIdx] = useState(0);
  const [heartBurst, setHeartBurst] = useState(false);
  const [expandedCaption, setExpandedCaption] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const currentMedia = post.media[slideIdx] ?? post.media[0];
  const filterCss =
    MEDIA_FILTERS.find((f) => f.id === currentMedia?.filterName)?.cssFilter ?? "none";

  const toggleLike = async (forceLike = false) => {
    if (!user) {
      window.location.href = "/accounts/login";
      return;
    }
    if (forceLike && post.isLiked) return;

    const optimisticLiked = !post.isLiked;
    setPost((p) => ({
      ...p,
      isLiked: optimisticLiked,
      likesCount: Math.max(0, p.likesCount + (optimisticLiked ? 1 : -1)),
    }));

    const res = await fetch(`/api/posts/${post.id}/like`, { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { isLiked: boolean; likesCount: number };
      setPost((p) => ({ ...p, isLiked: data.isLiked, likesCount: data.likesCount }));
    }
  };

  const handleDoubleTap = () => {
    setHeartBurst(true);
    setTimeout(() => setHeartBurst(false), 900);
    void toggleLike(true);
  };

  const toggleSave = async () => {
    if (!user) {
      window.location.href = "/accounts/login";
      return;
    }
    setPost((p) => ({ ...p, isSaved: !p.isSaved }));
    const res = await fetch(`/api/posts/${post.id}/save`, { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { isSaved: boolean };
      setPost((p) => ({ ...p, isSaved: data.isSaved }));
    }
  };

  const toggleRepost = async () => {
    if (!user) {
      window.location.href = "/accounts/login";
      return;
    }
    const optimistic = !post.isReposted;
    setPost((p) => ({
      ...p,
      isReposted: optimistic,
      repostsCount: Math.max(0, p.repostsCount + (optimistic ? 1 : -1)),
    }));
    const res = await fetch(`/api/posts/${post.id}/repost`, { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { isReposted: boolean; repostsCount: number };
      setPost((p) => ({
        ...p,
        isReposted: data.isReposted,
        repostsCount: data.repostsCount,
      }));
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      window.location.href = "/accounts/login";
      return;
    }
    if (!commentText.trim() || submittingComment) return;
    setSubmittingComment(true);
    try {
      const res = await fetch(`/api/posts/${post.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: commentText }),
      });
      if (res.ok) {
        const data = (await res.json()) as { comment: PostDTO["previewComments"][number] };
        setPost((p) => ({
          ...p,
          commentsCount: p.commentsCount + 1,
          previewComments: [...p.previewComments, data.comment],
        }));
        setCommentText("");
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleReport = async () => {
    setMenuOpen(false);
    if (!user) return;
    await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "POST",
        targetId: post.id,
        reason: "SPAM",
      }),
    });
    setReportNotice("Thanks for letting us know.");
    setTimeout(() => setReportNotice(null), 2500);
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE" });
    if (res.ok && onDeleted) {
      onDeleted(post.id);
    }
  };

  const aspectClass =
    post.aspectRatio === "4:5"
      ? "aspect-[4/5]"
      : post.aspectRatio === "16:9"
        ? "aspect-video"
        : post.aspectRatio === "9:16"
          ? "aspect-[4/5]"
          : "aspect-square";

  return (
    <article
      className="mx-auto mb-5 w-full max-w-[470px] border-b pb-4"
      style={{ borderColor: "var(--ig-border)" }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-1 py-2.5">
        <div className="flex items-center gap-2.5">
          <StoryRingAvatar
            src={post.author.avatarUrl}
            username={post.author.username}
            size={32}
          />
          <div className="leading-tight">
            <div className="flex items-center gap-1">
              <Link
                href={`/${post.author.username}`}
                className="text-sm font-semibold hover:opacity-70"
              >
                {post.author.username}
              </Link>
              {post.author.isVerified && <VerifiedBadge className="h-3.5 w-3.5" />}
              <span className="text-xs" style={{ color: "var(--ig-text-secondary)" }}>
                • {formatRelativeTime(post.createdAt)}
              </span>
            </div>
            {post.location && (
              <div className="text-xs" style={{ color: "var(--ig-text-secondary)" }}>
                {post.location}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="More options"
          className="rounded-full p-1.5 hover:opacity-60"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </div>

      {/* Media Frame */}
      <div
        onDoubleClick={handleDoubleTap}
        className={`relative w-full overflow-hidden bg-black select-none ${aspectClass}`}
      >
        {currentMedia && currentMedia.type === "VIDEO" ? (
          <video
            src={currentMedia.url}
            controls
            playsInline
            loop
            className="h-full w-full object-cover"
            style={{ filter: filterCss }}
          />
        ) : currentMedia ? (
          <img
            src={currentMedia.url}
            alt={currentMedia.altText || post.caption || post.author.username}
            className="h-full w-full object-cover"
            style={{ filter: filterCss }}
          />
        ) : null}

        {heartBurst && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <HeartIcon filled className="animate-ig-heart h-24 w-24 drop-shadow-2xl" />
          </div>
        )}

        {post.media.length > 1 && (
          <>
            <div className="absolute right-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white">
              {slideIdx + 1}/{post.media.length}
            </div>
            {slideIdx > 0 && (
              <button
                type="button"
                onClick={() => setSlideIdx((i) => i - 1)}
                aria-label="Previous slide"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1 text-black shadow hover:bg-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            {slideIdx < post.media.length - 1 && (
              <button
                type="button"
                onClick={() => setSlideIdx((i) => i + 1)}
                aria-label="Next slide"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1 text-black shadow hover:bg-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
            <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
              {post.media.map((m, idx) => (
                <span
                  key={m.id}
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    idx === slideIdx ? "bg-[#0095F6]" : "bg-white/50"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Action Bar with inline counts matching Instagram Prism */}
      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => toggleLike()}
            aria-label={post.isLiked ? "Unlike" : "Like"}
            className="flex items-center gap-1.5 py-1 transition-transform active:scale-110 hover:opacity-70"
          >
            <HeartIcon filled={post.isLiked} className="h-6 w-6" />
            {!post.hideLikeAndViewCounts && post.likesCount > 0 && (
              <span className="text-[14px] font-semibold leading-[18px]">
                {formatCompactCount(post.likesCount)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActivePostModal(post)}
            aria-label="Comment"
            className="flex items-center gap-1.5 py-1 hover:opacity-70"
          >
            <CommentIcon className="h-6 w-6" />
            {post.commentsCount > 0 && (
              <span className="text-[14px] font-semibold leading-[18px]">
                {formatCompactCount(post.commentsCount)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={toggleRepost}
            aria-label={post.isReposted ? "Undo repost" : "Repost"}
            className="flex items-center gap-1.5 py-1 hover:opacity-70"
            style={post.isReposted ? { color: "var(--ig-accent-blue)" } : undefined}
          >
            <Repeat2 className="h-6 w-6 stroke-[1.75]" />
            {!post.hideLikeAndViewCounts && post.repostsCount > 0 && (
              <span className="text-[14px] font-semibold leading-[18px]">
                {formatCompactCount(post.repostsCount)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label="Share"
            className="flex items-center gap-1.5 py-1 hover:opacity-70"
          >
            <ShareIcon className="h-6 w-6" />
          </button>
        </div>

        <button
          type="button"
          onClick={toggleSave}
          aria-label={post.isSaved ? "Unsave" : "Save"}
          className="py-1 hover:opacity-70"
        >
          <BookmarkIcon filled={post.isSaved} className="h-6 w-6" />
        </button>
      </div>

      {/* Caption */}
      {post.caption && (
        <div className="mt-1 px-0.5 text-sm leading-[18px]">
          <Link
            href={`/${post.author.username}`}
            className="mr-1.5 font-semibold hover:opacity-70"
          >
            {post.author.username}
          </Link>
          {expandedCaption || post.caption.length <= 125 ? (
            <span>{renderFormattedCaption(post.caption)}</span>
          ) : (
            <>
              <span>{renderFormattedCaption(post.caption.slice(0, 125))}</span>
              <button
                type="button"
                onClick={() => setExpandedCaption(true)}
                className="ml-1 text-sm"
                style={{ color: "var(--ig-text-secondary)" }}
              >
                ... more
              </button>
            </>
          )}
        </div>
      )}

      {/* Comments Preview */}
      {post.commentsCount > 0 && (
        <button
          type="button"
          onClick={() => setActivePostModal(post)}
          className="mt-1.5 block px-0.5 text-sm"
          style={{ color: "var(--ig-text-secondary)" }}
        >
          View all {post.commentsCount} {post.commentsCount === 1 ? "comment" : "comments"}
        </button>
      )}

      {post.previewComments.slice(0, 2).map((c) => (
        <div key={c.id} className="mt-1 px-0.5 text-sm leading-[18px]">
          <Link href={`/${c.author.username}`} className="mr-1.5 font-semibold">
            {c.author.username}
          </Link>
          <span>{c.text}</span>
        </div>
      ))}

      {reportNotice && (
        <div className="mt-1.5 text-xs font-medium text-[#0095F6]">{reportNotice}</div>
      )}

      {/* Inline comment box */}
      {!post.commentsDisabled && (
        <form onSubmit={handleCommentSubmit} className="mt-2 flex items-center gap-2 px-0.5">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add a comment..."
            className="flex-1 bg-transparent text-sm focus:outline-none"
            style={{ color: "var(--ig-text-primary)" }}
          />
          {commentText.trim().length > 0 && (
            <button
              type="submit"
              disabled={submittingComment}
              className="text-sm font-semibold text-[#0095F6] hover:text-[#1877F2] disabled:opacity-50"
            >
              Post
            </button>
          )}
        </form>
      )}

      {/* Options Modal */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="w-full max-w-[400px] overflow-hidden rounded-xl text-center text-sm"
            style={{ backgroundColor: "var(--ig-bg-elevated)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {user?.id === post.author.id ? (
              <button
                type="button"
                onClick={handleDelete}
                className="w-full border-b py-3.5 font-bold text-[#ED4956]"
                style={{ borderColor: "var(--ig-border)" }}
              >
                Delete
              </button>
            ) : (
              <button
                type="button"
                onClick={handleReport}
                className="w-full border-b py-3.5 font-bold text-[#ED4956]"
                style={{ borderColor: "var(--ig-border)" }}
              >
                Report
              </button>
            )}
            <Link
              href={`/p/${post.id}`}
              onClick={() => setMenuOpen(false)}
              className="block w-full border-b py-3.5"
              style={{ borderColor: "var(--ig-border)" }}
            >
              Go to post
            </Link>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(
                  `${window.location.origin}/p/${post.id}`
                );
                setMenuOpen(false);
              }}
              className="w-full border-b py-3.5"
              style={{ borderColor: "var(--ig-border)" }}
            >
              Copy link
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="w-full py-3.5"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <SharePostModal post={post} open={shareOpen} onClose={() => setShareOpen(false)} />
    </article>
  );
}
