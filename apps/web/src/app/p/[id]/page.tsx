"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Lock, Repeat2, Smile } from "lucide-react";
import {
  formatCompactCount,
  formatRelativeTime,
  MEDIA_FILTERS,
  sanitizeMediaUrl,
  type CommentDTO,
  type PostDTO,
} from "@gramoss/shared";
import { useApp } from "@/components/providers/AppProvider";
import {
  BookmarkIcon,
  CommentIcon,
  HeartIcon,
  ShareIcon,
  VerifiedBadge,
} from "@/components/icons/InstagramIcons";
import { StoryRingAvatar } from "@/components/feed/StoryRingAvatar";
import { SharePostModal } from "@/components/modals/SharePostModal";

export default function PostPermalinkPage() {
  const params = useParams<{ id: string }>();
  const { user } = useApp();
  const [post, setPost] = useState<PostDTO | null>(null);
  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [commentText, setCommentText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    setErrorStatus(null);
    Promise.all([
      fetch(`/api/posts/${encodeURIComponent(params.id)}`, { cache: "no-store" }),
      fetch(`/api/posts/${encodeURIComponent(params.id)}/comments`, { cache: "no-store" }),
    ])
      .then(async ([postRes, commentsRes]) => {
        if (!postRes.ok) {
          setErrorStatus(postRes.status);
          return;
        }
        const postData = (await postRes.json()) as { post: PostDTO };
        setPost(postData.post);
        if (commentsRes.ok) {
          const cData = (await commentsRes.json()) as { comments: CommentDTO[] };
          setComments(cData.comments);
        } else {
          setComments(postData.post.previewComments);
        }
      })
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[935px] px-4 py-10">
        <div className="h-[520px] animate-pulse rounded-xl bg-[var(--ig-bg-surface)]" />
      </div>
    );
  }

  if (errorStatus === 403) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-24 text-center">
        <div
          className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border-2"
          style={{ borderColor: "var(--ig-text-primary)" }}
        >
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold">This account is private</h1>
        <p className="mt-2 text-sm text-[var(--ig-text-secondary)]">
          Follow this creator to view their post.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block text-sm font-semibold"
          style={{ color: "var(--ig-accent-blue)" }}
        >
          Back to Feed
        </Link>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold">Sorry, this post isn&apos;t available.</h1>
        <p className="mt-2 text-sm text-[var(--ig-text-secondary)]">
          The link you followed may be broken or the post may have been deleted.
        </p>
        <Link
          href="/"
          className="mt-5 inline-block text-sm font-semibold"
          style={{ color: "var(--ig-accent-blue)" }}
        >
          Back to Feed
        </Link>
      </div>
    );
  }

  const media = post.media[slideIdx] ?? post.media[0];
  const safeMediaUrl = sanitizeMediaUrl(media?.url);
  const filterCss =
    MEDIA_FILTERS.find((f) => f.id === media?.filterName)?.cssFilter ?? "none";

  const toggleLike = async () => {
    if (!user) {
      window.location.href = "/accounts/login";
      return;
    }
    const res = await fetch(`/api/posts/${post.id}/like`, { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { isLiked: boolean; likesCount: number };
      setPost((p) => (p ? { ...p, isLiked: data.isLiked, likesCount: data.likesCount } : p));
    }
  };

  const toggleRepost = async () => {
    if (!user) {
      window.location.href = "/accounts/login";
      return;
    }
    const res = await fetch(`/api/posts/${post.id}/repost`, { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { isReposted: boolean; repostsCount: number };
      setPost((p) =>
        p ? { ...p, isReposted: data.isReposted, repostsCount: data.repostsCount } : p
      );
    }
  };

  const toggleSave = async () => {
    if (!user) {
      window.location.href = "/accounts/login";
      return;
    }
    const res = await fetch(`/api/posts/${post.id}/save`, { method: "POST" });
    if (res.ok) {
      const data = (await res.json()) as { isSaved: boolean };
      setPost((p) => (p ? { ...p, isSaved: data.isSaved } : p));
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      window.location.href = "/accounts/login";
      return;
    }
    if (!commentText.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/posts/${post.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: commentText }),
      });
      if (res.ok) {
        const data = (await res.json()) as { comment: CommentDTO };
        setComments((prev) => [data.comment, ...prev]);
        setPost((p) => (p ? { ...p, commentsCount: p.commentsCount + 1 } : p));
        setCommentText("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[935px] px-4 py-8">
      <div
        className="flex flex-col overflow-hidden rounded-[6px] border md:h-[620px] md:flex-row"
        style={{
          backgroundColor: "var(--ig-bg-primary)",
          borderColor: "var(--ig-border-light)",
        }}
      >
        <div className="relative flex flex-1 items-center justify-center bg-black">
          {safeMediaUrl && media?.type === "VIDEO" ? (
            <video
              src={safeMediaUrl}
              controls
              playsInline
              className="max-h-full max-w-full object-contain"
              style={{ filter: filterCss }}
            />
          ) : safeMediaUrl ? (
            <img
              src={safeMediaUrl}
              alt={media?.altText || post.caption || "Post"}
              className="max-h-full max-w-full object-contain"
              style={{ filter: filterCss }}
            />
          ) : null}

          {post.media.length > 1 && (
            <>
              {slideIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => i - 1)}
                  aria-label="Previous slide"
                  className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1.5 text-black shadow"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              {slideIdx < post.media.length - 1 && (
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => i + 1)}
                  aria-label="Next slide"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-1.5 text-black shadow"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </>
          )}
        </div>

        <div
          className="flex w-full flex-col border-t md:w-[380px] md:border-l md:border-t-0"
          style={{ borderColor: "var(--ig-border-light)" }}
        >
          <div
            className="flex h-[60px] shrink-0 items-center gap-3 border-b px-4"
            style={{ borderColor: "var(--ig-border-light)" }}
          >
            <StoryRingAvatar
              src={post.author.avatarUrl}
              username={post.author.username}
              size={32}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <Link
                  href={`/${post.author.username}`}
                  className="truncate text-[14px] font-semibold hover:opacity-75"
                >
                  {post.author.username}
                </Link>
                {post.author.isVerified && <VerifiedBadge className="h-3.5 w-3.5" />}
              </div>
              {post.location && (
                <div className="truncate text-[12px] text-[var(--ig-text-secondary)]">
                  {post.location}
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {post.caption && (
              <div className="flex gap-3 text-[14px] leading-[18px]">
                <StoryRingAvatar
                  src={post.author.avatarUrl}
                  username={post.author.username}
                  size={32}
                />
                <div>
                  <Link href={`/${post.author.username}`} className="mr-1.5 font-semibold">
                    {post.author.username}
                  </Link>
                  <span>{post.caption}</span>
                </div>
              </div>
            )}

            {comments.map((c) => (
              <div key={c.id} className="flex gap-3 text-[14px] leading-[18px]">
                <StoryRingAvatar
                  src={c.author.avatarUrl}
                  username={c.author.username}
                  size={32}
                />
                <div className="flex-1">
                  <Link href={`/${c.author.username}`} className="mr-1.5 font-semibold">
                    {c.author.username}
                  </Link>
                  <span>{c.text}</span>
                  <div className="mt-1 text-[12px] text-[var(--ig-text-secondary)]">
                    {formatRelativeTime(c.createdAt)}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t px-4 py-2.5" style={{ borderColor: "var(--ig-border-light)" }}>
            <div className="mb-1.5 flex h-[36px] items-center justify-between">
              <div className="flex items-center gap-4">
                <button type="button" onClick={toggleLike} aria-label="Like" className="hover:opacity-70">
                  <HeartIcon filled={post.isLiked} className="h-6 w-6" />
                </button>
                <CommentIcon className="h-6 w-6" />
                <button
                  type="button"
                  onClick={toggleRepost}
                  aria-label="Repost"
                  className="flex items-center gap-1 hover:opacity-70"
                  style={post.isReposted ? { color: "var(--ig-accent-blue)" } : undefined}
                >
                  <Repeat2 className="h-6 w-6 stroke-[1.75]" />
                  {!post.hideLikeAndViewCounts && post.repostsCount > 0 && (
                    <span className="text-[13px] font-semibold">
                      {formatCompactCount(post.repostsCount)}
                    </span>
                  )}
                </button>
                <button type="button" onClick={() => setShareOpen(true)} aria-label="Share" className="hover:opacity-70">
                  <ShareIcon className="h-6 w-6" />
                </button>
              </div>
              <button type="button" onClick={toggleSave} aria-label="Save" className="hover:opacity-70">
                <BookmarkIcon filled={post.isSaved} className="h-6 w-6" />
              </button>
            </div>
            {!post.hideLikeAndViewCounts && (
              <div className="text-[14px] font-semibold">
                {post.likesCount.toLocaleString()} {post.likesCount === 1 ? "like" : "likes"}
              </div>
            )}
            <div className="mt-0.5 text-[11px] uppercase text-[var(--ig-text-secondary)]">
              {formatRelativeTime(post.createdAt)}
            </div>
          </div>

          {!post.commentsDisabled && (
            <form
              onSubmit={handleComment}
              className="flex h-[46px] items-center gap-3 border-t px-4"
              style={{ borderColor: "var(--ig-border-light)" }}
            >
              <button
                type="button"
                aria-label="Add emoji"
                onClick={() => setCommentText((t) => `${t}❤️`)}
                className="shrink-0 hover:opacity-70"
              >
                <Smile className="h-6 w-6" />
              </button>
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a comment..."
                className="flex-1 bg-transparent text-[14px] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!commentText.trim() || submitting}
                className="text-[14px] font-semibold disabled:opacity-40"
                style={{ color: "var(--ig-accent-blue)" }}
              >
                Post
              </button>
            </form>
          )}
        </div>
      </div>

      <SharePostModal post={post} open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
}
