import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@gramoss/db";
import { guardMutation, jsonError } from "@/lib/api-helpers";
import { emitNotification } from "@/lib/queries";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await guardMutation(req, "write");
  if (!guard.ok) return guard.response;

  const { id: postId } = await context.params;
  const userId = guard.auth.user.id;

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true },
  });
  if (!post) return jsonError("Post not found", 404);

  const existing = await prisma.like.findUnique({
    where: { userId_postId: { userId, postId } },
  });

  if (existing) {
    const [, updated] = await prisma.$transaction([
      prisma.like.delete({ where: { id: existing.id } }),
      prisma.post.update({
        where: { id: postId },
        data: { likesCount: { decrement: 1 } },
        select: { likesCount: true },
      }),
    ]);
    return NextResponse.json({ isLiked: false, likesCount: Math.max(0, updated.likesCount) });
  }

  const [, updated] = await prisma.$transaction([
    prisma.like.create({ data: { userId, postId } }),
    prisma.post.update({
      where: { id: postId },
      data: { likesCount: { increment: 1 } },
      select: { likesCount: true },
    }),
  ]);

  if (post.authorId !== userId) {
    await emitNotification({
      recipientId: post.authorId,
      actorId: userId,
      type: "LIKE",
      postId,
      message: "liked your post.",
    });
  }

  return NextResponse.json({ isLiked: true, likesCount: updated.likesCount });
}
