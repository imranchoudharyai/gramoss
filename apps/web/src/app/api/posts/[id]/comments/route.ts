import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@gramoss/db";
import { createCommentSchema, sanitizePlainText } from "@gramoss/shared";
import { guardMutation, jsonError, parseBody } from "@/lib/api-helpers";
import { emitNotification, toUserSummary } from "@/lib/queries";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: postId } = await context.params;
  const comments = await prisma.comment.findMany({
    where: { postId, parentId: null },
    include: {
      author: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          isVerified: true,
          isPrivate: true,
        },
      },
      _count: { select: { replies: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    comments: comments.map((c) => ({
      id: c.id,
      postId: c.postId,
      parentId: c.parentId,
      text: c.text,
      likesCount: c.likesCount,
      isLiked: false,
      createdAt: c.createdAt.toISOString(),
      author: toUserSummary(c.author),
      repliesCount: c._count.replies,
    })),
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardMutation(req, "write");
  if (!guard.ok) return guard.response;

  const parsed = await parseBody(req, createCommentSchema);
  if (!parsed.ok) return parsed.response;

  const { id: postId } = await context.params;
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: { author: { select: { id: true, hiddenWords: true } } },
  });

  if (!post) return jsonError("Post not found", 404);
  if (post.commentsDisabled) {
    return jsonError("Comments are turned off for this post", 403);
  }

  const text = sanitizePlainText(parsed.data.text);
  const lower = text.toLowerCase();
  if (post.author.hiddenWords.some((w) => lower.includes(w.toLowerCase()))) {
    return jsonError("Comment contains a restricted word", 400);
  }

  const [comment] = await prisma.$transaction([
    prisma.comment.create({
      data: {
        postId,
        authorId: guard.auth.user.id,
        parentId: parsed.data.parentId ?? null,
        text,
      },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            isVerified: true,
            isPrivate: true,
          },
        },
      },
    }),
    prisma.post.update({
      where: { id: postId },
      data: { commentsCount: { increment: 1 } },
    }),
  ]);

  if (post.authorId !== guard.auth.user.id) {
    await emitNotification({
      recipientId: post.authorId,
      actorId: guard.auth.user.id,
      type: "COMMENT",
      postId,
      commentId: comment.id,
      message: `commented: ${text.slice(0, 80)}`,
    });
  }

  return NextResponse.json(
    {
      comment: {
        id: comment.id,
        postId: comment.postId,
        parentId: comment.parentId,
        text: comment.text,
        likesCount: comment.likesCount,
        isLiked: false,
        createdAt: comment.createdAt.toISOString(),
        author: toUserSummary(comment.author),
      },
    },
    { status: 201 }
  );
}
